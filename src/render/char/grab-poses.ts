// The poses of a grab: the one who holds and the one who is held. The sim says where the held one is (combat/grab.ts holdAt), here
// the hands go there. Every hero throws in an own way.
import { HOLD, holdAt } from '../../sim/combat/grab'
import { AT, lerpParams, pose, type Key, type Params } from './actor-rig'
import { smooth, snap, STANCE, type AttackName, type AttackOut, type HeroId } from './actor-poses'

const memo = new Map<string, Params>()
const key = (h: HeroId, n: string, k: Key): Params => {
  const id = `${h}:${n}`
  let p = memo.get(id)
  if (!p) memo.set(id, (p = pose(STANCE[h], k)))
  return p
}
/** The blows against somebody he holds. */
export const BEATS: Record<HeroId, AttackName[]> = {
  ember: ['knee', 'body', 'knee', 'elbow'],
  tide: ['knee', 'body', 'knee', 'palm'],
  gale: ['knee', 'elbow', 'knee', 'palm'],
  boulder: ['body', 'body', 'knee', 'slug'],
  volt: ['knee', 'body', 'knee', 'uppercut'],
  umbra: ['rake', 'knee', 'rake', 'jaws'],
}
const step: Key = { fl: [-0.14, 0, 0.44], tl: [0, 0.05], fr: [0.20, 0.03, -0.40], tr: [0.6, -0.45] }
const COIL: Key = { p: [0, -0.20, -0.10], pr: [0.10, -0.30, 0], s: [0.12, -0.15, 0], hr: [0.45, -0.05, 0.10], hl: [-0.45, -0.05, 0.16], er: [0.8, 0.1, -0.7], el: [-0.8, 0.1, -0.7], wr: [-0.6, 0.4], wl: [-0.6, 0.4], g: [-0.8, -0.8] }
const REACH: Key = { ...step, p: [0, -0.24, 0.34], pr: [0.34, 0.05, 0], s: [0.22, 0, 0], h: [-0.10, 0, 0], hr: [0.10, 0.08, 1.0], hl: [-0.10, 0.10, 1.0], er: [1, -0.3, 0], el: [-1, -0.3, 0], wr: [-1.0, 0.6], wl: [-1.0, 0.6], g: [-0.9, -0.9] }
/** one hand at his collar, the other fist waits */
const KEEP: Key = { p: [0, -0.16, 0.02], pr: [0.06, 0.45, 0], s: [0.05, 0.25, 0], h: [0.02, -0.4, 0], hl: [0.02, 0.16, 0.80], el: [-0.8, -0.7, 0], wl: [-1.2, 0], hr: [0.38, 0.06, -0.10], er: [0.8, 0.2, -0.8], wr: [-0.6, 0], g: [1, 1], fl: [-0.16, 0, 0.34], fr: [0.22, 0.02, -0.34], tr: [0.3, -0.6] }
const GRIP2: Key = { hr: [0.12, 0.10, 0.92], hl: [-0.12, 0.10, 0.92], er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [-1.2, 0], wl: [-1.2, 0], g: [1, 1] }
const LEAN: Key = { ...GRIP2, p: [0, -0.28, -0.12], pr: [-0.22, 0, 0], s: [-0.10, 0, 0], h: [0.12, 0, 0], fl: [-0.30, 0, 0.16], tl: [0, 0.3], fr: [0.30, 0, 0.06], tr: [0, -0.3] }
const SQUAT: Key = { p: [0, -0.44, 0.05], pr: [0.42, 0, 0], s: [0.25, 0, 0], hr: [0.18, -0.35, 0.72], hl: [-0.18, -0.35, 0.72], er: [1, 0, -0.3], el: [-1, 0, -0.3], g: [1, 1], fl: [-0.42, 0, 0.18], tl: [0, 0.4], fr: [0.42, 0, -0.16], tr: [0, -0.4] }
const PRESS: Key = { p: [0, 0.02, 0], pr: [-0.10, 0, 0], s: [-0.24, 0, 0], h: [-0.35, 0, 0], hr: [0.26, 0.98, 0.04], hl: [-0.26, 0.98, 0.04], er: [1, 0, 0.2], el: [-1, 0, 0.2], wr: [-1.4, 0], wl: [-1.4, 0], g: [-0.4, -0.4], fl: [-0.38, 0, 0.16], tl: [0, 0.4], fr: [0.38, 0, -0.14], tr: [0, -0.4] }
const HURL: Key = { ...step, p: [0, -0.34, 0.34], pr: [0.62, 0, 0], s: [0.44, 0, 0], h: [0, 0, 0], hr: [0.14, -0.12, 1.0], hl: [-0.14, -0.12, 1.0], er: [1, 0, 0], el: [-1, 0, 0], wr: [-0.6, 0.6], wl: [-0.6, 0.6], g: [-0.6, -0.6] }
const BLAST0: Key = { p: [0, -0.24, -0.08], pr: [0.10, -0.85, 0], s: [0.08, -0.45, 0], h: [0.02, 0.4, 0], hl: [0.10, 0.10, 0.70], el: [-0.7, -0.8, 0], g: [-0.9, 1], hr: [0.30, -0.20, -0.45], er: [0.7, 0.2, -0.9], wr: [-0.4, 0.9], fl: [-0.12, 0, 0.36], fr: [0.20, 0.02, -0.40], tr: [0.5, -0.7] }
const BLAST1: Key = { ...step, p: [-0.02, -0.28, 0.32], pr: [0.26, 0.60, 0], s: [0.12, 0.70, 0], hr: [-0.18, 0.05, 1.02], er: [0.9, -0.4, 0], wr: [-0.4, 1.4], hl: [-0.35, 0.05, -0.55], el: [-0.6, 0, -0.9], g: [-1, 0.5] }
const BACK0: Key = { ...GRIP2, p: [0, -0.36, 0.06], pr: [0.30, 0, 0], s: [0.10, 0, 0], hr: [0.24, -0.05, 0.66], hl: [-0.24, -0.05, 0.66], fl: [-0.26, 0, 0.20], fr: [0.26, 0, -0.02] }
const BACK1: Key = { p: [0, -0.10, 0.06], pr: [-0.85, 0, 0], s: [-0.70, 0, 0], h: [-0.55, 0, 0], hr: [0.16, 0.98, -0.20], hl: [-0.16, 0.98, -0.20], er: [1, 0, 0.3], el: [-1, 0, 0.3], g: [1, 1], fl: [-0.26, 0.02, 0.20], tl: [0.4, 0.1], fr: [0.26, 0.02, 0.10], tr: [0.4, -0.1] }
const UP0: Key = { p: [0, -0.46, 0.04], pr: [0.40, 0, 0], s: [0.22, 0, 0], hr: [0.14, -0.45, 0.70], hl: [-0.14, -0.45, 0.70], g: [1, 1], fl: [-0.24, 0, 0.18], fr: [0.24, 0, -0.18] }
const UP1: Key = { p: [0, 0.12, 0.10], pr: [-0.20, 0, 0], s: [-0.34, 0, 0], h: [-0.5, 0, 0], hr: [0.12, 0.98, 0.34], hl: [-0.12, 0.98, 0.34], er: [1, 0, 0.3], el: [-1, 0, 0.3], g: [-0.8, -0.8], fl: [-0.12, 0.08, 0.10], tl: [1, 0], fr: [0.12, 0.10, -0.12], tr: [1, 0] }
const DOWN: Key = { ar: 1, al: 1, pr: [0.45, 0, 0], s: [0.35, 0, 0], h: [0.05, 0, 0], hr: [0.12, -0.72, 0.62], hl: [-0.12, -0.72, 0.62], er: [1, 0, -0.2], el: [-1, 0, -0.2], g: [1, 1], fr: [0.16, 0.42, -0.10], tr: [0.7, 0], fl: [-0.16, 0.62, 0.16], tl: [0.6, 0] }

/** The hand that does not hit keeps hold of him. side: 1 right, -1 left. */
export function gripPose(o: Params, _h: HeroId, side: number): void {
  const a = side > 0 ? AT.hr : AT.hl, e = side > 0 ? AT.er : AT.el
  o[a] = side * 0.06
  o[a + 1] = 0.14
  o[a + 2] = 0.72
  o[e] = side * 0.9
  o[e + 1] = -0.6
  o[e + 2] = 0
}

export function grabPose(o: Params, h: HeroId, m: number, u: number, clock: number, out?: AttackOut): Params {
  if (out) out.stretch.fill(1)
  const L = (a: Params, b: Params, k: number): Params => lerpParams(o, a, b, k)
  switch (m) {
    case HOLD.reach: {
      // back, then both hands shoot out; a miss takes a moment to come home
      const w = 0.2, c = key(h, 'coil', COIL), r = key(h, 'reach', REACH)
      if (u < w) L(STANCE[h], c, snap(u / w))
      else if (u < 0.55) L(c, r, snap((u - w) / 0.1))
      else L(r, STANCE[h], smooth((u - 0.55) / 0.45))
      return o
    }
    case HOLD.heave: {
      if (h === 'boulder') {
        const s = key(h, 'squat', SQUAT), p = key(h, 'press', PRESS), f = key(h, 'hurl', HURL)
        if (u < 0.16) L(key(h, 'keep', KEEP), s, smooth(u / 0.16))
        else if (u < 0.46) L(s, p, smooth((u - 0.16) / 0.26))
        else if (u < 0.74) L(p, p, 1)
        else L(p, f, snap((u - 0.74) / 0.24))
        return o
      }
      if (h === 'ember' || h === 'volt') {
        const a = key(h, 'blast0', BLAST0), b = key(h, 'blast1', BLAST1)
        if (u < 0.72) L(key(h, 'keep', KEEP), a, smooth(u / 0.5))
        else L(a, b, snap((u - 0.72) / 0.2))
        return o
      }
      // round and round: the body hangs against the weight, small quick steps
      const t = holdAt(h, m, u).turn
      L(key(h, 'keep', KEEP), key(h, 'lean', LEAN), smooth(u / 0.25))
      const w = Math.sin(t * 2.5), c = Math.cos(t * 2.5)
      o[AT.fr + 1]! += 0.10 * Math.max(0, w)
      o[AT.fl + 1]! += 0.10 * Math.max(0, -w)
      o[AT.fr + 2]! += 0.10 * c
      o[AT.fl + 2]! -= 0.10 * c
      const go = smooth((u - 0.86) / 0.14)
      if (go > 0) lerpParams(o, o, key(h, 'hurl', HURL), go)
      o[AT.R + 1] = t
      return o
    }
    case HOLD.over: {
      const a = key(h, 'back0', BACK0), b = key(h, 'back1', BACK1)
      if (u < 0.22) L(key(h, 'keep', KEEP), a, smooth(u / 0.22))
      else L(a, b, smooth((u - 0.22) / 0.6))
      return o
    }
    case HOLD.up: {
      const a = key(h, 'up0', UP0), b = key(h, 'up1', UP1)
      if (u < 0.4) L(key(h, 'keep', KEEP), a, smooth(u / 0.4))
      else L(a, b, snap((u - 0.4) / 0.5))
      return o
    }
    case HOLD.down:
      o.set(key(h, 'down', DOWN))
      o[AT.hr + 1]! += 0.03 * Math.sin(clock * 40)
      return o
    default:
      o.set(key(h, 'keep', KEEP))
      o[AT.p + 1]! += 0.012 * Math.sin(clock * 5)
      o[AT.hl + 1]! += 0.02 * Math.sin(clock * 11)
      return o
  }
}

/** held by the collar: hands at the grip, feet off the ground */
const HANG: Key = { ar: 1, al: 1, p: [0, 0, -0.06], pr: [-0.10, 0, 0], s: [-0.16, 0, 0], h: [-0.35, 0, 0], hr: [-0.02, 0.12, 0.42], hl: [0.06, 0.02, 0.44], er: [0.9, -0.5, 0], el: [-0.9, -0.5, 0], g: [0.7, 0.7], fr: [0.12, 0.10, -0.24], tr: [1.1, 0], fl: [-0.12, 0.22, 0.02], tl: [1.0, 0] }
/** folded by a blow */
const FOLD: Key = { ar: 1, al: 1, p: [0, 0.02, -0.18], pr: [0.45, 0, 0], s: [0.55, 0, 0], h: [0.30, 0, 0], hr: [0.10, -0.25, 0.60], hl: [-0.10, -0.25, 0.60], er: [1, 0, 0], el: [-1, 0, 0], g: [-0.4, -0.4], fr: [0.14, 0.20, 0.20], tr: [0.8, 0], fl: [-0.14, 0.24, 0.26], tl: [0.8, 0] }
/** a long line in the air: arms to the one who holds, legs out behind */
const LONG: Key = { ar: 1, al: 1, pr: [0, 0, 0], s: [-0.12, 0, 0], h: [-0.45, 0, 0], hr: [0.12, 0.96, 0.10], hl: [-0.12, 0.96, 0.10], er: [1, 0, 0.2], el: [-1, 0, 0.2], g: [1, 1], fr: [0.16, 0.02, -0.12], tr: [1.2, 0], fl: [-0.16, 0.05, 0.05], tl: [1.2, 0] }
/** on his back on two hands */
const PLANK: Key = { ar: 1, al: 1, pr: [-0.10, 0, 0], s: [-0.35, 0, 0], h: [-0.50, 0, 0], hr: [0.75, 0.25, -0.35], hl: [-0.75, 0.20, -0.35], er: [0.5, 0, -0.8], el: [-0.5, 0, -0.8], g: [-0.6, -0.6], fr: [0.18, 0.10, 0.10], tr: [0.9, 0], fl: [-0.20, 0.24, 0.24], tl: [0.9, 0] }

export function heldPose(o: Params, h: HeroId, m: number, u: number, clock: number, sinceHit: number): Params {
  const hang = key(h, 'hang', HANG)
  o.set(hang)
  // he kicks and pulls
  o[AT.fr + 2]! += 0.09 * Math.sin(clock * 13)
  o[AT.fl + 2]! += 0.09 * Math.sin(clock * 13 + 2.6)
  o[AT.pr + 1]! += 0.10 * Math.sin(clock * 9)
  const f = Math.exp(-Math.max(0, sinceHit) / 6)
  if (sinceHit < 30 && (m === HOLD.beat || m === HOLD.hold)) lerpParams(o, o, key(h, 'fold', FOLD), Math.min(1, f * 1.25))
  switch (m) {
    case HOLD.heave: {
      const k = smooth(u / 0.3)
      if (h !== undefined && u >= 0) lerpParams(o, o, key(h, 'long', LONG), k)
      return o
    }
    case HOLD.over:
      lerpParams(o, o, key(h, 'long', LONG), smooth(u / 0.4))
      o[AT.R] = Math.PI * 1.0 * smooth(u)
      return o
    case HOLD.up:
      lerpParams(o, o, key(h, 'plank', PLANK), smooth(u))
      o[AT.R] = -0.5 * smooth(u)
      return o
    case HOLD.down:
      lerpParams(o, o, key(h, 'plank', PLANK), 1)
      o[AT.R] = -1.35
      return o
  }
  return o
}
/** The turn of the whole held body in a throw depends on the hero who throws: the caller adds it. */
export const heldTurn = (thrower: HeroId | '', m: number, u: number): number =>
  m !== HOLD.heave ? 0 : thrower === 'tide' || thrower === 'gale' || thrower === 'umbra' ? 1.32 * smooth(u / 0.35) : thrower === 'boulder' ? -1.5 * smooth(u / 0.42) + 0.6 * smooth((u - 0.74) / 0.26) : 0.25 * smooth(u / 0.5)
