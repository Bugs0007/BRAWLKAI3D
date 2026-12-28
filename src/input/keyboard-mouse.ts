// Keyboard and mouse to Intent (one of the sources of src/input/hub.ts). Click the game to lock the mouse; Esc frees it
// for menus and the lab panel.
// Which key does what: binds.ts. The player can change it. Mouse buttons are keys too (Mouse0 ...). The wheel zooms.
import { BIT, binds, type Act } from './binds'
import { quantAxis, quantPitch, quantYaw, type Intent } from '../sim/input'

export class KeyboardMouse {
  yaw = 0
  pitch = -0.12
  sensitivity = 1
  private keys = new Set<string>()
  /** pressed since the last sim tick: a tap shorter than one tick still counts */
  private taps = new Set<string>()
  onZoom: (d: number) => void = () => {}
  /** Q: lock on an enemy */
  onLock: () => void = () => {}
  /** G: first person or behind the hero */
  onView: () => void = () => {}
  /** false moves right after the lock are ignored */
  private skip = 0
  private usual = 20

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (isTyping(e.target)) return
      // a key of the game does nothing else in the browser (search, scroll)
      if (e.code === 'Space' || e.code === 'CapsLock' || (this.locked && binds.actOf(e.code))) e.preventDefault()
      this.keys.add(e.code)
      if (!e.repeat) this.press(e.code)
    })
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.used()
    })
    canvas.addEventListener('click', e => {
      if ((e as PointerEvent).pointerType === 'touch') return
      if (document.pointerLockElement !== canvas) this.grab()
    })
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    window.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return
      // Windows and Chrome sometimes report one huge false move when a frame is slow: that would spin the camera
      const m = Math.max(Math.abs(e.movementX), Math.abs(e.movementY))
      if (this.skip > 0) {
        this.skip--
        return
      }
      if (isSpike(m, this.usual)) {
        this.usual = Math.min(600, this.usual * 1.6) // a real fast flick has more than one such event
        return
      }
      this.usual += (Math.max(12, m) - this.usual) * 0.2
      const k = 0.0022 * this.sensitivity
      this.yaw -= e.movementX * k
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - e.movementY * k))
    })
    canvas.addEventListener('mousedown', e => {
      if (document.pointerLockElement === canvas) {
        this.keys.add(`Mouse${e.button}`)
        this.press(`Mouse${e.button}`)
        if (e.button > 0) e.preventDefault()
      }
    })
    window.addEventListener('mouseup', e => {
      this.keys.delete(`Mouse${e.button}`)
      // the thumb buttons go back and forward in the browser
      if (e.button > 2 && this.locked) e.preventDefault()
    })
    canvas.addEventListener('wheel', e => this.onZoom(e.deltaY), { passive: true })
  }

  /** A button that the browser only tells us about when it is over (nav-guard.ts): it stays down for a moment, so a block blocks. */
  virtual(code: string, ms = 420): void {
    this.keys.add(code)
    this.press(code)
    window.setTimeout(() => this.keys.delete(code), ms)
  }

  private press(code: string): void {
    this.taps.add(code)
    const a = binds.actOf(code)
    if (a === 'lock') this.onLock()
    if (a === 'view') this.onView()
  }

  /** Lock the mouse. Raw movement if the browser has it: no Windows acceleration, no false jumps. */
  private grab(): void {
    this.skip = 1
    const ask = this.canvas.requestPointerLock as unknown as ((o?: object) => Promise<void> | undefined) | undefined
    try {
      ask?.call(this.canvas, { unadjustedMovement: true })?.catch?.(() => ask.call(this.canvas)?.catch?.(() => {}))
    } catch {
      ask?.call(this.canvas)
    }
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas
  }

  /** Call after a sim tick used the sample. */
  used(): void {
    this.taps.clear()
  }

  sample(): Intent {
    const down = { has: (c: string): boolean => this.keys.has(c) || this.taps.has(c) }
    const on = (a: Act): number => (binds.has(a, down) ? 1 : 0)
    let buttons = 0
    for (const a of BUTTONS) if (on(a)) buttons |= BIT[a]
    const mx = on('right') - on('left'), mz = on('fwd') - on('back')
    return { buttons, mx: quantAxis(mx), mz: quantAxis(mz), yaw: quantYaw(this.yaw), pitch: quantPitch(this.pitch) }
  }
}

const BUTTONS = (Object.keys(BIT) as Act[]).filter(a => BIT[a] > 0)

/** One mouse event that is far larger than the moves before it. usual: running size of the moves, px. */
export const isSpike = (m: number, usual: number): boolean => m > 160 && m > usual * 7

function isTyping(t: EventTarget | null): boolean {
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
}
