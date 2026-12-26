// What two elements leave behind when strong attacks meet and blow up (event 'mix' with a >= OUT, rules: src/sim/abilities/outcome.ts).
// Each pair has its own picture: steam, lava rain, a whirl of fire, a thunderstorm ... It starts with the explosion and stays 1 to 3 s.
import { TILE } from './noise'
import { MODE } from './cards'
import type { Hub } from './hub'
import { rockColor, type Vfx } from '../vfx'
import { DUST, FIRE, ICE, LIGHTNING, SHADOW, SMOKE, STEAM, WATER, type Pal, type RGB } from './palette'
import { FUNNEL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const MUD: Pal = { kind: 'earth', core: [0.42, 0.29, 0.17], mid: [0.3, 0.19, 0.1], edge: [0.17, 0.1, 0.05], light: 0x7a5a3c }
const LAVA: Pal = { kind: 'fire', core: [1.7, 1.15, 0.35], mid: [1.35, 0.45, 0.06], edge: [0.5, 0.06, 0.02], light: 0xff7a28 }
const COLD: Pal = { kind: 'fire', core: [1.0, 0.75, 1.6], mid: [0.55, 0.2, 1.35], edge: [0.16, 0.03, 0.5], light: 0x9a5aff }
const PLASMA: Pal = { kind: 'energy', core: [2.2, 1.9, 2.1], mid: [1.7, 0.6, 1.2], edge: [0.9, 0.12, 0.6], light: 0xff8ad0 }
const INK: Pal = { kind: 'shadow', core: [0.2, 0.17, 0.34], mid: [0.1, 0.08, 0.2], edge: [0.05, 0.04, 0.11], light: 0x000000 }
const SAND: Pal = { kind: 'earth', core: [0.95, 0.8, 0.55], mid: [0.78, 0.62, 0.4], edge: [0.56, 0.42, 0.28], light: 0xffffff }
const NIGHT: Pal = { kind: 'air', core: [0.7, 0.55, 0.95], mid: [0.36, 0.22, 0.62], edge: [0.16, 0.08, 0.32], light: 0xb060ff }
const DARKC: RGB = [0.04, 0.02, 0.06]

/** One that goes on for a while. */
type Stay = { p: number; q: number; x: number; y: number; z: number; g: number; r: number; t: number; life: number; low: boolean; seed: number }

export class OutcomeFx {
  private stay: Stay[] = []
  constructor(private h: Hub, private v: Vfx) {}

  /** size: 0 small shots, 1 strong ones, 2 supers or dragons */
  start(p: number, q: number, x: number, y: number, z: number, size: number): void {
    const h = this.h, v = this.v, r = size === 2 ? 5.4 : size === 1 ? 3.4 : 1.6
    const gr = h.groundAt(x, z, y - 0.6), low = y - gr < r * 1.8 && !h.air(x, y - r * 0.5, z), g = low ? gr : y - r
    if (size > 0) {
      if (this.stay.length > 5) this.stay.shift()
      this.stay.push({ p, q, x, y, z, g, r, t: 0, life: size === 2 ? 3.2 : 2, low, seed: R() * 9 })
    }
    const is = (a: number, b: number): boolean => p === a && q === b
    if (is(1, 2) || is(2, 5)) this.steam(x, y, z, r, 1)
    if (is(2, 5)) {
      for (let k = 0; k < 6 + size * 4; k++) this.arc(x, y, z, r * 1.3, g, low)
      if (low) h.decals.add(x, g, z, { tile: TILE.WET, r: r * 1.5, life: 6, color: [0.03, 0.06, 0.1], alpha: 0.6, glow: LIGHTNING.edge, glowLife: 2 })
    } else if (is(1, 2)) {
      if (low) h.decals.add(x, g, z, { tile: TILE.WET, r: r * 1.4, life: 7, color: [0.03, 0.05, 0.08], alpha: 0.55 })
    } else if (is(1, 3)) {
      // lava rain
      for (let k = this.n(14 + r * 8); k > 0; k--) {
        const a = R() * 6.283, sp = 3 + R() * r * 2.2
        h.blobs.add(x, y, z, { pal: LAVA, r0: 0.12 + R() * 0.05 * r, r1: 0.06, life: 1 + R() * 0.7, vx: Math.cos(a) * sp, vy: 5 + R() * 3 * Math.sqrt(r), vz: Math.sin(a) * sp, g: 15, stretch: 0.8, heat: 0.12, hold: 0.8 })
      }
      for (let k = 0; k < 8 + r * 3; k++) h.bit(k % 2 ? 'rock0' : 'rock1', x, y, z, S() * r * 2.2, 4 + R() * 7, S() * r * 2.2, 0.16 + R() * 0.07 * r, 3, [-0.9, 0.16, 0.05], g)
      if (low) h.decals.add(x, g, z, { tile: TILE.SCORCH, r: r * 1.2, life: 9, color: [0.012, 0.009, 0.012], alpha: 0.95, glow: LAVA.mid, glowLife: 4 })
    } else if (is(1, 4)) for (let k = 0; k < 3 + size; k++) v.swirl(x, y - r * 0.4 + k * r * 0.25, z, r * (0.5 + k * 0.15), FIRE, 0.6, true, 0.2)
    else if (is(1, 5)) {
      v.energyBlast(x, y, z, r * 1.15, PLASMA)
      for (let k = 0; k < 5 + size * 4; k++) this.arc(x, y, z, r * 1.6, g, low)
    } else if (is(1, 6)) for (let k = this.n(16 + r * 8); k > 0; k--) h.blobs.add(x + S() * r * 0.3, y + S() * r * 0.3, z + S() * r * 0.3, { pal: COLD, r0: 0.2 + r * 0.05, r1: 0.05, life: 0.7 + R() * 0.6, vx: S() * r * 1.8, vy: S() * r + 1, vz: S() * r * 1.8, drag: 2.4, g: -2, stretch: 0.9, amp: 0.5, flow: 1.5 })
    else if (is(2, 3)) {
      for (let k = this.n(22 + r * 10); k > 0; k--) h.blobs.add(x + S() * 0.6, y + S() * 0.4, z + S() * 0.6, { pal: MUD, r0: 0.14 + R() * 0.07 * r, r1: 0.08, life: 0.9 + R() * 0.6, vx: S() * r * 2.4, vy: 3 + R() * 7, vz: S() * r * 2.4, g: 15, stretch: 0.7, hold: 0.8, amp: 0.3 })
      v.pebbles(x, y, z, 12, 6, 0.16, g)
      if (low) h.decals.add(x, g, z, { tile: TILE.WET, r: r * 1.5, life: 8, color: [0.1, 0.06, 0.03], alpha: 0.85 })
    } else if (is(2, 4)) {
      for (let k = this.n(20 + r * 9); k > 0; k--) h.bit(k % 2 ? 'crystal0' : 'crystal1', x + S() * r * 0.4, y + S() * r * 0.3, z + S() * r * 0.4, S() * r * 2.4, 2 + R() * 6, S() * r * 2.4, 0.1 + R() * 0.03 * r, 1.6, [1, 1, 1], g)
      if (low) h.decals.add(x, g, z, { tile: TILE.FROST, r: r * 1.5, life: 6, color: [0.75, 0.92, 1], alpha: 0.85 })
    } else if (is(2, 6)) this.cloud(x, y, z, r * 1.1, INK, 1.4, 0.3)
    else if (is(3, 4)) this.cloud(x, y, z, r * 1.25, SAND, 1.2, 0.4)
    else if (is(3, 5)) {
      for (let k = 0; k < 14 + r * 5; k++) {
        const a = R() * 6.283, e = R() * 1.2 - 0.2, sp = r * (3 + R() * 3)
        h.bit('spire', x, y, z, Math.cos(a) * sp, 2 + e * 6, Math.sin(a) * sp, 0.12 + R() * 0.05 * r, 1.8, rockColor(k), g)
        if (k % 3 === 0) v.bolt(x, y, z, x + Math.cos(a) * r * 1.6, y + e * r, z + Math.sin(a) * r * 1.6, LIGHTNING, 0.05 + r * 0.01, 0.18)
      }
      v.sparks(x, y, z, 30, r * 3.5, LIGHTNING)
    } else if (is(5, 6)) {
      // the light goes out, then everything is white for a moment
      h.cards.star.add(x, y, z, { life: 0.34, w0: r * 5, w1: r * 1.2, a: DARKC, b: SHADOW.edge, rot: R() * 6, add: 0, alpha: 0.95 })
      h.cards.star.add(x, y, z, { life: 0.2, delay: 0.3, w0: r, w1: r * 5, a: [2.4, 2.3, 2], b: SHADOW.mid, rot: R() * 6, add: 0.5 })
      h.cards.ring.add(x, y, z, { life: 0.5, delay: 0.3, w0: r * 0.5, w1: r * 5, a: LIGHTNING.core, b: SHADOW.mid, add: 0.5 })
      v.wisps(x, y, z, 30, 4)
      for (let k = 0; k < 6; k++) this.arc(x, y, z, r * 1.8, g, low)
    }
  }

  private n(k: number): number {
    return Math.max(1, Math.round(k * this.h.amount))
  }
  private arc(x: number, y: number, z: number, r: number, g: number, low: boolean): void {
    const a = R() * 6.283, d = r * (0.6 + R() * 0.6)
    this.v.bolt(x + S() * 0.4, y + S() * 0.4, z + S() * 0.4, x + Math.cos(a) * d, low ? g + R() * 0.6 : y + S() * d * 0.7, z + Math.sin(a) * d, LIGHTNING, 0.05 + r * 0.008, 0.12 + R() * 0.12)
  }
  /** Lit clouds that roll outward and climb. */
  private cloud(x: number, y: number, z: number, r: number, pal: Pal, life: number, up: number): void {
    for (let k = this.n(16 + r * 9); k > 0; k--) {
      const a = R() * 6.283, sp = r * (0.5 + R() * 1.5)
      this.h.blobs.add(x + Math.cos(a) * r * 0.2, y + S() * r * 0.25, z + Math.sin(a) * r * 0.2, { pal, lit: 1, r0: r * 0.12, r1: r * (0.3 + R() * 0.2), life: life * (0.7 + R() * 0.8), delay: R() * 0.12, vx: Math.cos(a) * sp, vy: r * up * (0.4 + R()), vz: Math.sin(a) * sp, drag: 2, g: -0.5, amp: 0.5, flow: 0.18, hold: 0.4 })
    }
  }
  private steam(x: number, y: number, z: number, r: number, k: number): void {
    const h = this.h
    h.cards.star.add(x, y, z, { life: 0.12, w0: r * 1.2, w1: r * 2.2, a: [1.7, 1.7, 1.7], b: STEAM.mid, rot: R() * 6, add: 0.2 })
    for (let i = 0; i < 2; i++) h.cards.ring.add(x, y, z, { life: 0.45 + i * 0.14, w0: r * 0.4, w1: r * (3 + i), a: STEAM.core, b: STEAM.edge, add: 0.15, alpha: 0.7 })
    this.cloud(x, y, z, r * 1.35 * k, STEAM, 2.1, 0.7)
    for (let i = this.n(10 + r * 5); i > 0; i--) h.blobs.add(x, y, z, { pal: i % 2 ? WATER : ICE, r0: 0.1 + R() * 0.04 * r, r1: 0.03, life: 0.6 + R() * 0.4, vx: S() * r * 3, vy: 2 + R() * 6, vz: S() * r * 3, g: 13, stretch: 0.8 })
  }

  update(dt: number): void {
    const h = this.h, v = this.v
    for (let i = this.stay.length - 1; i >= 0; i--) {
      const s = this.stay[i]!
      s.t += dt
      if (s.t >= s.life) {
        this.stay.splice(i, 1)
        continue
      }
      const u = s.t / s.life, on = 1 - u, { p, q, x, y, z, g, r } = s
      const is = (a: number, b: number): boolean => p === a && q === b
      const spot = (): [number, number, number] => {
        const a = R() * 6.283, d = Math.sqrt(R()) * r * 1.3, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
        return [px, s.low ? h.groundAt(px, pz, g) : y + S() * r * 0.4, pz]
      }
      if (is(1, 2) || is(2, 5)) for (let k = emitN(dt * 40 * on * h.amount); k > 0; k--) {
        const [a, b, c] = spot()
        h.blobs.add(a, b + 0.3 + R() * r * 0.3, c, { pal: STEAM, lit: 1, r0: 0.3 + r * 0.07, r1: 0.7 + r * (0.2 + R() * 0.14), life: 1.2 + R() * 0.9, vx: S() * 0.9, vy: 1.4 + R() * 1.6, vz: S() * 0.9, drag: 0.7, amp: 0.5, flow: 0.18, hold: 0.4 })
      }
      if (is(2, 5) && emitN(dt * 14 * on)) {
        const a = spot(), b = spot()
        v.bolt(a[0], a[1] + 0.1, a[2], b[0], b[1] + 0.1, b[2], LIGHTNING, 0.05, 0.1)
        h.flash(a[0], a[1] + 0.5, a[2], LIGHTNING.light, 24, 7, 0.1)
      } else if (is(1, 5) && emitN(dt * 9 * on)) this.arc(x, y, z, r * 1.5, g, s.low)
      else if (is(1, 6)) for (let k = 0; k < 7; k++) {
        const a = k * 0.898 + s.seed, d = r * (0.35 + 0.5 * ((k * 0.37) % 1)), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, w = (0.35 + r * 0.12) * on
        if (s.low) h.cards.flame.now(px, h.groundAt(px, pz, g) - 0.05, pz, w, w * 1.9, MODE.UP, 0, 1, 0, 0, u * 0.5, s.seed + k, COLD.core, COLD.edge, 0, 1)
      }
      else if (is(2, 4)) for (let k = emitN(dt * 60 * on * h.amount); k > 0; k--) h.cards.streak.add(x + S() * r * 1.4, y + 2 + R() * 3, z + S() * r * 1.4, { life: 0.5, w0: 0.035, w1: 0.02, h0: 0.5, h1: 0.6, a: ICE.core, b: ICE.mid, mode: MODE.ALONG, vx: S(), vy: -9, vz: S(), follow: true, add: 0.3 })
      else if (is(2, 6)) {
        for (let k = emitN(dt * 14 * on * h.amount); k > 0; k--) {
          const [a, b, c] = spot()
          h.blobs.add(a, b + 0.4, c, { pal: INK, lit: 1, r0: 0.3, r1: 0.8 + r * 0.12, life: 1.1, vx: S() * 0.8, vy: 0.4, vz: S() * 0.8, amp: 0.5, flow: 0.25, hold: 0.4 })
        }
      } else if (is(3, 4)) for (let k = emitN(dt * 20 * on * h.amount); k > 0; k--) {
        const a = R() * 6.283, d = r * (0.6 + R() * 0.6)
        h.blobs.add(x + Math.cos(a) * d, g + 0.3 + R() * r * 0.8, z + Math.sin(a) * d, { pal: k % 3 ? SAND : DUST, lit: 1, r0: 0.25, r1: 0.7 + R() * 0.5, life: 0.8, vx: -Math.sin(a) * 8, vy: 0.8, vz: Math.cos(a) * 8, drag: 1, amp: 0.45, flow: 0.2, hold: 0.3 })
      }
      else if (is(4, 5)) {
        // a cloud over the place, and lightning out of it
        const cy = y + r * 1.3 + 1.5
        for (let k = 0; k < 7; k++) {
          const a = k * 0.898 + s.seed + s.t * 0.4, d = r * 0.7 * ((k * 0.37) % 1), w = r * (0.34 + 0.1 * Math.sin(k * 3)) * Math.min(1, s.t * 5) * Math.min(1, on * 3)
          h.blobs.now(x + Math.cos(a) * d, cy + Math.sin(k * 2) * 0.3, z + Math.sin(a) * d, w, SMOKE, s.seed + k, 0.4, 0.3, 0, 0, 1, 0, 0, 0, 0, 1)
        }
        if (emitN(dt * 8 * on)) {
          const [a, b, c] = spot()
          v.bolt(x + S() * r * 0.5, cy, z + S() * r * 0.5, a, b + 0.05, c, LIGHTNING, 0.12, 0.14)
          v.sparks(a, b + 0.1, c, 8, 5, LIGHTNING)
          h.flash(a, b + 1, c, LIGHTNING.light, 70, 14, 0.14)
        }
      } else if (is(4, 6)) {
        h.funnels.now(FUNNEL.TORNADO, x, g, z, r * 0.9, r * 1.7, NIGHT, s.seed, 0.7 * Math.min(1, on * 2), 1.4, 1.4, 0.1, u)
        if (emitN(dt * 14)) v.wisps(x + S() * r, g + 0.3, z + S() * r, 2, 3)
      } else if (is(3, 6)) for (let k = 0; k < 14; k++) {
        // stones hang in the air and are drawn to the middle
        const a = k * 2.4 + s.seed + s.t * (0.8 + (k % 3) * 0.3), d = r * (0.4 + ((k * 0.61) % 1) * 0.8) * (1 - u * u), w = (0.14 + ((k * 0.37) % 1) * 0.22) * Math.min(1, on * 4)
        h.solid[k % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * d, y - r * 0.3 + ((k * 0.29) % 1) * r * 0.9 + Math.sin(s.t * 2 + k) * 0.15, z + Math.sin(a) * d, a, k, s.t + k, w, w, w, ...rockColor(k))
      }
      else if (is(1, 3) && s.low && emitN(dt * 8 * on)) {
        const [a, b, c] = spot()
        v.embers(a, b + 0.2, c, 3, 3)
        if (R() < 0.4) v.smoke(a, b + 0.3, c, 0.5)
      }
      if (is(2, 3) && emitN(dt * 5 * on) && s.low) {
        const [a, b, c] = spot()
        h.blobs.add(a, b + 0.05, c, { pal: MUD, r0: 0.05, r1: 0.22, life: 0.35, vy: 0.4 })
      }
    }
  }
}
