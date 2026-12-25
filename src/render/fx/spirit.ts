// The end and the way back of a fighter. Knocked out: his body turns into his element, piece by piece (the holes in the body come
// from actor-look.ts, `gone`), and the element flies away. Back: the element runs in from all sides high in the air, becomes one
// ball, he takes shape inside it, and he dives down like a comet. A mark on the ground shows where he will land.
import type { Hub } from './hub'
import type { Vfx } from '../vfx'
import { MODE } from './cards'
import { FUNNEL, SHELL } from './volumes'
import { AIR, DIRT, DUST, FIRE, STORM, WATER, type Pal } from './palette'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x) + (R() < x % 1 ? 1 : 0)
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (a: number, b: number, x: number): number => {
  const k = clamp01((x - a) / (b - a))
  return k * k * (3 - 2 * k)
}
/** the streams of fire: yellow inside, red outside, no white */
const BLAZE: Pal = { ...FIRE, core: [1.2, 0.12, -1.25], mid: [1, 0.2, 0.01], edge: [0.8, 0.06, 0.01] } // the strip shader adds white to the core: this takes it out again
const LINE = new Float32Array(48)
export type P3 = { x: number; y: number; z: number }

export class Spirit {
  constructor(private readonly h: Hub, private readonly v: Vfx) {}

  /** Every frame while the body goes. k: 0..1 how much is gone. at: any place on the body (a new one with every call). */
  melt(pal: Pal, k: number, at: () => P3, dt: number): void {
    const h = this.h, v = this.v
    const live = Math.sin(clamp01(k * 0.92 + 0.08) * Math.PI) ** 0.6 * h.amount
    const p = at()
    h.light(p.x, p.y + 0.3, p.z, pal.light, 26 * live, 6)
    switch (pal.kind) {
      case 'fire':
        for (let n = emitN(dt * 85 * live); n > 0; n--) {
          const q = at()
          h.blobs.add(q.x, q.y, q.z, { pal: FIRE, r0: 0.17 + R() * 0.14, r1: 0.03, life: 0.42 + R() * 0.3, vx: S() * 0.5, vy: 1.3 + R() * 1.6, vz: S() * 0.5, g: -3, amp: 0.5, flow: 1.7 })
        }
        for (let n = emitN(dt * 130 * live); n > 0; n--) {
          const q = at()
          v.embers(q.x, q.y, q.z, 2, 3.4, 0.5)
        }
        if (emitN(dt * 9 * live)) v.smoke(p.x, p.y + 0.3, p.z, 0.4)
        break
      case 'water':
        for (let n = emitN(dt * 170 * live); n > 0; n--) {
          const q = at(), w = 0.1 + R() * 0.13
          h.cards.dot.add(q.x, q.y, q.z, { life: 0.55 + R() * 0.4, w0: w, w1: w * 0.4, a: WATER.core, b: WATER.edge, vx: S() * 1.3, vy: 0.8 + R() * 1.6, vz: S() * 1.3, g: 7, drag: 0.5, add: 0.2 })
        }
        for (let n = emitN(dt * 60 * live); n > 0; n--) {
          const q = at()
          h.blobs.add(q.x, q.y, q.z, { pal: WATER, r0: 0.17 + R() * 0.13, r1: 0.03, life: 0.5 + R() * 0.3, vx: S() * 0.5, vy: -0.2, vz: S() * 0.5, g: 5, amp: 0.35, flow: 0.9 })
        }
        if (emitN(dt * 8 * live)) v.steam(p.x, p.y, p.z, 0.5)
        break
      case 'earth':
        for (let n = emitN(dt * 75 * live); n > 0; n--) {
          const q = at()
          v.pebbles(q.x, q.y, q.z, 1, 1.4, 0.09 + R() * 0.12, h.groundAt(q.x, q.z, q.y))
        }
        for (let n = emitN(dt * 80 * live); n > 0; n--) {
          const q = at(), w = 0.08 + R() * 0.1
          h.cards.dot.add(q.x, q.y, q.z, { life: 0.6 + R() * 0.5, w0: w, w1: w * 0.5, a: DUST.mid, b: DIRT.mid, vx: S() * 0.6, vy: 0.2 + R() * 0.7, vz: S() * 0.6, g: 3, add: 0 })
        }
        for (let n = emitN(dt * 18 * live); n > 0; n--) {
          const q = at()
          v.puff(q.x, q.y, q.z, S() * 0.7, S() * 0.7, 0.24, DUST)
        }
        break
      case 'lightning':
        // he comes apart into arcs
        for (let n = emitN(dt * 34 * live); n > 0; n--) {
          const q = at(), w = at()
          v.bolt(q.x, q.y, q.z, w.x + S() * 0.5, w.y + S() * 0.5, w.z + S() * 0.5, pal, 0.04, 0.1)
        }
        for (let n = emitN(dt * 60 * live); n > 0; n--) {
          const q = at()
          v.sparks(q.x, q.y, q.z, 2, 3, pal)
        }
        if (emitN(dt * 8 * live)) v.bolt(p.x, p.y, p.z, p.x + S() * 1.5, p.y + 4 + R() * 4, p.z + S() * 1.5, pal, 0.08, 0.14)
        break
      case 'shadow':
        // she sinks away: smoke of the night and rose points
        for (let n = emitN(dt * 80 * live); n > 0; n--) {
          const q = at()
          h.blobs.add(q.x, q.y, q.z, { pal, r0: 0.17 + R() * 0.13, r1: 0.03, life: 0.45 + R() * 0.35, vx: S() * 0.7, vy: 0.5 + R() * 1.1, vz: S() * 0.7, g: -1.2, amp: 0.55, flow: 1.3 })
        }
        for (let n = emitN(dt * 40 * live); n > 0; n--) {
          const q = at()
          v.wisps(q.x, q.y, q.z, 3, 1.6)
        }
        break
      default: // air
        for (let n = emitN(dt * 26 * live); n > 0; n--) {
          const q = at()
          v.swirl(q.x, q.y + R() * 0.5, q.z, 0.45 + R() * 0.7, AIR, 0.4, true, 0.09)
        }
        for (let n = emitN(dt * 110 * live); n > 0; n--) {
          const q = at(), a = R() * 6.283
          h.cards.streak.add(q.x, q.y, q.z, { life: 0.4 + R() * 0.3, w0: 0.09, w1: 0.02, h0: 0.4, h1: 1.1, a: AIR.core, b: AIR.edge, mode: MODE.ALONG, vx: Math.cos(a) * 2.4, vy: 1.6 + R() * 2.6, vz: Math.sin(a) * 2.4, follow: true, add: 0.35 })
        }
        if (emitN(dt * 34 * live)) v.leaves(p.x, p.y, p.z, 2, 3)
    }
  }

  /** The last piece goes. */
  gone(pal: Pal, x: number, y: number, z: number): void {
    const v = this.v, h = this.h
    if (pal.kind === 'fire') {
      v.embers(x, y + 0.4, z, 34, 5, 1.4)
      for (let n = 0; n < 7; n++) h.blobs.add(x + S() * 0.4, y + 0.3, z + S() * 0.4, { pal: FIRE, r0: 0.34 + R() * 0.16, r1: 0.05, life: 0.5 + R() * 0.3, vx: S(), vy: 2 + R() * 2.4, vz: S(), g: -2, amp: 0.55, flow: 1.8 })
    } else if (pal.kind === 'water') v.splash(x, y, z, 0.9)
    else if (pal.kind === 'earth') {
      v.dust(x, y, z, 0.8)
      v.pebbles(x, y + 0.2, z, 12, 1.8, 0.1, h.groundAt(x, z, y))
    } else if (pal.kind === 'lightning') {
      v.bolt(x, y, z, x + S() * 2, y + 14, z + S() * 2, pal, 0.2, 0.22)
      v.pieces(x, y + 0.5, z, 1, pal)
    } else if (pal.kind === 'shadow') v.wisps(x, y + 0.3, z, 26, 2.4)
    else {
      v.windBurst(x, y + 0.2, z, 0.9)
      v.leaves(x, y + 0.3, z, 8, 4)
    }
    h.flash(x, y + 0.6, z, pal.light, 40, 7, 0.3)
  }

  /** Every frame while he takes shape. (x, y, z): his feet. k: 0..1. to: the place where he will land. */
  form(pal: Pal, k: number, x: number, y: number, z: number, to: P3, seed: number, dt: number): void {
    const h = this.h, v = this.v, t = h.time, cy = y + 1
    const ball = smooth(0.06, 0.62, k) * (1 - 0.3 * smooth(0.72, 1, k)) * 1.45
    const run = 1 - smooth(0.7, 0.95, k)
    // long streams of the element, from far away into the middle
    for (let n = 0; n < 9; n++) {
      const go = (k * (1.7 + (n % 3) * 0.3) + n * 0.37) % 1
      const far = 7 + (n % 4) * 2.2, a0 = seed + n * 2.4, tilt = Math.sin(n * 1.9) * 0.9
      for (let i = 0; i < 16; i++) {
        const q = clamp01(go * 1.5 - 0.5 + (i / 15) * 0.5), d = far * (1 - q) ** 1.5 + 0.2, a = a0 + q * 3.4
        LINE[i * 3] = x + Math.cos(a) * d
        LINE[i * 3 + 1] = cy + tilt * d * 0.6 + Math.sin(q * 5 + n) * 0.25
        LINE[i * 3 + 2] = z + Math.sin(a) * d
      }
      h.strips.lineNow(LINE, 16, 0.3 + 0.12 * (n % 3), pal.kind === 'fire' ? BLAZE : pal, seed + n, pal.kind === 'water' ? 2 : 1, pal.kind === 'fire' || pal.kind === 'earth' ? 0.04 : 0.3, Math.sin(Math.min(1, go * 1.06) * 3.1416) * run, 0.4)
    }
    for (let n = emitN(dt * 120 * run * h.amount); n > 0; n--) {
      const a = R() * 6.283, e = S() * 1.2, r = 3 + R() * 5, life = 0.3 + R() * 0.2, c = Math.cos(e)
      const dx = Math.cos(a) * c, dy = Math.sin(e), dz = Math.sin(a) * c
      h.cards.streak.add(x + dx * r, cy + dy * r, z + dz * r, { life, w0: 0.1, w1: 0.03, h0: 0.7, h1: 1.7, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: -dx, ay: -dy, az: -dz, vx: (-dx * r) / life, vy: (-dy * r) / life, vz: (-dz * r) / life, add: 0.45 })
    }
    if (ball > 0.05) switch (pal.kind) {
      case 'fire':
        h.blobs.now(x, cy, z, ball * 0.8, FIRE, seed, 0.5, 1.8, 0.24, 0, 1, 0, 0.6, 0, 0.1 + 0.62 * smooth(0.62, 1, k))
        h.blobs.now(x, cy + 0.15, z, ball, FIRE, seed + 3, 0.6, 1.7, -0.1, 0, 1, 0, 1.1, 0.2, 0.4 + 0.4 * smooth(0.62, 1, k))
        for (let n = 0; n < 10; n++) {
          const a = n * 0.628 + t * 3.1, r = ball * (0.75 + 0.2 * Math.sin(t * 7 + n))
          h.cards.flame.now(x + Math.cos(a) * r, cy - 0.7 * ball + ((n * 0.37) % 1) * ball, z + Math.sin(a) * r, 0.8 * ball, 1.7 * ball, MODE.UP, 0, 1, 0, Math.sin(t * 6 + n) * 0.2, 0.1, n, FIRE.core, FIRE.edge, 0, 1)
        }
        if (emitN(dt * 60)) v.embers(x + S() * ball, cy, z + S() * ball, 2, 3)
        break
      case 'water':
        h.blobs.now(x, cy, z, ball * 0.85, WATER, seed, 0.3, 1.3, 0.06, 0, 1, 0, 0, 0, 0.7 * smooth(0.6, 1, k))
        for (let b = 0; b < 3; b++) h.tubes.now((q, o) => {
          const a = q * 5.6 + t * (6 + b) * (b % 2 ? -1 : 1) + b * 2.1, r = ball * (1.25 + b * 0.22)
          o.set(x + Math.cos(a) * r, cy + Math.sin(a + b * 2) * r * (0.5 - b * 0.35), z + Math.sin(a) * r)
        }, q => (0.05 + 0.035 * ball) * Math.sin(Math.min(1, q * 1.02) * 3.1416) ** 0.6 + 0.004, WATER.mid)
        for (let n = emitN(dt * 70 * h.amount); n > 0; n--) h.cards.dot.add(x + S() * ball, cy + S() * ball, z + S() * ball, { life: 0.6, w0: 0.1, w1: 0.03, a: WATER.core, b: WATER.edge, vx: S() * 2, vy: R() * 2, vz: S() * 2, g: 6, add: 0.2 })
        break
      case 'earth': {
        // stones fly in from all sides, close into a shell around him, and jump off at the end
        const open = smooth(0.72, 1, k)
        for (let n = 0; n < 46; n++) {
          const e = Math.asin(((n + 0.5) / 46) * 2 - 1), a = n * 2.39996 + t * 0.7, own = ((n * 0.618) % 1) * 0.42
          const in1 = smooth(own, own + 0.26, k)
          if (in1 <= 0) continue
          const r = 1.05 + (1 - in1) * 8 + open * (1.6 + (n % 5) * 0.5), s = (0.3 + ((n * 0.71) % 1) * 0.24) * (0.35 + 0.65 * in1) * (1 - open * 0.75)
          const c = 0.62 + ((n * 0.37) % 1) * 0.5
          h.solid[n % 3 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * Math.cos(e) * r, cy + Math.sin(e) * r * 1.1, z + Math.sin(a) * Math.cos(e) * r, n + t * (1 - in1) * 6, n * 1.7, n, s, s, s, 0.86 * c, 0.68 * c, 0.5 * c)
        }
        if (emitN(dt * 26)) v.puff(x + S() * ball, cy + S(), z + S() * ball, S(), S(), 0.3, DIRT)
        break
      }
      case 'lightning':
      case 'shadow': {
        const dark = pal.kind === 'shadow'
        h.blobs.now(x, cy, z, ball * 0.75, pal, seed, dark ? 0.5 : 0.22, 1.7, dark ? 0.05 : 0.2, 0, 1, 0, dark ? 0.5 : 0, 0.05, 0.1 + 0.6 * smooth(0.62, 1, k))
        for (const q of [0.4, -0.6]) h.cards.ring.now(x, cy, z, ball * 3.1, ball * 3.1, MODE.FLAT, Math.sin(t * 5) * q, 1, Math.cos(t * 5) * q, t * 4, 0.5, seed + q, pal.core, pal.edge, 0.6, 0.85)
        if (dark) {
          if (emitN(dt * 50)) v.wisps(x + S() * ball, cy + S() * ball, z + S() * ball, 3, 1.5)
        } else for (let n = emitN(dt * 46); n > 0; n--) {
          const a = R() * 6.283, e = S(), r = ball * (1.3 + R())
          v.bolt(x + Math.cos(a) * 0.3 * ball, cy, z + Math.sin(a) * 0.3 * ball, x + Math.cos(a) * r, cy + e * r, z + Math.sin(a) * r, pal, 0.05, 0.09)
        }
        break
      }
      default:
        h.shells.now(SHELL.WIND, x, cy, z, ball * 1.15, AIR, 0.95 * (1 - smooth(0.75, 1, k) * 0.6), 0, seed)
        h.funnels.now(FUNNEL.TORNADO, x, cy - 1.7 * ball, z, 0.95 * ball, 3.4 * ball, STORM, seed, 0.6 * (1 - smooth(0.7, 1, k)), 2, 1.4, 0.2, 0.1)
        if (emitN(dt * 30)) v.swirl(x, cy + S() * ball, z, ball * (1.1 + R() * 0.6), AIR, 0.3, true, 0.09)
        if (emitN(dt * 40)) v.leaves(x + S() * ball, cy, z + S() * ball, 1, 4)
    }
    h.cards.glow.now(x, cy, z, 3.4 * ball + 0.2, 3.4 * ball + 0.2, MODE.FACE, 0, 1, 0, 0, 0.1, seed, pal.mid, pal.edge, 0.8, 0.32)
    h.light(x, cy, z, pal.light, 30 + 90 * ball, 22)
    this.mark(pal, k, to)
  }

  /** The place where he comes down: a ring that closes. */
  private mark(pal: Pal, k: number, to: P3): void {
    const h = this.h, r = 6.4 - 3.6 * k, a = smooth(0.15, 0.4, k) * 0.7
    if (a <= 0) return
    const y = (h.floorUnder(to.x, to.y + 0.5, to.z) ?? to.y) + 0.09
    h.cards.ring.now(to.x, y, to.z, r, r, MODE.FLAT, 0, 1, 0, 0, 0.45, 0, pal.core, pal.edge, 0.5, a)
    h.light(to.x, y + 1, to.z, pal.light, 20 * k, 7)
  }

  /** He is whole: the ball bursts open and he goes. */
  burst(pal: Pal, x: number, y: number, z: number): void {
    const v = this.v, h = this.h, cy = y + 1
    if (pal.kind === 'fire') {
      v.fireBlast(x, cy, z, 1.7)
      v.embers(x, cy, z, 40, 4, 3)
    } else if (pal.kind === 'water') v.ballBurst(x, cy, z, 1.7, WATER, false)
    else if (pal.kind === 'earth') {
      v.pebbles(x, cy, z, 22, 7, 0.17, h.groundAt(x, z, y))
      v.dust(x, cy, z, 1.6, DIRT)
    } else if (pal.kind === 'lightning' || pal.kind === 'shadow') v.energyBlast(x, cy, z, 2.2, pal)
    else {
      v.windBurst(x, cy, z, 2)
      v.leaves(x, cy, z, 16, 7)
    }
    v.shell(x, cy, z, 2.6, pal, 0.35)
    h.flash(x, cy, z, pal.light, 150, 24, 0.4)
  }

  private n = 0
  /** Every frame of the dive: a comet of his element. (dx, dy, dz): the way he goes. */
  comet(pal: Pal, x: number, y: number, z: number, dx: number, dy: number, dz: number, dt: number): void {
    const h = this.h, v = this.v, s = (this.n += dt) * 0.7
    const cy = y + 0.8
    if (pal.kind === 'fire') for (let k = 0; k < 6; k++) h.blobs.now(x - dx * k * 0.75, cy - dy * k * 0.75, z - dz * k * 0.75, 0.75 - k * 0.08, FIRE, s + k, 0.5, 1.8, 0.2 - k * 0.06, -dx, -dy, -dz, 1.7, 0, 0.42 + k * 0.05)
    else if (pal.kind === 'water') for (let k = 1; k < 7; k++) h.blobs.now(x - dx * k * 0.6, cy - dy * k * 0.6, z - dz * k * 0.6, 0.55 - k * 0.06, WATER, s + k, 0.35, 1.3, 0.05, -dx, -dy, -dz, 1.4, 0, 0.3)
    else if (pal.kind === 'earth') for (let k = 1; k < 9; k++) {
      const a = k * 2.4 + s * 9, r = 0.35 + (k % 3) * 0.2, q = 0.5 + k * 0.55, w = 0.34 - k * 0.025
      h.solid[k % 2 ? 'rock0' : 'rock1'].now(x - dx * q + Math.cos(a) * r, cy - dy * q, z - dz * q + Math.sin(a) * r, a, k, a * 0.5, w, w, w, 0.5, 0.38, 0.27)
    } else if (pal.kind === 'lightning' || pal.kind === 'shadow') {
      for (let k = 0; k < 6; k++) h.blobs.now(x - dx * k * 0.7, cy - dy * k * 0.7, z - dz * k * 0.7, 0.62 - k * 0.075, pal, s + k, 0.45, 1.7, 0.12 - k * 0.05, -dx, -dy, -dz, 1.6, 0, 0.36 + k * 0.05)
      if (pal.kind === 'shadow') {
        if (emitN(dt * 40)) v.wisps(x - dx, cy - dy, z - dz, 2, 1)
      } else for (let k = emitN(dt * 40); k > 0; k--) v.bolt(x, cy, z, x - dx * 3 + S() * 1.4, cy - dy * 3 + S() * 1.4, z - dz * 3 + S() * 1.4, pal, 0.05, 0.09)
    } else {
      h.shells.now(SHELL.WIND, x, cy, z, 1.25, AIR, 0.9, 0, s, dx, dy, dz)
      for (let k = emitN(dt * 40); k > 0; k--) v.swirl(x - dx * R() * 2, cy - dy * R() * 2, z - dz * R() * 2, 0.8 + R() * 0.7, AIR, 0.3, false, 0.08)
    }
    for (let k = emitN(dt * 90 * h.amount); k > 0; k--) h.cards.streak.add(x + S() * 0.6, cy + S() * 0.6, z + S() * 0.6, { life: 0.35, w0: 0.1, w1: 0.02, h0: 2.2, h1: 1, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: dx, ay: dy, az: dz, vx: -dx * 4, vy: -dy * 4, vz: -dz * 4, add: 0.45 })
    if (pal.kind === 'fire' && emitN(dt * 60)) v.embers(x, cy, z, 1, 2)
    h.light(x, cy, z, pal.light, 80, 16)
  }
}
