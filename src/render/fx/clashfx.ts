// Explosions (event 'boom') and attacks that stand against each other (world.clashes, sim/combat/clash.ts). Render only.
import { SCENE } from '../../sim/combat/finale'
import type { SimEvent } from '../../sim/events'
import type { Clash } from '../../sim/combat/clash'
import type { Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import type { Vfx } from '../vfx'
import { MODE } from './cards'
import { TILE } from './noise'
import type { Hub } from './hub'
import { AIR, BY_ELEM, DIRT, DUST, FIRE, HIT, SMOKE, STEAM, WATER, type Pal, type RGB } from './palette'
import { SHELL } from './volumes'
import { HOLD } from '../../sim/combat/grab'

const R = Math.random
const S = (): number => Math.random() * 2 - 1
const WHITE: RGB = [2.2, 2.1, 1.9]
const HOT: RGB = [1.9, 1.25, 0.55]
const DARK: RGB = [0.05, 0.03, 0.05]
const palOf = (e: number): Pal => BY_ELEM[e] ?? HIT

/** Something that flies out of an explosion and draws a line of smoke behind it. */
type Comet = { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; pal: Pal; next: number }

export class ClashFx {
  private comets: Comet[] = []
  private seen = new Map<number, { t: number; bolt: number }>()
  /** shake that the camera should feel now: size and place. The app reads and clears it. */
  readonly blow = { k: 0, x: 0, y: 0, z: 0 }

  constructor(private h: Hub, private v: Vfx) {}

  event(e: SimEvent, w: World): void {
    if (e.kind === 'boom') this.boom(e.x, e.y, e.z, e.a, palOf(e.src ?? 1))
    else if (e.kind === 'clash' && (e.a === 1 || e.a === 2)) {
      const c = w.clashes[w.clashes.length - 1]
      this.meet(e.x, e.y, e.z, palOf(c?.ea ?? 0), palOf(c?.eb ?? 0), e.a === 2)
    } else if (e.kind === 'clash' && e.a === 0) this.v.hit(e.x, e.y, e.z, 1, HIT)
  }

  /**
   * A real explosion: white for two frames, a ball of fire that opens and turns dark, a ring over the ground, burning pieces that
   * fly in arcs with smoke behind them, and a cloud that climbs. The element gives the colour of the fire.
   */
  boom(x: number, y: number, z: number, r: number, pal: Pal): void {
    const h = this.h, v = this.v
    const floor = h.groundAt(x, z, y - 0.9), low = y - floor < r * 0.9 + 0.8 && !h.air(x, y - r * 0.4, z)
    const wet = pal.kind === 'water', wind = pal.kind === 'air', stone = pal.kind === 'earth'
    const own = pal.kind === 'lightning' || pal.kind === 'shadow'
    const body = wet ? WATER : wind ? AIR : own ? pal : FIRE
    const big = r > 4
    // the flash, and a dark star behind it
    h.cards.star.add(x, y, z, { life: 0.09, w0: r * 2.2, w1: r * 2.7, a: DARK, b: DARK, rot: R() * 6, add: 0, alpha: 0.75 })
    h.cards.star.add(x, y, z, { life: 0.12 + r * 0.01, w0: r * 1.3, w1: r * 2.2, a: WHITE, b: body.mid, rot: R() * 6, add: 0.35 })
    h.cards.glow.add(x, y, z, { life: 0.4 + r * 0.02, w0: r * 3, w1: r * 2, a: wet || own ? body.mid : HOT, b: body.edge, alpha: 0.6 })
    v.shell(x, y, z, r * 0.95, body, 0.26 + r * 0.015)
    // the ball
    const n = Math.round((13 + r * 5) * h.amount), off = R() * 6
    for (let k = 0; k < n; k++) {
      const u = 1 - (2 * (k + 0.5)) / n, e = low ? Math.abs(u) * 0.9 : u, c = Math.sqrt(1 - e * e), a = off + k * 2.39996, sp = r * (2.1 + R() * 2.4)
      h.blobs.add(x + Math.cos(a) * c * r * 0.12, y + e * r * 0.12, z + Math.sin(a) * c * r * 0.12, {
        pal: k % 5 === 0 ? pal : body, r0: r * (0.13 + R() * 0.08), r1: r * (0.24 + R() * 0.12), life: 0.42 + R() * 0.3 + r * 0.035, delay: R() * 0.03,
        vx: Math.cos(a) * c * sp, vy: e * sp * 0.9 + r * 0.3, vz: Math.sin(a) * c * sp, drag: 4.8, g: -2.5, stretch: 0.25, amp: 0.5, hold: 0.2, heat: wet || wind || own ? 0 : 0.16,
      })
    }
    // smoke that climbs: a stem and a cap
    const cloud = wet ? STEAM : wind ? DUST : SMOKE
    for (let k = Math.round((6 + r * 2.6) * h.amount); k > 0; k--) {
      const a = R() * 6.283, cap = k % 3 > 0, d = cap ? r * (0.2 + R() * 0.45) : r * 0.15
      h.blobs.add(x + Math.cos(a) * d, y + r * 0.15, z + Math.sin(a) * d, {
        pal: cloud, lit: 1, r0: r * 0.14, r1: r * (cap ? 0.34 + R() * 0.16 : 0.2), life: 1.1 + R() * 0.8 + r * 0.09, delay: 0.1 + R() * 0.16,
        vx: Math.cos(a) * r * (cap ? 0.75 : 0.15), vy: r * (0.5 + R() * 0.45) + 1.5, vz: Math.sin(a) * r * (cap ? 0.75 : 0.15), drag: 1.7, g: -0.6, amp: 0.5, flow: 0.16, hold: 0.35,
      })
    }
    // lines of light
    for (let k = Math.round((9 + r * 3) * h.amount); k > 0; k--) {
      const a = R() * 6.283, e = low ? R() * 0.9 : S(), c = Math.sqrt(1 - e * e), sp = 9 + r * 3.6
      h.cards.streak.add(x, y, z, { life: 0.2 + R() * 0.16, w0: 0.07 + r * 0.016, w1: 0.01, h0: 0.6 + r * 0.26, h1: 0.3, a: body.core, b: body.edge, mode: MODE.ALONG, vx: Math.cos(a) * c * sp, vy: e * sp, vz: Math.sin(a) * c * sp, drag: 4, follow: true, add: 0.7 })
    }
    if (own) {
      v.pieces(x, y, z, 1, pal)
      v.energyBlast(x, y, z, Math.min(5, r * 0.8), pal)
    } else if (!wet) v.embers(x, y, z, 8 + r * 5, 4 + r, 1 + r * 0.4)
    // burning pieces with a tail of smoke
    for (let k = Math.min(9, Math.round((2 + r * 0.9) * h.amount)); k > 0 && this.comets.length < 36; k--) {
      const a = R() * 6.283, sp = 5 + r * (1.1 + R() * 1.2)
      this.comets.push({ x, y, z, vx: Math.cos(a) * sp, vy: 6 + R() * (4 + r * 0.9), vz: Math.sin(a) * sp, t: 0, life: 0.8 + R() * 0.8, s: 0.1 + r * 0.03 * R(), pal: body, next: 0 })
    }
    if (low) {
      const d = Math.min(26, 6 + r * 3) * (stone ? 1.6 : 1)
      v.pebbles(x, floor, z, d, 5 + r * 1.3, 0.12 + r * 0.035)
      v.groundRing(x, floor, z, r * 1.7, wet ? WATER : DUST, 0.42)
      h.decals.add(x, floor, z, { tile: wet ? TILE.WET : TILE.SCORCH, r: r * 0.95, life: 10, color: wet ? [0.02, 0.05, 0.09] : [0.03, 0.02, 0.02], alpha: wet ? 0.45 : 0.9, glow: wet || wind ? undefined : body.edge, glowLife: 2.4 })
      // the wall of dust that runs out over the floor
      const m = Math.round((8 + r * 3) * h.amount)
      for (let k = 0; k < m; k++) {
        const a = (k / m) * 6.283 + S() * 0.12, sp = r * (2 + R() * 0.7)
        h.blobs.add(x + Math.cos(a) * r * 0.25, floor + 0.2, z + Math.sin(a) * r * 0.25, { pal: k % 3 ? (wet ? STEAM : DUST) : DIRT, lit: 1, r0: 0.16 + r * 0.03, r1: 0.4 + r * 0.09, life: 0.55 + R() * 0.4 + r * 0.03, vx: Math.cos(a) * sp, vy: 0.7 + R(), vz: Math.sin(a) * sp, drag: 3.4, g: -0.3, amp: 0.45, flow: 0.12, hold: 0.25 })
      }
    }
    h.flash(x, y + 0.6, z, body.light, 70 + r * 32, 9 + r * 3, 0.45 + r * 0.03)
    h.punch = Math.max(h.punch, big ? 0.6 : 0.25 + r * 0.05)
    const k = Math.min(1, 0.22 + r * 0.085)
    if (k > this.blow.k) Object.assign(this.blow, { k, x, y, z })
  }

  /** The first touch of two strong attacks. */
  private meet(x: number, y: number, z: number, a: Pal, b: Pal, big: boolean): void {
    const h = this.h, r = big ? 2.6 : 1.5
    h.cards.star.add(x, y, z, { life: 0.16, w0: r * 2, w1: r * 3.4, a: WHITE, b: a.edge, rot: R() * 6, add: 0.35 })
    this.v.shell(x, y, z, r, a, 0.3)
    this.v.shell(x, y, z, r * 0.7, b, 0.36)
    h.flash(x, y, z, 0xffffff, big ? 320 : 150, big ? 30 : 16, 0.4)
    h.punch = Math.max(h.punch, big ? 0.9 : 0.5)
    Object.assign(this.blow, { k: Math.max(this.blow.k, big ? 0.8 : 0.45), x, y, z })
  }

  update(w: World, dt: number, own: (f: Fighter) => Pal): void {
    const h = this.h
    for (const c of w.clashes) this.clash(w, c, dt)
    for (const f of w.fighters) if (f.hold > 0 && f.holdM !== SCENE) this.grip(w, f, own)
    for (const id of this.seen.keys()) if (!w.clashes.some(c => c.id === id)) this.seen.delete(id)
    for (let i = this.comets.length - 1; i >= 0; i--) {
      const q = this.comets[i]!
      q.t += dt
      q.vy -= 17 * dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.z += q.vz * dt
      q.next -= dt
      if (q.next <= 0 && dt > 0) {
        q.next = 0.035
        const k = 1 - q.t / q.life
        h.blobs.add(q.x, q.y, q.z, { pal: q.pal, r0: q.s * (0.8 + k), r1: q.s * 0.3, life: 0.22 + 0.12 * k, amp: 0.4, heat: 0.1 })
        if (R() < 0.6) h.blobs.add(q.x, q.y, q.z, { pal: q.pal === WATER ? STEAM : SMOKE, lit: 1, r0: q.s, r1: q.s * 2.6, life: 0.5 + R() * 0.3, delay: 0.06, vy: 0.6, amp: 0.4, hold: 0.3 })
      }
      if (q.t > q.life || (q.vy < 0 && q.y < h.groundAt(q.x, q.z, q.y) + 0.05)) {
        this.v.puff(q.x, q.y, q.z, 0, 0, 0.14)
        this.comets.splice(i, 1)
      }
    }
  }

  /** A grab: his element goes from his hands around the held one, and pulls tight in a swing. */
  private grip(w: World, f: Fighter, own: (f: Fighter) => Pal): void {
    const t = w.fighters[f.hold - 1]
    if (!t || t.held !== f.id + 1) return
    const h = this.h, pal = own(f), wild = f.holdM >= HOLD.heave
    const tx = t.pos.x, ty = t.pos.y + 1.1, tz = t.pos.z
    let dx = tx - f.pos.x, dy = ty - f.pos.y - 1.3, dz = tz - f.pos.z
    const flat = Math.hypot(dx, dz) || 1, hx = f.pos.x + (dx / flat) * 0.42, hy = f.pos.y + 1.3, hz = f.pos.z + (dz / flat) * 0.42
    dx = tx - hx
    dy = ty - hy
    dz = tz - hz
    const l = Math.hypot(dx, dy, dz)
    if (l > 0.35) h.beams.now(hx, hy, hz, dx / l, dy / l, dz / l, l, wild ? 0.11 : 0.07, pal, f.id * 3.1)
    h.shells.now(SHELL.WIND, tx, ty, tz, 0.62, pal, wild ? 0.7 : 0.4, 0, f.id + 5)
  }

  private clash(w: World, c: Clash, dt: number): void {
    const h = this.h, A = w.fighters[c.a], B = w.fighters[c.b]
    if (!A || !B) return
    let s = this.seen.get(c.id)
    if (!s) this.seen.set(c.id, (s = { t: 0, bolt: 0 }))
    s.t += dt
    const pa = palOf(c.ea), pb = palOf(c.eb), u = Math.min(1, c.t / c.n), {x, y, z} = c
    const beat = 1 + 0.1 * Math.sin(s.t * 46) + 0.06 * Math.sin(s.t * 71)
    const r = (c.big ? 0.8 + 1.7 * u : 0.5 + 0.8 * u) * beat * Math.min(1, s.t / 0.12)
    // the two powers: from the hands of each fighter, or out of the air where the shots came from
    const ray = (f: { x: number; y: number; z: number }, p: Pal, seed: number, k: number): void => {
      const dx = x - f.x, dy = y - f.y, dz = z - f.z, l = Math.hypot(dx, dy, dz)
      if (l < 0.6) return
      const half = (c.big ? 0.42 + 0.34 * u : 0.24 + 0.14 * u) * k * (0.92 + 0.08 * Math.sin(s.t * 60 + seed))
      h.beams.now(f.x, f.y, f.z, dx / l, dy / l, dz / l, l, half, p, seed)
      if (c.big) h.cards.glow.add(f.x, f.y, f.z, { life: 0.06, w0: half * 4, w1: half * 3, a: p.core, b: p.edge, alpha: 0.7 })
    }
    if (c.big) {
      const hand = (f: typeof A, sgn: number): { x: number; y: number; z: number } => ({ x: f.pos.x + c.dx * 0.75 * sgn, y: f.pos.y + 1.25, z: f.pos.z + c.dz * 0.75 * sgn })
      ray(hand(A, 1), pa, c.id * 1.7, 1 + 0.35 * c.k)
      ray(hand(B, -1), pb, c.id * 2.3 + 4, 1 - 0.35 * c.k)
    } else {
      const l = 3.6 + 1.6 * u
      ray({ x: x - c.dx * l, y: y - c.dy * l + 0.2, z: z - c.dz * l }, pa, c.id * 1.7, 1)
      ray({ x: x + c.dx * l, y: y + c.dy * l + 0.2, z: z + c.dz * l }, pb, c.id * 2.3 + 4, 1)
    }
    // the ball between them: half the one, half the other, white where they touch
    h.shells.now(SHELL.WIND, x, y, z, r * 1.5, pa, 0.9, 0, c.id)
    h.shells.now(SHELL.WIND, x, y, z, r * 1.25, pb, 0.9, 0, c.id + 3)
    h.blobs.now(x - c.dx * r * 0.3, y, z - c.dz * r * 0.3, r * 0.85, pa, c.id, 0.5, 2)
    h.blobs.now(x + c.dx * r * 0.3, y, z + c.dz * r * 0.3, r * 0.85, pb, c.id + 9, 0.5, 2)
    h.light(x, y, z, 0xffffff, (c.big ? 160 : 70) * (0.7 + 0.6 * u) * beat, c.big ? 26 : 14)
    if (dt <= 0) return
    s.bolt -= dt
    if (s.bolt > 0) return
    s.bolt = 0.03
    h.cards.star.add(x, y, z, { life: 0.07, w0: r * 2.2, w1: r * 2.8, a: WHITE, b: R() < 0.5 ? pa.edge : pb.edge, rot: R() * 6, add: 0.4 })
    // sparks go out in the plane between the two
    const m = c.big ? 5 : 3
    for (let k = 0; k < m; k++) {
      const a = R() * 6.283, sx = -c.dz, sz = c.dx, co = Math.cos(a), si = Math.sin(a), sp = (c.big ? 17 : 11) * (0.6 + R() * 0.8), p = R() < 0.5 ? pa : pb, j = S() * 0.35
      const dx = sx * co + c.dx * j, dy = si, dz = sz * co + c.dz * j
      h.cards.streak.add(x + dx * r * 0.7, y + dy * r * 0.7, z + dz * r * 0.7, { life: 0.2 + R() * 0.14, w0: 0.1, w1: 0.01, h0: 1 + r, h1: 0.3, a: p.core, b: p.edge, mode: MODE.ALONG, vx: dx * sp, vy: dy * sp, vz: dz * sp, drag: 3, follow: true, add: 0.7 })
      if (k < 2) h.blobs.add(x + dx * r * 0.6, y + dy * r * 0.6, z + dz * r * 0.6, { pal: p, r0: 0.12 + r * 0.09, r1: 0.05, life: 0.35 + R() * 0.2, vx: dx * sp * 0.6, vy: dy * sp * 0.6, vz: dz * sp * 0.6, drag: 2.4, stretch: 1.1, amp: 0.4, heat: 0.08 })
    }
    // what the two do to each other already while they push
    if ((c.ea === 1 && c.eb === 2) || (c.ea === 2 && c.eb === 1) || (c.ea === 2 && c.eb === 5) || (c.ea === 5 && c.eb === 2)) for (let k = 0; k < (c.big ? 3 : 2); k++) {
      const a = R() * 6.283, sp = 3 + R() * 4
      h.blobs.add(x, y, z, { pal: STEAM, lit: 1, r0: 0.2 + r * 0.12, r1: 0.6 + r * 0.55, life: 0.7 + R() * 0.5, vx: -c.dz * Math.cos(a) * sp, vy: Math.sin(a) * sp + 1.5, vz: c.dx * Math.cos(a) * sp, drag: 2, amp: 0.5, flow: 0.18, hold: 0.3 })
    }
    if (c.ea === 5 || c.eb === 5) this.v.bolt(x, y, z, x + S() * r * 3.4, y + S() * r * 3.4, z + S() * r * 3.4, BY_ELEM[5]!, 0.06, 0.08)
    // the ground below cannot take it
    const g = h.groundAt(x, z, y - 1)
    if (y - g < 4.5 && R() < 0.5) {
      const a = R() * 6.283, d = 0.6 + R() * r * 1.6
      this.v.pebbles(x + Math.cos(a) * d, g, z + Math.sin(a) * d, 2, 5, 0.12)
      this.v.puff(x + Math.cos(a) * d, g, z + Math.sin(a) * d, Math.cos(a) * 5, Math.sin(a) * 5, 0.3)
    }
    if (0.25 + 0.3 * u > this.blow.k) Object.assign(this.blow, { k: (c.big ? 0.3 : 0.18) + 0.25 * u, x, y, z })
  }
}
