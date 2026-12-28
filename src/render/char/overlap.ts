// Overlap: the parts of the body that do not lead a move come after it on springs, as in a real body. The hips and the limb of the
// blow follow the key poses exactly; the head, the free arm and, in the air, the free leg trail behind, swing past and settle.
// That turns a row of poses into one motion. Works on the pose numbers of actor-rig.ts, render only.
import { AT, NP, type Params } from './actor-rig'

/** speed of the spring (rad/s), damping (1 = no swing past) */
const ARM = [30, 0.52] as const
const HEAD = [26, 0.5] as const
const CHEST = [38, 0.55] as const
const HIPS = [44, 0.6] as const
const LEG = [30, 0.55] as const

export class Overlap {
  private x: Params = new Float64Array(NP)
  private v: Params = new Float64Array(NP)
  private w = 0

  /** Start from the pose that is on the screen now. */
  from(p: Params): void {
    this.x.set(p)
    this.v.fill(0)
  }

  /**
   * o: the pose of this frame, changed in place. side: the limb of the blow is right (1) or left (-1), 0: both.
   * kick: a leg blow. air: 0..1. on: how much of the lag shows (0 = none). cast: a skill, where both arms may swing past and settle.
   */
  run(o: Params, dt: number, side: number, kick: boolean, air: number, on: number, cast = false): void {
    this.w += (on - this.w) * (1 - Math.exp(-dt * 20))
    const h = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(h / 0.009))
    const go = (at: number, len: number, [f, z]: readonly [number, number], k: number): void => {
      for (let i = at; i < at + len; i++) {
        for (let q = 0; q < n; q++) {
          const s = h / n
          this.v[i]! += ((o[i]! - this.x[i]!) * f * f - this.v[i]! * 2 * z * f) * s
          this.x[i]! += this.v[i]! * s
        }
        o[i]! += (this.x[i]! - o[i]!) * k * this.w
      }
    }
    go(AT.h, 3, HEAD, 0.85)
    go(AT.s, 3, CHEST, 0.7)
    go(AT.pr, 3, HIPS, 0.55)
    go(AT.p, 3, HIPS, 0.45)
    // the arm that does not strike. After a kick both arms are free: they keep the balance
    const lead = kick || side === 0 ? 0 : side
    const none = side === 0 && !kick ? (cast ? 0.6 : 0) : 0.85, r = lead > 0 ? 0 : none, l = lead < 0 ? 0 : none
    go(AT.hr, 3, ARM, r)
    go(AT.hl, 3, ARM, l)
    go(AT.er, 3, ARM, r)
    go(AT.el, 3, ARM, l)
    go(AT.wr, 2, ARM, r)
    go(AT.wl, 2, ARM, l)
    // in the air the free leg swings against the blow
    const fr = kick && side > 0 ? 0 : 0.8 * air, fl = kick && side < 0 ? 0 : 0.8 * air
    go(AT.fr, 3, LEG, fr)
    go(AT.fl, 3, LEG, fl)
  }
}
