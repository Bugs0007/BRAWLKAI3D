// Fingers to Intent: a stick under the left thumb, camera drag on the right half, round buttons.
// This file has no page code, so it can be tested. The buttons are drawn in src/render/ui/touch-ui.ts.
import { device, inputSettings, speedFactor } from './device'

/** how far the stick goes, CSS pixels at scale 1 */
export const STICK_R = 56
/** camera turn for one CSS pixel, radians */
const TURN = 0.0058

type Finger = { kind: 'stick' | 'look' | 'button'; button: number; x: number; y: number; ox: number; oy: number }

export class TouchInput {
  mx = 0
  mz = 0
  /** the stick on screen, or null */
  stick: { ox: number; oy: number; x: number; y: number } | null = null
  /** size of the buttons and the stick on this screen */
  scale = 1
  /** a finger moved the camera a moment ago, seconds */
  lookT = 0
  private fingers = new Map<number, Finger>()
  private taps = 0
  private yaw = 0
  private pitch = 0

  /** button: a BTN bit, or 0 for the free screen. left: the finger is on the stick side. */
  down(id: number, x: number, y: number, button: number, left: boolean): void {
    device.use('touch')
    const kind = button ? 'button' : left ? 'stick' : 'look'
    // one thumb per stick
    if (kind === 'stick' && [...this.fingers.values()].some(f => f.kind === 'stick')) return
    this.fingers.set(id, { kind, button, x, y, ox: x, oy: y })
    if (button) this.taps |= button
    if (kind === 'stick') this.stick = { ox: x, oy: y, x, y }
  }

  move(id: number, x: number, y: number): void {
    const f = this.fingers.get(id)
    if (!f) return
    const dx = x - f.x
    const dy = y - f.y
    f.x = x
    f.y = y
    if (f.kind === 'stick') {
      const r = STICK_R * this.scale
      const d = Math.hypot(x - f.ox, y - f.oy)
      // the base follows a thumb that goes too far
      if (d > r * 1.35) {
        const k = (d - r * 1.35) / d
        f.ox += (x - f.ox) * k
        f.oy += (y - f.oy) * k
      }
      const vx = x - f.ox
      const vy = y - f.oy
      const m = Math.hypot(vx, vy)
      const tilt = Math.min(1, Math.max(0, (m / r - 0.14) / 0.72))
      this.mx = m ? (vx / m) * tilt : 0
      this.mz = m ? (-vy / m) * tilt : 0
      const s = Math.min(1, r / Math.max(1, m))
      this.stick = { ox: f.ox, oy: f.oy, x: f.ox + vx * s, y: f.oy + vy * s }
      return
    }
    // a finger that holds a button also aims, after it left the spot (a tap that slips does not turn the view)
    if (f.kind === 'button' && Math.hypot(x - f.ox, y - f.oy) < 12) return
    const k = TURN * speedFactor(inputSettings.touch) * (1 + Math.min(0.8, Math.hypot(dx, dy) / 45))
    this.yaw -= dx * k
    this.pitch -= dy * k * 0.72 * (inputSettings.invertY ? -1 : 1)
    if (dx || dy) this.lookT = 0.25
  }

  up(id: number): void {
    const f = this.fingers.get(id)
    if (!f) return
    this.fingers.delete(id)
    if (f.kind === 'stick') {
      this.stick = null
      this.mx = this.mz = 0
    }
  }

  /** Camera turn since the last call. */
  poll(dt: number): { yaw: number; pitch: number } {
    const r = { yaw: this.yaw, pitch: this.pitch }
    this.yaw = this.pitch = 0
    this.lookT = Math.max(0, this.lookT - dt)
    return r
  }

  get held(): number {
    let b = 0
    for (const f of this.fingers.values()) b |= f.button
    return b
  }

  get buttons(): number {
    return this.taps | this.held
  }

  used(): void {
    this.taps = 0
  }

  release(): void {
    this.fingers.clear()
    this.stick = null
    this.taps = 0
    this.mx = this.mz = this.yaw = this.pitch = 0
  }
}
