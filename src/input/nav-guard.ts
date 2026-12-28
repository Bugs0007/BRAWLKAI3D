// The thumb buttons of a mouse go back and forward in the browser. In a fight that ends the match. Two walls against it:
// 1. the page takes the events of these buttons for itself (keyboard-mouse.ts makes keys out of them)
// 2. some mouse programs (Logitech, Razer ...) do not send a mouse button at all. They tell the browser itself to go back. So while
//    a match runs there are false pages of the same game before and after the real one: the browser goes "back" to the game, and
//    the guard makes a press of the thumb button out of it.
// In the menus the back button works as always.
const DEEP = 3

export class NavGuard {
  private on = false
  /** our own way back to the middle comes as an event too */
  private mine = 0
  private lastReal = -1e9

  /** the game gets this press: Mouse3 (back) or Mouse4 (forward) */
  press: (code: 'Mouse3' | 'Mouse4') => void = () => {}

  constructor() {
    const eat = (e: MouseEvent): void => {
      if (e.button < 3) return
      this.lastReal = performance.now()
      e.preventDefault()
    }
    for (const t of ['mousedown', 'mouseup', 'auxclick', 'pointerdown', 'pointerup'] as const) window.addEventListener(t, eat as EventListener, { capture: true })
    window.addEventListener('keydown', e => {
      if (e.code === 'BrowserBack' || e.code === 'BrowserForward' || e.key === 'BrowserBack' || e.key === 'BrowserForward') e.preventDefault()
      // Alt + arrow does the same
      else if (this.on && e.altKey && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) e.preventDefault()
    }, true)
    window.addEventListener('popstate', e => this.moved(e))
    // the mouse belongs to the game: a match runs
    document.addEventListener('pointerlockchange', () => document.pointerLockElement && this.hold())
  }

  /** A match runs. Call it with a press of the player, or the browser skips the false pages. */
  hold(): void {
    if (this.on) return
    this.on = true
    this.arm()
  }

  /** Put the false pages there (also for the screen of the keys). */
  arm(): void {
    if (at() !== null) return
    // [-3 -2 -1] 0 [1 2 3], and to the middle
    try {
      history.replaceState({ ...(history.state as object | null), bk: -DEEP }, '')
      for (let k = -DEEP + 1; k <= DEEP; k++) history.pushState({ bk: k }, '')
      this.mine++
      history.go(-DEEP)
    } catch {
      this.on = false
    }
  }

  private moved(e: PopStateEvent): void {
    const k = at(e.state)
    if (this.mine > 0) {
      this.mine--
      return
    }
    if (k === null || k === 0) return
    if (this.on || CATCH.on) {
      this.mine++
      history.go(-k)
      // the page has seen the real button already
      if (performance.now() - this.lastReal <= 250) return
      const code = k < 0 ? 'Mouse3' : 'Mouse4'
      if (CATCH.on) CATCH.on(code)
      else this.press(code)
      return
    }
    // a menu: really back
    if (k < 0) history.go(-(DEEP + k) - 1)
  }
}

/** The screen for the keys waits for a button (render/ui/remap.ts). */
export const CATCH: { on: ((code: string) => void) | null } = { on: null }

const at = (s: unknown = history.state): number | null => {
  const k = (s as { bk?: unknown } | null)?.bk
  return typeof k === 'number' ? k : null
}

export const guard: NavGuard | null = typeof window === 'undefined' || typeof history === 'undefined' || typeof document === 'undefined' ? null : new NavGuard()
