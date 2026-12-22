import { describe, expect, it } from 'vitest'
import { findAll } from '../src/core/textSearch'

describe('finding text', () => {
  it('ignores case and matches across a line break', () => {
    expect(findAll('Total Budget\nfigure, budget figure', 'budget FIGURE')).toEqual([6, 21])
  })
  it('counts repeats once each and ignores empty searches', () => {
    expect(findAll('aaaa', 'aa')).toEqual([0, 2])
    expect(findAll('aaaa', '  ')).toEqual([])
  })
  it('keeps positions right after letters that grow in lower case', () => {
    expect(findAll('İstanbul bus', 'bus')).toEqual([9])
  })
})
