/**
 * Spreadsheet grids: A, B, C… across the top, row numbers down the side. Big sheets
 * only build the rows in view, since a table with every cell of a 100,000-row export
 * takes the window down.
 */
import type { CellStyle } from './xlsx'
import { fold } from '../core/textSearch'

export interface GridCell {
  text: string
  number?: boolean
  style?: CellStyle
}

export interface GridSheet {
  name: string
  rows: number
  cols: number
  cell(r: number, c: number): GridCell | undefined
  /** Width in characters per 0-based column, when set. */
  widths?: Map<number, number>
  /** Height in points per 0-based row, when set. */
  heights?: Map<number, number>
  merges?: { r: number; c: number; rows: number; cols: number }[]
}

export interface CellRef {
  r: number
  c: number
}

/** Above this many cells only the rows in view are built. */
const FULL_CELLS = 20_000
/** Rows built above and below the visible ones. */
const OVERSCAN = 20
/** Printing builds every row; more than this is a stack of paper nobody asked for. */
export const PRINT_ROWS = 5000

export function columnName(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** The rows to build for a view of `height` starting `top` pixels into the rows. */
export function rowWindow(rows: number, rowHeight: number, top: number, height: number): [number, number] {
  const first = Math.max(0, Math.floor(top / rowHeight) - OVERSCAN)
  const last = Math.min(rows, Math.ceil((top + height) / rowHeight) + OVERSCAN)
  return [Math.min(first, rows), Math.max(last, Math.min(first, rows))]
}

/** Every cell containing `query`, row by row. */
export function findCells(sheet: GridSheet, query: string): CellRef[] {
  const q = fold(query.trim())
  const out: CellRef[] = []
  if (!q) return out
  for (let r = 0; r < sheet.rows; r++) for (let c = 0; c < sheet.cols; c++) if (fold(sheet.cell(r, c)?.text ?? '').includes(q)) out.push({ r, c })
  return out
}

function headRow(cols: number): HTMLTableRowElement {
  const head = document.createElement('tr')
  head.append(document.createElement('th'))
  for (let c = 0; c < cols; c++) {
    const th = document.createElement('th')
    th.textContent = columnName(c)
    head.append(th)
  }
  return head
}

function fill(td: HTMLTableCellElement, cell: GridCell | undefined): void {
  if (!cell) return
  td.textContent = cell.text
  const st = cell.style
  if (cell.number && !st?.align) td.classList.add('num')
  if (!st) return
  if (st.bold) td.style.fontWeight = '700'
  if (st.italic) td.style.fontStyle = 'italic'
  if (st.underline) td.style.textDecoration = 'underline'
  if (st.size) td.style.fontSize = `${Math.round(st.size * 1.33)}px`
  if (st.color) td.style.color = st.color
  if (st.fill) td.style.background = st.fill
  if (st.align && ['left', 'center', 'right'].includes(st.align)) td.style.textAlign = st.align
  else if (cell.number) td.classList.add('num')
  if (st.wrap) td.style.whiteSpace = 'pre-wrap'
}

/** Rows `from` to `to`, with merged ranges spanning as far as those rows go. */
function buildRows(sheet: GridSheet, from: number, to: number): HTMLTableRowElement[] {
  const covered = new Set<string>()
  const spans = new Map<string, [number, number]>()
  for (const m of sheet.merges ?? []) {
    const top = Math.max(m.r, from)
    const bottom = Math.min(m.r + m.rows, to)
    if (bottom <= top) continue
    spans.set(`${top}:${m.c}`, [bottom - top, m.cols])
    for (let r = top; r < bottom; r++) for (let c = m.c; c < m.c + m.cols; c++) if (r !== top || c !== m.c) covered.add(`${r}:${c}`)
  }
  const out: HTMLTableRowElement[] = []
  for (let r = from; r < to; r++) {
    const tr = document.createElement('tr')
    const th = document.createElement('th')
    th.textContent = String(r + 1)
    tr.append(th)
    for (let c = 0; c < sheet.cols; c++) {
      if (covered.has(`${r}:${c}`)) continue
      const td = document.createElement('td')
      const span = spans.get(`${r}:${c}`)
      if (span) [td.rowSpan, td.colSpan] = span
      td.dataset.cell = `${r}:${c}`
      fill(td, sheet.cell(r, c))
      tr.append(td)
    }
    out.push(tr)
  }
  return out
}

/** The whole sheet as one table (small sheets, and printing). */
export function fullTable(sheet: GridSheet, rows = sheet.rows): HTMLTableElement {
  const table = document.createElement('table')
  table.className = 'sheet-grid'
  const head = headRow(sheet.cols)
  // Widths are in characters, about 7px each at Excel's default font.
  for (const [c, w] of sheet.widths ?? []) {
    const th = head.cells[c + 1]
    if (th) th.style.width = th.style.minWidth = `${Math.round(w * 7 + 5)}px`
  }
  const body = buildRows(sheet, 0, Math.min(rows, sheet.rows))
  for (const [r, h] of sheet.heights ?? []) if (body[r]) body[r].style.height = `${Math.round(h * 1.33)}px`
  table.append(head, ...body)
  return table
}

/** Column widths for a sheet whose rows come and go, so columns don't jump while scrolling. */
function steadyWidths(sheet: GridSheet): number[] {
  const step = Math.max(1, Math.floor(sheet.rows / 1000))
  return Array.from({ length: sheet.cols }, (_, c) => {
    const set = sheet.widths?.get(c)
    if (set) return Math.round(set * 7 + 5)
    let longest = 0
    for (let r = 0; r < sheet.rows; r += step) longest = Math.max(longest, sheet.cell(r, c)?.text.length ?? 0)
    return Math.min(360, Math.max(64, Math.round(longest * 7.2 + 16)))
  })
}

export interface GridView {
  el: HTMLElement
  /** Marks these cells, and one of them as the current match. */
  mark(cells: CellRef[], current: number): void
  reveal(cell: CellRef): void
  dispose(): void
}

export function gridView(sheet: GridSheet, scroller: HTMLElement): GridView {
  let marks = new Set<string>()
  let now = ''
  const paint = (table: HTMLElement): void => {
    for (const td of table.querySelectorAll<HTMLElement>('td.match')) if (!marks.has(td.dataset.cell!)) td.classList.remove('match', 'current')
    for (const td of table.querySelectorAll<HTMLElement>('td')) {
      if (!marks.has(td.dataset.cell!)) continue
      td.classList.add('match')
      td.classList.toggle('current', td.dataset.cell === now)
    }
  }
  const mark = (cells: CellRef[], current: number): void => {
    marks = new Set(cells.map(({ r, c }) => `${r}:${c}`))
    now = cells[current] ? `${cells[current].r}:${cells[current].c}` : ''
    paint(table)
  }
  const bringIn = ({ r, c }: CellRef): void => table.querySelector(`[data-cell="${r}:${c}"]`)?.scrollIntoView({ block: 'center', inline: 'nearest' })

  let table: HTMLTableElement
  if (sheet.rows * sheet.cols <= FULL_CELLS) {
    table = fullTable({ ...sheet, rows: Math.max(sheet.rows, 1), cols: Math.max(sheet.cols, 1), cell: sheet.cell })
    return { el: table, mark, reveal: bringIn, dispose: () => {} }
  }

  table = document.createElement('table')
  table.className = 'sheet-grid windowed'
  const widths = steadyWidths(sheet)
  const cols = document.createElement('colgroup')
  const numbers = 24 + String(sheet.rows).length * 8
  for (const w of [numbers, ...widths]) {
    const col = document.createElement('col')
    col.style.width = `${w}px`
    cols.append(col)
  }
  table.style.width = `${widths.reduce((a, b) => a + b, numbers)}px`
  const spacer = (): HTMLTableSectionElement => {
    const s = document.createElement('tbody')
    s.append(document.createElement('tr'))
    return s
  }
  const above = spacer()
  const below = spacer()
  const head = document.createElement('thead')
  head.append(headRow(sheet.cols))
  const body = document.createElement('tbody')
  table.append(cols, head, above, body, below)

  // Matches .sheet-grid.windowed td in app.css.
  const ROW = 24
  let shown: [number, number] = [-1, -1]
  const draw = (): void => {
    const box = table.getBoundingClientRect()
    if (!box.width) return
    // The table may be zoomed: measure in its own pixels.
    const zoom = box.width / table.offsetWidth || 1
    const view = scroller.getBoundingClientRect()
    const [from, to] = rowWindow(sheet.rows, ROW, (view.top - box.top) / zoom, view.height / zoom)
    if (from === shown[0] && to === shown[1]) return
    shown = [from, to]
    ;(above.firstChild as HTMLElement).style.height = `${from * ROW}px`
    ;(below.firstChild as HTMLElement).style.height = `${(sheet.rows - to) * ROW}px`
    above.hidden = !from
    below.hidden = to >= sheet.rows
    body.replaceChildren(...buildRows(sheet, from, to))
    if (marks.size) paint(table)
  }
  ;(below.firstChild as HTMLElement).style.height = `${sheet.rows * ROW}px`
  let frame = 0
  const later = (): void => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
  scroller.addEventListener('scroll', later, { passive: true })
  const resize = new ResizeObserver(later)
  resize.observe(scroller)
  resize.observe(table)
  return {
    el: table,
    mark,
    reveal: (cell) => {
      const zoom = table.getBoundingClientRect().width / table.offsetWidth || 1
      scroller.scrollTop += table.getBoundingClientRect().top - scroller.getBoundingClientRect().top + cell.r * ROW * zoom - scroller.clientHeight / 2
      draw()
      bringIn(cell)
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', later)
      resize.disconnect()
    }
  }
}
