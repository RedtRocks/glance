import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A stand-in for src-tauri's agents: answers the Agent Client Protocol like a real one.
const agent = vi.hoisted(() => ({
  emit: (_: unknown): void => undefined,
  runs: 0,
  stopped: [] as number[],
  prompts: [] as string[],
  signedIn: true,
  /** Holds back "initialize" until released. */
  hold: null as Promise<void> | null
}))

const MODELS = [{ id: 'model', name: 'Model', category: 'model', type: 'select', currentValue: 'big', options: [{ value: 'big', name: 'Big' }, { value: 'small', name: 'Small' }] }]

async function answer(run: number, line: string): Promise<void> {
  const { id, method, params } = JSON.parse(line)
  const reply = (body: object): void => agent.emit({ kind: 'out', run, line: JSON.stringify({ jsonrpc: '2.0', id, ...body }) })
  if (method === 'initialize') {
    await agent.hold
    reply({ result: { protocolVersion: 1, agentCapabilities: {}, authMethods: [{ id: 'login', name: 'Sign in' }] } })
  } else if (method === 'session/new') {
    if (agent.signedIn) reply({ result: { sessionId: `s${run}-${id}`, configOptions: MODELS } })
    else reply({ error: { code: -32000, message: 'Authentication required' } })
  } else if (method === 'session/set_config_option') {
    reply({ result: { configOptions: [{ ...MODELS[0], currentValue: params.value }] } })
  } else if (method === 'session/prompt') {
    agent.prompts.push(params.prompt.at(-1).text)
    reply({ result: { stopReason: 'end_turn' } })
  }
}

vi.mock('../src/platform', async (original) => ({
  ...(await original<typeof import('../src/platform')>()),
  agentsList: async () => [{ id: 'claude', name: 'Claude' }, { id: 'chatgpt', name: 'ChatGPT' }],
  aiApps: async () => ({ apps: [], command: '', args: [] }),
  appVersion: async () => '1',
  onAgent: async (cb: (e: unknown) => void) => ((agent.emit = cb), () => undefined),
  agentStart: async () => ({ run: ++agent.runs, cwd: '/tmp' }),
  agentStop: async (run: number) => {
    agent.stopped.push(run)
    agent.emit({ kind: 'exit', run, code: null })
  },
  agentSend: async (run: number, data: string) => {
    for (const line of data.split('\n').filter(Boolean)) void answer(run, line)
  }
}))

// The page engine needs a browser.
vi.mock('../src/pdf/engine', () => ({ PasswordRequired: class extends Error {} }))

type Ai = typeof import('../src/state/ai')
let ai: Ai

beforeEach(async () => {
  Object.assign(agent, { runs: 0, stopped: [], prompts: [], signedIn: true, hold: null })
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.resetModules()
  ai = await import('../src/state/ai')
  ai.finishWelcome()
})

afterEach(() => vi.useRealTimers())

function held(): () => void {
  let release!: () => void
  agent.hold = new Promise((r) => (release = r))
  return release
}

describe('Ask AI while the agent connects', () => {
  it('shows a message at once and sends it when the agent is ready', async () => {
    const release = held()
    const sent = ai.send('Hello')
    expect(ai.chat.value.parts).toEqual([{ kind: 'user', text: 'Hello', context: [] }])
    expect(await ai.send('Again')).toBe(false)
    release()
    expect(await sent).toBe(true)
    expect(agent.prompts).toEqual(['Hello'])
    expect(ai.chat.value.parts).toHaveLength(1)
    expect(ai.savedChats.value).toHaveLength(1)
  })

  it('gives the message back when the user has to sign in first', async () => {
    agent.signedIn = false
    ai.attachments.value = [{ label: 'Page 1' }]
    expect(await ai.send('Hello')).toBe(false)
    expect(ai.status.value).toBe('signIn')
    expect(ai.chat.value.parts).toEqual([])
    expect(ai.attachments.value).toEqual([{ label: 'Page 1' }])
  })

  it('shows last time’s models at once, and applies one picked early', async () => {
    expect(await ai.ensureSession()).toBe(true)
    ai.startNewChat()
    expect(ai.model.value?.choices).toHaveLength(2)
    await ai.chooseModel('small')
    expect(ai.status.value).toBe('ready')
    expect(ai.model.value?.current).toBe('small')
  })

  it('connects ahead only to companies that worked before, once', async () => {
    ai.warm('chatgpt')
    expect(agent.runs).toBe(0)
    ai.chooseAgent('chatgpt')
    await ai.ensureSession()
    ai.chooseAgent('claude')
    await ai.ensureSession()
    ai.warm('chatgpt')
    ai.warm('claude')
    expect(agent.runs).toBe(2)
  })

  it('closes a connection nobody used, and can open it again', async () => {
    ai.known.value = { claude: { model: null } }
    vi.useFakeTimers()
    ai.warm('claude')
    await vi.waitFor(() => expect(agent.runs).toBe(1))
    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(agent.stopped).toEqual([1])
    vi.useRealTimers()
    expect(await ai.ensureSession()).toBe(true)
    expect(agent.runs).toBe(2)
  })

  it('says so when the agent ends while starting, and lets the user try again', async () => {
    held()
    const first = ai.ensureSession()
    await vi.waitFor(() => expect(agent.runs).toBe(1))
    await new Promise((r) => setTimeout(r, 20))
    agent.emit({ kind: 'exit', run: 1, code: 1 })
    expect(await first).toBe(false)
    expect(ai.status.value).toBe('failed')
    agent.hold = null
    expect(await ai.ensureSession()).toBe(true)
  })
})
