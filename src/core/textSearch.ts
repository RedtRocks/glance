/** Finding text, the same way everywhere: any case, and a line break counts as a space. */

/** Folds text for comparing, one character for each original one so positions still fit. */
export function fold(text: string): string {
  const lower = text.toLowerCase()
  // A few letters grow in lower case (İ); leave those alone rather than shift what follows.
  const same = lower.length === text.length ? lower : Array.from({ length: text.length }, (_, i) => (text[i].toLowerCase().length === 1 ? text[i].toLowerCase() : text[i])).join('')
  return same.replace(/\s/g, ' ')
}

/** Where `query` starts in `text`, without overlaps. */
export function findAll(text: string, query: string): number[] {
  const q = fold(query.trim()).replace(/ +/g, ' ')
  if (!q) return []
  const inText = fold(text)
  const out: number[] = []
  for (let at = inText.indexOf(q); at >= 0; at = inText.indexOf(q, at + q.length)) out.push(at)
  return out
}
