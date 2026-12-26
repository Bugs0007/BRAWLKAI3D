// The special shots: fire bird, ice lance, tidal wave, boulder, rock spikes, wind blade.
import type { Shot } from '../../sim/abilities/engine'
import { rockColor, type Vfx } from '../vfx'
import type { Attacks } from './attacks'
import { MODE } from './cards'
import type { Defences } from './defence'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, DIRT, FIRE, ICE, WATER, type Pal, type RGB } from './palette'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)

/** side view of the wave: forward and up, from the back foot over the crest to the lip */
const CURL: [number, number][] = [[-1.9, -0.1], [-1.35, 0.35], [-0.85, 0.95], [-0.42, 1.65], [0.02, 2.25], [0.5, 2.55], [1.0, 2.5], [1.32, 2.2], [1.4, 1.85], [1.22, 1.62]]

export class SpecialShots {
  private acc = new Map<number, number>()
  constructor(private h: Hub, private v: Vfx, private atk: Attacks, private def: Defences) {}

  /** Draws the shot. False when the shape is not one of these. moved: metres since the last frame. */
  draw(sh: Shot, shape: string, pal: Pal, moved: number, tick: number, dt: number): boolean {
    const h = this.h, v = this.v, t = h.time
    const { x, y, z, dx, dy, dz } = sh
    const l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l
    const rx = -fz, rz = fx
    const r = sh.r
    const age = (tick - sh.born) / 60
    const pop = Math.min(1, age * 7 + 0.15)
    switch (shape) {
      case 'firebird': {
        const beat = t * 15 + sh.id * 2
        const k = r * 1.5 * pop
        h.blobs.now(x, y, z, k * 0.62, FIRE, sh.id, 0.3, 1.4, 0.24, -dx, -dy + 0.05, -dz, 1.7)
        h.blobs.now(x + dx * k * 0.85, y + dy * k * 0.85 + k * 0.28, z + dz * k * 0.85, k * 0.3, FIRE, sh.id + 1, 0.2, 1, 0.4, dx, dy - 0.15, dz, 1.3)
        this.def.phoenix(x, y + k * 0.15, z, -rx, -rz, fx, fz, k * 2.7, beat, 0.35, sh.id, 3)
        // three tail feathers
        for (let q = -1; q <= 1; q++) {
          for (let i = 0; i < 8; i++) {
            const u = (1 - i / 7) * (sh.hold < 0 ? 0.35 : 1)
            LINE[i * 3] = x - dx * u * k * 4 + rx * q * u * k * 1.2
            LINE[i * 3 + 1] = y - dy * u * k * 4 + Math.sin(t * 13 - u * 5 + q) * 0.3 * k * u
            LINE[i * 3 + 2] = z - dz * u * k * 4 + rz * q * u * k * 1.2
          }
          h.strips.lineNow(LINE, 8, k * 0.3, FIRE, sh.id + q, 3, 0.15)
        }
        if (emitN(dt * 30)) v.embers(x, y, z, 1, 1.4)
        if (emitN(dt * 24 * h.amount)) h.blobs.add(x - dx * 0.3, y, z - dz * 0.3, { pal: FIRE, r0: 0.16, r1: 0.05, life: 0.3, vx: dx * 4, vy: 0.6, vz: dz * 4, drag: 2, g: -2, stretch: 0.7 })
        h.light(x, y, z, FIRE.light, 22, 7)
        return true
      }
      case 'icelance': {
        const len = 2.7 * pop, w = 1.15 * pop
        const bx = x - dx * len * 0.72, by = y - dy * len * 0.72, bz = z - dz * len * 0.72
        h.solid.crystal0.along(bx, by, bz, dx, dy, dz, t * 4 + sh.id, w, len, w, 1, 1, 1)
        for (let k = 0; k < 4; k++) {
          const a = t * 7 + k * 1.571
          h.solid.crystal1.along(bx + rx * Math.cos(a) * 0.2, by + Math.sin(a) * 0.2, bz + rz * Math.cos(a) * 0.2, dx + rx * Math.cos(a) * 0.25, dy + Math.sin(a) * 0.25, dz + rz * Math.cos(a) * 0.25, a, 0.8, 1.15 * pop, 0.8, 1, 1, 1)
        }
        for (let k = emitN(dt * 60 * h.amount); k > 0; k--) h.cards.dot.add(bx + S() * 0.2, by + S() * 0.2, bz + S() * 0.2, { life: 0.6, w0: 0.09, w1: 0.02, a: ICE.core, b: ICE.mid, vx: S(), vy: S(), vz: S(), g: 1.5 })
        if (emitN(dt * 30)) v.steam(bx, by, bz, 0.34)
        if (sh.hold >= 0) for (let i = 0; i < 6; i++) {
          LINE[i * 3] = bx - dx * (5 - i) * 0.7
          LINE[i * 3 + 1] = by - dy * (5 - i) * 0.7
          LINE[i * 3 + 2] = bz - dz * (5 - i) * 0.7
        }
        if (sh.hold >= 0) h.strips.lineNow(LINE, 6, 0.2 * pop, ICE, sh.id, 1, 0.4, 0.75)
        h.light(x, y, z, ICE.light, 18, 6)
        return true
      }
      case 'wave': {
        if (sh.hold > 0) return true // it stands at a wall: surge.ts draws the water
        const g = h.groundAt(x, z, y - 0.8)
        const end = clamp01((sh.life / 60 - age) / 0.25), k = Math.min(1, age / 0.22) * (0.25 + 0.75 * end)
        const wide = r * 1.75
        h.sheets.now((u, q, o) => {
          const e = Math.sin(u * 3.1416) ** 0.55, c = (u - 0.5) * 2
          const f = q * (CURL.length - 1), i = Math.min(CURL.length - 2, Math.floor(f)), w = f - i
          const a = CURL[i]!, b = CURL[i + 1]!
          const wob = Math.sin(u * 13 + t * 9 + q * 3) * 0.09 * q
          const fw = (a[0] + (b[0] - a[0]) * w) * (0.55 + 0.45 * e) - c * c * 0.9 + wob
          const up = (a[1] + (b[1] - a[1]) * w) * e * k * (1 + 0.1 * Math.sin(u * 9 - t * 6))
          o.set(x + rx * c * wide + fx * fw, g + up, z + rz * c * wide + fz * fw)
        }, WATER.edge)
        // foam and spray from the crest and the foot
        for (let q = emitN(dt * 110 * h.amount); q > 0; q--) {
          const c = S(), e = Math.sqrt(Math.max(0, 1 - c * c * 0.8))
          h.blobs.add(x + rx * c * wide + fx * (1.1 - c * c * 0.9), g + 2.35 * e * k, z + rz * c * wide + fz * (1.1 - c * c * 0.9), { pal: WATER, r0: 0.1 + R() * 0.1, r1: 0.04, life: 0.5, vx: fx * 7 + S() * 2, vy: 1.4 + R() * 1.6, vz: fz * 7 + S() * 2, g: 13, stretch: 0.8, amp: 0.25, heat: 0.25, hold: 0.8 })
        }
        for (let q = emitN(dt * 40 * h.amount); q > 0; q--) {
          const c = S()
          h.blobs.add(x + rx * c * wide + fx * (0.6 - c * c), g + 0.15, z + rz * c * wide + fz * (0.6 - c * c), { pal: ICE, lit: 1, r0: 0.18, r1: 0.5, life: 0.5, vx: fx * 5 + rx * c * 2, vy: 0.9, vz: fz * 5 + rz * c * 2, drag: 2, amp: 0.4, flow: 0.15, hold: 0.3 })
        }
        if (this.every(sh.id, moved, 1.7)) h.decals.add(x, g, z, { tile: TILE.WET, r: wide * 1.1, life: 5, color: [0.03, 0.06, 0.1], alpha: 0.5 })
        h.light(x, g + 1.4, z, WATER.light, 30 * k, 10)
        return true
      }
      case 'rock': {
        const c = rockColor(sh.id).slice() as RGB, k = r * 1.45 * pop
        if (sh.burn > 0) {
          // fire made it glow
          c[0] *= 0.3
          c[1] *= 0.22
          c[2] = -1
          for (let q = emitN(dt * 70 * h.amount); q > 0; q--) h.blobs.add(x + S() * k * 0.7, y + S() * k * 0.7, z + S() * k * 0.7, { pal: FIRE, r0: 0.24, r1: 0.08, life: 0.35, vx: -dx * 3, vy: 1.5, vz: -dz * 3, stretch: 0.6, heat: 0.1 })
          h.light(x, y + k * 1.5, z, FIRE.light, 6, 7)
        }
        h.solid.rock0.now(x, y, z, t * 7, sh.id, t * 4.2, k, k, k, c[0], c[1], c[2])
        for (let q = 0; q < 6; q++) {
          const a = q * 1.047 + t * 5, c2 = rockColor(q), e = k * (0.2 + (q % 3) * 0.07)
          h.solid.rock1.now(x + rx * Math.cos(a) * k * 1.25 - dx * k * 0.6, y + Math.sin(a) * k * 1.1, z + rz * Math.cos(a) * k * 1.25 - dz * k * 0.6, a, a * 2, q, e, e, e, c2[0], c2[1], c2[2])
        }
        for (let q = emitN(dt * 60 * h.amount); q > 0; q--) h.blobs.add(x - dx * k + S() * 0.4, y + S() * 0.4, z - dz * k + S() * 0.4, { pal: DIRT, lit: 1, r0: 0.28, r1: 0.75, life: 0.6, vx: S(), vy: 0.3, vz: S(), amp: 0.4, flow: 0.12, hold: 0.2 })
        if (emitN(dt * 26)) v.pebbles(x, y, z, 1, 2, 0.12, h.groundAt(x, z, y - 1))
        return true
      }
      case 'spikes': {
        const g = h.groundAt(x, z, y - 0.8)
        if (this.every(sh.id, moved, 0.62)) {
          const n = Math.round(age * 12)
          // the main tooth leans the way the crack runs, small ones stand beside it
          this.atk.stone(x + rx * S() * 0.35, g, z + rz * S() * 0.35, Math.atan2(-fx, -fz), 1.15 + (n % 3) * 0.18, 0.95, -0.4)
          for (const q of [-1, 1]) this.atk.stone(x + rx * q * (0.65 + R() * 0.45) - fx * 0.3, g, z + rz * q * (0.65 + R() * 0.45) - fz * 0.3, Math.atan2(-fx, -fz) + q * 0.5, 0.6 + R() * 0.35, 0.8, -0.3)
          h.decals.add(x, g, z, { tile: TILE.CRACK, r: 1.7, life: 7, color: [0.05, 0.035, 0.03], alpha: 0.95, glow: [0.4, 2, 0.25], glowLife: 0.9 })
          v.pebbles(x, g, z, 7, 5.5, 0.15)
          v.dust(x, g, z, 0.8, DIRT)
        }
        h.light(x, g + 0.8, z, 0x8cf05a, 26, 7)
        return true
      }
      case 'windblade': {
        const k = r * 2.6 * pop, tilt = 0.35 + ((sh.id % 3) - 1) * 0.55
        const c = AIR.mid
        for (let q = 0; q < 3; q++) {
          const s = k * (1 - q * 0.16), b = q * k * 0.32
          h.energy.crescent.along(x - dx * b, y - dy * b, z - dz * b, dx, dy, dz, tilt, s, s * (1 - q * 0.1), s * 1.3, c[0] * (1 - q * 0.2), c[1] * (1 - q * 0.12), c[2])
        }
        if (emitN(dt * 34)) v.swirl(x - dx * 0.6, y, z - dz * 0.6, 0.5 + R() * 0.8, AIR, 0.28, false, 0.07)
        if (emitN(dt * 12)) v.leaves(x, y, z, 1, 2.5)
        for (let q = emitN(dt * 40 * h.amount); q > 0; q--) h.cards.streak.add(x + rx * S() * k, y + S() * 0.4, z + rz * S() * k, { life: 0.18, w0: 0.05, w1: 0.01, h0: 1.3, h1: 0.7, a: AIR.core, b: AIR.edge, mode: MODE.ALONG, ax: dx, ay: dy, az: dz, add: 0.4 })
        h.light(x, y, z, AIR.light, 12, 6)
        return true
      }
      case 'giantfist': {
        if (pal.kind !== 'earth') return false
        // TITAN FISTS: a fist built out of boulders, knuckles first, and the arm of loose stones behind it
        const k = r * 1.05 * pop, yaw = Math.atan2(dx, dz)
        const put = (s: number, u: number, f: number, e: number, q: number): void => {
          const c = rockColor(sh.id * 3 + q)
          h.solid.rock0.now(x + rx * s * k + dx * f * k, y + u * k + dy * f * k, z + rz * s * k + dz * f * k, 0.3 * q, yaw + q * 0.4, 0.2 * q, e * k, e * k, e * k, c[0], c[1], c[2])
        }
        put(0, -0.05, 0, 1.05, 0)
        for (let q = 0; q < 4; q++) put(-0.72 + q * 0.48, 0.34 - Math.abs(q - 1.5) * 0.08, 0.82, 0.46, q + 1)
        for (let q = 0; q < 4; q++) put(-0.68 + q * 0.46, -0.3, 0.92, 0.38, q + 6)
        put(-0.95, -0.22, 0.45, 0.42, 11)
        for (let q = 0; q < 5; q++) put(Math.sin(t * 7 + q * 2) * 0.35, Math.cos(t * 6 + q * 2) * 0.3, -1.1 - q * 0.62, 0.62 - q * 0.09, q + 13)
        for (let q = emitN(dt * 50 * h.amount); q > 0; q--) h.blobs.add(x - dx * k * 1.4 + S() * k * 0.6, y + S() * k * 0.6, z - dz * k * 1.4 + S() * k * 0.6, { pal: DIRT, lit: 1, r0: 0.3, r1: 0.8, life: 0.6, vx: S(), vy: 0.3, vz: S(), amp: 0.4, flow: 0.12, hold: 0.2 })
        if (emitN(dt * 30)) v.pebbles(x - dx * k, y, z - dz * k, 1, 2.5, 0.12, h.groundAt(x, z, y - 1))
        // the green light of the earth between the stones
        h.light(x, y, z, 0x8cf05a, 30, 7)
        return true
      }
      case 'spear': {
        if (pal.kind !== 'lightning') return false
        // THUNDER SPEAR: a long needle of light, current runs down its shaft
        const w = r * 0.62 * pop, len = r * 5.4 * pop, c = pal.edge
        h.energy.spear.along(x, y, z, dx, dy, dz, t * 9, w * 1.5, len * 0.5, w * 1.5, c[0], c[1], c[2])
        h.energy.spear.along(x - dx * len * 0.3, y - dy * len * 0.3, z - dz * len * 0.3, dx, dy, dz, -t * 7, w * 0.7, len, w * 0.7, pal.core[0], pal.core[1], pal.core[2])
        for (let q = 0; q < 2; q++) if (emitN(dt * 55)) {
          const a = R() * len, b = a - 0.9 - R() * 0.9
          v.bolt(x - dx * a + S() * 0.35, y - dy * a + S() * 0.35, z - dz * a + S() * 0.35, x - dx * b + S() * 0.5, y - dy * b + S() * 0.5, z - dz * b + S() * 0.5, pal, 0.03, 0.1)
        }
        h.cards.star.now(x + dx * r, y + dy * r, z + dz * r, r * 4.5, r * 4.5, MODE.FACE, 0, 1, 0, t * 12, 0.2, sh.id, pal.core, pal.edge, 0.7, 0.9)
        h.light(x, y, z, pal.light, 40, 10)
        return true
      }
      default:
        void pal
        return false
    }
  }

  /** True once for every `step` metres of flight. */
  private every(id: number, moved: number, step: number): boolean {
    const a = (this.acc.get(id) ?? step) + moved
    this.acc.set(id, a >= step ? a - step : a)
    if (this.acc.size > 60) this.acc.clear()
    return a >= step
  }

  /** The shot is gone. */
  end(shape: string, x: number, y: number, z: number, pal: Pal): boolean {
    const h = this.h, v = this.v
    const g = h.groundAt(x, z, y - 0.8)
    if (shape === 'firebird') v.fireBlast(x, y, z, 0.9)
    else if (shape === 'icelance') {
      v.shards(x, y, z, 12, 5, 0.26, g)
      v.hit(x, y, z, 0.45, pal)
    } else if (shape === 'wave') {
      for (let k = -1; k <= 1; k++) v.splash(x + k * 1.5, g, z + k * 0.4, 1.7)
    } else if (shape === 'spikes') v.slam(x, g, z, 1.4, undefined)
    else if (shape === 'windblade') v.windBurst(x, y, z, 1.1)
    else return false
    return true
  }
}
const LINE = new Float32Array(12 * 3)
