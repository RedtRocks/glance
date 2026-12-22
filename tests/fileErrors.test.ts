import { describe, expect, it } from 'vitest'
import { explainFileError } from '../src/core/fileErrors'

describe('file errors', () => {
  it('explains the common ones per system', () => {
    expect(explainFileError('Access is denied. (os error 5)', true)).toMatch(/read-only/)
    expect(explainFileError(new Error('Permission denied (os error 13)'), false)).toMatch(/read-only/)
    expect(explainFileError('The process cannot access the file (os error 32)', true)).toMatch(/Another app/)
    expect(explainFileError('No space left on device (os error 28)', false)).toMatch(/disk is full/)
  })

  it('leaves everything else as it is', () => {
    expect(explainFileError('Input/output error (os error 5)', false)).not.toMatch(/read-only/)
    expect(explainFileError(new Error('Something odd'), true)).toBe('Something odd')
    expect(explainFileError(null, true)).toBe('null')
  })
})
