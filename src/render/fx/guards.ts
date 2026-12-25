// Blocking: every hero stops a hit in his own way. No common force field. Each style draws the stance (now) and what flies off
// when a hit lands on it (hit). Render only; the block itself is the same for all.
import type { Fighter } from '../../sim/fighter'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { AIR, energyPal, FIRE, GOLD, ICE, LIGHTNING, SHADOW, STORM, WATER, type Pal, type RGB } from './palette'
import { FUNNEL, SHELL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const NIGHT: RGB = [0.03, 0.012, 0.05]
const BLACK: RGB = [0.012, 0.01, 0.016]
const SUSANOO = energyPal(0x5a22c8, 0xb07cff)
const PETAL: RGB = [1.25, 0.62, 0.86], PETAL2: RGB = [0.8, 0.26, 0.5]
const HAKI: RGB = [0.05, 0.03, 0.09], HAKI2: RGB = [0.55, 0.1, 0.5]
const LEAFY = energyPal(0x2fae62, 0xb6ffce)
const BLOOD = energyPal(0x7d0d16, 0xff4a4a)
const DARKP = energyPal(0x3b1466, 0x9a5cff)
const ROOM = energyPal(0x2f8dff, 0xb9e6ff)
const STEEL: RGB = [1.5, 1.6, 1.75], STEEL2: RGB = [0.45, 0.6, 0.72]

/** What a style gets: the place in front of the chest, and the axes of the fighter (f forward, r right). */
type At = { x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; k: number; hit: number; seed: number; t: number; dt: number; pal: Pal; s: number }

export class Guards {
  constructor(private h: Hub, private v: Vfx) {}

  /** Every frame while the guard is up. k fades 0..1, hit is 1 just after a blocked hit and falls to 0. */
  now(f: Fighter, x: number, y: number, z: number, k: number, hit: number, seed: number, pal: Pal, scale: number, dt: number): void {
    const a: At = { x, y, z, fx: -Math.sin(f.facing), fz: -Math.cos(f.facing), rx: Math.cos(f.facing), rz: -Math.sin(f.facing), k, hit, seed, t: this.h.time, dt, pal, s: scale }
    ;(this.style[f.hero] ?? this.ki)(a)
  }

  /** A hit was stopped. */
  hit(f: Fighter, x: number, y: number, z: number, pal: Pal): void {
    const v = this.v, h = this.h, fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    const px = x + fx * 0.85, py = y + 1.15, pz = z + fz * 0.85
    h.cards.star.add(px, py, pz, { life: 0.1, w0: 0.8, w1: 1.4, a: [1.7, 1.7, 1.7], b: pal.mid, rot: R() * 6, add: 0.3 })
    switch (f.hero) {
      case 'boulder':
        v.pebbles(px, y + 0.6, pz, 9, 4, 0.12, y)
        v.dust(px, y, pz, 0.5)
        break
      case 'rukia': v.shards(px, py, pz, 9, 4, 0.2, y); break
      case 'gale': case 'yuno': for (let k = 0; k < 3; k++) v.swirl(px, py - 0.5 + k * 0.4, pz, 0.8 + R() * 0.4, AIR, 0.3, true, 0.08); break
      case 'zoro': case 'ichigo': case 'asta': case 'yami': case 'law': this.sparks(px, py, pz, fx, fz, 12); break
      case 'byakuya': this.petals(px, py, pz, 14, 4); break
      case 'tide': v.splash(px, py - 0.3, pz, 0.8); break
      case 'volt': case 'umbra': v.pieces(px, py, pz, 0.8, pal, fx, 0.2, fz); break
      default: v.pieces(px, py, pz, 0.45, pal, fx, 0.3, fz)
    }
  }

  private sparks(x: number, y: number, z: number, fx: number, fz: number, n: number): void {
    for (let i = 0; i < n; i++) this.h.cards.streak.add(x, y, z, { life: 0.16 + R() * 0.14, w0: 0.05, w1: 0.01, h0: 0.5, h1: 0.2, a: [1.9, 1.7, 1.1], b: [1.5, 0.7, 0.2], mode: MODE.ALONG, vx: fx * 4 + S() * 7, vy: R() * 6, vz: fz * 4 + S() * 7, g: 12, drag: 2, follow: true })
  }
  private petals(x: number, y: number, z: number, n: number, sp: number): void {
    for (let i = 0; i < n; i++) this.h.cards.leaf.add(x, y, z, { life: 0.6 + R() * 0.5, w0: 0.13, w1: 0.09, a: PETAL, b: PETAL2, add: 0, rot: R() * 6, spin: S() * 14, vx: S() * sp, vy: R() * sp * 0.8, vz: S() * sp, drag: 2, g: 1, flutter: 3 })
  }

  /** A point on the wheel in front of him: angle, radius, distance forward. */
  private w(a: At, an: number, r: number, d: number): [number, number, number] {
    const c = Math.cos(an) * r
    return [a.x + a.rx * c + a.fx * d, a.y + 1.1 * a.s + Math.sin(an) * r, a.z + a.rz * c + a.fz * d]
  }
  /** One blade across the body: from the middle, tilted by `an`. */
  private blade(a: At, an: number, len: number, wide: number, d: number, up: number, c1: RGB, c2: RGB, add: number): void {
    const dx = a.rx * Math.cos(an), dy = Math.sin(an), dz = a.rz * Math.cos(an)
    this.h.cards.streak.now(a.x + a.fx * d, a.y + up * a.s, a.z + a.fz * d, wide * a.k, len * a.k, MODE.ALONG, dx, dy, dz, 0, 0, a.seed, c1, c2, add, 1)
  }

  private readonly style: Record<string, (a: At) => void> = {
    // a wheel of fire turns in front of him
    ember: a => {
      const h = this.h, r = (0.62 + a.hit * 0.22) * a.k * a.s
      for (let i = 0; i < 12; i++) {
        const an = a.t * 7 + i * 0.5236
        const [x, y, z] = this.w(a, an, r, 0.72)
        // the flames lean back along the turn
        const la = an - 0.9
        h.cards.flame.now(x, y, z, 0.34 * a.k, (0.62 + a.hit * 0.4) * a.k, MODE.ALONG, a.rx * Math.cos(la), Math.sin(la), a.rz * Math.cos(la), 0, 0.12, a.seed + i, FIRE.core, FIRE.edge, 0, 1.8)
      }
      const [cx, cy, cz] = this.w(a, 0, 0, 0.72)
      h.cards.ring.now(cx, cy, cz, r * 2.2, r * 2.2, MODE.FLAT, a.fx, 0.001, a.fz, a.t * 5, 0.4, a.seed, FIRE.core, FIRE.mid, 0.4, 0.9 * a.k)
      h.light(cx, cy, cz, FIRE.light, 18 * a.k + a.hit * 40, 7)
    },
    // a whirlpool stands in front of him: two arms of water and foam
    tide: a => {
      const h = this.h, r = (0.95 + a.hit * 0.15) * a.k * a.s
      for (let b = 0; b < 3; b++) h.tubes.now((u, o) => {
        const an = -a.t * 6 + b * 2.094 + u * 4.2
        const [x, y, z] = this.w(a, an, r * (0.14 + u * 0.86), 0.78 - u * u * 0.22)
        o.set(x, y, z)
      }, u => (0.1 * Math.sin(Math.min(1, u * 0.94 + 0.04) * Math.PI) ** 0.7 + 0.012 + a.hit * 0.03) * a.k, b === 2 ? WATER.core : WATER.mid)
      const [cx, cy, cz] = this.w(a, 0, 0, 0.7)
      h.cards.ring.now(cx, cy, cz, r * 2.1, r * 2.1, MODE.FLAT, a.fx, 0.001, a.fz, -a.t * 4, 0.5, a.seed, WATER.core, WATER.edge, 0.2, 0.85 * a.k)
      if (R() < a.dt * 14) h.cards.dot.add(...this.w(a, R() * 6.28, r, 0.7), { life: 0.5, w0: 0.09, w1: 0.03, a: WATER.core, b: WATER.mid, vy: 1.4, g: 9, vx: S(), vz: S() })
    },
    // slabs of rock come up out of the floor and close to a wall
    boulder: a => {
      const h = this.h
      for (let i = 0; i < 7; i++) {
        const q = (i - 3) * 0.33, up = Math.min(1, a.k * 1.5 - Math.abs(i - 3) * 0.1)
        if (up <= 0) continue
        const tall = (1.05 - Math.abs(i - 3) * 0.13 + (i % 2) * 0.12) * a.s
        const d = 0.95 * Math.cos(q), o = 0.95 * Math.sin(q) * 1.25
        const jolt = a.hit * 0.1 * Math.sin(a.t * 70 + i * 2)
        const c = rockColor(i)
        h.solid[i % 2 ? 'rock1' : 'rock0'].now(a.x + a.fx * (d - jolt) + a.rx * o, a.y - 0.75 + up * (tall * 0.62 + 0.6), a.z + a.fz * (d - jolt) + a.rz * o, 0.12 * Math.sin(i * 3), Math.atan2(a.fx, a.fz) + q, 0.1 * Math.cos(i * 5), 0.4, tall * 0.72, 0.22, c[0], c[1], c[2])
      }
      if (a.k < 0.8 && R() < 0.4) this.v.pebbles(a.x + a.fx * 0.9, a.y, a.z + a.fz * 0.9, 1, 2.4, 0.09, a.y)
    },
    // a small storm: wind blades cross in front of him
    gale: a => this.wind(a, AIR, STORM),
    yuno: a => this.wind(a, LEAFY, LEAFY),
    // a cage of current: arcs jump between points of a wheel
    volt: a => {
      const h = this.h, p = LIGHTNING, r = (0.86 + a.hit * 0.16) * a.k * a.s, st = Math.floor(a.t * 16)
      for (let i = 0; i < 6; i++) {
        const a0 = i * 1.047 + a.t * 2.2, a1 = a0 + 1.047 * (1 + ((st + i) % 2))
        const [x0, y0, z0] = this.w(a, a0, r, 0.72)
        h.cards.dot.now(x0, y0, z0, 0.2 * a.k, 0.2 * a.k, MODE.FACE, 0, 1, 0, 0, 0, i, p.core, p.mid, 0.8, 1)
        if (R() < a.dt * 22) {
          const [x1, y1, z1] = this.w(a, a1, r, 0.72)
          this.v.bolt(x0, y0, z0, x1, y1, z1, p, 0.035 + a.hit * 0.03, 0.07)
        }
      }
      const [cx, cy, cz] = this.w(a, 0, 0, 0.72)
      h.cards.ring.now(cx, cy, cz, r * 2.2, r * 2.2, MODE.FLAT, a.fx, 0.001, a.fz, a.t * 6, 0.55, a.seed, p.core, p.edge, 0.7, 0.85 * a.k)
      h.cards.glow.now(cx, cy, cz, r * 2, r * 2, MODE.FACE, 0, 1, 0, 0, 0.1, 0, p.mid, p.edge, 1, (0.25 + a.hit * 0.4) * a.k)
      h.light(cx, cy, cz, p.light, 16 * a.k + a.hit * 40, 7)
    },
    // a dark moon with a burning rim: it eats the blow
    umbra: a => {
      const h = this.h, p = SHADOW, r = (0.8 + a.hit * 0.14) * a.k * a.s
      const [cx, cy, cz] = this.w(a, 0, 0, 0.74)
      h.blobs.now(cx, cy, cz, r * 0.62, p, a.seed, 0.4, 1.2, -0.3, a.fx, 0, a.fz, 0, 0, 0.12)
      h.cards.ring.now(cx, cy, cz, r * 2, r * 2, MODE.FLAT, a.fx, 0.001, a.fz, -a.t * 2, 0.3, a.seed, p.core, p.mid, 0.5, a.k)
      for (let i = 0; i < 8; i++) {
        const an = -a.t * 3 + i * 0.785, la = an - 1.2, [x, y, z] = this.w(a, an, r, 0.72)
        h.cards.flame.now(x, y, z, 0.24 * a.k, (0.42 + a.hit * 0.3) * a.k, MODE.ALONG, a.rx * Math.cos(la), Math.sin(la), a.rz * Math.cos(la), 0, 0.12, a.seed + i, p.core, p.mid, 0, 1.5)
      }
      h.light(cx, cy, cz, p.light, 14 * a.k + a.hit * 34, 7)
    },
    // --- Challengers: what they block with in their own story
    goku: a => this.ki(a),
    vegeta: a => this.ki(a),
    // he does not move; the air in front of him glows and pushes back
    jiren: a => {
      const h = this.h, [x, y, z] = this.w(a, 0, 0, 0.8), p = a.pal
      for (let i = 0; i < 3; i++) {
        const u = (a.t * 1.3 + i / 3) % 1
        h.cards.ring.now(x + a.fx * u * 0.5, y, z + a.fz * u * 0.5, (0.5 + u * 1.7) * a.k, (0.5 + u * 1.7) * a.k, MODE.FLAT, a.fx, 0.001, a.fz, a.t, 0.45 + u * 0.4, a.seed + i, p.core, p.edge, 0.5, (1 - u) * a.k)
      }
      h.cards.glow.now(x, y, z, 1.5 * a.k * (1 + a.hit), 1.5 * a.k * (1 + a.hit), MODE.FACE, 0, 1, 0, 0, 0.1, 0, p.mid, p.edge, 0.8, 0.5)
    },
    // the chakra of the fox closes around him
    naruto: a => {
      this.h.funnels.now(FUNNEL.AURA, a.x, a.y - 0.03, a.z, 0.95 * a.s, 2.3 * a.s, a.pal, a.seed, a.k, 0.5, 0, 0.05)
      this.h.shells.now(SHELL.BUBBLE, a.x, a.y + 1, a.z, (1.15 + a.hit * 0.1) * a.s, a.pal, 0.6 * a.k, 0, a.seed)
      this.h.light(a.x, a.y + 1, a.z, a.pal.light, 18 * a.k, 6)
    },
    // the ribs of Susanoo
    sasuke: a => {
      const h = this.h
      for (let i = 0; i < 5; i++) for (const sd of [-1, 1]) {
        const y0 = a.y + (0.55 + i * 0.27) * a.s, wide = (0.82 - Math.abs(i - 2) * 0.07 + a.hit * 0.08) * a.s
        h.tubes.now((u, o) => {
          const q = Math.PI * (1 - u * 0.93) // from the spine to the front
          o.set(a.x + a.rx * Math.sin(q) * wide * sd + a.fx * -Math.cos(q) * -0.75 * -1, y0 + Math.sin(u * 3.1) * 0.1 - u * 0.12, a.z + a.rz * Math.sin(q) * wide * sd + a.fz * -Math.cos(q) * -0.75 * -1)
        }, u => (0.062 - 0.04 * u) * a.k, i % 2 ? SUSANOO.mid : SUSANOO.edge)
      }
      h.funnels.now(FUNNEL.AURA, a.x, a.y - 0.03, a.z, 1.05 * a.s, 2.5 * a.s, SUSANOO, a.seed, 0.8 * a.k, 0.35, 0, 0.05)
      h.light(a.x, a.y + 1.2, a.z, SUSANOO.light, 16 * a.k, 6)
    },
    // Armament Haki: black arms, dark lightning
    luffy: a => {
      const h = this.h, [x, y, z] = this.w(a, 0, 0, 0.55)
      h.cards.star.now(x, y, z, 1.5 * a.k * (1 + a.hit * 0.4), 1.5 * a.k * (1 + a.hit * 0.4), MODE.FACE, 0, 1, 0, a.t * 0.7, 0.2, a.seed, BLACK, HAKI, 0, 0.8)
      for (let i = 0; i < 5; i++) {
        const an = a.seed + i * 1.257 + Math.floor(a.t * 14 + i) * 2.4
        const [px, py, pz] = this.w(a, an, 0.55 * a.s, 0.55)
        h.cards.streak.now(px, py, pz, 0.07, 0.75 * a.k, MODE.ALONG, a.rx * Math.cos(an) + S() * 0.5, Math.sin(an), a.rz * Math.cos(an) + S() * 0.5, 0, 0.1, i, BLACK, HAKI2, 0.2, 1)
      }
    },
    // three swords, crossed
    zoro: a => {
      for (const [an, up] of [[0.75, 1.15], [Math.PI - 0.75, 1.15], [0.04, 1.5]] as const) this.blade(a, an, 1.75, 0.13 + a.hit * 0.06, 0.62, up, STEEL, STEEL2, 0.35)
      if (a.hit > 0.5) this.h.cards.glow.now(...this.w(a, 0, 0, 0.65), 1.2, 1.2, MODE.FACE, 0, 1, 0, 0, 0.1, 0, [1.7, 1.5, 1], [1.2, 0.6, 0.2], 1, 0.6)
    },
    // a burning leg cuts a half circle
    sanji: a => {
      for (let i = 0; i < 9; i++) {
        const an = -0.35 + i * 0.32 + Math.sin(a.t * 9) * 0.05
        const [x, y, z] = this.w(a, an, 0.85 * a.k * a.s, 0.6)
        this.h.cards.flame.now(x, y - 0.45, z, 0.3 * a.k, (0.55 + a.hit * 0.35) * a.k, MODE.ALONG, a.rx * Math.cos(an), Math.sin(an), a.rz * Math.cos(an), 0, 0.12, a.seed + i, FIRE.core, FIRE.edge, 0, 1.8)
      }
    },
    // the flat of the black blade, with the edge of Getsuga
    ichigo: a => {
      this.blade(a, 1.15, 2.3, 0.34, 0.62, 1.1, BLACK, NIGHT, 0)
      this.blade(a, 1.15, 2.4, 0.09 + a.hit * 0.08, 0.68, 1.1, BLOOD.core, BLOOD.edge, 0.4)
      this.h.funnels.now(FUNNEL.AURA, a.x, a.y, a.z, 0.8, 2.1, BLOOD, a.seed, 0.45 * a.k, 0.4, 0, 0.05)
    },
    // a thousand petals flow in front of him
    byakuya: a => {
      for (let i = 0; i < 34; i++) {
        const an = a.t * (1.6 + (i % 3) * 0.5) + i * 0.77, r = (0.35 + ((i * 7) % 10) * 0.075) * a.k * a.s
        const [x, y, z] = this.w(a, an, r, 0.75 + Math.sin(an * 2 + i) * 0.14)
        this.h.cards.leaf.now(x, y, z, 0.17, 0.17, MODE.FACE, 0, 1, 0, an * 2 + i, 0.2, 5 + (i % 3), PETAL, PETAL2, 0, a.k)
      }
      if (R() < a.dt * 12) this.petals(...this.w(a, R() * 6.28, 0.7, 0.7), 1, 1.2)
    },
    // a fan of ice
    rukia: a => {
      for (let i = 0; i < 9; i++) {
        const an = 0.25 + i * 0.33, l = (0.75 + (i % 2) * 0.25) * a.k * a.s
        const x = a.x + a.fx * 0.8 + a.rx * Math.cos(an) * 0.35, z = a.z + a.fz * 0.8 + a.rz * Math.cos(an) * 0.35
        this.h.solid[i % 2 ? 'crystal0' : 'crystal1'].along(x, a.y + 0.7 + Math.sin(an) * 0.45, z, a.rx * Math.cos(an) + a.fx * 0.2, Math.sin(an) + 0.1, a.rz * Math.cos(an) + a.fz * 0.2, i, 0.55 * a.k, l, 0.55 * a.k, 1, 1, 1)
      }
      this.h.light(a.x + a.fx, a.y + 1, a.z + a.fz, ICE.light, 9 * a.k, 5)
    },
    // the wide anti-magic sword as a shield
    asta: a => {
      this.blade(a, 1.45, 2.3, 0.62, 0.66, 1.05, BLACK, NIGHT, 0)
      this.blade(a, 1.45, 2.4, 0.1 + a.hit * 0.12, 0.72, 1.05, BLOOD.core, BLOOD.edge, 0.3)
      for (let i = 0; i < 3; i++) this.h.cards.flame.now(a.x + a.fx * 0.7 + a.rx * (i - 1) * 0.3, a.y + 0.2, a.z + a.fz * 0.7 + a.rz * (i - 1) * 0.3, 0.3 * a.k, 0.9 * a.k, MODE.UP, 0, 1, 0, 0, 0.15, a.seed + i, HAKI, BLACK, 0, 1.4)
    },
    // a disc of darkness that swallows the hit
    yami: a => {
      const h = this.h, [x, y, z] = this.w(a, 0, 0, 0.78), r = (1.7 + a.hit * 0.35) * a.k * a.s
      h.cards.dot.now(x, y, z, r * 1.1, r * 1.1, MODE.FLAT, a.fx, 0.001, a.fz, 0, 0.1, 0, BLACK, NIGHT, 0, 0.92)
      h.cards.ring.now(x, y, z, r, r, MODE.FLAT, a.fx, 0.001, a.fz, a.t * 3, 0.3, a.seed, DARKP.core, DARKP.edge, 0.4, a.k)
      h.cards.ring.now(x, y, z, r * 0.68, r * 0.68, MODE.FLAT, a.fx, 0.001, a.fz, -a.t * 5, 0.5, a.seed + 2, DARKP.mid, DARKP.edge, 0.4, a.k)
    },
    // Room: a thin blue sphere, and the sword up
    law: a => {
      this.h.shells.now(SHELL.BUBBLE, a.x, a.y + 1, a.z, (1.45 + a.hit * 0.12) * a.k * a.s, ROOM, 0.85 * a.k, 0, a.seed)
      this.blade(a, 1.25, 1.9, 0.11 + a.hit * 0.06, 0.6, 1.15, STEEL, ROOM.edge, 0.35)
      this.h.cards.ring.now(a.x, a.y + 0.06, a.z, 3 * a.k, 3 * a.k, MODE.FLAT, 0, 1, 0, a.t, 0.6, a.seed, ROOM.core, ROOM.edge, 0.4, 0.8 * a.k)
    },
    // his partner's Fire Spin around them
    ash: a => {
      for (let i = 0; i < 12; i++) {
        const an = a.t * 5 + i * 0.5236, u = (i % 3) / 2
        this.h.cards.flame.now(a.x + Math.cos(an) * 0.95 * a.k, a.y + u * 1.1, a.z + Math.sin(an) * 0.95 * a.k, 0.36 * a.k, (0.6 + a.hit * 0.4) * a.k, MODE.UP, 0, 1, 0, 0, 0.12, a.seed + i, FIRE.core, FIRE.edge, 0, 1.6)
      }
    },
  }

  private wind(a: At, p: Pal, edge: Pal): void {
    const h = this.h, r = (0.85 + a.hit * 0.2) * a.k * a.s
    for (let i = 0; i < 6; i++) {
      const an = a.t * (i % 2 ? 9 : -8) + i * 1.047
      const [x, y, z] = this.w(a, an, r * (i % 2 ? 1 : 0.62), 0.75 + (i % 3) * 0.05)
      h.energy.crescent.along(x, y, z, a.rx * Math.cos(an), Math.sin(an), a.rz * Math.cos(an), 0, 0.42 * a.k, 0.42 * a.k, 0.6, p.mid[0], p.mid[1], p.mid[2])
    }
    const [cx, cy, cz] = this.w(a, 0, 0, 0.75)
    for (let i = 0; i < 3; i++) h.cards.ring.now(cx + a.fx * i * 0.09, cy, cz + a.fz * i * 0.09, r * (2.2 - i * 0.5), r * (2.2 - i * 0.5), MODE.FLAT, a.fx, 0.001, a.fz, a.t * (8 - i * 3), 0.5, a.seed + i * 2, p.core, edge.edge, 0.25, 0.8 * a.k)
    if (R() < a.dt * 10) this.v.swirl(cx, cy - 0.5 + R(), cz, r, p, 0.25, true, 0.05)
  }

  /** Ki heroes: the own aura flares up and bends the hit away. */
  private readonly ki = (a: At): void => {
    const p = a.pal === WATER ? GOLD : a.pal, h = this.h
    h.funnels.now(FUNNEL.AURA, a.x, a.y - 0.03, a.z, 0.9 * a.s, 2.35 * a.s, p, a.seed, a.k, 0.5, 0, 0.05)
    const [x, y, z] = this.w(a, 0, 0, 0.6)
    h.cards.star.now(x, y, z, (1.1 + a.hit * 0.9) * a.k, (1.1 + a.hit * 0.9) * a.k, MODE.FACE, 0, 1, 0, a.t * 2, 0.15, a.seed, p.core, p.edge, 0.4, 0.8 * a.k)
    if (R() < a.dt * 9) h.cards.streak.add(x + S() * 0.6, y + S() * 0.6, z, { life: 0.14, w0: 0.05, w1: 0.02, h0: 0.6, h1: 0.3, a: LIGHTNING.core, b: p.edge, mode: MODE.ALONG, ax: S(), ay: S(), az: S(), add: 0.6 })
  }
}
