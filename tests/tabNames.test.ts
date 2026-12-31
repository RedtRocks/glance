import { describe, expect, it } from 'vitest'
import { folderHints } from '../src/core/tabNames'

const file = (path: string | null, name = path!.split(/[\\/]/).pop()!) => ({ path, name })

describe('folder hints for tabs', () => {
  it('stays quiet while names differ', () => {
    expect(folderHints([file('C:\\Docs\\a.png'), file('C:\\Docs\\b.png')])).toEqual(['', ''])
  })
  it('names the folder of files that share a name', () => {
    expect(folderHints([file('C:\\Docs\\GUIDE.png'), file('C:\\Work\\guide.png'), file('/home/a.pdf')])).toEqual(['Docs', 'Work', ''])
  })
  it('goes further up when the nearest folders match too', () => {
    expect(folderHints([file('/2025/img/x.png'), file('/2026/img/x.png')])).toEqual(['2025', '2026'])
  })
  it('copes with unsaved files and files in the root', () => {
    expect(folderHints([file(null, 'x.png'), file('/img/x.png'), file('/x.png')])).toEqual(['', 'img', ''])
  })
})
