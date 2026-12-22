import { describe, expect, it } from 'vitest'
import { relativeTime } from '../src/core/relativeTime'
import { readRecent, RECENT_MAX, withRecent } from '../src/core/recent'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

describe('recent files', () => {
  it('puts the file on top once, and keeps the list short', () => {
    let list = withRecent([], 'C:\\a.pdf', 1, same)
    list = withRecent(list, 'C:\\b.pdf', 2, same)
    list = withRecent(list, 'c:\\A.pdf', 3, same)
    expect(list.map((r) => r.path)).toEqual(['c:\\A.pdf', 'C:\\b.pdf'])
    for (let i = 0; i < 30; i++) list = withRecent(list, `${i}.pdf`, i, same)
    expect(list).toHaveLength(RECENT_MAX)
  })
  it('survives a damaged list', () => {
    expect(readRecent('{oops')).toEqual([])
    expect(readRecent('[{"path":"a.pdf","opened":1},{"path":5},null]')).toEqual([{ path: 'a.pdf', opened: 1 }])
    expect(readRecent(null)).toEqual([])
  })
})

describe('when it was opened', () => {
  it('counts in the largest unit that fits', () => {
    const ago = (s: number) => relativeTime(0, s * 1000, 'en')
    expect([5, 300, 7200, 90_000, 8 * 86400].map(ago)).toEqual(['now', '5 minutes ago', '2 hours ago', 'yesterday', 'last week'])
  })
})
