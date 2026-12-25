// MARKET, the south-east island: a festival that never ends. A paper dragon climbs the mast in the middle of the square,
// strings of lanterns run from it to every house, stalls are full of goods and steam, streamers and kites fly over the roofs.
// Everything hangs on a house, a stall or the mast, and falls when that breaks.
import * as THREE from 'three/webgpu'
import { D_HOUSES, D_LANTERNS, D_STALLS, MAST, RAILS, TOWERS, type Tower } from '../../data/maps/districts'
import { MARKET, SQUARE } from '../../data/maps/isles'
import type { Batch, P3 } from './arch-kit'
import { cord, paperLantern } from './arch-parts'
import { C } from './arch-roof'
import { L } from './arch-tex'
import type { Scenery, WorldCtx } from './index'
import { Breaks, falling, FREE, glows, Kit, smallLantern, vapour, type Glow, type Owner, type Vapour } from './isle-kit'
import { GroundMap, rng, WIND } from './nature-common'
import { vec3 } from './nature-tsl'

const M = MARKET
const CENTRE = new THREE.Vector3(M.x, 6, M.z)
const RED = 0xff5418, AMBER = 0xffa030, CREAM = 0xffd27a, ROSE = 0xff3d4a, JADE = 0x43d6a0
const CLOTH: Record<string, [number, number]> = { red: [0xc7321f, 0xf6e3c0], gold: [0xe0992c, 0xfbeccb], blue: [0x2a659f, 0xeaf0e6], teal: [0x23827a, 0xf3e6c4], rust: [0xb0482a, 0xf6e3c0] }

/** A sign that looks like writing and says nothing: strokes from a seed, about 1 x 1 around (0, y). */
function glyph(b: Batch, y: number, z: number, s: number, seed: number, color: number, layer: number = L.GOLD): void {
  const r = rng(seed * 97 + 5)
  b.paint(color, layer, 0.02)
  const bar = (x: number, v: number, w: number, h: number): void => void b.box(x * s, y + v * s, z, w * s, h * s, 0.014, 0.006)
  const kind = seed % 4
  bar(0, 0.36, 0.34 + r() * 0.08, 0.045)
  if (kind !== 1) bar(0, 0.05, 0.045, 0.4)
  if (kind === 1 || kind === 3) for (const e of [-1, 1]) bar(e * 0.27, -0.02, 0.042, 0.3)
  if (kind !== 2) bar(0, -0.02 + r() * 0.1, 0.26, 0.04)
  if (kind === 2) for (const e of [-1, 1]) { bar(e * 0.2, 0.12, 0.12, 0.038); bar(e * 0.3, -0.16, 0.04, 0.2) }
  bar((r() - 0.5) * 0.12, -0.38, 0.2 + r() * 0.18, 0.045)
  if (kind === 0) for (const e of [-1, 1]) bar(e * 0.26, -0.2, 0.07, 0.05)
}
/** hanging cloth with a border, a glyph and a wavy lower edge. Local frame: top edge at y0, face to +z. */
function drape(b: Batch, w: number, y0: number, h: number, body: number, trim: number, seed: number, tails = 3): void {
  const f = (u: number, v: number): P3 => [(u - 0.5) * w, y0 - v * h - (v > 0.98 ? 0.09 * w * Math.abs(Math.sin(u * Math.PI * tails)) : 0), 0.05 * Math.sin(u * 9 + v * 4 + seed) * v]
  b.paint(body, L.CLOTH, 0.05).grid(9, 5, f, (u, v) => [u * w, v * h], [0, 0, 1], (u, v) => 0.8 + 0.28 * Math.abs(Math.sin(u * 9 + seed)) + 0.1 * v)
  b.paint(trim, L.CLOTH, 0.03)
  for (const s of [-1, 1]) b.box(s * (w / 2 - 0.055), y0 - h * 0.49, 0.045, 0.022, h * 0.47, 0.006, 0)
  b.box(0, y0 - 0.08, 0.04, w / 2 - 0.04, 0.022, 0.006, 0).box(0, y0 - h * 0.94, 0.06, w / 2 - 0.07, 0.022, 0.006, 0)
}
/** striped awning that slopes down to +z, with a scalloped front */
function awning(b: Batch, half: number, y0: number, out: number, drop: number, cols: [number, number]): void {
  const n = Math.max(4, Math.round((half * 2) / 0.5)), w = (half * 2) / n
  for (let k = 0; k < n; k++) {
    const x = -half + w * (k + 0.5)
    b.paint(cols[k % 2]!, L.CLOTH, 0.04)
    b.grid(1, 4, (u, v) => [x + (u - 0.5) * w, y0 - drop * v - 0.12 * Math.sin(Math.PI * v), out * v], (u, v) => [u * w, v * out], [0, 1, 0.3])
    b.grid(4, 1, (u, v) => [x + (u - 0.5) * w, y0 - drop - v * (0.13 + 0.15 * Math.sin(Math.PI * u)), out + 0.01], (u, v) => [u * w, v * 0.3], [0, 0, 1])
  }
}

type Goods = 'fruit' | 'soup' | 'masks' | 'pots' | 'skewers'
function goods(b: Batch, kind: Goods, r: () => number, put: (dx: number) => void): void {
  // put(dx) moves the frame along the counter; y = 0 is the counter top, +z is the buyer
  if (kind === 'fruit') for (let k = 0; k < 4; k++) {
    put(-1.15 + k * 0.76)
    b.paint(C.timberLight, L.PLANK).box(0, 0.05, 0.02, 0.33, 0.05, 0.3, 0.015)
    const c = [0xf08a24, 0xd2382a, 0x9cbb3a, 0xf3c83c][k]!
    for (const [y, n] of [[0.15, 3], [0.29, 2], [0.41, 1]] as const) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) b.paint(c, L.PAINT, 0.12).lathe((i - (n - 1) / 2) * 0.19, 0.02 + (j - (n - 1) / 2) * 0.18, [[0, y - 0.09], [0.085, y - 0.03], [0.09, y + 0.03], [0.045, y + 0.085], [0, y + 0.08]], 6)
  } else if (kind === 'soup') {
    put(-0.55)
    b.paint(0x33302e, L.PAINT).lathe(0, 0, [[0.36, 0], [0.42, 0.1], [0.42, 0.42], [0.46, 0.45], [0.46, 0.5], [0.38, 0.5], [0.38, 0.44], [0, 0.44]], 14)
    b.paint(0xd98636, L.PAINT).lathe(0, 0, [[0.375, 0.455], [0, 0.46]], 14)
    b.paint(0xff7a24, L.GLOW, 0).bright(2.4).lathe(0, 0, [[0.4, 0.0], [0.41, 0.05]], 14)
    b.paint(C.timberLight, L.WOOD).tube([[0.1, 0.48, 0.05], [0.42, 0.86, 0.12]], 0.018, 5)
    for (let k = 0; k < 6; k++) { put(0.25 + (k % 3) * 0.34); b.paint(k % 2 ? 0xe9e2d0 : 0x3f77a8, L.PAINT, 0.08).lathe(0, k < 3 ? 0.17 : -0.13, [[0.07, 0], [0.09, 0.03], [0.145, 0.12], [0.13, 0.12], [0, 0.07]], 10) }
  } else if (kind === 'masks') {
    put(0)
    b.paint(C.timber, L.WOOD).box(0, 0.62, -0.18, 1.35, 0.03, 0.03, 0.01).box(0, 0.2, -0.18, 1.35, 0.03, 0.03, 0.01)
    for (const s of [-1, 1]) b.box(s * 1.33, 0.4, -0.18, 0.03, 0.42, 0.03, 0.01)
    const col = [0xc7321f, 0xf1e7d2, 0x2f7f6e, 0xe9ad3f, 0x2a3f78, 0xf1e7d2, 0xc7321f]
    for (let k = 0; k < 7; k++) {
      const x = -1.1 + k * 0.365, y = k % 2 ? 0.34 : 0.55, c = col[k]!
      b.paint(c, L.PAINT, 0.03).box(x, y, -0.1, 0.13, 0.16, 0.05, 0.05, 0.86)
      b.paint(k % 3 ? 0x201a22 : 0xe9ad3f, L.PAINT)
      for (const e of [-1, 1]) { b.box(x + e * 0.055, y + 0.03, -0.045, 0.034, 0.014, 0.012, 0); if (k % 2 === 0) b.box(x + e * 0.09, y + 0.18, -0.09, 0.022, 0.06, 0.02, 0.01, 0.4) }
      b.box(x, y - 0.075, -0.045, 0.055, 0.012, 0.012, 0)
    }
    for (let k = 0; k < 6; k++) b.paint([ROSE, AMBER, JADE][k % 3]!, L.GLOW, 0).bright(1.3).lathe(-1.0 + k * 0.4, 0.2, [[0.03, 0], [0.08, 0.05], [0.08, 0.13], [0.03, 0.18]], 8)
  } else if (kind === 'pots') for (let k = 0; k < 7; k++) {
    put(-1.2 + k * 0.4)
    const s = 0.8 + r() * 0.5
    b.paint([0x3f77a8, 0xb0482a, 0x2f7f6e, 0xe6dcc6][k % 4]!, L.PAINT, 0.08).lathe(0, (k % 2) * 0.2 - 0.08, [[0.07 * s, 0], [0.15 * s, 0.1 * s], [0.16 * s, 0.2 * s], [0.08 * s, 0.33 * s], [0.1 * s, 0.4 * s], [0.06 * s, 0.4 * s]], 11)
  } else {
    put(0)
    b.paint(0x2d2a2a, L.PAINT).box(-0.35, 0.1, 0.02, 0.75, 0.1, 0.2, 0.02)
    b.paint(0xff5a1c, L.GLOW, 0).bright(3).box(-0.35, 0.2, 0.02, 0.68, 0.01, 0.14, 0)
    for (let k = 0; k < 8; k++) {
      const x = -0.98 + k * 0.18
      b.paint(0xd9b77c, L.WOOD).box(x, 0.24, 0.1, 0.008, 0.008, 0.3, 0)
      for (let i = 0; i < 3; i++) b.paint(i === 1 ? 0xe9c06a : 0x9c4a24, L.PAINT, 0.15).box(x, 0.255, -0.1 + i * 0.11, 0.038, 0.032, 0.046, 0.012)
    }
    for (let k = 0; k < 3; k++) b.paint(0xe6dcc6, L.PAINT).lathe(0.72 + k * 0.26, 0.05, [[0.09, 0], [0.11, 0.2], [0.05, 0.25], [0.05, 0.3], [0, 0.3]], 9)
  }
}

/** The paper dragon: a lit body that winds up the mast, the head on top looks to the gate. */
function dragon(kit: Kit, glow: Glow[], own: Owner, group: number): void {
  const N = 58, turns = 2.15
  const path = (t: number): P3 => {
    const a = 2.3 + t * turns * Math.PI * 2, w = Math.min(1, t * 5)
    // the last part leaves the mast and reaches out over the square
    const k = Math.max(0, (t - 0.84) / 0.16), R = (1.35 + 0.35 * Math.sin(t * 17)) * (0.5 + 0.5 * w)
    const x = Math.cos(a) * R, z = Math.sin(a) * R, y = 4.3 + t * 6.7 + 0.28 * Math.sin(t * 21)
    const e = k * k * (3 - 2 * k)
    return [MAST.x + x * (1 - e) - 2.5 * e, MAST.y + y + 0.75 * Math.sin(k * Math.PI) - 0.25 * e, MAST.z + z * (1 - e) - 2.2 * e]
  }
  const rad = (t: number): number => 0.5 * Math.sin(Math.PI * Math.min(0.5, 0.06 + t * 1.6)) * (t > 0.9 ? 1 - (t - 0.9) * 2.2 : 1)
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N, tm = (t0 + t1) / 2, p = path(tm), a = path(t0), c = path(t1), R = rad(tm)
    const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], l = Math.hypot(dx, dz)
    kit.add(own, b => {
      // lit paper: scales in two reds, a gold rib at every joint
      b.paint(i % 2 ? 0xff3a14 : 0xff5a1a, L.GLOW, 0.04).bright(i % 2 ? 1.0 : 1.3).tube([a, p, c], q => rad(t0 + (t1 - t0) * q) * (1 + 0.07 * Math.sin(Math.PI * q)), 12)
      b.paint(C.gold, L.GOLD).tube([[a[0] - dx * 0.06, a[1] - dy * 0.06, a[2] - dz * 0.06], [a[0] + dx * 0.1, a[1] + dy * 0.1, a[2] + dz * 0.1]], rad(t0) * 1.1, 12)
      // fins on the back, belly plates
      b.at(p[0], p[1], p[2], Math.atan2(dx, dz), -Math.atan2(dy, l))
      b.paint(i % 2 ? 0x2fb78a : 0x1f8f7c, L.CLOTH, 0.08).poly([[0, R * 0.9, -0.2], [0, R * 0.9, 0.2], [0, R + 0.5 * (0.4 + R), -0.3]], [1, 0.2, 0], q => [q[2], q[1]]).poly([[0.012, R * 0.9, -0.2], [0.012, R * 0.9, 0.2], [0.012, R + 0.5 * (0.4 + R), -0.3]], [-1, 0.2, 0], q => [q[2], q[1]])
      b.paint(CREAM, L.GLOW, 0).bright(1.25).box(0, -R * 0.9, 0, R * 0.55, R * 0.16, 0.13, 0.03)
      if (i === 14 || i === 24 || i === 36 || i === 46) for (const s of [-1, 1]) {
        b.paint(0xc7321f, L.PAINT).tube([[s * R * 0.8, -0.1, 0], [s * (R + 0.35), -0.42, 0.15], [s * (R + 0.3), -0.8, 0.45]], q => 0.13 - q * 0.06, 7)
        b.paint(C.gold, L.GOLD)
        for (const f of [-1, 0, 1]) b.tube([[s * (R + 0.3), -0.78, 0.45], [s * (R + 0.3) + f * 0.13, -0.86, 0.66], [s * (R + 0.3) + f * 0.16, -1.02, 0.72]], q => 0.045 * (1.05 - q), 5)
      }
    }, { power: 0.55 })
    if (i % 5 === 2) glow.push({ x: p[0], y: p[1], z: p[2], s: 3.2, k: 0, hue: 0.25, power: 0.2, group })
  }
  // tail plume
  const tl = path(0), t2 = path(0.02)
  kit.add(own, b => {
    b.at(tl[0], tl[1], tl[2], Math.atan2(tl[0] - t2[0], tl[2] - t2[2]))
    for (let k = -2; k <= 2; k++) b.paint(k % 2 ? 0x2fb78a : C.gold, L.CLOTH).tube([[0, 0, -0.1], [k * 0.12, -0.15 + Math.abs(k) * 0.05, 0.5], [k * 0.3, -0.05 + 0.12 * k, 1.15 - Math.abs(k) * 0.15]], q => 0.09 * Math.sin(Math.PI * (0.15 + q * 0.83)), 6)
  })
  // the head, about 2.4 m long
  const h = path(1), e = path(0.985), yaw = Math.atan2(h[0] - e[0], h[2] - e[2])
  const at = (b: Batch, pitch = 0.3): Batch => b.at(h[0], h[1], h[2], yaw, pitch)
  const S = 1.85
  const bx = (b: Batch, x: number, y: number, z: number, hx: number, hy: number, hz: number, bev = 0.05, tp = 1): void => void b.box(x * S, y * S, z * S, hx * S, hy * S, hz * S, bev, tp)
  kit.add(own, b => {
    at(b).paint(0xff4a1c, L.GLOW, 0.02).bright(1.05)
    bx(b, 0, 0.12, 0.1, 0.42, 0.36, 0.42, 0.14, 0.8) // skull
    bx(b, 0, 0.1, 0.72, 0.3, 0.17, 0.42, 0.1, 0.86) // snout
    b.paint(C.gold, L.GOLD)
    bx(b, 0, 0.27, 1.06, 0.24, 0.1, 0.13, 0.06)
    for (const s of [-1, 1]) {
      bx(b, s * 0.16, 0.36, 1.08, 0.08, 0.07, 0.08, 0.04)
      bx(b, s * 0.31, -0.02, 0.72, 0.025, 0.045, 0.42, 0.02) // lip
      bx(b, s * 0.25, 0.47, 0.42, 0.15, 0.06, 0.16, 0.04) // brow
    }
    // eyes and the light in the mouth
    for (const s of [-1, 1]) {
      b.paint(0xfff1b8, L.GLOW, 0).bright(3).lathe(s * 0.27 * S, 0.47 * S, [[0, 0.24 * S], [0.1 * S, 0.29 * S], [0.12 * S, 0.36 * S], [0.09 * S, 0.43 * S], [0, 0.45 * S]], 10)
      b.paint(0x1a1016, L.PAINT)
      bx(b, s * 0.36, 0.355, 0.52, 0.025, 0.055, 0.04, 0.01)
    }
    b.paint(0xffa030, L.GLOW, 0).bright(2.2)
    bx(b, 0, -0.1, 0.42, 0.22, 0.06, 0.4, 0.02)
    // teeth
    b.paint(0xfff6e0, L.PLASTER)
    for (const s of [-1, 1]) for (let k = 0; k < 5; k++) bx(b, s * 0.25, -0.12, 0.42 + k * 0.15, 0.028, k === 4 ? 0.11 : 0.06, 0.03, 0.008, 0.8)
    // horns, ears, mane, whiskers, beard
    for (const s of [-1, 1]) {
      const T = (q: P3[]): P3[] => q.map(v => [v[0] * S * s, v[1] * S, v[2] * S])
      b.paint(C.gold, L.GOLD).tube(T([[0.2, 0.42, 0.05], [0.3, 0.72, -0.2], [0.36, 0.9, -0.62], [0.3, 1.16, -0.95]]), q => 0.1 * S * (1.08 - q), 8)
      b.tube(T([[0.32, 0.8, -0.35], [0.52, 1.0, -0.42], [0.58, 1.2, -0.55]]), q => 0.055 * S * (1.08 - q), 6)
      b.paint(0x2fb78a, L.CLOTH, 0.12)
      for (let k = 0; k < 6; k++) { const y = 0.42 - k * 0.15; b.tube(T([[0.36, y, -0.1], [0.66, y + 0.12 - k * 0.04, -0.4], [0.78 - k * 0.03, y + 0.2 - k * 0.1, -0.85]]), q => 0.1 * S * Math.sin(Math.PI * (0.25 + q * 0.74)), 6) }
      b.paint(0xffc860, L.GOLD).tube(T([[0.24, 0.14, 1.1], [0.62, 0.08, 1.35], [0.92, 0.3, 1.2], [1.18, 0.12, 0.92], [1.42, 0.24, 0.75]]), q => 0.032 * S * (1.15 - q), 5)
      b.paint(0xf6e3c0, L.CLOTH).tube(T([[0.14, -0.32, 0.75], [0.16, -0.56, 0.86], [0.1, -0.82, 0.8]]), q => 0.07 * S * (1.05 - q), 6)
    }
    // open lower jaw
    at(b, 0.68).paint(0xff4a1c, L.GLOW, 0.02).bright(1.0)
    bx(b, 0, -0.26, 0.42, 0.25, 0.07, 0.46, 0.05, 1)
    b.paint(ROSE, L.CLOTH)
    bx(b, 0, -0.17, 0.5, 0.12, 0.03, 0.42, 0.02)
    b.paint(0xfff6e0, L.PLASTER)
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) bx(b, s * 0.2, -0.14, 0.4 + k * 0.15, 0.025, 0.055, 0.028, 0.008, 0.5)
  }, { power: 0.6 })
  glow.push({ x: h[0] - 0.9, y: h[1] + 0.2, z: h[2] - 0.8, s: 4.6, k: 0, hue: 0.7, power: 0.4, group })
}

export function buildMarket(ctx: WorldCtx): Scenery {
  const group = new THREE.Group()
  group.name = 'market'
  const near = new THREE.Group()
  group.add(near)
  const map = GroundMap.current!, floor = (x: number, z: number): number => map.at(x, z)
  const br = new Breaks(ctx.world), kit = new Kit(br, floor), hang = new Kit(br, floor), low = ctx.tier === 'low'
  const glow: Glow[] = [], steam: Vapour[] = [], r = rng(1818)
  const lamp = (own: Owner, x: number, y: number, z: number, s: number, c: number, power = 2.2): void => {
    if (own === FREE) own = br.spot(x, y, z)
    hang.add(own, b => (s < 0.28 ? smallLantern : paperLantern)(b, x, y, z, s, c, c === RED || c === ROSE ? power * 0.6 : power), { power: 0.12 })
    glow.push({ x, y: y - s * 1.6, z, s: 1.1 + s * 6, k: 0, hue: c === RED || c === ROSE ? 0.15 : c === AMBER ? 0.7 : 1, power: 0.3, group: br.group(own) })
  }
  const pool = (own: Owner, x: number, y: number, z: number, s: number, power = 0.2): void => void glow.push({ x, y: y + 0.1, z, s, k: 2, hue: 0.55, power, group: br.group(own) })

  // --- the mast and its foot
  const mast: Owner = [{ mark: 'mast' }], gm = br.group(mast)
  kit.add(FREE, b => {
    const y = MAST.y - 0.15
    b.at(MAST.x, y, MAST.z).ao(y, 1e9, 0.9)
    b.paint(C.stone, L.STONE).lathe(0, 0, [[1.78, -0.1], [1.78, 0.34], [1.7, 0.42], [1.45, 0.42]], 8, true, Math.PI / 8)
    b.paint(C.stoneLight, L.STONE).lathe(0, 0, [[1.46, 0.42], [1.46, 0.8], [1.38, 0.9], [0, 0.9]], 8, true, Math.PI / 8)
    b.noAO().paint(C.gold, L.GOLD).lathe(0, 0, [[1.475, 0.5], [1.5, 0.55], [1.475, 0.6]], 8, true, Math.PI / 8)
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; b.at(MAST.x, y, MAST.z, a).paint([C.lacquer, C.jade][k % 2]!, L.PAINT).box(0, 0.68, 1.36, 0.3, 0.07, 0.03, 0.02) }
    b.at(MAST.x, y, MAST.z)
    for (let k = 0; k < 3; k++) b.paint(0xc79f55, L.CLOTH, 0.04).lathe(0, 0, [[0.36, 0.92 + k * 0.13], [0.5, 0.94 + k * 0.13], [0.54, 0.985 + k * 0.13], [0.5, 1.03 + k * 0.13], [0.36, 1.05 + k * 0.13]], 16)
  })
  for (let k = 0; k < 7; k++) kit.add(mast, b => {
    const y0 = MAST.y + 0.7 + k * 1.55, R = 0.31 - k * 0.018
    b.at(MAST.x, y0, MAST.z)
    b.paint(C.lacquer, L.PAINT, 0.03).lathe(0, 0, [[R, 0], [R - 0.018, 1.55]], 12)
    b.paint(C.gold, L.GOLD).lathe(0, 0, [[R + 0.005, 1.42], [R + 0.05, 1.45], [R + 0.05, 1.55], [R + 0.005, 1.58]], 12)
    b.paint(C.lacquerDark, L.PAINT).lathe(0, 0, [[R + 0.012, 0.6], [R + 0.012, 0.86]], 12)
  }, { power: 0.35 })
  const topY = MAST.y + 11.5
  kit.add(mast, b => {
    b.at(MAST.x, topY, MAST.z)
    b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.2, 0], [0.55, 0.12], [0.6, 0.2], [0.2, 0.3], [0.14, 0.7], [0.3, 0.86], [0.34, 1.05], [0.2, 1.26], [0.06, 1.4], [0.05, 1.9], [0, 2.1]], 14)
    b.paint(C.lacquerDark, L.WOOD)
    for (const a of [0.4, 0.4 + Math.PI / 2]) b.at(MAST.x, topY - 0.25, MAST.z, a).box(0, 0, 0, 1.5, 0.07, 0.07, 0.02)
  })
  for (const a of [0.4, 0.4 + Math.PI / 2]) for (const s of [-1, 1]) lamp(mast, MAST.x + Math.cos(a) * 1.42 * s, topY - 0.3, MAST.z - Math.sin(a) * 1.42 * s, 0.3, AMBER)
  dragon(kit, glow, mast, gm)
  pool(mast, MAST.x, floor(MAST.x + 2, MAST.z), MAST.z, 14, 0.2)

  // --- the strings of lanterns
  const ty = (t: Tower, k: number): number => t.floor + 3.6 * (k + 1) + 0.25
  const T = (n: string): Tower => TOWERS.find(t => t.name === n)!
  const ends: { p: P3; own: Owner; sag: number }[] = []
  const tea = T('tea house'), inn = T('tall inn'), bath = T('bath house'), play = T('puppet theatre')
  ends.push({ p: [tea.x - 2.6, ty(tea, 1), tea.z + tea.tiers[1]![1] + 1.3], own: [{ mark: 'tea house 2' }, { mark: 'mast' }], sag: 1.5 }, { p: [tea.x + 4.4, ty(tea, 0), tea.z + tea.tiers[0]![1] + 1.6], own: [{ mark: 'tea house 1' }, { mark: 'mast' }], sag: 1.6 })
  ends.push({ p: [inn.x - inn.tiers[1]![0] - 1.3, ty(inn, 1), inn.z - 2], own: [{ mark: 'tall inn 2' }, { mark: 'mast' }], sag: 1.9 }, { p: [inn.x - inn.tiers[0]![0] - 1.6, ty(inn, 0), inn.z + 4], own: [{ mark: 'tall inn 1' }, { mark: 'mast' }], sag: 1.8 })
  ends.push({ p: [bath.x - 2.8, ty(bath, 1), bath.z - bath.tiers[1]![1] - 1.2], own: [{ mark: 'bath house 2' }, { mark: 'mast' }], sag: 1.9 }, { p: [play.x + 2.6, ty(play, 1), play.z - play.tiers[1]![1] - 1.2], own: [{ mark: 'puppet theatre 2' }, { mark: 'mast' }], sag: 1.8 })
  D_HOUSES.slice(0, 2).forEach((h, i) => ends.push({ p: [h.x + h.hx * 0.6, h.y + h.h + 1.5, h.z], own: [{ struct: `market house ${i}` }, { mark: 'mast' }], sag: 2 }))
  ends.forEach((e, i) => {
    const a: P3 = [MAST.x + (e.p[0] - MAST.x) * 0.03, topY - 0.3, MAST.z + (e.p[2] - MAST.z) * 0.03]
    let line: P3[] = []
    const n = Math.max(6, Math.round(Math.hypot(e.p[0] - a[0], e.p[2] - a[2]) / 1.55))
    hang.add(e.own, b => void (line = cord(b, a, e.p, e.sag, 0.016, n * 2)), { power: 0.05 })
    for (let k = 1; k < n; k++) { const p = line[k * 2]!; lamp(e.own, p[0], p[1], p[2], [0.22, 0.17, 0.26][(k + i) % 3]!, [RED, CREAM, AMBER, ROSE][(k + i) % 4]!) }
    // small paper flags between them
    for (let k = 0; k < n; k++) {
      const p = line[k * 2 + 1]!, d = Math.atan2(-(e.p[2] - a[2]), e.p[0] - a[0])
      hang.add(e.own, b => {
        b.at(p[0], p[1], p[2], d)
        b.sway = [0.25, k + i]; b.pivot = p[1]
        b.paint([0x2fb78a, 0xf6e3c0, 0xe0341a, 0xe9ad3f, 0x3f77c8][(k + i) % 5]!, L.CLOTH, 0.06).poly([[-0.16, 0, 0], [0.16, 0, 0], [0.16, -0.36, 0], [0, -0.48, 0], [-0.16, -0.36, 0]], [0, 0, 1], q => [q[0], q[1]])
      }, { power: 0.15 })
    }
  })

  // --- tower houses: lanterns under the eaves, long cloths, signs, lit doorways
  for (const t of TOWERS) {
    if (t.region !== 'market') continue
    const yaw = t.front === 'z+' ? 0 : t.front === 'z-' ? Math.PI : t.front === 'x+' ? Math.PI / 2 : -Math.PI / 2
    const alongX = t.front[0] === 'z', c = Math.cos(yaw), s = Math.sin(yaw)
    const w = (x: number, z: number): [number, number] => [t.x + c * x + s * z, t.z - s * x + c * z]
    const cols = [CLOTH.red!, CLOTH.blue!, CLOTH.gold!, CLOTH.teal!][t.tone % 4]!
    t.tiers.forEach((q, k) => {
      const half = alongX ? q[0] : q[1], deep = alongX ? q[1] : q[0], y = t.floor + 3.6 * (k + 1) - 0.32, own: Owner = [{ mark: `${t.name} ${k + 1}` }]
      const n = k === 0 ? Math.round(half * 1.1) : 2
      for (let i = 0; i <= n; i++) {
        const [x, z] = w(-half + (2 * half * i) / n, deep + 1.25)
        lamp(own, x, y, z, k === 0 ? 0.27 : 0.23, i % 2 ? AMBER : RED)
      }
      for (const e of [-1, 1]) { const [x, z] = w(e * (half + 1.1), -deep - 0.9); lamp(own, x, y + 0.05, z, 0.22, RED) }
      if (k > 0) for (const e of k === 1 ? [-1, 1] : [0]) {
        const [x, z] = w(e * half * 0.58, deep + 0.32)
        hang.add(own, b => {
          b.at(x, y, z, yaw)
          b.paint(C.timber, L.WOOD).box(0, 0.02, 0, 0.5, 0.03, 0.03, 0.01)
          b.sway = [0.06, k + e]; b.pivot = y
          drape(b, 0.84, 0, k === 1 ? 2.5 : 1.7, cols[0], cols[1], k + e + t.tone)
          glyph(b, -0.62, 0.075, 0.62, t.tone * 3 + k, cols[1], L.CLOTH)
          glyph(b, -1.25, 0.085, 0.55, t.tone * 5 + k + 2, cols[1], L.CLOTH)
        }, { power: 0.4 })
      }
    })
    // sign over the door, short door cloths, vertical boards on the corner columns
    const [half, deep] = alongX ? t.tiers[0]! : [t.tiers[0]![1], t.tiers[0]![0]], own1: Owner = [{ mark: `${t.name} 1` }]
    const [dx, dz] = w(0, deep + 0.34)
    kit.add(own1, b => {
      b.at(dx, t.floor + 3.0, dz, yaw, 0.12)
      b.paint(C.gold, L.GOLD).box(0, 0, 0, 1.25, 0.42, 0.05, 0.03)
      b.paint([0x14263f, 0x5a1712, 0x173f36, 0x3a1a40][t.tone % 4]!, L.PAINT).box(0, 0, 0.04, 1.15, 0.33, 0.04, 0.02)
      for (const k of [-1, 0, 1]) { b.at(dx + c * k * 0.72, t.floor + 3.0, dz - s * k * 0.72, yaw, 0.12); glyph(b, 0, 0.1, 0.52, t.tone * 7 + k + 9, 0xffd27a) }
    })
    for (const e of [-1, 1]) {
      const [x, z] = w(e * half, deep + 0.33)
      kit.add(own1, b => {
        b.at(x, t.floor + 1.75, z, yaw).paint(e > 0 ? 0x7f1f18 : 0x2a1a14, L.PAINT, 0.03).box(0, 0, 0, 0.2, 0.95, 0.035, 0.02)
        b.paint(C.gold, L.GOLD).box(0, 0.98, 0, 0.23, 0.035, 0.05, 0.015).box(0, -0.98, 0, 0.23, 0.035, 0.05, 0.015)
        for (let k = 0; k < 4; k++) glyph(b, 0.68 - k * 0.45, 0.045, 0.34, t.tone * 11 + k * 3 + (e > 0 ? 1 : 0), 0xffd27a)
      })
    }
    const bays = half > 4.5 ? 3 : 1
    for (let i = 0; i < bays; i++) {
      const bw = (2 * half) / (bays === 1 ? 1 : 3), [x, z] = w((i - (bays - 1) / 2) * bw, deep + 0.05)
      hang.add(own1, b => {
        b.at(x, t.floor + 2.62, z, yaw)
        const m = Math.max(3, Math.round(bw / 0.75)), pw = (bw - 0.5) / m
        for (let k = 0; k < m; k++) {
          const p = (k - (m - 1) / 2) * pw, [gx, gz] = [x + c * p, z - s * p]
          b.at(gx, t.floor + 2.62, gz, yaw)
          b.sway = [0.09, k * 0.7 + i]; b.pivot = t.floor + 2.62
          drape(b, pw * 0.94, 0, 0.72, cols[0], cols[1], k + i * 3, 1)
        }
      }, { power: 0.4 })
    }
    // the light that falls out of the house
    const [lx, lz] = w(0, deep + 2.4), [hx, hz] = w(0, 0)
    pool(own1, lx, t.y - 0.15, lz, 6 + half, 0.26)
    glow.push({ x: hx, y: t.floor + 1.8, z: hz, s: half * 2.1, k: 0, hue: 0.8, power: 0.34, group: br.group(own1) })
    kit.add(own1, b => {
      // a lit screen at the back wall and a low counter light
      const [bx, bz] = w(0, -deep + 0.3)
      b.at(bx, t.floor + 1.75, bz, yaw)
      for (let k = -2; k <= 2; k++) if (Math.abs(k) * 1.0 < half - 0.6) { b.paint(k % 2 ? 0xffb45a : 0xffc878, L.GLOW, 0.05).bright(1.5).box(k * 1.0, 0, 0, 0.44, 0.95, 0.02, 0); b.paint(C.timber, L.WOOD).box(k * 1.0 + 0.5, 0, 0.02, 0.04, 1.05, 0.05, 0.01).box(k, 0.2, 0.03, 0.44, 0.025, 0.02, 0) }
    })
  }

  // --- the stalls
  const kinds: Goods[] = ['masks', 'soup', 'fruit', 'skewers', 'pots']
  D_STALLS.forEach((q, i) => {
    const own: Owner = [{ struct: `market stall ${i}` }], yaw = q.side > 0 ? 0 : Math.PI, d = q.side, col = CLOTH[q.cloth]!
    const top = q.y + 1.125, zc = q.z + d * 0.75
    kit.add(own, b => { const put = (dx: number): void => void b.at(q.x + d * dx, top, zc, yaw); put(0); goods(b, kinds[i]!, r, put) })
    // cloth over the front of the counter, valance on the roof edge
    hang.add(own, b => {
      b.at(q.x, q.y + 1.0, zc + d * 0.33, yaw)
      b.sway = [0.03, i]; b.pivot = q.y + 1
      drape(b, 2.86, 0, 0.72, col[0], col[1], i, 7)
      for (const k of [-1, 0, 1]) { b.at(q.x + d * k * 0.86, q.y + 1.0, zc + d * 0.33, yaw); glyph(b, -0.4, 0.09, 0.46, i * 5 + k + 3, col[1], L.CLOTH) }
      b.at(q.x, q.y + 2.27, q.z + d * 1.26, yaw)
      b.sway = [0.05, i]; b.pivot = q.y + 2.27
      for (let k = 0; k < 9; k++) b.paint(k % 2 ? col[1] : col[0], L.CLOTH, 0.04).poly([[-1.8 + k * 0.4, 0, 0], [-1.4 + k * 0.4, 0, 0], [-1.42 + k * 0.4, -0.2, 0], [-1.6 + k * 0.4, -0.32, 0], [-1.78 + k * 0.4, -0.2, 0]], [0, 0, 1], p => [p[0], p[1]])
    }, { power: 0.4 })
    for (const k of [-1.45, -0.5, 0.5, 1.45]) lamp(own, q.x + k, q.y + 2.2, q.z + d * 1.42, 0.13, k * k > 1 ? RED : CREAM, 2.6)
    // goods that hang under the roof
    kit.add(own, b => {
      for (let k = 0; k < 6; k++) { b.at(q.x - 1.1 + k * 0.44, q.y + 2.3, q.z - d * 0.2, yaw).paint([0xc7321f, 0xe9ad3f, 0x7a8f3a][(k + i) % 3]!, L.PAINT, 0.1).lathe(0, 0, [[0.01, 0], [0.012, -0.18], [0.06, -0.22], [0.075, -0.34], [0.03, -0.48], [0, -0.5]], 6) }
      b.at(q.x, q.y + 0.42, q.z - d * 0.35, yaw).paint(C.timberLight, L.PLANK, 0.1).box(-0.9, 0, 0, 0.32, 0.3, 0.28, 0.02).box(0.1, -0.08, -0.05, 0.4, 0.22, 0.3, 0.02).box(1.0, 0, 0.02, 0.28, 0.28, 0.26, 0.02)
    })
    glow.push({ x: q.x, y: q.y + 1.75, z: q.z, s: 4.6, k: 0, hue: 0.8, power: 0.3, group: br.group(own) })
    pool(own, q.x, q.y, q.z + d * 1.9, 6, 0.24)
    if (kinds[i] === 'soup') steam.push({ x: q.x - 0.55, y: top + 0.5, z: zc, s: 0.75, rise: 1.7, n: low ? 4 : 8, alpha: 0.42, spread: 0.3 })
    if (kinds[i] === 'skewers') steam.push({ x: q.x + 0.35, y: top + 0.25, z: zc, s: 0.6, rise: 1.5, n: low ? 3 : 7, alpha: 0.34, spread: 1.1 })
  })
  steam.push({ x: bath.x + 1.2, y: bath.top - 0.2, z: bath.z, s: 1.5, rise: 3.6, n: low ? 4 : 9, alpha: 0.4, spread: 0.6 })

  // --- small houses: striped awnings, signs, drying cloth
  D_HOUSES.forEach((h, i) => {
    const own: Owner = [{ struct: `market house ${i}` }], yaw = h.door > 0 ? 0 : Math.PI, z = h.z + h.door * (h.hz + 0.16), cols = CLOTH[h.tone] ?? CLOTH.red!
    hang.add(own, b => { b.at(h.x, h.y + 2.55, z, yaw); b.sway = [0.02, i]; b.pivot = h.y + 2.6; awning(b, h.hx * 0.92, 0, 1.25, 0.42, cols) }, { power: 0.4 })
    for (const e of [-1, 1]) {
      kit.add(own, b => b.at(h.x + e * h.hx * 0.88, h.y, z + h.door * 1.2).paint(C.timberLight, L.WOOD).lathe(0, 0, [[0.04, -0.2], [0.035, 2.15]], 6))
      lamp(own, h.x + e * h.hx * 0.6, h.y + 2.05, z + h.door * 1.05, 0.18, e > 0 ? RED : AMBER)
      kit.add(own, b => {
        b.at(h.x + e * (h.hx + 0.14), h.y + 2.1, z - h.door * 0.5, e > 0 ? Math.PI / 2 : -Math.PI / 2).paint(0x2a1a14, L.PAINT).box(0, 0, 0.04, 0.22, 0.62, 0.03, 0.02)
        glyph(b, 0.28, 0.085, 0.4, i * 13 + e + 4, 0xffd27a); glyph(b, -0.24, 0.085, 0.4, i * 17 + e + 6, 0xffd27a)
      })
    }
    pool(own, h.x, h.y, z + h.door * 1.6, 6, 0.24)
  })
  // big stone lanterns on the square get a pool of light too
  for (const l of D_LANTERNS) if (Math.hypot(l.x - M.x, l.z - M.z) < 32) pool(br.boxAt(l.x, l.y + 1, l.z), l.x, l.y, l.z, 5.5, 0.26)

  // --- fish streamers on tall poles, kites and sky lanterns over the roofs
  const fish = (own: Owner, x: number, y: number, z: number, s: number, c: [number, number]): void => {
    const dx = WIND[0], dz = WIND[1], ph = r() * 6
    hang.add(own, b => {
      b.at(x, y, z, Math.atan2(dx, dz))
      const P = (t: number): P3 => [0.1 * Math.sin(t * 6 + ph), -0.35 * t * t, 0.12 + t * 2.1 * s]
      const R = (t: number): number => 0.27 * s * (1 - 0.62 * t) * (0.82 + 0.18 * Math.min(1, t * 6))
      b.paint(0xf6e3c0, L.CLOTH).tube([P(0), P(0.05)], R(0) * 1.06, 10)
      b.paint(c[0], L.CLOTH, 0.04).tube([0.05, 0.12, 0.2, 0.28].map(P), t => R(0.05 + t * 0.23), 10)
      for (let k = 0; k < 6; k++) b.paint(k % 2 ? c[0] : c[1], L.CLOTH, 0.04).tube([0.28 + k * 0.1, 0.33 + k * 0.1, 0.38 + k * 0.1].map(P), t => R(0.28 + k * 0.1 + t * 0.1) * (1.05 - 0.08 * t), 10)
      const q = P(0.88), w = 0.36 * s
      for (const e of [-1, 1]) b.paint(c[0], L.CLOTH).poly([[q[0], q[1], q[2]], [q[0], q[1] + e * w, q[2] + 0.5 * s], [q[0], q[1] + e * w * 0.2, q[2] + 0.32 * s]], [1, 0, 0], p => [p[2], p[1]])
      for (const e of [-1, 1]) { const o = P(0.14), rr = R(0.14); b.paint(0xfffaf0, L.PLASTER).box(e * rr * 0.9 + o[0], o[1] + rr * 0.35, o[2], 0.03, 0.085 * s, 0.085 * s, 0.03).paint(0x181018, L.PAINT).box(e * (rr * 0.9 + 0.03) + o[0], o[1] + rr * 0.35, o[2], 0.02, 0.045 * s, 0.045 * s, 0.015) }
    }, { sway: (vx, _, vz) => 0.02 + 0.13 * Math.hypot(vx - x, vz - z), phase: ph, power: 0.25 })
  }
  const pole = (own: Owner, x: number, y: number, z: number, h: number, s: number): void => {
    kit.add(own, b => {
      b.at(x, y, z).paint(C.timberLight, L.WOOD).lathe(0, 0, [[0.06, -0.4], [0.035, h]], 7)
      b.paint(C.gold, L.GOLD).lathe(0, 0, [[0, h - 0.05], [0.11, h + 0.06], [0.11, h + 0.14], [0, h + 0.28]], 9)
      for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; b.box(Math.cos(a) * 0.2, h + 0.1, Math.sin(a) * 0.2, 0.05, 0.05, 0.05, 0.01) }
    })
    const cs: [number, number][] = [[0x22314f, 0xeaf0e6], [0xc7321f, 0xffd9a8], [0x2a8f86, 0xf3f0d8]]
    cs.forEach((c, k) => fish(own, x, y + h - 0.45 - k * 0.75 * s, z, s * (1.05 - k * 0.14), c))
  }
  pole([{ mark: 'scaffold b' }], 69.4, M.y + 3.4, 51.9, 5.2, 1.0)
  pole([{ mark: 'scaffold a' }], 86.7, M.y + 3.3, 72.8, 5.0, 1.0)
  pole([{ mark: 'scaffold c' }], 97.3, M.y + 6.4, 71.9, 5.4, 1.1)
  pole([{ mark: `tea house ${tea.tiers.length}` }], tea.x + tea.tiers[2]![0] * 0.66, tea.top - 0.1, tea.z, 3.8, 0.9)
  pole([{ mark: `puppet theatre ${play.tiers.length}` }], play.x - play.tiers[2]![0] * 0.66, play.top - 0.1, play.z, 3.8, 0.9)

  const kite = (x: number, y: number, z: number, s: number, c: [number, number], tie: P3, own: Owner): void => {
    const ph = r() * 6, sw = (): number => 0.75
    hang.add(own, b => {
      b.at(x, y, z, 2.4, -0.55)
      // a bird: body, swept wings, tail ribbons
      b.paint(c[0], L.CLOTH).poly([[0, 0.9 * s, 0], [0.3 * s, 0.1 * s, 0.05], [0, -1.1 * s, 0], [-0.3 * s, 0.1 * s, 0.05]], [0, 0, 1], p => [p[0], p[1]])
      for (const e of [-1, 1]) {
        b.paint(c[0], L.CLOTH).poly([[e * 0.16 * s, 0.5 * s, 0], [e * 1.7 * s, 0.75 * s, 0.28], [e * 1.2 * s, 0.12 * s, 0.2], [e * 0.2 * s, -0.25 * s, 0]], [0, 0, 1], p => [p[0], p[1]])
        b.paint(c[1], L.CLOTH).poly([[e * 0.5 * s, 0.44 * s, 0.1], [e * 1.45 * s, 0.6 * s, 0.27], [e * 1.12 * s, 0.24 * s, 0.22], [e * 0.45 * s, 0.05 * s, 0.09]], [0, 0, 1], p => [p[0], p[1]])
        b.paint(c[1], L.CLOTH).tube([[e * 0.1 * s, -0.9 * s, 0], [e * 0.4 * s, -1.9 * s, -0.2], [e * 0.2 * s, -3 * s, 0.2], [e * 0.5 * s, -4 * s, 0]], q => 0.06 * s * (1.1 - q), 4)
      }
      b.paint(c[1], L.CLOTH).lathe(0, 0.01, [[0.14 * s, 0.32 * s], [0, 0.33 * s]], 10)
    }, { sway: sw, phase: ph })
    hang.add(own, b => void cord(b, [x, y, z], tie, 1.8, 0.008, 12), { sway: (_, vy) => 0.75 * Math.max(0, (vy - tie[1]) / (y - tie[1])), phase: ph })
  }
  kite(66, 21, 60, 1.35, [0xe0341a, 0xffd27a], [68, M.y + 3.6, 53.2], [{ mark: 'scaffold b' }])
  kite(88, 25, 78, 1.6, [0x2a8f86, 0xf6e3c0], [85.3, M.y + 3.6, 71.4], [{ mark: 'scaffold a' }])
  kite(101, 22, 62, 1.3, [0x3f5fc8, 0xffd9e0], [96, M.y + 6.7, 70.6], [{ mark: 'scaffold c' }])
  // lanterns that were let go, high over the island
  for (let i = 0; i < (low ? 8 : 18); i++) {
    const a = i * 2.4, d = 6 + i * 1.5, x = M.x + Math.cos(a) * d, z = M.z + Math.sin(a) * d, y = 16 + ((i * 7) % 18), s = 0.32 + (i % 3) * 0.08
    if (RAILS[0]!.pts.some(p => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 3)) continue
    hang.add(FREE, b => {
      b.at(x, y, z)
      b.paint(i % 3 ? 0xffa640 : 0xff7a30, L.GLOW, 0.06).bright(1.7).lathe(0, 0, [[s * 0.72, 0], [s, s * 1.5], [s * 0.85, s * 2.1], [0, s * 2.35]], 8)
      b.paint(0xffe0a0, L.GLOW, 0).bright(3).lathe(0, 0, [[s * 0.7, 0], [0, 0.02]], 8)
    }, { sway: () => 0.8, phase: a })
    glow.push({ x, y: y + s, z, s: 3, k: 0, hue: 0.8, power: 0.3 })
  }
  // tassels of light along the square: thin canes with a lantern, out of the walking lines
  const S = SQUARE
  for (const [u, v, a] of [[-1.05, -0.55, 0], [-1.05, 0.45, 0.2], [1.06, -0.1, 3.1], [0.35, 1.08, -1.4], [-0.5, 1.08, -1.7], [0.6, -1.08, 1.5]] as const) {
    const x = S.x + u * S.hx, z = S.z + v * S.hz, y = floor(x, z), tip: P3 = [Math.cos(a) * 0.7, 3.1, Math.sin(a) * 0.7]
    const own = br.spot(x, y + 1, z)
    kit.add(own, b => b.at(x, y, z).paint(0x8fa24a, L.PAINT).tube([[0, -0.3, 0], [0, 2, 0], [tip[0] * 0.35, 2.9, tip[2] * 0.35], tip], t => 0.045 - 0.02 * t, 6))
    lamp(own, x + tip[0], y + tip[1], z + tip[2], 0.24, u > 0 ? AMBER : RED)
    pool(own, x + tip[0], y, z + tip[2], 5, 0.22)
  }

  group.add(kit.mesh('market dressing', false), hang.mesh('market hanging', true))
  near.add(glows(glow, br, CENTRE, 44), vapour(steam, vec3(1, 0.94, 0.86), CENTRE, 40))
  if (!low) near.add(falling(ctx.tier === 'high' ? 150 : 80, 909, q => [M.x + (q() - 0.5) * 40, 14 + q() * 4, M.z + (q() - 0.5) * 40], 16, [0.13, 0.1], 0xffc640, 0xf0546a, CENTRE, 40))

  return {
    group,
    update: f => {
      br.update(f.world, f.dt)
      const d = Math.hypot(f.camera.position.x - M.x, f.camera.position.z - M.z)
      near.visible = d < 95
      group.visible = d < 260
    },
  }
}
