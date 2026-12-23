// Shapes that dress the breakable chunks: tiled roof panels, ridges, lattice windows, awnings, debris; and the props.
import * as THREE from 'three/webgpu'
import { rnd, reseed, type Batch, type P3 } from './arch-kit'
import { kit } from './arch-inst'
import { L } from './arch-tex'
import { C } from './arch-roof'

const WHITE = 0xffffff

/** Tile panel, -1..1 in x and z (z+ is the low side), about 0.1 high. Instances give the colour. */
export function roofPanel(end: boolean): THREE.BufferGeometry {
  return kit(b => {
    b.paint(WHITE, L.TILE, 0)
    const box = (y0: number, y1: number, z1: number, k: number): void => {
      b.paint(WHITE, L.TILE, 0).bright(k)
      b.grid(1, 1, (u, v) => [u * 2 - 1, y1, -1.06 + v * (z1 + 1.06)], (u, v) => [u * 1.6, v * 0.66], [0, 1, 0])
      b.paint(C.lacquerDark, L.PAINT, 0)
      b.grid(1, 1, (u, v) => [u * 2 - 1, y0 + v * (y1 - y0), z1], (u, v) => [u, v], [0, 0, 1])
      b.grid(1, 1, (u, v) => [u * 2 - 1, y0, -1 + v * (z1 + 1)], (u, v) => [u, v], [0, -1, 0])
      for (const s of [-1, 1]) b.grid(1, 1, (u, v) => [s, y0 + v * (y1 - y0), -1 + u * (z1 + 1)], (u, v) => [u, v], [s, 0, 0])
    }
    box(-0.06, 0.0, 1.05, 0.8)
    for (let k = 0; k < 4; k++) {
      const x = -0.75 + k * 0.5
      b.paint(WHITE, L.TILE, 0).bright(1.22)
      b.grid(4, 1, (u, v) => {
        const q = 0.1 + (Math.PI - 0.2) * u
        return [x - Math.cos(q) * 0.12, Math.sin(q) * (0.08 + v * 0.018), -1.06 + v * 2.16] as P3
      }, (u, v) => [0.1 + u * 0.2, v * 0.66], [0, 1, 0], u => 0.7 + 0.4 * Math.sin(Math.PI * u))
      b.paint(end ? C.gold : 0x8a8a8a, end ? L.GOLD : L.TILE, 0)
      const y = 0.03, z = 1.1
      const pts: P3[] = []
      for (let i = 0; i < 8; i++) pts.push([x + Math.cos((i / 8) * 6.283) * 0.13, y + Math.sin((i / 8) * 6.283) * 0.085, z])
      b.poly(pts, [0, 0, 1], p => [p[0], p[1]])
    }
  })
}

/** Ridge piece along x, -1..1. */
export function ridgePiece(): THREE.BufferGeometry {
  return kit(b => {
    b.paint(WHITE, L.TILE, 0).bright(0.7).box(0, 0, 0, 1.0, 0.15, 0.24, 0.02)
    b.paint(C.plaster, L.PLASTER, 0).box(0, 0.2, 0, 1.0, 0.06, 0.13, 0.01)
    b.paint(WHITE, L.TILE, 0)
    b.grid(5, 1, (u, v) => [v * 2 - 1, 0.25 + Math.sin(Math.PI * u) * 0.13, -Math.cos(Math.PI * u) * 0.17] as P3, (u, v) => [u * 0.4, v * 1.6], [0, 1, 0], u => 0.75 + 0.4 * Math.sin(Math.PI * u))
  })
}
/** Gold curl at the end of a ridge; points to x+. */
export function ridgeEnd(): THREE.BufferGeometry {
  return kit(b => {
    b.paint(C.gold, L.GOLD, 0)
    const path: P3[] = []
    for (let i = 0; i <= 8; i++) {
      const t = i / 8
      path.push([0.05 + Math.sin(t * 2.7) * 0.28, 0.1 + t * 0.68, 0])
    }
    b.tube(path, t => 0.13 * (1 - t * 0.85), 6)
    b.box(0.03, 0.12, 0, 0.08, 0.24, 0.23, 0.04)
  })
}

/** Paper window with lattice, -1..1 in x (scaled), y, z in the plane x-y. */
export function latticePanel(): THREE.BufferGeometry {
  return kit(b => {
    b.paint(C.glow, L.GLOW, 0).bright(2.0).box(0, 0, 0, 0.98, 0.98, 0.35, 0)
    b.paint(C.timber, L.WOOD, 0)
    for (let i = 1; i < 6; i++) b.box(-1 + i / 3, 0, 0, 0.022, 0.98, 0.75, 0)
    for (let i = 1; i < 5; i++) b.box(0, -1 + (i * 2) / 5, 0, 0.98, 0.025, 0.65, 0)
    for (const s of [-1, 1]) {
      b.box(s * 0.95, 0, 0, 0.055, 1, 1.1, 0)
      b.box(0, s * 0.95, 0, 1, 0.055, 1.1, 0)
    }
  })
}

/** Cloth awning, -1..1 in x and z, with a scalloped front edge at z+. */
export function awning(): THREE.BufferGeometry {
  return kit(b => {
    for (let k = 0; k < 4; k++) {
      const x0 = -1 + k * 0.5
      b.paint(k % 2 ? 0xfff2dc : WHITE, L.CLOTH, 0)
      const on = k % 2 ? 1 : 0
      void on
      for (const f of [1, -1]) b.grid(2, 2, (u, v) => [x0 + u * 0.5, 0.03 * Math.sin(u * Math.PI) - 0.03 * Math.sin(v * Math.PI) + f * 0.004, -1 + v * 2] as P3, (u, v) => [u, v], [0, f, 0], () => (f > 0 ? 1 : 0.55))
    }
  })
}

/** Rough stone, about 1 m across. */
export function lump(): THREE.BufferGeometry {
  return kit(b => {
    reseed(99)
    const ico = new THREE.IcosahedronGeometry(1, 1)
    const p = ico.getAttribute('position')
    const mv = new Map<string, number>()
    const q = (i: number): P3 => {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`
      let k = mv.get(key)
      if (k === undefined) mv.set(key, (k = 0.72 + rnd() * 0.42))
      return [x * k * 1.1, y * k * 0.85, z * k]
    }
    for (let i = 0; i < p.count; i += 3) {
      const A = q(i), B = q(i + 1), D = q(i + 2)
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2]
      let n: P3 = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const l = Math.hypot(...n) || 1
      n = [n[0] / l, n[1] / l, n[2] / l]
      b.paint(WHITE, L.PAINT, 0.1).poly([A, B, D], n, o => [o[0] * 0.5 + o[2] * 0.3, o[1] * 0.5])
    }
  })
}

/** Broken roof tile: a curved shard. */
export function shard(): THREE.BufferGeometry {
  return kit(b => {
    b.paint(WHITE, L.PAINT, 0)
    for (const f of [1, -1]) b.grid(4, 1, (u, v) => {
      const a = -0.9 + 1.8 * u
      const cut = v > 0.5 ? 0.25 * Math.sin(u * 9) : 0.12 * Math.cos(u * 6)
      return [Math.sin(a), Math.cos(a) * 0.8 - 0.6 + f * 0.07, (v * 2 - 1) * 1.1 + cut] as P3
    }, (u, v) => [u, v], [0, f, 0], () => (f > 0 ? 1 : 0.6))
    b.paint(0xcaa98f, L.PLASTER, 0)
    for (const s of [0, 1]) b.grid(4, 1, (u, v) => {
      const a = -0.9 + 1.8 * u
      const cut = s > 0.5 ? 0.25 * Math.sin(u * 9) : 0.12 * Math.cos(u * 6)
      return [Math.sin(a), Math.cos(a) * 0.8 - 0.6 + (v * 2 - 1) * 0.07, (s * 2 - 1) * 1.1 + cut] as P3
    }, (u, v) => [u, v], [0, 0, s * 2 - 1])
  })
}

// --- props: origin at the bottom middle, metres ------------------------------------------------
export function barrel(): THREE.BufferGeometry {
  return kit(b => {
    reseed(5)
    b.ao(0, 1e9, 0.7)
    const n = 14
    const R = (t: number): number => 0.37 + 0.1 * Math.sin(Math.PI * t)
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * 6.2832 + 0.012, a1 = ((k + 1) / n) * 6.2832 - 0.012
      b.paint(0x9a6335, L.WOOD, 0.16)
      const am = (a0 + a1) / 2
      b.grid(2, 6, (u, v) => {
        const a = a0 + (a1 - a0) * u
        const r = R(v) - 0.012 * Math.pow(Math.abs(u * 2 - 1), 3)
        return [Math.cos(a) * r, v * 1.14, Math.sin(a) * r] as P3
      }, (u, v) => [k * 0.37 + u * 0.2, v * 1.14], [Math.cos(am), 0, Math.sin(am)])
    }
    b.paint(0x3a2417, L.WOOD, 0).lathe(0, 0, [[0.35, 0.02], [0.35, 1.12]], 14)
    for (const [y, h] of [[0.1, 0.055], [0.36, 0.045], [0.78, 0.045], [1.03, 0.055]] as const) {
      const r = R(y / 1.14) + 0.012
      b.paint(0x4b5058, L.GOLD, 0).lathe(0, 0, [[r - 0.02, y - h], [r + 0.014, y - h + 0.008], [r + 0.014, y + h - 0.008], [r - 0.02, y + h]], 16)
      for (let k = 0; k < 4; k++) b.box(Math.cos(k * 1.57 + 0.4) * (r + 0.015), y, Math.sin(k * 1.57 + 0.4) * (r + 0.015), 0.018, 0.018, 0.018, 0.006)
    }
    b.noAO()
    b.paint(0x8a5a30, L.PLANK, 0).lathe(0, 0, [[0.37, 1.14], [0.32, 1.145], [0.32, 1.08]], 14)
    b.poly(Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * 6.2832) * 0.33, 1.085, Math.sin((i / 14) * 6.2832) * 0.33] as P3), [0, 1, 0], p => [p[0] * 2, p[2] * 2])
    b.paint(0x5b3a20, L.WOOD, 0).box(0, 1.1, 0, 0.32, 0.022, 0.05, 0.008)
    b.paint(0x2b1a10, L.WOOD, 0).lathe(0.17, 0.12, [[0.045, 1.09], [0.04, 1.14], [0, 1.14]], 8)
  })
}

function frameCrate(b: Batch, wood: number, frame: number, h: number): void {
  // recessed boards
  for (const f of [0, 1, 2, 3]) {
    b.at(0, 0, 0, (f * Math.PI) / 2)
    for (let k = 0; k < 4; k++) b.paint(wood, L.WOOD, 0.13).box(-0.3 + k * 0.2, h / 2, 0.385, 0.094, h / 2 - 0.05, 0.02, 0.008)
    b.paint(frame, L.WOOD, 0.08)
    for (const s of [-1, 1]) b.box(s * 0.375, h / 2, 0.42, 0.075, h / 2, 0.032, 0.012)
    b.box(0, 0.075, 0.42, 0.3, 0.075, 0.03, 0.012)
    b.box(0, h - 0.075, 0.42, 0.3, 0.075, 0.03, 0.012)
    b.paint(0x4b5058, L.GOLD, 0)
    for (const s of [-1, 1]) for (const y of [0.075, h - 0.075]) b.box(s * 0.375, y, 0.455, 0.022, 0.022, 0.008, 0.004)
  }
  b.at(0, 0, 0)
}
export function crate(): THREE.BufferGeometry {
  return kit(b => {
    reseed(6)
    b.ao(0, 1e9, 0.7)
    frameCrate(b, 0xb07d45, 0x8a5a2e, 0.9)
    for (const f of [0, 1, 2, 3]) {
      b.at(0, 0.45, 0.41, 0)
      b.at(0, 0, 0, (f * Math.PI) / 2)
      const p: P3[] = f % 2 ? [[-0.3, 0.15, 0.405], [0.3, 0.75, 0.405]] : [[0.3, 0.15, 0.405], [-0.3, 0.75, 0.405]]
      b.paint(0x94632f, L.WOOD, 0.08).tube(p, 0.05, 4)
    }
    b.at(0, 0, 0)
    for (let k = 0; k < 4; k++) b.paint(0xb88549, L.WOOD, 0.12).box(-0.3 + k * 0.2, 0.875, 0, 0.096, 0.022, 0.4, 0.008)
    b.paint(0x8a5a2e, L.WOOD, 0.05)
    for (const s of [-1, 1]) b.box(0, 0.895, s * 0.3, 0.42, 0.018, 0.06, 0.008)
  })
}
/** Fireworks crate: a red box, open at the top, full of rockets. */
export function fireworks(): THREE.BufferGeometry {
  return kit(b => {
    reseed(8)
    b.ao(0, 1e9, 0.7)
    frameCrate(b, 0xc23a22, 0xd9a441, 0.62)
    for (const f of [0, 1, 2, 3]) {
      b.at(0, 0.31, 0.42, 0)
      b.at(0, 0, 0, (f * Math.PI) / 2)
      // yellow burst label
      b.paint(0xffd257, L.PLASTER, 0)
      const pts: P3[] = []
      for (let i = 0; i < 16; i++) {
        const r = i % 2 ? 0.085 : 0.165
        pts.push([Math.cos((i / 16) * 6.2832) * r, 0.31 + Math.sin((i / 16) * 6.2832) * r, 0.412])
      }
      for (let i = 0; i < 16; i++) b.poly([[0, 0.31, 0.414], pts[i]!, pts[(i + 1) % 16]!], [0, 0, 1], p => [p[0], p[1]])
      b.paint(0xb5301f, L.PAINT, 0).box(0, 0.31, 0.415, 0.05, 0.05, 0.006, 0.002)
    }
    b.at(0, 0, 0).noAO()
    b.paint(0x5a2a18, L.WOOD, 0).box(0, 0.42, 0, 0.36, 0.03, 0.36, 0)
    const cols = [0xe2452b, 0x2f7fd0, 0xf0b63a, 0x36a985, 0xb04ac0, 0xe2452b, 0x2f7fd0, 0xf0b63a, 0x36a985]
    for (let i = 0; i < 9; i++) {
      const x = ((i % 3) - 1) * 0.22 + (rnd() - 0.5) * 0.05, z = (Math.floor(i / 3) - 1) * 0.22 + (rnd() - 0.5) * 0.05
      const y = 0.4 + rnd() * 0.12
      b.at(x, y, z, rnd() * 6, (rnd() - 0.5) * 0.3)
      b.paint(cols[i]!, L.PAINT, 0.05).lathe(0, 0, [[0.075, 0], [0.075, 0.34]], 9)
      b.paint(0xfff0d0, L.PLASTER, 0).lathe(0, 0, [[0.079, 0.2], [0.079, 0.26]], 9)
      b.paint(cols[(i + 2) % 9]!, L.PAINT, 0).lathe(0, 0, [[0.1, 0.33], [0, 0.52]], 9)
    }
    b.at(0, 0, 0)
    b.paint(0x2a1a14, L.CLOTH, 0).tube([[0.3, 0.62, 0.3], [0.38, 0.8, 0.36], [0.46, 0.78, 0.42], [0.47, 0.66, 0.45]], 0.018, 5)
    b.paint(0xff8a2a, L.GLOW, 0).bright(4).lathe(0.47, 0.45, [[0.02, 0.62], [0.045, 0.66], [0, 0.72]], 6)
  })
}
