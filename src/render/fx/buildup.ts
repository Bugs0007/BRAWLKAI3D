// The build-up of the element attacks: the caster calls the element, it gathers, takes its shape, and only then it flies.
// u runs from 0 to 1 over the wind up of the sim. Three beats: call (0..0.3, it comes out of the world), shape (0.3..0.8, it grows),
// hold (0.8..1, everything pulls in and stands still for a breath, so the release reads as a release). Render only.
import type { Shot } from '../../sim/abilities/engine'
import type { Ability } from '../../data/heroes/types'
import type { Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, DIRT, FIRE, ICE, WATER } from './palette'
import type { SpecialShots } from './shots'
import { FUNNEL, SHELL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const sat = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const smooth = (x: number): number => { const t = sat(x); return t * t * (3 - 2 * t) }
/** 0 before a, 1 after b */
const part = (u: number, a: number, b: number): number => sat((u - a) / (b - a))
const back = (x: number): number => { const t = sat(x) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t }
/** same numbers every frame for part k of fighter id */
const rnd = (id: number, k: number): number => { const v = Math.sin(id * 91.7 + k * 47.31) * 43758.5; return v - Math.floor(v) }

type At = { x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; u: number; was: number; dt: number; g: number; id: number }

/** Build-ups that come out of the floor */
const FLOOR = new Set(['FAULT LINE', 'STONE PILLAR', 'WALL OF STONE', 'PHOENIX VOLLEY', 'FIRE RING', 'ICE WALL', 'FROST POOL', 'TIDAL WAVE'])

export class Buildup {
  private last = new Map<number, number>()
  constructor(private h: Hub, private v: Vfx, private special: SpecialShots) {}

  /** Draws the wind up. False: this attack has no build-up of its own. (x, y, z): the drawn feet, (fx, fz): where he looks. */
  draw(w: World, f: Fighter, ab: Ability, u: number, x: number, y: number, z: number, fx: number, fz: number, dt: number): boolean {
    const was = f.castT <= 2 ? -1 : this.last.get(f.id) ?? -1
    this.last.set(f.id, u)
    const a: At = { x, y, z, fx, fz, rx: -fz, rz: fx, u, was: was > u ? -1 : was, dt, g: this.h.groundAt(x, z, y - 0.5), id: f.id }
    if (FLOOR.has(ab.name) && !this.h.footing(x, y, z)) return false // in the air: only the hands gather the power
    switch (ab.name) {
      case 'BOULDER TOSS': this.toss(a); return true
      case 'FAULT LINE': this.fault(a); return true
      case 'STONE PILLAR': this.quake(a, 0.2, 1.3); return true
      case 'WALL OF STONE': this.quake(a, 4, 2.4); return true
      case 'PHOENIX VOLLEY': this.volley(a, f, w.tick); return true
      case 'COMET DIVE': case 'PROPEL': this.jet(a); return true
      case 'FIRE RING': this.ring(a); return true
      case 'ICE LANCES': this.lances(a, f, w.tick); return true
      case 'TIDAL WAVE': this.tide(a, f, w.tick); return true
      case 'ICE WALL': this.frost(a, 3.6, 1.8); return true
      case 'FROST POOL': this.frost(a, 4, 2.6); return true
      case 'WIND BLADES': this.blades(a); return true
      case 'TORNADO': this.twister(a); return true
      case 'SKY PIERCER': this.drill(a); return true
      default: return false
    }
  }

  /** true once, in the frame in which u passes k */
  private at(a: At, k: number): boolean {
    return a.was < k && a.u >= k
  }

  private crack(x: number, z: number, y: number, r: number, glow?: [number, number, number]): void {
    this.h.decals.add(x, y, z, { tile: TILE.CRACK, r, life: 5, color: [0.05, 0.035, 0.03], alpha: 0.9, ...(glow ? { glow, glowLife: 0.8 } : {}) })
  }

  // ---- earth ------------------------------------------------------------------------------------------
  /** The ground cracks, a rock tears itself out in front of him, climbs over his hands, smaller stones fly in and lock on. */
  private toss(a: At): void {
    const { h, v } = this, t = h.time
    const px = a.x + a.fx * 1.15, pz = a.z + a.fz * 1.15, g = h.groundAt(px, pz, a.y)
    if (this.at(a, 0.02)) {
      this.crack(px, pz, g, 1.1)
      v.dust(px, g, pz, 0.6, DIRT)
      v.pebbles(px, g, pz, 6, 3.5, 0.1)
    }
    if (this.at(a, 0.24)) {
      this.crack(px, pz, g, 1.7)
      v.dust(px, g, pz, 1.1, DIRT)
      v.pebbles(px, g, pz, 14, 6, 0.16)
      h.punch = Math.max(h.punch, 0.12)
    }
    // out of the ground, up, and back over the head
    const rise = part(a.u, 0.12, 0.62), up = smooth(rise), over = smooth(part(a.u, 0.42, 0.78)), hold = part(a.u, 0.8, 1)
    const grow = 0.42 + 0.86 * smooth(part(a.u, 0.2, 0.85))
    const shake = (0.05 * (1 - rise) + 0.03 * hold) * Math.sin(t * 60)
    const bx = px + (a.x - a.fx * 0.25 - px) * over + shake, bz = pz + (a.z - a.fz * 0.25 - pz) * over
    const by = g - 0.75 + (a.y + 2.75 - g + 0.75) * up + 0.05 * Math.sin(t * 3)
    const c = rockColor(3)
    h.solid.rock0.now(bx, by, bz, 0.4 + t * 0.7, a.id, t * 0.4, grow, grow, grow, c[0], c[1], c[2])
    // the small ones: each leaves the ground at its own time, circles in and snaps to the big one
    for (let k = 0; k < 11; k++) {
      const s = 0.22 + rnd(a.id, k) * 0.4, q = part(a.u, s, s + 0.34)
      if (q <= 0) continue
      const e = q * q, an = k * 2.4 + t * (1.4 + 2.2 * q), d = (2.3 - 1.0 * rnd(a.id, k + 20)) * (1 - e) + grow * 0.92 * e
      const fromY = g - 0.1, toY = by + Math.sin(k * 1.7) * grow * 0.7
      const sz = (0.12 + rnd(a.id, k + 40) * 0.2) * Math.min(1, q * 5), k2 = rockColor(k)
      h.solid[k % 2 ? 'rock0' : 'rock1'].now(a.x + (bx - a.x) * e + Math.cos(an) * d, fromY + (toY - fromY) * smooth(q), a.z + (bz - a.z) * e + Math.sin(an) * d, an, an * 1.3, k, sz, sz, sz, k2[0], k2[1], k2[2])
    }
    // earth runs down from it
    for (let k = emitN(a.dt * 46 * h.amount * (1 - hold)); k > 0; k--) h.blobs.add(bx + S() * grow * 0.7, by - grow * 0.5, bz + S() * grow * 0.7, { pal: DIRT, lit: 1, r0: 0.12, r1: 0.34, life: 0.5, vx: S() * 0.4, vy: -1.4, vz: S() * 0.4, amp: 0.4, flow: 0.1 })
    if (emitN(a.dt * 26)) v.pebbles(bx, by - grow * 0.6, bz, 1, 0.8, 0.07, g)
    if (this.at(a, 0.82)) {
      // it locks: a short clap of dust all round
      h.cards.ring.add(bx, by, bz, { life: 0.2, w0: grow * 3.6, w1: grow * 1.6, a: [1.1, 0.95, 0.75], b: [0.5, 0.38, 0.26], add: 0.3 })
      v.pebbles(bx, by, bz, 8, 2.5, 0.08)
    }
  }

  /** The floor hums: stones lift off it around him, green light creeps along the cracks to his feet. Then he stamps. */
  private fault(a: At): void {
    const { h, v } = this, t = h.time
    for (const [k, r] of [[0.05, 1], [0.35, 1.6], [0.65, 2.3]] as const) if (this.at(a, k)) {
      this.crack(a.x + a.fx * r * 0.35, a.z + a.fz * r * 0.35, a.g, r, [0.4, 2, 0.25])
      v.pebbles(a.x, a.g, a.z, 5, 3, 0.1)
      v.dust(a.x, a.g, a.z, 0.4 + r * 0.2, DIRT)
    }
    const lift = smooth(part(a.u, 0.1, 0.75)), drop = part(a.u, 0.9, 1)
    for (let k = 0; k < 14; k++) {
      const an = k * 2.399 + 0.4 * Math.sin(t + k), d = 0.9 + rnd(a.id, k) * 1.5, s = (0.09 + rnd(a.id, k + 9) * 0.17) * Math.min(1, a.u * 5), c = rockColor(k)
      const hy = (0.25 + rnd(a.id, k + 30) * 1.1) * lift * (1 - drop * drop) + 0.03 * Math.sin(t * 22 + k)
      h.solid[k % 2 ? 'rock0' : 'rock1'].now(a.x + Math.cos(an) * d, a.g + 0.05 + hy, a.z + Math.sin(an) * d, t * 1.5 + k, k, t + k, s, s, s, c[0], c[1], c[2])
    }
    h.light(a.x, a.g + 0.4, a.z, 0x8cf05a, 10 + 26 * a.u, 5)
  }

  /** The place where the stone will come up moves first: it cracks, jumps and smokes. */
  private quake(a: At, away: number, wide: number): void {
    const { h, v } = this
    const px = a.x + a.fx * away, pz = a.z + a.fz * away, g = h.groundAt(px, pz, a.y + 0.6)
    for (const [k, r] of [[0.05, 0.8], [0.5, 1.4]] as const) if (this.at(a, k)) for (const s of wide > 2 ? [-1, 0, 1] : [0]) this.crack(px + a.rx * s * wide * 0.7, pz + a.rz * s * wide * 0.7, g, r)
    for (let k = 0; k < 9; k++) {
      const s = (k / 8) * 2 - 1, q = part(a.u, 0.1 + rnd(a.id, k) * 0.35, 1), e = (0.18 + rnd(a.id, k + 5) * 0.2) * Math.min(1, q * 3), c = rockColor(k)
      if (q <= 0) continue
      h.solid.rock0.now(px + a.rx * s * wide * 0.8 + S() * 0.015, g - 0.14 + 0.34 * q * q + 0.03 * Math.abs(Math.sin(h.time * 38 + k)), pz + a.rz * s * wide * 0.8, k, k * 2, k, e, e, e, c[0], c[1], c[2])
    }
    if (emitN(a.dt * 50 * (0.3 + a.u))) v.pebbles(px + a.rx * S() * wide * 0.8, g, pz + a.rz * S() * wide * 0.8, 1, 1.5 + 3 * a.u, 0.08, g)
    if (emitN(a.dt * 16)) v.puff(px + a.rx * S() * wide * 0.8, g, pz + a.rz * S() * wide * 0.8, S() * 0.6, S() * 0.6, 0.2)
  }

  // ---- fire -------------------------------------------------------------------------------------------
  private fake(id: number, r: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, born: number): Shot {
    return { id, r, x, y, z, dx, dy, dz, born, life: 600, hold: -1, burn: 0 } as unknown as Shot
  }

  /** Five flames catch one after the other in a fan behind his shoulders. Each opens its wings. All look at the enemy. */
  private volley(a: At, f: Fighter, tick: number): void {
    const { h, v } = this
    const hold = part(a.u, 0.82, 1)
    for (let k = 0; k < 5; k++) {
      const s = 0.08 + k * 0.13, q = part(a.u, s, s + 0.26)
      if (q <= 0) continue
      const an = ((k - 2) / 2) * 1.25, d = 1.45 - 0.25 * hold
      const bx = a.x + a.rx * Math.sin(an) * d - a.fx * (0.45 + 0.35 * hold), by = a.y + 1.15 + Math.cos(an) * d * 0.95 + 0.05 * Math.sin(h.time * 5 + k), bz = a.z + a.rz * Math.sin(an) * d - a.fz * (0.45 + 0.35 * hold)
      if (this.at(a, s)) {
        h.cards.star.add(bx, by, bz, { life: 0.12, w0: 0.5, w1: 1.1, a: [1.6, 1.4, 1], b: FIRE.edge, rot: R() * 6, add: 0.2 })
        v.embers(bx, by, bz, 5, 2.2)
      }
      // a spark runs from his chest to its place, then it burns there
      if (q < 0.45) {
        const m = smooth(q / 0.45)
        h.blobs.now(a.x + (bx - a.x) * m, a.y + 1.2 + (by - a.y - 1.2) * m + 0.3 * Math.sin(m * 3.14), a.z + (bz - a.z) * m, 0.13 + 0.05 * m, FIRE, k, 0.4, 1.4, 0.2, 0, 1, 0, 0.8)
      } else this.special.draw(this.fake(9000 + a.id * 10 + k, 0.4 * back((q - 0.45) / 0.55), bx, by, bz, a.fx, 0.05, a.fz, tick - 30), 'firebird', FIRE, 0, tick, a.dt)
    }
    h.light(a.x, a.y + 1.8, a.z, FIRE.light, 10 + 34 * a.u, 7)
    void f
  }

  /** Fire wraps his fists and is pushed down into the floor. */
  private jet(a: At): void {
    const { h, v } = this, k = smooth(a.u)
    for (const s of [-1, 1]) h.blobs.now(a.x + a.rx * s * 0.42 - a.fx * 0.25, a.y + 0.75, a.z + a.rz * s * 0.42 - a.fz * 0.25, 0.12 + 0.2 * k, FIRE, s + 3, 0.5, 1.6, 0.25, 0, -1, 0, 0.5 + k)
    if (this.at(a, 0.05)) v.dust(a.x, a.g, a.z, 0.5)
    if (emitN(a.dt * 60 * h.amount)) h.blobs.add(a.x + S() * 0.5, a.g + 0.1, a.z + S() * 0.5, { pal: FIRE, r0: 0.16, r1: 0.05, life: 0.3, vx: S() * 3, vy: 1.4, vz: S() * 3, drag: 3, g: -3, stretch: 0.8 })
    h.light(a.x, a.y + 0.6, a.z, FIRE.light, 30 * k, 6)
  }

  /** Three flames chase each other round his feet, faster and tighter, and leave a burning line. */
  private ring(a: At): void {
    const { h, v } = this, t = h.time
    const r = 2.3 - 1.3 * smooth(part(a.u, 0.35, 1))
    for (let k = 0; k < 3; k++) {
      const an = k * 2.094 + a.u * a.u * 11
      const px = a.x + Math.cos(an) * r, pz = a.z + Math.sin(an) * r, s = 0.16 + 0.22 * a.u
      h.blobs.now(px, a.g + 0.25, pz, s, FIRE, k, 0.5, 1.5, 0.2, Math.sin(an), 0.6, -Math.cos(an), 1.4)
      for (let q = emitN(a.dt * 60 * h.amount); q > 0; q--) h.blobs.add(px, a.g + 0.12, pz, { pal: FIRE, r0: s * 0.75, r1: 0.05, life: 0.42, vx: S() * 0.4, vy: 1.6 + R(), vz: S() * 0.4, g: -2, stretch: 0.7 })
    }
    if (emitN(a.dt * 30)) v.embers(a.x + S(), a.g + 0.3, a.z + S(), 1, 2.5)
    h.light(a.x, a.g + 0.8, a.z, FIRE.light, 14 + 34 * a.u, 7)
    void t
  }

  // ---- water ------------------------------------------------------------------------------------------
  /** Three streams climb out of the ground, roll into balls beside her head, and freeze to lances one by one. */
  private lances(a: At, f: Fighter, tick: number): void {
    const { h, v } = this, t = h.time
    const seat = [[-0.95, 1.55], [0, 2.45], [0.95, 1.55]] as const, hold = part(a.u, 0.85, 1)
    seat.forEach(([sx, sy], k) => {
      const s = 0.04 + k * 0.1, run = part(a.u, s, s + 0.38), ice = part(a.u, s + 0.42, s + 0.62)
      if (run <= 0) return
      const px = a.x + a.rx * sx - a.fx * (0.1 + 0.3 * hold), py = a.y + sy + 0.05 * Math.sin(t * 4 + k * 2), pz = a.z + a.rz * sx - a.fz * (0.1 + 0.3 * hold)
      const ox = a.x + a.rx * (sx * 1.6) + a.fx * 0.9, oz = a.z + a.rz * (sx * 1.6) + a.fz * 0.9
      if (this.at(a, s)) v.splash(ox, a.g, oz, 0.5)
      if (ice < 1) {
        // the stream: from the ground, around her, into the ball. Its tail follows after the ball is full
        const tail = part(a.u, s + 0.2, s + 0.46), head = smooth(run)
        if (tail < 1) h.tubes.now((q, o) => {
          const m = tail + (head - tail) * q, an = 2.6 * m + k * 2
          const wide = 0.5 * Math.sin(m * 3.1416)
          o.set(ox + (px - ox) * m + Math.cos(an) * wide, a.g + (py - a.g) * smooth(m) + 0.1 * Math.sin(m * 9 + t * 8), oz + (pz - oz) * m + Math.sin(an) * wide)
        }, q => 0.075 * Math.sin(Math.min(1, q * 1.02) * 3.1416) ** 0.6 + 0.004, WATER.mid)
        if (run > 0.55) h.blobs.now(px, py, pz, 0.24 * smooth(part(run, 0.55, 1)) * (1 - ice * 0.7), WATER, k, 0.24, 1.2, 0.05)
      }
      if (ice > 0) {
        if (this.at(a, s + 0.42)) {
          v.shards(px, py, pz, 6, 2.2, 0.12, a.g)
          h.cards.star.add(px, py, pz, { life: 0.12, w0: 0.4, w1: 0.95, a: [1.3, 1.5, 1.6], b: ICE.edge, rot: R() * 6, add: 0.25 })
        }
        const b = back(ice), l = 1.3
        this.special.draw(this.fake(9100 + a.id * 10 + k, 0.35, px + a.fx * l, py, pz + a.fz * l, a.fx, 0, a.fz, tick - b * 7), 'icelance', ICE, 0, tick, a.dt)
      }
    })
    if (emitN(a.dt * 14)) v.steam(a.x + S(), a.g + 0.2, a.z + S(), 0.3)
    h.light(a.x, a.y + 1.6, a.z, ICE.light, 6 + 20 * a.u, 6)
    void f
  }

  /** The sea stands up behind her: first a swell, then a wall that leans over her shoulders. */
  private tide(a: At, f: Fighter, tick: number): void {
    const { h, v } = this, k = smooth(part(a.u, 0.08, 0.85)), hold = part(a.u, 0.85, 1)
    const d = 1.9 - 0.9 * k + 0.5 * hold
    const px = a.x - a.fx * d, pz = a.z - a.fz * d
    if (this.at(a, 0.04) || this.at(a, 0.4)) for (const s of [-1, 0, 1]) v.splash(px + a.rx * s * 1.6, h.groundAt(px, pz, a.y), pz + a.rz * s * 1.6, 0.6)
    // 0.22 s of the real wave are its rise: here the wind up plays them slowly
    if (a.u > 0.05) this.special.draw(this.fake(9200 + a.id, 1.0 + 0.7 * k, px, a.y + 0.8, pz, a.fx, 0, a.fz, tick - 0.22 * 60 * (0.08 + 0.92 * k)), 'wave', WATER, 0, tick, a.dt * 0.6)
    // it draws the water out of the ground on both sides
    for (let q = emitN(a.dt * 44 * h.amount); q > 0; q--) {
      const s = R() < 0.5 ? -1 : 1, e = 2 + R() * 2.2
      h.cards.streak.add(px + a.rx * s * e, a.g + 0.12, pz + a.rz * s * e, { life: 0.3, w0: 0.07, w1: 0.03, h0: 0.9, h1: 0.4, a: WATER.core, b: WATER.edge, mode: MODE.ALONG, ax: -a.rx * s, ay: 0, az: -a.rz * s, vx: -a.rx * s * 6, vy: 0.4, vz: -a.rz * s * 6 })
    }
    void f
  }

  /** The cold runs over the floor from her feet to the place, and the air above it starts to glitter. */
  private frost(a: At, away: number, wide: number): void {
    const { h, v } = this, run = smooth(part(a.u, 0, 0.6)) * away
    const px = a.x + a.fx * run, pz = a.z + a.fz * run, g = h.groundAt(px, pz, a.y + 0.6)
    if (emitN(a.dt * 34)) h.decals.add(px + a.rx * S() * 0.3, g, pz + a.rz * S() * 0.3, { tile: TILE.FROST, r: 0.5 + R() * 0.4, life: 1.6, color: [0.55, 0.8, 1], alpha: 0.7 })
    if (emitN(a.dt * 40)) v.steam(px + S() * 0.3, g + 0.1, pz + S() * 0.3, 0.32)
    const s = part(a.u, 0.5, 1)
    if (s > 0) for (let k = 0; k < 7; k++) {
      const q = (k / 6) * 2 - 1, e = s * (0.35 + rnd(a.id, k) * 0.4)
      h.solid.crystal0.along(px + a.rx * q * wide * 0.7, g - 0.08, pz + a.rz * q * wide * 0.7, S() * 0.02 + a.rx * q * 0.2, 1, a.rz * q * 0.2, k, 0.5 * s, e, 0.5 * s, 1, 1, 1)
    }
    for (let k = emitN(a.dt * 40 * h.amount * a.u); k > 0; k--) h.cards.dot.add(px + S() * wide, g + 0.4 + R() * 1.6, pz + S() * wide, { life: 0.5, w0: 0.07, w1: 0.02, a: ICE.core, b: ICE.mid, vx: S() * 0.3, vy: -0.8, vz: S() * 0.3 })
    h.light(px, g + 0.6, pz, ICE.light, 24 * a.u, 5)
  }

  // ---- air --------------------------------------------------------------------------------------------
  /** Wind curls in, and three blades take shape around him one by one. They turn with him and stop, edge to the enemy. */
  private blades(a: At): void {
    const { h, v } = this, t = h.time
    const lock = smooth(part(a.u, 0.68, 0.92))
    for (let k = 0; k < 3; k++) {
      const s = 0.06 + k * 0.17, q = part(a.u, s, s + 0.36)
      if (q <= 0) continue
      const spin = (1 - lock) * (4.4 - 5 * a.u) + (k - 1) * 0.95 * (0.35 + 0.65 * lock) + (1 - lock) * k * 1.4
      const dx = a.fx * Math.cos(spin) + a.rx * Math.sin(spin), dz = a.fz * Math.cos(spin) + a.rz * Math.sin(spin)
      const d = 1.55 - 0.45 * lock, z = 0.35 + (1.15 - 0.2) * back(q), c = AIR.mid, tilt = 0.35 + (k - 1) * 0.55
      const px = a.x + dx * d, py = a.y + 1.15 + (k - 1) * 0.28, pz = a.z + dz * d
      const ax = a.fx * lock + dx * (1 - lock), az = a.fz * lock + dz * (1 - lock)
      h.energy.crescent.along(px, py, pz, ax, 0, az, tilt + (1 - q) * 5, z, z, z * 1.3, c[0] * q, c[1] * q, c[2] * q)
      if (this.at(a, s)) h.cards.ring.add(px, py, pz, { life: 0.18, w0: 1.8, w1: 0.4, a: AIR.core, b: AIR.edge, add: 0.3 })
    }
    if (emitN(a.dt * 40)) v.swirl(a.x, a.y + 0.4 + R() * 1.4, a.z, 2.1 - a.u, AIR, 0.32, true, 0.07)
    if (emitN(a.dt * 16)) v.leaves(a.x + S() * 1.5, a.y + R() * 1.6, a.z + S() * 1.5, 1, 2.5)
    void t
  }

  /** A small storm is born over his raised hand and grows until he can hardly hold it. */
  private twister(a: At): void {
    const { h, v } = this, k = smooth(part(a.u, 0.05, 0.9)), t = h.time
    const px = a.x + a.fx * 0.35 + 0.08 * Math.sin(t * 13) * a.u, py = a.y + 1.95, pz = a.z + a.fz * 0.35 + 0.08 * Math.cos(t * 11) * a.u
    h.funnels.now(FUNNEL.TORNADO, px, py, pz, 0.18 + 0.75 * k, 0.4 + 1.9 * k, AIR, a.id, 0.4 + 0.5 * k, 1.8, 1.6, 0.15, 0)
    if (emitN(a.dt * 44)) v.swirl(px, py + R() * 1.8 * k, pz, 2.2 - 1.2 * a.u, AIR, 0.34, true, 0.07)
    if (emitN(a.dt * 22)) v.leaves(a.x + S() * 1.8, a.g + R(), a.z + S() * 1.8, 1, 3)
    if (emitN(a.dt * 12)) v.puff(a.x + S() * 1.4, a.g, a.z + S() * 1.4, S(), S(), 0.2)
  }

  /** The air winds round him like a spring. */
  private drill(a: At): void {
    const { h, v } = this
    h.shells.now(SHELL.WIND, a.x, a.y + 1, a.z, 1.7 - 0.7 * a.u, AIR, 0.5 + 0.5 * a.u, 0, a.id)
    if (emitN(a.dt * 70)) v.swirl(a.x, a.y + 0.2 + R() * 1.7, a.z, 1.7 - 0.9 * a.u, AIR, 0.22, true, 0.08)
    if (this.at(a, 0.1)) v.dust(a.x, a.g, a.z, 0.8)
  }
}
