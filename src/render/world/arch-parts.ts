// Building parts: lacquer columns with bracket capitals, plaster walls with timber frames, lattice windows,
// block masonry, stairs, lanterns, rails. All parts write into a Batch.
import { PAGODA, type Column, type Stairs, type Wall } from '../../data/maps/sky-temple'
import { rnd, type Batch, type P3 } from './arch-kit'
import { L } from './arch-tex'
import { C } from './arch-roof'

export function column(b: Batch, c: Column): void {
  const h = c.y1 - c.y0
  const r = c.r
  b.at(c.x, c.y0, c.z)
  b.ao(c.y0, c.y1 + 0.8, 1.6, 2)
  b.paint(C.stoneLight, L.STONE, 0.06)
  b.lathe(0, 0, [[r * 1.75, -0.25], [r * 1.75, 0.1], [r * 1.65, 0.16], [r * 1.3, 0.2], [r * 1.42, 0.27], [r * 1.36, 0.36], [r * 1.08, 0.42]], 14)
  b.paint(C.lacquer, L.PAINT, 0.05)
  const N = 6
  const prof: [number, number][] = []
  for (let i = 0; i <= N; i++) {
    const t = i / N
    prof.push([r * (1 + 0.05 * Math.sin(t * Math.PI) - 0.09 * t), 0.4 + (h - 0.4) * t])
  }
  b.lathe(0, 0, prof, 14)
  b.paint(C.gold, L.GOLD)
  b.lathe(0, 0, [[r * 1.0, 0.46], [r * 1.09, 0.48], [r * 1.09, 0.6], [r * 1.0, 0.62]], 14)
  b.lathe(0, 0, [[r * 0.93, h - 0.75], [r * 1.05, h - 0.72], [r * 1.05, h - 0.62], [r * 0.93, h - 0.6]], 14)
  b.paint(C.jade, L.PAINT)
  b.lathe(0, 0, [[r * 0.93, h - 0.6], [r * 0.99, h - 0.58], [r * 0.99, h - 0.3], [r * 0.93, h - 0.28]], 14)
  if (c.brackets) bracket(b, c.x, c.y1, c.z, r / 0.38)
}

/** Bracket capital: three crossed tiers that grow outward. y = top of the column. */
export function bracket(b: Batch, x: number, y: number, z: number, k: number): void {
  b.at(x, y, z)
  b.ao(y - 3, y + 1.15 * k, 0.1, 1.4 * k)
  b.paint(C.gold, L.PAINT, 0.04).box(0, 0.06 * k, 0, 0.36 * k, 0.1 * k, 0.36 * k, 0.03, 1.12)
  const tier = [[0.6, 0.24], [0.95, 0.5], [1.3, 0.76]] as const
  tier.forEach(([w, h], i) => {
    const col = i % 2 === 0 ? C.jade : C.blue
    b.paint(col, L.PAINT, 0.06).box(0, h * k, 0, w * k, 0.085 * k, 0.1 * k, 0.03)
    b.paint(col, L.PAINT, 0.06).box(0, h * k, 0, 0.1 * k, 0.085 * k, w * k, 0.03)
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) b.paint(i === 2 ? C.gold : C.lacquer, L.PAINT, 0.05).box(sx * (w - 0.1) * k, (h + 0.13) * k, sz * (w - 0.1) * k, 0.12 * k, 0.06 * k, 0.12 * k, 0.02, 1.15)
  })
}

/** Long painted beam with gold bands. */
export function tieBeam(b: Batch, x: number, y: number, z: number, half: number, axis: 'x' | 'z', h = 0.24, w = 0.16): void {
  b.at(x, y, z, axis === 'x' ? 0 : Math.PI / 2)
  b.paint(C.lacquer, L.PAINT, 0.04).box(0, 0, 0, half, h, w, 0.04)
  b.paint(C.jade, L.PAINT).box(0, 0, 0, half * 0.82, h * 0.62, w + 0.015, 0.02)
  b.paint(C.gold, L.GOLD)
  for (const s of [-1, 1]) for (const p of [0.82, 0.96]) b.box(s * half * p, 0, 0, 0.05, h + 0.012, w + 0.03, 0.015)
}

/** Warm paper window with a wooden lattice, on both faces of a wall. Local frame: wall runs along x, centre at (cx, cy). */
export function lattice(b: Batch, cx: number, cy: number, hw: number, hh: number, t: number, power = 2.1, both = true): void {
  const { floor, roof } = b
  b.noAO()
  for (const s of both ? [-1, 1] : [1]) {
    b.paint(C.glow, L.GLOW, 0.12).bright(power)
    b.box(cx, cy, s * (t - 0.05), hw, hh, 0.02, 0)
    b.paint(C.timber, L.WOOD, 0.08)
    const nx = Math.max(2, Math.round(hw / 0.17)), ny = Math.max(2, Math.round(hh / 0.2))
    for (let i = 1; i < nx; i++) b.box(cx - hw + (2 * hw * i) / nx, cy, s * (t - 0.012), 0.02, hh, 0.028, 0)
    for (let i = 1; i < ny; i++) b.box(cx, cy - hh + (2 * hh * i) / ny, s * (t - 0.012), hw, 0.02, 0.022, 0)
    b.paint(C.lacquerDark, L.PAINT, 0.05)
    for (const e of [-1, 1]) {
      b.box(cx + e * hw, cy, s * t, 0.055, hh + 0.05, 0.06, 0.015)
      b.box(cx, cy + e * hh, s * t, hw + 0.05, 0.055, 0.06, 0.015)
    }
  }
  b.floor = floor
  b.roof = roof
}

export function plasterWall(b: Batch, w: Wall): void {
  const h = w.y1 - w.y0
  const half = w.len / 2
  b.at(w.x, w.y0, w.z, w.axis === 'x' ? 0 : Math.PI / 2)
  b.ao(w.y0 < 0 ? 0.35 : w.y0, w.y1 + 0.3, 1.4, 1.6)
  const base = w.y0 < 0 ? 0.35 - w.y0 : 0
  // plaster in vertical steps so the painted shadow is smooth
  b.paint(C.plaster, L.PLASTER, 0.02)
  const n = 5
  for (const s of [-1, 1]) b.grid(Math.ceil(half), n, (u, v) => [(u * 2 - 1) * half, v * h, s * w.t * 0.8], (u, v) => [u * 2 * half + 3, v * h], [0, 0, s])
  // stone foot
  b.paint(C.stoneDark, L.BLOCK, 0.05).box(0, base + 0.16, 0, half, 0.24, w.t + 0.06, 0.03)
  const bays = Math.max(1, Math.round(w.len / 2.5))
  const mid = base + 1.15
  const top = h - 0.42
  b.paint(C.lacquerDark, L.WOOD, 0.06)
  b.box(0, mid, 0, half, 0.09, w.t + 0.03, 0.02)
  b.box(0, top, 0, half, 0.1, w.t + 0.03, 0.02)
  b.box(0, h - 0.08, 0, half, 0.1, w.t + 0.05, 0.02)
  for (let k = 0; k <= bays; k++) b.paint(C.lacquerDark, L.WOOD, 0.08).box(-half + (w.len * k) / bays, h / 2, 0, 0.1, h / 2, w.t + 0.045, 0.02)
  if (w.window) for (let k = 0; k < bays; k++) {
    const cx = -half + (w.len * (k + 0.5)) / bays
    lattice(b, cx, (mid + top) / 2, w.len / bays / 2 - 0.26, (top - mid) / 2 - 0.2, w.t + 0.03, 1.9)
  }
}

export function storey(b: Batch, s: { x: number; z: number; y0: number; y1: number; hx: number; hz: number; bays: [number, number] }): void {
  const h = s.y1 - s.y0
  for (const f of [0, 1, 2, 3]) {
    const alongX = f < 2
    const half = alongX ? s.hx : s.hz
    const d = alongX ? s.hz : s.hx
    b.at(s.x, s.y0, s.z, [0, Math.PI, Math.PI / 2, -Math.PI / 2][f]!)
    b.ao(s.y0, s.y1, 1.8, 2)
    b.paint(C.plaster, L.PLASTER, 0.02).grid(6, 4, (u, v) => [(u * 2 - 1) * half, v * h, d], (u, v) => [u * 2 * half + f * 3, v * h], [0, 0, 1])
    b.paint(C.lacquer, L.PAINT, 0.05)
    const n = s.bays[alongX ? 0 : 1]
    for (let k = 0; k <= n; k++) b.box(-half + (2 * half * k) / n, h / 2, d, 0.13, h / 2, 0.13, 0.03)
    b.paint(C.lacquerDark, L.PAINT, 0.04).box(0, h - 0.75, d + 0.03, half + 0.1, 0.14, 0.14, 0.03)
    b.paint(C.jade, L.PAINT, 0.04).box(0, h - 0.45, d + 0.05, half + 0.16, 0.13, 0.16, 0.03)
    b.paint(C.lacquerDark, L.PAINT, 0.04).box(0, 0.35, d + 0.03, half + 0.1, 0.14, 0.12, 0.03)
    const y0 = 0.95, y1 = h - 1.0
    for (let k = 0; k < n; k++) lattice(b, -half + (2 * half * (k + 0.5)) / n, (y0 + y1) / 2, half / n - 0.27, (y1 - y0) / 2, d + 0.06, 2.3, false)
  }
}

/** Small balcony rail around a storey: posts with gold caps and two bars. */
export function rail(b: Batch, path: readonly P3[], h = 0.75, step = 1.3): void {
  b.at(0, 0, 0).noAO()
  for (let i = 0; i + 1 < path.length; i++) {
    const p = path[i]!, q = path[i + 1]!
    const l = Math.hypot(q[0] - p[0], q[2] - p[2])
    const n = Math.max(1, Math.round(l / step))
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      const t = k / n
      const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, z = p[2] + (q[2] - p[2]) * t
      b.paint(C.lacquer, L.PAINT, 0.06).box(x, y + h / 2, z, 0.07, h / 2 + 0.08, 0.07, 0.02)
      b.at(x, y + h + 0.06, z).paint(C.gold, L.GOLD).lathe(0, 0, [[0.07, 0], [0.095, 0.05], [0.06, 0.1], [0.075, 0.15], [0, 0.25]], 8)
      b.at(0, 0, 0)
    }
    for (const f of [0.42, 0.9]) b.paint(C.lacquer, L.PAINT, 0.04).beam([p, q].map(o => [o[0], o[1] + h * f - 0.05, o[2]] as P3), 0.045, 0.09)
  }
}

/** Masonry: real bevelled blocks on the chosen faces of a box, a coping on top and a plinth below. */
export function masonry(b: Batch, c: P3, h: P3, faces: { px?: boolean; nx?: boolean; pz?: boolean; nz?: boolean }, opt: { ground: number; row?: number; len?: number; coping?: boolean; frieze?: boolean; tint?: number }): void {
  const top = c[1] + h[1]
  const y0 = Math.max(c[1] - h[1], opt.ground - 0.5)
  const row = opt.row ?? 0.52
  const cop = opt.coping === false ? 0 : 0.2
  const H = top - cop - y0
  const rows = Math.max(1, Math.round(H / row))
  const rh = H / rows
  const tint = opt.tint ?? C.stone
  b.ao(opt.ground, 1e9, 1.7)
  const list: [number, number, number, number][] = []
  if (faces.pz) list.push([c[0], c[2] + h[2], h[0], 0])
  if (faces.nz) list.push([c[0], c[2] - h[2], h[0], Math.PI])
  if (faces.px) list.push([c[0] + h[0], c[2], h[2], Math.PI / 2])
  if (faces.nx) list.push([c[0] - h[0], c[2], h[2], -Math.PI / 2])
  for (const [x, z, half, yaw] of list) {
    b.at(x, y0, z, yaw)
    b.paint(0x5f574e, L.STONE, 0).box(0, H / 2, -0.12, half - 0.06, H / 2, 0.06, 0)
    for (let r = 0; r < rows; r++) {
      const L0 = opt.len ?? 1.05
      let a = -half
      let k = 0
      const carved = opt.frieze && r === rows - 1
      while (a < half - 0.01) {
        let l = carved ? 1.4 : L0 * (0.75 + rnd() * 0.55)
        if (k === 0 && r % 2 === 1 && !carved) l *= 0.55
        if (half - (a + l) < 0.45) l = half - a
        const push = (rnd() - 0.5) * 0.045
        const g = 0.012
        b.paint(tint, rnd() < 0.8 ? L.STONE : L.STONE, 0.13)
        if (rnd() < 0.12) b.bright(0.84)
        b.box(a + l / 2, (r + 0.5) * rh, -0.13 + push, l / 2 - g, rh / 2 - g, 0.15, 0.045)
        if (carved) {
          b.paint(C.stoneDark, L.STONE, 0.05).box(a + l / 2, (r + 0.5) * rh, 0.02 + push, l / 2 - 0.12, rh / 2 - 0.12, 0.012, 0.006)
          b.paint(C.stoneLight, L.STONE, 0.05).box(a + l / 2, (r + 0.5) * rh, 0.035 + push, 0.1, 0.1, 0.02, 0.015)
          for (const s of [-1, 1]) b.box(a + l / 2 + s * l * 0.22, (r + 0.5) * rh, 0.03 + push, l * 0.1, 0.035, 0.015, 0.01)
        }
        a += l
        k++
      }
    }
  }
  if (cop > 0) coping(b, [c[0], top - cop / 2, c[2]], h[0] + 0.07, cop / 2, h[2] + 0.07)
  b.noAO()
}

/** Long cut stones on top of a wall. */
export function coping(b: Batch, c: P3, hx: number, hy: number, hz: number): void {
  const alongX = hx >= hz
  const half = alongX ? hx : hz
  const n = Math.max(1, Math.round(half / 0.85))
  b.at(c[0], c[1], c[2])
  for (let k = 0; k < n; k++) {
    const a = -half + (half * (2 * k + 1)) / n
    b.paint(C.stoneLight, L.STONE, 0.07)
    if (alongX) b.box(a, 0, 0, half / n - 0.008, hy, hz, 0.04)
    else b.box(0, 0, a, hx, hy, half / n - 0.008, 0.04)
  }
}

/** Paved floor of bevelled slabs, top at y. */
export function paving(b: Batch, x0: number, x1: number, z0: number, z1: number, y: number, size = 1.2, tint: number = C.stoneLight): void {
  b.at(0, 0, 0)
  const nx = Math.max(1, Math.round((x1 - x0) / size)), nz = Math.max(1, Math.round((z1 - z0) / size))
  const sx = (x1 - x0) / nx, sz = (z1 - z0) / nz
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    b.paint(tint, L.STONE, 0.1)
    if ((i + j) % 2 === 0) b.bright(0.93)
    b.box(x0 + (i + 0.5) * sx, y - 0.06, z0 + (j + 0.5) * sz, sx / 2 - 0.012, 0.06, sz / 2 - 0.012, 0.022)
  }
}

export function stairs(b: Batch, s: Stairs): void {
  const yaw = s.dir === 'z+' ? 0 : s.dir === 'z-' ? Math.PI : s.dir === 'x+' ? Math.PI / 2 : -Math.PI / 2
  b.at(s.x, s.y0, s.z, yaw).noAO()
  const rise = s.y1 - s.y0
  const n = Math.max(2, Math.round(rise / 0.155))
  const run = s.run / n
  const cols = Math.max(1, Math.round(s.hw / 1.1))
  for (let k = 0; k < n; k++) {
    // step k counts from the top; its middle lies on the ramp
    const d = (k + 0.5) * run
    const y = rise * (1 - (k + 0.5) / n)
    for (let c = 0; c < cols; c++) {
      const w = (2 * s.hw) / cols
      b.paint(C.stoneLight, L.STONE, 0.09)
      b.box(-s.hw + w * (c + 0.5), y - 0.2, d + 0.03, w / 2 - 0.006, 0.2, run / 2 + 0.05, 0.028)
      // a worn, lighter nose on each step
    }
    b.paint(C.stoneDark, L.STONE, 0.02).bright(0.7).box(0, y - 0.18, d + run / 2 + 0.06, s.hw, 0.1, 0.02, 0)
  }
}

/** Stone lantern, 1.9 m x k. The fire box glows. */
export function stoneLantern(b: Batch, x: number, y: number, z: number, k: number): void {
  b.at(x, y, z)
  b.ao(y, 1e9, 1.1)
  const f = (p: [number, number][]): [number, number][] => p.map(([r, h]) => [r * k, h * k])
  b.paint(C.stone, L.STONE, 0.07)
  b.lathe(0, 0, f([[0.42, -0.2], [0.42, 0.1], [0.37, 0.16], [0.26, 0.2], [0.23, 0.28]]), 6, true)
  b.lathe(0, 0, f([[0.17, 0.26], [0.14, 0.6], [0.17, 0.95]]), 10)
  b.lathe(0, 0, f([[0.18, 0.58], [0.2, 0.6], [0.2, 0.66], [0.18, 0.68]]), 10)
  b.lathe(0, 0, f([[0.17, 0.92], [0.34, 1.04], [0.36, 1.1], [0.3, 1.13], [0, 1.13]]), 6, true)
  b.noAO()
  b.paint(0xffa640, L.GLOW, 0.05).bright(3.2).lathe(0, 0, f([[0.19, 1.12], [0.19, 1.46]]), 6, true)
  b.paint(C.stone, L.STONE, 0.05)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    b.box(Math.cos(a) * 0.225 * k, 1.29 * k, Math.sin(a) * 0.225 * k, 0.035 * k, 0.18 * k, 0.035 * k, 0.008)
  }
  b.lathe(0, 0, f([[0.24, 1.42], [0.5, 1.46], [0.52, 1.53], [0.34, 1.62], [0.14, 1.72], [0.08, 1.74]]), 6, true)
  b.lathe(0, 0, f([[0.07, 1.72], [0.11, 1.78], [0.09, 1.86], [0, 1.95]]), 8)
}

/** Paper lantern on a short cord; hangs from y. Written with sway so the wind moves it. */
export function paperLantern(b: Batch, x: number, y: number, z: number, r: number, color: number, power = 2.4): void {
  b.at(x, y, z).noAO()
  b.sway = [0.1, rnd() * 6.28]
  b.pivot = y
  b.paint(0x2a1a14, L.PAINT).lathe(0, 0, [[0.012, 0], [0.012, -0.22]], 4)
  b.lathe(0, 0, [[r * 0.35, -0.2], [r * 0.5, -0.2], [r * 0.5, -0.27], [r * 0.4, -0.29]], 10)
  const h = r * 2.1
  const N = 10
  let prev: [number, number] | null = null
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const rr = r * (0.42 + 0.58 * Math.sin(Math.PI * (0.08 + 0.84 * t))) * (i % 2 ? 1 : 0.955)
    const p: [number, number] = [rr, -0.27 - h * t]
    if (prev) {
      b.paint(color, L.GLOW, 0).bright(power * (0.62 + 0.5 * Math.sin(Math.PI * t)) * (i % 2 ? 1 : 0.88))
      b.lathe(0, 0, [prev, p], 12)
    }
    prev = p
  }
  b.paint(0x2a1a14, L.PAINT).lathe(0, 0, [[r * 0.4, -0.26 - h], [r * 0.5, -0.28 - h], [r * 0.5, -0.34 - h], [0, -0.34 - h]], 10)
  b.paint(C.lacquer, L.PAINT).lathe(0, 0, [[0.03, -0.34 - h], [0.05, -0.42 - h], [0.035, -0.62 - h], [0, -0.62 - h]], 6)
  b.sway = [0, 0]
}

/** Hanging cord between two points; returns the points on it. */
export function cord(b: Batch, a: P3, c: P3, sag: number, r = 0.02, n = 14): P3[] {
  const out: P3[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t])
  }
  b.at(0, 0, 0).noAO().paint(0x4a3324, L.CLOTH, 0).tube(out, r, 5)
  return out
}

/** Thick straw rope with zigzag paper charms. */
export function charmRope(b: Batch, a: P3, c: P3, sag: number, r: number, charms: number): void {
  b.at(0, 0, 0).noAO()
  const pts: P3[] = []
  const n = 26
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t])
  }
  // two twisted strands
  for (const ph of [0, Math.PI]) {
    b.paint(ph ? 0xd9b56a : 0xc79f55, L.CLOTH, 0)
    const len = 5.5 * n / 26
    b.tube(pts.map((p, i) => {
      const w = i * len * 0.9 + ph
      const k = r * 0.45
      return [p[0], p[1] + Math.cos(w) * k, p[2] + Math.sin(w) * k] as P3
    }), t => r * (0.55 + 0.35 * Math.sin(Math.PI * t)), 7)
  }
  const dx = c[0] - a[0], dz = c[2] - a[2]
  const l = Math.hypot(dx, dz)
  const yaw = Math.atan2(-dz / l, dx / l)
  for (let i = 0; i < charms; i++) {
    const t = (i + 1) / (charms + 1)
    const y = a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t) - r
    b.at(a[0] + dx * t, y, a[2] + dz * t, yaw)
    b.sway = [0.16, i * 1.3]
    b.pivot = y
    b.paint(0xfffaf0, L.PLASTER, 0.02)
    for (let k = 0; k < 4; k++) b.box((k % 2 ? 0.07 : -0.05), -0.1 - k * 0.17, k * 0.012, 0.1, 0.095, 0.008, 0)
    b.sway = [0, 0]
  }
}

/** Gold spire of the pagoda. */
export function spire(b: Batch, y: number): void {
  b.at(PAGODA.x, y, PAGODA.z).noAO()
  b.paint(C.stoneLight, L.STONE).box(0, 0.1, 0, 0.45, 0.28, 0.45, 0.05)
  b.paint(C.gold, L.GOLD)
  b.lathe(0, 0, [[0.4, 0.38], [0.42, 0.5], [0.2, 0.72], [0.3, 0.82], [0.1, 0.95], [0.07, 3.6], [0, 3.7]], 12)
  for (let i = 0; i < 6; i++) {
    const r = 0.42 - i * 0.045
    const h = 1.15 + i * 0.32
    b.lathe(0, 0, [[0.08, h], [r, h - 0.03], [r + 0.03, h + 0.02], [r, h + 0.07], [0.08, h + 0.05]], 14)
  }
  b.lathe(0, 0, [[0, 3.3], [0.16, 3.42], [0.2, 3.56], [0.12, 3.74], [0, 4.05]], 10)
}
