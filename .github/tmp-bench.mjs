import { spawn, execSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
const base = join(process.env.RUNNER_TEMP, 'b'); mkdirSync(base, { recursive: true })
process.env.npm_config_cache = join(base, 'cache')
const time = (cmd, args, shell) => new Promise((done) => {
  const t0 = performance.now(), T = () => ((performance.now() - t0) / 1000).toFixed(2)
  const p = spawn(cmd, args, { cwd: base, shell, windowsHide: true }); let b = '', init
  const say = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  p.stdout.on('data', (d) => { b += d; let i; while ((i = b.indexOf('\n')) >= 0) { const l = b.slice(0, i); b = b.slice(i + 1); let m; try { m = JSON.parse(l) } catch { continue }
    if (m.id === 1 && !m.method) { init = T(); say(2, 'session/new', { cwd: base, mcpServers: [] }) }
    if (m.id === 2 && !m.method) { const s = T(); try { execSync(`taskkill /pid ${p.pid} /T /F`, { stdio: 'ignore' }) } catch {} ; done(`connected ${init}s, chat ${s}s${m.error ? ' (sign-in needed)' : ''}`) } } })
  p.stderr.on('data', () => {})
  say(1, 'initialize', { protocolVersion: 1, clientCapabilities: { auth: { terminal: true } }, clientInfo: { name: 'glance', version: '0' } })
  setTimeout(() => done('timeout'), 180000).unref()
})
for (const pkg of ['@agentclientprotocol/claude-agent-acp', '@agentclientprotocol/codex-acp']) {
  console.log(pkg)
  console.log('  before, new version out:', await time('npx.cmd', ['-y', pkg], true))
  for (let i = 0; i < 3; i++) console.log('  before, already downloaded:', await time('npx.cmd', ['-y', pkg], true))
  const dir = join(base, pkg.replace(/\W/g, '')); mkdirSync(dir); writeFileSync(join(dir, 'package.json'), '{"private":true}')
  const t = performance.now(); execSync(`npm install --no-audit --no-fund --loglevel=error --prefer-offline ${pkg}@latest`, { cwd: dir, stdio: 'inherit' })
  console.log('  once, own copy from npm cache:', ((performance.now() - t) / 1000).toFixed(2) + 's')
  const home = join(dir, 'node_modules', pkg), bin = Object.values(JSON.parse(readFileSync(join(home, 'package.json'))).bin)[0]
  for (let i = 0; i < 3; i++) console.log('  after:', await time(process.execPath, [join(home, bin)], false))
}
process.exit()
