import { effect, signal } from '@preact/signals'
import { pathKey } from '../core/paths'
import { readRecent, withRecent, type Recent } from '../core/recent'
import * as platform from '../platform'
import { settings } from './settings'

const KEY = 'glance.recent.v1'

function load(): Recent[] {
  try {
    return readRecent(localStorage.getItem(KEY))
  } catch {
    return []
  }
}

/** Kept on this PC only. The browser version can't open a file again by its path, so it has none. */
export const recent = signal<Recent[]>(platform.isTauri ? load() : [])

const same = (a: string, b: string): boolean => pathKey(a, platform.pathPolicy) === pathKey(b, platform.pathPolicy)

function save(list: Recent[]): void {
  recent.value = list
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    /* storage unavailable: the list lasts until Glance closes */
  }
}

export function noteOpened(path: string): void {
  // Another window may have added to the list since.
  if (platform.isTauri && settings.peek().recentFiles) save(withRecent(load(), path, Date.now(), same))
}

export function forgetRecent(path: string): void {
  save(load().filter((r) => !same(r.path, path)))
}

export function clearRecent(): void {
  save([])
}

if (platform.isTauri) {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) recent.value = load()
  })
  effect(() => {
    if (!settings.value.recentFiles && recent.peek().length) clearRecent()
  })
}
