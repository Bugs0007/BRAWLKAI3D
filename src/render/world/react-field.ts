// REACTION FIELD: what the attacks left on the island. Two small maps that every scenery shader can read.
//   marks  272 x 272 (0.5 m): R burn, G frost, B wet, A broken. They fade on the CPU, a few rows per frame.
//   push   136 x 136 (1 m):   RG how far plants are pressed sideways. Each cell is a damped spring, so blasts roll out as rings.
// CPU cost: only rows and boxes with something in them are touched.
import * as THREE from 'three/webgpu'
import { SIZE } from '../../data/maps/sky-temple-layout'
import type { N } from './nature-tsl'
import { texture, vec2 } from './nature-tsl'

const M = 272, MC = SIZE / M
const P = 136
const SLICES = 16
/** seconds from full to nothing: burn, frost, wet, broken */
const LIFE = [26, 6.5, 11, 34] as const
/** largest push that fits the texture, metres */
const PMAX = 1.7
export const CH = { BURN: 0, FROST: 1, WET: 2, CRACK: 3 } as const
type Ring = { x: number; z: number; r: number; at: number; power: number; on: boolean }

export class Field {
  private f = [0, 1, 2, 3].map(() => new Float32Array(M * M))
  /** how many more cells a fire may jump from here */
  private fuel = new Uint8Array(M * M)
  /** 1 where grass grows (fire can spread) */
  private grass = new Uint8Array(M * M)
  private rowOn = new Uint8Array(M)
  private bytes = new Uint8Array(M * M * 4)
  readonly tex = new THREE.DataTexture(this.bytes, M, M, THREE.RGBAFormat)
  private px = new Float32Array(P * P)
  private pz = new Float32Array(P * P)
  private vx = new Float32Array(P * P)
  private vz = new Float32Array(P * P)
  private pb = new Uint8Array(P * P * 4).fill(128)
  readonly pushTex = new THREE.DataTexture(this.pb, P, P, THREE.RGBAFormat)
  private box = [P, P, -1, -1] // cells that move: x0 z0 x1 z1
  private rings: Ring[] = Array.from({ length: 12 }, () => ({ x: 0, z: 0, r: 0, at: 0, power: 0, on: false }))
  private nextRing = 0
  private slice = 0
  private age = 0
  private dirty = true
  /** hot cells of the last pass, for embers and smoke */
  readonly hot: number[] = []

  constructor() {
    for (const t of [this.tex, this.pushTex]) {
      t.magFilter = t.minFilter = THREE.LinearFilter
      t.needsUpdate = true
    }
  }
  reset(isGrass: (x: number, z: number) => boolean): void {
    for (const a of [...this.f, this.px, this.pz, this.vx, this.vz]) a.fill(0)
    this.fuel.fill(0)
    this.bytes.fill(0)
    this.pb.fill(128)
    this.rowOn.fill(0)
    for (const r of this.rings) r.on = false
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) this.grass[j * M + i] = isGrass((i + 0.5) * MC - SIZE / 2, (j + 0.5) * MC - SIZE / 2) ? 1 : 0
    this.tex.needsUpdate = this.pushTex.needsUpdate = true
  }

  /** Put a mark on the ground: full inside, rough at the rim. */
  stamp(ch: number, x: number, z: number, r: number, k = 1, spread = 0): void {
    const R = r + 0.4, x0 = Math.max(0, Math.floor((x - R + SIZE / 2) / MC)), x1 = Math.min(M - 1, Math.ceil((x + R + SIZE / 2) / MC))
    const z0 = Math.max(0, Math.floor((z - R + SIZE / 2) / MC)), z1 = Math.min(M - 1, Math.ceil((z + R + SIZE / 2) / MC))
    const a = this.f[ch]!, [burn, frost, wet] = this.f as [Float32Array, Float32Array, Float32Array]
    for (let j = z0; j <= z1; j++) {
      this.rowOn[j] = 1
      for (let i = x0; i <= x1; i++) {
        const dx = (i + 0.5) * MC - SIZE / 2 - x, dz = (j + 0.5) * MC - SIZE / 2 - z, q = j * M + i
        const e = (r - Math.sqrt(dx * dx + dz * dz)) / (0.35 * r + 0.3) + (((q * 7919) % 97) / 97 - 0.5) * 0.35
        if (e <= 0) continue
        const v = Math.min(1, e) * k
        if (ch === CH.BURN) {
          if (wet[q]! > 0.45) { wet[q]! -= 0.4; continue } // wet grass does not burn
          if (frost[q]! > 0) { wet[q] = Math.max(wet[q]!, frost[q]! * 0.8); frost[q] = 0 }
          if (v > 0.55 && spread > this.fuel[q]!) this.fuel[q] = spread
        } else if (ch === CH.WET || ch === CH.FROST) {
          if (burn[q]! > 0.88) burn[q] = 0.88 // the fire goes out, the black stays
          this.fuel[q] = 0
        }
        if (v > a[q]!) a[q] = v
      }
    }
    this.dirty = true
  }
  at(ch: number, x: number, z: number): number {
    const i = Math.floor((x + SIZE / 2) / MC), j = Math.floor((z + SIZE / 2) / MC)
    return i < 0 || j < 0 || i >= M || j >= M ? 0 : this.f[ch]![j * M + i]!
  }

  /** A pressure ring that runs outward from a point. power: metres of push near the centre. */
  shock(x: number, z: number, r: number, power: number): void {
    const s = this.rings[this.nextRing]!
    this.nextRing = (this.nextRing + 1) % this.rings.length
    s.x = x; s.z = z; s.r = r; s.at = 0; s.power = power; s.on = true
  }
  /** Steady force on the plants round a point: out pushes away, swirl turns, (dx, dz) drags along. Metres of lean. */
  wind(x: number, z: number, r: number, out: number, swirl: number, dx: number, dz: number, dt: number): void {
    const x0 = Math.max(0, Math.floor(x - r + P / 2)), x1 = Math.min(P - 1, Math.ceil(x + r + P / 2)), z0 = Math.max(0, Math.floor(z - r + P / 2)), z1 = Math.min(P - 1, Math.ceil(z + r + P / 2))
    if (x1 < x0 || z1 < z0) return
    this.grow(x0, z0, x1, z1)
    const f = K * 1.15 * dt
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const ex = i + 0.5 - P / 2 - x, ez = j + 0.5 - P / 2 - z, d = Math.sqrt(ex * ex + ez * ez)
      if (d > r) continue
      const w = f * Math.min(1, ((r - d) / r) * 2), l = d + 0.05, q = j * P + i
      this.vx[q]! += ((ex * out - ez * swirl) / l + dx) * w
      this.vz[q]! += ((ez * out + ex * swirl) / l + dz) * w
    }
  }
  private grow(x0: number, z0: number, x1: number, z1: number): void {
    const b = this.box
    b[0] = Math.min(b[0]!, x0); b[1] = Math.min(b[1]!, z0); b[2] = Math.max(b[2]!, x1); b[3] = Math.max(b[3]!, z1)
  }
  /** push at a point in metres, for things the CPU moves */
  pushAt(x: number, z: number, out: { x: number; z: number }): void {
    const i = Math.floor(x + P / 2), j = Math.floor(z + P / 2)
    if (i < 0 || j < 0 || i >= P || j >= P) { out.x = out.z = 0; return }
    out.x = this.px[j * P + i]!; out.z = this.pz[j * P + i]!
  }

  update(dt: number): void {
    if (dt <= 0) return
    this.fade(dt)
    for (const s of this.rings) if (s.on) this.runRing(s, dt)
    this.springs(Math.min(dt, 0.05))
    if (this.dirty) {
      this.tex.needsUpdate = true
      this.dirty = false
    }
  }
  private runRing(s: Ring, dt: number): void {
    const v = 26 // m/s
    const a = s.at, b = (s.at += v * dt)
    if (a >= s.r) { s.on = false; return }
    const R = Math.min(b, s.r) + 1
    const x0 = Math.max(0, Math.floor(s.x - R + P / 2)), x1 = Math.min(P - 1, Math.ceil(s.x + R + P / 2)), z0 = Math.max(0, Math.floor(s.z - R + P / 2)), z1 = Math.min(P - 1, Math.ceil(s.z + R + P / 2))
    if (x1 < x0 || z1 < z0) return
    this.grow(x0, z0, x1, z1)
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const ex = i + 0.5 - P / 2 - s.x, ez = j + 0.5 - P / 2 - s.z, d = Math.sqrt(ex * ex + ez * ez)
      if (d < a || d >= b) continue
      const k = s.power * 13 * (1 - 0.7 * (d / s.r)), l = d + 0.05, q = j * P + i
      this.vx[q]! += (ex / l) * k
      this.vz[q]! += (ez / l) * k
    }
  }
  private springs(dt: number): void {
    const [x0, z0, x1, z1] = this.box as [number, number, number, number]
    if (x1 < x0) return
    let live = 0
    const { px, pz, vx, vz, pb } = this, damp = Math.exp(-3.4 * dt)
    let nx0 = P, nz0 = P, nx1 = -1, nz1 = -1
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const q = j * P + i
      let a = vx[q]!, b = vz[q]!, x = px[q]!, z = pz[q]!
      if (a === 0 && b === 0 && x === 0 && z === 0) continue
      a = (a - x * K * dt) * damp
      b = (b - z * K * dt) * damp
      x += a * dt
      z += b * dt
      const l = Math.sqrt(x * x + z * z)
      if (l > 1.5) { x *= 1.5 / l; z *= 1.5 / l; a *= 0.6; b *= 0.6 }
      if (l < 0.012 && Math.abs(a) + Math.abs(b) < 0.1) { a = b = x = z = 0 } else {
        live++
        if (i < nx0) nx0 = i
        if (i > nx1) nx1 = i
        if (j < nz0) nz0 = j
        if (j > nz1) nz1 = j
      }
      vx[q] = a; vz[q] = b; px[q] = x; pz[q] = z
      pb[q * 4] = 128 + (x / PMAX) * 127
      pb[q * 4 + 1] = 128 + (z / PMAX) * 127
    }
    this.box = live ? [nx0, nz0, nx1, nz1] : [P, P, -1, -1]
    this.pushTex.needsUpdate = true
  }
  /** One slice of the rows per frame. Fire walks to the next cells here. */
  private fade(dt: number): void {
    this.age += dt
    if (this.slice === 0) this.hot.length = 0
    const every = this.passT
    const n = M / SLICES, a = this.slice * n
    for (let j = a; j < a + n; j++) {
      if (!this.rowOn[j]) continue
      let any = false
      for (let i = 0; i < M; i++) {
        const q = j * M + i
        for (let c = 0; c < 4; c++) {
          const f = this.f[c]!, v = f[q]!
          if (v <= 0) { this.bytes[q * 4 + c] = 0; continue }
          any = true
          if (c === 0 && v > 0.93) {
            if (this.hot.length < 240) this.hot.push((i + 0.5) * MC - SIZE / 2, (j + 0.5) * MC - SIZE / 2)
            if (this.fuel[q]! > 0 && v < 0.985) this.spread(i, j, this.fuel[q]!)
          }
          const nv = Math.max(0, v - every / LIFE[c]!)
          f[q] = nv
          this.bytes[q * 4 + c] = nv * 255
        }
      }
      this.rowOn[j] = any ? 1 : 0
      this.dirty = true
    }
    if (++this.slice === SLICES) {
      this.slice = 0
      this.passT = this.age
      this.age = 0
    }
  }
  private passT = 0.27
  private spread(i: number, j: number, fuel: number): void {
    const q0 = j * M + i, burn = this.f[0]!
    this.fuel[q0] = 0
    for (const [di, dj] of NEAR) {
      const x = i + di, z = j + dj, q = z * M + x
      if (x < 0 || z < 0 || x >= M || z >= M || !this.grass[q] || burn[q]! > 0.3 || this.f[2]![q]! > 0.3 || this.f[1]![q]! > 0.3) continue
      if (((q * 31 + i * 17) & 7) > 5) continue // gaps, so the rim stays ragged
      burn[q] = 1
      this.fuel[q] = fuel - 1
      this.rowOn[z] = 1
    }
  }
}
const K = 62
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const

let one: Field | null = null
/** the field of the running match. Materials read its textures, so there is only one. */
export const field = (): Field => (one ??= new Field())

const uvOf = (xz: N): N => xz.div(SIZE).add(0.5)
/** burn, frost, wet, broken: fragment shader */
export const marks = (xz: N): N => texture(field().tex, uvOf(xz))
/** the same in a vertex shader */
export const marksV = (xz: N): N => texture(field().tex, uvOf(xz)).level(0)
/** push in metres (xz), vertex shader */
export const pushV = (xz: N): N => {
  const t = texture(field().pushTex, uvOf(xz)).level(0)
  return vec2(t.x, t.y).mul(255).sub(128).div(127).mul(PMAX)
}
