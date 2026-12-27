// The transformation (key T): the ground breaks, stones float, the element streams in,
// everything holds its breath, then a pillar of light, a shock ring and the form is there.
// Bigger with every level. It only uses the pooled effect systems of the hub, so a
// transformation compiles no shader and makes no mesh during play. Reads the sim.
import { ME } from '../../me'
import type { Vector3 } from 'three/webgpu'
import { formLevel, maxForms } from '../../sim/abilities/forms'
import { heroDef } from '../../data/heroes'
import type { Form } from '../../data/heroes/types'
import type { SimEvent } from '../../sim/events'
import { ACT, type Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import type { Attacks } from './attacks'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, BY_ELEM, DIRT, DUST, elementPal, energyPal, GOLD, ICE, STEAM, STORM, WATER, type Pal, type RGB } from './palette'
import { FUNNEL, SHELL } from './volumes'
import { elemOf } from '../elem'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const WHITE: RGB = [1.8, 1.8, 1.8]
const INK: RGB = [0.03, 0.012, 0.05]
const SOIL: RGB = [0.04, 0.028, 0.026]
const LINE = new Float32Array(20 * 3)

/** Cast number of the transformation (slot 8). */
export const AWAKEN_CAST = 9
const WINDUP = 57 // ticks: 0.95 s, see AWAKEN in src/sim/abilities/engine.ts
/** From here to the end of the windup everything stands still: the held breath. */
const HUSH = 0.84

/** The level that a running transformation goes to. */
export const nextLevel = (f: Fighter): number => Math.min(maxForms(f.hero), f.castL + 1)
/** Data of a form level, if the hero names it. */
export const formAt = (hero: string, lv: number): Form | undefined => heroDef(hero).kit?.forms?.[lv - 1]

const pals = new Map<string, Pal>()
/** The colours of a form, with the element's own kind (so pieces, streams and spikes keep their matter). */
export function formPal(hero: string, lv: number, base: Pal): Pal {
  const t = formAt(hero, lv)?.tint
  if (!t) return base
  const key = `${hero}${lv}`
  let p = pals.get(key)
  if (!p) {
    p = { ...energyPal(t.main, t.accent), kind: base.kind }
    pals.set(key, p)
  }
  return p
}

/** Deeper colours for big soft shapes: with the bright core colours they add up to plain white. */
const deep = (p: Pal): Pal => ({ ...p, core: [p.mid[0] * 0.62, p.mid[1] * 0.62, p.mid[2] * 0.62], mid: [p.edge[0] * 0.6, p.edge[1] * 0.6, p.edge[2] * 0.6] })

type Pillar = { x: number; y: number; z: number; t: number; life: number; lv: number; pal: Pal; seed: number; who: number }
type Spike = { x: number; y: number; z: number; t: number; wait: number; life: number; lean: number; yaw: number; w: number; h: number; ice: boolean; c: RGB }
type State = { step: number; seed: number }

export class Awaken {
  private pillars: Pillar[] = []
  private spikes: Spike[] = []
  private st = new Map<number, State>()
  private seen: Fighter[] | null = null

  constructor(private h: Hub, private v: Vfx, private atk: Attacks) {}

  // --- windup --------------------------------------------------------------------------
  /** Every frame of the windup. (x, y, z): the drawn position of the feet. */
  windup(f: Fighter, base: Pal, x: number, y: number, z: number, dt: number): void {
    const h = this.h, v = this.v, t = h.time
    const u = clamp01((f.castT + h.alpha - 1) / WINDUP)
    const lv = nextLevel(f)
    const pal = formPal(f.hero, lv, base)
    let s = this.st.get(f.id)
    if (!s) this.st.set(f.id, (s = { step: 0, seed: 0 }))
    if (f.castT <= 2 && s.step > 1) s.step = 0
    if (s.step === 0) s.seed = R() * 6
    const reach = 1.7 + lv * 0.55 // how far the ground is touched, metres
    const g = h.groundAt(x, z, y)
    const hush = smooth(HUSH, HUSH + 0.05, u)
    const cam = Math.atan2(-h.view.z, -h.view.x) // where the camera stands: keep that side free
    const bx = h.view.x * 0.7, bz = h.view.z * 0.7 // light goes behind the hero, so he stays a clear shape
    const grow = Math.min(u, HUSH) / HUSH
    const low = f.grounded || (y - g < 1.2 && !h.air(x, y, z))

    // the ground breaks in steps: each step a bigger net of cracks, lit from below
    const step = u >= 0.62 ? 4 : u >= 0.4 ? 3 : u >= 0.18 ? 2 : 1
    if (step > s.step) {
      s.step = step
      const r = reach * [0.5, 0.75, 1.05, 1.35][step - 1]!
      if (low) {
        h.decals.add(x, h.floorUnder(x, y, z) ?? h.groundAt(x, z, y), z, { tile: TILE.CRACK, r, life: 3.6 + lv, color: SOIL, alpha: 0.95, glow: pal.edge, glowLife: 2.2 })
        v.dust(x, y, z, 0.25 + step * 0.16 + lv * 0.06, DIRT)
        v.pebbles(x, y, z, 2 + step + lv, 2 + step * 0.5, 0.06 + lv * 0.012)
      }
      h.cards.ring.add(x, y + 0.12, z, { life: 0.34, w0: r * 3.4, w1: 0.5, a: pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, add: 0.5, alpha: 0.9 })
    }

    // stones leave the floor, tremble, and hang still in the hush
    if (low) {
      const n = 9 + lv * 5
      const rise = grow * grow
      for (let k = 0; k < n; k++) {
        const own = 0.1 + ((k * 0.618) % 1) * 0.55 // each stone starts at its own time
        const up = smooth(own, own + 0.5, grow)
        if (up <= 0) continue
        const a = s.seed + k * 2.4 + grow * (0.5 + (k % 3) * 0.3)
        const d = 0.95 + ((k * 0.37) % 1) * reach * 1.15
        const jit = (1 - hush) * 0.03 * Math.sin(t * 47 + k * 9)
        const hy = up * (0.35 + ((k * 0.53) % 1) * (1 + lv * 0.45)) + jit
        const size = (0.07 + ((k * 0.71) % 1) ** 2 * (0.13 + lv * 0.035)) * (base.kind === 'earth' ? 1.7 : 1)
        const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
        const gy = h.groundAt(px, pz, y)
        const turn = rise * 5 + k
        if (base.kind === 'water' && k % 3 !== 0) h.solid[k % 2 ? 'crystal0' : 'crystal1'].now(px, gy + hy, pz, turn * 0.5, k, Math.sin(k) * 0.6, size * 1.9, size * 2.4, size * 1.9, 1, 1, 1)
        else {
          const c = rockColor(k)
          h.solid[k % 3 ? 'rock0' : 'rock1'].now(px, gy + hy, pz, turn, k * 1.7, turn * 0.6, size, size, size, c[0], c[1], c[2])
        }
      }
    }

    // the element runs in from all sides, in long curved streams
    const flow = 1 - hush
    if (flow > 0.05) {
      const arms = 4 + lv
      for (let k = 0; k < arms; k++) {
        const run = (t * (0.85 + (k % 3) * 0.12) + k * 0.41 + s.seed) % 1
        const far = 3.4 + lv * 0.6 + (k % 2) * 0.9
        const a0 = cam + 1.0 + (((k + 0.5) / arms + t * 0.05 + s.seed) % 1) * 3.4
        const tilt = 0.25 + ((k * 0.63) % 1) * 1.1
        for (let i = 0; i < 16; i++) {
          // q runs from the far end to the chest, only a part of the path is lit
          const q = clamp01(run * 1.5 - 0.5 + (i / 15) * 0.5)
          const d = far * (1 - q) ** 1.4 + 0.12
          const a = a0 + q * 2.6
          LINE[i * 3] = x + Math.cos(a) * d
          LINE[i * 3 + 1] = y + 1.1 + (1 - q) * (tilt * 1.7 - 0.7) + Math.sin(q * 6 + k) * 0.1
          LINE[i * 3 + 2] = z + Math.sin(a) * d
        }
        const fade = Math.sin(Math.min(1, run * 1.06) * 3.1416) * flow * (0.35 + 0.65 * grow)
        h.strips.lineNow(LINE, 16, (0.13 + lv * 0.025) * (0.5 + grow), pal, s.seed + k, base.kind === 'water' ? 2 : 1, 0.35, fade, 0.5)
      }
      for (let k = emitN(dt * (26 + lv * 14) * h.amount * (0.4 + grow)); k > 0; k--) {
        const a = R() * 6.283, r = 2 + R() * (1.6 + lv * 0.4), life = 0.26 + R() * 0.14, up = R() * 2 - 0.6
        h.cards.streak.add(x + Math.cos(a) * r, y + 1.1 + up, z + Math.sin(a) * r, { life, w0: 0.06, w1: 0.02, h0: 0.5, h1: 1.2, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: -Math.cos(a), ay: -up / r, az: -Math.sin(a), vx: (-Math.cos(a) * r) / life, vy: -up / life, vz: (-Math.sin(a) * r) / life, add: 0.5 })
      }
    }
    this.matter(f, base, pal, x, y, z, grow, hush, lv, cam, dt)

    // the aura swells, then folds into one bright point
    const k = 0.35 + grow * 0.65
    h.funnels.now(FUNNEL.AURA, x, y - 0.04, z, (0.75 + grow * 0.35 + lv * 0.05) * (1 - hush * 0.45), (1.9 + grow * (1 + lv * 0.35)) * (1 - hush * 0.35), pal, s.seed, k * (1 - hush * 0.5), 0.4, 0, 0.08)
    if (u > 0.3) h.cards.glow.now(x + bx, y + 1.15, z + bz, 1.2 + grow * (1.4 + lv * 0.2), 1.2 + grow * (1.4 + lv * 0.2), MODE.FACE, 0, 1, 0, 0, 0.1, s.seed, pal.mid, pal.edge, 0.8, 0.3 * grow * (1 - hush * 0.4))
    if (hush > 0) {
      const p = 0.5 + hush * (0.55 + lv * 0.12)
      h.cards.star.now(x + bx, y + 1.25, z + bz, p * 2.4, p * 2.4, MODE.FACE, 0, 1, 0, t * 2, 0.05, s.seed, WHITE, pal.mid, 0.5, 1)
    }
    h.light(x, y + 1.2, z, pal.light, (14 + grow * (40 + lv * 12)) * (1 - hush * 0.5), 9 + lv)
  }

  /** What is special for each element while the power comes in. */
  private matter(f: Fighter, base: Pal, pal: Pal, x: number, y: number, z: number, grow: number, hush: number, lv: number, cam: number, dt: number): void {
    const h = this.h, v = this.v, t = h.time, live = 1 - hush
    switch (base.kind) {
      case 'fire':
        // tongues climb out of the cracks and lean to the hero
        for (let k = 0; k < 7 + lv * 3; k++) {
          const a = k * 2.4 + t * 0.7, d = (0.9 + ((k * 0.37) % 1) * (0.8 + lv * 0.45)) * (1 - hush * 0.6)
          const front = Math.max(0, Math.cos(a - cam)) // low flames between the camera and him
          const s = (1 - front * 0.6) * (0.5 + ((k * 0.71) % 1) * 0.7) * (0.3 + grow * 0.9) * (1 - hush * 0.75)
          const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
          h.cards.flame.now(px, h.groundAt(px, pz, y), pz, 0.55 * s + 0.1, (1.1 + lv * 0.22) * s, MODE.UP, 0, 1, 0, Math.sin(t * 5 + k) * 0.12, 0.1, k, pal.core, pal.edge, 0, 1.4)
        }
        if (emitN(dt * (20 + lv * 10) * live)) v.embers(x + S() * 1.6, y + 0.2, z + S() * 1.6, 1, 3)
        break
      case 'water':
        // rings of water lift around her and freeze to frost
        for (let b = 0; b < 1 + Math.min(2, lv); b++) h.tubes.now((q, o) => {
          const a = q * 5.6 + t * (4 + b) * (b % 2 ? -1 : 1) + b * 2.1
          const r = (1.7 + b * 0.35 + lv * 0.12) * (1 - grow * 0.35) * (1 - hush * 0.45)
          o.set(x + Math.cos(a) * r, y + 0.25 + b * 0.5 + grow * (0.5 + b * 0.25) + Math.sin(a * 2 + t * 3) * 0.1, z + Math.sin(a) * r)
        }, q => (0.03 + lv * 0.004 + grow * 0.025) * Math.sin(Math.min(1, q * 1.02) * 3.1416) ** 0.6 + 0.004, lv >= 2 ? ICE.mid : WATER.mid)
        if (emitN(dt * 12 * live)) v.steam(x + S(), y + 0.05, z + S(), 0.4)
        if (emitN(dt * 34 * h.amount)) h.cards.dot.add(x + S() * 1.8, y + R() * 1.4, z + S() * 1.8, { life: 0.7, w0: 0.07, w1: 0.02, a: ICE.core, b: ICE.mid, vy: 0.9, flutter: 0.8 })
        break
      case 'earth':
        if (emitN(dt * 14 * live)) v.pebbles(x + S() * 1.6, y, z + S() * 1.6, 1, 2.6, 0.08)
        if (emitN(dt * 16 * live)) v.puff(x + S() * 2, y, z + S() * 2, -S(), -S(), 0.2, DIRT)
        break
      case 'air':
        h.funnels.now(FUNNEL.WALL, x, y - 0.05, z, (2.3 + lv * 0.25) * (1 - grow * 0.35) * (1 - hush * 0.4), 1.6 + grow * (1.2 + lv * 0.5), STORM, f.id * 2 + 0.7, (0.15 + grow * 0.3) * (1 - hush * 0.6), 1.1 + grow, 1.3, 0.1, 0)
        if (emitN(dt * (16 + lv * 4) * live)) v.swirl(x, y + 0.2 + R() * 2, z, 2.4 - grow * 1.2, lv >= 2 ? pal : AIR, 0.32, true, 0.08)
        if (emitN(dt * 22 * live)) v.leaves(x + S() * 2, y + 0.2, z + S() * 2, 1, 3)
        if (lv >= 2 && emitN(dt * (3 + lv * 3) * live)) this.zap(x, y + 1.1, z, 1.4 + R() * 0.8)
        break
      case 'lightning':
        // the sky answers: bolts come down around him, arcs climb up
        if (emitN(dt * (12 + lv * 7) * live)) this.zap(x, y + 0.4 + R() * 1.4, z, 1.2 + R() * 1.1)
        if (emitN(dt * (2 + lv * 1.4) * live * (0.3 + grow))) {
          const a = R() * 6.283, d = 1.6 + R() * (1.4 + lv * 0.5), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, g = h.groundAt(px, pz, y)
          v.bolt(px + S() * 2, g + 13, pz + S() * 2, px, g, pz, pal, 0.09 + lv * 0.02, 0.18)
          v.sparks(px, g + 0.1, pz, 8, 5, pal)
          h.flash(px, g + 1, pz, pal.light, 60, 12, 0.14)
        }
        if (emitN(dt * 30 * live)) v.sparks(x + S(), y + 0.1, z + S(), 1, 4, pal)
        break
      case 'shadow':
        // the light is drawn into her
        for (let b = 0; b < 2 + Math.min(2, lv); b++) h.strips.lineNow(spiral(x, y, z, t * 3.4 + b * (6.283 / (2 + Math.min(2, lv))), 3.2 - grow * 0.8, 2.2 + lv * 0.2, live), 16, (0.12 + lv * 0.03) * (0.4 + grow), pal, f.id + b, 1, 0.3, 0.9 * live, 0.5)
        if (emitN(dt * (26 + lv * 8) * live)) v.wisps(x + S() * 1.7, y + 0.1, z + S() * 1.7, 2, 2)
        if (emitN(dt * (14 + lv * 5) * live)) {
          const a = R() * 6.283, d = 1.2 + R() * 1.2
          h.blobs.add(x + Math.cos(a) * d, y + 0.1, z + Math.sin(a) * d, { pal, r0: 0.24, r1: 0.04, life: 0.6, vx: -Math.cos(a) * 1.6, vy: 1.6 + R() * 1.4, vz: -Math.sin(a) * 1.6, amp: 0.5, flow: 1.2, stretch: 0.6 })
        }
        break
      default:
        if (emitN(dt * 26 * live)) {
          const a = R() * 6.283, d = 0.5 + R() * 1.2
          h.cards.dot.add(x + Math.cos(a) * d, y + 0.1, z + Math.sin(a) * d, { life: 0.6, w0: 0.09, w1: 0.02, a: pal.core, b: pal.mid, vy: 2 + R() * 2.5, flutter: 0.8 })
        }
        if (lv >= 2 && emitN(dt * 7 * live)) this.zap(x, y + 1.1, z, 1.3)
    }
  }

  private zap(x: number, y: number, z: number, r: number): void {
    const a = R() * 6.283, e = S() * 0.8
    this.v.bolt(x + Math.cos(a) * r * 0.25, y, z + Math.sin(a) * r * 0.25, x + Math.cos(a) * r, y + e * r, z + Math.sin(a) * r, BY_ELEM[5]!, 0.055, 0.1)
  }

  // --- the moment ------------------------------------------------------------------------
  /** Event 'transform' of a T cast. lv: the new level. */
  burst(f: Fighter, base: Pal, x: number, y: number, z: number, lv: number): void {
    const h = this.h, v = this.v
    const pal = formPal(f.hero, lv, base)
    const big = 0.75 + lv * 0.25 // 1 .. 1.75
    const g = h.groundAt(x, z, y)
    const low = y - g < 1.6 && !h.air(x, y, z)
    const cy = y + 1.1
    const bx = x + h.view.x * 0.8, bz = z + h.view.z * 0.8 // the flash stands behind him: a black shape in white light
    this.st.delete(f.id)

    // flash frame: ink behind, white in front
    h.cards.star.add(bx, cy, bz, { life: 0.12, w0: 6 * big, w1: 8 * big, a: INK, b: INK, rot: R() * 6, add: 0, alpha: 0.9 })
    h.cards.star.add(bx, cy, bz, { life: 0.12, w0: 3.4 * big, w1: 5.6 * big, a: WHITE, b: pal.edge, rot: R() * 6, add: 0.15 })
    h.cards.glow.add(bx, cy, bz, { life: 0.24, w0: 3.4 * big, w1: 2 * big, a: pal.mid, b: pal.edge, alpha: 0.28 })
    h.punch = Math.max(h.punch, 0.7 + lv * 0.1)
    h.flash(x, cy, z, pal.light, 90 + lv * 45, 14 + lv * 3, 0.6)

    // shock: rings on the ground that reach the 6 m of the real wave, and one upright skin
    const rings = 1 + Math.ceil(lv / 2)
    for (let k = 0; k < rings; k++) h.cards.ring.add(x, y + 0.14 + k * 0.05, z, { life: 0.42 + k * 0.1, delay: k * 0.085, w0: 1.4, w1: 12.6 + k * 1.6 * lv, a: pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, add: 0.45 })
    h.cards.ring.add(x, cy, z, { life: 0.36, w0: 1, w1: 6 * big, a: pal.core, b: pal.mid, add: 0.6 })
    v.shell(x, cy, z, Math.min(2.1, 1.5 + lv * 0.2), deep(pal), 0.2) // smaller than the camera distance: never a white screen

    // debris and dust are pushed outward
    if (low) {
      h.decals.add(x, h.floorUnder(x, y, z) ?? h.groundAt(x, z, y), z, { tile: TILE.CRACK, r: 2.4 + lv * 0.75, life: 8, color: SOIL, alpha: 1, glow: pal.edge, glowLife: 2 + lv * 0.4 })
      const dust = Math.round((12 + lv * 5) * h.amount)
      for (let k = 0; k < dust; k++) {
        const a = (k / dust) * 6.283 + S() * 0.15, sp = 9 + lv * 1.6 + R() * 4
        h.blobs.add(x + Math.cos(a) * 1.1, y + 0.15, z + Math.sin(a) * 1.1, { pal: base.kind === 'water' ? STEAM : DUST, lit: 1, r0: 0.24 + R() * 0.12, r1: 0.5 + lv * 0.1 + R() * 0.25, life: 0.55 + R() * 0.4, vx: Math.cos(a) * sp, vy: 0.6 + R() * 1.4, vz: Math.sin(a) * sp, drag: 3.2, g: -0.3, amp: 0.4, flow: 0.12, hold: 0.3 })
      }
      const stones = Math.round((10 + lv * 6) * h.amount) * (base.kind === 'earth' ? 1.4 : 1)
      for (let k = 0; k < stones; k++) {
        const a = R() * 6.283, sp = 6 + R() * (5 + lv * 1.5), d = 0.8 + R() * 1.4
        const c = rockColor(k)
        h.bit(base.kind === 'water' && k % 2 ? 'crystal0' : k % 3 ? 'rock0' : 'rock1', x + Math.cos(a) * d, y + 0.4 + R() * 1.4, z + Math.sin(a) * d, Math.cos(a) * sp, 2 + R() * 4, Math.sin(a) * sp, 0.09 + R() * R() * (0.16 + lv * 0.04), 1.5, base.kind === 'water' && k % 2 ? [1, 1, 1] : c, g)
      }
    }
    for (let k = Math.round((14 + lv * 6) * h.amount); k > 0; k--) {
      const a = R() * 6.283, e = R() * 0.9, sp = 12 + R() * 10
      h.cards.streak.add(x + Math.cos(a) * 0.5, cy, z + Math.sin(a) * 0.5, { life: 0.26 + R() * 0.22, w0: 0.12, w1: 0.02, h0: 1.3 + lv * 0.2, h1: 0.5, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: e * sp, vz: Math.sin(a) * sp, drag: 4.5, follow: true, add: 0.5 })
    }
    this.nature(base, pal, x, y, z, g, lv, big, low)
    if (this.pillars.length < 8) this.pillars.push({ x, y, z, t: 0, life: 0.4 + lv * 0.07, lv, pal: deep(pal), seed: R() * 9, who: f.id })
  }

  /** The element's own answer to the burst. */
  private nature(base: Pal, pal: Pal, x: number, y: number, z: number, g: number, lv: number, big: number, low: boolean): void {
    const h = this.h, v = this.v
    switch (base.kind) {
      case 'fire':
        if (low) {
          this.atk.wave(x, g, z, 0.8, 5.6, 0.32, 0.3, 1.1 + lv * 0.35)
          if (lv >= 3) this.atk.wave(x, g, z, 0.5, 3.4, 0.4, 0.55, 1.6 + lv * 0.3)
        }
        v.embers(x, y + 1, z, 18 + lv * 8, 6 + lv, 3 + lv * 0.5)
        for (let k = Math.round((8 + lv * 4) * h.amount); k > 0; k--) {
          const a = R() * 6.283, sp = 3 + R() * 3
          h.blobs.add(x + Math.cos(a) * 0.4, y + 0.6 + R(), z + Math.sin(a) * 0.4, { pal, r0: 0.3 + R() * 0.2, r1: 0.12, life: 0.45 + R() * 0.35, vx: Math.cos(a) * sp, vy: 3 + R() * 5, vz: Math.sin(a) * sp, drag: 2.6, g: -3, stretch: 0.8, hold: 0.25 })
        }
        break
      case 'water':
        v.splash(x, y, z, 2.2 + lv * 0.5, lv >= 2)
        if (low) this.ring(x, y, z, 5 + lv * 4, 1.6 + lv * 0.3, 0.55 + lv * 0.32, true)
        break
      case 'earth':
        if (low) this.ring(x, y, z, 6 + lv * 3, 1.7 + lv * 0.4, 0.6 + lv * 0.34, false)
        if (lv >= 3) for (let k = Math.round((10 + lv * 3) * h.amount); k > 0; k--) h.blobs.add(x + S() * 1.6, y + 0.1, z + S() * 1.6, { pal, r0: 0.16 + R() * 0.12, r1: 0.05, life: 0.6 + R() * 0.4, vx: S() * 5, vy: 6 + R() * 6, vz: S() * 5, g: 16, stretch: 0.8, amp: 0.3, hold: 0.7 })
        break
      case 'air':
        v.windBurst(x, y + 0.9, z, 2.6 + lv * 0.5)
        for (let k = 0; k < 3 + lv; k++) v.swirl(x, y + 0.2 + k * 0.45, z, 1.4 + k * 0.4, lv >= 2 ? pal : AIR, 0.5, true, 0.11)
        if (lv >= 2) for (let k = 0; k < 2 + lv * 2; k++) {
          const a = R() * 6.283, d = 2 + R() * 3
          v.bolt(x + Math.cos(a) * 0.3, y + 2 + R() * 2, z + Math.sin(a) * 0.3, x + Math.cos(a) * d, g + 0.05, z + Math.sin(a) * d, BY_ELEM[5]!, 0.09 + lv * 0.015, 0.22)
        }
        break
      case 'lightning':
        v.energyBlast(x, y + 1, z, 2.2 + lv * 0.5, pal)
        for (let k = 0; k < 3 + lv * 2; k++) {
          const a = (k / (3 + lv * 2)) * 6.283 + R() * 0.5, d = 2.4 + R() * (1.5 + lv), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
          v.bolt(px * 0.6 + x * 0.4, y + 12 + R() * 4, pz * 0.6 + z * 0.4, px, h.groundAt(px, pz, y) + 0.05, pz, pal, 0.13 + lv * 0.025, 0.2 + R() * 0.14)
        }
        break
      case 'shadow':
        v.energyBlast(x, y + 1, z, 2.2 + lv * 0.5, pal)
        v.wisps(x, y + 1, z, 24 + lv * 10, 4)
        break
      default:
        v.pieces(x, y + 1, z, 1, pal)
        if (lv >= 2) for (let k = 0; k < 2 + lv; k++) this.zap(x, y + 1.1, z, 2.4 * big)
    }
  }

  /** Teeth of rock or ice that break out in a circle and lean outward. */
  private ring(x: number, y: number, z: number, n: number, r: number, tall: number, ice: boolean): void {
    const off = R() * 6
    for (let k = 0; k < n && this.spikes.length < 60; k++) {
      const a = off + (k / n) * 6.283 + S() * 0.12, d = r * (0.88 + R() * 0.3)
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      const h = tall * (0.6 + R() * 0.7)
      this.spikes.push({ x: px, y: this.h.groundAt(px, pz, y), z: pz, t: 0, wait: R() * 0.06, life: 0.95 + R() * 0.35, lean: 0.35 + R() * 0.3, yaw: a, w: h * (0.24 + R() * 0.1), h, ice, c: rockColor(k) })
    }
  }

  /** Once per frame: pillars and spikes that stand after the burst. */
  update(fighters: Fighter[], dt: number): void {
    const h = this.h, v = this.v
    if (this.seen !== fighters) {
      this.seen = fighters
      this.st.clear()
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i]!
      p.t += dt
      const u = p.t / p.life
      if (u >= 1) {
        this.pillars.splice(i, 1)
        continue
      }
      // shoots up in three frames, stands, then thins out to a line
      // it stands behind the hero, so his new form is a clear shape in front of the light
      const x = p.x + h.view.x * 0.75, z = p.z + h.view.z * 0.75
      const up = Math.min(1, p.t / 0.07), thin = u < 0.45 ? 1 : 1 - ((u - 0.45) / 0.55) ** 0.7
      const r = (0.42 + p.lv * 0.09) * (thin * 0.94 + 0.06), ht = (7 + p.lv * 5) * up
      h.funnels.now(FUNNEL.COLUMN, x, p.y - 0.05, z, r * 1.5, ht, p.pal, p.seed, 0.42 * thin + 0.06, 1.2, 1, 0, 0)
      h.funnels.now(FUNNEL.COLUMN, x, p.y - 0.05, z, r * 0.8, ht * 1.15, p.pal, p.seed + 3, 0.45 * thin + 0.06, -1.6, 1, 0, 0)
      if (p.lv >= 4) h.funnels.now(FUNNEL.COLUMN, x, p.y - 0.05, z, r * 2.1, ht * 0.7, p.pal, p.seed + 6, 0.12 * thin, 0.8, 1, 0, 0)
      h.light(p.x, p.y + 2, p.z, p.pal.light, (50 + p.lv * 22) * thin, 12 + p.lv * 2)
      if (emitN(dt * (24 + p.lv * 12) * h.amount * thin)) {
        const a = R() * 6.283
        h.cards.streak.add(p.x + Math.cos(a) * r * 1.3, p.y + R(), p.z + Math.sin(a) * r * 1.3, { life: 0.4 + R() * 0.25, w0: 0.08, w1: 0.02, h0: 1, h1: 1.8, a: p.pal.core, b: p.pal.edge, mode: MODE.ALONG, ay: 1, vy: 9 + R() * 8, add: 0.5 })
      }
      if (p.pal.kind === 'fire' && u < 0.6) for (let k = 0; k < 2; k++) h.cards.ring.now(p.x, p.y + ht * ((u * 1.3 + k * 0.5) % 1) * 0.5, p.z, r * 5, r * 5, MODE.FLAT, 0, 1, 0, h.time * 4, 0.45, p.seed + k, p.pal.core, p.pal.edge, 0.5, 0.5 * thin)
    }
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i]!
      s.t += dt
      const a = s.t - s.wait
      if (a >= s.life) {
        this.spikes.splice(i, 1)
        if (s.ice && R() < 0.5) v.shards(s.x, s.y + s.h * 0.3, s.z, 1, 2, 0.12)
        continue
      }
      if (a <= 0) continue
      if (!h.holds(s.x, s.y, s.z)) {
        this.spikes.splice(i, 1)
        h.bit(s.ice ? 'crystal0' : 'spire', s.x, s.y + 0.2, s.z, S(), 0, S(), s.h * 0.5, 2, s.ice ? [1, 1, 1] : s.c, s.y - 0.3)
        continue
      }
      const o = Math.min(1, a / 0.1), out = clamp01((s.life - a) / 0.25)
      const k = (1 + 2.7 * (o - 1) ** 3 + 1.7 * (o - 1) ** 2) * out
      const dx = Math.cos(s.yaw) * s.lean, dz = Math.sin(s.yaw) * s.lean
      if (s.ice) h.solid.crystal0.along(s.x, s.y - 0.1 - (1 - k) * s.h, s.z, dx, 1, dz, s.yaw * 3, s.w * 3, s.h * 1.5, s.w * 3, 1, 1, 1)
      else h.solid.spire.along(s.x, s.y - 0.1 - (1 - k) * s.h, s.z, dx, 1, dz, s.yaw * 3, s.w, s.h, s.w, s.c[0], s.c[1], s.c[2])
    }
  }

  /** A form breaks: the light tears off in pieces and falls. */
  fall(f: Fighter | undefined, base: Pal, x: number, y: number, z: number): void {
    const h = this.h
    const pal = f ? formPal(f.hero, Math.min(maxForms(f.hero), formLevel(f) + 1), base) : base
    this.v.energyBlast(x, y + 1, z, 1.3, pal)
    for (let k = Math.round(16 * h.amount); k > 0; k--) h.cards.dot.add(x + S() * 0.4, y + 0.4 + R() * 1.4, z + S() * 0.4, { life: 0.7 + R() * 0.4, w0: 0.14, w1: 0.03, a: pal.core, b: pal.edge, vx: S() * 5, vy: 1 + R() * 3, vz: S() * 5, g: 9, drag: 1.5 })
    h.shells.now(SHELL.HEX, x, y + 1, z, 1.4, pal, 0.8, 0, 1)
  }
}

/**
 * What the whole picture does during a transformation: dark moment, shake, slow picture, and how far the
 * camera of the own player is turned to the front. Driven by sim ticks, so a frame strip shows the real thing.
 */
export class PowerMoment {
  /** 0..1 darkness and its colour */
  dim = 0
  tint: RGB = [0.5, 0.5, 0.8]
  /** how fast the picture runs: 1 normal */
  slow = 1
  /** shake to add this frame */
  shake = 0
  /** level of a burst of the own player this frame, else 0 */
  burst = 0
  /** 0 behind the hero .. 1 in front */
  cam = 0
  /** which way the camera swings, 0 = not */
  side = 0
  /** true in the first frame of the own transformation */
  begins = false
  private since = -1 // tick when the own windup began
  private back = -1 // tick when the camera started to go home
  private from = 0 // where the camera was then
  private slowT = 0
  private slowMax = 0
  private hit = 0

  onEvents(events: readonly SimEvent[], w: World): void {
    for (const e of events) {
      const f = w.fighters[e.f]
      if (e.kind !== 'transform' || f?.cast !== AWAKEN_CAST) continue
      const near = this.near(w, f)
      this.hit = Math.max(this.hit, near * (0.55 + e.a * 0.1))
      if (e.f === ME.id) {
        this.burst = e.a
        this.slowT = this.slowMax = 0.24 + e.a * 0.03
      }
    }
  }

  private near(w: World, f: Fighter): number {
    const m = w.fighters[ME.id]
    return !m || m === f ? 1 : clamp01(1.25 - Math.hypot(f.pos.x - m.pos.x, f.pos.y - m.pos.y, f.pos.z - m.pos.z) / 26)
  }

  update(w: World, alpha: number, dt: number): void {
    const now = w.tick + alpha - 1
    this.begins = false
    this.shake = this.hit
    if (this.hit === 0 && dt > 0) this.burst = 0
    this.hit = 0
    // the flash itself is quick, then everything that flies hangs in the air for a moment
    this.slow = this.slowT > 0 && this.slowT < this.slowMax - 0.07 ? 0.34 : 1
    this.slowT -= dt
    let want = 0
    for (const f of w.fighters) {
      if (f.act !== ACT.CAST || f.cast !== AWAKEN_CAST || f.castI !== -1) continue
      const own = f.id === ME.id
      const u = clamp01((f.castT + alpha - 1) / WINDUP)
      const k = this.near(w, f) * (own ? 0.95 : 0.5) * (0.6 * smooth(0, 0.5, u) + 0.4 * smooth(HUSH - 0.1, HUSH + 0.06, u))
      if (k > want) {
        want = k
        const c = formPal(f.hero, nextLevel(f), elementPal(elemOf(f)) ?? GOLD).edge
        const m = Math.max(c[0], c[1], c[2], 0.01)
        this.tint = [0.35 + (0.65 * c[0]) / m, 0.35 + (0.65 * c[1]) / m, 0.35 + (0.65 * c[2]) / m]
      }
      this.shake += this.near(w, f) * dt * (own ? 2.3 : 1.2) * u * (u > HUSH ? 0 : 1)
    }
    this.dim = want > this.dim ? want : this.dim * Math.exp(-dt * 5.5)
    if (this.dim < 0.004) this.dim = 0

    // the own camera: round to the front, hold, and home again with the burst
    const me = w.fighters[ME.id]
    const on = me !== undefined && me.act === ACT.CAST && me.cast === AWAKEN_CAST && me.castI === -1
    if (on && this.since < 0) {
      this.since = w.tick - me.castT
      this.back = -1
      this.begins = true
    }
    if (on) this.cam = smooth(0.02, 0.4, (now - this.since) / 60)
    else if (this.since >= 0) {
      if (this.back < 0) {
        this.back = now
        this.from = this.cam
      }
      const q = clamp01((now - this.back) / 60 / 0.46)
      // slow for the flash frame, then quickly home, soft at the end
      this.cam = this.from * (1 - q) ** 3 * (1 + 3 * q)
      if (q >= 1 || me === undefined || me.act === ACT.DEAD) {
        this.since = -1
        this.cam = 0
      }
    }
  }

  /** Free air for the camera, where other fighters count as walls. */
  around(w: World, clear: (o: Vector3, d: Vector3, max: number) => number): (o: Vector3, d: Vector3, max: number) => number {
    return (o, d, max) => {
      let t = clear(o, d, max)
      for (const f of w.fighters) {
        if (f.id === ME.id || f.act === ACT.DEAD || Math.abs(f.pos.y - o.y) > 3) continue
        const x = f.pos.x - o.x, z = f.pos.z - o.z
        const along = x * d.x + z * d.z
        if (along > 0 && along < t + 0.5 && Math.abs(x * d.z - z * d.x) < 0.7) t = Math.max(0, along - 0.6)
      }
      return t
    }
  }
}

const COIL = new Float32Array(16 * 3)
/** A line that runs around a body, from far and low to near and high. */
function spiral(x: number, y: number, z: number, a0: number, far: number, tall: number, live: number): Float32Array {
  for (let i = 0; i < 16; i++) {
    const u = i / 15, a = a0 + u * 4.2, d = 0.35 + (far - 0.35) * (1 - u) ** 1.4 * live
    COIL[i * 3] = x + Math.cos(a) * d
    COIL[i * 3 + 1] = y + 0.12 + u * u * tall
    COIL[i * 3 + 2] = z + Math.sin(a) * d
  }
  return COIL
}
