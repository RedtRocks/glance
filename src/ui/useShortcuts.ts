import { useEffect } from 'preact/hooks'
import { comboFromEvent } from '../core/shortcuts'
import { isPageReloadKey, isPageZoomKey } from '../core/pageZoom'
import { isTauri, setFullscreen } from '../platform'
import { activeDoc } from '../state/documents'
import { commandForCombo, isEnabled, isVisible, runCommand } from '../state/commands'
import { contextMenu, menuOpen, slideshow } from '../state/ui'
import { modalShown } from './dialogs/Dialog'
import { editingId, selectedId, setTool, spaceHeld, tool } from '../state/markupState'
import { imageSelection, straighten } from '../state/imageState'

/** Keys that must keep their text-editing meaning inside inputs. */
const TEXT_KEYS = new Set(['Ctrl+A', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Home', 'End', 'Delete', 'Backspace', 'PageUp', 'PageDown', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X'])

function modalOpen(): boolean {
  return modalShown() || slideshow.peek() || !!editingId.peek() || !!straighten.peek()
}

/** Fields that take typing, where single-key shortcuts must not fire. */
function typingIn(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
}

function scrollsSideways(): boolean {
  const el = document.querySelector('.image-view, .pdf-scroller, .office-scroller')
  return !!el && el.scrollWidth > el.clientWidth + 1
}

export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (modalOpen()) return
      // Hold Space to pan with the hand, whatever the tool (Photoshop, Figma, Acrobat).
      // Buttons and links keep Space for pressing.
      if (e.code === 'Space' && !e.ctrlKey && !e.altKey && !typingIn(e.target) && !(e.target as HTMLElement).closest?.('button, a, [role="button"]')) {
        e.preventDefault()
        spaceHeld.value = true
        return
      }
      if (e.key === 'Escape' && (tool.peek() !== 'select' || selectedId.peek() || imageSelection.peek())) {
        if (imageSelection.peek()) imageSelection.value = null
        else if (tool.peek() !== 'select') setTool('select')
        selectedId.value = null
        return
      }
      // Left to do for Escape: out of full screen, as in every video player and browser.
      if (e.key === 'Escape' && isTauri && !typingIn(e.target) && !menuOpen.peek() && !contextMenu.peek()) void setFullscreen(false)
      const combo = comboFromEvent(e)
      if (!combo) return
      const editing = typingIn(e.target)
      // Function keys never type anything, so F3 and F11 work in fields too.
      if (editing && (TEXT_KEYS.has(combo) || (!combo.includes('Ctrl') && !/^(Shift\+)?F\d+$/.test(combo)))) return
      // Let the text layer keep native copy.
      if (combo === 'Ctrl+C' && !(activeDoc.peek()?.kind === 'image' && getSelection()?.isCollapsed !== false)) return
      // Left and Right turn pages only where they have nothing to scroll or move through.
      if ((combo === 'Left' || combo === 'Right') && (e.defaultPrevented || menuOpen.peek() || contextMenu.peek() || scrollsSideways() || (e.target as HTMLElement).closest?.('[role="tab"], [role="slider"], [role="radio"]'))) return
      // Holding a tool key doesn't keep cycling through its group.
      if (e.repeat && /^[A-Z]$/.test(combo)) return
      const id = commandForCombo(combo)
      // Keys that also scroll (PageDown, Home, the arrows) keep doing that in files without pages.
      if (!id || (!/Ctrl|Alt|F\d/.test(combo) && !(isVisible(id) && isEnabled(id)))) return
      e.preventDefault()
      void runCommand(id)
    }
    const release = (e: KeyboardEvent | FocusEvent): void => {
      if (e.type === 'blur' || (e as KeyboardEvent).code === 'Space') spaceHeld.value = false
    }
    // Touchpad pinch needs WebView2's zoom controls on (see core/pageZoom); keep them
    // from zooming the whole window. Views that zoom handle Ctrl+wheel before this.
    const noPageZoomKey = (e: KeyboardEvent): void => {
      if (isPageZoomKey(e) || (isTauri && isPageReloadKey(e))) e.preventDefault()
    }
    const noPageZoomWheel = (e: WheelEvent): void => {
      if (e.ctrlKey) e.preventDefault()
    }
    window.addEventListener('keydown', noPageZoomKey, true)
    window.addEventListener('wheel', noPageZoomWheel, { passive: false })
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('keydown', noPageZoomKey, true)
      window.removeEventListener('wheel', noPageZoomWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', release)
    }
  }, [])
}
