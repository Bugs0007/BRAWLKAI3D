// Keyboard and mouse to Intent. Click the game to lock the mouse; Esc frees it
// for menus and the lab panel.
// Keys: WASD move, Space jump, Shift move, Q air dash, C slide /
// ground pound / drop, X guard, LMB light, RMB heavy (hold to charge),
// E / F skills, R ultimate, V chord special, wheel zooms.
import { BTN, quantAxis, quantPitch, quantYaw, type Intent } from '../sim/input'

export class KeyboardMouse {
  yaw = 0
  pitch = -0.12
  sensitivity = 1
  private keys = new Set<string>()
  private mouse = 0
  onZoom: (d: number) => void = () => {}

  constructor(private readonly canvas: HTMLElement) {
    window.addEventListener('keydown', e => {
      if (isTyping(e.target)) return
      if (e.code === 'Space' || e.code === 'KeyQ') e.preventDefault()
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.mouse = 0
    })
    canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock?.()
    })
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    window.addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return
      const k = 0.0022 * this.sensitivity
      this.yaw -= e.movementX * k
      this.pitch = Math.max(-1.35, Math.min(1.35, this.pitch - e.movementY * k))
    })
    canvas.addEventListener('mousedown', e => {
      if (document.pointerLockElement === canvas) this.mouse |= 1 << e.button
    })
    window.addEventListener('mouseup', e => (this.mouse &= ~(1 << e.button)))
    canvas.addEventListener('wheel', e => this.onZoom(e.deltaY), { passive: true })
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas
  }

  sample(): Intent {
    const k = this.keys
    let buttons = 0
    if (k.has('Space')) buttons |= BTN.JUMP
    if (k.has('KeyC')) buttons |= BTN.CROUCH
    if (k.has('ShiftLeft') || k.has('ShiftRight')) buttons |= BTN.SHIFT
    if (k.has('KeyQ')) buttons |= BTN.DASH
    if (k.has('KeyX')) buttons |= BTN.GUARD
    if (k.has('KeyE')) buttons |= BTN.SKILL1
    if (k.has('KeyF')) buttons |= BTN.SKILL2
    if (k.has('KeyR')) buttons |= BTN.ULT
    if (k.has('KeyV')) buttons |= BTN.SPECIAL
    if (this.mouse & 1) buttons |= BTN.LIGHT
    if (this.mouse & 4) buttons |= BTN.HEAVY
    const mx = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0)
    const mz = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0)
    return { buttons, mx: quantAxis(mx), mz: quantAxis(mz), yaw: quantYaw(this.yaw), pitch: quantPitch(this.pitch) }
  }
}

function isTyping(t: EventTarget | null): boolean {
  return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
}
