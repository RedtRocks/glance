/** Recently opened files, newest first: what the start screen and File menu offer. */
export interface Recent {
  path: string
  opened: number
}

export const RECENT_MAX = 12

export function withRecent(list: Recent[], path: string, now: number, same: (a: string, b: string) => boolean): Recent[] {
  return [{ path, opened: now }, ...list.filter((r) => !same(r.path, path))].slice(0, RECENT_MAX)
}

/** An edited or half-written list can't break the start screen. */
export function readRecent(raw: string | null): Recent[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(list) ? list.filter((r): r is Recent => typeof r?.path === 'string' && typeof r?.opened === 'number').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}
