// Everything that burns, breaks and shines in the six super scenes (data/heroes/finales.ts). It runs on the clock of the scene and uses
// the pooled effect systems of the hub, so nothing is made during play. Every scene in the match is drawn, also the one that somebody
// only sees from the outside; the sky belongs to the one that the camera shows (stage.ts).
import * as THREE from 'three/webgpu'
import { FINALES, markAt, SKY } from '../../data/heroes/finales'
import { abilityOf } from '../../sim/abilities/engine'
import { formLevel } from '../../sim/abilities/forms'
import { SCENE } from '../../sim/combat/finale'
import { ACT, type Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import type { Attacks } from '../fx/attacks'
import { MODE } from '../fx/cards'
import type { Dragons } from '../fx/dragon'
import type { Hub } from '../fx/hub'
import { TILE } from '../fx/noise'
import { AIR, BY_ELEM, DUST, EARTH, FIRE, GOLD, HIT, ICE, LIGHTNING, SHADOW, SMOKE, STEAM, WATER, type Pal, type RGB } from '../fx/palette'
import { PLATE, WALL } from '../fx/shapes'
import { STRIP } from '../fx/strips'
import { FUNNEL, SHELL, TUBE } from '../fx/volumes'
import { Backdrop } from './backdrop'
import { SceneClock, type Stage } from './stage'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
/** 0..1 between two ticks, soft */
const sm = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const lin = (a: number, b: number, x: number): number => clamp01((x - a) / (b - a))
/** the same numbers every time */
const h1 = (n: number): number => {
  const s = Math.sin(n * 127.1 + 3.7) * 43758.5453
  return s - Math.floor(s)
}
const WHITE: RGB = [1.8, 1.8, 1.8]
const INK: RGB = [0.02, 0.008, 0.03]
const SOIL: RGB = [0.05, 0.035, 0.03]
const SUNP: Pal = { kind: 'fire', core: [1.75, 1.42, 0.62], mid: [1.5, 0.78, 0.1], edge: [1.2, 0.32, 0.01], light: 0xffc070 }
const STORMP: Pal = { kind: 'air', core: [0.62, 0.6, 0.86], mid: [0.3, 0.28, 0.5], edge: [0.1, 0.08, 0.2], light: 0xb0a0ff }
const RED: Pal = { kind: 'shadow', core: [1.7, 0.4, 0.28], mid: [1.05, 0.03, 0.06], edge: [0.4, 0, 0.04], light: 0xff2030 }
const NIGHT: Pal = { kind: 'shadow', core: [0.5, 0.02, 0.07], mid: [0.12, 0, 0.03], edge: [0.02, 0, 0.012], light: 0x000000 }
const AMBER: Pal = { kind: 'earth', core: [1.7, 1.2, 0.5], mid: [1.4, 0.62, 0.14], edge: [0.8, 0.26, 0.04], light: 0xffa040 }
const PALE: RGB = [0.46, 0.68, 0.86]

type V3 = THREE.Vector3
const vec = (x = 0, y = 0, z = 0): V3 => new THREE.Vector3(x, y, z)
const HIST = 40

type Run = {
  id: string; clock: SceneClock; last: number; T: number; seed: number
  f: Fighter; foe: Fighter | null; lv: number
  o: V3; fw: V3; sd: V3
  /** chest of him and of the enemy */
  A: V3; E: V3
  ha: Float32Array; he: Float32Array; hn: number; ht: number
  acc: number
}

export class FinaleFx {
  readonly sky = new Backdrop()
  /** which scene the camera shows (app.ts) */
  static view: Stage | null = null
  private runs = new Map<number, Run>()
  private c!: Run
  private dt = 0
  private readonly mk: [number, number, number] = [0, 0, 0]
  private readonly q = vec()
  private readonly q2 = vec()
  private readonly pts = new Float32Array(48 * 3)

  constructor(private h: Hub, private v: Vfx, private atk: Attacks, private dragons: Dragons) {}

  update(w: World, dt: number, alpha: number, at: (i: number) => { x: number; y: number; z: number } | null): void {
    const seen = FinaleFx.view
    let shown = false
    for (const f of w.fighters) {
      if (f.act === ACT.CAST && f.cast === 3 && f.castI >= 0) this.rush(f, at(f.id), dt)
      if (f.act !== ACT.GRAB || f.holdM !== SCENE || !FINALES[f.hero]) {
        if (this.runs.size > 0) this.runs.delete(f.id)
        continue
      }
      const id = `${f.mkx} ${f.mkz} ${f.holdA}`
      let c = this.runs.get(f.id)
      if (!c || c.id !== id || f.holdT < c.last - 4) {
        c = {
          id, clock: new SceneClock(), last: -1, T: 0, seed: R() * 9, f, foe: null, lv: Math.max(1, Math.min(4, formLevel(f))), o: vec(f.mkx, f.mky, f.mkz),
          fw: vec(-Math.sin(f.holdA), 0, -Math.cos(f.holdA)), sd: vec(Math.cos(f.holdA), 0, -Math.sin(f.holdA)), A: vec(), E: vec(),
          ha: new Float32Array(HIST * 3), he: new Float32Array(HIST * 3), hn: 0, ht: 0, acc: 0,
        }
        this.runs.set(f.id, c)
      }
      this.c = c
      this.dt = dt
      if (f.hold > 0) c.foe = w.fighters[f.hold - 1]!
      c.T = c.clock.read(w, f, alpha)
      const a = at(f.id)
      if (a) c.A.set(a.x, a.y + 1.05, a.z)
      const S0 = FINALES[f.hero]!
      if (c.foe && c.T < S0.fall + 1) {
        const e = at(c.foe.id)
        if (e) c.E.set(e.x, e.y + 1, e.z)
      } else c.E.copy(c.o).setY(c.o.y + 0.6)
      this.trail(c)
      const pal = BY_ELEM[S0.elem] ?? HIT
      this.opening(pal)
      ;(this as unknown as Record<string, () => void>)[f.hero]!()
      this.end(pal)
      if (seen && seen.on && seen.who === f.id) {
        shown = true
        const F = seen.film, [t0, t1, t2, t3] = F.skyT
        this.sky.sky(F.sky, sm(t0, t1, c.T) * (1 - sm(t2, t3, c.T)), this.h.eye, dt)
      }
      c.last = c.T
    }
    if (!shown) this.sky.sky(null, 0, this.h.eye, dt)
    if (!shown || this.c?.f.hero !== 'umbra') this.sky.setMoon(0, 0, 0, 0, 0, 0, 1, 0, 0, 1)
  }

  /** The first blow is on its way: a spear of the element with him in it. */
  private rush(f: Fighter, p: { x: number; y: number; z: number } | null, dt: number): void {
    const S0 = FINALES[f.hero], h = this.h
    if (!S0 || !p || abilityOf(f, 2)?.do[0]?.kind !== 'finale') return
    const pal = BY_ELEM[S0.elem] ?? HIT, x = p.x, y = p.y + 1, z = p.z, dx = f.cdx, dy = f.cdy, dz = f.cdz
    const tail = vec(x - dx * 9, y - dy * 9, z - dz * 9), nose = vec(x + dx * 0.9, y + dy * 0.9, z + dz * 0.9)
    this.band(tail, nose, 0.85, pal, 0.35)
    this.band(tail.addScaledVector(vec(dx, dy, dz), 3), nose, 0.34, { ...pal, mid: WHITE }, 0.6)
    h.shells.now(SHELL.BURST, x + dx * 0.4, y + dy * 0.4, z + dz * 0.4, 1.25, pal, 0.6, 0.35, h.time * 4)
    for (let k = emitN(dt * 60); k > 0; k--) h.cards.ring.add(x, y, z, { life: 0.28, w0: 0.8, w1: 3.4, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: dx, ay: dy + 0.001, az: dz, add: 0.4, alpha: 0.6 })
    for (let k = emitN(dt * 130 * h.amount); k > 0; k--) h.cards.streak.add(x + S() * 1.6, y + S() * 1.4, z + S() * 1.6, { life: 0.25, w0: 0.09, w1: 0.02, h0: 2.6, h1: 1, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: dx, ay: dy, az: dz, vx: -dx * 14, vy: -dy * 14, vz: -dz * 14, add: 0.5 })
    if (f.grounded && emitN(dt * 40)) this.v.dust(x, p.y, z, 1)
    h.light(x, y + 1.5, z, pal.light, 16, 12)
  }
  private band(a: V3, b: V3, width: number, pal: Pal, add: number): void {
    const p = this.pts
    for (let k = 0; k < 6; k++) {
      p[k * 3] = lerp(a.x, b.x, k / 5)
      p[k * 3 + 1] = lerp(a.y, b.y, k / 5)
      p[k * 3 + 2] = lerp(a.z, b.z, k / 5)
    }
    this.h.strips.lineNow(p, 6, width, pal, 1.7, STRIP.TRAIL, add, 0.95, 0.2)
  }

  // --- tools --------------------------------------------------------------------------------------------------------
  /** Did the clock pass this tick in this frame? */
  private on(t: number): boolean {
    return this.c.last < t && this.c.T >= t
  }
  private P(f: number, u: number, s: number, out = vec()): V3 {
    const c = this.c
    return out.copy(c.o).addScaledVector(c.fw, f).addScaledVector(c.sd, s).setY(c.o.y + u)
  }
  private trail(c: Run): void {
    // one point for every tick or so
    c.ht += this.dt * 60
    if (c.hn > 1 && c.ht < 0.8) return
    c.ht = 0
    const put = (h: Float32Array, p: V3): void => {
      const n = Math.min(c.hn, HIST - 1)
      if (n > 0 && Math.hypot(p.x - h[(n - 1) * 3]!, p.y - h[(n - 1) * 3 + 1]!, p.z - h[(n - 1) * 3 + 2]!) > 17) for (let k = 0; k < n; k++) p.toArray(h, k * 3)
      if (c.hn >= HIST) h.copyWithin(0, 3)
      p.toArray(h, n * 3)
    }
    put(c.ha, c.A)
    put(c.he, c.E)
    c.hn = Math.min(HIST, c.hn + 1)
  }
  /** The way he came: a band of light. n: how many ticks of it. */
  private tail(who: 'a' | 'e', n: number, width: number, pal: Pal, style: number = STRIP.TRAIL, add = 0.5, alpha = 1): void {
    const c = this.c, k = Math.min(c.hn, n)
    if (k > 2) this.h.strips.lineNow((who === 'a' ? c.ha : c.he).subarray((c.hn - k) * 3, c.hn * 3), k, width, pal, c.seed, style, add, alpha, 0.12)
  }
  private line(a: V3, b: V3, width: number, pal: Pal, life: number, add = 0.6, alpha = 1): void {
    const p = this.pts
    for (let k = 0; k < 6; k++) {
      const u = k / 5
      p[k * 3] = lerp(a.x, b.x, u)
      p[k * 3 + 1] = lerp(a.y, b.y, u)
      p[k * 3 + 2] = lerp(a.z, b.z, u)
    }
    if (life > 0) this.h.strips.line(p, 6, width, pal, life, STRIP.TRAIL, add, alpha, 0.3)
    else this.h.strips.lineNow(p, 6, width, pal, this.c.seed, STRIP.TRAIL, add, alpha, 0.3)
  }
  /** A flash of lightning between two points, new in every call. */
  private arc(a: V3, b: V3, width: number, wild: number, pal: Pal, life = 0): void {
    const p = this.pts, n = 14
    const l = a.distanceTo(b)
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), w = Math.sin(u * 3.1416) * wild * l
      p[k * 3] = lerp(a.x, b.x, u) + S() * w
      p[k * 3 + 1] = lerp(a.y, b.y, u) + S() * w
      p[k * 3 + 2] = lerp(a.z, b.z, u) + S() * w
    }
    if (life > 0) this.h.strips.line(p, n, width, pal, life, STRIP.TRAIL, 0.8)
    else this.h.strips.lineNow(p, n, width, pal, R() * 9, STRIP.TRAIL, 0.8)
  }
  /** Streaks of light that run to a point. */
  private gather(p: V3, r: number, n: number, pal: Pal, w = 0.12): void {
    for (let k = emitN(n * this.dt * this.h.amount); k > 0; k--) {
      const a = R() * 6.283, e = S(), q = Math.sqrt(1 - e * e), d = r * (0.8 + R() * 0.5), t = 0.35 + R() * 0.2, sp = d / t
      const x = Math.cos(a) * q, z = Math.sin(a) * q
      this.h.cards.streak.add(p.x + x * d, p.y + e * d, p.z + z * d, { life: t, w0: w, w1: w * 0.4, h0: r * 0.12, h1: r * 0.3, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: -x * sp, vy: -e * sp, vz: -z * sp, follow: true, add: 0.6 })
    }
  }
  /** Lines of speed that fly past while somebody goes up or down. */
  private wind(p: V3, up: number, n: number, a: RGB, b: RGB): void {
    for (let k = emitN(n * this.dt * this.h.amount); k > 0; k--) {
      const an = R() * 6.283, d = 1.6 + R() * 6
      this.h.cards.streak.add(p.x + Math.cos(an) * d, p.y - up * 5 + S() * 4, p.z + Math.sin(an) * d, { life: 0.22 + R() * 0.1, w0: 0.07, w1: 0.03, h0: 3 + R() * 3, h1: 2, a, b, mode: MODE.ALONG, ax: 0, ay: up, az: 0, vy: up * 50, follow: true, add: 0.4, alpha: 0.75 })
    }
  }
  /** One heavy blow in the air. */
  private smack(p: V3, k: number, pal: Pal): void {
    const h = this.h, c = this.c
    this.v.hit(p.x, p.y, p.z, Math.min(1, k), pal, c.fw.x, 0.1, c.fw.z)
    h.cards.star.add(p.x, p.y, p.z, { life: 0.2, w0: 1.6 * k, w1: 4.6 * k, a: WHITE, b: pal.mid, rot: R() * 6, add: 0.2 })
    this.v.shell(p.x, p.y, p.z, 2.6 * k, pal, 0.3)
    for (let q = 0; q < 2; q++) h.cards.ring.add(p.x, p.y, p.z, { life: 0.35 + q * 0.12, delay: q * 0.05, w0: 1, w1: (7 + q * 4) * k, a: pal.core, b: pal.edge, mode: q ? MODE.FLAT : MODE.FACE, ax: c.fw.x + S() * 0.3, ay: 0.25 + S() * 0.3, az: c.fw.z, add: 0.5 })
    for (let q = Math.round(16 * k * h.amount); q > 0; q--) {
      const a = R() * 6.283, e = S(), s = 14 + R() * 18
      h.cards.streak.add(p.x, p.y, p.z, { life: 0.25 + R() * 0.2, w0: 0.12, w1: 0.03, h0: 1.7 * k, h1: 0.7, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: Math.cos(a) * s, vy: e * s, vz: Math.sin(a) * s, drag: 4, follow: true, add: 0.5 })
    }
    h.flash(p.x, p.y + 1.5, p.z, pal.light, 26 * k, 16, 0.3)
  }
  private readonly tmp = vec()

  // --- the same for all ----------------------------------------------------------------------------------------------
  /** The first blow, and the way up. */
  private opening(pal: Pal): void {
    const c = this.c, h = this.h, T = c.T, E = c.E
    if (this.on(0)) {
      this.smack(this.tmp.copy(E).addScaledVector(c.fw, -0.35).setY(E.y + 0.35), 1, pal)
      this.v.dust(c.o.x, c.o.y, c.o.z, 1.6)
      this.v.groundRing(c.o.x, c.o.y, c.o.z, 6, DUST, 0.5)
    }
    if (T > 13 && T < 64 && c.f.hero !== 'umbra' && c.f.hero !== 'tide') this.wind(E, 1, 70, WHITE, pal.mid)
  }

  /** The enemy meets the ground: light, a dome of force, a wall that rolls away, a column up to the clouds, and what the element leaves. */
  private end(pal: Pal): void {
    const c = this.c, h = this.h, v = this.v, F = FINALES[c.f.hero]!, t = (c.T - F.fall) / 60, o = c.o, big = 0.94 + c.lv * 0.06, amp = h.amount
    const falls = c.T > F.fall - 50 && t < 0
    if (falls) this.wind(c.E, -1, 90, WHITE, pal.mid)
    if (t < 0) return
    const x = o.x, z = o.z, g = h.groundAt(x, z, o.y), r = F.r * big
    if (this.on(F.fall)) {
      const y = o.y + 1.5
      h.cards.star.add(x, y + 2, z, { life: 0.3, w0: r * 1.2, w1: r * 3.6, a: pal.core, b: pal.edge, rot: R() * 6, add: 0.2 })
      h.cards.glow.add(x, y + 2, z, { life: 0.7, w0: r * 7, w1: r * 4, a: pal.mid, b: pal.edge, alpha: 0.42 })
      for (let k = 0; k < 4; k++) h.cards.ring.add(x, o.y + 0.4 + k * 0.2, z, { life: 0.7 + k * 0.16, delay: k * 0.07, w0: 3, w1: r * (3 + k * 1.1), a: k % 2 ? WHITE : pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, add: 0.5 })
      for (let k = 0; k < 3; k++) h.cards.ring.add(x, y + 4 + k * 5, z, { life: 0.8, delay: 0.05 + k * 0.08, w0: 4, w1: r * (2.4 - k * 0.45), a: pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, ax: S() * 0.12, az: S() * 0.12, add: 0.5 })
      for (let k = Math.round(70 * amp); k > 0; k--) {
        const a = R() * 6.283, e = 0.15 + R() * 0.85, s = 26 + R() * 44
        h.cards.streak.add(x, y, z, { life: 0.6 + R() * 0.6, w0: 0.34, w1: 0.05, h0: 5, h1: 2, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: Math.cos(a) * s * (1 - e * 0.5), vy: e * s, vz: Math.sin(a) * s * (1 - e * 0.5), g: 16, drag: 1.4, follow: true, add: 0.4 })
      }
      for (let k = Math.round(46 * amp); k > 0; k--) {
        const a = R() * 6.283, s = 7 + R() * 17
        h.bit(k % 3 ? 'rock0' : 'rock1', x + Math.cos(a) * 3, o.y + 1, z + Math.sin(a) * 3, Math.cos(a) * s, 13 + R() * 22, Math.sin(a) * s, 0.25 + R() * R() * 1.3, 4, rockColor(k), g)
      }
      // the ball: big rolling clouds of the element itself
      const ball = pal.kind === 'earth' || pal.kind === 'air' ? DUST : pal
      for (let k = 0; k < 40; k++) {
        const e = 1 - (k + 0.5) / 40, q = Math.sqrt(1 - e * e), a = k * 2.39996, s = r * (1.5 + R() * 0.7)
        h.blobs.add(x + Math.cos(a) * q * 3, o.y + 1 + e * 3, z + Math.sin(a) * q * 3, { pal: k % 4 === 0 && pal.kind === 'fire' ? SMOKE : ball, lit: ball === DUST || (k % 4 === 0 && pal.kind === 'fire') ? 1 : 0, r0: r * 0.2, r1: r * (0.3 + R() * 0.14), life: 0.8 + R() * 0.6, vx: Math.cos(a) * q * s, vy: e * s * 1.15 + 1, vz: Math.sin(a) * q * s, drag: 1.7, amp: 0.42, flow: 0.6, hold: 0.25, heat: 0.1 })
      }
      h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.35, life: 14, color: SOIL, alpha: 0.95, glow: pal.edge, glowLife: 3 })
      this.atk.column(x, g, z, pal, 2.6)
      h.flash(x, y + 5, z, pal.light, 900, 70, 1.3)
      h.punch = 1
      v.blast(x, y + 0.6, z, Math.min(9, r * 0.7), pal)
    }
    // the dome of force
    if (t < 0.75) {
      const u = 1 - (1 - t / 0.75) ** 3
      h.shells.now(SHELL.BURST, x, o.y, z, r * (0.35 + 1.55 * u), pal, 0.9 * (1 - t / 0.75), t / 0.75, c.seed)
      h.shells.now(SHELL.BURST, x, o.y, z, r * (0.2 + 1.0 * u), pal, 1 - t / 0.75, t / 0.75, c.seed + 2)
    }
    // the light up to the clouds
    const beam = sm(0, 0.05, t) * (1 - sm(0.3, 0.85, t))
    if (beam > 0.01) {
      h.funnels.now(FUNNEL.COLUMN, x, o.y - 1, z, r * 0.5 * (0.4 + 0.6 * beam), 120, pal, c.seed, beam * 0.6, 1.6, 0.4, 0.05)
      h.beams.now(x, o.y - 1, z, 0, 1, 0, 120, r * 0.08 * beam, pal, c.seed, beam * 0.8)
    }
    // walls that roll away
    if (t < 1.2) {
      const u = t / 1.2, k = pal.kind === 'fire' ? WALL.FIRE : pal.kind === 'water' ? WALL.ICE : WALL.CLOUD
      h.walls.now(k, x, g, z, 2 + r * 2.1 * (1 - (1 - u) ** 2.4), (6.5 + r * 0.25) * (1 - u * 0.55), pal.kind === 'fire' ? FIRE : pal.kind === 'water' ? ICE : DUST, c.seed, u, 1 - u * u * 0.6, 0.5, 14, 0.05)
    }
    // the cloud over it
    if (t > 0.12 && t < 1.5) for (let k = emitN(this.dt * 46 * amp); k > 0; k--) {
      const a = R() * 6.283, d = R() * r * 0.36, warm = pal.kind === 'fire' && R() < 0.55 * (1 - t)
      h.blobs.add(x + Math.cos(a) * d, o.y + 1 + R() * 5, z + Math.sin(a) * d, { pal: warm ? FIRE : pal.kind === 'water' ? STEAM : pal.kind === 'shadow' ? NIGHT : pal.kind === 'fire' ? SMOKE : DUST, lit: warm || pal.kind === 'shadow' ? 0 : 1, r0: 1.4 + R(), r1: 3.6 + R() * 2.8, life: 1.7 + R() * 1.2, vx: Math.cos(a) * 3, vy: 11 + R() * 14, vz: Math.sin(a) * 3, drag: 0.9, amp: 0.4, flow: 0.4, hold: 0.3 })
    }
    if (t < 2.2) for (let k = emitN(this.dt * 34 * amp); k > 0; k--) h.cards.dot.add(x + S() * r * 1.4, o.y + R() * 12, z + S() * r * 1.4, { life: 1.3 + R(), w0: 0.16 + R() * 0.16, w1: 0.03, a: pal.core, b: pal.edge, vx: S() * 2, vy: 2 + R() * 4, vz: S() * 2, flutter: 3, add: 0.6 })
    if (t < 1.6) h.light(x, o.y + 5, z, pal.light, 420 * (1 - t / 1.6), 60)
    // the last form: gold in everything
    if (c.lv >= 4 && t < 1.8) for (let k = emitN(this.dt * 40 * amp); k > 0; k--) h.cards.streak.add(x + S() * r, o.y + 1, z + S() * r, { life: 0.7, w0: 0.14, w1: 0.03, h0: 3, h1: 2, a: GOLD.core, b: GOLD.edge, mode: MODE.ALONG, vy: 18 + R() * 18, follow: true, add: 0.7 })
  }

  // --- ember: LAST SUNRISE --------------------------------------------------------------------------------------------
  private readonly sun = vec()
  private ember(): void {
    const c = this.c, h = this.h, v = this.v, T = c.T, { A, E } = c
    if (T > 6 && T < 66) {
      this.tail('e', 26, 0.9, FIRE, STRIP.TRAIL, 0.3)
      h.funnels.now(FUNNEL.TORNADO, c.o.x, c.o.y, c.o.z, 1.7, Math.max(2, E.y - c.o.y), FIRE, c.seed, 0.9 * (1 - sm(40, 64, T)), 2.4, 1.6, 0.25, sm(34, 64, T))
      if (emitN(this.dt * 30)) v.embers(E.x, E.y - 1.4, E.z, 3, 2, 1.2)
    }
    if (T > 56 && T < 150) this.tail('a', 8, 0.24, FIRE, STRIP.TRAIL, 0.1)
    for (const t of [72, 82, 92, 101, 110, 118]) if (this.on(t)) {
      const p = this.tmp.copy(A).lerp(E, 0.62)
      this.smack(p, 0.5, FIRE)
      v.embers(p.x, p.y, p.z, 14, 3, 1.4)
    }
    if (this.on(130)) {
      this.smack(E, 1.5, FIRE)
      v.ballBurst(E.x, E.y, E.z, 3.4, FIRE, true)
    }
    if (T > 146 && T < 184) {
      this.tail('a', 18, 0.45, FIRE, STRIP.TRAIL, 0.1)
      if (emitN(this.dt * 26)) v.embers(A.x, A.y - 0.8, A.z, 3, 1, 0.7)
    }
    if (T < 172 || T >= 322) return
    // the sun: it grows over his hands, goes down with the enemy, and pushes him into the ground
    const grow = sm(174, 250, T), beat = 1 + 0.03 * Math.sin(h.time * 9), r = (0.25 + (8.2 + c.lv * 0.5) * grow ** 1.5) * beat
    const s = this.sun, over = this.q.copy(A).setY(A.y + 1.25 + r * 1.02).addScaledVector(c.fw, r * 0.12)
    const go = lin(258, 268, T) ** 2
    // on the enemy: he is at the front of it, black against the light
    this.q2.copy(E).setY(E.y + r * 0.93).addScaledVector(c.fw, -r * 0.3 * (1 - sm(268, 322, T)))
    s.copy(over).lerp(this.q2, go)
    const pal = c.lv >= 4 ? GOLD : SUNP
    h.suns.now(s.x, s.y, s.z, r, pal, c.seed)
    h.cards.glow.now(s.x, s.y, s.z, r * 5.2, r * 5.2, MODE.FACE, 0, 1, 0, 0, 0, 0, SUNP.core, SUNP.edge, 1, 0.62 * grow + 0.2)
    h.light(s.x, s.y, s.z, 0xff9a40, 500 * grow, 60)
    // flames that stand on its skin and bend over
    const n = Math.round(46 * grow * h.amount)
    for (let k = 0; k < n; k++) {
      const e = h1(k) * 2 - 1, a = h1(k + 50) * 6.283 + h.time * (0.3 + h1(k + 9) * 0.5), q = Math.sqrt(1 - e * e), x = Math.cos(a) * q, z = Math.sin(a) * q, l = r * (0.4 + 0.34 * Math.sin(h.time * (2 + h1(k + 5) * 3) + k)) * (0.7 + h1(k + 3) * 0.5)
      h.cards.flame.now(s.x + x * (r * 0.9 + l * 0.42), s.y + e * (r * 0.9 + l * 0.42), s.z + z * (r * 0.9 + l * 0.42), l * 0.95, l * 1.5, MODE.ALONG, x, e, z, 0, 0.1, k * 1.7, pal.core, pal.edge, 1, 1.6)
    }
    for (let k = 0; k < 2; k++) h.cards.ring.now(s.x, s.y, s.z, r * (3.1 + k * 0.9), r * (3.1 + k * 0.9), MODE.FLAT, Math.sin(h.time * 0.7 + k * 2) * 0.5, 1, Math.cos(h.time * 0.5 + k) * 0.5, h.time, 0.55, c.seed + k, pal.core, pal.edge, 0.7, 0.7 * grow)
    if (T < 256) this.gather(s, 6 + r * 2.4, 130 * (0.3 + grow), SUNP, 0.16)
    if (this.on(250)) for (let k = 0; k < 3; k++) h.cards.ring.add(s.x, s.y, s.z, { life: 0.8, delay: k * 0.1, w0: r * 2, w1: r * 7, a: WHITE, b: SUNP.mid, add: 0.6 })
    if (T > 262) {
      // a tail of fire behind the falling sun
      for (let k = emitN(this.dt * 120 * h.amount); k > 0; k--) {
        const a = R() * 6.283, d = r * (0.3 + R() * 0.7)
        h.blobs.add(s.x + Math.cos(a) * d, s.y + r * 0.5, s.z + Math.sin(a) * d, { pal: FIRE, r0: r * 0.32, r1: r * 0.08, life: 0.5 + R() * 0.4, vy: 5 + R() * 12, vx: S() * 3, vz: S() * 3, amp: 0.4, flow: 0.8, hold: 0.2, heat: 0.15 })
      }
      if (this.on(268)) {
        this.smack(E, 1.6, SUNP)
        for (let k = 0; k < 3; k++) h.cards.ring.add(s.x, s.y, s.z, { life: 0.8 + k * 0.15, delay: k * 0.05, w0: r * 2, w1: r * (6 + k * 2), a: SUNP.core, b: SUNP.edge, mode: MODE.FLAT, ay: 1, ax: S() * 0.2, add: 0.5 })
      }
    }
  }

  // --- tide: LEVIATHAN ------------------------------------------------------------------------------------------------
  /** Where its head is: round the enemy and three times through him. [tick, forward, up, side] */
  private static readonly SWIM: readonly (readonly [number, number, number, number])[] = [
    [70, -6, -48, 16], [86, 10, -26, 14], [98, 16, -8, -4], [108, 6, 4, -13], [118, 0, 0.4, 0], [126, -6, -3, 13], [134, -16, 2, 6], [142, -10, 8, -9], [150, 0, 1, 0], [158, 9, -6, 8],
    [166, 15, 2, -4], [176, 4, 13, -11], [186, 0, 1, 0], [193, -5, -9, 7], [200, -12, -2, 5], [207, -11, 5, -6], [214, 0, 8, -11], [221, 10, 9, -4], [228, 9, 11, 6], [235, 0, 12.5, 7],
  ]
  private swim(T: number, out: V3): V3 {
    const L = FinaleFx.SWIM
    T = Math.max(L[0]![0], Math.min(L[L.length - 1]![0], T))
    let i = 0
    while (i + 2 < L.length && L[i + 1]![0] <= T) i++
    const a = L[Math.max(0, i - 1)]!, b = L[i]!, d = L[i + 1]!, e = L[Math.min(L.length - 1, i + 2)]!, u = (T - b[0]) / (d[0] - b[0])
    const f = (j: 1 | 2 | 3): number => 0.5 * (2 * b[j] + (d[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * u * u + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * u * u * u)
    return this.P(f(1), SKY + 1 + f(2), f(3), out)
  }
  private readonly body = new Float32Array(42 * 3)
  private tide(): void {
    const c = this.c, h = this.h, v = this.v, T = c.T, { A, E } = c
    if (this.on(0)) v.splash(E.x, c.o.y, E.z, 2.6)
    // a ball of the sea closes round him, and arms of water carry it up
    if (T > 10 && T < 118) {
      const k = sm(10, 26, T) * (1 - sm(112, 118, T))
      h.shells.now(SHELL.BUBBLE, E.x, E.y, E.z, 2.1 * k + 0.1, WATER, 0.9 * k, 0, c.seed)
      const root = sm(58, 92, T)
      if (root < 1) for (let q = 0; q < 4; q++) h.tubes.now((u, o) => {
        const w = root + (1 - root) * u, y = c.o.y + (E.y - 1.8 - c.o.y) * w, a = w * 9 + h.time * 3.2 + q * 1.571, d = 1 + (1 - w) * 3 * (0.6 + 0.4 * Math.sin(w * 7 + h.time * 4))
        o.set(E.x + Math.cos(a) * d, y, E.z + Math.sin(a) * d)
      }, u => 0.5 * (1 - root) * (0.4 + 0.6 * Math.sin(Math.min(1, u * 1.3 + 0.1) * 3)) + 0.04, WATER.mid, TUBE.WATER)
      if (T < 80 && emitN(this.dt * 9)) v.splash(c.o.x + S() * 2, c.o.y, c.o.z + S() * 2, 1.3)
    }
    if (this.on(118)) v.ballBurst(E.x, E.y, E.z, 3, WATER)
    for (const t of [118, 150, 186]) if (this.on(t)) this.smack(E, t === 186 ? 1.7 : 1.3, WATER)
    if (T > 72 && T < 278) {
      const n = 42, frozen = sm(204, 236, T), p = this.body
      for (let k = 0; k < n; k++) {
        const q = this.swim(Math.min(T, 235) - k * 1.25, this.q)
        q.toArray(p, k * 3)
      }
      this.dragons.serpent(1000 + c.f.id, 2, Math.max(2, c.lv), 2.5 + c.lv * 0.12, 54, p, n, T > 196 ? 0.75 : [118, 150, 186].some(t => T > t - 14 && T < t) ? 1.15 : T > 86 && T < 98 ? 1 : 0.3, sm(72, 82, T), 0)
      if (frozen < 0.05) for (let k = emitN(this.dt * 80 * h.amount); k > 0; k--) {
        const i = Math.floor(R() * n) * 3
        h.cards.dot.add(p[i]! + S() * 1.8, p[i + 1]! + S() * 1.8, p[i + 2]! + S() * 1.8, { life: 0.5 + R() * 0.5, w0: 0.3, w1: 0.06, a: WHITE, b: WATER.mid, vx: S() * 5, vy: S() * 5, vz: S() * 5, g: 9, add: 0.2 })
      }
      // ice climbs over it, from the tail to the head
      if (frozen > 0) for (let k = 0; k < n; k++) {
        const g = clamp01((frozen * 1.25 - (1 - k / n) * 0.9) * 5)
        if (g <= 0 || k < 2) continue
        const i = k * 3, x = p[i]!, y = p[i + 1]!, z = p[i + 2]!
        for (let j = 0; j < 4; j++) {
          const a = h1(k * 7 + j) * 6.283, e = h1(k * 5 + j + 90) * 2 - 1, q = Math.sqrt(1 - e * e), s = (0.7 + h1(k + j * 31) * 1.1) * g * (1.25 - k / n)
          h.solid[j % 2 ? 'crystal0' : 'crystal1'].along(x + Math.cos(a) * q * 1.3, y + e * 1.3, z + Math.sin(a) * q * 1.3, Math.cos(a) * q, e, Math.sin(a) * q, k, s * 0.7, s * 1.9, s * 0.7, ...PALE)
        }
      }
    }
    // the flower of ice that holds him
    if (T > 204 && T < 278) {
      for (let k = 0; k < 40; k++) {
        const g = clamp01((T - 206 - h1(k + 7) * 22) / 9), ring = k % 3, a = (k / 40) * 6.283 * 3 + ring, e = [0.05, 0.75, -0.7][ring]!, q = Math.sqrt(1 - e * e)
        if (g <= 0) continue
        const b = 1 + 2.2 * (g - 1) ** 3 + 1.2 * (g - 1) ** 2, s = [2.3, 1.7, 1.6][ring]! * b * (0.75 + h1(k) * 0.5)
        h.solid[k % 2 ? 'crystal0' : 'crystal1'].along(E.x + Math.cos(a) * q * 1.5, E.y + e * 1.5, E.z + Math.sin(a) * q * 1.5, Math.cos(a) * q, e, Math.sin(a) * q, k, s * 0.42, s * 1.35, s * 0.42, ...PALE)
      }
      for (let k = emitN(this.dt * 60 * h.amount); k > 0; k--) h.cards.dot.add(E.x + S() * 16, E.y + S() * 10, E.z + S() * 16, { life: 1.6, w0: 0.13, w1: 0.05, a: WHITE, b: ICE.mid, vy: -1.2, flutter: 1.5, add: 0.4 })
      if (this.on(206)) {
        h.cards.ring.add(E.x, E.y, E.z, { life: 0.8, w0: 2, w1: 34, a: WHITE, b: ICE.edge, add: 0.5 })
        v.shell(E.x, E.y, E.z, 9, ICE, 0.6)
      }
      h.light(E.x, E.y, E.z, 0xa8e8ff, 40, 24)
    }
    if (this.on(278)) {
      // she snaps her fingers
      const p = this.body
      for (let k = 0; k < 42; k++) for (let j = 0; j < 3; j++) {
        const i = k * 3, dx = p[i]! - E.x + S() * 3, dy = p[i + 1]! - E.y + S() * 3, dz = p[i + 2]! - E.z + S() * 3, l = Math.hypot(dx, dy, dz) || 1, s = 6 + R() * 16
        h.bit(j % 2 ? 'crystal0' : 'crystal1', p[i]! + S(), p[i + 1]! + S(), p[i + 2]! + S(), (dx / l) * s, (dy / l) * s + 3, (dz / l) * s, 0.35 + R() * 0.8, 3.2, PALE, c.o.y)
      }
      for (let k = Math.round(60 * h.amount); k > 0; k--) {
        const a = R() * 6.283, e = S(), s = 12 + R() * 26
        h.cards.star.add(E.x + Math.cos(a) * s * 0.4, E.y + e * s * 0.3, E.z + Math.sin(a) * s * 0.4, { life: 0.25 + R() * 0.4, delay: R() * 0.3, w0: 0.4, w1: 1.6, a: WHITE, b: ICE.mid, rot: R() * 6, add: 0.5 })
      }
      this.smack(E, 2, ICE)
      v.shell(E.x, E.y, E.z, 14, ICE, 0.7)
      for (let k = 0; k < 3; k++) h.cards.ring.add(E.x, E.y, E.z, { life: 0.9, delay: k * 0.07, w0: 3, w1: 30 + k * 12, a: WHITE, b: ICE.edge, mode: k ? MODE.FLAT : MODE.FACE, ax: S() * 0.4, ay: 1, az: S() * 0.4, add: 0.5 })
    }
    if (T > 280 && T < 326) {
      this.tail('e', 24, 1.5, ICE, STRIP.TRAIL, 0.3)
      for (let k = 0; k < 9; k++) {
        const a = k * 0.7 + h.time * 5, s = 0.8 + h1(k) * 0.7
        h.solid.crystal0.along(E.x + Math.cos(a) * 1.3, E.y + 0.6 + h1(k + 4) * 2, E.z + Math.sin(a) * 1.3, Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4, k, s * 0.6, s * 2, s * 0.6, ...PALE)
      }
    }
    if (T >= 326) this.spikes(326, ICE, 'crystal')
    void A
  }

  /** Rings of points that break out of the ground round the crater and stay until the scene is over. */
  private spikes(from: number, pal: Pal, kind: 'crystal' | 'spire', c0: RGB = PALE): void {
    const c = this.c, h = this.h, T = c.T, r = FINALES[c.f.hero]!.r, out = 1 - sm(FINALES[c.f.hero]!.len - 14, FINALES[c.f.hero]!.len, T)
    for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 15; k++) {
      const n = ring * 15 + k, g = clamp01((T - from - ring * 3 - h1(n) * 4) / 5)
      if (g <= 0) continue
      const a = ((k + ring * 0.4) / 15) * 6.283, d = r * (0.42 + ring * 0.27) + h1(n + 8), x = c.o.x + Math.cos(a) * d, z = c.o.z + Math.sin(a) * d, y = h.groundAt(x, z, c.o.y)
      if (Math.hypot(x - c.A.x, z - c.A.z) < 4.6 || Math.hypot(x - h.eye.x, z - h.eye.z) < 6 || !h.footing(x, y, z)) continue
      const s = (1 + 1.7 * (g - 1) ** 3 + 0.8 * (g - 1) ** 2) * out * [1.7, 1.25, 0.8][ring]! * (0.7 + h1(n + 3) * 0.6), tilt = 0.55 + ring * 0.16
      if (kind === 'crystal') h.solid[n % 2 ? 'crystal0' : 'crystal1'].along(x, y + s * 0.8, z, Math.cos(a) * tilt, 1, Math.sin(a) * tilt, n, s * 0.85, s * 3.1, s * 0.85, ...c0)
      else h.solid.spire.along(x, y, z, Math.cos(a) * tilt, 1, Math.sin(a) * tilt, n, s * 0.8, s * 3.4, s * 0.8, ...c0)
    }
    void pal
  }

  // --- boulder: WORLD FIST --------------------------------------------------------------------------------------------
  /** A giant shape of stone. at: its middle, y: the way it stands, z: the way it looks. hot: 0..1 fire in its cracks */
  private giant(kind: 'handL' | 'handR' | 'giantFist', at: V3, y: V3, z: V3, size: number, hot: number): void {
    if (size < 0.02) return
    const x = vec().crossVectors(y, z).normalize(), e = this.turn.setFromRotationMatrix(this.basis.makeBasis(x, y, vec().crossVectors(x, y)), 'YXZ'), c = rockColor(0)
    this.h.solid[kind].now(at.x, at.y, at.z, e.x, e.y, e.z, size, size, size, lerp(c[0], 0.2, hot), lerp(c[1], 0.1, hot), hot > 0.02 ? -hot : c[2])
  }
  private readonly turn = new THREE.Euler(0, 0, 0, 'YXZ')
  private readonly basis = new THREE.Matrix4()
  /** Stones that fly to a place and become part of it. k: 0..1 how far it is built */
  private build(at: V3, r: number, k: number, seed: number): void {
    if (k <= 0 || k >= 1) return
    for (let i = 0; i < 26; i++) {
      const u = clamp01(k * 1.6 - h1(i + seed) * 0.6), off = 1 - u, a = h1(i * 3 + seed) * 6.283 + off * 2, e = h1(i * 5 + seed) * 2 - 1, q = Math.sqrt(1 - e * e), d = r * (0.5 + off * 4.5), s = r * (0.14 + h1(i) * 0.16) * Math.min(1, off * 5 + 0.2), c = rockColor(i)
      if (u <= 0) continue
      this.h.solid[i % 2 ? 'rock0' : 'rock1'].now(at.x + Math.cos(a) * q * d, at.y + e * d - off * r * 3, at.z + Math.sin(a) * q * d, i + off * 5, i * 2, off * 4, s, s, s, c[0], c[1], c[2])
    }
  }
  private boulder(): void {
    const c = this.c, h = this.h, v = this.v, T = c.T, { A, E } = c, up = vec(0, 1, 0)
    if (this.on(20)) {
      v.slam(E.x, c.o.y, E.z, 3.4)
      this.smack(this.tmp.copy(E).setY(c.o.y + 0.4), 1.2, EARTH)
      v.pebbles(E.x, c.o.y + 0.3, E.z, 30, 12, 0.24, c.o.y)
    }
    // the ground throws him up: a pillar as high as the sky. Then it breaks from the top
    if (T > 19 && T < 122) {
      const foot = this.P(0.6, 0, 0), top = Math.min(E.y - 1.1, c.o.y + SKY - 0.2) - foot.y, n = 34, step = (SKY + 1) / n
      for (let k = 0; k < n; k++) {
        const y = top - k * step, broke = Math.max(0, (T - 74 - k * 0.7) / 60)
        if (y < -step) break
        const col = rockColor(k), w = 1.35 + k * 0.045 + h1(k) * 0.3, fly = broke * (3 + h1(k + 2) * 6), a = h1(k + 5) * 6.283
        if (foot.y + y - 14 * broke * broke < c.o.y - 3) continue
        h.solid.rock0.now(foot.x + Math.cos(a) * fly, foot.y + y - 14 * broke * broke, foot.z + Math.sin(a) * fly, broke * 3 * h1(k + 7), h1(k + 1) * 6 + broke * 2, broke * 2, w, step * 0.75, w, col[0], col[1], col[2])
        if (k % 2 === 0) h.solid.rock1.now(foot.x + Math.cos(a) * (1.3 + fly), foot.y + y + 0.4 - 14 * broke * broke, foot.z + Math.sin(a) * (1.3 + fly), h1(k + 9) * 6, a, broke * 4, 0.8, 1, 0.8, col[0], col[1], col[2])
      }
      if (T < 62) for (let k = emitN(this.dt * 30 * h.amount); k > 0; k--) v.puff(foot.x + S() * 1.6, foot.y + top - R() * 4, foot.z + S() * 1.6, S() * 3, S() * 3, 0.6)
      if (T < 40 && emitN(this.dt * 16)) v.dust(foot.x + S() * 2, c.o.y, foot.z + S() * 2, 1.8)
    }
    // two hands
    if (T > 84 && T < 178) {
      const made = sm(84, 106, T), shut = lin(114, 126, T) ** 2.4, loose = sm(146, 162, T), size = 3.1
      for (const s of [1, -1]) {
        const at = vec().copy(E).addScaledVector(c.sd, s * (lerp(15, 1.3, shut) + Math.sin(T * 0.13 + s) * 0.3 * (1 - shut))).setY(E.y - 0.6)
        this.build(at, size * 1.2, made, s * 7 + 20)
        this.giant(s > 0 ? 'handL' : 'handR', at, up, c.sd.clone().multiplyScalar(-s), size * (0.2 + 0.8 * made) * sm(88, 98, T) * (1 - loose), 0.9 * shut * (1 - loose))
        if (this.on(148)) for (let k = Math.round(26 * h.amount); k > 0; k--) h.bit(k % 2 ? 'rock0' : 'rock1', at.x + S() * 3, at.y + S() * 6, at.z + S() * 3, S() * 7, 3 + R() * 7, S() * 7, 0.5 + R() * 0.8, 2.4, rockColor(k), c.o.y)
      }
      if (this.on(126)) {
        this.smack(E, 2, EARTH)
        v.ballBurst(E.x, E.y, E.z, 4, EARTH, true)
        for (let k = Math.round(50 * h.amount); k > 0; k--) h.bit(k % 2 ? 'rock0' : 'rock1', E.x + S() * 2, E.y + S() * 3, E.z + S() * 2, c.fw.x * S() * 16 + S() * 4, S() * 13, c.fw.z * S() * 16 + S() * 4, 0.2 + R() * 0.5, 2.6, rockColor(k), c.o.y)
        for (let k = 0; k < 3; k++) h.cards.ring.add(E.x, E.y, E.z, { life: 0.7 + k * 0.15, w0: 3, w1: 20 + k * 9, a: EARTH.core, b: EARTH.edge, mode: MODE.FLAT, ax: c.sd.x, ay: 0.02, az: c.sd.z, add: 0.35 })
      }
    }
    // a planet: every stone of the island comes up and closes round him
    if (T > 144 && T < 322) {
      const n = 110, open = this.on(264), burst = Math.max(0, (T - 264) / 60), Rp = lerp(1.6, 5.6 + c.lv * 0.2, sm(150, 232, T))
      const spin = h.time * 0.35
      for (let k = 0; k < n; k++) {
        const e = 1 - (2 * (k + 0.5)) / n, q = Math.sqrt(1 - e * e), a = k * 2.39996 + spin, come = lin(146 + (k / n) * 62, 176 + (k / n) * 62, T) ** 2, col = rockColor(k)
        if (come <= 0) continue
        const off = 1 - come, d = Rp * (0.86 + h1(k) * 0.2) + off * 16 + (k % 3 === 0 ? burst * 22 * h1(k + 6) : 0), w = a + off * 3, s = (1.15 + h1(k + 4) * 0.85) * lerp(0.6, 1, come) * (Rp / 5.2)
        h.solid[k % 2 ? 'rock0' : 'rock1'].now(E.x + Math.cos(w) * q * d, E.y + e * d - off * 34, E.z + Math.sin(w) * q * d, k + off * 5, k * 2 + off * 4, k * 3, s, s * 0.9, s, col[0], col[1], col[2])
      }
      // what glows between the stones
      const hot = sm(170, 236, T)
      if (hot > 0.02) {
        h.suns.now(E.x, E.y, E.z, Rp * 0.83 * hot, AMBER, c.seed)
        h.cards.glow.now(E.x, E.y, E.z, Rp * 5, Rp * 5, MODE.FACE, 0, 1, 0, 0, 0, 0, AMBER.core, AMBER.edge, 1, 0.34 * hot)
        h.light(E.x, E.y, E.z, 0xffa040, 240 * hot, 40)
      }
      if (T < 226) this.gather(E, 18, 60, AMBER, 0.12)
      if (open) {
        this.smack(this.tmp.copy(E).setY(E.y + Rp), 2.4, AMBER)
        v.shell(E.x, E.y, E.z, 15, EARTH, 0.6)
        for (let k = Math.round(60 * h.amount); k > 0; k--) {
          const a = R() * 6.283, s = 10 + R() * 22
          h.bit(k % 2 ? 'rock0' : 'rock1', E.x + Math.cos(a) * Rp, E.y + S() * Rp, E.z + Math.sin(a) * Rp, Math.cos(a) * s, 4 + R() * 12, Math.sin(a) * s, 0.4 + R() * 0.9, 3.4, rockColor(k), c.o.y)
        }
        for (let k = 0; k < 4; k++) h.cards.ring.add(E.x, E.y + Rp * 0.6, E.z, { life: 0.8 + k * 0.14, delay: k * 0.05, w0: 6, w1: 30 + k * 12, a: k % 2 ? WHITE : AMBER.core, b: EARTH.edge, mode: MODE.FLAT, ay: 1, ax: S() * 0.12, add: 0.5 })
      }
      if (T > 264) {
        this.tail('e', 22, 4.2, AMBER, STRIP.TRAIL, 0.15, 0.7)
        for (let k = emitN(this.dt * 60 * h.amount); k > 0; k--) h.blobs.add(E.x + S() * 5, E.y + 5 + R() * 4, E.z + S() * 5, { pal: k % 2 ? DUST : AMBER, lit: k % 2, r0: 1, r1: 2.6, life: 0.8, vy: 6, amp: 0.4, flow: 0.3, hold: 0.2 })
      }
    }
    // the fist
    if (T > 194) {
      const size = 3.5 + c.lv * 0.15, k = sm(194, 230, T), Rp = 5.6 + c.lv * 0.2
      const rest = this.q.copy(A).setY(A.y + 5.6).addScaledVector(c.fw, -2.2), push = this.q2.copy(E).setY(E.y + Rp + size * 0.8)
      const go = lin(254, 264, T) ** 3, at = vec().copy(rest).lerp(push, T >= 264 ? 1 : go)
      if (T >= 322) at.copy(c.o).setY(c.o.y + size * 0.55 - 8 * sm(376, 398, T))
      const lean = 1 - go, arm = vec(0, 1, 0).addScaledVector(c.fw, -0.4 * lean).normalize(), n = c.fw.clone().addScaledVector(arm, -c.fw.dot(arm)).normalize()
      this.build(at, size * 1.3, k, 40)
      this.giant('giantFist', at, arm, n, size * (0.15 + 0.85 * k) * sm(200, 212, T), sm(232, 256, T) * (1 - sm(330, 380, T)))
      if (T < 256) this.gather(at, 11, 40, AMBER, 0.12)
      if (T > 256 && T < 322) for (let q = 0; q < 6; q++) {
        const a = q * 1.047 + c.seed, p = this.tmp.set(at.x + Math.cos(a) * size * 1.3, at.y + size * 2, at.z + Math.sin(a) * size * 1.3)
        this.line(this.tmp.clone().setY(p.y + 16), p.clone().setY(at.y - size * 0.6), 0.5, AMBER, 0, 0.3, 0.8)
      }
    }
    if (T >= 322) this.spikes(322, EARTH, 'spire', rockColor(1))
  }
  // --- gale: SKY CUT ---------------------------------------------------------------------------------------------------
  private cuts(): { t: number; a: V3; b: V3 }[] {
    const c = this.c, S0 = FINALES.gale!, o = this.mk
    return [96, 106, 115, 123, 130, 136, 142, 150].map((t, i) => {
      markAt(S0.a, t - 5, o)
      const p = this.P(o[0], o[1] + 1, o[2])
      markAt(S0.a, t, o)
      const q = this.P(o[0], o[1] + 1, o[2]), d = q.clone().sub(p).normalize()
      markAt(S0.t, t, o)
      const m = this.P(o[0], o[1] + 0.75 + h1(i) * 0.6, o[2])
      void c
      return { t, a: m.clone().addScaledVector(d, -15), b: m.addScaledVector(d, 15) }
    })
  }
  private gale(): void {
    const c = this.c, h = this.h, v = this.v, T = c.T, { A, E } = c
    if (this.on(0)) v.windBurst(E.x, E.y, E.z, 3)
    if (T > 6 && T < 92) {
      const k = sm(6, 20, T) * (1 - sm(66, 90, T)), hgt = Math.max(5, E.y - c.o.y + 5)
      h.funnels.now(FUNNEL.TORNADO, c.o.x, c.o.y - 0.5, c.o.z, 3.4, hgt, AIR, c.seed, 0.8 * k, 2.6, 2.2, 0.5, 1 - k)
      h.funnels.now(FUNNEL.TORNADO, c.o.x, c.o.y - 0.5, c.o.z, 2.0, hgt * 0.98, AIR, c.seed + 3, 0.9 * k, 3.4, 3, 0.4, 1 - k)
      for (let q = emitN(this.dt * 40 * k * h.amount); q > 0; q--) v.leaves(c.o.x + S() * 3, c.o.y + R() * hgt, c.o.z + S() * 3, 2, 7)
      if (T < 50 && emitN(this.dt * 14)) v.dust(c.o.x + S() * 3, c.o.y, c.o.z + S() * 3, 1.6)
    }
    // leaves hang in the still air
    if (T > 60 && T < 240 && emitN(this.dt * 10)) v.leaves(E.x + S() * 12, E.y + S() * 7, E.z + S() * 12, 1, 0.8)
    if (T > 90 && T < 236) {
      const list = this.cuts()
      list.forEach((q, i) => {
        if (T < q.t - 3 || T > 226) return
        if (this.on(q.t)) {
          this.line(q.a, q.b, 0.75, AIR, 0.22, 0.5)
          h.cards.star.add((q.a.x + q.b.x) / 2, (q.a.y + q.b.y) / 2, (q.a.z + q.b.z) / 2, { life: 0.16, w0: 1.5, w1: 4.5, a: WHITE, b: AIR.edge, rot: R() * 6, add: 0.3 })
          h.cards.ring.add(E.x, E.y, E.z, { life: 0.3, w0: 0.6, w1: 6, a: WHITE, b: AIR.edge, add: 0.4 })
        }
        // the wound of the air stays: thin, and it trembles before it opens
        const k = clamp01((T - q.t + 3) / 3), tr = sm(196, 226, T)
        const b = this.q.copy(q.a).lerp(q.b, k)
        this.line(q.a, b, 0.035 + 0.05 * (1 - clamp01((T - q.t) / 8)) + 0.05 * tr * (0.6 + 0.4 * Math.sin(h.time * 60 + i)), AIR, 0, 0.75, 0.95)
      })
      if (T < 156) this.tail('a', 7, 0.5, AIR, STRIP.TRAIL, 0.5, 0.9)
      if (this.on(226)) {
        list.forEach((q, i) => {
          this.line(q.a, q.b, 2.4, AIR, 0.6 + i * 0.03, 0.45)
          for (let k = 0; k < 5; k++) {
            const p = this.q.copy(q.a).lerp(q.b, 0.3 + R() * 0.4), a = R() * 6.283
            h.cards.streak.add(p.x, p.y, p.z, { life: 0.5, w0: 0.24, w1: 0.03, h0: 5, h1: 2, a: WHITE, b: AIR.edge, mode: MODE.ALONG, vx: Math.cos(a) * 34, vy: S() * 34, vz: Math.sin(a) * 34, drag: 2.5, follow: true, add: 0.4 })
          }
        })
        this.smack(E, 2.2, AIR)
        v.windBurst(E.x, E.y, E.z, 7)
        v.shell(E.x, E.y, E.z, 12, AIR, 0.6)
        v.leaves(E.x, E.y, E.z, 50, 16)
      }
    }
    // a sword of wind as long as the sky
    if (T > 238 && T < 306) {
      const k = sm(240, 262, T), sw = lin(271, 277, T), ang = lerp(1.85, -1.45, sw < 1 ? sw * sw * (3 - 2 * sw) : 1), L = 52 * k, fade = 1 - sm(284, 304, T)
      const d = this.q2.copy(c.fw).multiplyScalar(Math.cos(ang)).setY(Math.sin(ang)), from = this.q.copy(A).setY(A.y + (sw < 0.5 ? 1 : 0))
      if (T < 284) {
        h.beams.now(from.x, from.y, from.z, d.x, d.y, d.z, L, 0.55 + 0.25 * Math.sin(h.time * 20) * 0.3, AIR, c.seed, fade)
        const tip = from.clone().addScaledVector(d, L)
        this.line(from, tip, 1.9, AIR, 0, 0.4, 0.85 * fade)
        for (let q = 0; q < 5; q++) v.swirl(from.x + d.x * L * (0.12 + q * 0.18), from.y + d.y * L * (0.12 + q * 0.18), from.z + d.z * L * (0.12 + q * 0.18), 1.3 + q * 0.5, AIR, 0.16, false, 0.08)
      }
      if (T < 270) this.gather(this.tmp.copy(from).addScaledVector(d, L * 0.4), 14, 110, AIR, 0.12)
      if (this.on(274)) {
        const S2 = c.fw.clone(), mid = from.clone()
        h.strips.slash((u, o) => {
          const a = lerp(1.7, -1.4, u)
          o.copy(mid).addScaledVector(S2, Math.cos(a) * 44).setY(mid.y + Math.sin(a) * 44)
        }, mid, h.view, 9, AIR, STRIP.AIR, 1.1, 0.12, 0.2)
        this.smack(E, 2.4, AIR)
        for (let q = 0; q < 3; q++) h.cards.ring.add(E.x, E.y, E.z, { life: 0.9, delay: q * 0.06, w0: 3, w1: 36 + q * 14, a: WHITE, b: AIR.edge, mode: MODE.FLAT, ax: c.sd.x, ay: 0.05, az: c.sd.z, add: 0.45 })
      }
      // the sky is open: one line from over the clouds down to the grass
      if (T >= 274) {
        const u = lin(274, 304, T), a = this.P(1, SKY + 46, 0), b = this.P(1, -1, 0)
        this.line(a, b, 2.3 * (1 - u) ** 1.5 + 0.05, AIR, 0, 0.7, 1 - u * 0.4)
        this.line(this.P(-1, SKY + 46, 0), this.P(-1, -1, 0), 0.9 * (1 - u) ** 1.5 + 0.03, AIR, 0, 0.6, 1 - u)
      }
    }
    if (T > 278 && T < 372) {
      const g = h.groundAt(c.o.x, c.o.z, c.o.y) + 0.1, yaw = Math.atan2(c.fw.x, c.fw.z)
      h.plates.now(PLATE.CUT, c.o.x, g, c.o.z, 34, WHITE, AIR.edge, lin(278, 372, T), c.seed, 1, yaw + Math.PI / 2, 0.05)
    }
    if (T > 280 && T < 314) this.tail('e', 22, 1.4, AIR, STRIP.TRAIL, 0.4)
    if (T > 314 && T < 370) {
      const u = lin(314, 370, T)
      h.funnels.now(FUNNEL.TORNADO, c.o.x, c.o.y - 1, c.o.z, 5 + u * 9, 60, AIR, c.seed, (1 - u) * 0.9, 3.2, 1.6, 0.4, u)
      if (emitN(this.dt * 20)) v.leaves(c.o.x + S() * 9, c.o.y + 2, c.o.z + S() * 9, 3, 12)
    }
  }

  // --- volt: ZERO SECOND -----------------------------------------------------------------------------------------------
  private volt(): void {
    const c = this.c, h = this.h, v = this.v, T = c.T, { A, E } = c, o = this.mk, S0 = FINALES.volt!, L = LIGHTNING
    if (this.on(0)) v.energyBlast(E.x, E.y, E.z, 2, L)
    if (this.on(22)) {
      h.cards.star.add(A.x, A.y, A.z, { life: 0.2, w0: 1, w1: 5, a: WHITE, b: L.mid, rot: R() * 6, add: 0.4 })
      this.arc(this.tmp.copy(A).setY(c.o.y), this.P(8, 18, 6), 0.4, 0.08, L, 0.5)
    }
    const hits = [30, 40, 50, 59, 68, 76, 84, 91, 98]
    hits.forEach((t, i) => {
      if (!this.on(t)) return
      markAt(S0.t, t, o)
      const p = this.P(o[0], o[1] + 1, o[2])
      markAt(S0.t, i === 0 ? 10 : hits[i - 1]!, o)
      const q = this.P(o[0], o[1] + 1, o[2])
      // the corner stays in the sky: a star sign made of lightning
      this.arc(q, p, 0.62, 0.03, L, 1.5 - i * 0.08)
      this.arc(q, p, 0.25, 0.1, L, 0.8)
      this.smack(p, i === 8 ? 1.8 : 1.15, L)
      v.energyBlast(p.x, p.y, p.z, i === 8 ? 4 : 2, L)
    })
    if (T > 24 && T < 128) this.tail('a', 8, 0.5, L, STRIP.TRAIL, 0.7)
    // the storm: he is in the middle of it
    if (T > 106 && T < 300) {
      const k = sm(106, 176, T) * (1 - sm(284, 300, T)), top = this.P(-2, SKY + 36, 0, this.q)
      for (let q = 0; q < 34; q++) {
        const ring = q % 3, a = q * 2.4 + h.time * (0.5 - ring * 0.12), d = (6 + ring * 9 + h1(q) * 5) * (1.7 - 0.7 * k), s = (4.6 + h1(q + 3) * 3.4) * k
        if (s > 0.2) h.blobs.now(top.x + Math.cos(a) * d, top.y + (h1(q + 9) - 0.5) * 6 + ring * 1.5, top.z + Math.sin(a) * d, s, STORMP, q * 1.3, 0.34, 0.16, 0, 0, 1, 0, 0, 0.12, 0, 1)
      }
      if (emitN(this.dt * 11 * k)) {
        const a = R() * 6.283, d = 5 + R() * 22, p = vec(top.x + Math.cos(a) * d, top.y - 3, top.z + Math.sin(a) * d)
        if (R() < 0.45) this.arc(p, E, 0.32, 0.09, L, 0.16)
        else this.arc(p, vec(top.x + Math.cos(a + 1) * d, top.y + S() * 5, top.z + Math.sin(a + 1) * d), 0.35, 0.12, L, 0.18)
        h.flash(p.x, p.y, p.z, 0xfff0a0, 260, 60, 0.2)
      }
    }
    // a cage of lightning holds the enemy
    if (T > 108 && T < 270) {
      const k = sm(108, 124, T)
      for (let q = 0; q < 3; q++) {
        const p = this.pts, n = 18, r = 2 * k, a0 = h.time * (1.5 + q * 0.5) + q * 2.1
        for (let i = 0; i < n; i++) {
          const a = (i / (n - 1)) * 6.283, z = r * (1 + (i > 0 && i < n - 1 ? S() * 0.13 : 0)), x = Math.cos(a) * z, y = Math.sin(a) * z
          p[i * 3] = E.x + x * Math.cos(a0)
          p[i * 3 + 1] = E.y + y * Math.cos(q * 1.05) + x * 0.3
          p[i * 3 + 2] = E.z + x * Math.sin(a0) + y * Math.sin(q * 1.05)
        }
        h.strips.lineNow(p, n, 0.1, L, R() * 9, STRIP.TRAIL, 0.8)
      }
      h.light(E.x, E.y, E.z, 0xffe95a, 90, 14)
      if (emitN(this.dt * 20)) v.pieces(E.x + S(), E.y + S(), E.z + S(), 0.35, L)
    }
    // all of the storm in two hands
    if (T > 168 && T < 270) {
      const g = sm(170, 246, T), r = (0.2 + (3.4 + c.lv * 0.3) * g) * (1 - 0.8 * sm(250, 262, T)), p = this.tmp.copy(A).setY(A.y + 1 + r)
      h.suns.now(p.x, p.y, p.z, r * 0.86, { ...L, core: [2.4, 2.4, 2.1], mid: [2, 1.8, 0.9], edge: [1.7, 1.2, 0.1] }, c.seed)
      h.shells.now(SHELL.BURST, p.x, p.y, p.z, r * 1.15, L, 0.7, 0.3 + 0.1 * Math.sin(h.time * 30), h.time * 3)
      h.cards.glow.now(p.x, p.y, p.z, r * 6, r * 6, MODE.FACE, 0, 1, 0, 0, 0, 0, L.mid, L.edge, 1, 0.34)
      for (let q = 0; q < 5; q++) {
        const a = R() * 6.283, e = S(), z = Math.sqrt(1 - e * e), d = r * (1.5 + R() * 1.3)
        this.arc(p, vec(p.x + Math.cos(a) * z * d, p.y + e * d, p.z + Math.sin(a) * z * d), 0.09 + r * 0.03, 0.16, L)
      }
      if (T < 252) this.gather(p, 9 + r * 2, 150, L, 0.13)
      h.light(p.x, p.y + 4, p.z, 0xffe95a, 70 * g, 40)
    }
    // he is the bolt
    if (T > 262 && T < 316) {
      const top = this.P(-1, SKY + 38, 0), low = T < 292 ? vec().copy(T < 270 ? A : E) : c.o.clone(), w = T < 292 ? 1.5 : 2.6 * (1 - sm(294, 316, T))
      for (let q = 0; q < 4; q++) this.arc(top, low, w * [1, 0.6, 0.35, 0.25][q]!, [0.012, 0.03, 0.06, 0.09][q]!, L)
      h.beams.now(low.x, low.y, low.z, 0, 1, 0, 90, w * 0.55, L, c.seed, 0.9)
      h.light(low.x, low.y + 1, low.z, 0xfff0a0, 420, 50)
    }
    if (this.on(270)) {
      this.smack(E, 2.6, L)
      v.energyBlast(E.x, E.y, E.z, 6, L)
      for (let q = 0; q < 4; q++) h.cards.ring.add(E.x, E.y, E.z, { life: 0.7 + q * 0.12, delay: q * 0.04, w0: 3, w1: 24 + q * 12, a: q % 2 ? WHITE : L.core, b: L.edge, mode: MODE.FLAT, ay: 1, ax: S() * 0.15, add: 0.6 })
    }
    if (T > 292 && T < 372) {
      // it runs over the ground
      const k = 1 - lin(292, 372, T)
      for (let q = emitN(this.dt * 34 * k + (this.on(293) ? 14 : 0)); q > 0; q--) {
        const a = R() * 6.283, d = 6 + R() * 15 * k + 3, x = c.o.x + Math.cos(a) * d, z = c.o.z + Math.sin(a) * d
        this.arc(this.tmp.copy(c.o).setY(c.o.y + 0.5), vec(x, h.groundAt(x, z, c.o.y) + 0.15, z), 0.24, 0.1, L, 0.14 + R() * 0.12)
      }
      if (T > 300 && emitN(this.dt * 12)) this.arc(vec(A.x + S() * 0.5, A.y - 0.9 + R() * 1.6, A.z + S() * 0.5), vec(A.x + S() * 1.3, A.y - 1 + R() * 2, A.z + S() * 1.3), 0.05, 0.2, L, 0.1)
    }
  }

  // --- umbra: RED MOON ---------------------------------------------------------------------------------------------------
  private umbra(): void {
    const c = this.c, h = this.h, v = this.v, T = c.T, { A, E } = c
    if (this.on(0)) v.energyBlast(E.x, E.y, E.z, 1.8, SHADOW)
    // the floor is a night, and it has hands
    if (T > 8 && T < 64) {
      const k = sm(8, 24, T) * (1 - sm(46, 62, T)), g = c.o.y + 0.12
      h.plates.now(PLATE.SPIRAL, c.o.x, g, c.o.z, 6.4 * k, [0.3, 0, 0.05], [0.01, 0, 0.01], 0, c.seed, 1, h.time, 1, 0)
      h.decals.add(c.o.x, c.o.y, c.o.z, { tile: TILE.SCORCH, r: 5.4 * k + 0.1, life: 0.12, color: [0.004, 0, 0.004], alpha: 1, glow: RED.edge, glowLife: 0.1 })
      if (T > 16 && T < 46) for (let q = 0; q < 8; q++) {
        const a = q * 0.785 + 0.3, reach = sm(16 + (q % 3) * 3, 27 + (q % 3) * 3, T)
        h.tubes.now((u, o) => {
          const d = lerp(2.9, 0.24, u * u) * (1 - 0.12 * Math.sin(u * 5 + q)), w = a + u * 1.5 * (q % 2 ? 1 : -1) + 0.15 * Math.sin(h.time * 5 + q + u * 4)
          o.set(E.x + Math.cos(w) * d, lerp(c.o.y - 0.4, E.y - 0.7 + (q % 4) * 0.42, u ** 0.7 * reach), E.z + Math.sin(w) * d)
        }, u => (0.24 * (1 - u * 0.75) + 0.02) * reach, [0.05, 0.004, 0.02], TUBE.SKIN)
      }
      if (emitN(this.dt * 40)) v.wisps(c.o.x + S() * 4 * k, c.o.y + 0.2, c.o.z + S() * 4 * k, 2, 2)
    }
    if (this.on(45)) {
      h.cards.star.add(E.x, E.y, E.z, { life: 0.4, w0: 12, w1: 30, a: INK, b: RED.edge, rot: 1, add: 0 })
    }
    // the moon: first it only hangs there. Then it opens its eye
    const mine = FinaleFx.view?.on && FinaleFx.view.who === c.f.id
    if (mine) {
      const open = sm(198, 214, T) * (1 - lin(264, 275, T) ** 2), r = lerp(17, 23, sm(160, 262, T)), m = this.P(-44, SKY + 11, 0, this.q)
      const d = this.q2.copy(E).sub(m)
      const on = T >= 44.5 && T < 300 ? 1 - sm(286, 300, T) : 0
      this.sky.setMoon(m.x, m.y, m.z, r * on, d.x, d.y, d.z, open, lerp(0.05, 0.13, 0.5 + 0.5 * Math.sin(T * 0.1)) + (1 - sm(204, 226, T)) * 0.12, 1 + 0.25 * sm(196, 220, T))
      if (on > 0) h.cards.glow.now(m.x - d.x * 0.02, m.y, m.z - d.z * 0.02, r * 4.6, r * 4.6, MODE.FACE, 0, 1, 0, 0, 0, 0, RED.mid, RED.edge, 1, 0.4 * on)
      if (this.on(208)) for (let q = 0; q < 3; q++) h.cards.ring.add(m.x, m.y, m.z, { life: 1.2, delay: q * 0.14, w0: r * 1.6, w1: r * 6, a: RED.core, b: RED.edge, add: 0.5 })
    }
    if (T > 45 && T < 290) {
      h.light(A.x - c.fw.x * 3, A.y + 3, A.z - c.fw.z * 3, 0xff2030, 9, 14)
      for (let q = emitN(this.dt * 24 * h.amount); q > 0; q--) h.cards.dot.add(E.x + S() * 18, E.y + S() * 9 - 3, E.z + S() * 18, { life: 1.8, w0: 0.16, w1: 0.04, a: RED.core, b: RED.edge, vy: 1.6 + R() * 2, flutter: 1.6, add: 0.5 })
    }
    // three claws, as wide as a house
    ;([[96, 0.7, 1], [118, -0.75, -1], [142, 1.45, 1]] as const).forEach(([t, tilt, way], i) => {
      if (!this.on(t)) return
      const big = i === 2 ? 1.45 : 1, view = this.tmp.copy(h.eye).sub(E).normalize(), rt = vec().crossVectors(vec(0, 1, 0), view).normalize(), up = vec().crossVectors(view, rt)
      const dir = rt.clone().multiplyScalar(Math.cos(tilt) * way).addScaledVector(up, -Math.sin(tilt)), n = rt.clone().multiplyScalar(Math.sin(tilt) * way).addScaledVector(up, Math.cos(tilt))
      for (let q = 0; q < 4; q++) {
        const off = (q - 1.5) * 1.35 * big, l = (9 + (q === 1 || q === 2 ? 2 : 0)) * big, mid = E.clone().addScaledVector(n, off).addScaledVector(view, 0.4), m0 = mid.clone().addScaledVector(n, -6)
        for (const [pal, w, life] of [[RED, 1.05, 0.62], [NIGHT, 0.42, 0.75]] as const) h.strips.slash((u, o) => o.copy(mid).addScaledVector(dir, (u - 0.5) * 2 * l).addScaledVector(n, Math.sin(u * 3.1416) * 1.7), m0, h.view, w * big, pal, STRIP.FLAME, life, 0.07 + q * 0.012, 0.25)
      }
      this.smack(E, 1.4 + i * 0.35, RED)
      if (i === 2) v.energyBlast(E.x, E.y, E.z, 2.6, SHADOW)
      h.cards.star.add(E.x, E.y, E.z, { life: 0.24, w0: 3 * big, w1: 8 * big, a: INK, b: INK, rot: R() * 6, add: 0, alpha: 0.8 })
    })
    // threads of the night hold him before the eye
    if (T > 158 && T < 276) {
      const k = sm(158, 178, T)
      for (let q = 0; q < 7; q++) {
        const a = q * 0.9 + 0.4, e = [0.7, -0.6, 0.15, 0.9, -0.85, 0.4, -0.2][q]!, z = Math.sqrt(1 - e * e), far = 15
        h.tubes.now((u, o) => {
          const d = lerp(far, 0.3, u * k), s = Math.sin(u * 6 + h.time * 3 + q) * 0.5 * (1 - u)
          o.set(E.x + Math.cos(a) * z * d + s, E.y + e * d * 0.8 + s, E.z + Math.sin(a) * z * d)
        }, u => 0.2 * (1 - u * 0.6) * k, [0.06, 0.002, 0.02], TUBE.SKIN)
      }
      this.gather(E, 13, 50 * k, RED, 0.12)
    }
    // the eye shuts: the dark closes round him
    if (T > 256 && T < 277) {
      const u = lin(256, 276, T), r = lerp(12, 0.7, u * u)
      for (let q = 0; q < 26; q++) {
        const e = 1 - (2 * (q + 0.5)) / 26, z = Math.sqrt(1 - e * e), a = q * 2.4 + u * 4
        h.blobs.now(E.x + Math.cos(a) * z * r, E.y + e * r, E.z + Math.sin(a) * z * r, 0.5 + r * 0.2, NIGHT, q, 0.4, 0.7)
      }
      for (let q = 0; q < 2; q++) h.cards.ring.now(E.x, E.y, E.z, r * 2.6 + q, r * 2.6 + q, MODE.FLAT, Math.sin(q * 2 + T * 0.1), 0.6, Math.cos(q * 2 + T * 0.1), 0, 0.5, q, RED.core, RED.edge, 0.6, u)
    }
    if (this.on(276)) {
      this.smack(E, 2.6, RED)
      v.energyBlast(E.x, E.y, E.z, 7, SHADOW)
      v.shell(E.x, E.y, E.z, 14, RED, 0.7)
      h.cards.star.add(E.x, E.y, E.z, { life: 0.5, w0: 9, w1: 34, a: INK, b: INK, rot: R() * 6, add: 0, alpha: 0.95 })
      h.cards.star.add(E.x, E.y, E.z, { life: 0.42, w0: 5, w1: 22, a: RED.core, b: RED.mid, rot: R() * 6, add: 0.4 })
      for (let q = 0; q < 4; q++) h.cards.ring.add(E.x, E.y, E.z, { life: 0.8 + q * 0.14, delay: q * 0.05, w0: 2, w1: 26 + q * 12, a: RED.core, b: RED.edge, mode: q ? MODE.FLAT : MODE.FACE, ax: S(), ay: 0.8, az: S(), add: 0.5 })
    }
    if (T > 280 && T < 326) {
      this.tail('e', 24, 1.8, RED, STRIP.TRAIL, 0.3)
      for (let q = emitN(this.dt * 80 * h.amount); q > 0; q--) h.blobs.add(E.x + S(), E.y + 0.5, E.z + S(), { pal: q % 3 ? NIGHT : RED, r0: 0.9, r1: 0.2, life: 0.5 + R() * 0.3, vy: 7, amp: 0.4, flow: 0.8, hold: 0.2 })
    }
    if (T >= 326) this.spikes(326, RED, 'spire', [0.09, 0.02, 0.05])
  }
}
