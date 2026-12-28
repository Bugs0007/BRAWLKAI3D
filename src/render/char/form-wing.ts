// A real wing for the power-up forms: it grows out of the shoulder blade (a tuft of small feathers over the root), has an upper arm,
// a fore arm and a hand that fold like a Z, long feathers that spread from the hand, a row along the fore arm, and coverts in
// layers over the arm. The whole wing is one shape: it is hollow like a hand, and the colour runs over the wing, not over each feather.
// Everything is worked out for his right side; the left one is the mirror. Units and axes: form-look.ts (+X out, +Y up, +Z back).
import * as THREE from 'three/webgpu'
import { mix, type FormState, type Kind, type Kit, type Live, type V } from './form-look'

const D = Math.PI / 180
/** Width along a feather at the places TS, root to tip. */
export const TS = [0, 0.1, 0.32, 0.6, 0.82, 0.94, 1] as const
export const VANE = {
  /** a bird: round end */
  bird: [0.30, 0.66, 0.96, 1, 0.86, 0.56, 0.06],
  /** long and pointed, for a fast flyer */
  swift: [0.34, 0.74, 1, 0.88, 0.58, 0.28, 0],
  /** a tongue of fire */
  flame: [0.40, 0.86, 1, 0.84, 0.52, 0.24, 0],
  /** hammered metal with a cut end */
  steel: [0.42, 0.86, 1, 1, 0.92, 0.55, 0.05],
} as const
export type Row = {
  /** colours root to tip */
  c: readonly number[]
  kind?: Kind
  vane?: keyof typeof VANE
  /** share of the feather that the fire eats */
  erode?: number
  flutter?: number
  /** black line around each feather */
  ink?: boolean
  /** colour of the shaft. Left out: none */
  shaft?: number
}
export type WingSpec = {
  from: number
  to?: number
  delay?: number
  /** root on the back, his right side */
  at?: V
  /** size of everything */
  size?: number
  /** upper arm, fore arm, hand: metres */
  arm?: readonly [number, number, number]
  /** angle of each part, open and folded: degrees, 0 = out, 90 = up */
  open?: readonly [number, number, number]
  shut?: readonly [number, number, number]
  /** how far each part goes to the back, open and folded */
  back?: readonly [number, number, number]
  tuck?: readonly [number, number, number]
  /** first and last angle of the hand feathers when open */
  fan?: readonly [number, number]
  /** how many: hand, fore arm, upper arm */
  count?: readonly [number, number, number]
  /** longest feather and its width */
  len?: number
  w?: number
  /** length of the feathers at the body, share of len */
  inner?: number
  /** beat, degrees */
  beat?: number
  hand: Row
  mid: Row
  /** layers over the arm, from the lowest to the highest */
  cover: readonly Row[]
  /** the arm under the feathers, and the tuft at the root */
  flesh: number
  tuft?: Row
  /** more on a part of the arm (armour, crystals): along +X * side */
  extra?: (part: 0 | 1 | 2, side: 1 | -1, len: number) => void
  /** more on a hand or arm feather (light, a gem): along +X * side */
  tip?: (side: 1 | -1, i: number, len: number, w: number) => void
}

const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0)
const q = new THREE.Quaternion(), v = new THREE.Vector3()
const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))
const frames = [0, 1, 2, 3].map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), a: 0, y: 0 }))

type Joints = Pick<WingSpec, 'at' | 'size' | 'arm' | 'open' | 'shut' | 'back' | 'tuck' | 'beat'>
/** Shoulder, elbow and wrist of both kinds of wing. */
function joints(s: Joints) {
  const size = s.size ?? 1, arm = s.arm ?? [0.24, 0.37, 0.21]
  const open = s.open ?? [56, 34, 16], shut = s.shut ?? [62, 34, -62], back = s.back ?? [30, 8, 20], tuck = s.tuck ?? [52, 26, 24]
  const beat = s.beat ?? 34

  let tilt = 0
  /** where the three parts are now. Entry 3 = the end of the hand */
  const solve = (f: FormState): void => {
    tilt = f.tilt * f.flat
    const o = clamp(f.open, -0.1, 1.15), b = f.beat * clamp(f.open, 0, 1), lag = f.beatV * clamp(f.open, 0, 1), fl = f.flat
    // up again: the wrist drops and the wing gets narrow. Down: it is wide. (In the flight b = 1 is down, on the floor it is the front.)
    const fold = clamp(lag * (1 - 2 * Math.min(1, fl * 2)), 0, 1), k0 = size * mix(0.86, 1.1, clamp(f.open, 0, 1))
    let x = 0, y = 0, z = 0
    for (let i = 0; i < 3; i++) {
      const F = frames[i]!
      F.p.set(x, y, z)
      F.a = mix(shut[i]!, mix(open[i]!, open[i]! * 0.28 - [0, 5, 14][i]!, fl), o) + b * [12, 6, 2][i]! * (1 - fl) + [6, -9, -13][i]! * fold - lag * [0, 4, 10][i]!
      // the beat goes to the front and to the back: the shoulder first, the hand last
      F.y = mix(tuck[i]!, mix(back[i]!, [14, 12, 10][i]!, fl), o) - b * beat * (1 + 0.4 * fl) * [1, 0.95, 0.8][i]! + lag * beat * [0, 0.25, 0.7][i]! * (1 + 0.5 * fl)
      F.q.setFromAxisAngle(Y, -F.y * D).multiply(q.setFromAxisAngle(Z, F.a * D))
      v.set(arm[i]! * k0, 0, 0).applyQuaternion(F.q)
      x += v.x
      y += v.y
      z += v.z
    }
    frames[3]!.p.set(x, y, z)
    frames[3]!.a = k0
  }
  /** a piece on part i at u, turned to angle a (degrees, in the plane of that part), hollow by `cup` */
  const put = (o: Live, i: number, u: number, a: number, cup: number, up: number, side: 1 | -1): void => {
    const F = frames[i]!, k0 = frames[3]!.a
    v.set(arm[i]! * k0 * u, 0, 0).applyQuaternion(F.q)
    o.p.copy(F.p).add(v)
    o.q.setFromAxisAngle(Y, -F.y * D).multiply(q.setFromAxisAngle(Z, a * D)).multiply(q.setFromAxisAngle(Y, -cup * D))
    v.set(0, 0, up * k0).applyQuaternion(o.q)
    o.p.add(v)
    // in the flight the wing lies on the air like the wing of a bird: its broad side looks down, so the beat goes up and down
    if (tilt !== 0) {
      q.setFromAxisAngle(X, tilt)
      o.p.applyQuaternion(q)
      o.q.premultiply(q)
    }
    o.s.setScalar(k0)
    if (side < 0) {
      o.p.x *= -1
      o.q.set(o.q.x, -o.q.y, -o.q.z, o.q.w)
    }
  }
  return { solve, put, size, arm, open, shut }
}

export function realWing(k: Kit, s: WingSpec): void {
  const { solve, put, size, arm, open, shut } = joints(s), at = s.at ?? [0.075, 1.20, 0.105]
  const fan = s.fan ?? [36, -66], [nh, nm, nu] = s.count ?? [9, 8, 3], L = s.len ?? 1.2, W = s.w ?? 0.2, inner = s.inner ?? 0.5
  const base = { from: s.from, to: s.to, delay: 0 }
  const D0 = s.delay ?? 0
  for (const side of [1, -1] as const) {
    const pin: V = [at[0] * side, at[1], at[2]]
    // --- the arm with the coverts that lie on it
    for (const i of [0, 1, 2] as const) {
      k.piece({ ...base, bone: 'spine_03', at: pin, delay: D0 + i * 0.05, move: (o, f) => {
        solve(f)
        put(o, i, 0, frames[i]!.a, 0, 0, side)
      } })
      const r0 = [0.062, 0.050, 0.036][i]!, r1 = [0.050, 0.036, 0.016][i]!
      k.quill({ side, len: arm[i]! * 1.04, w: r0 * 2, w1: r1 * 2, thick: 1.0, vane: [1, 1, 1, 1, 1, 1, 0.7], c: [s.flesh], kind: 'toon', ink: false, segs: 3 })
      s.cover.forEach((row, n) => {
        // rows like the tiles of a roof: the lowest is the longest, the highest one closes the front edge
        const m = Math.max(2, Math.round((arm[i]! / 0.3) * (5 + n * 1.5))), top = n / Math.max(1, s.cover.length - 1 || 1)
        const long = L * mix(0.40, 0.155, s.cover.length > 1 ? top : 0.4) * [0.86, 1, 1.12][i]!
        for (let j = 0; j < m; j++) {
          const u = (j + 0.5) / m, down = i === 2 ? mix(-60, -8, u) : i === 1 ? mix(-74, -58, u) : mix(-84, -72, u)
          for (const face of [1, -1] as const) {
            if (face < 0 && n > 0 && n < s.cover.length - 1) continue
            k.quill({ side, at: [arm[i]! * u, r0 * (0.15 + 0.75 * top), face * (r0 * mix(0.55, 1.0, 1 - Math.abs(top - 0.35)) + 0.004 * n)], angle: down + 14 * top, face, len: long * (0.92 + 0.16 * k.rnd()), w: (arm[i]! / m) * 1.75, thick: 0.1, bend: -0.05, c: row.c, kind: row.kind ?? 'toon', vane: VANE[row.vane ?? 'bird'], erode: row.erode, flutter: row.flutter, ink: row.ink ?? false, segs: 4, dark: 0.7 })
          }
        }
      })
      s.extra?.(i, side, arm[i]!)
    }
    // --- the long feathers
    const total = nh + nm + nu
    for (let n = 0; n < total; n++) {
      const hand = n < nh, up = n >= nh + nm, part = hand ? 2 : up ? 0 : 1
      const t = hand ? n / (nh - 1) : up ? (n - nh - nm) / Math.max(1, nu - 1) : (n - nh) / Math.max(1, nm - 1)
      const u = hand ? mix(1, 0.12, t) : up ? mix(0.85, 0.12, t) : mix(0.98, 0.06, t)
      // open: from the fan of the hand on in one flow to the body. Folded: all of them hang down, one over the other
      const ao = hand ? mix(fan[0], fan[1], t ** 0.85) : up ? mix(-88, -98, t) : mix(fan[1] - 6, -86, t)
      const as = hand ? mix(-74, -86, t) : up ? -98 : mix(-86, -95, t)
      const h = hand ? 0.90 + 0.10 * Math.sin(Math.PI * clamp(t * 1.15 + 0.1, 0, 1)) - 0.14 * t : up ? mix(inner, inner * 0.8, t) : mix(0.74, inner, t)
      const len = L * h, w = W * (hand ? mix(0.86, 1, t) : 1.06), row = hand ? s.hand : s.mid
      k.piece({ ...base, bone: 'spine_03', at: pin, delay: D0 + 0.10 + n * 0.016, move: (o, f) => {
        solve(f)
        const op = clamp(f.open, 0, 1.1), wag = f.beatV * clamp(f.open, 0, 1)
        const spread = mix(as, ao, op) - (hand ? 9 : 4) * clamp(wag, 0, 1) + frames[part]!.a - mix(shut[part]!, open[part]!, op)
        // the air bends them against the beat, the outer ones most
        put(o, part, u, spread, (hand ? 9 * (1 - t) : 4) * op + wag * (hand ? 26 - 14 * t : 8), -0.004 * n + 0.012, side)
      } })
      k.quill({ side, len, w, thick: 0.09, bend: hand ? 0.05 + 0.05 * (1 - t) : 0.045, sweep: hand ? -0.10 : -0.07, c: row.c, kind: row.kind ?? 'toon', vane: VANE[row.vane ?? 'bird'], erode: row.erode, flutter: row.flutter ?? 0.004, ink: row.ink ?? true, shaft: row.shaft, dark: 0.55 })
      s.tip?.(side, n, len, w)
    }
    // --- the tuft over the root: the wing comes out of the body, it is not glued on
    const T = s.tuft ?? s.cover[s.cover.length - 1]! // as dark as the front edge, so that it belongs to the arm
    k.piece({ ...base, bone: 'spine_03', at: pin, delay: D0 })
    for (let n = 0; n < 9; n++) {
      const ring = n % 3, a = [-114, -99, -84][ring]! + 10 * (k.rnd() - 0.5), row = Math.floor(n / 3)
      k.quill({ side, at: [(-0.035 + ring * 0.035) * size, (0.075 - row * 0.05) * size, (0.0 + 0.012 * (2 - row)) * size], angle: a, face: 1, len: 0.15 * size, w: 0.075 * size, thick: 0.16, bend: -0.12, c: T.c, kind: T.kind ?? 'toon', vane: VANE[T.vane ?? 'bird'], erode: T.erode, ink: T.ink ?? false, segs: 4, dark: 0.72 })
    }
  }
}

export type FinSpec = Joints & {
  from: number
  to?: number
  delay?: number
  /** angles of the ribs that spread from the wrist, open: first to last */
  fan?: readonly [number, number]
  /** ribs from the wrist and from the fore arm */
  count?: readonly [number, number]
  len?: number
  inner?: number
  /** how deep the skin is cut between two ribs, share of the length */
  cut?: number
  /** colours of the skin and of the ribs, root to tip */
  skin: readonly number[]
  rib: readonly number[]
  kind?: Kind
  flesh: readonly number[]
}
/**
 * A wing of skin on ribs: the fin of a flying fish or of a sea dragon. The skin hangs between two ribs and follows both, so it
 * opens and folds like a fan and is never torn.
 */
export function finWing(k: Kit, s: FinSpec): void {
  const { solve, put, size, arm, open, shut } = joints(s), at = s.at ?? [0.075, 1.20, 0.105]
  const fan = s.fan ?? [40, -64], [nh, nm] = s.count ?? [6, 3], L = s.len ?? 1.2, inner = s.inner ?? 0.62, cut = s.cut ?? 0.16
  const base = { from: s.from, to: s.to }, D0 = s.delay ?? 0
  const ramp = (c: readonly number[], t: number): THREE.Color => {
    const x = clamp(t, 0, 1) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x))
    return new THREE.Color(c[i]!).lerp(new THREE.Color(c[i + 1]!), x - i)
  }
  for (const side of [1, -1] as const) {
    const pin: V = [at[0] * side, at[1], at[2]]
    for (const i of [0, 1, 2] as const) {
      k.piece({ ...base, bone: 'spine_03', at: pin, delay: D0 + i * 0.05, move: (o, f) => {
        solve(f)
        put(o, i, 0, frames[i]!.a, 0, 0, side)
      } })
      const r0 = [0.055, 0.042, 0.030][i]!, r1 = [0.042, 0.030, 0.010][i]!
      k.quill({ side, len: arm[i]! * 1.05, w: r0 * 2, w1: r1 * 2, thick: 1, vane: [1.1, 1, 0.9, 0.9, 1, 1.05, 0.7], c: s.flesh, kind: 'toon', segs: 3 })
      // a claw or a short spine at every joint
      k.quill({ side, at: [arm[i]! * 0.96, r1 * 0.6, 0], angle: [70, 82, 30][i], len: [0.12, 0.17, 0.12][i]!, w: 0.045, thick: 0.7, vane: VANE.flame, c: [s.rib[0]!, s.rib[s.rib.length - 1]!], kind: 'toon', bend: 0.1, segs: 4 })
    }
    const total = nh + nm, ids: number[] = [], lens: number[] = []
    for (let n = 0; n <= total; n++) {
      // the last one lies at the body: the skin ends there
      const hand = n < nh, body = n === total, t = hand ? n / (nh - 1) : (n - nh) / Math.max(1, nm - 1)
      const part = hand ? 2 : body ? 0 : 1, u = hand ? mix(1, 0.02, t) : body ? 0.05 : mix(0.86, 0.12, t)
      const ao = hand ? mix(fan[0], fan[1], t) : body ? -100 : mix(fan[1] - 8, -90, t), as = hand ? mix(-76, -88, t) : body ? -99 : mix(-90, -96, t)
      const len = L * (hand ? 1 - 0.16 * t + 0.08 * Math.sin(Math.PI * t) : body ? inner * 0.55 : mix(0.8, inner, t))
      ids.push(k.piece({ ...base, bone: 'spine_03', at: pin, delay: D0 + 0.1 + n * 0.02, move: (o, f) => {
        solve(f)
        const op = clamp(f.open, 0, 1.1), wag = f.beatV * clamp(f.open, 0, 1)
        put(o, part, u, mix(as, ao, op) - (hand ? 8 : 3) * clamp(wag, 0, 1) + frames[part]!.a - mix(shut[part]!, open[part]!, op), (hand ? 8 * (1 - t) : 3) * op + wag * (hand ? 24 - 12 * t : 7) + 1.2 * Math.sin(f.t * 2.1 - n * 0.6), 0, side)
      } }))
      lens.push(len)
      if (!body) k.quill({ side, len: len * 1.03, w: 0.034 * size, w1: 0.012 * size, thick: 0.8, bend: 0.06, sweep: hand ? -0.05 : -0.03, vane: [1, 1, 0.9, 0.8, 0.7, 0.5, 0], c: s.rib, kind: 'toon', ink: false })
    }
    // the skin
    const NT = 7, NU = 4
    for (let n = 0; n < total; n++) {
      const verts: Parameters<Kit['raw']>[2][number][] = [], tris: number[] = []
      const phase = k.rnd()
      for (const f of [1, -1]) for (let r = 0; r <= NT; r++) for (let j = 0; j <= NU; j++) {
        const t = r / NT, u = j / NU, hang = Math.sin(Math.PI * u)
        const len = mix(lens[n]!, lens[n + 1]!, u) * (1 - cut * hang * t), x = len * t, sw = (mix(n, n + 1, u) < nh ? 0.05 : 0.03) * len * t * t
        const c = ramp(s.skin, t).multiplyScalar(mix(0.80, 1, Math.min(1, t * 1.6)) * (1 - 0.13 * (1 - hang)))
        verts.push([[x * side, -sw, 0.06 * len * t * t - 0.035 * hang * Math.sin(Math.PI * Math.min(1, t * 1.1)) + f * 0.0016], [0, 0, f], [c.r, c.g, c.b, s.kind === 'toon' ? 0 : 0.75], 0.5 + 0.28 * (u - 0.5), t, [0, phase, 0.012 * hang, 0], ids[n]!, ids[n + 1]!, u])
      }
      const W = NU + 1, N = W * (NT + 1)
      for (let r = 0; r < NT; r++) for (let j = 0; j < NU; j++) {
        const a = r * W + j, q1 = [a, a + 1, a + W + 1, a, a + W + 1, a + W], q2 = [a + N, a + N + W + 1, a + N + 1, a + N, a + N + W, a + N + W + 1]
        // the ribs go clockwise from the front edge to the body: seen from the back this side is up for him, down for the mirror
        tris.push(...(side > 0 ? [...q2, ...q1] : [...q1, ...q2]))
      }
      k.raw(false, ids[n]!, verts, tris)
    }
  }
}
