// Menus with a gamepad: stick or d-pad moves the focus, A selects, B goes back, Start pauses.
// It works on every visible screen, by the place of the buttons on the screen, so menus need no extra code.
import { PAD, type PadInput } from './gamepad'
import { sound } from '../audio/sound'

export type Dir = 'up' | 'down' | 'left' | 'right'
export type Box = { x: number; y: number; w: number; h: number }

/** Index of the best box from `from` in a direction, or -1. */
export function nextFocus(from: Box, boxes: readonly Box[], dir: Dir): number {
  const cx = from.x + from.w / 2
  const cy = from.y + from.h / 2
  const horiz = dir === 'left' || dir === 'right'
  const sign = dir === 'right' || dir === 'down' ? 1 : -1
  let best = -1
  let score = Infinity
  boxes.forEach((b, i) => {
    const bx = b.x + b.w / 2
    const by = b.y + b.h / 2
    const along = (horiz ? bx - cx : by - cy) * sign
    if (along < 4) return
    // gap between the two boxes on the other axis: 0 when they overlap (same row or column)
    const gap = horiz
      ? Math.max(0, Math.max(b.y - (from.y + from.h), from.y - (b.y + b.h)))
      : Math.max(0, Math.max(b.x - (from.x + from.w), from.x - (b.x + b.w)))
    const off = Math.abs(horiz ? by - cy : bx - cx)
    // the free distance counts, not the centre: a big card next to a small button is near
    const edge = Math.max(0, along - (horiz ? from.w + b.w : from.h + b.h) / 2)
    const s = edge + gap * 4 + off * 0.35 + along * 0.1
    if (s < score) {
      score = s
      best = i
    }
  })
  return best
}

const FOCUS = 'button:not([disabled]),input,select,a[href],[tabindex="0"]'
const shown = (e: Element | null): e is HTMLElement => e instanceof HTMLElement && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'

export class MenuNav {
  private dir: Dir | null = null
  private repeat = 0
  /** Back button: the pad works in the training panel */
  private panel = false

  /** The screen on top that has the input, or null in a fight. */
  scope(): HTMLElement | null {
    for (const q of ['#bk-victory', '#bk-pause', '#bk-rooms', '#startmenu .pop', '#startmenu']) {
      const e = document.querySelector(q)
      if (shown(e)) return e
    }
    if (this.panel) {
      const e = document.getElementById('trainpanel')
      if (shown(e) && !e.classList.contains('closed')) return e
      this.panel = false
    }
    return null
  }

  update(dt: number, pad: PadInput): void {
    const hit = (b: number): boolean => pad.pressed.includes(b)
    if (pad.pressed.length) sound.unlock()
    if (hit(PAD.BACK)) this.togglePanel()
    const scope = this.scope()
    if (!scope) {
      const intro = document.getElementById('bk-intro')
      if (hit(PAD.A) && shown(intro) && intro.onclick) intro.click()
      else if (hit(PAD.START)) window.dispatchEvent(new CustomEvent('bk:pause'))
      return
    }
    if (hit(PAD.START)) {
      if (scope.id === 'bk-pause') window.dispatchEvent(new CustomEvent('bk:pause'))
      else (scope.querySelector<HTMLElement>('.go .bk-cta') ?? scope.querySelector<HTMLElement>('.bk-cta'))?.click()
      return
    }
    if (hit(PAD.B)) return this.back(scope)
    if (hit(PAD.A)) {
      const e = this.focused(scope)
      if (e) {
        e.click()
        // the page can rebuild its buttons after a click
        if (!e.isConnected) this.focused(this.scope() ?? scope)
      }
      return
    }
    if (hit(PAD.LB) || hit(PAD.RB)) this.tab(scope, hit(PAD.RB) ? 1 : -1)
    const d = this.direction(pad)
    if (d !== this.dir) {
      this.dir = d
      this.repeat = 0.36
      if (d) this.go(scope, d)
    } else if (d && (this.repeat -= dt) <= 0) {
      this.repeat = 0.11
      this.go(scope, d)
    }
  }

  private direction(pad: PadInput): Dir | null {
    if (pad.isDown(PAD.UP)) return 'up'
    if (pad.isDown(PAD.DOWN)) return 'down'
    if (pad.isDown(PAD.LEFT)) return 'left'
    if (pad.isDown(PAD.RIGHT)) return 'right'
    if (Math.hypot(pad.lx, pad.ly) < 0.5) return null
    return Math.abs(pad.lx) > Math.abs(pad.ly) ? (pad.lx > 0 ? 'right' : 'left') : pad.ly > 0 ? 'down' : 'up'
  }

  /** The element with the focus; if there is none in this screen, give it to a sensible one. */
  private focused(scope: HTMLElement): HTMLElement | null {
    const a = document.activeElement
    if (a instanceof HTMLElement && a !== document.body && scope.contains(a) && shown(a)) return a
    const e = [...scope.querySelectorAll<HTMLElement>('.card.on,.mini.on,.bk-cta')].find(shown) ?? [...scope.querySelectorAll<HTMLElement>(FOCUS)].find(shown) ?? null
    e?.focus()
    return e
  }

  private go(scope: HTMLElement, d: Dir): void {
    const had = document.activeElement
    const cur = this.focused(scope)
    if (!cur) return
    // the first push only shows where the focus is
    if (had !== cur) return
    if (cur instanceof HTMLInputElement && cur.type === 'range' && (d === 'left' || d === 'right')) {
      const step = (Number(cur.max || 100) - Number(cur.min || 0)) / 20
      cur.value = String(Number(cur.value) + (d === 'right' ? step : -step))
      cur.dispatchEvent(new Event('input', { bubbles: true }))
      return
    }
    const all = [...scope.querySelectorAll<HTMLElement>(FOCUS)].filter(e => e !== cur && shown(e))
    const box = (e: HTMLElement): Box => {
      const r = e.getBoundingClientRect()
      return { x: r.x, y: r.y, w: r.width, h: r.height }
    }
    const i = nextFocus(box(cur), all.map(box), d)
    const to = all[i]
    if (!to) return
    to.focus()
    to.scrollIntoView({ block: 'nearest' })
    sound.uiHover()
  }

  /** LB and RB: the tab before or after, where a screen has tabs. */
  private tab(scope: HTMLElement, step: number): void {
    const tabs = [...scope.querySelectorAll<HTMLElement>('.tabs .bk-btn,.bk-ctl-tabs .bk-btn')].filter(shown)
    const i = tabs.findIndex(t => t.classList.contains('on'))
    const t = tabs[i + step]
    if (t) t.click()
  }

  private back(scope: HTMLElement): void {
    if (scope.id === 'trainpanel') return this.togglePanel()
    if (scope.id === 'bk-pause') return void window.dispatchEvent(new CustomEvent('bk:pause'))
    if (!scope.classList.contains('pop')) return
    // the sheet closes with Esc
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape', key: 'Escape' }))
    this.focused(this.scope() ?? scope)
  }

  /** Training room: open or close the side panel, the same as the Tab key. */
  private togglePanel(): void {
    const p = document.getElementById('trainpanel')
    if (!p || this.scopeIsScreen()) return
    const closed = p.classList.contains('closed')
    this.panel = closed || !this.panel
    if (this.panel && !closed) return void this.focused(p) // it was open already: take the focus
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', key: 'Tab' }))
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab', key: 'Tab' }))
    if (closed) this.focused(p)
  }

  private scopeIsScreen(): boolean {
    const s = this.scope()
    return s !== null && s.id !== 'trainpanel'
  }
}
