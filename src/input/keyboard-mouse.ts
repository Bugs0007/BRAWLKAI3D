// Keyboard and mouse to Intent (one of the sources of src/input/hub.ts). Click the game to lock the mouse; Esc frees it
// for menus and the lab panel.
// Keys: WASD move, Space jump, Shift move, C slide /
// ground pound / drop, Caps Lock (or X) block, LMB light, RMB heavy (hold to charge),
// Q: lock on an enemy. Z or middle mouse: grab. E / F skills, R ultimate, V dragon or chord special, 1 / 2 attack skills,
// 3 / 4 defence skills, wheel zooms, G first person.
import { BTN, quantAxis, quantPitch, quantYaw, type Intent } from '../sim/input'

export class KeyboardMouse {
  yaw = 0
  pitch = -0.12
  sensitivity = 1
  private keys = new Set<string>()
  private mouse = 0
  /** pressed since the last sim tick: a tap shorter than one tick still counts */
  private taps = new Set<string>()
  private clicks = 0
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
      if (e.code === 'Space' || e.code === 'CapsLock') e.preventDefault()
      this.keys.add(e.code)
      if (!e.repeat) this.taps.add(e.code)
      if (e.code === 'KeyQ' && !e.repeat) this.onLock()
      if (e.code === 'KeyG' && !e.repeat) this.onView()
    })
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.used()
      this.mouse = 0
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
        this.mouse |= 1 << e.button
        this.clicks |= 1 << e.button
        if (e.button === 1) {
          e.preventDefault()
        }
      }
    })
    window.addEventListener('mouseup', e => (this.mouse &= ~(1 << e.button)))
    canvas.addEventListener('wheel', e => this.onZoom(e.deltaY), { passive: true })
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
    this.clicks = 0
  }

  sample(): Intent {
    const k = { has: (c: string): boolean => this.keys.has(c) || this.taps.has(c) }
    const mouse = this.mouse | this.clicks
    let buttons = 0
    if (k.has('Space')) buttons |= BTN.JUMP
    if (k.has('KeyC')) buttons |= BTN.CROUCH
    if (k.has('ShiftLeft') || k.has('ShiftRight')) buttons |= BTN.SHIFT
    if (k.has('CapsLock') || k.has('KeyX')) buttons |= BTN.GUARD
    if (k.has('KeyE')) buttons |= BTN.SKILL1
    if (k.has('KeyT')) buttons |= BTN.POWER
    if (k.has('KeyF')) buttons |= BTN.SKILL2
    if (k.has('KeyR')) buttons |= BTN.ULT
    if (k.has('KeyV')) buttons |= BTN.SPECIAL
    if (k.has('Digit1')) buttons |= BTN.ART1
    if (k.has('Digit2')) buttons |= BTN.ART2
    if (k.has('Digit3')) buttons |= BTN.WARD1
    if (k.has('Digit4')) buttons |= BTN.WARD2
    if (k.has('KeyZ') || mouse & 2) buttons |= BTN.GRAB
    if (mouse & 1) buttons |= BTN.LIGHT
    if (mouse & 4) buttons |= BTN.HEAVY
    const mx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0)
    const mz = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0)
    return { buttons, mx: quantAxis(mx), mz: quantAxis(mz), yaw: quantYaw(this.yaw), pitch: quantPitch(this.pitch) }
  }
}

/** One mouse event that is far larger than the moves before it. usual: running size of the moves, px. */
export const isSpike = (m: number, usual: number): boolean => m > 160 && m > usual * 7

function isTyping(t: EventTarget | null): boolean {
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
}
