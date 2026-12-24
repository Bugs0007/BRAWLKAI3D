// Real water on a small grid (the "virtual pipes" model of shallow water): every cell holds a column of water, and neighbours
// push water through the pipe between them. The pipes have inertia, so water runs, piles up at a wall, falls back and spreads.
// Render only: the sim decides who wins, this shows how the water moves.
import * as THREE from 'three/webgpu'
import type { Obb } from '../../sim/physics/geom'
import type { Hub } from './hub'
import { ICE, WATER } from './palette'

const NX = 28, NY = 34 // across, along
const C = 0.27 // metres per cell
const H = 1 / 120
const GRAV = 26
const R = Math.random
const S = (): number => R() * 2 - 1

export class Surge {
  private d = new Float32Array(NX * NY)
  /** flow to the right and forward neighbour, m3 per s (negative = the other way) */
  private fx = new Float32Array(NX * NY)
  private fy = new Float32Array(NX * NY)
  private solid = new Uint8Array(NX * NY)
  private ground = new Float32Array(NX * NY)
  private left = 0
  age = 0
  /** seconds of water that still arrives, and its speed */
  private feed = 0
  private feedV = 0
  private wide = 1
  wall = -1

  /** (x, z): the middle of the grid's near third. (dx, dz): the way the water runs. */
  constructor(private h: Hub, readonly x: number, readonly y: number, readonly z: number, readonly dx: number, readonly dz: number) {
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const [px, pz] = this.at(i, j)
      this.ground[j * NX + i] = h.groundAt(px, pz, y)
    }
  }

  private at(i: number, j: number): [number, number] {
    const a = (i - NX / 2 + 0.5) * C, b = (j - NY * 0.55 + 0.5) * C
    return [this.x - this.dz * a + this.dx * b, this.z + this.dx * a + this.dz * b]
  }

  /** A bank of water that runs with speed v. */
  pour(wide: number, tall: number, long: number, v: number, seconds = 0): this {
    this.wide = wide
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const a = Math.abs(i - NX / 2 + 0.5) * C / wide, b = (j - NY * 0.55 + 0.5) * C
      if (a > 1 || b > 0.2 || b < -long) continue
      const k = j * NX + i
      if (this.solid[k]) continue
      this.d[k] = tall * Math.sqrt(1 - a * a) * (0.45 + 0.55 * Math.sin(Math.min(1, -(b - 0.2) / long) * Math.PI))
      this.fy[k] = this.d[k]! * v * C
    }
    this.feed = seconds
    this.feedV = v
    return this
  }

  /** The wall that stands in the water. */
  block(b: Obb): void {
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const [px, pz] = this.at(i, j)
      const ex = px - b.c.x, ez = pz - b.c.z
      if (Math.abs(ex * b.ax.x + ez * b.ax.z) < b.half.x + 0.1 && Math.abs(ex * b.az.x + ez * b.az.z) < Math.max(b.half.z, C * 0.75)) {
        const k = j * NX + i
        this.solid[k] = 1
        this.d[k] = 0
      }
    }
  }
  open(): void {
    this.solid.fill(0)
    this.feed = 0
  }

  private step(): void {
    const { d, fx, fy, solid } = this
    if (this.feed > 0) {
      this.feed -= H
      for (let i = 0; i < NX; i++) {
        const a = Math.abs(i - NX / 2 + 0.5) * C / this.wide
        if (a > 1) continue
        for (let j = 2; j < 5; j++) {
          const k = j * NX + i
          d[k] = Math.max(d[k]!, 0.75 * Math.sqrt(1 - a * a))
          fy[k] = Math.max(fy[k]!, d[k]! * this.feedV * C)
        }
      }
    }
    const keep = 0.9965, push = GRAV * C * H
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i
      if (i < NX - 1) fx[k] = solid[k] || solid[k + 1] ? 0 : fx[k]! * keep + push * (d[k]! - d[k + 1]!) * 0.5 * (d[k]! + d[k + 1]!) 
      if (j < NY - 1) fy[k] = solid[k] || solid[k + NX] ? 0 : fy[k]! * keep + push * (d[k]! - d[k + NX]!) * 0.5 * (d[k]! + d[k + NX]!)
    }
    // no cell gives more than it has
    const A = C * C
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i
      const l = i > 0 ? fx[k - 1]! : 0, b = j > 0 ? fy[k - NX]! : 0
      const r = i < NX - 1 ? fx[k]! : 0, t = j < NY - 1 ? fy[k]! : 0
      const out = Math.max(0, r) + Math.max(0, t) + Math.max(0, -l) + Math.max(0, -b)
      if (out <= 0) continue
      const s = Math.min(1, (d[k]! * A) / (out * H + 1e-9))
      if (s >= 1) continue
      if (r > 0) fx[k] = r * s
      if (t > 0) fy[k] = t * s
      if (l < 0) fx[k - 1] = l * s
      if (b < 0) fy[k - NX] = b * s
    }
    const dry = 1 - 0.22 * H * (1 + this.age)
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i
      const l = i > 0 ? fx[k - 1]! : 0, b = j > 0 ? fy[k - NX]! : 0
      // the rim is open: water leaves the grid
      const r = i < NX - 1 ? fx[k]! : 0, t = j < NY - 1 ? fy[k]! : 0
      d[k] = Math.max(0, d[k]! + ((l + b - r - t) * H) / A) * dry
      if (i === 0 || j === 0 || i === NX - 1 || j === NY - 1) d[k] = d[k]! * 0.9
    }
  }

  /** False when the water is gone. */
  update(dt: number): boolean {
    this.age += dt
    this.left = Math.min(this.left + dt, 0.05)
    while (this.left >= H) {
      this.left -= H
      this.step()
    }
    this.spray(dt)
    this.draw()
    return this.age < 5.5
  }

  /** Where fast water meets the wall it shoots up and falls back in drops. */
  private spray(dt: number): void {
    const { d, fy, fx, solid, h } = this
    if (dt <= 0) return
    for (let n = 0; n < 60; n++) {
      const i = 1 + Math.floor(R() * (NX - 2)), j = 1 + Math.floor(R() * (NY - 3)), k = j * NX + i
      if (d[k]! < 0.25) continue
      const hit = solid[k + NX] === 1
      const v = Math.hypot(fx[k]!, j > 0 ? fy[k - NX]! : 0) / (d[k]! * C + 0.05)
      const [px, pz] = this.at(i, j)
      const top = this.ground[k]! + d[k]!
      if (hit && R() < 0.8) {
        const up = 5 + d[k]! * 2.6 + R() * 3, back = 1.5 + R() * 4.5
        h.blobs.add(px, top, pz, { pal: R() < 0.3 ? ICE : WATER, r0: 0.13 + R() * 0.15, r1: 0.05, life: 0.75 + R() * 0.4, vx: -this.dx * back + S() * 2, vy: up, vz: -this.dz * back + S() * 2, g: 17, stretch: 0.9, amp: 0.3, heat: 0.25, hold: 0.85 })
      } else if (v > 4 && R() < 0.25) h.blobs.add(px, top, pz, { pal: WATER, r0: 0.09 + R() * 0.08, r1: 0.03, life: 0.45, vx: this.dx * 3 + S() * 2, vy: 2 + R() * 2.4, vz: this.dz * 3 + S() * 2, g: 13, stretch: 0.8, amp: 0.25, heat: 0.25, hold: 0.8 })
    }
  }

  private draw(): void {
    const d = this.d, g = this.ground, sink = this.age > 4.5 ? (this.age - 4.5) * 0.3 : 0
    this.h.sheets.now((u, v, o) => {
      const a = u * (NX - 1), b = v * (NY - 1)
      const i = Math.min(NX - 2, Math.floor(a)), j = Math.min(NY - 2, Math.floor(b)), p = a - i, q = b - j, k = j * NX + i
      const mix = (f: Float32Array): number => (f[k]! * (1 - p) + f[k + 1]! * p) * (1 - q) + (f[k + NX]! * (1 - p) + f[k + NX + 1]! * p) * q
      const w = mix(d)
      const [x, z] = this.at(a, b)
      o.set(x, mix(g) + (w < 0.045 ? -0.12 : w) - sink, z)
    }, WATER.edge)
  }

  /** Where it is, for light and marks. */
  get point(): THREE.Vector3 {
    return new THREE.Vector3(this.x, this.y, this.z)
  }
}
