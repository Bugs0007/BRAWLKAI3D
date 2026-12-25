// Walking, running and sprinting of the finished heroes. One cycle for all speeds: each foot has a stance part, in which it
// stands still in the world (it moves back in the body exactly as fast as the body moves forward), and a swing part on key points.
// The phase runs with the distance, not with time, so feet never slide. Every hero has an own way to move (GAITS).
// Writes the same pose numbers as actor-poses.ts, so a run flows into a punch and back. No three.js, no garbage per frame.
import { AT, lerpParams, pose, type Key, type Params } from './actor-rig'
import { smooth, STANCE, type HeroId } from './actor-poses'
import { BRAKES_OF } from './poses-more'

type V3 = [number, number, number]
/** Hand at the front and at the back end of its swing, from the shoulder (arm lengths): right, up, forward. er: where the elbow points. */
type Arms = { front: V3; back: V3; er: V3; g: number; wr: [number, number] }
type Gait = {
  /** stride length, 1 = normal; feet apart (leg lengths from the middle) at a walk and at a run */
  stride: number; wide: number; wideRun: number
  /** hips lower than standing, at a walk and at a run; up and down of the hips */
  low: number; lowRun: number; bob: number
  /** forward lean of the hips at a walk and at a sprint; lean of the chest on top */
  lean: number; leanRun: number; chest: number
  /** hips turn and tilt, shoulders turn against them, body goes from foot to foot */
  yaw: number; roll: number; twist: number; sway: number
  /** how high the heel comes up behind and the knee in front */
  heel: number; knee: number
  /** 1 = runs on the front of the foot */
  toes: number
  walk: Arms; run: Arms
  /** the arms move this much against the legs; how much the left arm follows (1 = same as the right) */
  swing: number
  /** a hard drop on every step: weight */
  stomp: number
  /** own way of the left arm (Gale walks with one hand behind his back) */
  left?: Arms
}
export const GAITS: Record<HeroId, Gait> = {
  // hot head: short pumping arms, high knees, heels to the seat, a bounce in every step
  ember: {
    stride: 1, wide: 0.13, wideRun: 0.09, low: 0.05, lowRun: 0.13, bob: 1.15, lean: 0.10, leanRun: 0.46, chest: 0.10, yaw: 0.20, roll: 0.06, twist: 0.42, sway: 0.03, heel: 1.05, knee: 1.12, toes: 0.8,
    walk: { front: [0.02, -0.38, 0.50], back: [0.20, -0.66, -0.16], er: [0.55, -0.1, -1], g: 0.8, wr: [-0.4, 0] },
    run: { front: [-0.12, -0.04, 0.56], back: [0.26, -0.40, -0.52], er: [0.45, 0.05, -1], g: 1, wr: [-0.3, 0] }, swing: 1, stomp: 0,
  },
  // The run of all four is a real sprint: forward lean, bent elbows that pump against the legs, knees up, heels to the seat, feet under
  // the hips. What is their own at a walk (hands behind the back, wide feet, trailing hands) fades out with the speed: in a sprint it
  // looked like a joke (Bhagath, 25 Dec 2026).
  // water: long smooth steps, flat open hands
  tide: {
    stride: 1.06, wide: 0.05, wideRun: 0.08, low: 0.04, lowRun: 0.12, bob: 0.95, lean: 0.03, leanRun: 0.43, chest: 0.08, yaw: 0.18, roll: 0.05, twist: 0.38, sway: 0.022, heel: 1.02, knee: 1.10, toes: 0.9,
    walk: { front: [0.18, -0.74, 0.30], back: [0.26, -0.82, -0.20], er: [0.8, 0, -0.6], g: -0.35, wr: [-0.7, 0.35] },
    run: { front: [-0.08, -0.06, 0.55], back: [0.23, -0.42, -0.50], er: [0.4, 0.05, -1], g: -0.55, wr: [-0.2, 0] }, swing: 1, stomp: 0,
  },
  // wind: farthest forward, highest knees, flat hands that cut the air, only the toes touch
  gale: {
    stride: 1.06, wide: 0.08, wideRun: 0.08, low: 0.02, lowRun: 0.13, bob: 1.1, lean: 0.04, leanRun: 0.56, chest: 0.06, yaw: 0.19, roll: 0.05, twist: 0.42, sway: 0.025, heel: 1.10, knee: 1.18, toes: 1,
    walk: { front: [0.14, -0.80, 0.26], back: [0.20, -0.86, -0.22], er: [0.6, 0, -1], g: 0, wr: [-0.2, 0.1] },
    run: { front: [-0.10, 0.02, 0.58], back: [0.24, -0.34, -0.60], er: [0.42, 0.08, -1], g: -0.75, wr: [-0.1, 0] }, swing: 1, stomp: 0,
    // at a walk only
    left: { front: [0.10, -0.60, -0.30], back: [0.10, -0.62, -0.34], er: [0.9, 0, -0.5], g: -0.3, wr: [0.8, 0.2] },
  },
  // a wall that walks: wide feet, the weight falls on each step. At a sprint a bull: head down, fists that hammer
  boulder: {
    stride: 0.97, wide: 0.30, wideRun: 0.13, low: 0.12, lowRun: 0.15, bob: 1.05, lean: 0.12, leanRun: 0.47, chest: 0.13, yaw: 0.20, roll: 0.06, twist: 0.46, sway: 0.06, heel: 0.95, knee: 1.08, toes: 0.6,
    walk: { front: [0.26, -0.58, 0.46], back: [0.46, -0.66, -0.16], er: [1, -0.1, -0.6], g: 0.9, wr: [-0.6, 0] },
    run: { front: [-0.04, -0.08, 0.56], back: [0.34, -0.42, -0.50], er: [0.6, 0.02, -1], g: 1, wr: [-0.4, 0] }, swing: 1, stomp: 1,
  },
  // current: the smallest contact, hands like blades, the body far ahead of the feet
  volt: {
    stride: 1.02, wide: 0.08, wideRun: 0.07, low: 0.05, lowRun: 0.13, bob: 1.15, lean: 0.10, leanRun: 0.54, chest: 0.10, yaw: 0.20, roll: 0.05, twist: 0.44, sway: 0.02, heel: 1.10, knee: 1.18, toes: 1,
    walk: { front: [0.06, -0.52, 0.42], back: [0.20, -0.74, -0.20], er: [0.55, -0.05, -1], g: 0.3, wr: [-0.3, 0.05] },
    run: { front: [-0.10, 0.02, 0.58], back: [0.24, -0.36, -0.58], er: [0.42, 0.08, -1], g: -0.7, wr: [-0.1, 0] }, swing: 1, stomp: 0,
  },
  // night: one foot before the other, the hands hang behind at a walk
  umbra: {
    stride: 1.08, wide: 0.03, wideRun: 0.07, low: 0.03, lowRun: 0.12, bob: 0.85, lean: 0.02, leanRun: 0.48, chest: 0.05, yaw: 0.20, roll: 0.06, twist: 0.36, sway: 0.03, heel: 1.0, knee: 1.08, toes: 0.95,
    walk: { front: [0.20, -0.82, 0.18], back: [0.28, -0.84, -0.26], er: [0.7, 0, -0.8], g: -0.3, wr: [-0.8, 0.3] },
    run: { front: [-0.06, -0.06, 0.55], back: [0.26, -0.42, -0.54], er: [0.42, 0.04, -1], g: -0.45, wr: [-0.2, 0] }, swing: 1, stomp: 0,
  },
}

/** Speed (m/s), stride of two steps in metres, part of it on the ground. For a leg of 0.72 m. */
const TABLE: readonly (readonly [number, number, number])[] = [[0.3, 0.55, 0.68], [1.4, 1.25, 0.61], [3, 1.85, 0.46], [5, 2.5, 0.35], [8.5, 3.25, 0.26], [11.5, 3.95, 0.215], [16, 5.0, 0.18]]
const look = (v: number, c: 1 | 2): number => {
  if (v <= TABLE[0]![0]) return TABLE[0]![c]
  for (let k = 1; k < TABLE.length; k++) {
    const a = TABLE[k - 1]!, b = TABLE[k]!
    if (v <= b[0]) return a[c] + ((b[c] - a[c]) * (v - a[0])) / (b[0] - a[0])
  }
  return TABLE[TABLE.length - 1]![c]
}
/** Metres of one full cycle (two steps). */
export const strideOf = (h: HeroId, v: number, leg: number): number => (look(v, 1) * GAITS[h].stride * leg) / 0.72
export const dutyOf = (v: number): number => look(v, 2)

// swing key points: part of the swing, forward, height, toe down. Filled per call, no garbage.
const KS = new Float64Array(5)
const KU = new Float64Array(5)
const KH = new Float64Array(5)
const KT = new Float64Array(5)
/** Smooth curve through the 5 points; m0, m1: slopes at the ends. */
function curve(K: Float64Array, s: number, m0: number, m1: number): number {
  let i = 0
  while (i < 3 && s > KS[i + 1]!) i++
  const d = KS[i + 1]! - KS[i]!
  const slope = (j: number): number => (j === 0 ? m0 : j === 4 ? m1 : (K[j + 1]! - K[j - 1]!) / (KS[j + 1]! - KS[j - 1]!))
  const t = (s - KS[i]!) / d, t2 = t * t, t3 = t2 * t
  return K[i]! * (2 * t3 - 3 * t2 + 1) + slope(i) * d * (t3 - 2 * t2 + t) + K[i + 1]! * (3 * t2 - 2 * t3) + slope(i + 1) * d * (t3 - t2)
}
const mix = (a: number, b: number, k: number): number => a + (b - a) * k
const TAU = Math.PI * 2

/**
 * One frame of the gait.
 * phase: 0..1, 0 = the right foot lands. v: ground speed. dir: where he moves, seen from the body (0 ahead, + left).
 * leg: metres; toe, ankle: length from ankle to ball and height of the ankle in legs.
 */
export function gaitPose(o: Params, h: HeroId, phase: number, v: number, dir: number, leg: number, toe: number, ankle: number, clock: number): Params {
  const G = GAITS[h]
  o.set(STANCE[h])
  const r = smooth((v - 1.6) / 6) // 0 walk .. 1 run
  const fast = smooth((v - 7.5) / 5)
  const D = dutyOf(v), L = strideOf(h, v, leg) / leg
  const T = D * L // way of the foot on the ground, in legs
  const land = T * mix(0.52, 0.40, r)
  const cd = Math.cos(dir), sd = Math.sin(dir)
  const back = cd < -0.2 ? 1 : 0
  const strike = mix(-0.26, mix(-0.10, 0.22, G.toes), r) // the heel lands first in a walk, the front of the foot in a run
  const off = mix(0.75, 1.05, r)
  const wide = mix(G.wide, G.wideRun, r) + Math.abs(sd) * 0.06
  const turnLegs = Math.max(-0.7, Math.min(0.7, back ? Math.atan2(-sd, -cd) : dir)) // the hips go half way to a side step
  for (let side = 0; side < 2; side++) {
    const right = side === 0
    const q = (phase + (right ? 0 : 0.5)) % 1
    let u: number, y: number, t: number
    if (q < D) {
      const k = q / D
      u = land - L * q
      const e = k > 0.5 ? ((k - 0.5) / 0.5) ** 1.6 * off : 0
      t = e + strike * Math.max(0, 1 - k / 0.22)
      y = 0
      if (t > 0) {
        // the ball of the foot stays where it is, the heel turns up about it
        y = ankle * (Math.cos(t) - 1) + toe * Math.sin(t)
        u += toe * (1 - Math.cos(t)) + ankle * Math.sin(t)
      }
    } else {
      const s = (q - D) / (1 - D)
      const u0 = land - T + toe * (1 - Math.cos(off)) + ankle * Math.sin(off), y0 = ankle * (Math.cos(off) - 1) + toe * Math.sin(off)
      const v0 = -L * (1 - D) * 0.55
      KS[0] = 0; KS[1] = mix(0.30, 0.26, r); KS[2] = mix(0.52, 0.52, r); KS[3] = mix(0.78, 0.79, r); KS[4] = 1
      KU[0] = u0; KU[1] = mix(u0 * 0.55, u0 - 0.04, r); KU[2] = mix(0.02, -0.04, r); KU[3] = mix(land * 0.98, land + 0.30 * G.knee, r); KU[4] = land
      KH[0] = y0; KH[1] = mix(0.17, 0.46 + 0.06 * fast, r) * G.heel; KH[2] = mix(0.12, 0.47 + 0.04 * fast, r) * mix(1, G.heel, 0.5); KH[3] = mix(0.09, 0.34, r) * G.knee; KH[4] = strike > 0 ? ankle * (Math.cos(strike) - 1) + toe * Math.sin(strike) : 0
      KT[0] = off; KT[1] = mix(0.7, 1.35, r); KT[2] = mix(0.15, 0.95, r); KT[3] = mix(-0.22, 0.05, r); KT[4] = strike
      u = curve(KU, s, v0, -L * (1 - D) * 0.8)
      y = Math.max(0, curve(KH, s, 0.6, -0.5))
      t = curve(KT, s, 0.8, 0)
    }
    const f = right ? AT.fr : AT.fl, sg = right ? 1 : -1
    o[f] = sg * wide - u * sd
    o[f + 1] = y
    o[f + 2] = u * cd
    o[right ? AT.tr : AT.tl] = back ? t * 0.6 : t
    o[(right ? AT.tr : AT.tl) + 1] = turnLegs * 0.8 - sg * mix(0.14, 0.03, r) - (h === 'boulder' ? sg * mix(0.22, 0.03, r) : 0)
    o[right ? AT.ar : AT.al] = 0
    o[right ? AT.kr : AT.kl] = h === 'boulder' ? mix(0.26, 0.06, r) : 0.04
  }
  // --- hips
  const mid = Math.cos(TAU * (phase - D / 2)) // + = over the right foot
  const twice = Math.cos(2 * TAU * (phase - D / 2)) // 1 = over a foot
  const reach = Math.cos(TAU * (phase + 0.02)) // 1 = right foot ahead
  o[AT.p] = mid * G.sway * (1 - 0.5 * r) * cd
  let up = -mix(G.low, G.lowRun, r) - 0.02 * fast + twice * mix(0.022, -0.055, smooth((v - 1.8) / 2.5)) * G.bob
  if (G.stomp) {
    // the weight drops on the foot at once and comes up slowly
    const w = ((phase * 2) % 1 + 1) % 1
    up -= mix(0.055, 0.022, r) * Math.exp(-w * 7) * (1 - Math.exp(-w * 40)) * 2
  }
  o[AT.p + 1] = up
  o[AT.p + 2] = mix(0.02, 0.09, r) * (back ? -1 : 1)
  const lean = mix(G.lean, G.leanRun, r * 0.75 + fast * 0.25)
  o[AT.pr] = lean * mix(1, cd, 0.6) - 0.03 * twice * r
  o[AT.pr + 1] = G.yaw * reach * mix(0.8, 1, r) * cd + turnLegs * 0.75
  o[AT.pr + 2] = -mid * G.roll - sd * lean * 0.5
  // --- chest and head
  const arm = Math.cos(TAU * (phase + 0.03 - 0.02 * r)) // the arms go with the other leg
  o[AT.s] = G.chest + 0.04 * twice * r
  o[AT.s + 1] = -(G.yaw * reach + G.twist * arm * mix(0.6, 1, r)) * cd - turnLegs * 0.75
  o[AT.s + 2] = mid * G.roll * 1.4
  o[AT.h] = mix(0, -0.10, r) - 0.03 * twice
  o[AT.h + 1] = 0
  o[AT.h + 2] = -mid * G.roll * 0.4
  // --- arms
  for (let side = 0; side < 2; side++) {
    const sg = side === 0 ? 1 : -1
    const W = side === 1 && G.left ? G.left : G.walk, R = G.run
    const a = -sg * arm * G.swing // 1 = this hand is at the front
    const k = 0.5 + 0.5 * a
    const dip = (1 - a * a) * mix(0.07, 0.12, r)
    const H = side === 0 ? AT.hr : AT.hl, E = side === 0 ? AT.er : AT.el, w = side === 0 ? AT.wr : AT.wl
    for (let n = 0; n < 3; n++) {
      const x = mix(mix(W.back[n]!, W.front[n]!, k), mix(R.back[n]!, R.front[n]!, k), r) - (n === 1 ? dip : 0)
      o[H + n] = n === 0 ? x * sg : x
      const e = mix(W.er[n]!, R.er[n]!, r)
      o[E + n] = n === 0 ? e * sg : e
    }
    o[w] = mix(W.wr[0], R.wr[0], r)
    o[w + 1] = mix(W.wr[1], R.wr[1], r) + (h === 'tide' ? 0.35 * (1 - r) * Math.cos(TAU * (phase - 0.12) + (sg > 0 ? Math.PI : 0)) : 0)
    o[AT.g + side] = mix(W.g, R.g, r)
  }
  return o
}

// ---- braking and pushing off --------------------------------------------------------------
/** Stopping out of a run: the front heel digs in, the hips sit back, the arms fly forward. */
const BRAKE: Record<HeroId, Key> = {
  ember: { p: [0.02, -0.30, -0.20], pr: [-0.20, -0.50, -0.05], s: [0.22, 0.05, 0], h: [0.12, 0, 0], hr: [0.45, -0.22, -0.25], er: [0.7, 0, -1], hl: [-0.30, 0.02, 0.72], el: [-0.8, -0.5, 0], g: [1, -0.5], fl: [-0.08, 0, 0.62], tl: [-0.28, -0.25], fr: [0.18, 0.02, -0.22], tr: [0.5, -0.9], kr: 0.3 },
  tide: { p: [0, -0.26, -0.18], pr: [-0.14, -0.70, 0], s: [0.05, 0.2, 0], hr: [0.62, 0.10, -0.40], er: [0.6, -0.5, -0.7], wr: [-1, 0.5], hl: [-0.25, -0.05, 0.86], el: [-0.8, -0.6, 0], wl: [-0.8, 0.8], g: [-0.7, -0.9], fl: [-0.04, 0, 0.62], tl: [-0.15, -0.35], fr: [0.12, 0.02, -0.18], tr: [0.4, -1.2], kr: 0.3 },
  gale: { p: [0, -0.34, -0.10], pr: [0.18, -0.95, 0.05], s: [0.10, 0.25, 0], hr: [0.50, 0.30, -0.62], er: [0.6, -0.3, -0.7], wr: [-0.6, 0.3], hl: [-0.10, -0.62, 0.52], el: [-0.9, 0, -0.4], wl: [-1, 0.9], g: [-0.7, -0.6], fl: [-0.04, 0, 0.66], tl: [-0.05, -0.7], fr: [0.10, 0.02, -0.12], tr: [0.6, -1.2], kr: 0.4 },
  boulder: { p: [0, -0.36, -0.16], pr: [-0.10, -0.35, 0], s: [0.30, 0.1, 0], h: [0.10, 0, 0], hr: [0.62, -0.30, 0.10], er: [1, -0.1, -0.6], hl: [-0.55, -0.12, 0.55], el: [-1, -0.2, -0.3], g: [1, 1], fl: [-0.32, 0, 0.56], tl: [-0.22, 0.1], fr: [0.38, 0, -0.18], tr: [0.1, -0.8], kr: 0.5, kl: 0.4 },
  ...BRAKES_OF,
}
const brakes = {} as Record<HeroId, Params>
export function brakePose(h: HeroId): Params {
  return (brakes[h] ??= pose(STANCE[h], BRAKE[h]))
}
/** Mixes the brake into o (0..1). */
export const brake = (o: Params, h: HeroId, k: number): Params => (k > 0.001 ? lerpParams(o, o, brakePose(h), k) : o)
