// The ways between the islands: bridges, slide rails and wind pads; and the plain wooden decks. All from the lists in districts.ts.
// The solid parts go into the merged building meshes (a bridge breaks piece by piece). The wind is one additive mesh.
import * as THREE from 'three/webgpu'
import { BLOCKS, PADS, RAILS, SPANS, spanAt, type Span } from '../../data/maps/districts'
import { padAt as flyAt, padTicks as flyTicks, type Pad, railAt, railLen, type Rail } from '../../sim/level/flowlines'
import type { Batch, P3 } from './arch-kit'
import { rnd } from './arch-kit'
import { cord, masonry, paperLantern, stoneLantern } from './arch-parts'
import { C } from './arch-roof'
import { L } from './arch-tex'
import { clock, type N, nz } from './nature-common'
import { abs, attribute, cameraPosition, cos, cross, float, fract, max, mix, normalize, sin, smoothstep, varying, vec2, vec3 } from './nature-tsl'
import { WORLD_K } from '../../sim/level/scale'
// the arc that the sim flies, in map units
const big = (p: Pad): Pad => ({ ...p, x: p.x * WORLD_K, y: p.y * WORLD_K, z: p.z * WORLD_K, tx: p.tx * WORLD_K, ty: p.ty * WORLD_K, tz: p.tz * WORLD_K })
const padTicks = (p: Pad): number => flyTicks(big(p))
const padAt = (p: Pad, t: number): [number, number, number] => { const q = flyAt(big(p), t); return [q[0] / WORLD_K, q[1] / WORLD_K, q[2] / WORLD_K] }

const IRON = 0x3d3b46, ICE = 0xbfe4f6, ICE_D = 0x7fb8dc, ROPE = 0xb9925a

// ---------------------------------------------------------------- bridges
/** frame on the bridge: t along, o metres to the side, h metres above the deck */
type Frame = { at(t: number, o?: number, h?: number): P3; yaw: number; len: number; slope(t: number): number }
function frame(s: Span): Frame {
  const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2], len = Math.hypot(dx, dz), nx = dz / len, nz2 = -dx / len
  const y = (t: number): number => { // the colliders are straight between the joints
    const k = Math.min(s.n - 1, Math.max(0, Math.floor(t * s.n))), u = t * s.n - k
    return spanAt(s, k / s.n)[1] * (1 - u) + spanAt(s, (k + 1) / s.n)[1] * u
  }
  return {
    yaw: Math.atan2(dx, dz), len,
    at: (t, o = 0, h = 0) => [s.a[0] + dx * t + nx * o, y(t) + h, s.a[2] + dz * t + nz2 * o],
    slope: t => Math.atan2(y(Math.min(1, t + 0.02)) - y(Math.max(0, t - 0.02)), len * (Math.min(1, t + 0.02) - Math.max(0, t - 0.02))),
  }
}
const range = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n)

function cross1(b: Batch, w: Batch, s: Span): void {
  const f = frame(s), W = s.w, short = f.len < 14
  const slab = (t: number, half: number, wide: number, thick: number, bev: number, o = 0, h = 0): void => {
    const p = f.at(t, o, h)
    b.at(p[0], p[1], p[2], f.yaw, -f.slope(t)).box(0, -thick, 0, wide, thick, half, bev)
  }
  const line = (o: number, h: number, n = 16): P3[] => range(n).map(t => f.at(t, o, h))
  b.noAO()
  if (s.look === 'wood') {
    const n = Math.round(f.len / 0.42)
    for (let k = 0; k < n; k++) { b.paint(C.timberLight, L.WOOD, 0.16); slab((k + 0.5) / n, f.len / n / 2 - 0.012, W + 0.12, 0.05, 0.018) }
    for (const e of [-1, 1]) {
      b.at(0, 0, 0).paint(C.lacquerDark, L.PAINT, 0.02).beam(line(e * (W - 0.15), -0.45), 0.13, 0.36)
      b.paint(C.lacquer, L.PAINT, 0.02).beam(line(e * (W - 0.05), 0.76), 0.07, 0.12).beam(line(e * (W - 0.05), 0.36), 0.045, 0.08)
      range(8).forEach((t, i) => {
        const p = f.at(t, e * (W - 0.05)), end = i % 4 === 0
        b.at(p[0], p[1], p[2], f.yaw).paint(C.lacquer, L.PAINT, 0.05).box(0, 0.38, 0, end ? 0.12 : 0.065, end ? 0.68 : 0.47, end ? 0.12 : 0.065, 0.025)
        if (end) b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.12, 1.04], [0.16, 1.08], [0.11, 1.14], [0.14, 1.22], [0.1, 1.3], [0, 1.46]], 10)
      })
      // arched lamp posts, one on each side in turn
      for (const t of e > 0 ? [0.13, 0.62] : [0.37, 0.87]) {
        const p = f.at(t, e * (W + 0.02)), q = f.at(t, e * (W - 0.72))
        b.at(0, 0, 0).paint(C.lacquerDark, L.PAINT, 0).tube([p, [p[0], p[1] + 1.9, p[2]], [p[0] * 0.8 + q[0] * 0.2, p[1] + 2.5, p[2] * 0.8 + q[2] * 0.2], [q[0], q[1] + 2.62, q[2]]], 0.055, 6)
        paperLantern(w, q[0], q[1] + 2.6, q[2], 0.24, 0xff5a1e, 2.2)
      }
    }
  } else if (s.look === 'rope') {
    const n = Math.round(f.len / 0.34)
    for (let k = 0; k < n; k++) {
      b.paint(rnd() < 0.2 ? 0x6b5a34 : 0x7d5c3c, L.WOOD, 0.22)
      const p = f.at((k + 0.5) / n, (rnd() - 0.5) * 0.09)
      b.at(p[0], p[1], p[2], f.yaw + (rnd() - 0.5) * 0.06, -f.slope((k + 0.5) / n)).box(0, -0.05, 0, W + rnd() * 0.12, 0.05, f.len / n / 2 - 0.025, 0.02)
    }
    for (const e of [-1, 1]) {
      const top = range(20).map(t => f.at(t, e * (W + 0.04), 0.86 + 0.34 * (2 * t - 1) ** 2))
      b.at(0, 0, 0).paint(ROPE, L.CLOTH, 0).tube(top, 0.055, 6).tube(line(e * W, -0.1, 18), 0.06, 5).tube(range(18).map(t => f.at(t, e * (W + 0.02), 0.42)), 0.025, 4)
      const m = Math.round(f.len / 1.15)
      for (let k = 1; k < m; k++) { const t = k / m; b.tube([f.at(t, e * W, -0.12), f.at(t, e * (W + 0.03), 0.86 + 0.34 * (2 * t - 1) ** 2)], 0.022, 4) }
      for (const t of [0, 1]) {
        const p = f.at(t, e * (W + 0.05))
        b.at(p[0], p[1], p[2], f.yaw).paint(0x5b3d28, L.WOOD, 0.1).lathe(0, 0, [[0.2, -1.4], [0.17, 1.35], [0.12, 1.45], [0, 1.45]], 9)
        b.paint(ROPE, L.CLOTH, 0).lathe(0, 0, [[0.19, 1.02], [0.25, 1.08], [0.25, 1.24], [0.19, 1.3]], 9)
        if (!short) b.paint(C.lacquer, L.CLOTH, 0).box(0, 0.62, 0, 0.21, 0.09, 0.21, 0.03)
      }
    }
  } else if (s.look === 'iron') {
    const n = Math.round(f.len / 1.05)
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n
      b.paint(k % 2 ? 0x4a4652 : 0x5a5058, L.GOLD, 0.1); slab(t, f.len / n / 2 - 0.02, W, 0.07, 0.02)
      b.paint(0x2c2a33, L.GOLD, 0.05)
      for (const o of [-0.72, 0, 0.72]) slab(t, f.len / n / 2 - 0.12, 0.05, 0.02, 0.01, o * W, 0.03)
      b.paint(0x8a7a6a, L.GOLD, 0)
      for (const o of [-1, 1]) for (const q of [-0.35, 0.35]) slab(t + q / n, 0.045, 0.045, 0.025, 0.012, o * (W - 0.16), 0.035)
    }
    for (const e of [-1, 1]) {
      b.at(0, 0, 0).paint(IRON, L.GOLD, 0.03).beam(line(e * (W - 0.06), -0.5), 0.11, 0.48)
      const P = 6
      for (let k = 0; k <= P; k++) {
        const p = f.at(k / P, e * W), big = k % P === 0
        b.at(p[0], p[1], p[2], f.yaw).paint(IRON, L.GOLD, 0.05).box(0, big ? 0.7 : 0.4, 0, big ? 0.17 : 0.09, big ? 1.1 : 0.55, big ? 0.17 : 0.09, 0.03, big ? 0.8 : 1)
        if (big) b.paint(0xff7a24, L.GLOW, 0).bright(3).lathe(0, 0, [[0.16, 1.8], [0.2, 1.95], [0.1, 2.2], [0, 2.45]], 7)
        if (k < P) chain(b, f.at(k / P, e * W, 0.86), f.at((k + 1) / P, e * W, 0.86), 0.28, 0.1)
      }
    }
  } else if (s.look === 'ice') {
    const n = Math.round(f.len / 1.3)
    for (let k = 0; k < n; k++) for (const o of [-0.5, 0.5]) {
      b.paint(rnd() < 0.3 ? 0xeaf6ff : rnd() < 0.5 ? ICE : ICE_D, L.PLASTER, 0.07)
      slab((k + 0.5) / n, f.len / n / 2 - 0.012, W / 2 - 0.01, 0.14 + rnd() * 0.05, 0.035, o * W)
    }
    for (const e of [-1, 1]) {
      b.at(0, 0, 0).paint(ICE_D, L.PLASTER, 0.03).beam(line(e * (W - 0.1), -0.62), 0.16, 0.5)
      b.paint(ICE, L.PLASTER, 0.02).beam(line(e * (W - 0.02), 0.7), 0.09, 0.13)
      const P = 8
      for (let k = 0; k <= P; k++) {
        const p = f.at(k / P, e * W), big = k % 4 === 0
        // crystal posts
        b.at(p[0], p[1], p[2], rnd() * 3, (rnd() - 0.5) * 0.1).paint(big ? 0x9fdcff : ICE, big ? L.GLOW : L.PLASTER, 0.05).bright(big ? 0.75 : 1)
        b.lathe(0, 0, big ? [[0.13, -0.3], [0.2, 0.9], [0, 1.7]] : [[0.07, -0.1], [0.09, 0.72], [0, 0.8]], 6, true)
        if (k < P) for (let q = 0; q < 3; q++) { // icicles under the edge
          const c = f.at((k + (q + rnd()) / 3) / P, e * W, -0.5)
          b.at(c[0], c[1], c[2]).paint(0xdff2ff, L.PLASTER, 0.04).lathe(0, 0, [[0.07, 0], [0.04, -0.35 - rnd() * 0.3], [0, -0.7 - rnd() * 0.6]], 5, true)
        }
      }
    }
  } else {
    // stone: heavy slabs, a low wall, lanterns on the end posts
    const n = Math.round(f.len / 0.95)
    for (let k = 0; k < n; k++) for (const o of [-2 / 3, 0, 2 / 3]) { b.paint((k + (o ? 1 : 0)) % 2 ? C.stone : C.stoneLight, L.STONE, 0.1); slab((k + 0.5) / n, f.len / n / 2 - 0.014, W / 3 - 0.012, 0.13, 0.03, o * W) }
    for (const e of [-1, 1]) {
      b.at(0, 0, 0).paint(C.stoneDark, L.STONE, 0.03).beam(line(e * (W - 0.2), -0.75), 0.22, 0.62)
      b.paint(C.stoneLight, L.STONE, 0.02).beam(line(e * (W - 0.05), 0.68), 0.15, 0.17)
      const P = 8
      for (let k = 0; k <= P; k++) {
        const p = f.at(k / P, e * (W - 0.05)), big = k % P === 0
        b.at(p[0], p[1], p[2], f.yaw).paint(C.stone, L.STONE, 0.06).box(0, big ? 0.45 : 0.36, 0, big ? 0.3 : 0.14, big ? 0.75 : 0.42, big ? 0.3 : 0.14, 0.04)
        if (big) stoneLantern(b, p[0], p[1] + 1.15, p[2], 0.75)
        else b.paint(C.stoneLight, L.STONE, 0.04).lathe(0, 0, [[0.1, 0.78], [0.17, 0.9], [0.17, 0.99], [0.07, 1.1], [0, 1.14]], 9)
      }
    }
    // the arch below
    b.at(0, 0, 0).paint(C.stoneDark, L.BLOCK, 0.04).beam(range(14).map(t => f.at(t, 0, -1.0 - 2.2 * (2 * t - 1) ** 2)), W - 0.5, 0.55)
  }
  // a stone foot on both rims
  if (!short) for (const [t, k] of [[0, -1], [1, 1]] as const) {
    const p = f.at(t), d: P3 = [Math.sin(f.yaw) * k * 0.7, 0, Math.cos(f.yaw) * k * 0.7]
    b.at(p[0] + d[0], p[1] - 0.62, p[2] + d[2], f.yaw).paint(s.look === 'iron' ? 0x5b545c : s.look === 'ice' ? 0xa8c4da : C.stoneDark, L.BLOCK, 0.04).box(0, 0, 0, W + 0.5, 0.6, 0.95, 0.06)
  }
}

/** iron chain with real links */
function chain(b: Batch, a: P3, c: P3, sag: number, r: number, color: number = IRON): void {
  const n = Math.max(3, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / (r * 2.9)))
  const at = (t: number): P3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t]
  for (let k = 0; k < n; k++) link(b, at((k + 0.5) / n), at(k / n), at((k + 1) / n), r, k % 2 === 1, color)
}
function link(b: Batch, p: P3, a: P3, c: P3, r: number, flat: boolean, color: number): void {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2]
  b.at(p[0], p[1], p[2], Math.atan2(dx, dz), -Math.atan2(dy, Math.hypot(dx, dz))).paint(color, L.GOLD, 0.08)
  const k = r * 0.3
  for (const e of [-1, 1]) {
    if (flat) b.box(e * r * 0.75, 0, 0, k, k, r * 1.75, k * 0.6); else b.box(0, e * r * 0.75, 0, k, k, r * 1.75, k * 0.6)
    b.box(0, 0, e * r * 1.6, flat ? r * 0.8 : k, flat ? k : r * 0.8, k, k * 0.6)
  }
}

// ---------------------------------------------------------------- slide rails
function railPost(b: Batch, r: Rail, end: boolean): void {
  const [x, y, z, dx, , dz] = railAt(r, end ? railLen(r)[r.pts.length - 1]! : 0), k = end ? 1 : -1
  const h = Math.hypot(dx, dz) || 1, X = x + (dx / h) * k * 0.5, Z = z + (dz / h) * k * 0.5, yaw = Math.atan2(dx, dz)
  b.at(X, y, Z, yaw).noAO()
  const [wood, cap, layer] = ({ rope: [C.lacquer, C.gold, L.PAINT], chain: [IRON, 0x8a7a6a, L.GOLD], ice: [ICE, 0x9fdcff, L.PLASTER], vine: [0x5b3d28, 0x6f8a3a, L.WOOD] } as const)[r.look]
  // a gate that you slide through: two posts and a bar, the line ends below it
  for (const e of [-1, 1]) {
    b.paint(wood, layer, 0.05).box(e * 0.75, 0.35, 0, 0.12, 2.0, 0.12, 0.035)
    b.paint(cap, r.look === 'ice' ? L.GLOW : r.look === 'vine' ? L.CLOTH : L.GOLD, 0).lathe(e * 0.75, 0, [[0.13, 2.32], [0.18, 2.4], [0.12, 2.52], [0, 2.8]], 8)
  }
  b.paint(wood, layer, 0.05).box(0, 2.1, 0, 1.12, 0.12, 0.15, 0.04).box(0, -0.12, 0, 0.8, 0.1, 0.11, 0.03)
}
export function slideRail(b: Batch, w: Batch, r: Rail): void {
  {
    railPost(b, r, false)
    railPost(b, r, true)
    const pts = r.pts.map(p => [p[0], p[1] - 0.07, p[2]] as P3), L1 = railLen(r)[r.pts.length - 1]!
    b.at(0, 0, 0).noAO()
    if (r.look === 'rope') {
      b.paint(ROPE, L.CLOTH, 0).tube(pts, 0.075, 7)
      for (let d = 3.5; d < L1 - 3; d += 3.4) {
        const p = railAt(r, d), k = Math.round(d / 3.4)
        paperLantern(w, p[0], p[1] - 0.1, p[2], 0.26, [0xff5a2a, 0xffb347, 0xff3d4a, 0xffd27a][k % 4]!, 2.4)
      }
    } else if (r.look === 'chain') {
      const n = Math.round(L1 / 0.62)
      for (let k = 0; k < n; k++) { const a = railAt(r, (k / n) * L1), c = railAt(r, ((k + 1) / n) * L1), m = railAt(r, ((k + 0.5) / n) * L1); link(b, [m[0], m[1] - 0.14, m[2]], [a[0], a[1], a[2]], [c[0], c[1], c[2]], 0.24, k % 2 === 1, 0x4d4a56) }
    } else if (r.look === 'ice') {
      b.paint(0xcdeeff, L.PLASTER, 0).beam(pts, 0.34, 0.07).paint(0x8fd4ff, L.GLOW, 0).bright(0.8)
      for (const e of [-1, 1]) b.beam(pts.map((p, i) => { const q = pts[Math.min(pts.length - 1, i + 1)]!, o = pts[Math.max(0, i - 1)]!, l = Math.hypot(q[0] - o[0], q[2] - o[2]) || 1; return [p[0] - ((q[2] - o[2]) / l) * e * 0.36, p[1], p[2] + ((q[0] - o[0]) / l) * e * 0.36] as P3 }), 0.035, 0.12)
      for (let d = 1.5; d < L1 - 1; d += 0.9) { const p = railAt(r, d), s = 0.3 + rnd() * 0.8; b.at(p[0] + (rnd() - 0.5) * 0.4, p[1] - 0.06, p[2] + (rnd() - 0.5) * 0.4).paint(0xdff2ff, L.PLASTER, 0.04).lathe(0, 0, [[0.055, 0], [0.03, -s * 0.5], [0, -s]], 5, true) }
    } else {
      b.paint(0x4a6a2c, L.WOOD, 0).tube(pts, 0.09, 7)
      b.paint(0x5a7a34, L.WOOD, 0).tube(range(70).map(t => { const p = railAt(r, t * L1), a = t * L1 * 2.2; return [p[0] + Math.cos(a) * 0.11, p[1] - 0.07 + Math.sin(a) * 0.11, p[2]] as P3 }), 0.035, 5)
      for (let d = 0.8; d < L1; d += 0.42) {
        const p = railAt(r, d), a = rnd() * 6.283, s = 0.2 + rnd() * 0.18
        b.at(p[0], p[1] - 0.1, p[2], a, 0.6 + rnd() * 0.6).paint(rnd() < 0.5 ? 0x5f8f34 : 0x86b046, L.CLOTH, 0.12)
        for (const f of [1, -1]) b.poly([[0, 0, 0], [s * 0.42, 0, s * 0.6], [0, 0, s * 1.35], [-s * 0.42, 0, s * 0.6]], [0, f, 0], q => [q[0], q[2]])
        if (rnd() < 0.12) b.at(p[0], p[1] - 0.16, p[2], a).paint(0xffd9ec, L.CLOTH, 0.05).lathe(0, 0, [[0, 0], [0.12, -0.05], [0.05, -0.12], [0, -0.1]], 6)
      }
    }
  }
}

// ---------------------------------------------------------------- pads
/** The stone disc of every pad: a ring of wedges and a carved swirl. */
export function padStones(b: Batch): void {
  for (const p of PADS) {
    const yaw = Math.atan2(p.tx - p.x, p.tz - p.z)
    b.at(p.x, p.y, p.z, yaw).noAO()
    const R = p.r + 0.22, n = 12
    b.paint(0x5d6b78, L.STONE, 0.02).lathe(0, 0, [[R - 0.3, -0.3], [R - 0.3, 0.035], [0, 0.04]], 24)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, front = k === 0
      const c = Math.cos(a), s = Math.sin(a)
      b.at(p.x + (Math.cos(yaw) * s + Math.sin(yaw) * c) * (R - 0.12), p.y, p.z + (-Math.sin(yaw) * s + Math.cos(yaw) * c) * (R - 0.12), yaw + a)
      b.paint(front ? C.gold : k % 2 ? C.stoneLight : C.stone, front ? L.GOLD : L.STONE, 0.05).box(0, -0.08, 0, (Math.PI * R) / n - 0.03, 0.15, 0.17, 0.035)
    }
    b.at(p.x, p.y, p.z, yaw)
    // three arms that turn in, inlaid
    for (let k = 0; k < 3; k++) b.paint(0x8ff0e0, L.GLOW, 0).bright(0.9).tube(range(12).map(t => { const a = (k / 3) * 6.2832 + t * 2.6, q = (R - 0.42) * (1 - t * 0.85); return [Math.sin(a) * q, 0.035, Math.cos(a) * q] as P3 }), t => 0.045 * (1.1 - t), 5)
  }
}

/** A deck on four legs: planks, a border and cross braces. The boxes are in BLOCKS. */
export function decks(B: (region: string) => Batch): void {
  for (const q of BLOCKS) {
    if (q.style !== 'deck' && q.style !== 'leg') continue
    const b = B(q.region)
    b.at(q.x, q.y, q.z).noAO()
    if (q.style === 'leg') {
      b.paint(C.timber, L.WOOD, 0.08).box(0, 0, 0, q.hx * 0.95, q.hy, q.hz * 0.95, 0.03)
      b.paint(ROPE, L.CLOTH, 0).lathe(0, 0, [[q.hx * 1.2, q.hy - 0.5], [q.hx * 1.5, q.hy - 0.44], [q.hx * 1.5, q.hy - 0.3], [q.hx * 1.2, q.hy - 0.24]], 8)
      continue
    }
    const n = Math.round((q.hx * 2) / 0.32)
    for (let k = 0; k < n; k++) b.paint(C.timberLight, L.WOOD, 0.18).box(-q.hx + ((k + 0.5) * 2 * q.hx) / n, q.hy - 0.05, 0, q.hx / n - 0.012, 0.05, q.hz + 0.08 + rnd() * 0.05, 0.015)
    for (const e of [-1, 1]) {
      b.paint(C.timber, L.WOOD, 0.05).box(0, -0.06, e * (q.hz - 0.18), q.hx + 0.1, 0.09, 0.09, 0.025).box(e * (q.hx - 0.18), -0.16, 0, 0.08, 0.08, q.hz + 0.05, 0.025)
      const y0 = -1.5
      for (const [x0, x1] of [[-1, 1], [1, -1]] as const) b.paint(C.timber, L.WOOD, 0.08).tube([[x0 * (q.hx - 0.18), y0, e * (q.hz - 0.18)], [x1 * (q.hx - 0.18), -0.2, e * (q.hz - 0.18)]], 0.05, 5)
    }
    void cord; void masonry
  }
}

export function bridges(B: (region: string) => Batch, w: Batch): void {
  for (const s of SPANS) cross1(B(s.region), w, s)
}

// ---------------------------------------------------------------- the wind on pads and rails
/** Additive streaks: a column that turns over every pad, a flow of dashes along its arc, and a light that runs along each rail. One draw call. */
export function windLines(): THREE.Mesh {
  // position: on the line. dir: tangent. d: metres along, side -1..1, half width, kind (0 arc, 1 rail, 2 column). e: fade, phase
  const pos: number[] = [], dir: number[] = [], d: number[] = [], e: number[] = [], index: number[] = []
  const strip = (pts: P3[], width: number, kind: number, fade: (t: number) => number, phase: number): void => {
    const base = pos.length / 3
    let m = 0
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)]!, c = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) || 1
      if (i) { const o = pts[i - 1]!; m += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]) }
      for (const s of [-1, 1]) {
        pos.push(...p); dir.push((c[0] - a[0]) / l, (c[1] - a[1]) / l, (c[2] - a[2]) / l)
        d.push(m, s, width, kind); e.push(fade(i / (pts.length - 1)), phase)
      }
      if (i) { const q = base + i * 2; index.push(q - 2, q - 1, q, q, q - 1, q + 1) }
    })
  }
  PADS.forEach((p, i) => {
    const T = padTicks(p), yaw = Math.atan2(p.tx - p.x, p.tz - p.z)
    for (const o of [-0.45, 0, 0.45]) strip(range(16).map(t => { const q = padAt(p, t * T * 0.5); return [q[0] + Math.cos(yaw) * o * (1 + t), q[1] + 0.4, q[2] - Math.sin(yaw) * o * (1 + t)] as P3 }), o ? 0.05 : 0.09, 0, t => smoothFade(t) * (o ? 0.6 : 1), i * 0.37 + o * 3)
    // rising spirals
    for (let k = 0; k < 4; k++) strip(range(14).map(t => { const a = (k / 4) * 6.283 + t * 3.4, q = p.r * (0.95 - 0.35 * t); return [p.x + Math.cos(a) * q, p.y + 0.1 + t * 2.4, p.z + Math.sin(a) * q] as P3 }), 0.09, 2, t => Math.sin(Math.PI * Math.min(1, t * 1.05)) , k * 0.25 + i * 0.13)
  })
  RAILS.forEach((r, i) => { const n = r.pts.length; strip(r.pts.map(p => [p[0], p[1] + 0.02, p[2]] as P3), r.look === 'ice' ? 0.3 : 0.16, 1, t => Math.min(1, t * n * 0.5, (1 - t) * n * 0.5), i * 0.6) })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('dir', new THREE.Float32BufferAttribute(dir, 3))
  g.setAttribute('ld', new THREE.Float32BufferAttribute(d, 4))
  g.setAttribute('le', new THREE.Float32BufferAttribute(e, 2))
  g.setIndex(index)
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })
  const P: N = attribute('position', 'vec3'), D: N = attribute('dir', 'vec3'), A: N = attribute('ld', 'vec4'), E: N = attribute('le', 'vec2')
  const eye = cameraPosition.sub(P), far = eye.length()
  const sideV = normalize(cross(D, eye)) as N
  m.positionNode = P.add(sideV.mul(A.y).mul(A.z).mul(max(far.mul(0.03), 1)))
  const v: N = varying(A), f: N = varying(E)
  const t = clock
  const rail = smoothstep(0.5, 0.6, v.w).mul(smoothstep(1.5, 1.4, v.w)), col = smoothstep(1.5, 1.6, v.w)
  // arcs: long dashes that run outward. rails: one light every 14 m. columns: soft bands that climb
  const s0 = fract(v.x.mul(0.16).sub(t.mul(1.15)).add(f.y)), s1 = fract(v.x.div(14).sub(t.mul(1.1)).add(f.y)), s2 = fract(v.x.mul(0.3).sub(t.mul(0.9)).add(f.y))
  const comet = (x: N, tail: number): N => smoothstep(1 - tail, 0.97, x).mul(smoothstep(1.0, 0.97, x)) as N
  const k = mix(mix(comet(s0, 0.6), comet(s1, 0.3).add(0.03), rail), smoothstep(0, 0.5, s2).mul(smoothstep(1, 0.5, s2)), col)
  const soft = smoothstep(1, 0.1, abs(v.y))
  const near = varying(smoothstep(90, 40, far)) as N
  m.colorNode = mix(vec3(0.45, 1.0, 0.9), vec3(1.0, 0.95, 0.8), rail).mul(k).mul(soft).mul(f.x).mul(near).mul(mix(float(0.75), float(1.1), rail))
  void nz; void vec2; void cos; void sin
  const mesh = new THREE.Mesh(g, m)
  mesh.name = 'wind-ways'
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  return mesh
}
const smoothFade = (t: number): number => Math.min(1, t * 6) * Math.max(0, 1 - t) ** 1.2
