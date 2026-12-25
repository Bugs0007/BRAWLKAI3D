// The look of every basic attack: swings that follow the limb, the element on the fist or foot,
// contact marks on the victim, and the bigger shapes (rising column, falling streak, dash cone, shock dome).
import * as THREE from 'three/webgpu'
import { baseOf, type Hit, type Move, type Vec3 } from '../../data/heroes/moves'
import { currentMove, moveSec } from '../../sim/combat/moves'
import { heroCombat } from '../../sim/combat/tuning'
import { ACT, type Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, DIRT, DUST, FIRE, STORM, WATER, type Pal } from './palette'
import { STRIP } from './strips'
import { FUNNEL, SHELL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
const PTS = 24

type Sw = { key: number; done: number; slam: boolean; slamT: number; step: number }
/** A ribbon of water in the air: it runs along a path, hangs, then falls apart. */
type Flow = { on: boolean; p: Float32Array; t: number; rev: number; life: number; w: number; seed: number }
type Mark = { id: number; pal: Pal; t: number; life: number; k: number; seed: number; ox: number; oy: number; oz: number }
type Pillar = { pal: Pal; x: number; g: number; z: number; r: number; h: number; t: number; life: number; seed: number }
type Wave = { x: number; g: number; z: number; r0: number; r1: number; t: number; time: number; life: number; h: number; seed: number }

const styleOf = (p: Pal): number => (p.kind === 'water' ? STRIP.WATER : p.kind === 'earth' ? STRIP.EARTH : p.kind === 'air' ? STRIP.AIR : STRIP.FLAME)

export class Attacks {
  private sw: Sw[] = []
  private flows: Flow[] = Array.from({ length: 16 }, () => ({ on: false, p: new Float32Array(PTS * 3), t: 0, rev: 0.1, life: 0.4, w: 0.1, seed: 0 }))
  private nextFlow = 0
  private marks: Mark[] = []
  private pillars: Pillar[] = []
  private waves: Wave[] = []
  /** raise a stone that sinks again (FighterFx owns the stones) */
  stone: (x: number, y: number, z: number, yaw: number, s: number, life: number, lean: number) => void = () => {}

  constructor(private h: Hub, private v: Vfx) {}

  private state(f: Fighter): Sw {
    return (this.sw[f.id] ??= { key: -1, done: 0, slam: false, slamT: 0, step: 0 })
  }

  // --- one fighter, every frame ------------------------------------------------------------------
  fighter(f: Fighter, pal: Pal, seed: number, dt: number): void {
    const s = this.state(f)
    const m = currentMove(f)
    if (s.slam) {
      s.slamT += dt
      if (f.grounded) {
        s.slam = false
        this.land(f, pal)
      } else if (s.slamT > 1 || f.act === ACT.STAGGER || f.act === ACT.DEAD) s.slam = false
    }
    if (!m) {
      s.key = -1
      return
    }
    const ts = moveSec(f)
    const key = f.atkK * 100 + f.atkI
    if (s.key !== key || ts < (m.hits[0]?.t0 ?? 0) * 0.5) {
      if (s.key !== key || s.done > 0) this.start(f, m, pal)
      s.key = key
      s.done = 0
    }
    this.onLimb(f, m, ts, pal, seed, dt)
    for (let k = 0; k < m.hits.length; k++) {
      const hit = m.hits[k]!
      if (s.done & (1 << k) || ts < hit.t0) continue
      s.done |= 1 << k
      this.swing(f, m, hit, pal)
      if (m.kind === 'slam' && !f.grounded) {
        s.slam = true
        s.slamT = 0
      } else if (m.kind === 'slam') this.land(f, pal)
    }
  }

  /** World point from fighter space. */
  private at(f: Fighter, x: number, y: number, z: number, o: THREE.Vector3): THREE.Vector3 {
    const c = Math.cos(f.facing), n = Math.sin(f.facing)
    return o.set(f.pos.x + c * x - n * z, f.pos.y + y, f.pos.z - n * x - c * z)
  }

  /** 0.6 .. 1.35: how big a move looks. The string grows from hit 1 to the finisher. */
  private power(f: Fighter, m: Move, hit: Hit): number {
    if (m.kind === 'light') return 0.78 + 0.13 * f.atkI + (hit.heavy ? 0.22 : 0)
    return m.kind === 'airLight' ? 0.85 : m.kind === 'heavy' || m.kind === 'counter' ? 1.3 : 1.1
  }

  private start(f: Fighter, m: Move, pal: Pal): void {
    const h = this.h, v = this.v
    const { x, y, z } = f.pos
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    if (m.kind === 'counter') {
      // shock dome
      v.shell(x, y + 0.9, z, 2.3, pal, 0.42)
      v.shell(x, y + 0.9, z, 1.5, pal, 0.3)
      v.groundRing(x, y, z, 2.8, pal, 0.45)
      h.cards.ring.add(x, y + 1, z, { life: 0.3, w0: 0.8, w1: 5, a: pal.core, b: pal.edge, add: 0.4 })
      v.pieces(x, y + 1, z, 0.8, pal)
      v.dust(x, y, z, 0.9)
      h.flash(x, y + 1, z, pal.light, 50, 9, 0.35)
    } else if (m.kind === 'dashAtk') {
      v.dust(x, y, z, 0.7)
      for (let k = 0; k < 3; k++) h.cards.ring.add(x + fx * (0.3 + k * 0.5), y + 1, z + fz * (0.3 + k * 0.5), { life: 0.24 + k * 0.05, delay: k * 0.035, w0: 0.5, w1: 3 - k * 0.6, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: fx, ay: 0.001, az: fz, vx: fx * 5, vz: fz * 5, add: 0.35 })
      for (let k = 0; k < 16; k++) {
        const a = R() * 6.283, d = 0.5 + R() * 0.7
        h.cards.streak.add(x + fz * Math.cos(a) * d + fx * R(), y + 1 + Math.sin(a) * d * 0.9, z - fx * Math.cos(a) * d + fz * R(), { life: 0.2 + R() * 0.12, delay: R() * 0.08, w0: 0.09, w1: 0.02, h0: 1.6, h1: 2.4, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: fx, ay: 0, az: fz, vx: fx * 9, vz: fz * 9, add: 0.4 })
      }
    }
  }

  // --- the element on the fist or foot --------------------------------------------------------------
  private onLimb(f: Fighter, m: Move, ts: number, pal: Pal, seed: number, dt: number): void {
    const h = this.h
    const hit = m.hits.find(q => ts < q.t1 + 0.1) ?? m.hits[m.hits.length - 1]
    if (!hit) return
    const on = clamp01(ts / Math.max(0.05, hit.t0 * 0.8)) * clamp01((hit.t1 + 0.12 - ts) / 0.08)
    if (on <= 0.02) return
    const reach = heroCombat(f.hero).reach
    const u = clamp01((ts - hit.t0) / (hit.t1 - hit.t0)), w = clamp01(ts / hit.t0)
    const b = baseOf(hit)
    // before the hit the limb is pulled back: come from near the shoulder or hip
    const q = lerp(0.35, 1, w * w)
    const p = this.at(f, lerp(b[0], lerp(hit.from[0], hit.to[0], u) * reach, q), lerp(b[1], lerp(hit.from[1], hit.to[1], u), q), lerp(b[2], lerp(hit.from[2], hit.to[2], u) * reach, q), PA)
    const pw = this.power(f, m, hit)
    const r = (0.17 + pw * 0.11) * on
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    const t = h.time
    if (pal.kind === 'fire') {
      h.blobs.now(p.x, p.y, p.z, r, FIRE, seed, 0.45, 1.6, 0.24, -fx, 0.5, -fz, 1.1)
      h.blobs.now(p.x - fx * 0.12, p.y + 0.06, p.z - fz * 0.12, r * 1.15, FIRE, seed + 4, 0.55, 1.7, -0.08, -fx, 0.7, -fz, 1.6, 0.2, 0.4)
      if (emitN(dt * 40 * h.amount)) h.blobs.add(p.x, p.y, p.z, { pal: FIRE, r0: r * 0.7, r1: r * 0.25, life: 0.22 + R() * 0.14, vx: S(), vy: 1.2 + R(), vz: S(), drag: 2, g: -3, stretch: 0.8 })
    } else if (pal.kind === 'water') {
      h.blobs.now(p.x, p.y, p.z, r * 0.8, WATER, seed, 0.3, 1.2, 0.08)
      if (emitN(dt * 40 * h.amount)) h.blobs.add(p.x, p.y, p.z, { pal: WATER, r0: 0.06, r1: 0.02, life: 0.35, vx: S() * 1.6, vy: R() * 2, vz: S() * 1.6, g: 11, stretch: 0.7, hold: 0.8 })
    } else if (pal.kind === 'earth') {
      // a gauntlet of rock: stones fly in and lock around the fist
      const c = rockColor(0), far = (1 - w) * 0.9
      h.solid.rock0.now(p.x, p.y, p.z, seed, f.facing, 0.3, r * 1.15, r * 1.05, r * 1.15, c[0], c[1], c[2])
      for (let k = 0; k < 7; k++) {
        const a = k * 0.898 + seed + far * 3, d = r * (0.85 + far * 3)
        const sx = Math.cos(a) * d, sy = Math.sin(a) * d
        const c2 = rockColor(k + 1), e = r * (k % 2 ? 0.55 : 0.42)
        h.solid[k % 2 ? 'rock1' : 'rock0'].now(p.x + fz * sx + fx * r * 0.45, p.y + sy, p.z - fx * sx + fz * r * 0.45, a, a * 2, k, e, e, e, c2[0], c2[1], c2[2])
      }
    } else if (pal.kind === 'air') {
      h.shells.now(SHELL.WIND, p.x, p.y, p.z, r * 1.7, AIR, on, 0, seed)
      h.shells.now(SHELL.WIND, p.x, p.y, p.z, r * 1.1, AIR, on * 0.8, 0, seed + 2)
    } else {
      if (pal.kind === 'lightning') for (let n = emitN(dt * 30 * h.amount); n > 0; n--) this.v.bolt(p.x, p.y, p.z, p.x + S() * 0.55 * (1 + pw), p.y + S() * 0.55 * (1 + pw), p.z + S() * 0.55 * (1 + pw), pal, 0.028 + pw * 0.012, 0.07)
      else if (pal.kind === 'shadow' && emitN(dt * 40 * h.amount)) h.blobs.add(p.x, p.y, p.z, { pal, r0: r * 0.75, r1: 0.03, life: 0.28 + R() * 0.16, vx: S(), vy: 0.4 + R(), vz: S(), drag: 2, stretch: 0.7, amp: 0.5, flow: 1.3 })
      if (pal.kind === 'lightning') h.cards.star.now(p.x, p.y, p.z, r * 3.6, r * 3.6, MODE.FACE, 0, 1, 0, Math.floor(t * 24) * 1.9, 0.2, seed, pal.core, pal.edge, 0.7, 0.9 * on)
      else h.blobs.now(p.x, p.y, p.z, r * 0.8, pal, seed, 0.25, 1.3, 0.15, -fx, 0.2, -fz, 0.9)
      h.cards.glow.now(p.x, p.y, p.z, r * 5, r * 5, MODE.FACE, 0, 1, 0, 0, 0.1, seed, pal.mid, pal.edge, 1, 0.4 * on)
    }
    h.light(p.x, p.y, p.z, pal.light, (pal.kind === 'fire' ? 16 : 7) * pw * on, 6)
  }

  // --- swings ------------------------------------------------------------------------------------------
  private swing(f: Fighter, m: Move, hit: Hit, pal: Pal): void {
    const h = this.h, v = this.v
    const hc = heroCombat(f.hero)
    const reach = hc.reach
    const b = baseOf(hit)
    const pw = this.power(f, m, hit)
    const rev = Math.max(0.05, (hit.t1 - hit.t0) / hc.attack_speed)
    const life = rev + 0.2 + pw * 0.12
    const rel = (t: Vec3): THREE.Vector3 => new THREE.Vector3(t[0] - b[0], t[1] - b[1], t[2] - b[2])
    const A = rel(hit.from), B = rel(hit.to)
    const la = A.length(), lb = B.length()
    const sweep = A.angleTo(B)
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    const tip = this.at(f, hit.to[0] * reach, hit.to[1], hit.to[2] * reach, new THREE.Vector3())
    const side = f.atkI % 2 ? -1 : 1
    const d = new THREE.Vector3()
    let path: (u: number, o: THREE.Vector3) => void
    const mid = new THREE.Vector3()
    if (sweep > 0.55) {
      // arc: the capsule path, drawn a little past both ends
      const flat = Math.abs(hit.to[1] - hit.from[1]) < 0.5
      path = (u, o) => {
        const w = -0.5 + 1.7 * u
        d.copy(A).lerp(B, w).normalize()
        const l = lerp(la, lb, clamp01(w)) * reach + 0.18 + pw * 0.26
        // level swings rise a little, so the arc opens to the camera behind the hero
        const up = flat ? ((u - 0.5) * 1.05 * side + Math.sin(u * 3.14) * 0.5 - 0.15) * pw : 0
        this.at(f, b[0] + d.x * l, b[1] + d.y * l + up, b[2] + d.z * l, o)
      }
      this.at(f, b[0], b[1], b[2], mid)
    } else {
      // straight blow: the element screws forward around the limb
      const a0 = side > 0 ? 2.6 : 0.5
      path = (u, o) => {
        const a = a0 + side * u * 4.6, r = (0.84 + pw * 0.4) * (1 - u * 0.42)
        this.at(f, hit.to[0] + Math.cos(a) * r, hit.to[1] + Math.sin(a) * r * 0.82, (hit.to[2] - 0.75 + u * 0.95) * reach, o)
      }
      this.at(f, hit.to[0], hit.to[1], (hit.to[2] - 0.35) * reach, mid)
      h.cards.ring.add(tip.x, tip.y, tip.z, { life: 0.2, w0: 0.4, w1: 1.5 + pw * 0.7, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: fx, ay: 0.001, az: fz, add: 0.35, vx: fx * 4, vz: fz * 4 })
    }
    if (pal.kind === 'lightning') {
      // the arc breaks into teeth, like a bolt
      const round = path
      path = (u, o) => {
        round(u, o)
        const q = u * 5.5, saw = (q - Math.floor(q)) * 2 - 1, k = (Math.floor(q) % 2 ? -saw : saw) * (0.1 + pw * 0.14) * Math.sin(Math.min(1, u * 1.1) * Math.PI) ** 0.5
        PD.copy(o).sub(mid)
        const l = PD.length() || 1
        o.addScaledVector(PD, k / l)
      }
    }
    const half = (0.25 + pw * 0.25) * (pal.kind === 'air' ? 1.15 : pal.kind === 'lightning' ? 0.62 : 1)
    const st = styleOf(pal)
    if (pal.kind === 'water') {
      this.flow(path, 0.1 + pw * 0.1, rev, 0.34 + pw * 0.14)
      // a thinner band winds around the first one
      this.flow((u, o) => {
        path(u, o)
        const a = u * 12 + side
        o.x += fx * Math.cos(a) * 0.24 * pw
        o.y += Math.sin(a) * 0.3 * pw
        o.z += fz * Math.cos(a) * 0.24 * pw
      }, 0.045 + pw * 0.035, rev * 1.2, 0.4 + pw * 0.14)
      h.strips.slash(path, mid, h.view, half * 1.05, WATER, st, life, rev, 0.1, 0.9)
    } else h.strips.slash(path, mid, h.view, half, pal, st, life, rev, pal.kind === 'earth' ? 0 : 0.12)
    // second, thinner layer: closer in and a moment later
    if (pw > 0.95 || pal.kind === 'air') {
      const n = pal.kind === 'air' ? (hit.heavy ? 3 : 2) : 1
      for (let k = 1; k <= n; k++) h.strips.slash((u, o) => {
        path(Math.max(0, u - 0.05 * k), o)
        o.lerp(mid, 0.2 * k)
        o.x += fx * 0.22 * k * (pal.kind === 'air' ? 1 : 0)
        o.y += 0.12 * k * (pal.kind === 'air' ? side : 1)
        o.z += fz * 0.22 * k * (pal.kind === 'air' ? 1 : 0)
      }, mid, h.view, half * (0.75 - k * 0.12), pal, st, life + 0.05 * k, rev * 1.15, 0.2, 0.85)
    }
    this.along(path, f, pal, pw, rev, fx, fz)
    if (hit.heavy) h.cards.streak.add(tip.x, tip.y, tip.z, { life: 0.14, w0: 0.24, w1: 0.04, h0: 2.4, h1: 3.6, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: fx, ay: 0.05, az: fz, add: 0.5 })
    // where the blow points
    if (m.kind === 'launcher') this.column(tip.x, f.pos.y, tip.z, pal, 1)
    if (m.kind === 'heavy') this.jet(f, tip, fx, fz, pal, 1.2)
    if (hit.heavy && f.grounded && m.kind !== 'slam' && (hit.to[1] < 0.9 || pal.kind === 'earth')) this.floor(tip.x, f.pos.y, tip.z, pal, pw)
    else if (pal.kind === 'earth' && f.grounded) {
      h.decals.add(tip.x, f.pos.y, tip.z, { tile: TILE.CRACK, r: 1 + pw * 0.3, life: 4, color: [0.05, 0.035, 0.03], alpha: 0.9 })
      v.pebbles(tip.x, f.pos.y, tip.z, 7, 4, 0.12)
    }
    h.flash(tip.x, tip.y, tip.z, pal.light, 10 + pw * 14, 6, 0.2)
  }

  /** Bits of the element fly off the arc. */
  private along(path: (u: number, o: THREE.Vector3) => void, f: Fighter, pal: Pal, pw: number, rev: number, fx: number, fz: number): void {
    const h = this.h, v = this.v
    const n = Math.round((8 + pw * 9) * h.amount)
    for (let k = 0; k < n; k++) {
      const u = 0.25 + (k / n) * 0.75
      path(u, PB)
      path(Math.max(0, u - 0.05), PC)
      const tx = (PB.x - PC.x) * 9, ty = (PB.y - PC.y) * 9, tz = (PB.z - PC.z) * 9
      const { x, y, z } = PB
      const delay = u * rev
      if (pal.kind === 'fire') {
        h.blobs.add(x, y, z, { pal, r0: (0.1 + R() * 0.09) * pw, r1: 0.03, life: 0.22 + R() * 0.2, delay, vx: tx * 0.5 + fx * 1.5 + S(), vy: ty * 0.4 + 1 + R(), vz: tz * 0.5 + fz * 1.5 + S(), drag: 3, g: -4, stretch: 0.9 })
        h.cards.dot.add(x, y, z, { life: 0.5 + R() * 0.5, delay: delay + 0.1, w0: 0.075, w1: 0.02, a: FIRE.core, b: FIRE.edge, vx: tx * 0.35 + S(), vy: 0.8 + R() * 1.4, vz: tz * 0.35 + S(), drag: 1.5, flutter: 2.4 })
      } else if (pal.kind === 'water') h.blobs.add(x, y, z, { pal: WATER, r0: (0.05 + R() * 0.07) * pw, r1: 0.03, life: 0.4 + R() * 0.25, delay, vx: tx * 0.7 + S(), vy: ty * 0.6 + 1 + R() * 1.5, vz: tz * 0.7 + S(), g: 12, stretch: 0.9, amp: 0.2, hold: 0.8 })
      else if (pal.kind === 'earth') {
        if (k % 4) h.bit('rock0', x, y, z, tx * 0.6 + S() * 1.5, 1 + R() * 2, tz * 0.6 + S() * 1.5, (0.07 + R() * 0.08) * pw, 0.9, rockColor(k), h.groundAt(x, z, f.pos.y))
        else h.blobs.add(x + S() * 0.25, y + S() * 0.25, z + S() * 0.25, { pal: DUST, lit: 1, r0: 0.06 * pw, r1: (0.12 + R() * 0.2) * pw, life: 0.4 + R() * 0.25, delay, vx: tx * 0.3, vy: 0.4, vz: tz * 0.3, drag: 3, amp: 0.4, flow: 0.1, hold: 0.15 })
      } else if (pal.kind === 'air') {
        if (k % 4 === 0) v.leaves(x, y, z, 1, 3)
      } else if (pal.kind === 'lightning' && k % 3 === 0) {
        path(Math.min(1, u + 0.22), PC)
        v.bolt(x, y, z, PC.x + S() * 0.25, PC.y + S() * 0.25, PC.z + S() * 0.25, pal, 0.03 + pw * 0.012, 0.12)
      } else if (pal.kind === 'shadow' && k % 2) h.blobs.add(x, y, z, { pal, r0: (0.08 + R() * 0.08) * pw, r1: 0.02, life: 0.26 + R() * 0.26, delay, vx: tx * 0.4 + S(), vy: ty * 0.3 + 0.6 + R(), vz: tz * 0.4 + S(), drag: 3, g: -1, stretch: 0.9, amp: 0.5, flow: 1.2 })
      else h.cards.dot.add(x, y, z, { life: 0.25 + R() * 0.25, delay, w0: 0.12 * pw, w1: 0.02, a: pal.core, b: pal.edge, vx: tx * 0.4, vy: ty * 0.4, vz: tz * 0.4, drag: 2 })
    }
  }

  /** A gush of the element straight ahead (heavy blows). */
  private jet(f: Fighter, p: THREE.Vector3, fx: number, fz: number, pal: Pal, k: number): void {
    const h = this.h, v = this.v
    if (pal.kind === 'fire') for (let i = Math.round(14 * h.amount); i > 0; i--) h.blobs.add(p.x, p.y, p.z, { pal, r0: 0.2 * k, r1: 0.42 * k * (0.6 + R() * 0.6), life: 0.3 + R() * 0.25, delay: i * 0.008, vx: fx * (6 + R() * 7) + S() * 2, vy: S() * 1.4 + 0.6, vz: fz * (6 + R() * 7) + S() * 2, drag: 3.4, g: -2, stretch: 0.6, heat: 0.12, hold: 0.25 })
    else if (pal.kind === 'earth') {
      for (let i = 0; i < 4; i++) this.stone(p.x + fx * i * 0.75 + S() * 0.3, f.pos.y, p.z + fz * i * 0.75 + S() * 0.3, f.facing + S(), 0.42 + i * 0.13, 0.9 + i * 0.1, 0.5)
      v.dust(p.x + fx, f.pos.y, p.z + fz, 1.3, DIRT)
    } else if (pal.kind === 'water') {
      this.flow((u, o) => o.set(p.x + fx * u * 3.2 + fz * Math.sin(u * 9) * 0.35, p.y + Math.cos(u * 9) * 0.3, p.z + fz * u * 3.2 - fx * Math.sin(u * 9) * 0.35), 0.17 * k, 0.12, 0.45)
      v.pieces(p.x + fx, p.y, p.z + fz, 0.8, pal, fx, 0.15, fz)
    } else if (pal.kind === 'air') for (let i = 0; i < 3; i++) {
      h.cards.ring.add(p.x + fx * i * 0.5, p.y, p.z + fz * i * 0.5, { life: 0.3, delay: i * 0.04, w0: 0.6, w1: 2.6 + i * 0.5, a: AIR.core, b: AIR.edge, mode: MODE.FLAT, ax: fx, ay: 0.001, az: fz, vx: fx * 8, vz: fz * 8, drag: 2, add: 0.25 })
      v.swirl(p.x + fx * i, p.y, p.z + fz * i, 0.9, AIR, 0.35)
    }
    else {
      v.pieces(p.x, p.y, p.z, 1, pal, fx * 1.5, 0.1, fz * 1.5)
      if (pal.kind === 'lightning') for (let i = 0; i < 4; i++) v.bolt(p.x, p.y, p.z, p.x + fx * (3 + R() * 2) + S() * 1.1, p.y + S() * 0.8, p.z + fz * (3 + R() * 2) + S() * 1.1, pal, 0.08, 0.14 + i * 0.02)
      // a black gust straight ahead
      else if (pal.kind === 'shadow') for (let i = Math.round(12 * h.amount); i > 0; i--) h.blobs.add(p.x, p.y, p.z, { pal, r0: 0.18 * k, r1: 0.36 * k * (0.6 + R() * 0.6), life: 0.3 + R() * 0.25, delay: i * 0.008, vx: fx * (6 + R() * 7) + S() * 2, vy: S() * 1.4 + 0.4, vz: fz * (6 + R() * 7) + S() * 2, drag: 3.4, stretch: 0.7, amp: 0.5, flow: 1.1, hold: 0.2 })
    }
  }

  /** A heavy blow reaches the floor. */
  private floor(x: number, y: number, z: number, pal: Pal, pw: number): void {
    const v = this.v
    v.slam(x, y, z, pal.kind === 'earth' ? 1.2 * pw : 0.85, pal.kind === 'fire' ? pal : undefined)
    if (pal.kind === 'water') v.splash(x, y, z, 1.1)
    else if (pal.kind === 'fire') this.wave(x, y, z, 0.3, 1.5, 0.16, 0.45, 0.8)
    else if (pal.kind === 'air') v.windBurst(x, y + 0.5, z, 1.4)
    else if (pal.kind === 'lightning' || pal.kind === 'shadow') v.pieces(x, y + 0.3, z, 0.9 * pw, pal)
    else if (pal.kind === 'earth') {
      // jets of dust and teeth of rock around the fist
      for (let k = 0; k < 6; k++) {
        const a = k * 1.047 + R()
        this.stone(x + Math.cos(a) * 0.95, y, z + Math.sin(a) * 0.95, a, 0.34 + R() * 0.2, 0.9, 0.45)
        for (let i = 0; i < 3; i++) this.h.blobs.add(x + Math.cos(a) * 0.7, y + 0.1, z + Math.sin(a) * 0.7, { pal: DIRT, lit: 1, r0: 0.13, r1: 0.4, life: 0.5 + i * 0.12, delay: i * 0.03, vx: Math.cos(a) * (3 - i * 0.6), vy: 5 - i, vz: Math.sin(a) * (3 - i * 0.6), drag: 3.2, amp: 0.4, flow: 0.12, hold: 0.2 })
      }
    }
  }

  /** The end of an air slam. */
  private land(f: Fighter, pal: Pal): void {
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    const x = f.pos.x + fx * 0.7, z = f.pos.z + fz * 0.7
    this.floor(x, f.pos.y, z, pal, 1.5)
    this.v.groundRing(x, f.pos.y, z, 3, pal, 0.45)
    this.v.pieces(x, f.pos.y + 0.3, z, 0.9, pal, 0, 0.7, 0)
    this.h.flash(x, f.pos.y + 1, z, pal.light, 60, 10, 0.35)
  }
  /** true while an air slam falls: the caller draws the streak */
  falling(f: Fighter): boolean {
    return this.sw[f.id]?.slam === true
  }

  // --- longer shapes --------------------------------------------------------------------------------------
  private flow(path: (u: number, o: THREE.Vector3) => void, w: number, rev: number, life: number): void {
    const q = this.flows[this.nextFlow]!
    this.nextFlow = (this.nextFlow + 1) % this.flows.length
    q.on = true
    q.t = 0
    q.rev = rev
    q.life = life
    q.w = w
    q.seed = R() * 9
    for (let k = 0; k < PTS; k++) {
      path(k / (PTS - 1), PB)
      PB.toArray(q.p, k * 3)
    }
  }

  /** The element bursts up out of the ground (launchers). */
  column(x: number, g: number, z: number, pal: Pal, k: number): void {
    const h = this.h, v = this.v
    if (h.air(x, g, z)) return // it needs a floor to stand on
    if (this.pillars.length < 8) this.pillars.push({ pal, x, g, z, r: 0.75 * k, h: 4.2 * k, t: 0, life: 0.6, seed: R() * 9 })
    v.groundRing(x, g, z, 1.8 * k, pal)
    h.flash(x, g + 1.5, z, pal.light, 55 * k, 9, 0.4)
    if (pal.kind === 'fire') {
      for (let i = Math.round(20 * h.amount); i > 0; i--) h.blobs.add(x + S() * 0.25, g + 0.1, z + S() * 0.25, { pal, r0: 0.26 * k, r1: 0.4 * k * (0.5 + R() * 0.7), life: 0.4 + R() * 0.3, delay: i * 0.011, vx: S() * 1.1, vy: 8 + R() * 5, vz: S() * 1.1, drag: 1.6, stretch: 0.6, heat: 0.12, hold: 0.25 })
      h.decals.add(x, g, z, { tile: TILE.SCORCH, r: 1.2 * k, life: 6, color: [0.012, 0.009, 0.012], alpha: 0.85, glow: FIRE.edge, glowLife: 1.4 })
      v.embers(x, g + 1, z, 14, 5)
    } else if (pal.kind === 'water') v.splash(x, g, z, 1.3 * k)
    else if (pal.kind === 'earth') {
      this.stone(x, g, z, R() * 6, 1.25 * k, 0.9, 0)
      for (let i = 0; i < 5; i++) this.stone(x + Math.cos(i * 1.257) * 0.6, g, z + Math.sin(i * 1.257) * 0.6, i, 0.55 + R() * 0.3, 0.8, 0.35)
      v.slam(x, g, z, 1.3 * k)
    } else if (pal.kind === 'air') v.windBurst(x, g + 0.6, z, 1.6 * k)
    else v.pieces(x, g + 0.5, z, 1, pal, 0, 1.4, 0)
  }

  /** A wall of flames that runs over the floor from r0 to r1, then dies down. */
  wave(x: number, g: number, z: number, r0: number, r1: number, time: number, life: number, height: number): void {
    if (this.h.air(x, g, z)) return
    if (this.waves.length < 8) this.waves.push({ x, g, z, r0, r1, t: 0, time, life, h: height, seed: R() * 9 })
  }

  /** The element stays on the body that was hit. */
  mark(f: Fighter, x: number, y: number, z: number, pal: Pal, k: number): void {
    const old = this.marks.findIndex(m => m.id === f.id)
    if (old >= 0) this.marks.splice(old, 1)
    this.marks.push({ id: f.id, pal, t: 0, life: 0.45 + k * 0.7, k, seed: R() * 20, ox: (x - f.pos.x) * 0.6, oy: Math.min(1.5, Math.max(0.5, y - f.pos.y)), oz: (z - f.pos.z) * 0.6 })
  }

  update(world: World, dt: number): void {
    const h = this.h, v = this.v
    for (const q of this.flows) {
      if (!q.on) continue
      q.t += dt
      const all = q.rev + q.life
      if (q.t >= all) {
        q.on = false
        continue
      }
      const head = Math.min(1, q.t / q.rev), late = clamp01((q.t - q.rev) / q.life)
      const tail = late * 0.8, sag = late * late * 1.1
      const drip = (u: number, o: THREE.Vector3): void => {
        const f = lerp(tail, head, u) * (PTS - 1), i = Math.min(PTS - 2, Math.floor(f)), w = f - i
        const a = i * 3
        o.set(lerp(q.p[a]!, q.p[a + 3]!, w), lerp(q.p[a + 1]!, q.p[a + 4]!, w) - sag * (1 - u * 0.6) + Math.sin(u * 13 + q.seed - q.t * 18) * (0.04 + 0.1 * u), lerp(q.p[a + 2]!, q.p[a + 5]!, w))
      }
      h.tubes.now(drip, u => q.w * (0.12 + 0.88 * u ** 0.7) * Math.min(1, (1 - u) * 9 + 0.15) * (1 - late * 0.75) * (1 + 0.22 * Math.sin(u * 25 + q.t * 20)), WATER.mid)
      if (late > 0.1 && emitN(dt * 30 * h.amount)) {
        drip(R(), PB)
        h.blobs.add(PB.x, PB.y, PB.z, { pal: WATER, r0: 0.06, r1: 0.03, life: 0.4, vy: -0.5, vx: S() * 0.5, vz: S() * 0.5, g: 12, stretch: 0.7, hold: 0.8 })
      }
    }
    for (let i = this.marks.length - 1; i >= 0; i--) {
      const m = this.marks[i]!
      m.t += dt
      const f = world.fighters[m.id]
      if (!f || m.t >= m.life || f.act === ACT.DEAD) {
        this.marks.splice(i, 1)
        continue
      }
      const u = m.t / m.life, x = f.pos.x + m.ox, y = f.pos.y + m.oy, z = f.pos.z + m.oz
      const n = 3 + Math.round(m.k * 3)
      if (m.pal.kind === 'fire') {
        for (let k = 0; k < n; k++) {
          const a = k * 2.1 + m.seed, s = (0.4 + m.k * 0.3) * (1 - u * 0.7)
          h.cards.flame.now(x + Math.cos(a) * 0.22, y - 0.25 + (k % 3) * 0.22, z + Math.sin(a) * 0.22, s, s * 1.8, MODE.UP, 0, 1, 0, 0, u * 0.5, m.seed + k, FIRE.core, FIRE.edge, 0, 1.6)
        }
        if (emitN(dt * 14)) v.embers(x, y, z, 1, 2)
      } else if (m.pal.kind === 'water') for (let k = 0; k < n + 2; k++) {
        const a = k * 2.4 + m.seed, s = (0.24 + m.k * 0.2) * Math.min(1, u * 9) * Math.min(1, (1 - u) * 5)
        h.solid[k % 2 ? 'crystal0' : 'crystal1'].along(x + Math.cos(a) * 0.17, y + (k % 3) * 0.18 - 0.25, z + Math.sin(a) * 0.17, Math.cos(a), 0.55, Math.sin(a), a, s * 1.3, s, s * 1.3, 1, 1, 1)
      } else if (m.pal.kind === 'earth') {
        if (emitN(dt * 22)) h.blobs.add(x + S() * 0.25, y + S() * 0.3, z + S() * 0.25, { pal: DIRT, lit: 1, r0: 0.1, r1: 0.24, life: 0.4, vy: -0.4, amp: 0.4, flow: 0.1, hold: 0.15 })
        if (emitN(dt * 14)) v.pebbles(x, y, z, 1, 1.2, 0.07, h.groundAt(x, z, f.pos.y))
      } else if (m.pal.kind === 'air') {
        if (emitN(dt * 20)) v.swirl(f.pos.x, y + S() * 0.4, f.pos.z, 0.55 + R() * 0.25, AIR, 0.26, true, 0.06)
      } else if (emitN(dt * 26)) h.cards.dot.add(x + S() * 0.3, y + S() * 0.4, z + S() * 0.3, { life: 0.35, w0: 0.09, w1: 0.02, a: m.pal.core, b: m.pal.edge, vy: 1.4 })
    }
    for (let i = this.pillars.length - 1; i >= 0; i--) {
      const p = this.pillars[i]!
      p.t += dt
      const u = p.t / p.life
      if (u >= 1) {
        this.pillars.splice(i, 1)
        continue
      }
      const up = 1 - (1 - Math.min(1, u * 3)) ** 2, end = clamp01((u - 0.45) / 0.55)
      if (p.pal.kind === 'water') for (let k = 0; k < 3; k++) h.tubes.now((q, o) => {
        const a = q * 6.5 + p.t * 13 + k * 2.094 + p.seed, r = p.r * (0.35 + q * 0.5)
        o.set(p.x + Math.cos(a) * r, p.g - 0.2 + q * p.h * up - end * end * 2 * (1 - q), p.z + Math.sin(a) * r)
      }, q => (0.2 * (1 - q * 0.75) + 0.02) * (1 - end), WATER.mid)
      else if (p.pal.kind !== 'earth') {
        const pal = p.pal.kind === 'air' ? STORM : p.pal
        h.funnels.now(FUNNEL.TORNADO, p.x, p.g, p.z, p.r * 1.25, p.h * up, pal, p.seed, 0.8, 1.6, 1.7, 0.12, end)
        h.funnels.now(p.pal.kind === 'air' ? FUNNEL.TORNADO : FUNNEL.COLUMN, p.x, p.g, p.z, p.r * 0.7, p.h * 1.08 * up, pal, p.seed + 2, 0.7, 2.1, 2, 0.12, end)
      }
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]!
      w.t += dt
      if (w.t >= w.time + w.life) {
        this.waves.splice(i, 1)
        continue
      }
      const run = Math.min(1, w.t / w.time), late = clamp01((w.t - w.time) / w.life)
      const r = lerp(w.r0, w.r1, 1 - (1 - run) ** 1.6)
      const ht = w.h * (0.45 + 0.55 * run) * (1 - late * 0.75)
      const n = Math.min(64, Math.round((8 + r * 11) * (0.5 + h.amount * 0.5)))
      for (let k = 0; k < n; k++) {
        const e = Math.sin(k * 12.9 + w.seed) * 0.5 + 0.5, a = (k / n) * 6.283 + e * 0.1
        const d = r * (0.93 + e * 0.13), x = w.x + Math.cos(a) * d, z = w.z + Math.sin(a) * d, s = ht * (0.75 + e * 0.5)
        h.cards.flame.now(x, h.groundAt(x, z, w.g) - 0.06, z, s * 0.62, s, MODE.UP, 0, 1, 0, 0, late * 0.8, w.seed + k * 1.31, FIRE.core, FIRE.edge, 0, 1.3 + e * 0.5)
      }
      if (run < 1) for (let k = emitN(dt * 90 * h.amount); k > 0; k--) {
        const a = R() * 6.283
        h.blobs.add(w.x + Math.cos(a) * r, w.g + 0.25, w.z + Math.sin(a) * r, { pal: FIRE, r0: 0.16 * w.h, r1: 0.24 * w.h, life: 0.3 + R() * 0.2, vx: Math.cos(a) * 4, vy: 1.5 + R() * 2, vz: Math.sin(a) * 4, drag: 3, g: -2, stretch: 0.4, hold: 0.25 })
      }
      if (emitN(dt * 20)) v.embers(w.x + Math.cos(w.t * 40) * r, w.g + ht * 0.6, w.z + Math.sin(w.t * 40) * r, 1, 3)
      h.light(w.x, w.g + 1.4, w.z, FIRE.light, 50 * (1 - late), 6 + r * 2)
    }
  }
}
const PA = new THREE.Vector3()
const PB = new THREE.Vector3()
const PC = new THREE.Vector3()
const PD = new THREE.Vector3()
