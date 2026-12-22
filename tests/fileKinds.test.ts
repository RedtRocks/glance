import { describe, expect, it } from 'vitest'
import { fileKind } from '../src/core/fileKinds'

describe('kinds of file', () => {
  it('goes by the extension, whatever its case', () => {
    const kinds = ['a.PDF', 'b.jpg', 'c.NEF', 'd.docx', 'e.csv', 'f.pptx', 'g.stl', 'h.md', 'i.py', 'j.epub'].map(fileKind)
    expect(kinds).toEqual(['pdf', 'image', 'image', 'word', 'sheets', 'slides', 'model', 'markdown', 'text', 'ebook'])
  })
  it('doesn’t call a file without an extension a picture', () => {
    expect(fileKind('README')).toBe('other')
  })
})
