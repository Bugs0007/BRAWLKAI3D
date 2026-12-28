// The effect hub: owns every effect system. FighterViews opens the frame, LivingView closes it.
// Nothing is created during play: all systems are pooled and drawn once at load.
import { ME } from '../../me'
import * as THREE from 'three/webgpu'
import type { World } from '../../sim/world'
import { groundProbe } from '../../sim/physics/controller'
import { nearObbs, terrainAt } from '../../sim/physics/geom'
import { ctrlParams } from '../../sim/movement/flow'
import { initialTier, TIERS } from '../quality'
import { Blobs } from './blobs'
import { Cards, type CardKind, MODE } from './cards'
import { Decals } from './decals'
import { uTime } from './gpu'
import { IDS, Phys } from '../phys'
import { makeEnergy, makeSolids, type EnergyKind, type SolidKind, type Solids } from './solids'
import { Birds, Goddess, Plates, Walls } from './shapes'
import { Strips } from './strips'
import { Bars, Hearts, Beams, Funnels, Sheets, Shells, Suns, Tubes } from './volumes'

type Bit = { on: boolean; kind: SolidKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; sx: number; sy: number; sz: number; s: number; t: number; life: number; floor: number; r: number; g: number; b: number; rest: boolean; /** the engine moves it */ phys: boolean }
type Lamp = { x: number; y: number; z: number; color: number; power: number; range: number }

const BITS = 340

export class Hub {
  readonly group = Object.assign(new THREE.Group(), { name: 'fx' })
  readonly blobs: Blobs
  readonly cards: Record<CardKind, Cards>
  readonly strips = new Strips(200)
  readonly decals = new Decals(56)
  readonly solid: Record<SolidKind, Solids> = makeSolids()
  readonly energy: Record<EnergyKind, Solids> = makeEnergy()
  readonly shells = new Shells()
  readonly funnels = new Funnels()
  readonly beams = new Beams()
  readonly suns = new Suns()
  readonly tubes = new Tubes(30)
  readonly sheets = new Sheets(8)
  readonly bars = new Bars()
  readonly hearts = new Hearts()
  /** bodies of the supers */
  readonly birds = new Birds()
  readonly walls = new Walls()
  readonly plates = new Plates()
  readonly goddess = new Goddess()
  /** particle amount for the quality tier, 0.4 .. 1 */
  readonly amount: number
  /** 0..1 white punch wanted by the strongest hit this frame. The app may pass it to Post.punch. */
  punch = 0
  time = 0
  /** 0..1: how far this frame is between the last two sim ticks */
  alpha = 1
  /** camera direction, for shapes that must know their outer side */
  readonly view = new THREE.Vector3(0, 0, -1)
  /** place of the camera, one frame old */
  readonly eye = new THREE.Vector3(0, 0, 0)
  private bits: Bit[] = Array.from({ length: BITS }, () => ({ on: false }) as Bit)
  private nextBit = 0
  private lights: THREE.PointLight[] = []
  private wants: Lamp[] = []
  private pulses: (Lamp & { t: number; life: number })[] = []
  private world: World

  constructor(world: World) {
    this.world = world
    let tier: 'high' | 'medium' | 'low' = 'medium'
    try {
      tier = initialTier(new URLSearchParams(location.search)).tier
    } catch {
      /* no page (tests) */
    }
    this.amount = tier === 'high' ? 1 : tier === 'medium' ? 0.75 : 0.45
    const k = this.amount
    this.blobs = new Blobs(Math.round(520 * Math.max(0.6, k)), tier === 'low' ? 1 : 2)
    this.cards = {
      glow: new Cards('glow', 70, 60, 2),
      star: new Cards('star', 24, 8, 5),
      ring: new Cards('ring', 48, 30, 3),
      streak: new Cards('streak', Math.round(300 * k), 60, 4),
      dot: new Cards('dot', Math.round(260 * k), 60, 4),
      leaf: new Cards('leaf', Math.round(120 * k), 30, 3),
      flame: new Cards('flame', 0, 420, 0),
    }
    // no big flat rings in the air: a clash up there throws its force in all directions
    this.cards.ring.inAir = this.cards.glow.inAir = (x, y, z) => this.air(x, y, z)
    this.cards.ring.onAir = (x, y, z, o) => this.airBurst(x, y, z, o)
    for (const c of Object.values(this.cards)) this.group.add(c.inst.mesh)
    for (const s of Object.values(this.solid)) this.group.add(s.mesh)
    for (const s of Object.values(this.energy)) this.group.add(s.mesh)
    for (const s of [this.blobs, this.shells, this.funnels, this.beams, this.suns, this.bars, this.hearts, this.birds, this.walls, this.plates, this.goddess]) this.group.add(s.inst.mesh)
    this.group.add(this.blobs.clouds.mesh)
    this.group.add(this.sheets.mesh, this.strips.mesh, this.decals.mesh, this.tubes.mesh)
    // a mark belongs on a floor: when it starts in the air (the middle of a blast) look for the floor below first
    let fx = NaN, fz = NaN, fy = NaN, floor: number | null = 0
    this.decals.floor = (x, z, y) => {
      if (x !== fx || z !== fz || y !== fy) floor = this.floorUnder((fx = x), (fy = y), (fz = z), 2.4)
      return floor
    }
    this.decals.ground = (x, z, y) => this.markAt(x, z, y)
    // lava, cracks, frost and rolling walls need a floor too: nothing burns on the middle of the air
    this.plates.bare = this.walls.bare = (x, y, z) => !this.footing(x, y, z)
    // fixed number of lights from the start: adding one later would rebuild every lit shader
    if (TIERS[tier] === TIERS.high) for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 12, 1.6)
      l.position.set(0, -400, 0)
      this.lights.push(l)
      this.group.add(l)
    }
  }

  /** Height of the ground at a point. Steps on boxes count when they are close to `near`. */
  groundAt(x: number, z: number, near: number): number {
    const t = terrainAt(this.world.geo.hf, x, z)
    const h = t ? t.h : near
    // on top of a building or a bridge the terrain is far below: stay level there
    return near - h > 0.6 || h - near > 2.5 ? near : h
  }

  /** Is there a surface to paint at (x, z), about as high as y? Its height, or null: a mark never lies on air. */
  private markAt(x: number, z: number, y: number): number | null {
    const g = this.world.geo, t = terrainAt(g.hf, x, z)
    let best = t && Math.abs(t.h - y) < 1.1 ? t.h : null
    for (const i of nearObbs(g, x, z)) {
      const b = g.obbs[i]!
      const top = b.max.y
      if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z || Math.abs(top - y) > 0.5 || (best !== null && top <= best)) continue
      // boxes that stand turned: the point must be inside the real shape
      const dx = x - b.c.x, dz = z - b.c.z
      if (Math.abs(dx * b.ax.x + dz * b.ax.z) > b.half.x + 0.02 || Math.abs(dx * b.az.x + dz * b.az.z) > b.half.z + 0.02) continue
      best = top
    }
    return best
  }

  /** Real floor under a point (boxes too). Slower: use it once per event. */
  floorUnder(x: number, y: number, z: number, max = 4): number | null {
    const prof = this.world.profiles[this.world.fighters[ME.id]?.hero ?? 'ember']
    if (!prof) return null
    return groundProbe(this.world.geo, { x, y: y + 0.4, z }, ctrlParams(prof), max)?.y ?? null
  }

  /** Nothing to stand on under this point. */
  air(x: number, y: number, z: number): boolean {
    const t = terrainAt(this.world.geo.hf, x, z)
    if (t && y - t.h < 2.3) return false
    return this.floorUnder(x, y, z, 2.3) === null
  }
  private lastAir = { x: 0, y: 0, z: 0, t: -1 }
  /** The force of a blow in the air: lines and drops that fly to all sides of a ball. */
  private airBurst(x: number, y: number, z: number, o: { w1?: number; w0: number; a: readonly [number, number, number]; b: readonly [number, number, number]; delay?: number }): void {
    const l = this.lastAir
    if (this.time - l.t < 0.12 && Math.hypot(x - l.x, y - l.y, z - l.z) < 2) return
    Object.assign(l, { x, y, z, t: this.time })
    const w = Math.min(14, Math.max(o.w0, o.w1 ?? 0)), n = Math.round((10 + w * 1.6) * this.amount), off = Math.random() * 6
    for (let k = 0; k < n; k++) {
      // even over the ball
      const v = 1 - (2 * (k + 0.5)) / n, c = Math.sqrt(1 - v * v), q = off + k * 2.39996, dx = Math.cos(q) * c, dz = Math.sin(q) * c
      const sp = w * (1.7 + Math.random() * 1.3)
      this.cards.streak.add(x + dx * w * 0.12, y + v * w * 0.12, z + dz * w * 0.12, { life: 0.26 + Math.random() * 0.2, w0: 0.05 + w * 0.012, w1: 0.015, h0: 0.5 + w * 0.13, h1: 0.25, a: o.a as never, b: o.b as never, mode: MODE.ALONG, vx: dx * sp, vy: v * sp, vz: dz * sp, drag: 4.2, follow: true, add: 0.55 })
      if (k % 2) this.cards.dot.add(x, y, z, { life: 0.5 + Math.random() * 0.5, w0: 0.06 + w * 0.006, w1: 0.02, a: o.a as never, b: o.b as never, vx: dx * sp * 0.6, vy: v * sp * 0.6 + 1, vz: dz * sp * 0.6, drag: 2.5, g: 7 })
    }
  }

  begin(dt: number): void {
    this.time += dt
    uTime.value = this.time
    this.punch = 0
    this.wants.length = 0
    this.blobs.inst.begin()
    this.blobs.clouds.begin()
    for (const c of Object.values(this.cards)) c.inst.begin()
    for (const s of Object.values(this.solid)) s.begin()
    for (const s of Object.values(this.energy)) s.begin()
    for (const s of [this.shells, this.funnels, this.beams, this.suns, this.bars, this.hearts, this.birds, this.walls, this.plates, this.goddess]) s.inst.begin()
    this.tubes.begin()
    this.sheets.begin()
  }

  end(dt: number): void {
    this.decals.check()
    this.blobs.update(dt)
    this.blobs.inst.end()
    this.blobs.clouds.end()
    for (const c of Object.values(this.cards)) {
      c.update(dt)
      c.inst.end()
    }
    this.stepBits(dt)
    for (const s of Object.values(this.solid)) s.end()
    for (const s of Object.values(this.energy)) s.end()
    for (const s of [this.shells, this.funnels, this.beams, this.suns, this.bars, this.hearts, this.birds, this.walls, this.plates, this.goddess]) s.inst.end()
    this.tubes.end()
    this.sheets.end()
    this.strips.update(dt)
    this.stepLights(dt)
  }

  /** A loose piece that flies, bounces and shrinks away. */
  bit(kind: SolidKind, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, life: number, color: readonly [number, number, number], floor: number): void {
    const b = this.bits[this.nextBit]!
    this.nextBit = (this.nextBit + 1) % BITS
    const v = 0.8 + Math.random() * 0.35
    b.on = true
    b.kind = kind
    b.x = x
    b.y = y
    b.z = z
    b.vx = vx
    b.vy = vy
    b.vz = vz
    b.rx = Math.random() * 6
    b.ry = Math.random() * 6
    b.rz = Math.random() * 6
    b.sx = (Math.random() - 0.5) * 16
    b.sy = (Math.random() - 0.5) * 16
    b.sz = (Math.random() - 0.5) * 16
    b.s = s
    b.t = 0
    b.life = life * (0.75 + Math.random() * 0.5)
    b.floor = floor
    b.r = color[0] * v
    b.g = color[1] * v
    b.b = color[2] * v
    b.rest = false
    const p = Phys.current, id = IDS.bit + this.bits.indexOf(b)
    if (b.phys) p?.del(id)
    b.phys = p !== null && p.on && s > 0.1
    if (b.phys) {
      const long = kind === 'crystal0' || kind === 'crystal1' ? 1.6 : 1, q = this.turn.setFromEuler(this.angles.set(b.rx, b.ry, b.rz, 'YXZ'))
      p!.add(id, this.solid[kind].corners.map(c => c * s * long * 0.92), x, y, z, [q.x, q.y, q.z, q.w], [vx, vy, vz], [b.sx * 0.6, b.sy * 0.6, b.sz * 0.6], Math.max(0.01, s * s * s * 4), true)
    }
  }
  private readonly turn = new THREE.Quaternion()
  private readonly angles = new THREE.Euler()

  /** Does something carry a thing that stands at this place? false: it has to fall. */
  holds(x: number, y: number, z: number): boolean {
    const g = this.markAt(x, z, y)
    return g !== null && g > y - 0.55
  }
  private feet = new Map<number, boolean>()
  private feetT = -1
  /** Is there a floor at this place? For things that ask in every frame: the answer is kept for a moment. */
  footing(x: number, y: number, z: number): boolean {
    if (this.time - this.feetT > 0.2) {
      this.feet.clear()
      this.feetT = this.time
    }
    const k = Math.round(x * 2) * 1048576 + Math.round(z * 2) * 1024 + Math.round(y * 2)
    let on = this.feet.get(k)
    if (on === undefined) this.feet.set(k, (on = this.markAt(x, z, y) !== null))
    return on
  }
  private look = 0
  /**
   * What a storm does to a loose thing: far out the wind drags it over the floor to the middle, near the middle it climbs and turns.
   * v: its speed, changed in place. own: 0.7 .. 1.3, no two things fly alike. Returns false when no storm has it.
   */
  whirl(x: number, y: number, z: number, own: number, v: { x: number; y: number; z: number }, dt: number): boolean {
    let got = false
    for (const s of this.world.zones) {
      if ((s.elem !== 4 && s.elem !== 6) || s.pull <= 0 || s.every <= 0) continue
      const dx = x - s.x, dz = z - s.z, l = Math.hypot(dx, dz) || 0.1, h = y - (s.y - 1)
      if (l > s.r * 2.5 || h > s.r * 3 || h < -3) continue
      const ux = dx / l, uz = dz / l, k = 1 - Math.exp(-dt * 6)
      got = true
      if (l > s.r * 1.05) {
        // on the way in: it slides, hops and rolls, faster and faster
        const near = 1 - (l - s.r) / (s.r * 1.6), run = (4 + 9 * near) * own, side = (2 + 5 * near) * own
        v.x += (-ux * run - uz * side - v.x) * k
        v.z += (-uz * run + ux * side - v.z) * k
        if (h < 0.7) v.y = Math.max(v.y, (2 + 3 * near) * own)
        continue
      }
      const want = s.r * (0.5 + 0.14 * h) * own, sp = (10 + s.r * 0.9) * own
      v.x += (-uz * sp + ux * (want - l) * 3 - v.x) * k
      v.z += (ux * sp + uz * (want - l) * 3 - v.z) * k
      v.y += ((h < s.r * 1.7 * own ? 7.5 * own : -2) - v.y) * k + 14 * dt
    }
    return got
  }
  private readonly gust = { x: 0, y: 0, z: 0 }
  private stepBits(dt: number): void {
    const storm = this.world.zones.some(s => (s.elem === 4 || s.elem === 6) && s.pull > 0 && s.every > 0)
    this.look = (this.look + 1) % 16
    for (let i = 0; i < this.bits.length; i++) {
      const b = this.bits[i]!
      if (!b.on) continue
      if (b.phys) {
        const p = Phys.current, id = IDS.bit + i, o = id * 13
        b.t += dt
        if (!p?.on || b.t >= b.life || p.state[id] === 0) {
          p?.del(id)
          b.on = b.phys = false
          continue
        }
        const a = p.pose
        if (storm && dt > 0) {
          const v = this.gust
          v.x = a[o + 7]!
          v.y = a[o + 8]!
          v.z = a[o + 9]!
          if (this.whirl(a[o]!, a[o + 1]!, a[o + 2]!, 0.7 + ((i * 0.618) % 1) * 0.6, v, dt)) {
            b.t = Math.min(b.t, b.life * 0.55)
            p.vel(id, [v.x, v.y + 8 * dt, v.z], [a[o + 10]!, a[o + 11]!, a[o + 12]!])
          }
        }
        const s = b.s * Math.min(1, (b.life - b.t) * 4)
        this.solid[b.kind].turned(a[o]!, a[o + 1]!, a[o + 2]!, a[o + 3]!, a[o + 4]!, a[o + 5]!, a[o + 6]!, s, b.kind === 'crystal0' || b.kind === 'crystal1' ? 1.6 : 1, b.r, b.g, b.b)
        continue
      }
      // it lies: is the floor still there?
      if (b.rest && i % 16 === this.look && !this.holds(b.x, b.floor, b.z)) {
        b.rest = false
        b.vx = b.vz = 0
        b.vy = 0
      }
      b.t += dt
      if (storm && dt > 0) {
        const v = this.gust
        v.x = b.vx
        v.y = b.vy
        v.z = b.vz
        if (this.whirl(b.x, b.y, b.z, 0.7 + ((i * 0.618) % 1) * 0.6, v, dt)) {
          b.rest = false
          b.t = Math.min(b.t, b.life * 0.55) // the wind does not let go of it
          b.vx = v.x
          b.vy = v.y + 8 * dt
          b.vz = v.z
          if (Math.abs(b.sx) < 3) b.sx = b.sz = 6
        }
      }
      if (b.t >= b.life) {
        b.on = false
        continue
      }
      if (!b.rest) {
        b.vy -= 22 * dt
        b.x += b.vx * dt
        b.y += b.vy * dt
        b.z += b.vz * dt
        b.rx += b.sx * dt
        b.ry += b.sy * dt
        b.rz += b.sz * dt
        // it was thrown over an edge, or the roof under it is gone: the next floor is further down
        if (b.vy < 0 && b.y < b.floor + b.s * 0.4 + 0.02 && b.floor > -90 && !this.holds(b.x, b.floor, b.z)) b.floor = Math.min(b.floor - 0.1, this.floorUnder(b.x, b.floor - 0.3, b.z, 60) ?? -99)
        const f = b.floor + b.s * 0.4
        if (b.y < f && b.vy < 0) {
          b.y = f
          if (b.vy < -3) {
            b.vy *= -0.38
            b.vx *= 0.6
            b.vz *= 0.6
            b.sx *= 0.5
            b.sy *= 0.5
            b.sz *= 0.5
          } else b.rest = true
        }
      }
      const s = b.s * Math.min(1, (b.life - b.t) * 4)
      const long = b.kind === 'crystal0' || b.kind === 'crystal1' ? 1.6 : 1
      this.solid[b.kind].now(b.x, b.y, b.z, b.rx, b.ry, b.rz, s * long, s * long, s * long, b.r, b.g, b.b)
    }
  }

  /** Ask for light this frame. The strongest four win. */
  light(x: number, y: number, z: number, color: number, power: number, range = 10): void {
    if (this.lights.length > 0) this.wants.push({ x, y, z, color, power, range })
  }
  /** A flash of light that fades. */
  flash(x: number, y: number, z: number, color: number, power: number, range: number, life: number): void {
    if (this.lights.length > 0) this.pulses.push({ x, y, z, color, power, range, life, t: 0 })
  }

  private stepLights(dt: number): void {
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const p = this.pulses[i]!
      p.t += dt
      if (p.t >= p.life) this.pulses.splice(i, 1)
      else {
        const k = 1 - p.t / p.life
        this.wants.push({ x: p.x, y: p.y, z: p.z, color: p.color, power: p.power * k * k, range: p.range })
      }
    }
    this.wants.sort((a, b) => b.power - a.power)
    this.lights.forEach((l, i) => {
      const w = this.wants[i]
      if (!w) {
        l.intensity = 0
        return
      }
      l.position.set(w.x, w.y, w.z)
      l.color.setHex(w.color)
      l.intensity = w.power
      l.distance = w.range
    })
  }
}

let current: Hub | null = null
export function makeHub(world: World): Hub {
  current = new Hub(world)
  return current
}
/** The hub of the running game. FighterViews makes it. */
export const hub = (): Hub => current!
