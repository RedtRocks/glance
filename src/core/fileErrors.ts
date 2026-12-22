/** Turns the operating system's file errors into something a person can act on. */
import { t } from '../i18n'

/** Windows and POSIX error numbers, as Rust prints them: "Access is denied. (os error 5)". */
export function explainFileError(e: unknown, windows: boolean): string {
  const text = String((e as Error | null)?.message ?? e)
  const code = Number(/\(os error (\d+)\)/.exec(text)?.[1] ?? NaN)
  const is = (win: number[], posix: number[]): boolean => (windows ? win : posix).includes(code)
  if (is([5, 19], [1, 13, 30])) return t('Glance isn’t allowed to change this file or folder. It may be read-only.')
  if (is([32, 33], [26])) return t('Another app is using the file. Close it there and try again.')
  if (is([112, 39], [28, 122])) return t('The disk is full.')
  if (is([2, 3], [2])) return t('The file or folder can’t be found. It may have been moved, renamed or deleted.')
  if (is([21, 53, 64, 67, 1167], [5, 19])) return t('The drive or network folder isn’t available.')
  return text
}
