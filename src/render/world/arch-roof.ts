// Curved tiled roofs: pan surface, round tile ribs with end caps, upturned corners, hip and main ridges,
// rafters and a painted eave. The slope is the same function the colliders use (roofH in the map file).
import { roofH, type Roof } from '../../data/maps/sky-temple'
import { rnd, type Batch, type P3 } from './arch-kit'
import { L } from './arch-tex'

const TONES = [
  { tile: 0x34808a, rib: 0x4fa3a6, ridge: 0x2a6170, cap: 0xe0a94a }, // teal glaze
  { tile: 0x9c4a33, rib: 0xc0633f, ridge: 0x743426, cap: 0xe0a94a }, // terracotta
  { tile: 0x2f4f7f, rib: 0x4a72a6, ridge: 0x223a5e, cap: 0xe0a94a }, // night blue
  { tile: 0x4a4650, rib: 0x67626e, ridge: 0x343038, cap: 0xd98a3a }, // slate, iron town
  { tile: 0x4f7a45, rib: 0x6f9c56, ridge: 0x3a5a36, cap: 0xc9a75a }, // moss green
  { tile: 0x7fa6cc, rib: 0xb8d8ee, ridge: 0x5f86b4, cap: 0xf2f6ff }, // frost
]
export const C = {
  lacquer: 0xb5301f, lacquerDark: 0x7f1f18, timber: 0x4b2f22, timberLight: 0x7a5236, plaster: 0xf1e4cc, stone: 0xd6c8b0, stoneDark: 0xa49784, stoneLight: 0xeaddc4,
  gold: 0xe9ad3f, jade: 0x2f7f6e, blue: 0x2c5f93, glow: 0xffb35c, paper: 0xffe2b0,
} as const

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export function buildRoof(b: Batch, r: Roof, opt: { rafters?: boolean; bells?: boolean; ribGap?: number } = {}): void {
  const T = TONES[r.tone]!
  const gap = opt.ribGap ?? 0.4
  const g = r.gable ?? 1
  const zr = r.ix >= r.iz // ridge along x
  const big = r.hx > 6 || r.hz > 6
  const th = big ? 0.3 : 0.22
  b.noAO()
  const lift = (s: number, t: number): number => {
    const k = Math.max(0, Math.abs(s) - 0.35) / 0.65
    return r.up * k * k * k * (1 - t) * (1 - t)
  }
  for (const side of [0, 1, 2, 3]) {
    const alongX = side < 2 // slopes to z+ and z-
    const sg = side % 2 === 0 ? 1 : -1
    const long = alongX === zr
    const tEnd = long ? 1 : g
    if (tEnd <= 0.001) continue
    const A0 = alongX ? r.hx : r.hz, A1 = alongX ? r.ix : r.iz
    const D0 = alongX ? r.hz : r.hx, D1 = alongX ? r.iz : r.ix
    const half = (t: number): number => (long && r.gable !== undefined && t > g ? mix(A0, A1, g) : mix(A0, A1, t))
    const run = Math.hypot(D0 - D1, r.rise)
    const pt = (s: number, t: number, up: number): P3 => {
      const f = lift(s, t)
      const a = s * half(t) + Math.sign(s) * f * 0.35
      const d = mix(D0, D1, t) + f * 0.35
      const y = r.y + roofH(r, t) + f + up
      return alongX ? [r.x + a, y, r.z + sg * d] : [r.x + sg * d, y, r.z + a]
    }
    b.at(0, 0, 0)
    const outw: P3 = alongX ? [0, 0, sg] : [sg, 0, 0]
    // pans, underside, and the thick edge
    const nu = Math.max(6, Math.ceil(A0 * 1.4))
    const nv = big ? 8 : 5
    b.paint(T.tile, L.TILE, 0)
    b.grid(nu, nv, (u, v) => pt(u * 2 - 1, v * tEnd, 0), (u, v) => [(u * 2 - 1) * A0, -v * tEnd * run], [0, 1, 0], (u, v) => 0.86 + 0.2 * Math.sin(u * 41 + side) * Math.sin(v * 9 + u * 7) * 0.5 + 0.1 * v)
    b.paint(C.lacquerDark, L.PLANK, 0)
    b.grid(nu, 3, (u, v) => pt(u * 2 - 1, v * tEnd, -th), (u, v) => [(u * 2 - 1) * A0, v * run], [0, -1, 0], (_u, v) => 0.95 - 0.55 * v)
    b.paint(C.lacquer, L.PAINT, 0)
    b.grid(nu, 1, (u, v) => pt(u * 2 - 1, 0, -th + v * th * 0.55), (u, v) => [(u * 2 - 1) * A0, v], outw)
    b.paint(C.gold, L.GOLD, 0)
    b.grid(nu, 1, (u, v) => {
      const p = pt(u * 2 - 1, 0, -th * 0.45 + v * th * 0.2)
      p[alongX ? 2 : 0] += sg * 0.03
      return p
    }, (u, v) => [(u * 2 - 1) * A0, v], outw)
    b.paint(T.ridge, L.PAINT, 0)
    b.grid(nu, 1, (u, v) => pt(u * 2 - 1, 0, -th * 0.25 + v * th * 0.28), (u, v) => [(u * 2 - 1) * A0, v], outw)
    // ribs: one round tile row every `gap` metres
    const R = big ? 0.085 : 0.07
    const n = Math.floor(A0 / gap)
    for (let k = -n; k <= n; k++) {
      const a = k * gap
      let te = tEnd
      if (Math.abs(a) > half(tEnd)) {
        // where the hip line cuts this row
        te = Math.min(tEnd, (A0 - Math.abs(a)) / Math.max(1e-6, A0 - A1))
        if (long && r.gable !== undefined && te > g) te = tEnd
      }
      if (te < 0.04) continue
      const m = Math.max(2, Math.ceil(te * (big ? 7 : 5)))
      b.paint(T.rib, L.TILE, 0.12)
      const row = (t: number, side2: number, h: number): P3 => {
        const p = pt(a / half(t), t, h)
        p[alongX ? 0 : 2] += side2
        return p
      }
      b.grid(4, m, (u, v) => {
        const q = 0.12 + (Math.PI - 0.24) * u
        return row(v * te, -Math.cos(q) * R, Math.sin(q) * R * 1.15 - 0.01)
      }, (u, v) => [0.1 + u * 0.18, -v * te * run], [0, 1, 0], u => 0.72 + 0.4 * Math.sin(Math.PI * u))
      // end cap: a round tile face with a gold boss
      const e = row(0, 0, 0.0)
      const yaw = alongX ? (sg > 0 ? 0 : Math.PI) : (sg * Math.PI) / 2
      b.at(e[0], e[1], e[2], yaw, Math.PI / 2)
      b.paint(T.ridge, L.PAINT, 0.08).lathe(0, 0, [[R * 1.25, -0.02], [R * 1.25, 0.05], [R * 0.8, 0.07], [0, 0.07]], 7)
      if (big) b.paint(T.cap, L.GOLD, 0).lathe(0, 0, [[R * 0.55, 0.07], [R * 0.4, 0.095], [0, 0.1]], 6)
      b.at(0, 0, 0)
    }
    // rafters under the eave
    if (opt.rafters !== false) {
      const step = big ? 0.55 : 0.5
      const m = Math.floor((A0 - 0.35) / step)
      const slope = Math.atan2(roofH(r, 0.25) , (D0 - D1) * 0.25)
      for (let k = -m; k <= m; k++) {
        const a = k * step
        const s = a / A0
        const p = pt(s, 0.02, -th - 0.07)
        const len = big ? 1.5 : 0.8
        const yaw = alongX ? (sg > 0 ? 0 : Math.PI) : (sg * Math.PI) / 2
        b.at(p[0], p[1], p[2], yaw, slope)
        b.paint(C.lacquerDark, L.WOOD, 0.1).box(0, 0, -len / 2 - 0.05, 0.055, 0.07, len / 2, 0)
        b.paint(C.gold, L.PAINT, 0.05).box(0, 0, -0.04, 0.058, 0.073, 0.012, 0)
      }
      b.at(0, 0, 0)
    }
    // hip ridges: this side draws the one at its +a end
    if (long && g > 0.01) {
      for (const e of long ? [-1, 1] : []) {
        const path: P3[] = []
        const K = 9
        for (let i = 0; i <= K; i++) path.push(pt(e, (1 - i / K) * g, 0.0))
        const w = big ? 0.17 : 0.12
        b.paint(T.ridge, L.TILE, 0.04).beam(path, w, big ? 0.24 : 0.16, -0.05)
        b.paint(T.rib, L.TILE, 0.04).beam(path, w * 0.6, big ? 0.36 : 0.24, 0.1)
        // the tip curls up and carries a gold flame bead
        const tip = path[K]!
        const px = path[K - 1]!
        const dx = tip[0] - px[0], dz = tip[2] - px[2]
        const l = Math.hypot(dx, dz)
        const q = big ? 1 : 0.7
        const curl: P3[] = []
        for (let i = 0; i <= 8; i++) {
          const a = (i / 8) * 2.5
          curl.push([tip[0] + (dx / l) * Math.sin(a) * 0.5 * q, tip[1] + 0.12 + (1 - Math.cos(a)) * 0.42 * q, tip[2] + (dz / l) * Math.sin(a) * 0.5 * q])
        }
        b.paint(C.gold, L.GOLD, 0.03).tube(curl, t => (0.12 - 0.09 * t) * q, 6)
        if (opt.bells !== false) {
          const by = tip[1] - th - 0.12
          b.at(tip[0] - (dx / l) * 0.18, 0, tip[2] - (dz / l) * 0.18)
          b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.012, by + 0.1], [0.012, by - 0.2]], 4)
          b.lathe(0, 0, [[0.03, by - 0.18], [0.09, by - 0.24], [0.11, by - 0.4], [0.15, by - 0.46], [0, by - 0.44]], 8)
          b.box(0, by - 0.62, 0, 0.045, 0.1, 0.01, 0)
          b.at(0, 0, 0)
        }
      }
    }
    // gable ends (irimoya): plaster triangle, barge boards, gold pendant
    if (long && r.gable !== undefined && sg > 0) {
      for (const e of [-1, 1]) {
        const w = half(1)
        const hG = roofH(r, g)
        const inset = 0.55
        const base = mix(D0, D1, g)
        const tri: P3[] = []
        const mk = (d: number, y: number, off: number): P3 => (alongX ? [r.x + e * (w - off), y, r.z + d] : [r.x + d, y, r.z + e * (w - off)])
        tri.push(mk(-base, r.y + hG - 0.05, inset), mk(base, r.y + hG - 0.05, inset))
        for (let i = 0; i <= 8; i++) {
          const t = mix(g, 1, i / 8)
          tri.push(mk(mix(D0, D1, t), r.y + roofH(r, t) - th * 0.6, inset))
        }
        for (let i = 7; i >= 0; i--) {
          const t = mix(g, 1, i / 8)
          tri.push(mk(-mix(D0, D1, t), r.y + roofH(r, t) - th * 0.6, inset))
        }
        b.paint(C.plaster, L.PLASTER, 0).bright(0.8).poly(tri, alongX ? [e, 0, 0] : [0, 0, e], p => (alongX ? [p[2], p[1]] : [p[0], p[1]]))
        // lattice bars in the triangle
        const H = r.rise - hG
        for (let k = -3; k <= 3; k++) {
          const d = (k / 4) * base
          const top = H * (1 - Math.abs(k) / 4) * 0.86
          const p = mk(d, r.y + hG + top / 2, inset - 0.05)
          b.paint(C.lacquerDark, L.PAINT).box(p[0], p[1], p[2], 0.05, top / 2, 0.05, 0.01)
        }
        for (const q of [-1, 1]) {
          const path: P3[] = []
          for (let i = 0; i <= 8; i++) {
            const t = mix(g, 1, i / 8)
            path.push(mk(q * mix(D0, D1, t), r.y + roofH(r, t), 0.02))
          }
          b.paint(C.lacquer, L.PAINT, 0).beam(path, 0.07, 0.02, -(th + 0.22))
          b.paint(C.gold, L.GOLD, 0).beam(path.map(p => [p[0] + (alongX ? e * 0.05 : 0), p[1], p[2] + (alongX ? 0 : e * 0.05)] as P3), 0.05, -th - 0.1, -(th + 0.18))
          b.paint(T.ridge, L.TILE, 0).beam(path, 0.15, 0.2, -0.04)
        }
        const a = mk(0, r.y + r.rise - th - 0.35, -0.06)
        b.paint(C.gold, L.GOLD).box(a[0], a[1], a[2], alongX ? 0.05 : 0.26, 0.3, alongX ? 0.26 : 0.05, 0.02, 0.6)
        b.box(a[0], a[1] - 0.38, a[2], alongX ? 0.05 : 0.12, 0.14, alongX ? 0.12 : 0.05, 0.02)
      }
      // main ridge: a wall of stacked tiles that rises at both ends
      const w = half(1)
      const line = (h: number): P3[] => Array.from({ length: 13 }, (_, i) => {
        const s = -1 + i / 6
        const y = r.y + r.rise + h + Math.pow(Math.abs(s), 4) * 0.28 * (big ? 1 : 0.5)
        const p = s * (w + 0.12)
        return (alongX ? [r.x + p, y, r.z] : [r.x, y, r.z + p]) as P3
      })
      const q = big ? 1 : 0.6
      b.paint(T.ridge, L.TILE, 0.02).beam(line(-0.12), 0.24 * q, 0.34 * q)
      b.paint(C.plaster, L.PLASTER, 0.02).beam(line(0.2 * q), 0.13 * q, 0.13 * q)
      b.paint(T.rib, L.TILE, 0.02).beam(line(0.32 * q), 0.21 * q, 0.2 * q)
      if (r.ridge > 0) for (const e of [-1, 1]) {
        const o = line(0.4 * q)[e < 0 ? 0 : 12]!
        // ridge-end flame: three gold tongues that bend to the middle
        const tongue = (sz: number, off: number, bend: number): void => {
          const path: P3[] = []
          for (let i = 0; i <= 9; i++) {
            const t = i / 9
            const out = e * (off + 0.2 * Math.sin(t * 2.6) * sz - bend * t * t * sz)
            path.push(alongX ? [o[0] + out, o[1] + t * 1.35 * sz, o[2]] : [o[0], o[1] + t * 1.35 * sz, o[2] + out])
          }
          b.paint(C.gold, L.GOLD, 0.04).tube(path, t => 0.17 * sz * (1 - t * 0.92), 7)
        }
        tongue(q, 0.02, 0.75)
        tongue(q * 0.62, 0.12, -0.25)
        tongue(q * 0.55, -0.32, 0.5)
        b.paint(T.ridge, L.PAINT).box(o[0], o[1] - 0.05, o[2], alongX ? 0.2 * q : 0.28 * q, 0.2 * q, alongX ? 0.28 * q : 0.2 * q, 0.05)
      }
    }
  }
  void rnd
}
