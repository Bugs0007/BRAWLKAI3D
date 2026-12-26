// The body says what he feels (life.ts): how he stands when he is tired, hurt, proud or afraid.
import { AT, pose, type Key, type Params } from './actor-rig'
import { smooth, STANCE, type HeroId } from './actor-poses'
import type { Life } from './life'

const memo = new Map<string, Params>()
const key = (h: HeroId, name: string, k: Key): Params => {
  const id = `${h}:${name}`
  let p = memo.get(id)
  if (!p) memo.set(id, (p = pose(STANCE[h], k)))
  return p
}
/** Near his end: bent, one hand on the ribs, the guard hangs. Each hero in his own way. */
const TIRED: Record<HeroId, Key> = {
  ember: { p: [0.02, -0.19, -0.04], pr: [0.34, -0.50, 0.04], s: [0.24, 0.05, 0.05], h: [-0.14, 0, 0.05], hl: [0.02, -0.34, 0.40], el: [-0.9, -0.6, -0.2], hr: [0.14, -0.72, 0.26], er: [0.7, -0.2, -0.7], g: [0.5, 0.8] },
  tide: { p: [0.02, -0.16, -0.08], pr: [0.20, -0.45, 0.03], s: [0.20, 0.08, 0.05], h: [-0.08, 0, 0.08], hl: [0.10, -0.24, 0.62], hr: [-0.18, -0.52, 0.24], er: [0.9, -0.5, -0.4], g: [-0.2, -0.4] },
  gale: { p: [0, -0.15, 0], pr: [0.26, -0.70, 0.02], s: [0.22, 0.10, 0.04], h: [-0.12, 0, 0.07], hl: [-0.06, -0.34, 0.56], hr: [-0.16, -0.50, 0.24], er: [0.9, -0.4, -0.4], g: [0.1, -0.2], tr: [0.1, -0.95], tl: [0.05, -0.1] },
  boulder: { p: [0, -0.26, -0.02], pr: [0.40, -0.12, 0], s: [0.24, 0.02, 0.04], h: [-0.22, 0, 0.03], hr: [0.10, -0.86, 0.42], er: [1, 0.1, -0.4], hl: [-0.24, -0.62, 0.36], el: [-1, 0, -0.4], g: [0.3, 0.6] },
  volt: { p: [0.02, -0.16, 0], pr: [0.30, -0.45, 0.03], s: [0.22, 0.04, 0.05], h: [-0.14, 0, 0.06], hl: [0.06, -0.36, 0.40], el: [-0.9, -0.5, -0.2], hr: [0.12, -0.78, 0.20], g: [0.2, 0.6] },
  umbra: { p: [0, -0.15, -0.02], pr: [0.24, -0.40, 0.03], s: [0.26, 0.05, 0.05], h: [-0.02, 0, 0.12], hl: [-0.10, -0.40, 0.46], hr: [-0.16, -0.48, 0.26], er: [0.9, -0.5, -0.3], g: [0.1, -0.3] },
}
/** He has beaten somebody: tall and open, he looks down on it. */
const PROUD: Record<HeroId, Key> = {
  ember: { p: [0, -0.04, 0], pr: [-0.04, -0.35, 0], s: [-0.10, 0.05, 0], h: [-0.06, 0, -0.10], hr: [0.26, -0.40, 0.40], er: [0.9, -0.5, -0.4], wr: [0.9, 0.2], hl: [-0.24, -0.76, 0.12], g: [1, 1], tr: [0, -0.5] },
  tide: { p: [0, -0.04, -0.03], pr: [-0.03, -0.35, 0], s: [-0.08, 0, 0], h: [-0.04, 0, 0.08], hr: [-0.10, -0.42, 0.34], hl: [-0.20, -0.52, 0.36], g: [-0.5, -0.5] },
  gale: { p: [0, -0.03, -0.02], pr: [-0.08, -0.55, 0.03], s: [-0.08, 0.15, 0], h: [-0.08, 0, -0.14], hr: [0.24, -0.62, -0.18], hl: [-0.28, -0.30, 0.44], wl: [0.2, 0.6], g: [-0.4, -0.8], tr: [0.1, -0.8], tl: [0, 0] },
  boulder: { p: [0, -0.09, 0], pr: [0, -0.10, 0], s: [-0.10, 0, 0], h: [0.02, 0, 0], hr: [0.36, -0.52, 0.24], hl: [-0.36, -0.52, 0.24], g: [1, 1] },
  volt: { p: [0, -0.04, 0], pr: [-0.06, -0.40, -0.04], s: [-0.12, 0.08, -0.04], h: [-0.08, 0, 0.14], hr: [0.48, -0.16, 0.24], er: [0.6, -0.8, -0.2], wr: [-0.4, 0.9], hl: [-0.24, -0.78, 0.08], g: [-0.8, 0.6] },
  umbra: { p: [0, -0.04, -0.03], pr: [-0.02, -0.50, 0.03], s: [-0.06, 0.12, 0], h: [0.02, 0, 0.18], hr: [-0.10, -0.06, 0.34], er: [0.8, -0.8, -0.2], wr: [0.3, 0.7], hl: [-0.22, -0.66, 0.18], g: [-0.6, 0.2] },
}
/** The other one loads something big: small, hands before the face, on the back foot. */
const BRACE: Key = { p: [0, -0.20, -0.10], s: [0.12, 0.05, 0], h: [0.04, 0, 0], hr: [-0.10, 0.06, 0.50], er: [0.8, -0.9, 0], hl: [0.06, 0.12, 0.58], el: [-0.8, -0.9, 0] }

/**
 * Over the idle pose. still: seconds that he stands. The feet stay: only the hips, the chest, the head and the arms change.
 */
export function feelPose(o: Params, h: HeroId, l: Life, still: number, t: number): void {
  const proud = smooth(l.pride * 1.6) * smooth(still / 0.35) * (1 - l.weak * 0.7)
  const tired = smooth((l.weak * 0.95 + l.effort * 0.35 - 0.12) / 0.8) * smooth((still - 0.15) / 0.7) * (1 - proud) * (1 - 0.75 * l.fear)
  if (proud > 0.01) part(o, key(h, 'proud', PROUD[h]), proud)
  if (tired > 0.01) part(o, key(h, 'tired', TIRED[h]), tired)
  if (l.fear > 0.01) part(o, key(h, 'brace', BRACE), smooth(l.fear) * 0.65)
  // the weight goes from one leg to the other, at uneven times, and the hips turn with it
  const w = Math.sin(t * 0.43 + 0.8 * Math.sin(t * 0.17)), k = w * w * w * (1 - 0.5 * l.alert)
  o[AT.p]! += 0.040 * k
  o[AT.pr + 2]! += 0.035 * k
  o[AT.s + 2]! -= 0.030 * k
  o[AT.h + 2]! += 0.040 * k
  // out of breath: the whole trunk works
  const deep = Math.max(0, l.depth - 0.3)
  o[AT.p + 1]! += 0.030 * deep * l.breath
  o[AT.s]! -= 0.10 * deep * l.breath
  o[AT.hr + 1]! += 0.045 * deep * l.breath
  o[AT.hl + 1]! += 0.045 * deep * l.breath
}
const UPPER: [number, number][] = [[AT.p, 3], [AT.pr, 3], [AT.s, 3], [AT.h, 3], [AT.hr, 3], [AT.hl, 3], [AT.er, 3], [AT.el, 3], [AT.wr, 2], [AT.wl, 2], [AT.g, 2], [AT.tr, 2], [AT.tl, 2]]
function part(o: Params, to: Params, k: number): void {
  for (const [a, n] of UPPER) for (let q = a; q < a + n; q++) o[q]! += (to[q]! - o[q]!) * k
}
