/** Reading CSV and TSV files. */

/** Parses CSV/TSV with quoted fields ("a, b" and doubled "" quotes). */
export function parseDelimited(text: string, sep: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let at = 0
  while (at < text.length) {
    let field = ''
    if (text[at] === '"') {
      // Quoted: up to the closing quote; "" is a quote in the text.
      let from = ++at
      for (;;) {
        const end = text.indexOf('"', from)
        if (end < 0) {
          field += text.slice(from)
          at = text.length
          break
        }
        field += text.slice(from, end)
        at = end + 1
        if (text[at] !== '"') break
        field += '"'
        from = at + 1
      }
    }
    // Plain text, and anything after a closing quote.
    let end = at
    while (end < text.length && text[end] !== sep && text[end] !== '\n' && text[end] !== '\r') end++
    row.push(field + text.slice(at, end))
    at = end
    if (at >= text.length) break
    if (text[at] === sep) {
      at++
      if (at >= text.length) row.push('')
      continue
    }
    at += text[at] === '\r' && text[at + 1] === '\n' ? 2 : 1
    rows.push(row)
    row = []
  }
  if (row.length) rows.push(row)
  return rows
}

/**
 * The separator a CSV file uses. Excel writes semicolons where the comma is the decimal
 * sign (most of Europe), and some apps write tabs or bars: take the one that splits the
 * first lines into the most columns, the same number on every line.
 */
export function guessSeparator(text: string): string {
  // Excel's own hint: a first line saying "sep=;".
  const hint = /^sep=(.)\r?\n/i.exec(text)
  if (hint) return hint[1]
  const sample = text.slice(0, 20_000)
  let best = ','
  let bestScore = 0
  for (const sep of [',', ';', '\t', '|']) {
    const rows = parseDelimited(sample, sep).slice(0, 20)
    // The sample's last line is probably cut short.
    if (rows.length > 1 && sample.length < text.length) rows.pop()
    const widths = rows.filter((r) => r.length > 1 || r[0] !== '').map((r) => r.length)
    const width = widths[0] ?? 0
    if (width < 2) continue
    const score = width * (widths.filter((w) => w === width).length / widths.length) ** 2
    if (score > bestScore) [best, bestScore] = [sep, score]
  }
  return best
}

/** "1234.5", "1.234,50" and "-12 %": values a spreadsheet lines up on the right. */
export const looksNumeric = (v: string): boolean => /^\s*[-+]?[$€£¥]?\s?\d[\d.,'\u00a0\u202f ]*(e[-+]?\d+)?\s?[%€£¥]?\s*$/i.test(v) && !/^\s*0\d/.test(v)
