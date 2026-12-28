// From the floor to the feet after a big fall: from the back, from the belly (press up, one knee), and Gale's kick-up.
import { AT, NP, pose, type Key, type Params } from './actor-rig'
import { smooth, STANCE, type HeroId } from './actor-poses'

/** seconds to get up (sim: CRIT.rise in combat/crit.ts) */
export const RISE_T = 0.64
/** the same when the player pressed a key */
export const RISE_QUICK = 0.44
const BACK: Key = { p: [0, -1.02, 0], pr: [0, 0, 0], R: [-1.5, 0, 0], s: [0, 0, 0], h: [0.1, 0.2, 0], hr: [0.72, -0.50, 0.02], hl: [-0.62, -0.62, 0.05], er: [0.3, -0.2, -1], el: [-0.3, -0.2, -1], g: [-0.2, -0.2], ar: 1, al: 1, fr: [0.17, 0.05, 0.08], fl: [-0.14, 0.22, 0.24], tr: [0.6, 0], tl: [0.5, 0] }
/** [part of the time, pose]. R turns the whole body: -90 degrees lies on the back, +90 on the belly. */
const UP: Record<'back' | 'belly' | 'kip', [number, Key][]> = {
  back: [
    [0, BACK],
    [0.34, { p: [0, -0.98, 0], pr: [0, 0, 0], R: [-0.55, 0.15, 0], s: [0.55, -0.2, 0], h: [0.45, 0, 0], hr: [0.34, -0.80, -0.42], hl: [-0.05, -0.35, 0.72], er: [0.5, 0, -1], el: [-1, -0.2, 0], g: [-0.8, 0.4], ar: 0, al: 0, fr: [0.20, 0, 0.42], fl: [-0.16, 0, 0.66], tr: [0, 0], tl: [0, 0], kr: 0.3, kl: 0.1 }],
    [0.62, { p: [0, -0.62, 0.10], pr: [0.72, 0.1, 0], R: [0, 0, 0], s: [0.45, 0.1, 0], h: [0.35, 0, 0], hr: [0.16, -0.90, 0.30], hl: [-0.02, -0.62, 0.56], er: [1, 0, -0.4], el: [-1, 0, -0.2], g: [-0.7, 0.2], ar: 0, al: 0, fr: [0.20, 0, -0.10], fl: [-0.18, 0, 0.36], tr: [0.4, -0.3], tl: [0, 0.2], kr: 0.35, kl: 0.25 }],
  ],
  belly: [
    [0, { p: [0, -1.04, 0], pr: [0, 0, 0], R: [1.5, 0, 0], s: [0, 0, 0], h: [-0.1, 0.8, 0], hr: [0.40, 0.42, 0.06], hl: [-0.36, 0.20, 0.10], er: [1, -0.6, 0], el: [-1, -0.6, 0], g: [-0.7, -0.7], ar: 1, al: 1, fr: [0.18, 0.02, 0], fl: [-0.16, 0.06, 0], tr: [0.9, 0], tl: [0.9, 0] }],
    [0.32, { p: [0, -0.78, -0.10], pr: [0, 0, 0], R: [1.12, 0, 0], s: [-0.20, 0, 0], h: [-0.35, 0, 0], hr: [0.12, 0.10, 0.93], hl: [-0.12, 0.10, 0.93], er: [1, -0.5, 0], el: [-1, -0.5, 0], g: [-0.9, -0.9], ar: 1, al: 1, fr: [0.17, 0.42, 0.30], fl: [-0.15, 0.10, 0.02], tr: [0.7, 0], tl: [0.8, 0] }],
    [0.62, { p: [0, -0.60, 0.06], pr: [0.80, 0, 0], R: [0, 0, 0], s: [0.40, -0.1, 0], h: [0.30, 0, 0], hr: [0.10, -0.92, 0.32], hl: [-0.04, -0.60, 0.58], er: [1, 0, -0.4], el: [-1, 0, -0.2], g: [-0.7, 0.3], ar: 0, al: 0, fr: [0.18, 0.05, -0.42], fl: [-0.18, 0, 0.34], tr: [0.9, -0.2], tl: [0, 0.15], kr: 0.1, kl: 0.25 }],
  ],
  // legs over the head, and up with one kick
  kip: [
    [0, BACK],
    [0.34, { p: [0, -0.72, -0.25], pr: [0, 0, 0], R: [-2.2, 0, 0], s: [0.5, 0, 0], h: [0.6, 0, 0], hr: [0.22, 0.62, -0.10], hl: [-0.22, 0.62, -0.10], er: [0.5, 0.4, 1], el: [-0.5, 0.4, 1], g: [-0.9, -0.9], ar: 1, al: 1, fr: [0.10, 0.62, 0.72], fl: [-0.10, 0.62, 0.72], tr: [0.5, 0], tl: [0.5, 0] }],
    [0.55, { p: [0, -0.18, 0.15], pr: [0, 0, 0], R: [-0.62, 0, 0], s: [-0.35, 0, 0], h: [0.3, 0, 0], hr: [0.40, 0.55, -0.35], hl: [-0.40, 0.55, -0.35], er: [0.6, 0, -1], el: [-0.6, 0, -1], g: [-0.8, -0.8], ar: 1, al: 1, fr: [0.14, 0.20, -0.22], fl: [-0.14, 0.24, -0.10], tr: [0.4, 0], tl: [0.4, 0] }],
    [0.74, { p: [0, -0.50, 0], pr: [0.52, 0, 0], R: [0, 0, 0], s: [0.25, 0, 0], h: [0.2, 0, 0], hr: [0.55, -0.45, 0.35], hl: [-0.55, -0.45, 0.35], g: [-0.7, -0.7], ar: 0, al: 0, fr: [0.24, 0, -0.10], fl: [-0.22, 0, 0.20], tr: [0, -0.2], tl: [0, 0.2], kr: 0.3, kl: 0.3 }],
  ],
}
type Curve = { t: number[]; p: Params[]; /** speed at each key */ v: Params[] }
const keys = new Map<string, Curve>()
/** The parts of the body do not move together: the head looks up first, then the arms push, the chest follows, the feet come last. */
const LEAD = new Float64Array(NP)
for (const [k, n, d] of [['h', 3, 0.07], ['s', 3, 0.035], ['hr', 3, 0.02], ['hl', 3, 0.045], ['er', 3, 0.02], ['el', 3, 0.045], ['pr', 3, 0.01], ['fr', 3, -0.035], ['fl', 3, -0.05], ['tr', 2, -0.035], ['tl', 2, -0.05]] as const) for (let i = 0; i < n; i++) LEAD[AT[k] + i] = d

/** One smooth curve through the keys: he never stops at one of them. */
function curve(hero: HeroId, way: keyof typeof UP): Curve {
  const id = hero + way
  let c = keys.get(id)
  if (c) return c
  const l = [...UP[way].map(([t, k]): [number, Params] => [t, pose(STANCE[hero], k)]), [1, STANCE[hero]] as [number, Params]]
  const t = l.map(q => q[0]), p = l.map(q => q[1])
  const v = p.map((q, n) => q.map((x, i) => {
    if (n === 0 || n === p.length - 1) return 0
    const a = (x - p[n - 1]![i]!) / (t[n]! - t[n - 1]!), b = (p[n + 1]![i]! - x) / (t[n + 1]! - t[n]!)
    // no swing past a key where the way turns around
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  }))
  keys.set(id, (c = { t, p, v }))
  return c
}

export type Way = keyof typeof UP
/** The way he gets up. quick: the player pressed a key, so he kicks himself up from the back. */
export const riseWay = (hero: HeroId, side: number, quick = false): Way => (side < 0 ? 'belly' : hero === 'gale' || quick ? 'kip' : 'back')

/** u 0..1: lies -> stands. side: +1 from the back, -1 from the belly. */
export function risePose(o: Params, hero: HeroId, side: number, u: number, clock: number, quick = false): Params {
  const way = riseWay(hero, side, quick), c = curve(hero, way), end = c.t.length - 1
  for (let i = 0; i < NP; i++) {
    // the lead of a part fades in and out, so all begin and end together
    const x = Math.max(0, Math.min(1, u + LEAD[i]! * Math.sin(Math.PI * Math.max(0, Math.min(1, u)))))
    let n = 1
    while (n < end && x > c.t[n]!) n++
    const h = c.t[n]! - c.t[n - 1]!, k = Math.min(1, (x - c.t[n - 1]!) / h), k2 = k * k, k3 = k2 * k
    o[i] = (2 * k3 - 3 * k2 + 1) * c.p[n - 1]![i]! + (k3 - 2 * k2 + k) * h * c.v[n - 1]![i]! + (3 * k2 - 2 * k3) * c.p[n]![i]! + (k3 - k2) * h * c.v[n]![i]!
  }
  // the arms shake under the weight, then he shakes the blow out of his head
  const strain = way === 'kip' ? 0 : smooth(u / 0.2) * (1 - smooth((u - 0.45) / 0.15))
  o[AT.R]! += 0.022 * strain * Math.sin(clock * 34)
  o[AT.p + 1]! += 0.012 * strain * Math.sin(clock * 27)
  const daze = quick ? 0 : smooth((u - 0.5) / 0.12) * (1 - smooth((u - 0.86) / 0.14))
  o[AT.h + 1]! += 0.42 * daze * Math.sin((u - 0.5) * 26)
  return o
}
