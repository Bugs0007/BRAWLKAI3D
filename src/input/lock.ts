// Lock the camera on an enemy. Q, middle mouse or R3 turns it on and off.
// Auto lock (settings): an attack locks the enemy in front for some seconds.
// It only turns the yaw and pitch that go into the Intent. The sim does not know it.
import { aimTarget, wrap, type AimFighter } from './aim-help'

const RANGE = 45
/** auto lock stays this long after the last attack, seconds */
const AUTO_STAY = 2.2
/** a quick mouse or stick move to the side changes the target: radians, inside FLICK_T seconds */
const FLICK = 0.55
const FLICK_T = 0.22

export type LockFighter = AimFighter & { act?: string | number }

export class LockOn {
  /** id of the locked enemy, -1 = none */
  id = -1
  /** the player pressed the key (not the auto lock) */
  hard = false
  private left = 0
  private flick = 0
  private flickT = 0
  /** the player turns the camera himself: the auto lock waits */
  private hand = 0

  /** Q: lock the best enemy, or let go. */
  toggle(yaw: number, me: LockFighter, all: readonly LockFighter[]): void {
    if (this.id >= 0 && this.hard) return this.clear()
    const t = this.id >= 0 ? this.id : this.pick(yaw, me, all, Math.PI)
    if (t < 0) return
    this.id = t
    this.hard = true
  }

  clear(): void {
    this.id = -1
    this.hard = false
    this.flick = 0
  }

  /** The enemy nearest to the middle of the view, near ones first. cone: half angle. side: only that way round (-1 right, 1 left). */
  private pick(yaw: number, me: LockFighter, all: readonly LockFighter[], cone: number, side = 0): number {
    let best = -1, score = Infinity
    for (const f of all) {
      if (f.id === me.id || f.team === me.team || f.hp <= 0 || f.owner === me.id || (side !== 0 && f.id === this.id)) continue
      const d = Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z)
      if (d > RANGE) continue
      const err = wrap(Math.atan2(-(f.pos.x - me.pos.x), -(f.pos.z - me.pos.z)) - yaw)
      if (Math.abs(err) > cone || (side !== 0 && Math.sign(err) !== side)) continue
      const s = side !== 0 ? Math.abs(err) * 10 + d * 0.05 : d * (1 + 1.5 * Math.abs(err))
      if (s < score) {
        score = s
        best = f.id
      }
    }
    return best
  }

  /**
   * Once per frame. moved: how much the player turned the yaw in this frame (radians). attack: an attack button is down.
   * Returns the turn for this frame.
   */
  update(dt: number, yaw: number, pitch: number, moved: number, attack: boolean, auto: boolean, me: LockFighter, all: readonly LockFighter[]): { yaw: number; pitch: number } {
    const none = { yaw: 0, pitch: 0 }
    if (me.hp <= 0) return none // keep a hard lock over a knock-out
    this.hand = Math.abs(moved) > 0.012 ? 0.45 : Math.max(0, this.hand - dt)
    if (attack && auto) {
      if (this.id < 0 && this.hand <= 0) {
        const t = aimTarget(yaw, pitch, me, all)
        if (t) this.id = this.pick(yaw, me, all, 1)
      }
      this.left = AUTO_STAY
    }
    if (this.id < 0) return none
    let t = all.find(f => f.id === this.id)
    const far = (f: LockFighter): boolean => Math.hypot(f.pos.x - me.pos.x, f.pos.z - me.pos.z) > RANGE * 1.25
    if (!t || t.hp <= 0 || far(t)) {
      // the next enemy, or let go
      const n = this.hard ? this.pick(yaw, me, all, Math.PI) : -1
      if (n < 0) {
        if (!this.hard || !t || t.hp > 0) this.clear() // 1v1: wait for him to come back
        return none
      }
      this.id = n
      t = all.find(f => f.id === n)!
    }
    if (!this.hard) {
      this.left -= dt
      // the hand of the player wins over the auto lock
      if (this.left <= 0 || !auto || this.hand > 0) {
        this.clear()
        return none
      }
    } else {
      this.flickT -= dt
      if (this.flickT <= 0) {
        this.flickT = FLICK_T
        this.flick = 0
      }
      this.flick += moved
      if (Math.abs(this.flick) > FLICK) {
        const n = this.pick(yaw, me, all, Math.PI, Math.sign(this.flick))
        this.flick = 0
        this.flickT = 0.4
        if (n >= 0) {
          this.id = n
          t = all.find(f => f.id === n)!
        }
      }
    }
    const dx = t.pos.x - me.pos.x, dy = t.pos.y - me.pos.y, dz = t.pos.z - me.pos.z
    const d = Math.hypot(dx, dz)
    // right over or under him: the direction means nothing, keep the view
    if (d < 0.7) return none
    const want = Math.atan2(-dx, -dz)
    // look a little down, as in normal play; high enemies lift the view, but never to the sky
    const up = Math.max(-0.75, Math.min(0.7, Math.atan2(dy, Math.max(d, 3)) - 0.1))
    const near = Math.min(1, d / 2.5) // slower when very close, so side steps do not whip the camera
    const k = 1 - Math.exp(-(this.hard ? 9 : 5) * near * dt)
    const cap = (this.hard ? 7 : 3.2) * dt
    const lim = (v: number): number => Math.max(-cap, Math.min(cap, v))
    return { yaw: lim(wrap(want - yaw) * k), pitch: lim((up - pitch) * k * 0.7) }
  }
}
