// The aura of each form level, true to the element: fire tongues and embers, ribbons of water and mist,
// rings of wind and small lightning, floating stones, dust and heat. It grows with the level.
// It stays low, behind and beside the body: nothing stands between the camera and the fighter.
import type { Fighter } from '../../sim/fighter'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { AIR, FIRE, ICE, STEAM, WATER, type Pal, type RGB } from './palette'
import { PLATE } from './shapes'
import { STRIP } from './strips'
import { elemOf } from '../elem'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const SUN: RGB = [1.42, 1.2, 0.6]
const GOLD: RGB = [1.15, 0.55, 0.06]
const VOLT: Pal = { kind: 'lightning', core: [2, 2, 2.3], mid: [1.3, 1.3, 2.2], edge: [0.55, 0.45, 1.9], light: 0xa89aff }

export class Auras {
  constructor(private h: Hub, private v: Vfx) {}

  /** lv 0..4, k 0..1 strength (fades in and out). s: body size. Returns false when the element has no aura of its own. */
  draw(f: Fighter, pal: Pal, lv: number, k: number, x: number, y: number, z: number, s: number, seed: number, dt: number): boolean {
    const el = elemOf(f)
    if (lv < 1 || el === 'none') return false
    const h = this.h, v = this.v, t = h.time
    const air = !f.grounded
    // off the floor the fire has no floor to stand on: only the feet burn
    const up = air ? 0.45 : 1
    // side to the camera: what stands in front of the body stays knee high
    const vx = h.view.x, vz = h.view.z
    switch (el) {
      case 'fire': {
        const n = 11 + lv * 2
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 + seed + Math.sin(t * 0.9 + i) * 0.12, c = Math.cos(a), d = Math.sin(a), back = c * vx + d * vz
          const r = (0.42 + lv * 0.035 + (i % 3) * 0.05) * s * up, e = 0.8 + 0.3 * Math.sin(i * 5.3 + t * 2.1)
          const tall = (0.42 + lv * 0.17) * (back > 0.15 ? 1.25 + back * 0.5 : back > -0.35 ? 0.85 : 0.42) * up * e * s * k
          h.cards.flame.now(x + c * r, y - 0.06, z + d * r, tall * 0.5, tall, MODE.UP, 0, 1, 0, 0, 0.12, seed + i * 1.7, lv >= 4 ? SUN : FIRE.core, lv >= 4 ? GOLD : FIRE.edge, 0, 1.5)
        }
        // tongues that lick up along the back and leave the shoulders
        for (let i = 0; i < lv + 1; i++) {
          const run = (t * (0.85 + i * 0.07) + i * 0.37) % 1, a = Math.atan2(vz, vx) + (((i * 0.618) % 1) - 0.5) * 2.4
          const r = (0.32 + run * 0.12) * s, w = (0.2 + lv * 0.035) * Math.sin(run * 3.14) * s * k
          h.cards.flame.now(x + Math.cos(a) * r, y + (0.35 + run * 1.35) * s, z + Math.sin(a) * r, w, w * 2.1, MODE.UP, 0, 1, 0, 0, 0.1 + run * 0.35, seed + i * 3.1, lv >= 4 ? SUN : FIRE.core, lv >= 4 ? GOLD : FIRE.edge, 0, 1.8)
        }
        for (let i = emitN(dt * (5 + lv * 5) * k * h.amount); i > 0; i--) h.cards.dot.add(x + S() * 0.55 * s, y + R() * s, z + S() * 0.55 * s, { life: 0.8 + R() * 0.7, w0: 0.05 + R() * 0.03, w1: 0.015, a: FIRE.core, b: FIRE.edge, vy: 1.4 + R() * 1.4, flutter: 1.8 })
        if (lv >= 4 && !air) h.plates.now(PLATE.SUN, x, y + 0.07, z, 1.55 * s, SUN, GOLD, 0, seed, 0.5 * k)
        else if (lv >= 2 && !air) h.cards.glow.now(x, y + 0.08, z, 2.6 * s, 2.6 * s, MODE.FLAT, 0, 1, 0, 0, 0.1, seed, FIRE.mid, FIRE.edge, 1, 0.3 * k)
        h.light(x, y + 0.7, z, FIRE.light, (9 + lv * 7) * k, 6 + lv)
        break
      }
      case 'water': {
        // ribbons that swing around the hips and knees, one more every second level
        const n = 1 + Math.ceil(lv / 2)
        for (let b = 0; b < n; b++) {
          const turn = (b % 2 ? -1 : 1) * (1.5 + b * 0.25), hgt = (0.35 + b * 0.42) * s
          for (let i = 0; i < 16; i++) {
            const u = i / 15, a = t * turn + b * 2.2 + seed + u * (2.6 + lv * 0.25) * Math.sign(turn), r = (0.62 + b * 0.07 + Math.sin(u * 7 + t * 2) * 0.04) * s
            L[i * 3] = x + Math.cos(a) * r
            L[i * 3 + 1] = y + hgt + Math.sin(a * 1 + b + t * 0.6) * 0.17 * s + Math.sin(u * 9 - t * 4) * 0.03
            L[i * 3 + 2] = z + Math.sin(a) * r
          }
          h.strips.lineNow(L, 16, (0.045 + lv * 0.012) * s * k, WATER, seed + b, STRIP.FOAM, 0.12, 0.9 * k)
        }
        // mist on the floor
        if (!air) for (let i = emitN(dt * (3 + lv * 2.5) * k * h.amount); i > 0; i--) {
          const a = R() * 6.283
          h.blobs.add(x + Math.cos(a) * 0.55 * s, y + 0.06, z + Math.sin(a) * 0.55 * s, { pal: STEAM, lit: 1, r0: 0.09, r1: 0.22 + lv * 0.03, life: 0.7 + R() * 0.4, vx: Math.cos(a) * 0.7, vy: 0.22, vz: Math.sin(a) * 0.7, drag: 1.2, amp: 0.4, flow: 0.12, hold: 0.3 })
        }
        // drops, then splinters of ice, float around her
        for (let i = 0; i < lv + 2; i++) {
          const a = t * 0.9 + i * 2.4 + seed, r = (0.75 + (i % 3) * 0.12) * s, yy = y + (0.5 + ((i * 0.37) % 1) * 1.2) * s + Math.sin(t * 1.7 + i) * 0.09
          if (lv >= 2 && i % 2 === 0) h.solid.crystal1.along(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3, a, 0.32 * k, 0.26 * k, 0.32 * k, 1, 1, 1)
          else h.blobs.now(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, 0.045 * s * k, WATER, i, 0.25, 0.8, 0.2)
        }
        if (lv >= 3 && !air) h.plates.now(lv >= 4 ? PLATE.SPIRAL : PLATE.FROST, x, y + 0.06, z, (0.9 + lv * 0.12) * s, ICE.core, lv >= 4 ? WATER.edge : WATER.mid, 0.1, seed, 0.55 * k, 0, 1, 0.3)
        if (emitN(dt * lv * 2 * k)) h.cards.dot.add(x + S() * 0.6, y + R() * 1.7, z + S() * 0.6, { life: 0.9, w0: 0.05, w1: 0.015, a: ICE.core, b: ICE.mid, vy: -0.25, flutter: 0.7 })
        h.light(x, y + 0.8, z, WATER.light, (5 + lv * 4) * k, 6)
        break
      }
      case 'air': {
        const n = 1 + Math.ceil(lv / 2)
        for (let b = 0; b < n; b++) {
          // open rings that rise a little and turn fast
          const run = (t * 0.5 + b / n) % 1, hgt = (0.12 + run * (0.9 + lv * 0.15)) * s, r = (0.85 - run * 0.22 + lv * 0.03) * s, fade = Math.sin(run * 3.14)
          for (let i = 0; i < 16; i++) {
            const u = i / 15, a = t * 6.5 + b * 2.3 + u * 4.4
            L[i * 3] = x + Math.cos(a) * r
            L[i * 3 + 1] = y + hgt + Math.sin(a + b) * 0.09 * s
            L[i * 3 + 2] = z + Math.sin(a) * r
          }
          h.strips.lineNow(L, 16, (0.03 + lv * 0.008) * s, AIR, seed + b, STRIP.TRAIL, 0.35, 0.75 * fade * k)
        }
        if (emitN(dt * lv * 1.2 * k)) v.leaves(x + S() * 0.6, y + 0.2, z + S() * 0.6, 1, 1.6)
        if (!air && emitN(dt * (3 + lv * 2) * k)) {
          const a = R() * 6.283
          v.puff(x + Math.cos(a) * 0.6, y, z + Math.sin(a) * 0.6, -Math.sin(a) * 2, Math.cos(a) * 2, 0.09 + lv * 0.012)
        }
        if (lv >= 2 && emitN(dt * (lv - 1) * 3.2 * k)) {
          const a = R() * 6.283, r = 0.42 * s, y0 = y + (0.2 + R() * 1.4) * s, b = a + S() * 1.2
          v.bolt(x + Math.cos(a) * r, y0, z + Math.sin(a) * r, x + Math.cos(b) * r * 1.7, y0 + S() * 0.5, z + Math.sin(b) * r * 1.7, VOLT, 0.02 + lv * 0.004, 0.1)
          h.flash(x, y + 1, z, VOLT.light, 14, 5, 0.1)
        }
        if (lv >= 3 && !air) h.plates.now(PLATE.SPIRAL, x, y + 0.07, z, (0.85 + lv * 0.17) * s, AIR.core, lv >= 4 ? VOLT.edge : AIR.edge, 0, seed, 0.42 * k, -t * 2.4, 1, 0.35)
        h.light(x, y + 0.9, z, lv >= 4 ? VOLT.light : AIR.light, (3 + lv * 3) * k, 6)
        break
      }
      case 'lightning': {
        // arcs that run over him from the floor to the head
        for (let i = emitN(dt * (5 + lv * 5) * k); i > 0; i--) {
          const a = R() * 6.283, r = (0.4 + R() * 0.2) * s, y0 = y + R() * 1.3 * s, b = a + S() * 1.6, r1 = r * (1.1 + R() * (0.4 + lv * 0.12))
          v.bolt(x + Math.cos(a) * r, y0, z + Math.sin(a) * r, x + Math.cos(b) * r1, y0 + (0.2 + R() * 0.6) * s, z + Math.sin(b) * r1, lv >= 4 ? GILT : pal, 0.02 + lv * 0.005, 0.09)
        }
        // open rings, broken, that jump up in steps
        for (let b = 0; b < 1 + Math.floor(lv / 2); b++) {
          const st = Math.floor(t * 9 + b * 4), hgt = ((st * 0.37 + b * 0.5) % 1) * 1.6 * s, r = (0.62 + ((st * 0.61) % 1) * 0.2) * s, a0 = st * 2.4
          for (let i = 0; i < 16; i++) {
            const a = a0 + (i / 15) * 3.4, j = 1 + Math.sin(st * 7 + i * 2.7) * 0.1
            L[i * 3] = x + Math.cos(a) * r * j
            L[i * 3 + 1] = y + hgt + Math.sin(i * 3.1 + st) * 0.06 * s
            L[i * 3 + 2] = z + Math.sin(a) * r * j
          }
          h.strips.lineNow(L, 16, (0.018 + lv * 0.005) * s, lv >= 4 ? GILT : pal, seed + b, STRIP.TRAIL, 0.1, 0.85 * k, 0.8)
        }
        if (!air && emitN(dt * lv * 1.4 * k)) {
          const a = R() * 6.283, d = (1 + R() * 0.8) * s
          v.bolt(x, y + 0.7 * s, z, x + Math.cos(a) * d, h.groundAt(x + Math.cos(a) * d, z + Math.sin(a) * d, y) + 0.04, z + Math.sin(a) * d, lv >= 4 ? GILT : pal, 0.03, 0.1)
          h.flash(x, y + 0.6, z, pal.light, 16, 5, 0.1)
        }
        if (emitN(dt * (4 + lv * 3) * k)) v.sparks(x + S() * 0.4, y + R() * 1.6, z + S() * 0.4, 1, 2.4, pal)
        h.light(x, y + 0.9, z, lv >= 4 ? GILT.light : pal.light, (6 + lv * 4) * k, 6)
        break
      }
      case 'shadow': {
        // cold flames of the night, low in front and high behind
        const n = 8 + lv * 2
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283 + seed + Math.sin(t * 0.7 + i) * 0.16, c = Math.cos(a), d = Math.sin(a), back = c * vx + d * vz
          const r = (0.42 + lv * 0.03 + (i % 3) * 0.05) * s * up, e = 0.8 + 0.3 * Math.sin(i * 4.7 + t * 1.6)
          const tall = (0.34 + lv * 0.09) * (back > 0.15 ? 1.2 + back * 0.5 : back > -0.35 ? 0.7 : 0.32) * up * e * s * k
          h.cards.flame.now(x + c * r, y - 0.06, z + d * r, tall * 0.5, tall, MODE.UP, 0, 1, 0, 0, 0.12, seed + i * 1.7, GLOOM, pal.edge, 0, 0.9)
        }
        if (emitN(dt * (4 + lv * 3) * k)) v.wisps(x + S() * 0.5 * s, y + R() * 1.4 * s, z + S() * 0.5 * s, 1, 1.3)
        if (lv >= 3 && !air) h.plates.now(PLATE.SPIRAL, x, y + 0.07, z, (0.9 + lv * 0.17) * s, pal.core, pal.edge, 0, seed, 0.5 * k, t * 1.6, 1, 0.3)
        h.light(x, y + 0.9, z, pal.light, (4 + lv * 3) * k, 6)
        break
      }
      case 'earth': {
        const n = 3 + lv * 2, hot = lv >= 3
        for (let i = 0; i < n; i++) {
          const a = t * (0.55 + (i % 3) * 0.12) + i * 2.4 + seed, r = (0.78 + (i % 3) * 0.13) * s, c = rockColor(i)
          const yy = y + (0.18 + ((i * 0.618) % 1) * (0.5 + lv * 0.18)) * s + Math.sin(t * 1.6 + i * 1.9) * 0.07, e = (0.055 + (i % 3) * 0.022 + lv * 0.006) * s * k
          h.solid[i % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, a, a * 1.3, i, e, e, e, hot ? c[0] * 0.5 : c[0], hot ? c[1] * 0.42 : c[1], hot ? c[2] * 0.42 : c[2])
        }
        if (!air && emitN(dt * (2.5 + lv * 1.6) * k)) {
          const a = R() * 6.283
          v.puff(x + Math.cos(a) * 0.55 * s, y, z + Math.sin(a) * 0.55 * s, Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.12)
        }
        if (hot) {
          // the floor glows under him, heat and sparks go up
          if (!air) h.plates.now(PLATE.LAVA, x, y + 0.055, z, (0.95 + (lv - 3) * 0.35) * s, [1.5, 1.02, 0.34], FIRE.edge, 0.3, seed, 0.9 * k)
          if (!air) for (let i = 0; i < 2 + (lv - 3) * 3; i++) {
            const a = Math.atan2(vz, vx) + (i - (1 + (lv - 3) * 1.5)) * 0.62, w = (0.26 + 0.1 * Math.sin(i * 3 + t * 2)) * s * k
            h.cards.flame.now(x + Math.cos(a) * 0.55 * s, y - 0.05, z + Math.sin(a) * 0.55 * s, w, w * 1.7, MODE.UP, 0, 1, 0, 0, 0.2, seed + i * 2, FIRE.core, FIRE.edge, 0, 1.3)
          }
          for (let i = emitN(dt * (5 + (lv - 3) * 8) * k * h.amount); i > 0; i--) h.cards.dot.add(x + S() * 0.6 * s, y + R() * 0.6, z + S() * 0.6 * s, { life: 0.9 + R() * 0.6, w0: 0.055, w1: 0.015, a: FIRE.core, b: FIRE.edge, vy: 1.2 + R() * 1.2, flutter: 1.4 })
          h.light(x, y + 0.6, z, FIRE.light, (12 + (lv - 3) * 14) * k, 7)
        } else if (lv === 2 && emitN(dt * 6 * k)) h.cards.dot.add(x + S() * 0.6, y + R() * 1.3, z + S() * 0.6, { life: 0.8, w0: 0.06, w1: 0.015, a: [1.1, 1.9, 1.1], b: [0.3, 1.2, 0.5], vy: 0.7 })
        break
      }
    }
    return true
  }
}
const GILT: Pal = { kind: 'lightning', core: [2.1, 2, 1.5], mid: [1.8, 1.25, 0.3], edge: [1.4, 0.6, 0.05], light: 0xffc84a }
const GLOOM: RGB = [0.62, 0.2, 1.15]
const L = new Float32Array(16 * 3)
