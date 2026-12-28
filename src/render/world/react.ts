// REACTOR: turns what the sim does (blasts, shots, dragons, dashes, zones, fires) into what the island does.
// It reads the sim, stamps the reaction field, shakes and burns trees, moves water, marks buildings, scares birds.
// Render only: nothing here writes to the sim. Everything is pooled.
import * as THREE from 'three/webgpu'
import { ROOFS, STYLE } from '../../data/maps/sky-temple'
import { WATER_Y } from '../../data/maps/sky-temple-layout'
import { abilityOf, SHAPES, type Shot } from '../../sim/abilities/engine'
import type { SimEvent } from '../../sim/events'
import { ACT, type Fighter } from '../../sim/fighter'
import { OBJ } from '../../sim/level/living'
import type { Obb } from '../../sim/physics/geom'
import type { World } from '../../sim/world'
import { type RawHub, rawBurst, rawHub } from './raw-view'
import { FIRE, SMOKE, STEAM, WATER } from '../fx/palette'
import type { FrameInfo, WorldCtx } from './index'
import { clamp, type GroundMap, type Zones } from './nature-common'
import type { Plant } from './nature-trees'
import type { Waves } from './nature-water'
import { Flock, gustAt } from './react-air'
import { CH, field } from './react-field'
import { skyHigh, skyLow } from './react-look'
import { HitMarks, MARK } from './react-marks'

export type LiveNature = { map: GroundMap; zones: Zones; plants: Plant[]; waves: Waves }
/** element numbers of the sim (1 fire 2 water 3 earth 4 air 5 lightning), and 6 for ice */
const E = { NONE: 0, FIRE: 1, WATER: 2, EARTH: 3, AIR: 4, BOLT: 5, ICE: 6 } as const
const NAMES: Record<string, number> = { fire: E.FIRE, water: E.WATER, earth: E.EARTH, air: E.AIR, lightning: E.BOLT }
/** The sim counts shadow as 6. Here 6 is ice: shadow only pushes things. */
const seen = (n: number): number => (n === 6 ? E.NONE : n || E.NONE)
const LANCE = SHAPES.indexOf('icelance')
const R = Math.random
/** how much larger the world is than the map units used here */
let K = 1
const hub = (): RawHub => rawHub(K)!
const S = (): number => Math.random() * 2 - 1

type Tree = { p: Plant; vx: number; vz: number; fire: number; frost: number; heat: number; awake: boolean; drop: number; /** health of the trunk; <= 0: it falls or lies. fx, fz: the way */ hp: number; fx: number; fz: number; fall: number }
type Track = { x: number; y: number; z: number; dx: number; dy: number; dz: number; speed: number; r: number; e: number; owner: number; tick: number; boom: boolean; wait: number }
const TILE_COL = { r: 0.035, g: 0.22, b: 0.27 }, WOOD_COL = { r: 0.22, g: 0.075, b: 0.035 }, STONE_COL = { r: 0.5, g: 0.42, b: 0.33 }

export class Reactor {
  readonly group = new THREE.Group()
  private marks = new HitMarks()
  private flock = new Flock()
  private trees: Tree[]
  private queue: SimEvent[] = []
  private shots = new Map<number, Track>()
  private walls: { b: Obb; style: string }[] = []
  private done = new Set<string>()
  private t = 0
  private beat = 0
  private splashT = 0
  private last: { x: number; y: number; z: number }[] = []

  constructor(ctx: WorldCtx, private live: LiveNature) {
    this.group.name = 'react'
    K = ctx.live.level.k ?? 1
    this.group.add(this.marks.mesh, this.flock.mesh)
    const z = live.zones
    field().reset((x, y) => z.path(x, y) > 1.5 && z.bed(x, y) > 0.4 && z.court(x, y) > 0.1 && z.edge(x, y) > 0.4)
    ;(skyHigh.value as THREE.Color).setHex(ctx.atmosphere.mood.mid)
    ;(skyLow.value as THREE.Color).setHex(ctx.atmosphere.mood.horizon)
    this.trees = live.plants.map(p => ({ p, vx: 0, vz: 0, fire: -1, frost: 0, heat: 0, awake: false, drop: 0, hp: p.bush ? 1.1 : 2.2, fx: 0, fz: 0, fall: 0 }))
    ctx.level.geo.obbs.forEach((b, i) => { if (b.chunk) return
      let style = STYLE[i] ?? 'none'
      if (style === 'none') style = Math.abs(b.az.y) + Math.abs(b.ax.y) > 0.1 && b.c.y > live.map.at(b.c.x, b.c.z) + 2.6 ? 'roof' : b.half.x < 0.7 && b.half.z < 0.7 && b.half.y > 1 ? 'column' : 'wall'
      this.walls.push({ b, style })
    })
  }

  /** Every tick. Events of one frame collect here. */
  onEvents(events: readonly SimEvent[], world: World): void {
    for (const e of events) {
      const k = e.kind
      if (k === 'blast') this.blast(world, e.x, e.y, e.z, e.a, this.elemOf(world, e))
      else if (k === 'pound' || k === 'crater' || k === 'shatter' || k === 'collapse' || k === 'land' || k === 'hitfx' || k === 'beam' || k === 'splat' || k === 'groundbounce' || k === 'jump2' || k === 'break') this.queue.push(e)
    }
    this.track(world)
  }

  /** Which element made this blast: the shot that burst here, the zone, or the move of the caster. */
  private elemOf(w: World, e: SimEvent): number {
    for (const s of this.shots.values()) if (s.boom && s.owner === e.f && Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z) < 3) return s.e
    for (const z of w.zones) if (z.owner === e.f && Math.abs(z.x - e.x) < 0.1 && Math.abs(z.z - e.z) < 0.1) return seen(z.elem)
    const f = w.fighters[e.f]
    if (!f) return E.FIRE // barrels
    for (const d of w.dragons) if (d.owner === e.f && Math.hypot(d.x - e.x, d.z - e.z) < 4) return seen(d.elem)
    if (f.act === ACT.CAST && f.cast > 0) {
      const ab = abilityOf(f, f.cast - 1)
      for (const p of ab?.do ?? []) {
        const q = p as { elem?: string; burn?: number }
        if (q.elem === 'water' && /ICE|FROST|SNOW|GLAC/i.test(ab!.name)) return E.ICE
        if (q.elem) return NAMES[q.elem] ?? E.NONE
        if (q.burn) return E.FIRE
      }
      if (ab) return E.NONE
    }
    return f.element === 'none' ? E.NONE : NAMES[f.element] ?? E.NONE
  }
  private shotElem(s: Shot): number {
    return s.shape === LANCE ? E.ICE : seen(s.elem) || (s.burn > 0 ? E.FIRE : E.NONE)
  }

  // --- the reactions ------------------------------------------------------------------------

  /** Everything that a burst of force at a point does to the island. */
  private blast(w: World, x: number, y: number, z: number, r: number, e: number): void {
    const f = field(), g = this.live.map.at(x, z), up = y - g
    r = clamp(r, 0.6, 12)
    // a zone pulses at one place: do the heavy part once per 0.5 s
    const key = `${x.toFixed(1)}/${z.toFixed(1)}/${e}`
    const again = this.done.has(key)
    this.done.add(key)
    const far = Math.max(0, 1 - Math.max(0, up - r) / 5) // high blasts press the plants less
    if (far > 0) f.shock(x, z, r * 1.7 + 2.5, (e === E.AIR ? 1.15 : e === E.ICE ? 0.55 : 0.85) * far * Math.min(1.1, 0.45 + r * 0.12))
    if (up < r + 0.8) this.paint(x, z, r, e)
    if (!again) {
      this.water(x, z, r, e, y)
      this.hitWalls(x, y, z, r, e, false)
      if (r >= 3.5) this.rattle(x, y, z, r)
      if (r >= 2.8) {
        this.flock.scare(x, g, z, this.live.plants)
        gustAt(x, y, z, r)
      }
    }
    for (const t of this.trees) this.shakeTree(t, x, y, z, r, e, again ? 0.35 : 1)
    void w
  }

  private paint(x: number, z: number, r: number, e: number): void {
    const f = field()
    if (e === E.FIRE) f.stamp(CH.BURN, x, z, r * 0.95, 1, 5)
    else if (e === E.WATER) f.stamp(CH.WET, x, z, r * 1.05, 1)
    else if (e === E.ICE) { f.stamp(CH.FROST, x, z, r * 1.05, 1); f.stamp(CH.WET, x, z, r * 0.7, 0.45) }
    else if (e === E.EARTH) f.stamp(CH.CRACK, x, z, r * 0.95, 1)
    else if (e === E.BOLT) { f.stamp(CH.BURN, x, z, Math.min(1.4, r * 0.4), 1, 1); f.stamp(CH.CRACK, x, z, r * 0.4, 0.6) }
    else if (e === E.NONE && r > 2.5) f.stamp(CH.CRACK, x, z, r * 0.5, 0.55)
  }

  private water(x: number, z: number, r: number, e: number, y: number): boolean {
    if (x > -21 || this.live.zones.bed(x, z) > r * 0.8 + 0.4 || y > WATER_Y + r + 1.4) return false
    const icy = field().at(CH.FROST, x, z) > 0.3
    const h = hub()
    if (e === E.FIRE) this.steam(x, z, r)
    if (icy) {
      if (e !== E.ICE && r > 1.2) for (let k = 0; k < 7; k++) h.bit('crystal0', x + S() * r * 0.5, WATER_Y + 0.1, z + S() * r * 0.5, S() * 4, 3 + R() * 4, S() * 4, 0.18 + R() * 0.2, 1.6, [0.6, 0.85, 1], WATER_Y - 0.1)
      return true
    }
    if (!this.live.waves.poke(x, z, Math.max(1.1, r * 0.75), -Math.min(1.1, 0.25 + r * 0.16))) return false
    this.splash(x, z, Math.min(3.4, r))
    return true
  }
  /** crown of water: drops that fly out, a white foot */
  private splash(x: number, z: number, r: number): void {
    const h = hub(), n = Math.round((4 + r * 7) * h.amount)
    for (let k = 0; k < n; k++) {
      const a = R() * 6.283, d = r * 0.35 * R(), sp = 0.8 + r * (0.5 + R() * 0.6)
      h.blobs.add(x + Math.cos(a) * d, WATER_Y + 0.1, z + Math.sin(a) * d, { pal: WATER, r0: 0.1 + r * 0.075 * R(), r1: 0.05, life: 0.45 + r * 0.12, vx: Math.cos(a) * sp, vy: 2 + r * (1 + R() * 1.1), vz: Math.sin(a) * sp, g: 11, stretch: 0.9, amp: 0.2, hold: 0.6 })
    }
    h.cards.ring.add(x, WATER_Y + 0.06, z, { life: 0.6 + r * 0.1, w0: 0.4, w1: 1.2 + r * 1.9, a: WATER.core, b: WATER.mid, mode: 2, ax: 0, ay: 1, az: 0, add: 0.15, alpha: 0.7 })
  }
  private steam(x: number, z: number, r: number): void {
    const h = hub()
    for (let k = 0; k < 3 + r * 1.5; k++) h.blobs.add(x + S() * r * 0.6, WATER_Y + 0.3, z + S() * r * 0.6, { pal: STEAM, lit: 1, r0: 0.3, r1: 0.9 + R() * 0.7, life: 1.4 + R(), vx: S() * 0.6, vy: 1.3 + R() * 1.4, vz: S() * 0.6, amp: 0.45, flow: 0.15, hold: 0.2 })
  }

  // --- trees
  private shakeTree(t: Tree, x: number, y: number, z: number, r: number, e: number, k: number): void {
    const p = t.p, dx = p.x - x, dz = p.z - z, d = Math.sqrt(dx * dx + dz * dz), reach = r * 1.25 + p.r + 2
    if (d > reach || y > p.y + p.h + p.r + r + 1) return
    const q = k * (1 - (d / reach) * 0.75) * Math.min(1.2, 0.35 + r * 0.16), l = d + 0.1
    t.vx += (dx / l) * q * (p.bush ? 3 : 6.5)
    t.vz += (dz / l) * q * (p.bush ? 3 : 6.5)
    p.state[3] = Math.min(1.4, p.state[3] + q)
    t.awake = true
    const inside = d < r + p.r * 0.75
    // strong blasts near the trunk break it
    if (d < r * 0.95 + 0.8 && r > 1.4 && y < p.y + p.h && t.hp > 0 && k > 0.9) {
      t.hp -= Math.min(1.6, 0.35 + r * 0.28) * (1.15 - 0.5 * (d / (r + 0.8)))
      if (t.hp <= 0) {
        t.fx = dx / l
        t.fz = dz / l
        t.fall = 0
        this.shed(p, p.bush ? 10 : 26)
        rawBurst(K, p.x, p.y + 0.5, p.z, 0, 1, 0, p.bush ? 5 : 14, 0, WOOD_COL, 0.13, 4, 2)
      }
    }
    if (!p.pine && p.state[0] < 0.6) this.shed(p, Math.round((p.bush ? 3 : 10) * q))
    if (inside && e === E.FIRE) this.ignite(t)
    else if (inside && e === E.ICE) t.frost = 1
    else if (inside && e === E.WATER && t.fire >= 0 && t.fire < 4) { t.fire = 4; this.puffSmoke(p) }
  }
  private ignite(t: Tree): void {
    if (t.fire >= 0) return
    t.frost = 0
    t.fire = 0
    t.awake = true
  }
  private spot(p: Plant): [number, number, number] {
    const b = p.blobs[(R() * p.blobs.length) | 0]!, a = R() * 6.283, u = S(), q = Math.sqrt(1 - u * u), rr = b.r * 0.9
    const lx = (b.x + Math.cos(a) * q * rr) * p.s, lz = (b.z + Math.sin(a) * q * rr) * p.s, c = Math.cos(p.yaw), s = Math.sin(p.yaw)
    return [p.x + lx * c + lz * s, p.y + (b.y + u * rr) * p.s, p.z - lx * s + lz * c]
  }
  private shed(p: Plant, n: number): void {
    const h = hub(), t = p.tint, dark = p.state[1] > 0.4
    n = Math.round(n * h.amount)
    for (let k = 0; k < n; k++) {
      const [x, y, z] = this.spot(p), v = 0.8 + R() * 0.6
      h.cards.leaf.add(x, y, z, { life: 2 + R() * 1.6, w0: p.pink ? 0.13 : 0.2, w1: p.pink ? 0.12 : 0.17, h0: p.pink ? 0.13 : 0.3, h1: p.pink ? 0.12 : 0.26, a: dark ? [0.12, 0.05, 0.02] : [t[0] * v * 1.6, t[1] * v * 1.6, t[2] * v * 1.6], b: dark ? [0.03, 0.02, 0.02] : [t[0] * v, t[1] * v, t[2] * v], vx: S() * 1.6, vy: 0.4 + R() * 1.2, vz: S() * 1.6, g: 2.4, drag: 1, flutter: 2.4, spin: S() * 6, rot: R() * 6, add: 0 })
    }
  }
  private puffSmoke(p: Plant): void {
    const h = hub()
    for (let k = 0; k < 5; k++) { const [x, y, z] = this.spot(p); h.blobs.add(x, y, z, { pal: STEAM, lit: 1, r0: 0.4, r1: 1.2, life: 1.6, vy: 1.6, amp: 0.45, flow: 0.15, hold: 0.2 }) }
  }
  private stepTrees(dt: number): void {
    const h = hub(), f = field()
    for (const t of this.trees) {
      const p = t.p
      // the wind of tornadoes and dashes reaches the crown through the field
      f.pushAt(p.x, p.z, TMP)
      if (TMP.x * TMP.x + TMP.z * TMP.z > 0.02) { t.awake = true; t.vx += TMP.x * 9 * dt; t.vz += TMP.z * 9 * dt; p.state[3] = Math.max(p.state[3], Math.min(1, Math.hypot(TMP.x, TMP.z))) }
      if (t.hp <= 0 && t.fall < 9) {
        // the trunk tips over, faster and faster, and bounces once on the ground
        t.awake = true
        t.fall += dt
        const a = p.bush ? Math.min(1, t.fall / 0.35) : Math.min(1, (t.fall / 1.15) ** 2.2), hop = t.fall > 1.15 && !p.bush ? 0.09 * Math.exp(-(t.fall - 1.15) * 5) * Math.abs(Math.sin((t.fall - 1.15) * 11)) : 0
        const q = (p.bush ? 1.1 : 1.52) * (a - hop)
        if (a >= 1 && t.drop >= 0 && !p.bush) {
          t.drop = -1
          this.shed(p, 20)
          this.puffSmoke(p)
          f.shock(p.x + t.fx * p.h, p.z + t.fz * p.h, 3.5, 0.8)
        }
        p.lean[0] = t.fx
        p.lean[1] = t.fz
        p.tip = Math.max(0.002, q)
        p.state[3] = Math.max(0, 1 - t.fall * 0.6)
        p.push()
        continue
      }
      if (t.hp <= 0 || !t.awake) continue
      const K = p.bush ? 90 : 38, D = Math.exp(-(p.bush ? 5 : 2.3) * dt), L = p.lean
      t.vx = (t.vx - L[0] * K * dt) * D
      t.vz = (t.vz - L[1] * K * dt) * D
      L[0] = clamp(L[0] + t.vx * dt, -1.3, 1.3)
      L[1] = clamp(L[1] + t.vz * dt, -1.3, 1.3)
      p.state[3] *= Math.exp(-2.6 * dt)
      if (t.fire >= 0) {
        const a = (t.fire += dt)
        // it burns slowly: the leaves go one after the other, then the black tree stands, and a burnt trunk breaks. New leaves after 80 s
        const T = p.bush ? 6 : 12
        p.state[1] = a < T ? Math.min(1, a / (T * 0.75)) : a < 80 ? 1 : Math.max(0, 1 - (a - 80) / 3)
        p.state[0] = a < 80 ? clamp((a - T * 0.3) / (T * 0.65), 0, 1) : Math.max(0, 1 - (a - 81) / 5)
        if (a > T + 2 && a < T + 30 && !p.bush && R() < dt * 0.09) {
          const w = R() * 6.283
          t.hp = 0
          t.fall = 0
          t.fx = Math.cos(w)
          t.fz = Math.sin(w)
        }
        if (a < T + 0.4) {
          t.drop += dt * (p.bush ? 9 : 30) * h.amount * p.s * Math.min(1, a / 2) * (a > T * 0.8 ? 0.45 : 1)
          while (t.drop > 1) {
            t.drop--
            const [x, y, z] = this.spot(p)
            h.blobs.add(x, y, z, { pal: FIRE, r0: p.bush ? 0.22 : (0.3 + R() * 0.3) * p.s, r1: 0.12, life: 0.5 + R() * 0.35, vx: S() * 0.4, vy: 2 + R() * 1.6, vz: S() * 0.4, stretch: 0.9, hold: 0.25 })
            if (R() < 0.22) h.blobs.add(x, y + 0.8, z, { pal: SMOKE, lit: 1, r0: 0.35, r1: 1.1, life: 1.7, vx: 0.8, vy: 2.4, vz: 0.5, amp: 0.45, flow: 0.15, hold: 0.2 })
            if (R() < 0.35) h.cards.dot.add(x, y, z, { life: 1.4 + R(), w0: 0.09, w1: 0.02, a: FIRE.core, b: FIRE.edge, vx: S(), vy: 1.5 + R() * 2, vz: S(), flutter: 2 })
          }
          if (!p.pine && R() < dt * 5) this.shed(p, 2)
          h.light(p.x, p.y + p.h, p.z, FIRE.light, 60, 13)
        }
        if (a > 86) { t.fire = -1; p.state[0] = p.state[1] = 0 }
      }
      p.state[2] += ((t.frost > 0.25 ? 1 : 0) - p.state[2]) * Math.min(1, dt * (t.frost > 0.25 ? 4 : 0.9))
      t.frost = Math.max(0, t.frost - dt / 8)
      const calm = Math.abs(L[0]) + Math.abs(L[1]) + Math.abs(t.vx) + Math.abs(t.vz) + p.state[3] < 0.02
      if (calm && t.fire < 0 && p.state[2] < 0.01) { t.awake = false; L[0] = L[1] = t.vx = t.vz = 0; p.state[2] = p.state[3] = 0 }
      p.push()
    }
  }

  // --- buildings
  /** Leave a mark on the nearest face of each solid in reach, and throw pieces of what it is made of. */
  private hitWalls(x: number, y: number, z: number, r: number, e: number, shot: boolean): void {
    let n = 0
    const reach = shot ? r + 0.8 : r * 0.85
    for (const { b, style } of this.walls) {
      if (b.max.y < -100 || x < b.min.x - reach || x > b.max.x + reach || y < b.min.y - reach || y > b.max.y + reach || z < b.min.z - reach || z > b.max.z + reach) continue
      const px = x - b.c.x, py = y - b.c.y, pz = z - b.c.z
      const l = [px * b.ax.x + py * b.ax.y + pz * b.ax.z, px * b.ay.x + py * b.ay.y + pz * b.ay.z, px * b.az.x + py * b.az.y + pz * b.az.z]
      const h = [b.half.x, b.half.y, b.half.z], ax = [b.ax, b.ay, b.az]
      let best = -1e9, k = 0
      for (let i = 0; i < 3; i++) { const o = Math.abs(l[i]!) - h[i]!; if (o > best) { best = o; k = i } }
      if (best > reach) continue
      const s = l[k]! < 0 ? -1 : 1, u = (k + 1) % 3, v = (k + 2) % 3
      const N0 = ax[k]!
      if (N0.y * s < -0.5) continue // underside
      const size = clamp((shot ? 0.65 : 0.55) * r + 0.35, 0.4, 2.2)
      const fit = Math.max(0.28, Math.min(size, Math.min(h[u]!, h[v]!) * 1.05))
      const cu = clamp(l[u]!, -Math.max(0, h[u]! - fit * 0.75), Math.max(0, h[u]! - fit * 0.75)), cv = clamp(l[v]!, -Math.max(0, h[v]! - fit * 0.75), Math.max(0, h[v]! - fit * 0.75))
      if (Math.hypot(Math.max(0, best), l[u]! - cu, l[v]! - cv) > reach + fit) continue
      const U = ax[u]!, V = ax[v]!, w = h[k]! * s
      const mx = b.c.x + N0.x * w + U.x * cu + V.x * cv, my = b.c.y + N0.y * w + U.y * cu + V.y * cv, mz = b.c.z + N0.z * w + U.z * cu + V.z * cv
      const roof = style === 'roof'
      if (!(Math.abs(N0.y) > 0.9 && my < this.live.map.at(mx, mz) + 0.3)) {
        const kind = e === E.FIRE || e === E.BOLT ? MARK.SOOT : e === E.ICE ? MARK.FROST : e === E.WATER ? MARK.WET : MARK.CRACK
        const nx = N0.x * s, ny = N0.y * s, nz = N0.z * s, lift = roof ? 0.12 : style === 'column' ? h[k]! * 0.1 + 0.01 : 0
        this.marks.add(kind, mx + nx * lift, my + ny * lift, mz + nz * lift, nx, ny, nz, U.x, U.y, U.z, fit, b)
        if (kind === MARK.SOOT && r > 1.5) this.marks.add(MARK.CRACK, mx, my, mz, nx, ny, nz, U.x, U.y, U.z, fit * 0.6, b)
        const wood = /column|dais/.test(style), c = roof ? TILE_COL : wood ? WOOD_COL : STONE_COL
        if (e !== E.WATER) rawBurst(K, mx, my, mz, nx, ny + 0.2, nz, Math.round(clamp(2 + r * 2.2, 3, 10)), roof ? 1 : wood ? 0 : 2, c, roof ? 0.1 : 0.06 + r * 0.012, 2 + r * 0.7, roof ? 7 : wood ? 2 : 7)
      }
      if (++n >= 5) return
    }
  }
  /** Big blasts make the tiles of near roofs jump, and a few slide off the eave. */
  private rattle(x: number, y: number, z: number, r: number): void {
    let left = 3
    for (const q of ROOFS) {
      const ex = clamp(x, q.x - q.hx, q.x + q.hx), ez = clamp(z, q.z - q.hz, q.z + q.hz), d = Math.hypot(ex - x, ez - z, Math.max(0, Math.abs(q.y - y) - 6))
      if (d > r * 1.3 + 5 || left-- <= 0) continue
      const n = Math.round(2 + r * 0.9)
      // the eave side that looks at the blast
      const sx = Math.abs(x - q.x) / q.hx > Math.abs(z - q.z) / q.hz ? Math.sign(x - q.x) : 0, sz = sx ? 0 : Math.sign(z - q.z) || 1
      for (let k = 0; k < n; k++) {
        const o = S() * 0.6
        const tx = sx ? q.x + sx * q.hx * 0.96 : clamp(ex + o * 5, q.x - q.hx, q.x + q.hx), tz = sz ? q.z + sz * q.hz * 0.96 : clamp(ez + o * 5, q.z - q.hz, q.z + q.hz)
        rawBurst(K, tx, q.y + 0.3, tz, sx, 0.1, sz, 1, 1, TILE_COL, 0.11, 1.4, k === 0 ? 7 : -1)
      }
    }
  }

  // --- things that move
  private track(w: World): void {
    for (const s of this.shots.values()) s.boom = false
    for (const s of w.shots) {
      let t = this.shots.get(s.id)
      if (!t) this.shots.set(s.id, (t = { x: s.x, y: s.y, z: s.z, dx: 0, dy: 0, dz: 0, speed: 0, r: s.r, e: this.shotElem(s), owner: s.owner, tick: 0, boom: false, wait: 0 }))
      t.x = s.x; t.y = s.y; t.z = s.z; t.dx = s.dx; t.dy = s.dy; t.dz = s.dz; t.speed = s.speed; t.tick = w.tick
      t.boom = s.explode > 0
    }
    for (const p of w.projs) {
      const id = -1 - p.id
      let t = this.shots.get(id)
      if (!t) { const el = w.fighters[p.owner]?.element ?? 'none'; this.shots.set(id, (t = { x: p.x, y: p.y, z: p.z, dx: 0, dy: 0, dz: 0, speed: 0, r: 0.4 + p.charge * 0.5, e: el === 'none' ? E.NONE : NAMES[el] ?? 0, owner: p.owner, tick: 0, boom: false, wait: 0 })) }
      t.x = p.x; t.y = p.y; t.z = p.z; t.dx = p.dx; t.dy = p.dy; t.dz = p.dz; t.speed = p.speed; t.tick = w.tick
    }
    for (const [id, s] of this.shots) if (s.tick !== w.tick) {
      // gone this tick: it hit something. A blast at the same place already did the big part.
      if (w.tick - s.tick < 3) this.touchDown(s)
      this.shots.delete(id)
    } else s.boom = true
  }
  private touchDown(s: Track): void {
    const k = s.speed / 60, x = s.x + s.dx * k, y = s.y + s.dy * k, z = s.z + s.dz * k, g = this.live.map.at(x, z)
    this.hitWalls(x, y, z, clamp(s.r, 0.4, 1.8), s.e, true)
    if (y - g < s.r + 0.7) {
      this.paint(x, z, Math.max(0.9, s.r * 1.3), s.e)
      field().shock(x, z, 2.5 + s.r, 0.5)
      this.water(x, z, Math.max(0.9, s.r), s.e, y)
    }
    for (const t of this.trees) if (Math.abs(t.p.x - x) < 4 && Math.abs(t.p.z - z) < 4) this.shakeTree(t, x, y, z, Math.max(0.6, s.r), s.e, 0.8)
  }
  private passing(dt: number): void {
    const f = field()
    for (const s of this.shots.values()) {
      const g = this.live.map.at(s.x, s.z), up = s.y - g
      if (up > s.r + 1.7) continue
      const side = s.r + 1.1
      f.wind(s.x, s.z, side, 1.3, 0, s.dx * 1.1, s.dz * 1.1, dt * 2)
      if ((s.wait -= dt) > 0) continue
      s.wait = 0.05
      if (up < s.r + 0.35) this.paint(s.x, s.z, s.r * 0.85, s.e) // it runs along the ground
      else if (s.e === E.ICE && up < 1.6) f.stamp(CH.FROST, s.x, s.z, 0.7, 0.45)
      if (s.x < -21 && this.live.zones.bed(s.x, s.z) < 0.2) { this.live.waves.poke(s.x, s.z, 1 + s.r, -0.22); if (s.e === E.FIRE && R() < 0.4) this.steam(s.x, s.z, 0.5) }
    }
  }
  private movers(w: World, dt: number, slow: boolean): void {
    const f = field()
    for (const d of w.dragons) {
      const g = this.live.map.at(d.x, d.z), up = d.y - g
      if (up < 6) f.wind(d.x, d.z, 3.4, 0.9, d.elem === E.AIR ? 1 : 0.3, d.dx * 1.1, d.dz * 1.1, dt * 1.6)
      if (!slow) continue
      if (up < 3.6) this.paint(d.x, d.z, 1.5, d.elem)
      if (up < 4 && d.x < -21) this.water(d.x, d.z, 1.6, d.elem, d.y)
      for (const t of this.trees) if (Math.abs(t.p.x - d.x) < 6 && Math.abs(t.p.z - d.z) < 6) this.shakeTree(t, d.x, d.y, d.z, 1.8, d.elem, 0.25)
    }
    for (const z of w.zones) {
      if (z.elem === E.AIR) {
        f.wind(z.x, z.z, z.r * 1.5 + 1, -0.25, 1.25, 0, 0, dt)
        if (z.x < -20) this.live.waves.poke(z.x, z.z, z.r, -0.05)
      } else if (z.pull > 0) f.wind(z.x, z.z, z.r + 1, -0.8, 0.5, 0, 0, dt)
    }
    for (const o of w.living.objs) {
      if (o.kind === OBJ.WARD) f.wind(o.x, o.z, o.r + 1.4, 0.3, 1.1, 0, 0, dt)
      if (!slow) continue
      if (o.kind === OBJ.FROST_POOL) f.stamp(CH.FROST, o.x, o.z, o.r * 1.12, 1)
      else if (o.kind === OBJ.ICE_WALL) f.stamp(CH.FROST, o.x, o.z, 2.3, 0.85)
      else if (o.kind === OBJ.STEAM) f.stamp(CH.WET, o.x, o.z, o.r, 0.8)
      else if ((o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR) && w.tick - o.born < 20) { f.stamp(CH.CRACK, o.x, o.z, 2.2, 1); if (w.tick - o.born < 8) f.shock(o.x, o.z, 4.5, 0.4) }
    }
    if (slow) {
      // bushes and trees that stand in frost or in burning grass
      for (const t of this.trees) {
        if (f.at(CH.FROST, t.p.x, t.p.z) > 0.5) { t.frost = 1; t.awake = true }
        else if (t.fire < 0 && f.at(CH.BURN, t.p.x, t.p.z) > 0.94 && (t.p.bush || R() < 0.06)) this.ignite(t)
      }
      for (const q of w.living.fires) {
        f.stamp(CH.BURN, q.x, q.z, 0.9, 1, 1)
        for (const t of this.trees) if (t.fire < 0 && Math.hypot(t.p.x - q.x, t.p.z - q.z) < 1.2 + t.p.r * 0.5 && R() < 0.12) this.ignite(t)
      }
      for (const q of w.roads) if (w.tick - q.born < 12 && q.kind === 0 && q.y - this.live.map.at(q.x, q.z) < 1.6) f.stamp(CH.FROST, q.x, q.z, 1.2, 0.8)
    }
    w.fighters.forEach((q, i) => this.runner(q, i, dt, slow))
  }
  private runner(q: Fighter, i: number, dt: number, slow: boolean): void {
    const f = field(), { x, y, z } = q.pos
    const p = this.last[i] ?? (this.last[i] = { x, y, z })
    const sp = Math.hypot(q.vel.x, q.vel.z), up = y - this.live.map.at(x, z)
    if (q.act !== ACT.DEAD && up < 1.8) {
      const dash = q.state === 'firedash' || q.state === 'icesurf' || q.state === 'earthride' || q.state === 'airball' || q.state === 'rush' || q.state === 'launched'
      if (dash) {
        const l = sp + 0.1
        f.wind(x, z, q.state === 'airball' ? 3 : 2, 1.2, q.state === 'airball' ? 1.2 : 0, (q.vel.x / l) * 0.8, (q.vel.z / l) * 0.8, dt * 1.8)
        const e = q.state === 'firedash' ? E.FIRE : q.state === 'icesurf' ? E.ICE : q.state === 'earthride' ? E.EARTH : -1
        if (e > 0) {
          // stamp along the way, so a fast frame leaves no gaps
          const d = Math.hypot(x - p.x, z - p.z), n = Math.min(12, Math.max(1, Math.ceil(d / 0.6)))
          if (d < 8) for (let k = 1; k <= n; k++) this.paint(p.x + ((x - p.x) * k) / n, p.z + ((z - p.z) * k) / n, e === E.EARTH ? 1 : 0.95, e)
        }
      }
      // feet in the water
      if (x < -21 && y < WATER_Y + 0.6 && sp > 1.5 && this.live.zones.bed(x, z) < 0.1 && slow) {
        if (this.live.waves.poke(x, z, 0.9, -0.07 - Math.min(0.2, sp * 0.014)) && sp > 4 && f.at(CH.FROST, x, z) < 0.25) {
          const h = hub()
          for (let k = 0; k < 2; k++) h.blobs.add(x + S() * 0.3, WATER_Y + 0.08, z + S() * 0.3, { pal: WATER, r0: 0.07, r1: 0.03, life: 0.4, vx: S() * 1.5 + q.vel.x * 0.25, vy: 2 + R() * 1.6, vz: S() * 1.5 + q.vel.z * 0.25, g: 11, stretch: 0.8, amp: 0.2, hold: 0.6 })
        }
        if (q.element === 'fire' && q.state === 'firedash') this.steam(x, z, 0.8)
      }
    }
    p.x = x; p.y = y; p.z = z
  }

  private small(w: World, e: SimEvent): void {
    const f = field(), g = this.live.map.at(e.x, e.z), low = e.y - g < 1.5
    const el = w.fighters[e.f]?.element
    if (e.kind === 'pound') { f.shock(e.x, e.z, 6, 0.9); if (low) this.paint(e.x, e.z, 2.6, el === 'none' || !el ? E.EARTH : el === 'water' ? E.ICE : NAMES[el]!); this.water(e.x, e.z, 2.4, E.NONE, e.y); for (const t of this.trees) this.shakeTree(t, e.x, e.y, e.z, 2.5, E.NONE, 0.6) }
    else if (e.kind === 'crater') f.stamp(CH.CRACK, e.x, e.z, e.a * 1.25, 1)
    else if (e.kind === 'land' && low) { if (e.a > 9) { f.shock(e.x, e.z, 2.6, 0.4); if (e.a > 14) f.stamp(CH.CRACK, e.x, e.z, 1.1, 0.5) } if (e.x < -21) this.water(e.x, e.z, 0.7 + Math.min(1.2, e.a * 0.05), E.NONE, e.y) }
    else if (e.kind === 'groundbounce' || e.kind === 'splat' || e.kind === 'crash') { const b = e.kind === 'crash' && e.a > 1; f.shock(e.x, e.z, b ? 7 : 3, b ? 0.95 : 0.55); if (low) f.stamp(CH.CRACK, e.x, e.z, b ? 3.2 : 1.5, 0.9); this.hitWalls(e.x, e.y + 0.8, e.z, 0.9, E.NONE, true) }
    else if (e.kind === 'hitfx' && e.a >= 7) f.shock(e.x, e.z, 2.2 + e.a * 0.08, 0.35)
    else if (e.kind === 'collapse') f.shock(e.x, e.z, 9, 0.8)
    else if (e.kind === 'jump2' && e.y - g < 2.5) f.shock(e.x, e.z, 2, 0.3)
    else if (e.kind === 'beam') {
      const q = w.fighters[e.f]
      if (!q) return
      const elem = this.elemOf(w, e), n = Math.ceil(e.a / 1.6)
      for (let k = 1; k <= n; k++) {
        const x = e.x + (q.cdx * e.a * k) / n, y = e.y + (q.cdy * e.a * k) / n, z = e.z + (q.cdz * e.a * k) / n
        if (y - this.live.map.at(x, z) < 2) { f.wind(x, z, 1.8, 1.2, 0, q.cdx, q.cdz, 0.05); if (k === n || y - this.live.map.at(x, z) < 0.9) this.paint(x, z, 0.9, elem) }
      }
      this.hitWalls(e.x + q.cdx * e.a, e.y + q.cdy * e.a, e.z + q.cdz * e.a, 0.9, elem, true)
    }
  }

  update(f: FrameInfo): void {
    const dt = Math.min(f.dt, 0.1), w = f.world, h: RawHub | null = rawHub(K)
    if (dt <= 0 || !h) return
    this.t += dt
    this.marks.check()
    if ((this.beat += dt) > 0.5) { this.beat = 0; this.done.clear() }
    const slow = (this.splashT += dt) > 0.09
    if (slow) this.splashT = 0
    for (const e of this.queue) this.small(w, e)
    this.queue.length = 0
    this.passing(dt)
    this.movers(w, dt, slow)
    field().update(dt)
    this.live.waves.update(dt)
    this.stepTrees(dt)
    this.flock.update(dt)
    // small flames and smoke where the grass still burns
    const hot = field().hot, n = hot.length / 2
    if (n > 0) for (let k = Math.min(3, n * dt * 5 + R()); k >= 1; k--) {
      const q = ((R() * n) | 0) * 2, x = hot[q]! + S() * 0.25, z = hot[q + 1]! + S() * 0.25, g = this.live.map.at(x, z)
      if (this.live.zones.bed(x, z) < 0.2) continue
      h.blobs.add(x, g + 0.12, z, { pal: FIRE, r0: 0.13 + R() * 0.12, r1: 0.04, life: 0.35 + R() * 0.25, vx: S() * 0.2, vy: 1 + R() * 0.8, vz: S() * 0.2, stretch: 1, hold: 0.3 })
      if (R() < 0.12) h.blobs.add(x, g + 0.4, z, { pal: SMOKE, lit: 1, r0: 0.15, r1: 0.55, life: 1.2, vx: 0.5, vy: 1.3, vz: 0.3, amp: 0.45, flow: 0.15, hold: 0.2 })
    }
  }
}
const TMP = { x: 0, z: 0 }
