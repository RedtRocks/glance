/** The order files are shown in, like Explorer: "IMG 2" before "IMG 10", whatever the case. */
export function sortNames(paths: string[], nameOf: (path: string) => string): string[] {
  const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return [...paths].sort((a, b) => order.compare(nameOf(a), nameOf(b)) || (a < b ? -1 : 1))
}

/** The file `step` places on from `path`, going round at the ends; null when it is the only one. */
export function neighbour(paths: string[], path: string, step: 1 | -1, same: (a: string, b: string) => boolean): string | null {
  const i = paths.findIndex((p) => same(p, path))
  // Renamed or deleted meanwhile: start from the first.
  if (i < 0) return paths[0] ?? null
  return paths.length < 2 ? null : paths[(i + step + paths.length) % paths.length]
}
