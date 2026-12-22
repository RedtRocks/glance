import { describe, expect, it } from 'vitest'
import { neighbour, sortNames } from '../src/core/folder'

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

describe('stepping through a folder', () => {
  it('orders names like Explorer', () => {
    expect(sortNames(['IMG 10.jpg', 'img 2.jpg', 'Beach.png'], (p) => p)).toEqual(['Beach.png', 'img 2.jpg', 'IMG 10.jpg'])
  })
  it('goes to the next and previous file, round the ends', () => {
    const files = ['a', 'b', 'c']
    expect(neighbour(files, 'B', 1, same)).toBe('c')
    expect(neighbour(files, 'c', 1, same)).toBe('a')
    expect(neighbour(files, 'a', -1, same)).toBe('c')
  })
  it('copes with a file on its own and one that is gone', () => {
    expect(neighbour(['a'], 'a', 1, same)).toBeNull()
    expect(neighbour(['a', 'b'], 'x', 1, same)).toBe('a')
  })
})
