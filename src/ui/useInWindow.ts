import type { RefObject } from 'preact'
import { useLayoutEffect } from 'preact/hooks'

const EDGE = 8

/**
 * Keeps an open menu or flyout inside the window: moved sideways when it would run off
 * the edge, scrolling when it is taller than the room it has.
 */
export function useInWindow(ref: RefObject<HTMLElement>): void {
  useLayoutEffect(() => {
    const fit = (): void => {
      const el = ref.current
      if (!el || getComputedStyle(el).position === 'static') return
      el.style.marginLeft = el.style.maxHeight = el.style.overflowY = ''
      // The opening animation starts a few pixels off; measure where it ends.
      el.style.animation = 'none'
      const r = el.getBoundingClientRect()
      const shift = r.right > innerWidth - EDGE ? innerWidth - EDGE - r.right : r.left < EDGE ? EDGE - r.left : 0
      if (shift) el.style.marginLeft = `${shift}px`
      const room = r.top < EDGE ? r.bottom - EDGE : innerHeight - EDGE - r.top
      if (r.height > room) {
        el.style.maxHeight = `${room}px`
        el.style.overflowY = 'auto'
      }
      el.style.animation = ''
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
}
