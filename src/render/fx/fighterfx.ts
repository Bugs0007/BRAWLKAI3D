import { ME } from '../../me'
import { inputSettings } from '../../input/device'
import { ClashFx } from './clashfx'
import { layerOf } from '../../sim/abilities/forms'
// Everything a fighter gives off: swings, charges, Shift moves, casts, auras, shots, zones, orbs, health bars.
// Reads the sim. The recipes are in ../vfx.ts, the drawing systems in the hub.
import * as THREE from 'three/webgpu'
import { TEAMS } from '../../data/teams'
import { heroDef } from '../../data/heroes'
import type { Pattern } from '../../data/heroes/types'
import { abilityOf, SHAPES, type Shot, type Zone } from '../../sim/abilities/engine'
import { formOf } from '../../sim/combat/combat'
import { combat as C } from '../../sim/combat/tuning'
import type { SimEvent } from '../../sim/events'
import { ACT, type Fighter } from '../../sim/fighter'
import { raycast } from '../../sim/physics/geom'
import type { World } from '../../sim/world'
import { MODE } from './cards'
import { Attacks } from './attacks'
import { Awaken, AWAKEN_CAST } from './awaken'
import { Defences } from './defence'
import { Dragons } from './dragon'
import { Buildup } from './buildup'
import { SpecialShots } from './shots'
import type { Hub } from './hub'
import { PLATE, WALL } from './shapes'
import { FinaleFx } from '../finale/fx'
import { Supers } from './supers'
import { Spirit } from './spirit'
import { Auras } from './auras'
import { TILE } from './noise'
import { AIR, STORM as CLEAR, BY_ELEM, DIRT, DUST, elementPal, energyPal, FIRE, GOLD, GUARD, HIT, ICE, LIGHTNING, SHADOW, STEAM, WATER, type Pal, type RGB } from './palette'
import { elemOf } from '../elem'
import { IceRoad } from './roads'
import { Guards } from './guards'
import { Mix } from './mix'
import { SHELL, FUNNEL, TUBE } from './volumes'
import { rockColor, type Vfx } from '../vfx'

const R = Math.random
const S = (): number => R() * 2 - 1
/** how many particles to emit for a fractional rate */
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
const backOut = (u: number): number => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2
const SCORCH: RGB = [0.012, 0.009, 0.012]
const HIST = 16
/** the big arms of the KRAKEN */
const DEEP: RGB = [0.09, 0.46, 0.82]

type St = {
  seed: number
  hist: Float32Array // last positions of the body, newest last
  histN: number
  chStep: number // charge step already shown, 0..3
  dist: number // metres since the last ground mark
  lx: number; ly: number; lz: number
  lag: number // health shown behind the real health
  lagWait: number
  hp: number
  guard: number // shield fade in 0..1
  flash: number // shield flash
  aura: number
  hurt: number
  /** light around him, 0..1 */
  mark: number
  /** 0..1 through one beat of his heart */
  pulse: number
  /** 1: nothing solid stands before him */
  wall: number
  wallT: number
  beamT: number; beamMax: number; beamLen: number; beamHalf: number; beamPal: Pal; bx: number; by: number; bz: number; stretch: boolean
}
/** Stones of the earth ride: they rise, stay a moment and sink. */
type Stone = { on: boolean; x: number; y: number; z: number; yaw: number; t: number; life: number; s: number; k: number; lean: number }
type Seen = { x: number; y: number; z: number; pal: Pal; r: number; boom: boolean; hist: Float32Array; n: number; dx: number; dy: number; dz: number; shape: string; key?: ReturnType<Supers['shotKey']>; mx: number; my: number; mz: number }

/**
 * What is drawn over the fighters. hide: nothing at all (an entrance, or the viewer hides everything). teams: every bar in the colour
 * of its team (watch mode, replays). The two switches of the player, health and glow, are in the settings (inputSettings).
 */
export const film = { hide: false, teams: false }

/** The colours of a storm with this much dust in it. */
const mud: Pal = { ...CLEAR, core: [0, 0, 0], mid: [0, 0, 0], edge: [0, 0, 0] }
function dusty(k: number): Pal {
  const q = Math.min(0.8, k * 0.9)
  for (const n of ['core', 'mid', 'edge'] as const) for (let i = 0; i < 3; i++) (mud[n] as number[])[i] = CLEAR[n][i]! * (1 - q) + DUST[n][i]! * 0.92 * q
  return mud
}

/** where a fighter is drawn: feet, size, and the middle of his chest */
const CUT = new THREE.Vector3()
export type Place = { x: number; y: number; z: number; scale: number; visible: boolean; chest: { x: number; y: number; z: number } }

export class FighterFx {
  private st: St[] = []
  /** the scenes of the supers */
  private fin: FinaleFx
  private queue: SimEvent[] = []
  private stones: Stone[] = Array.from({ length: 130 }, () => ({ on: false }) as Stone)
  private nextStone = 0
  /** effects that wait for the end of a hit stop: seconds left */
  private later: { t: number; run: () => void }[] = []
  /** chip clouds of this frame */
  private chips = 0
  private shots = new Map<number, Seen>()
  private projs = new Map<number, Seen>()
  private zones = new Map<Zone, { seed: number; t: number }>()
  private road: IceRoad
  private atk: Attacks
  private awk: Awaken
  private dragons: Dragons
  private def: Defences
  private guards: Guards
  private mix: Mix
  private build: Buildup
  private special: SpecialShots
  private orbT: number[] = []
  private sup: Supers
  readonly clashes: ClashFx
  private auras: Auras
  private spirit: Spirit

  constructor(private h: Hub, private v: Vfx) {
    this.road = new IceRoad(h, v)
    this.atk = new Attacks(h, v)
    this.atk.stone = (...a) => this.stone(...a)
    this.awk = new Awaken(h, v, this.atk)
    this.dragons = new Dragons(h, v, this.atk)
    h.group.add(this.dragons.group)
    this.def = new Defences(h, v)
    this.guards = new Guards(h, v)
    this.mix = new Mix(h, v)
    this.clashes = new ClashFx(h, v)
    this.sup = new Supers(h, v, this.atk)
    this.fin = new FinaleFx(h, v, this.atk, this.dragons)
    h.group.add(this.fin.sky.group)
    this.auras = new Auras(h, v)
    this.spirit = new Spirit(h, v)
    this.special = new SpecialShots(h, v, this.atk, this.def)
    this.build = new Buildup(h, v, this.special)
    h.group.add(this.road.mesh)
  }

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) this.queue.push(e)
  }

  // --- colours -------------------------------------------------------------------------
  /** The colours of a fighter: the element, or the hero's own energy. */
  /** Entrance before a fight (render/entrance.ts, char/enter.ts): the hand or the foot that does it, and his element. */
  flourish(hero: string, p: THREE.Vector3, yaw: number, bone: (n: string) => THREE.Object3D | undefined): void {
    const v = this.v, h = bone('hand_r'), q = new THREE.Vector3(p.x, p.y + 1.2, p.z)
    if (h) q.setFromMatrixPosition(h.matrixWorld)
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw)
    if (hero === 'ember') {
      v.fireBlast(q.x + dx * 0.25, q.y, q.z + dz * 0.25, 0.55)
      v.embers(q.x, q.y, q.z, 26, 3.4, 1.2)
    } else if (hero === 'tide') {
      v.splash(q.x + dx * 0.2, q.y - 0.1, q.z + dz * 0.2, 0.9)
      v.swirl(p.x, p.y + 0.9, p.z, 1.25, energyPal(0x2f9bf0, 0xa9e4ff), 0.9, false, 0.09)
      v.swirl(p.x, p.y + 1.3, p.z, 1.0, energyPal(0x2f9bf0, 0xa9e4ff), 0.7, false, 0.06)
    } else if (hero === 'gale') {
      v.windBurst(p.x, p.y + 0.4, p.z, 1.3)
      v.leaves(p.x, p.y + 0.3, p.z, 14, 5)
      v.dust(p.x, p.y + 0.1, p.z, 1)
    } else if (hero === 'boulder') {
      v.slam(p.x, p.y, p.z, 1.5)
      v.pebbles(p.x, p.y + 0.1, p.z, 16, 5, 0.13, p.y)
      v.dust(p.x, p.y + 0.1, p.z, 1.5)
    } else if (hero === 'volt') {
      v.bolt(p.x + S() * 1.5, p.y + 15, p.z + S() * 1.5, q.x, q.y, q.z, LIGHTNING, 0.2, 0.24)
      v.pieces(q.x, q.y, q.z, 1, LIGHTNING)
      this.h.flash(q.x, q.y, q.z, LIGHTNING.light, 90, 14, 0.25)
    } else if (hero === 'umbra') {
      v.wisps(p.x, p.y + 0.9, p.z, 34, 2.6)
      v.swirl(p.x, p.y + 0.8, p.z, 1.2, SHADOW, 0.9, false, 0.1)
      v.swirl(p.x, p.y + 1.3, p.z, 0.9, SHADOW, 0.7, false, 0.07)
    } else v.energyBlast(p.x, p.y + 1, p.z, 1, HIT)
  }

  /** The body turns into the element (render/fighters.ts spirit()). end: the last piece */
  melting(f: Fighter, k: number, at: () => { x: number; y: number; z: number }, dt: number, end: boolean): void {
    this.spirit.melt(this.palOf(f), k, at, dt)
    if (end) {
      const p = at()
      this.spirit.gone(this.palOf(f), p.x, p.y, p.z)
    }
  }
  forming(f: Fighter, k: number, x: number, y: number, z: number, dt: number): void {
    this.spirit.form(this.palOf(f), k, x, y, z, { x: f.mkx, y: f.mky, z: f.mkz }, f.id * 1.7 + 0.4, dt)
  }
  diving(f: Fighter, x: number, y: number, z: number, dt: number): void {
    this.spirit.comet(this.palOf(f), x, y, z, f.modeX, f.modeY, f.modeZ, dt)
  }
  burnOf(f: Fighter, out: THREE.Color): void {
    const p = this.palOf(f), c = p.kind === 'earth' ? p.core : p.mid
    out.setRGB(c[0], c[1], c[2])
    if (p.kind === 'earth') out.multiplyScalar(0.35)
  }

  palOf(f: Fighter): Pal {
    const el = elementPal(elemOf(f))
    if (el) return el
    const k = heroDef(f.hero).kit
    const t = (k?.e ?? k?.f)?.tint
    return t ? energyPal(t.main, t.accent) : HIT
  }
  /** The colours of the move that is running. */
  private castPal(f: Fighter): Pal {
    const ab = f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined
    if (!ab) return this.palOf(f)
    for (const p of ab.do) {
      const el = 'elem' in p && p.elem ? elementPal(p.elem) : undefined
      if (el) return el
      if ('burn' in p && p.burn) return FIRE
    }
    return elementPal(elemOf(f)) ?? energyPal(ab.tint.main, ab.tint.accent)
  }
  private shotPal(world: World, s: Shot): Pal {
    const el = BY_ELEM[s.elem]
    if (el) return el
    if (s.burn > 0) return FIRE
    const k = heroDef(world.fighters[s.owner]!.hero).kit
    for (const ab of [k?.e, k?.f, k?.q, ...(k?.ult ?? [])]) if (ab && ab.tint.main === s.tint) return energyPal(ab.tint.main, ab.tint.accent)
    return energyPal(s.tint)
  }

  private state(i: number, f: Fighter): St {
    let s = this.st[i]
    if (!s) {
      s = this.st[i] = {
        seed: i * 1.7 + 0.3, hist: new Float32Array(HIST * 3), histN: 0, chStep: 0, dist: 0, lx: f.pos.x, ly: f.pos.y, lz: f.pos.z, lag: 1, lagWait: 0, hp: 1, guard: 0, flash: 0, aura: 0, hurt: 0, mark: 0, pulse: 0, wall: 1, wallT: 0,
        beamT: 0, beamMax: 1, beamLen: 1, beamHalf: 0.3, beamPal: HIT, bx: 0, by: 0, bz: 0, stretch: false,
      }
    }
    return s
  }

  // --- frame ----------------------------------------------------------------------------
  /** at(i): drawn position of fighter i (between two ticks). */
  update(world: World, dt: number, at: (i: number) => Place | null): void {
    this.events(world)
    for (let i = 0; i < world.fighters.length; i++) {
      const f = world.fighters[i]!
      const p = at(i)
      if (!p) continue
      this.fighter(world, f, this.state(i, f), p, dt, i)
    }
    this.drawShots(world, dt)
    this.drawProjs(world, dt)
    this.drawZones(world, dt)
    this.mix.update(world, dt)
    this.clashes.update(world, dt, f => this.palOf(f))
    this.drawOrbs(world, dt)
    this.drawStones(world, dt)
    this.road.update(world)
    this.atk.update(world, dt)
    this.sup.update(world, dt)
    this.fin.update(world, dt, this.h.alpha, at)
    this.awk.update(world.fighters, dt)
    this.dragons.update(world, dt, this.h.alpha)
    for (let k = this.later.length - 1; k >= 0; k--) {
      const q = this.later[k]!
      if ((q.t -= dt) > 0) continue
      this.later.splice(k, 1)
      q.run()
    }
    this.v.update(dt)
  }

  private events(world: World): void {
    const v = this.v, h = this.h
    const struck = new Set<number>()
    for (const e of this.queue) if (e.kind === 'hitfx') struck.add(e.f)
    this.chips = 0
    for (const e of this.queue) {
      const f = world.fighters[e.f]
      const pal = f ? this.palOf(f) : HIT
      switch (e.kind) {
        case 'hitfx': {
          const a = world.fighters[e.src ?? -1]
          let dx = 0, dz = 0
          if (a) {
            dx = e.x - a.pos.x
            dz = e.z - a.pos.z
            const l = Math.hypot(dx, dz) || 1
            dx /= l
            dz /= l
          }
          // a light blow is a spark, not a sun: the two bodies stay in view. Only a real power hit fills the picture
          const k = clamp01(0.04 + (e.a - 10) / 75)
          const hp = a ? this.palOf(a) : HIT
          v.hit(e.x, e.y, e.z, k, hp, dx, 0.12, dz)
          if (f) this.atk.mark(f, e.x, e.y, e.z, hp, k)
          // the feet carry it: dust under the one who hits and behind the heels of the one who takes it
          if (a && f && e.a > 6) {
            if (a.grounded) v.dust(a.pos.x + dx * 0.55, a.pos.y, a.pos.z + dz * 0.55, 0.45 + k)
            if (f.grounded) v.dust(f.pos.x + dx * 0.4, f.pos.y, f.pos.z + dz * 0.4, 0.4 + k * 0.8)
            if (e.a > 62 && a.grounded) v.groundRing(a.pos.x + dx * 0.5, a.pos.y, a.pos.z + dz * 0.5, 2.2 + k * 2, DUST, 0.3)
          }
          break
        }
        case 'hit':
          if (!struck.has(e.f)) {
            const by = f ? world.fighters[f.lastHitBy] : undefined
            v.hit(e.x, e.y + 1.1, e.z, clamp01((e.a - 4) / 34), by ? this.castPal(by) : HIT)
          }
          break
        case 'rush_hit':
          v.hit(e.x, e.y, e.z, 0.65, pal, f ? -Math.sin(f.facing) : 0, 0.1, f ? -Math.cos(f.facing) : 0)
          break
        case 'block':
          if (f) {
            this.guards.hit(f, e.x, e.y, e.z, pal)
            this.state(e.f, f).flash = 1
          }
          break
        case 'through': {
          // he goes through a wall: the wall comes out with him
          const s = f ? Math.hypot(f.vel.x, f.vel.z) || 1 : 1, ux = f ? f.vel.x / s : 0, uz = f ? f.vel.z / s : 0
          const g = h.groundAt(e.x, e.z, e.y)
          for (let q = Math.round(26 * h.amount); q > 0; q--) {
            const sp = 5 + R() * 16
            h.bit(q % 3 ? 'rock0' : 'rock1', e.x + S() * 0.9, e.y + S() * 1.1, e.z + S() * 0.9, ux * sp + S() * 5, 1 + R() * 7, uz * sp + S() * 5, 0.07 + R() * R() * 0.36, 3 + R() * 3, q % 3 ? [0.6, 0.55, 0.48] : [0.34, 0.19, 0.1], g)
          }
          for (let q = 0; q < 14; q++) h.blobs.add(e.x + S() * 0.8, e.y + S(), e.z + S() * 0.8, { pal: DUST, lit: 1, r0: 0.4 + R() * 0.3, r1: 1.5 + R(), life: 0.7 + R() * 0.6, vx: ux * (3 + R() * 9) + S() * 3, vy: 0.5 + R() * 2, vz: uz * (3 + R() * 9) + S() * 3, drag: 2.6, amp: 0.45, flow: 0.12, hold: 0.2 })
          h.cards.ring.add(e.x, e.y, e.z, { life: 0.32, w0: 1, w1: 7.5, a: [1.3, 1.25, 1.1], b: [0.7, 0.62, 0.5], mode: MODE.FLAT, ax: ux, ay: 0.001, az: uz, add: 0.4 })
          break
        }
        case 'guardbreak':
          v.energyBlast(e.x, e.y + 1.1, e.z, 1.3, pal)
          break
        case 'breakout': {
          const c = f ? this.palOf(f) : GUARD
          v.energyBlast(e.x, e.y + 1, e.z, e.a === 0 ? 3.4 : 2.6, c)
          h.cards.ring.add(e.x, e.y + 0.15, e.z, { life: 0.45, w0: 0.6, w1: 9, a: [1, 1, 1], b: [1, 0.8, 0.3], mode: MODE.FLAT, ax: 0, ay: 1, az: 0, add: 0.7 })
          v.dust(e.x, e.y + 0.3, e.z, 1.4)
          break
        }
        case 'sky':
          v.dust(e.x, e.y + 0.2, e.z, 2)
          break
        case 'crash':
          v.slam(e.x, e.y, e.z, e.a > 1 ? 2 : 1)
          v.dust(e.x, e.y + 0.2, e.z, e.a > 1 ? 3 : 1.8)
          break
        case 'crit':
        case 'throw':
        case 'smash': {
          // contact now. The blast comes when the freeze ends and he flies: rings that stand across his way
          const c = f ? this.palOf(world.fighters[e.src ?? -1] ?? f) : HIT
          const big = e.kind !== 'throw', crit = e.kind === 'crit'
          v.hit(e.x, crit ? e.y : e.y + 1, e.z, crit ? 1.5 : big ? 1.2 : 0.8, crit ? GOLD : c)
          if (crit) for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2 + S() * 0.2, b = S() * 0.9, cb = Math.cos(b), dx = Math.cos(a) * cb, dz = Math.sin(a) * cb, dy = Math.sin(b), q = 9 + S() * 4
            h.cards.streak.add(e.x + dx * 0.5, e.y + dy * 0.5, e.z + dz * 0.5, { life: 0.42, w0: 0.14, w1: 0.02, h0: 1.2, h1: 2.8, a: [2, 1.8, 1.2], b: [1.2, 0.7, 0.15], mode: MODE.ALONG, ax: dx, ay: dy, az: dz, vx: dx * q, vy: dy * q, vz: dz * q, add: 0.8 })
          }
          if (f) this.later.push({ t: Math.max(0.03, f.hitstop / 60), run: () => {
            const l = Math.hypot(f.vel.x, f.vel.y, f.vel.z) || 1, ux = f.vel.x / l, uy = f.vel.y / l, uz = f.vel.z / l
            const x = f.pos.x, y = f.pos.y + 0.9, z = f.pos.z
            v.energyBlast(x - ux * 0.8, y, z - uz * 0.8, big ? 2 : 1.1, c)
            for (let k = 0; k < 4; k++) h.cards.ring.add(x + ux * k * 1.5, y + uy * k * 1.5, z + uz * k * 1.5, { life: 0.3 + k * 0.07, delay: k * 0.03, w0: 0.6, w1: (big ? 6.5 : 4.6) - k * 1, a: [1, 1, 1], b: [1, 0.72, 0.2], mode: MODE.FLAT, ax: ux, ay: uy + 0.001, az: uz, add: 0.6 })
            for (let k = 0; k < 10; k++) h.cards.streak.add(x + S() * 0.6, y + S() * 0.7, z + S() * 0.6, { life: 0.25, w0: 0.09, w1: 0.02, h0: 2.4, h1: 3.4, a: [1.4, 1.4, 1.4], b: c.edge, mode: MODE.ALONG, ax: ux, ay: uy, az: uz, vx: ux * 16, vy: uy * 16, vz: uz * 16, add: 0.5 })
            v.dust(x, f.pos.y, z, 1.4)
          } })
          break
        }
        case 'ko':
          if (e.y > -20) v.ko(e.x, e.y + 1.1, e.z, f ? this.palOf(world.fighters[f.lastHitBy] ?? f) : HIT)
          break
        case 'orb':
          this.power(e.x, e.y, e.z, GOLD, 1)
          break
        case 'transform':
          if (f?.cast === AWAKEN_CAST) this.awk.burst(f, pal, e.x, e.y, e.z, e.a)
          else this.power(e.x, e.y, e.z, f ? this.castPal(f) : GOLD, 1.5)
          break
        case 'formbreak':
          this.awk.fall(f, pal, e.x, e.y, e.z)
          break
        case 'respawn':
          this.spirit.burst(pal, e.x, e.y, e.z)
          break
        case 'jump':
        case 'slidejump':
          v.dust(e.x, e.y, e.z, 0.25)
          break
        case 'leap':
          v.dust(e.x, e.y, e.z, 0.7)
          break
        case 'jump2':
          this.airStep(e.x, e.y, e.z, pal)
          break
        case 'wallkick':
        case 'sideflip':
          v.dust(e.x, e.y + 0.3, e.z, 0.2)
          if (pal.kind === 'air') v.swirl(e.x, e.y + 0.8, e.z, 0.8, AIR, 0.35)
          break
        case 'land':
          if (e.a > 14) v.slam(e.x, e.y, e.z, 0.8)
          else if (e.a > 3) v.dust(e.x, e.y, e.z, 0.35 + e.a * 0.05)
          break
        case 'roll':
          v.dust(e.x, e.y, e.z, 0.4)
          break
        case 'pound':
          if (e.a > 3.4) {
            // a smash from high up: a wall of the element runs out, stones fly
            const k = Math.min(1, (e.a - 3) / 3)
            if (pal.kind === 'fire') this.atk.wave(e.x, e.y, e.z, 0.6, e.a, 0.32, 0.6, 1 + k)
            v.shell(e.x, e.y + 0.4, e.z, e.a * 0.75, pal, 0.3)
            v.groundRing(e.x, e.y, e.z, e.a * 1.1, pal, 0.4)
            v.pebbles(e.x, e.y, e.z, 10 + 10 * k, 7 + 4 * k, 0.12 + 0.06 * k)
            v.dust(e.x, e.y, e.z, 1 + k)
            h.flash(e.x, e.y + 0.8, e.z, pal.light, 60 + 60 * k, 10, 0.4)
            h.punch = Math.max(h.punch, 0.5 + 0.3 * k)
          }
          v.slam(e.x, e.y, e.z, (pal.kind === 'earth' ? 2.4 : 1.7) + Math.max(0, e.a - 3) * 0.5, pal.kind === 'earth' || pal.kind === 'air' ? undefined : pal)
          v.pieces(e.x, e.y + 0.3, e.z, 0.6, pal, 0, 0.6, 0)
          h.punch = Math.max(h.punch, 0.35)
          break
        case 'breath':
          v.shell(e.x, e.y + 1, e.z, 1.7, pal, 0.35)
          h.flash(e.x, e.y + 1, e.z, pal.light, 40, 8, 0.3)
          break
        case 'boost':
          // full power in the flight: he breaks through a ring
          for (let k = 0; k < 2; k++) h.cards.ring.add(e.x, e.y + 0.9, e.z, { life: 0.3 + k * 0.1, delay: k * 0.05, w0: 0.6, w1: 4.2 + k * 1.6, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: f ? f.vel.x : 0, ay: (f?.vel.y ?? 0) + 0.001, az: f ? f.vel.z : 1, add: 0.4 })
          v.shell(e.x, e.y + 0.9, e.z, 1.5, pal, 0.2)
          break
        case 'lunge':
          v.dust(e.x, e.y, e.z, 0.6)
          h.cards.ring.add(e.x, e.y + 0.9, e.z, { life: 0.22, w0: 0.4, w1: 2.2, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: f ? -Math.sin(f.facing) : 0, ay: 0.001, az: f ? -Math.cos(f.facing) : 1, add: 0.5 })
          break
        case 'slip':
          // out of the hands of the enemy: the element flashes where he was
          v.shell(e.x, e.y + 1, e.z, 1.3, pal, 0.22)
          v.pieces(e.x, e.y + 1, e.z, 0.8, pal, 0, 0.3, 0)
          for (let k = 0; k < 3; k++) v.swirl(e.x, e.y + 0.5 + k * 0.5, e.z, 0.7 + k * 0.15, pal, 0.3, true, 0.08)
          break
        case 'gust':
          if (R() < 0.5) v.swirl(e.x, e.y, e.z, 0.7, e.a === 2 ? WATER : AIR, 0.25, true, 0.06)
          break
        case 'groundbounce':
          v.slam(e.x, e.y, e.z, 1.2)
          break
        case 'splat':
          v.hit(e.x, e.y + 0.9, e.z, 0.6, HIT)
          v.dust(e.x, e.y + 0.6, e.z, 0.7)
          break
        case 'bodyhit':
          v.hit(e.x, e.y + 1, e.z, 0.35, HIT)
          break
        case 'firedash':
          v.dust(e.x, e.y, e.z, 0.5)
          h.cards.ring.add(e.x, e.y + 0.9, e.z, { life: 0.28, w0: 0.5, w1: 2.6, a: FIRE.core, b: FIRE.edge, mode: MODE.FLAT, ax: f ? f.modeX : 0, ay: 0.001, az: f ? f.modeZ : 1, add: 0.6 })
          break
        case 'firedash_end':
          v.fireBlast(e.x, e.y + 0.8, e.z, 1.35)
          break
        case 'icesurf':
          v.splash(e.x, e.y, e.z, 0.9, true)
          break
        case 'earthride':
          v.slam(e.x, e.y, e.z, 1.1)
          break
        case 'airball':
          v.windBurst(e.x, e.y + 0.7, e.z, 1.3)
          break
        case 'pad':
          v.windBurst(e.x, e.y + 0.4, e.z, 2)
          v.swirl(e.x, e.y + 1.2, e.z, 1.5, AIR, 0.6)
          v.dust(e.x, e.y, e.z, 0.8)
          break
        case 'rail':
          v.swirl(e.x, e.y + 0.2, e.z, 0.7, AIR, 0.3)
          break
        case 'lava':
          v.fireBlast(e.x, e.y + 0.3, e.z, 1.5)
          v.embers(e.x, e.y + 0.4, e.z, 16, 6)
          break
        case 'solid':
          h.decals.drop(e.x, e.z, 5) // marks on a floor that is gone
          break
        case 'crack': {
          // a wall is hurt but stands: plaster, stone and wood jump off it
          if (++this.chips > 6) break // one blast hurts many boxes
          const g = h.groundAt(e.x, e.z, e.y)
          for (let k = Math.round(9 * h.amount); k > 0; k--) {
            const a = R() * 6.283, sp = 3 + R() * 6, wood = k % 3 === 0
            h.bit(wood ? 'rock1' : 'rock0', e.x + S() * 0.8, e.y + S() * 0.8, e.z + S() * 0.8, Math.cos(a) * sp, 2 + R() * 6, Math.sin(a) * sp, 0.06 + R() * R() * 0.24, 3 + R() * 3, wood ? [0.34, 0.19, 0.1] : [0.62, 0.57, 0.5], g)
          }
          for (let k = 0; k < 4; k++) h.blobs.add(e.x + S() * 0.6, e.y + S() * 0.6, e.z + S() * 0.6, { pal: DUST, lit: 1, r0: 0.3, r1: 0.9 + R() * 0.6, life: 0.6 + R() * 0.5, vx: S() * 4, vy: 0.6 + R() * 2, vz: S() * 4, drag: 3.4, g: 0.4, amp: 0.45, flow: 0.12, hold: 0.2 })
          break
        }
        case 'demolish': {
          h.decals.drop(e.x, e.z, 14)
          // the feet of the building give way: stone dust. The mass itself lands later (arch-boom.ts)
          const g = h.groundAt(e.x, e.z, e.y)
          v.slam(e.x, g, e.z, 4)
          for (let k = 0; k < 16; k++) h.blobs.add(e.x + S() * 1.5, e.y + 0.6 + R() * 2, e.z + S() * 1.5, { pal: DUST, lit: 1, r0: 0.5 + R() * 0.4, r1: 1.4 + R() * 0.9, life: 0.7 + R() * 0.6, vx: S() * 7, vy: 1 + R() * 3, vz: S() * 7, drag: 3.2, g: -0.3, amp: 0.45, flow: 0.12, hold: 0.2 })
          break
        }
        case 'follow':
          if (e.a === 0) {
            v.dust(e.x, e.y, e.z, 1)
            v.shell(e.x, e.y + 0.9, e.z, 1.2, pal, 0.25)
          } else h.cards.ring.add(e.x, e.y + 0.9, e.z, { life: 0.35, w0: 0.6, w1: 4.2, a: pal.core, b: pal.edge, mode: MODE.FACE, add: 0.5 })
          break
        case 'rush':
          v.dust(e.x, e.y, e.z, 1)
          h.cards.ring.add(e.x, e.y + 1, e.z, { life: 0.3, w0: 0.5, w1: 2.8, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: f ? f.modeX : 0, ay: 0.001, az: f ? f.modeZ : 1, add: 0.5 })
          break
        case 'blinkstep':
        case 'skyflight':
          v.shell(e.x, e.y + 0.9, e.z, 1.1, pal, 0.25)
          v.dust(e.x, e.y, e.z, 0.5)
          break
        case 'blink':
          this.blink(e.x, e.y, e.z, f ? this.castPal(f) : pal)
          break
        case 'summon':
          for (let k = 0; k < 14; k++) h.blobs.add(e.x + S() * 1.6, e.y + R() * 1.6, e.z + S() * 1.6, { pal: STEAM, lit: 1, r0: 0.25, r1: 0.5, life: 0.5 + R() * 0.35, vx: S() * 1.5, vy: 0.6, vz: S() * 1.5, drag: 3, amp: 0.4, flow: 0.1, hold: 0.3 })
          break
        case 'cast':
          if (f) this.castStart(world, f)
          break
        case 'dragon':
          this.dragons.event(e.a, e.x, e.y, e.z, e.f, world.dragons.find(d => d.owner === e.f)?.elem ?? Math.max(1, ['', 'fire', 'water', 'earth', 'air', 'lightning', 'shadow'].indexOf(f ? elemOf(f) : '')))
          break
        case 'defend':
        case 'warded':
          this.def.event(e, f, pal)
          break
        case 'mix':
          this.mix.event(e, world)
          break
        case 'clash':
        case 'boom':
          this.clashes.event(e, world)
          break
        case 'grab':
          if (e.a === 1) {
            h.cards.ring.add(e.x, e.y, e.z, { life: 0.22, w0: 0.5, w1: 2.4, a: [1.4, 1.4, 1.4], b: pal.edge, add: 0.4 })
            v.dust(e.x, e.y - 1, e.z, 0.8)
          }
          break
        case 'grabbreak':
          v.hit(e.x, e.y + 0.2, e.z, 0.6, GUARD)
          break
        case 'blast':
          this.blast(world, e, f)
          break
        case 'beam':
          if (f) this.beam(f, e)
          break
        case 'shoot':
          if (f) {
            const fx = -Math.sin(f.aimYaw), fz = -Math.cos(f.aimYaw)
            h.cards.ring.add(e.x + fx * 0.9, e.y + 1.2, e.z + fz * 0.9, { life: 0.22, w0: 0.4, w1: 1.4 + e.a * 1.3, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: fx, ay: 0.001, az: fz, add: 0.5 })
            v.pieces(e.x + fx, e.y + 1.2, e.z + fz, 0.25 + e.a * 0.4, pal, fx, 0.1, fz)
          }
          break
        case 'victory':
          for (let k = 0; k < 40; k++) h.cards.dot.add(e.x + S() * 1.5, e.y + R() * 2, e.z + S() * 1.5, { life: 1 + R(), w0: 0.1, w1: 0.03, a: GOLD.core, b: GOLD.mid, vy: 1.5 + R() * 2, flutter: 2, delay: R() })
          break
        default:
          break
      }
    }
    this.queue.length = 0
  }

  /** Second jump in the air: each element pushes off its own way. */
  private airStep(x: number, y: number, z: number, pal: Pal): void {
    const h = this.h
    h.cards.ring.add(x, y + 0.05, z, { life: 0.3, w0: 0.3, w1: 1.7, a: pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, add: 0.4, vy: -1.5 })
    if (pal.kind === 'fire') for (let k = 0; k < 9; k++) h.blobs.add(x + S() * 0.15, y + 0.1, z + S() * 0.15, { pal, r0: 0.2, r1: 0.1, life: 0.28 + R() * 0.16, delay: k * 0.012, vx: S() * 1.2, vy: -5 - R() * 3, vz: S() * 1.2, drag: 3, stretch: 0.8 })
    else if (pal.kind === 'water') this.v.pieces(x, y, z, 0.5, pal, 0, -0.5, 0)
    else if (pal.kind === 'earth') {
      this.v.pebbles(x, y, z, 6, 2.5, 0.1, this.h.groundAt(x, z, y - 3))
      this.v.dust(x, y, z, 0.3)
    } else if (pal.kind === 'air') {
      for (let k = 0; k < 4; k++) this.v.swirl(x, y - k * 0.12, z, 0.45 + k * 0.14, AIR, 0.35, true)
      this.v.leaves(x, y, z, 3, 2)
    } else this.v.pieces(x, y, z, 0.3, pal, 0, -0.6, 0)
  }

  /** New power: a light column, rings and rising sparks. */
  private power(x: number, y: number, z: number, pal: Pal, k: number): void {
    const h = this.h
    this.v.shell(x, y + 1, z, 1.5 * k + 0.4, pal, 0.45)
    h.cards.ring.add(x, y + 0.1, z, { life: 0.5, w0: 0.6, w1: 5 * k, a: pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, add: 0.5 })
    h.decals.add(x, y, z, { tile: TILE.RUNE, r: 1.7 * k, life: 1.6, color: [0, 0, 0], alpha: 0, glow: pal.mid, glowLife: 1.4 })
    for (let i = 0; i < 18; i++) {
      const a = R() * 6.283, d = 0.4 + R() * 0.8
      h.cards.streak.add(x + Math.cos(a) * d, y + R() * 0.6, z + Math.sin(a) * d, { life: 0.35 + R() * 0.4, delay: R() * 0.25, w0: 0.06, w1: 0.02, h0: 0.7, h1: 1.1, a: pal.core, b: pal.edge, mode: MODE.ALONG, ay: 1, vy: 4 + R() * 5 })
    }
    this.columns.push({ x, y, z, t: 0, life: 0.55, r: 0.75 * k + 0.2, h: 5 * k, pal, seed: R() * 9 })
    h.flash(x, y + 1, z, pal.light, 60 * k, 9, 0.5)
  }

  /** A house reaches the ground: a low wall of dust runs out over the floor and follows it down the hill, stones jump. */
  shockwave(x: number, y: number, z: number, k: number): void {
    const h = this.h, v = this.v
    const floor = (px: number, pz: number): number | null => h.floorUnder(px, y + 6, pz, 30)
    const g = floor(x, z)
    if (g === null) return
    const n = Math.round((34 + 40 * k) * h.amount)
    for (let q = 0; q < n; q++) {
      const a = (q / n) * 6.283 + S() * 0.1, ca = Math.cos(a), sa = Math.sin(a), r = 1.5 + R() * 3.5
      const px = x + ca * r, pz = z + sa * r, y0 = floor(px, pz)
      if (y0 === null) continue
      let sp = (13 + R() * 9) * (0.6 + 0.5 * k)
      const life = 1.1 + R() * 0.9, way = (sp / 1.25) * (1 - Math.exp(-1.25 * life))
      // where it will be at the end: it rolls down there, and it does not run out over an edge
      let y1 = floor(px + ca * way, pz + sa * way)
      if (y1 === null) {
        sp *= 0.3
        y1 = floor(px + ca * way * 0.3, pz + sa * way * 0.3) ?? y0
      }
      h.blobs.add(px, y0 + 0.35, pz, { pal: DUST, lit: 1, r0: 0.7 + R() * 0.6, r1: 1.7 + R() * 1.5 + k, life, delay: R() * 0.08, vx: ca * sp, vy: ((y1 - y0) / life) * 1.6 + 0.2 + R() * 0.7, vz: sa * sp, drag: 1.25, g: 0.1, amp: 0.45, flow: 0.1, hold: 0.25 })
    }
    // the bright ring only where the floor is flat enough to carry it
    let wide = 0
    for (const r of [5, 9, 13]) {
      let ok = true
      for (let q = 0; q < 8 && ok; q++) {
        const f = floor(x + Math.cos(q * 0.785) * r, z + Math.sin(q * 0.785) * r)
        ok = f !== null && Math.abs(f - g) < 0.5
      }
      if (!ok) break
      wide = r
    }
    if (wide > 0) h.cards.ring.add(x, g + 0.2, z, { life: 0.5, w0: 2, w1: wide * 2, a: [1, 0.95, 0.85], b: [0.55, 0.48, 0.4], mode: MODE.FLAT, ax: 0, ay: 1, az: 0, add: 0.25, alpha: 0.5 })
    for (let q = 0; q < 9; q++) {
      const a = R() * 6.283, d = 4 + R() * 12, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, f = floor(px, pz)
      if (f !== null) v.pebbles(px, f, pz, 3, 3 + 3 * k, 0.13, f)
    }
    h.punch = Math.max(h.punch, 0.35 + 0.35 * k)
  }

  private columns: { x: number; y: number; z: number; t: number; life: number; r: number; h: number; pal: Pal; seed: number }[] = []

  private blink(x: number, y: number, z: number, pal: Pal): void {
    const h = this.h
    this.v.shell(x, y + 0.95, z, 1.1, pal, 0.24)
    for (let k = 0; k < 12; k++) h.cards.streak.add(x + S() * 0.45, y + R() * 1.7, z + S() * 0.45, { life: 0.2 + R() * 0.15, w0: 0.09, w1: 0.02, h0: 0.9, h1: 1.6, a: pal.core, b: pal.edge, mode: MODE.ALONG, ay: 1, vy: S() * 3 })
    for (let k = 0; k < 6; k++) h.blobs.add(x + S() * 0.3, y + 0.3 + R() * 1.2, z + S() * 0.3, { pal, r0: 0.22, r1: 0.08, life: 0.25 + R() * 0.15, vx: S() * 2, vy: S(), vz: S() * 2, drag: 3 })
  }

  private castStart(world: World, f: Fighter): void {
    if (f.cast === AWAKEN_CAST) return
    const pal = this.castPal(f)
    const big = f.cast === 3 || f.cast === 4
    const own = abilityOf(f, f.cast - 1)
    if (own && this.sup.begin(world, f, own)) return
    const { x, y, z } = f.pos
    this.h.decals.add(x, y, z, { tile: TILE.RUNE, r: big ? 2.6 : 1.2, life: big ? 2 : 0.7, color: [0, 0, 0], alpha: 0, glow: pal.mid, glowLife: big ? 1.9 : 0.6, rot: 0 })
    this.v.groundRing(x, y, z, big ? 2.4 : 1.1, pal, 0.35)
    if (big) this.v.dust(x, y, z, 0.8)
  }

  private blast(world: World, e: SimEvent, f: Fighter | undefined): void {
    if (f?.cast === AWAKEN_CAST) return // the shock wave of the transformation: see awaken.ts
    const pal = f ? this.blastPal(world, f, e) : FIRE // no owner: a barrel or a trap
    const own = f && f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined
    let from: ReturnType<Supers['shotKey']>
    for (const s of this.shots.values()) if (s.boom && s.key && Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z) < 4) from = s.key
    // a real floor, or none: a blast in the air leaves no mark on a floor that is not there
    const floor = this.h.floorUnder(e.x, e.y, e.z, Math.max(2.4, Math.min(8, e.a * 0.9)))
    if (floor === null ? this.sup.sky(e, f, own, from) : this.sup.blast(world, e, f, own, from, floor)) return
    // a zone hits again and again at one place: small pulse, the zone draws itself
    for (const [z] of this.zones) if (Math.abs(z.x - e.x) < 0.7 && Math.abs(z.z - e.z) < 0.7) return this.pulse(z, pal)
    for (const z of world.zones) if (Math.abs(z.x - e.x) < 0.7 && Math.abs(z.z - e.z) < 0.7) return this.pulse(z, pal)
    if (floor === null) return this.v.blast(e.x, e.y, e.z, Math.max(0.7, e.a), pal)
    const g = floor
    const ab = f && f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined
    if (pal.kind === 'fire' && ab?.do.some(q => q.kind === 'object' && q.what === 'fire-ring')) {
      // FIRE RING: the hero stays visible, the wall runs outward
      this.atk.wave(e.x, g, e.z, 0.7, 4.1, 0.34, 1.1, 2.3)
      this.atk.wave(e.x, g, e.z, 0.4, 2.6, 0.26, 0.35, 1.3)
      this.v.groundRing(e.x, g, e.z, e.a * 1.1, pal, 0.45)
      this.v.dust(e.x, g, e.z, 1.2)
      this.v.embers(e.x, g + 0.4, e.z, 26, 5, 5)
      this.h.decals.add(e.x, g, e.z, { tile: TILE.RUNE, r: 4.3, life: 2, color: [0, 0, 0], alpha: 0, glow: FIRE.mid, glowLife: 1.6 })
      this.h.decals.add(e.x, g, e.z, { tile: TILE.SCORCH, r: 4.6, life: 9, color: SCORCH, alpha: 0.7, glow: FIRE.edge, glowLife: 2.5 })
      return
    }
    if (pal.kind === 'fire' && ab?.do.some(q => q.kind === 'buff' && q.heal)) {
      // REBIRTH: a ring of fire pushes out, the wings stay in sight
      this.atk.wave(e.x, g, e.z, 0.9, e.a, 0.35, 0.6, 1.2)
      this.v.groundRing(e.x, g, e.z, e.a * 1.2, GOLD, 0.5)
      this.v.shell(e.x, e.y + 0.3, e.z, e.a * 0.8, GOLD, 0.45)
      this.v.embers(e.x, g + 0.8, e.z, 24, 5, 3)
      this.h.flash(e.x, e.y + 1, e.z, GOLD.light, 130, 14, 0.6)
      return
    }
    if (pal.kind === 'water' && ab?.do.some(q => q.kind === 'blast' && q.shape === 'column')) return this.geyser(e.x, g, e.z, e.a)
    this.v.blast(e.x, e.y, e.z, Math.max(0.7, e.a), pal)
    if (pal.kind === 'fire' && ab?.do.some(q => q.kind === 'blast' && q.onLand)) {
      // COMET DIVE: the crash
      this.atk.wave(e.x, g, e.z, 0.6, e.a, 0.35, 0.8, 1.7)
      this.atk.column(e.x, g, e.z, pal, 1.2)
      this.v.slam(e.x, g, e.z, 2.6, FIRE)
    }
    if (pal.kind === 'fire' && e.a > 5) {
      this.atk.wave(e.x, g, e.z, e.a * 0.3, e.a * 0.95, 0.5, 0.9, 2.2)
      this.atk.column(e.x, g, e.z, pal, 1.9)
      for (let k = 0; k < 40 * this.h.amount; k++) this.h.cards.dot.add(e.x + S() * e.a, g + 3 + R() * 5, e.z + S() * e.a, { life: 1.4 + R() * 1.6, delay: 0.25 + R() * 0.8, w0: 0.13, w1: 0.03, a: FIRE.core, b: FIRE.edge, vy: -1 - R() * 1.5, flutter: 2.4 })
    }
    if (pal.kind === 'earth' && e.a > 5) this.crown(e.x, g, e.z, e.a)
  }
  /** GEYSERS: a tower of water breaks out of the floor, foam on top, a crown at its foot. */
  private geyser(x: number, g: number, z: number, r: number): void {
    const h = this.h, k = r / 3
    this.columns.push({ x, y: g, z, t: 0, life: 0.6, r: 0.95 * k, h: 8.5 * k, pal: WATER, seed: R() * 9 })
    for (let i = 0; i < 26 * h.amount; i++) {
      const a = R() * 6.283, d = R() * 0.6 * k
      h.blobs.add(x + Math.cos(a) * d, g + 0.1, z + Math.sin(a) * d, { pal: WATER, r0: 0.26 * k + R() * 0.2, r1: 0.12, life: 0.75 + R() * 0.35, delay: R() * 0.12, vx: Math.cos(a) * (0.6 + R() * 1.4), vy: (13 + R() * 9) * Math.sqrt(k), vz: Math.sin(a) * (0.6 + R() * 1.4), g: 22, stretch: 1.1, amp: 0.25, heat: 0.2, hold: 0.7 })
    }
    for (let i = 0; i < 18 * h.amount; i++) {
      const a = (i / 18) * 6.283 + S() * 0.15
      h.blobs.add(x + Math.cos(a) * r * 0.35, g + 0.15, z + Math.sin(a) * r * 0.35, { pal: ICE, lit: 1, r0: 0.2, r1: 0.5, life: 0.5 + R() * 0.2, vx: Math.cos(a) * r * 1.7, vy: 2.5 + R() * 2, vz: Math.sin(a) * r * 1.7, g: 9, drag: 1.5, amp: 0.35, hold: 0.3 })
    }
    this.v.groundRing(x, g, z, r, WATER, 0.4)
    this.v.steam(x, g + 1.5, z, 0.7)
    h.decals.add(x, g, z, { tile: TILE.WET, r: r * 1.1, life: 6, color: [0.03, 0.06, 0.1], alpha: 0.55 })
    h.flash(x, g + 2, z, WATER.light, 70, 10, 0.4)
  }
  /** STONE TOMB: slabs come out of the floor around him and lean over him. */
  private tomb(z: Zone, s: { seed: number; t: number; up?: number }, g: number, dt: number): void {
    const h = this.h
    if (!s.up) {
      s.up = 1
      const life = (z.left * z.every) / 60 + 0.9
      for (const [d, n, big] of [[0.62, 7, 1.25], [0.95, 9, 0.8]] as const) for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283 + s.seed, x = z.x + Math.cos(a) * z.r * d, zz = z.z + Math.sin(a) * z.r * d
        this.stone(x, h.groundAt(x, zz, g), zz, -1.571 - a, big * (z.r / 3) * (0.85 + R() * 0.35), life + R() * 0.3, 0.75)
      }
      this.v.dust(z.x, g, z.z, 2.4)
      h.decals.add(z.x, g, z.z, { tile: TILE.CRACK, r: z.r * 1.1, life: 8, color: [0.05, 0.035, 0.03], alpha: 0.9, glow: [0.4, 2, 0.25], glowLife: 1.4 })
    }
    for (let i = emitN(dt * 26 * h.amount); i > 0; i--) this.v.pebbles(z.x + S() * z.r * 0.7, g + 0.2, z.z + S() * z.r * 0.7, 1, 3, 0.1, g)
    h.light(z.x, g + 1, z.z, 0x8cf05a, 34, z.r * 2.5)
  }
  /** SOUL CHAIN: links of shadow between her hand and the one that it holds. */
  private chain(a: Place, b: Place, k: number, seed: number, pal: Pal): void {
    const h = this.h, ax = a.x, ay = a.y + 1.2, az = a.z, dx = b.x - ax, dy = b.y + 1 - ay, dz = b.z - az, l = Math.hypot(dx, dy, dz) || 1
    if (l > 40) return
    const n = Math.max(3, Math.round(l / 0.42)), go = Math.min(1, k * 7)
    for (let i = 0; i < n * go; i++) {
      const u = (i + 0.5) / n, sag = Math.sin(u * 3.1416) * Math.sin(h.time * 21 + u * 9) * 0.16
      // every second link stands across
      const q = i % 2 ? 1 : 0, s = 0.34
      h.cards.ring.now(ax + dx * u, ay + dy * u + sag, az + dz * u, s, s * 1.5, MODE.FLAT, q ? -dz / l : 0, q ? 0 : 1, q ? dx / l : 0.001, Math.atan2(dx, dz), 0.45, seed + i, pal.core, pal.edge, 0.45, 1)
    }
    h.beams.now(ax, ay, az, dx / l, dy / l, dz / l, l * go, 0.05, pal, seed)
    h.cards.star.now(b.x, b.y + 1, b.z, 1.5, 1.5, MODE.FACE, 0, 1, 0, h.time * 8, 0.25, seed, pal.core, pal.edge, 0.6, 0.9)
    h.light(b.x, b.y + 1, b.z, pal.light, 26, 6)
  }
  /** METEOR SLAM: teeth of rock stand up in rings and a wall of dust rolls out. */
  private crown(x: number, g: number, z: number, r: number): void {
    const h = this.h
    for (const [d, n, s, wait] of [[0.3, 7, 1.0, 1.2], [0.52, 12, 0.8, 1.5], [0.76, 16, 0.55, 1.1]] as const) for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + R() * 0.2
      this.stone(x + Math.cos(a) * r * d, h.groundAt(x + Math.cos(a) * r * d, z + Math.sin(a) * r * d, g), z + Math.sin(a) * r * d, 1.571 - a, s * (0.8 + R() * 0.5), wait + R() * 0.4, 0.5)
    }
    const n = Math.round(46 * h.amount)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + S() * 0.05, sp = r * (2.4 + R() * 0.7)
      h.blobs.add(x + Math.cos(a) * r * 0.25, g + 0.3, z + Math.sin(a) * r * 0.25, { pal: k % 3 ? DUST : DIRT, lit: 1, r0: 0.35, r1: 0.8 + R() * 0.6, life: 0.8 + R() * 0.5, vx: Math.cos(a) * sp, vy: 1 + R() * 1.6, vz: Math.sin(a) * sp, drag: 2.6, amp: 0.42, flow: 0.12, hold: 0.25 })
    }
    this.v.fireBlast(x, g + 0.8, z, 2.6)
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.1, life: 10, color: [0.05, 0.035, 0.03], alpha: 0.95, glow: FIRE.edge, glowLife: 2 })
    this.v.shell(x, g + 0.6, z, r * 0.7, HIT, 0.4)
    h.flash(x, g + 1.5, z, FIRE.light, 160, 20, 0.6)
  }

  private blastPal(world: World, f: Fighter, e: SimEvent): Pal {
    // the shot that burst here knows its own colours
    for (const s of this.shots.values()) if (s.boom && Math.hypot(s.x - e.x, s.y - e.y, s.z - e.z) < 1.6) return s.pal
    void world
    return this.castPal(f)
  }
  private pulse(z: Zone, pal: Pal): void {
    const g = this.h.groundAt(z.x, z.z, z.y - 0.9)
    this.v.groundRing(z.x, g, z.z, z.r, pal, 0.4)
    if (pal.kind === 'water') this.v.pieces(z.x, g + 0.4, z.z, 0.7, pal, 0, 0.8, 0)
    else if (pal.kind !== 'air') {
      this.v.shell(z.x, z.y, z.z, z.r, pal, 0.3)
      this.v.pieces(z.x, z.y, z.z, 0.6, pal)
    }
  }

  private beam(f: Fighter, e: SimEvent): void {
    const s = this.state(f.id, f)
    const ab = f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined
    const p: Pattern | undefined = ab?.do[Math.max(0, f.castI)]
    // the pull ends in the same tick, so the skill may already be at its next step
    s.stretch = p?.kind === 'stretch' || (p?.kind !== 'beam' && !!ab?.do.some(q => q.kind === 'stretch'))
    s.beamLen = Math.max(0.5, e.a)
    s.beamPal = this.castPal(f)
    s.beamHalf = 0.35
    if (p?.kind === 'beam') {
      const k = p.charge ? clamp01(f.castK / (p.charge * 60)) : 1
      s.beamHalf = Math.max(0.22, p.width + ((p.widthMax ?? p.width) - p.width) * k + (p.wpf ?? 0) * Math.max(0, formOf(f) - 1)) * 1.1
      s.beamT = s.beamMax = Math.max(0.2, (p.every ?? p.time) + 0.12)
      if (p.burn && s.beamPal.kind === 'fire') {
        // a breath, not a ray: tongues of fire that leave his mouth, open to a cone and roll up at the end
        s.beamT = 0
        const len = s.beamLen, w = p.width
        for (let k = 0; k < 22; k++) {
          const q = R(), v = len * (2.4 + R() * 1.1), a = R() * 6.283, o = Math.sqrt(R()) * w * 1.5
          // across the direction: side and up
          const sx = -f.cdz, sz = f.cdx, cx = Math.cos(a) * o, cy = Math.sin(a) * o * 0.8
          this.h.blobs.add(e.x + f.cdx * (0.4 + q * 0.5), e.y + 0.32 + f.cdy * 0.4, e.z + f.cdz * (0.4 + q * 0.5), {
            pal: s.beamPal, r0: 0.12 + R() * 0.08, r1: 0.55 + w * 0.42 * R(), life: 0.4 + R() * 0.16, delay: q * 0.09,
            vx: f.cdx * v + sx * cx * 2.6, vy: f.cdy * v + cy * 2.6 - 0.3, vz: f.cdz * v + sz * cx * 2.6, drag: 1.1, stretch: 1.1,
          })
        }
        // the root of the fire: slow and small, so there is no gap between his mouth and the storm
        for (let k = 0; k < 14; k++) {
          const v = 9 + R() * 17, sx = -f.cdz, sz = f.cdx, u = S() * 1.2
          this.h.blobs.add(e.x + f.cdx * 0.3, e.y + 0.3 + f.cdy * 0.3, e.z + f.cdz * 0.3, {
            pal: s.beamPal, r0: 0.09 + R() * 0.05, r1: 0.3 + R() * 0.16, life: 0.13 + R() * 0.07, delay: (k / 14) * 0.1,
            vx: f.cdx * v + sx * u, vy: f.cdy * v + S() * 0.9, vz: f.cdz * v + sz * u, stretch: 1.2,
          })
        }
        this.h.cards.ring.add(e.x + f.cdx * 0.5, e.y + 0.32, e.z + f.cdz * 0.5, { life: 0.16, w0: 0.25, w1: 1.0, a: s.beamPal.core, b: s.beamPal.mid, mode: MODE.FLAT, ax: f.cdx, ay: f.cdy + 0.001, az: f.cdz, add: 0.7 })
      }
    } else s.beamT = s.beamMax = s.stretch && s.beamPal.kind === 'shadow' ? 0.5 : 0.24
    s.bx = e.x
    s.by = e.y
    s.bz = e.z
    const ex = e.x + f.cdx * s.beamLen, ey = e.y + f.cdy * s.beamLen, ez = e.z + f.cdz * s.beamLen
    if (!s.stretch) this.v.hit(ex, ey, ez, Math.min(1, 0.3 + s.beamHalf * 0.5), s.beamPal, -f.cdx, 0.3, -f.cdz)
  }

  // --- one fighter --------------------------------------------------------------------------
  private fighter(world: World, f: Fighter, s: St, p: Place, dt: number, i: number): void {
    const h = this.h, v = this.v
    const pal = this.palOf(f)
    const { x, y, z } = p
    const alive = f.act !== ACT.DEAD && p.visible
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    const moved = Math.hypot(x - s.lx, y - s.ly, z - s.lz)
    const jump = moved > 6 // a blink or a respawn
    // position history for trails
    if (jump) s.histN = 0
    if (dt > 0 && (s.histN === 0 || moved > 0.02)) {
      if (s.histN >= HIST) s.hist.copyWithin(0, 3)
      else s.histN++
      const o = (s.histN - 1) * 3
      s.hist[o] = x
      s.hist[o + 1] = y
      s.hist[o + 2] = z
    } else if (moved <= 0.02 && s.histN > 1) {
      s.hist.copyWithin(0, 3)
      s.histN--
    }
    s.dist += jump ? 0 : moved

    // health bar
    const hp = clamp01(f.hp / f.maxHp)
    if (hp < s.hp - 0.001) s.lagWait = 0.45
    s.hp = hp
    if (hp > s.lag) s.lag = hp
    if (s.lagWait > 0) s.lagWait -= dt
    else s.lag += (hp - s.lag) * (1 - Math.exp(-dt * 7))
    if (alive && !film.hide && !(f.born > 1)) {
      const mine = !film.teams && i === ME.id, col: RGB = film.teams ? TEAMS[f.team % TEAMS.length]!.rgb : f.team === world.fighters[ME.id]!.team ? [0.13, 0.78, 0.28] : [0.95, 0.1, 0.08]
      // his own health is big in the corner of the screen: no bar in front of his aim
      if (inputSettings.headHealth && !mine) h.bars.now(x, y + 2.12 * p.scale, z, f.clone > 0 ? 0.5 : 0.95, hp, s.lag, clamp01(f.formHp / layerOf(f.hero) / 4), col)
      if (inputSettings.glow && f.clone === 0) {
        // a small light in his chest. It beats, and it beats faster when he is near his end. Brighter when smoke stands before him
        const e = h.eye, far = Math.hypot(x - e.x, y - e.y, z - e.z)
        // behind a wall it is only a hint
        if (h.time > s.wallT) {
          s.wallT = h.time + 0.12
          s.wall = far > 1.5 && raycast(world.geo, { x: e.x, y: e.y, z: e.z }, { x: (x - e.x) / far, y: (y + 1.2 - e.y) / far, z: (z - e.z) / far }, far - 0.9) >= 0 ? 0.35 : 1
        }
        const want = s.wall * ((mine ? 0.34 : 0.5) + (mine ? 0.4 : 0.7) * h.blobs.veil(e.x, e.y, e.z, x, y + 1, z) + (mine ? 0 : 0.25 * clamp01((far - 14) / 20)))
        s.mark += (want - s.mark) * (1 - Math.exp(-dt * 5))
        s.pulse = (s.pulse + dt * (1.05 + 1.35 * (1 - hp))) % 1
        // two beats, then a rest
        const beat = Math.exp(-s.pulse * 9) + 0.6 * Math.exp(-Math.max(0, s.pulse - 0.26) * 11) * (s.pulse > 0.26 ? 1 : 0)
        const c = p.chest, light: RGB = mine ? [0.7, 0.88, 1] : [col[0] * 0.92 + 0.08, col[1] * 0.92 + 0.08, col[2] * 0.92 + 0.08]
        h.hearts.now(c.x, c.y, c.z, p.scale * (0.36 + 0.07 * beat) * Math.min(3, Math.max(1, far / 11)), light, s.mark * (0.75 + 0.5 * beat))
      }
    }
    s.lx = x
    s.ly = y
    s.lz = z
    if (!alive) {
      s.aura = s.guard = s.beamT = 0
      return
    }

    this.atk.fighter(f, pal, s.seed, dt)
    this.def.fighter(f, x, y, z, dt)
    if (this.atk.falling(f)) {
      this.trail(s, pal, 0.34, [[0.25, 0.5], [-0.25, 0.8], [0, 1.4]], 0.95)
      if (pal.kind === 'fire') h.blobs.add(x, y + 0.9, z, { pal, r0: 0.4, r1: 0.2, life: 0.3, vy: 2, stretch: 0.8 })
    }
    if (dt > 0) this.motion(world, f, s, pal, x, y, z, fx, fz, dt, moved, jump)

    // guard: every hero in his own way (guards.ts)
    s.flash = Math.max(0, s.flash - dt * 4)
    s.guard += ((f.act === ACT.GUARD ? 1 : 0) - s.guard) * (1 - Math.exp(-dt * 18))
    // the safe moment after a beating: the same shield, thin. It blinks out at the end
    const safe = f.brT > 0 && f.act !== ACT.DEAD ? 0.42 * Math.min(1, f.brT / 14) : 0
    if (Math.max(s.guard, safe) > 0.03) this.guards.now(f, x, y, z, Math.max(s.guard, safe), s.flash, s.seed, pal, p.scale, dt)
    if (f.fly === 2) this.trail(s, pal, 0.34, [[0.4, 0.6], [-0.4, 0.9], [0, 1.3]], 0.95)
    if (f.rushN > 0) this.trail(s, pal, 0.26, [[0.22, 0.5], [-0.22, 0.8], [0, 1.4]], 0.9)

    // charge: energy flows to the hand and grows
    if (f.act === ACT.CHARGE && f.charge > 7) this.charge(f, s, pal, clamp01(f.charge / (C.heavy.charge_max * 60)), x + fx * 0.45 + -fz * 0.62, y + 1.3, z + fz * 0.45 + fx * 0.62, dt)
    else s.chStep = 0
    if (f.act === ACT.CAST && f.cast === AWAKEN_CAST) {
      if (f.castI === -1) this.awk.windup(f, pal, x, y, z, dt)
    } else if (f.act === ACT.CAST) this.casting(world, f, s, x, y, z, fx, fz, dt)

    // form aura: true to the element (auras.ts); other heroes get tongues of light
    const form = formOf(f)
    const want = form > 0 ? 0.55 + form * 0.11 : f.bT > 0 ? 0.5 : 0
    s.aura += (want - s.aura) * (1 - Math.exp(-dt * 5))
    if (s.aura > 0.03) {
      if (form < 1 || !this.auras.draw(f, pal, form, Math.min(1, s.aura * 1.4), x, y, z, p.scale, s.seed, dt)) {
      const r = (0.62 + form * 0.05) * p.scale, ht = (2.15 + form * 0.28) * p.scale
      h.funnels.now(FUNNEL.AURA, x, y - 0.03, z, r, ht, pal.kind === 'earth' ? GOLD : pal, s.seed, s.aura, 0.15, 0, 0.05)
      if (emitN(dt * (3 + form * 4) * h.amount)) {
        const a = R() * 6.283
        h.cards.streak.add(x + Math.cos(a) * 0.6, y + R() * 0.8, z + Math.sin(a) * 0.6, { life: 0.5, w0: 0.035, w1: 0.015, h0: 0.3, h1: 0.5, a: pal.core, b: pal.edge, mode: MODE.ALONG, ay: 1, vy: 2.4 + R() * 2 })
      }
      }
    }
    // burning or frozen
    if (f.burnT > 0) for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + s.seed, sw = Math.sin(h.time * 3 + k) * 0.06
      h.cards.flame.now(x + Math.cos(a) * 0.24 + sw, y + 0.25 + (k % 3) * 0.42, z + Math.sin(a) * 0.24, 0.5, 0.85, MODE.UP, 0, 1, 0, 0, 0.1, k + s.seed, FIRE.core, FIRE.edge, 0, 1.4)
    }
    if (f.slowT > 0 && emitN(dt * 14)) h.cards.dot.add(x + S() * 0.5, y + R() * 1.5, z + S() * 0.5, { life: 0.6, w0: 0.06, w1: 0.02, a: ICE.core, b: ICE.mid, vy: -0.4, flutter: 0.6 })
    if (f.state === 'launched' && emitN(dt * 40)) v.puff(x + S() * 0.2, y + 0.8 + S() * 0.3, z + S() * 0.2, 0, 0, 0.13)

    // beam
    if (s.beamT > 0) {
      s.beamT -= dt
      const k = clamp01(s.beamT / s.beamMax)
      const dx = f.cdx, dy = f.cdy, dz = f.cdz
      const caught = f.aimV > 0 ? world.fighters[f.aimV - 1] : undefined
      if (s.stretch && s.beamPal.kind === 'shadow') {
        if (caught && caught.respawnT <= 0) this.chain(p, { ...p, x: caught.pos.x, y: caught.pos.y, z: caught.pos.z }, 1 - k, s.seed, s.beamPal)
      } else if (s.stretch) {
        const grow = Math.min(1, (1 - k) * 4) * Math.min(1, k * 3)
        const skin = new THREE.Color(heroDef(f.hero).look?.skin ?? 0xe8b48a)
        h.tubes.now((u, o) => o.set(s.bx + dx * u * s.beamLen * grow, s.by - 0.05 + dy * u * s.beamLen * grow, s.bz + dz * u * s.beamLen * grow), u => (u > 0.93 ? 0.17 : 0.085), [skin.r, skin.g, skin.b], TUBE.SKIN)
      } else if (!this.sup.beam(f, f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined, s.bx, s.by, s.bz, s.beamLen, s.beamHalf, k, dt)) {
        const w = (s.beamHalf < 0.7 ? 0.24 : s.beamHalf) * (k < 0.35 ? k / 0.35 : 1) * (1 + Math.sin(h.time * 60) * 0.06)
        h.beams.now(s.bx + dx * 0.5, s.by + dy * 0.5, s.bz + dz * 0.5, dx, dy, dz, s.beamLen - 0.5, w, s.beamPal, s.seed)
        h.blobs.now(s.bx + dx * 0.6, s.by + dy * 0.6, s.bz + dz * 0.6, Math.min(0.5, w * 1.25), s.beamPal, s.seed, 0.4, 1.2, 0.15)
        h.cards.star.now(s.bx + dx * 0.7, s.by + dy * 0.7, s.bz + dz * 0.7, Math.min(2.4, w * 5), Math.min(2.4, w * 5), MODE.FACE, 0, 1, 0, h.time * 9, 0.25, s.seed, s.beamPal.core, s.beamPal.edge, 0.7, 0.8)
        for (const u of [0.15, 0.5, 0.95]) h.light(s.bx + dx * s.beamLen * u, s.by + dy * s.beamLen * u, s.bz + dz * s.beamLen * u, s.beamPal.light, 45 * k, 10)
        if (emitN(dt * 60)) {
          const u = R() * s.beamLen
          h.cards.streak.add(s.bx + dx * u + S() * w * 1.5, s.by + dy * u + S() * w * 1.5, s.bz + dz * u + S() * w * 1.5, { life: 0.2, w0: 0.06, w1: 0.02, h0: 1.2, h1: 0.6, a: s.beamPal.core, b: s.beamPal.edge, mode: MODE.ALONG, ax: dx, ay: dy, az: dz, vx: dx * 16, vy: dy * 16, vz: dz * 16 })
        }
      }
    }
  }

  // --- movement ------------------------------------------------------------------------------------
  /** Lines of colour behind the body, from its last positions. */
  private trail(s: St, pal: Pal, width: number, offs: readonly (readonly [number, number])[], alpha = 0.9): void {
    if (s.histN < 3) return
    const n = s.histN, a = s.hist
    // side vector of the path, level
    const o = (n - 1) * 3
    let sx = -(a[o + 2]! - a[2]!), sz = a[o]! - a[0]!
    const l = Math.hypot(sx, sz) || 1
    sx /= l
    sz /= l
    offs.forEach(([side, up], k) => {
      for (let i = 0; i < n; i++) {
        LINE[i * 3] = a[i * 3]! + sx * side
        LINE[i * 3 + 1] = a[i * 3 + 1]! + up + Math.sin(i * 0.9 + k * 2) * 0.05
        LINE[i * 3 + 2] = a[i * 3 + 2]! + sz * side
      }
      this.h.strips.lineNow(LINE, n, width, pal, s.seed + k * 1.3, pal.kind === 'water' ? 2 : 1, 0.45, alpha)
    })
  }

  private motion(world: World, f: Fighter, s: St, pal: Pal, x: number, y: number, z: number, fx: number, fz: number, dt: number, moved: number, jump: boolean): void {
    const h = this.h, v = this.v
    const hs = Math.hypot(f.vel.x, f.vel.z)
    switch (f.state) {
      case 'firedash': {
        // a thick rolling trail: big slow balls low, licks above them
        const steps = Math.min(24, Math.max(1, Math.round(moved / 0.2)))
        // the long held flight: a slim jet, so the flames do not hide the view
        const fly = f.st > 14
        for (let k = 0; k < steps * (0.5 + h.amount * 0.5) * (fly ? 0.6 : 1); k++) {
          const u = R(), bx = x - f.modeX * (moved * u + 0.35), by = y - f.modeY * moved * u, bz = z - f.modeZ * (moved * u + 0.35)
          h.blobs.add(bx + S() * 0.28, by + 0.3 + R() * 0.45, bz + S() * 0.28, { pal: FIRE, r0: (0.26 + R() * 0.16) * (fly ? 0.7 : 1), r1: fly ? 0.1 : 0.4 + R() * 0.22, life: (0.42 + R() * 0.32) * (fly ? 0.45 : 1), vx: S() * 0.8 - f.modeX, vy: 0.6 + R() * 1.1, vz: S() * 0.8 - f.modeZ, drag: 2, g: -1.6, amp: 0.45, stretch: 0.15, heat: 0.16, hold: 0.26 })
          if (k % 2) h.blobs.add(bx + S() * 0.4, by + 0.7 + R() * 0.5, bz + S() * 0.4, { pal: FIRE, r0: 0.18, r1: 0.1, life: 0.35 + R() * 0.3, delay: 0.08, vx: S(), vy: 2 + R() * 1.5, vz: S(), g: -2, stretch: 0.9 })
        }
        v.embers(x, y + 0.6, z, 2, 2.5)
        // flames on feet and fists while the body flies
        for (let k = 0; k < 4; k++) h.blobs.now(x - f.modeX * (0.35 + k * 0.2) + S() * 0.08, y + 0.5 + k * 0.1, z - f.modeZ * (0.35 + k * 0.2) + S() * 0.08, 0.3 - k * 0.02, FIRE, s.seed + k, 0.45, 1.2, 0.2, -f.modeX, 0.15, -f.modeZ, 0.9)
        h.light(x, y + 0.9, z, FIRE.light, 60, 12)
        if (s.dist > 0.9 && f.grounded) {
          s.dist = 0
          h.decals.add(x, y, z, { tile: TILE.SCORCH, r: 0.75 + R() * 0.25, life: 6, color: SCORCH, alpha: 0.85, glow: FIRE.edge, glowLife: 1.6 })
        }
        break
      }
      case 'icesurf': {
        // spray and mist from the front, foam ribbons from the hands
        for (let k = emitN(dt * 60 * h.amount); k > 0; k--) h.blobs.add(x + fx * 0.6 + S() * 0.5, f.rideY + 0.1, z + fz * 0.6 + S() * 0.5, { pal: WATER, r0: 0.05 + R() * 0.07, r1: 0.03, life: 0.4 + R() * 0.2, vx: f.vel.x * 0.35 + S() * 2.6, vy: 2 + R() * 2.6, vz: f.vel.z * 0.35 + S() * 2.6, g: 12, stretch: 0.8, amp: 0.2, hold: 0.8 })
        if (emitN(dt * 16)) v.steam(x - fx * 0.5, f.rideY + 0.05, z - fz * 0.5, 0.45)
        for (let k = emitN(dt * 40 * h.amount); k > 0; k--) h.cards.dot.add(x + S() * 0.8, f.rideY + 0.1, z + S() * 0.8, { life: 0.5, w0: 0.06, w1: 0.02, a: ICE.core, b: ICE.mid, vx: S() * 2, vy: 1 + R() * 2, vz: S() * 2, g: 5 })
        this.trail(s, WATER, 0.1, [[0.55, 1.15], [-0.55, 0.95]], 0.9)
        h.light(x, f.rideY + 0.6, z, ICE.light, 14, 7)
        break
      }
      case 'earthride': {
        // a wave of rock runs under the feet
        if (s.dist > 0.42) {
          s.dist = 0
          const sx = fz, sz = -fx
          for (const side of [-1, 0, 1]) this.stone(x + sx * side * (0.55 + R() * 0.25) - fx * 0.3, y, z + sz * side * (0.55 + R() * 0.25) - fz * 0.3, f.facing + S() * 0.6, 0.42 + R() * 0.28 - Math.abs(side) * 0.06, 0.65 + R() * 0.3, 0.25 + R() * 0.35)
          v.dust(x - fx * 0.6, y, z - fz * 0.6, 0.45, DIRT)
          if (R() < 0.5) h.decals.add(x, y, z, { tile: TILE.CRACK, r: 1.1, life: 4, color: [0.05, 0.035, 0.03], alpha: 0.85 })
        }
        const bob = Math.sin(h.time * 30) * 0.02
        h.solid.rock1.now(x, y - 0.12 + bob, z, 0.12, f.facing, 0, 0.72, 0.42, 0.95, 0.5, 0.41, 0.32)
        // the bow wave
        for (let k = 0; k < 5; k++) {
          const a = (k - 2) * 0.42, sx = fz, sz = -fx, d = 0.95 - Math.abs(k - 2) * 0.12
          const j = Math.sin(h.time * 24 + k * 2) * 0.06
          h.solid.rock0.now(x + fx * d + sx * Math.sin(a) * 1.1, y + 0.02 + j, z + fz * d + sz * Math.sin(a) * 1.1, 0.5 + j * 2, f.facing + a, a, 0.3, 0.42 - Math.abs(k - 2) * 0.05, 0.3, 0.44, 0.35, 0.27)
        }
        v.pebbles(x + fx * 0.7, y, z + fz * 0.7, dt * 34, 3.6, 0.09)
        break
      }
      case 'airball': {
        h.shells.now(SHELL.WIND, x, y + 0.9, z, 1.2, AIR, 0.95, 0, s.seed)
        h.shells.now(SHELL.WIND, x, y + 0.9, z, 0.95, AIR, 0.5, 0, s.seed + 3.7)
        if (emitN(dt * 14)) v.swirl(x, y + 0.5 + R() * 0.8, z, 1.15 + R() * 0.3, AIR, 0.3, true, 0.05)
        for (let k = 0; k < 5; k++) {
          const a = h.time * (5 + k * 0.7) + k * 1.3, d = 1.05 + Math.sin(k * 7) * 0.12
          h.cards.leaf.now(x + Math.cos(a) * d, y + 0.5 + (k % 3) * 0.4 + Math.sin(a * 1.3) * 0.2, z + Math.sin(a) * d, 0.12, 0.17, MODE.FACE, 0, 1, 0, a * 2, 0.2, 5.4 + (k % 2), [0.36, 0.62, 0.16], [0.2, 0.42, 0.1], 0, 1)
        }
        if (f.pos.y - h.groundAt(x, z, y) < 1.2 && emitN(dt * 30)) v.puff(x - fx * 0.4, h.groundAt(x, z, y), z - fz * 0.4, -fx * 2 + S(), -fz * 2 + S(), 0.2)
        this.trail(s, AIR, 0.09, [[0.7, 1.3], [-0.7, 0.6]], 0.6)
        break
      }
      case 'rush':
        this.trail(s, pal, 0.2, [[0.35, 1.35], [-0.35, 0.9], [0, 0.35]], 0.9)
        this.speed(f, x, y, z, pal, dt * 50)
        if (emitN(dt * 34)) v.puff(x - fx * 0.4 + S() * 0.3, y, z - fz * 0.4 + S() * 0.3, -fx * 2, -fz * 2, 0.26)
        if (emitN(dt * 24)) h.blobs.add(x + fx * 0.5 + S() * 0.3, y + 0.6 + R() * 0.8, z + fz * 0.5 + S() * 0.3, { pal, r0: 0.18, r1: 0.06, life: 0.25, vx: f.vel.x * 0.3, vy: 0.6, vz: f.vel.z * 0.3, drag: 3, stretch: 0.8 })
        h.cards.ring.now(x + fx * 0.9, y + 1, z + fz * 0.9, 1.5, 1.5, MODE.FLAT, fx, 0.01, fz, 0, 0.35 + 0.2 * Math.sin(h.time * 30), s.seed, pal.core, pal.edge, 0.5, 0.6)
        break
      case 'blinkstep':
        this.trail(s, pal, 0.34, [[0, 0.9], [0.3, 1.4], [-0.3, 0.45]], 0.9)
        this.speed(f, x, y, z, pal, dt * 160)
        break
      case 'skyflight':
        h.funnels.now(FUNNEL.AURA, x, y - 0.1, z, 0.75, 2.3, pal, s.seed + 5, 0.75, 0.3, 0, 0.1)
        this.trail(s, pal, 0.15, [[0.3, 0.9], [-0.3, 0.9], [0, 0.3]], 0.85)
        this.speed(f, x, y, z, pal, dt * 40)
        break
      case 'pound':
        this.trail(s, pal, 0.22, [[0.2, 0.9], [-0.2, 1.2]], 0.8)
        break
      case 'slide':
        if (hs > 4 && emitN(dt * 40)) v.puff(x + S() * 0.25, y, z + S() * 0.25, -f.vel.x * 0.12 + S(), -f.vel.z * 0.12 + S(), 0.2)
        if (hs > 6) this.trail(s, AIR, 0.035, [[0.3, 0.25]], 0.5)
        break
      case 'ground':
        // one puff per step, a few speed lines in a sprint
        if (hs > 6 && s.dist > 1.5) {
          s.dist = 0
          const side = R() < 0.5 ? 0.15 : -0.15
          v.puff(x + fz * side, y, z - fx * side, -f.vel.x * 0.1, -f.vel.z * 0.1, 0.13)
          if (hs > 10) v.puff(x - fz * side, y, z + fx * side, -f.vel.x * 0.1 + S(), -f.vel.z * 0.1 + S(), 0.17)
        }
        if (hs > 10.5) this.speed(f, x, y, z, AIR, dt * 10)
        break
      default:
        break
    }
    // supers that rise and fall draw the whole flight
    const mv = f.act === ACT.CAST && f.castI >= 0 ? abilityOf(f, f.cast - 1) : undefined
    const mp = mv?.do[f.castI]
    const flown = mv !== undefined && mp !== undefined && (mp.kind === 'dash' || (mp.kind === 'blast' && mp.onLand === true && !f.grounded)) && this.sup.flight(world, f, mv, mp.kind === 'dash', x, y, z, fx, fz, moved, dt)
    if (flown) return
    // METEOR SLAM: the hero falls inside a burning shell of rock
    if (f.act === ACT.CAST && f.castI >= 0) {
      const pt = abilityOf(f, f.cast - 1)?.do[f.castI]
      if (pt?.kind === 'blast' && pt.onLand && !f.grounded) {
        if (pal.kind === 'earth') for (let k = 0; k < 10; k++) {
          const a = k * 2.4 + h.time * 3, e = -0.55 + (k / 9) * 1.3, d = Math.sqrt(1 - Math.min(0.95, e * e)) * 0.95, c = rockColor(k)
          h.solid[k % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * d, y + 0.75 + e * 0.95, z + Math.sin(a) * d, a, k, a * 0.5, 0.5, 0.46, 0.5, c[0], c[1], c[2])
        }
        for (let k = 0; k < 5; k++) h.blobs.now(x + Math.cos(k * 1.257) * 0.5, y + 1.3 + (k % 2) * 0.4, z + Math.sin(k * 1.257) * 0.5, 0.62, FIRE, s.seed + k, 0.5, 1.8, 0.1, 0, 1, 0, 1.6, 0.1, 0.15)
        for (let k = Math.round(Math.min(9, moved / 0.25)); k > 0; k--) h.blobs.add(x + S() * 0.5, y + 1 + R() * moved, z + S() * 0.5, { pal: FIRE, r0: 0.5, r1: 0.25, life: 0.35 + R() * 0.2, vy: 1.5, vx: S(), vz: S(), stretch: 0.8, hold: 0.2 })
        h.light(x, y + 1, z, FIRE.light, 90, 14)
      }
    }
    // dash strikes of the kits
    if (f.act === ACT.CAST && f.castI >= 0) {
      const ab = abilityOf(f, f.cast - 1)
      const pt = ab?.do[f.castI]
      if (pt?.kind === 'dash') {
        const cp = this.castPal(f)
        const back = pt.back ? 1 : -1
        this.trail(s, cp, 0.26, [[0, 0.95], [0.3, 1.35], [-0.3, 0.55]], 0.95)
        for (let k = Math.round(Math.min(8, moved / 0.22) * (0.5 + h.amount * 0.5)); k > 0; k--) {
          const u = R() * moved
          h.blobs.add(x + f.cdx * back * u + S() * 0.2, y + 0.5 + R() * 0.8, z + f.cdz * back * u + S() * 0.2, { pal: cp.kind === 'earth' ? DIRT : cp.kind === 'air' ? STEAM : cp, lit: cp.kind === 'earth' || cp.kind === 'air' ? 1 : 0, r0: 0.24, r1: 0.12, life: 0.26 + R() * 0.2, vx: f.cdx * back * 3 + S(), vy: 0.6 + R(), vz: f.cdz * back * 3 + S(), drag: 2.5, stretch: 0.6, heat: 0.08 })
        }
        if (cp.kind === 'fire' && pt.back) for (const hand of [-0.34, 0.34]) {
          // two jets from the palms, pushed forward while the body flies back
          const px = x + fz * hand + fx * 0.45, pz = z - fx * hand + fz * 0.45
          for (let k = 0; k < 7; k++) h.blobs.now(px + fx * k * 0.34, y + 1.15 - k * 0.05, pz + fz * k * 0.34, 0.2 + k * 0.055, FIRE, s.seed + k + hand, 0.45, 1.9, 0.26 - k * 0.05, fx, -0.1, fz, 0.7, k * 0.06, k > 4 ? 0.15 : 0)
          for (let k = Math.round(5 * h.amount); k > 0; k--) h.blobs.add(px + fx * 2, y + 0.9, pz + fz * 2, { pal: FIRE, r0: 0.34, r1: 0.5, life: 0.35 + R() * 0.25, vx: fx * (7 + R() * 5) + S() * 1.5, vy: S(), vz: fz * (7 + R() * 5) + S() * 1.5, drag: 3, g: -2, stretch: 0.5, hold: 0.25 })
          h.cards.star.now(px, y + 1.15, pz, 1.3, 1.3, MODE.FACE, 0, 1, 0, h.time * 20, 0.2, s.seed + hand, FIRE.core, FIRE.edge, 0.6, 0.9)
        }
        if (cp.kind === 'lightning' || ab?.anim?.includes('chidori')) v.pieces(x, y + 0.9, z, 0.2, BY_ELEM[5]!)
        h.light(x, y + 0.9, z, cp.light, 34, 9)
        if (cp.kind === 'air' && !pt.back) {
          // SKY PIERCER: a drill of wind with the hero inside
          for (let q = 0; q < 5; q++) {
            for (let i = 0; i < 14; i++) {
              const u = i / 13, b = h.time * 26 + q * 1.257 + u * 7, w = 1.15 * (1 - u) ** 0.8 + 0.03
              LINE[i * 3] = x + f.cdx * (u * 3.4 - 1.5) + f.cdz * Math.cos(b) * w
              LINE[i * 3 + 1] = y + 0.95 + Math.sin(b) * w
              LINE[i * 3 + 2] = z + f.cdz * (u * 3.4 - 1.5) - f.cdx * Math.cos(b) * w
            }
            h.strips.lineNow(LINE, 14, 0.22, AIR, s.seed + q, 6, 0.2)
          }
          for (let q = 0; q < 3; q++) h.cards.ring.now(x + f.cdx * (q * 0.8 - 0.6), y + 0.95, z + f.cdz * (q * 0.8 - 0.6), 3 - q * 0.8, 3 - q * 0.8, MODE.FLAT, f.cdx, 0.001, f.cdz, h.time * 12, 0.45, s.seed + q, AIR.core, AIR.edge, 0.3, 0.8)
          this.speed(f, x, y, z, AIR, dt * 120)
        }
        if (cp.kind === 'air' && pt.back) {
          // FEATHER STEP: white feathers stay where the body was
          for (let q = emitN(dt * 130 * h.amount); q > 0; q--) h.cards.leaf.add(x + S() * 0.45, y + 0.2 + R() * 1.5, z + S() * 0.45, { life: 0.9 + R() * 0.7, w0: 0.13 + R() * 0.08, w1: 0.12, h0: 0.36, h1: 0.34, a: [0.96, 1, 1.04], b: [0.62, 0.8, 0.9], add: 0, rot: R() * 6, spin: S() * 5, vx: S() * 1.6, vy: 0.6 + R(), vz: S() * 1.6, drag: 1.4, g: 1.1, flutter: 3.2 })
          if (moved > 0.12) h.cards.glow.add(x, y + 0.95, z, { life: 0.35, w0: 0.75, w1: 0.6, h0: 2.1, h1: 2, a: AIR.mid, b: AIR.edge, alpha: 0.7 })
        }
        if (cp.kind === 'earth' && (pt.lift ?? 0) > 0) for (let k = 0; k < 5; k++) {
          const a = h.time * 6 + k * 1.257
          h.solid.rock0.now(x + Math.cos(a) * 1.05, y + 0.6 + Math.sin(a * 1.7) * 0.35, z + Math.sin(a) * 1.05, a, a * 1.3, 0, 0.24, 0.24, 0.24, 0.47, 0.38, 0.29)
        }
      } else if (pt?.kind === 'flurry') {
        const t = f.aimV > 0 ? world.fighters[f.aimV - 1] : undefined
        if (this.castPal(f).kind === 'air' && t && t.respawnT <= 0 && Math.hypot(t.pos.x - x, t.pos.z - z) < 7) {
          // HUNDRED CUTS: arcs of wind cross over the enemy from every side
          const tx = t.pos.x, ty = t.pos.y + 1, tz = t.pos.z
          for (let k = emitN(dt * 26); k > 0; k--) {
            const a = R() * 6.283, tilt = S() * 1.2, w = 1.5 + R() * 1.0, off = S() * 0.35, bow = 0.5 + R() * 0.5
            const ux = Math.cos(a) * Math.cos(tilt), uy = Math.sin(tilt), uz = Math.sin(a) * Math.cos(tilt)
            const nx = -Math.sin(a), nz = Math.cos(a)
            const at = (u: number, o: THREE.Vector3): void => {
              const c = u * 2 - 1, d = (1 - c * c) * bow
              o.set(tx + ux * c * w + nx * d, ty + uy * c * w + off + d * 0.3, tz + uz * c * w + nz * d)
            }
            h.strips.slash(at, CUT.set(tx, ty, tz), h.view, 0.3 + R() * 0.16, AIR, 6, 0.24, 0.07, 0.3)
            v.hit(tx + S() * 0.4, ty + S() * 0.5, tz + S() * 0.4, 0.22, AIR, ux, uy, uz)
          }
          if (emitN(dt * 16)) v.swirl(tx, ty - 0.4 + R(), tz, 1.1 + R() * 0.7, AIR, 0.3, true, 0.08)
          h.light(tx, ty, tz, AIR.light, 26, 7)
        }
        for (let k = emitN(dt * 42); k > 0; k--) {
          const cp = this.castPal(f), rg = pt.range * (0.7 + R() * 0.4), sx = S() * 0.5, sy = 0.8 + R() * 0.9
          h.cards.streak.add(x + fx * rg * 0.55 + fz * sx, y + sy, z + fz * rg * 0.55 - fx * sx, { life: 0.12, w0: 0.24, w1: 0.08, h0: rg, h1: rg * 1.1, a: cp.core, b: cp.edge, mode: MODE.ALONG, ax: fx, ay: S() * 0.1, az: fz, add: 0.35 })
          if (k === 1) h.cards.star.add(x + fx * rg + fz * sx, y + sy, z + fz * rg - fx * sx, { life: 0.08, w0: 0.5, w1: 0.9, a: [1.6, 1.6, 1.6], b: cp.mid, rot: R() * 6, add: 0.2 })
        }
      }
    }
  }

  /** Thin lines that stream past the body. */
  private speed(f: Fighter, x: number, y: number, z: number, pal: Pal, n: number): void {
    const l = Math.hypot(f.vel.x, f.vel.y, f.vel.z) || 1
    const ax = f.vel.x / l, ay = f.vel.y / l, az = f.vel.z / l
    for (let k = emitN(n * this.h.amount); k > 0; k--) this.h.cards.streak.add(x + S() * 0.75, y + 0.2 + R() * 1.5, z + S() * 0.75, { life: 0.16 + R() * 0.08, w0: 0.03, w1: 0.01, h0: 0.9 + l * 0.04, h1: 0.4, a: pal.core, b: pal.mid, mode: MODE.ALONG, ax, ay, az, vx: -f.vel.x * 0.1, vz: -f.vel.z * 0.1, add: 0.5, alpha: 0.7 })
  }

  // --- charge and cast ----------------------------------------------------------------------------------
  /** Bits of the element fly into a point. */
  private gather(x: number, y: number, z: number, pal: Pal, r: number, n: number): void {
    for (let k = emitN(n * this.h.amount); k > 0; k--) {
      const a = R() * 6.283, e = S(), c = Math.sqrt(1 - e * e)
      const dx = Math.cos(a) * c, dy = e, dz = Math.sin(a) * c, t = 0.24 + R() * 0.16
      this.h.cards.streak.add(x + dx * r, y + dy * r, z + dz * r, { life: t, w0: 0.05, w1: 0.02, h0: 0.25 * r, h1: 0.5 * r, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: -dx, ay: -dy, az: -dz, vx: (-dx * r) / t, vy: (-dy * r) / t, vz: (-dz * r) / t })
    }
  }

  private charge(f: Fighter, s: St, pal: Pal, k: number, x: number, y: number, z: number, dt: number): void {
    const h = this.h, v = this.v, t = h.time
    // three steps, each with its own pop: spark, ball, storm
    const step = k >= 1 ? 3 : k > 0.5 ? 2 : k > 0.15 ? 1 : 0
    if (step > s.chStep) {
      h.cards.ring.add(x, y, z, { life: 0.26, w0: 2.4 + step, w1: 0.3, a: pal.core, b: pal.edge, add: 0.5 })
      h.cards.star.add(x, y, z, { life: 0.13, w0: 0.9 * step, w1: 1.5 * step, a: [1.6, 1.6, 1.6], b: pal.edge, rot: R() * 6, add: 0.2 })
      v.groundRing(f.pos.x, f.pos.y, f.pos.z, 1 + step * 0.7, pal, 0.35)
      if (step === 3) {
        v.shell(x, y, z, 1.3, pal, 0.3)
        v.pieces(x, y, z, 0.7, pal)
        v.dust(f.pos.x, f.pos.y, f.pos.z, 0.9)
        h.flash(x, y, z, pal.light, 90, 11, 0.3)
      }
    }
    s.chStep = step
    const r = 0.1 + step * 0.085 + k * 0.08 + Math.sin(t * 26) * 0.012 * step
    this.gather(x, y, z, pal, 1 + k * 1.1, dt * (30 + k * 55))
    this.projBody(pal, x, y, z, r, s.seed, 0, 0, 0, t)
    // one bright band turns around the hand for each step
    for (let i = 0; i < step; i++) {
      for (let q = 0; q < 10; q++) {
        const a = t * (9 + i * 2) + i * 2.1 + q * 0.32, d = r * (1.9 + i * 0.55)
        LINE[q * 3] = x + Math.cos(a) * d
        LINE[q * 3 + 1] = y + Math.sin(a + i * 1.3) * d * 0.75
        LINE[q * 3 + 2] = z + Math.sin(a) * d
      }
      h.strips.lineNow(LINE, 10, 0.045 + step * 0.012, pal, s.seed + i, pal.kind === 'water' ? 2 : 1, 0.4)
    }
    if (step >= 2) h.funnels.now(FUNNEL.AURA, f.pos.x, f.pos.y - 0.03, f.pos.z, 0.8, 1.5 + k, pal.kind === 'earth' ? DUST : pal, s.seed + 6, k * 0.6, 0.3, 0, 0.05)
    h.light(x, y, z, pal.light, 10 + step * 14, 7)
    if (f.grounded && emitN(dt * (6 + k * 20))) v.puff(f.pos.x + S() * 0.8, f.pos.y, f.pos.z + S() * 0.8, S(), S(), 0.14)
    if (f.grounded && step >= 2 && emitN(dt * 12)) v.pebbles(f.pos.x + S(), f.pos.y, f.pos.z + S(), 1, 2, 0.07)
  }

  private casting(world: World, f: Fighter, s: St, x: number, y: number, z: number, fx: number, fz: number, dt: number): void {
    const ab = abilityOf(f, f.cast - 1)
    if (ab?.do.some(q => q.kind === 'buff' && q.heal) && this.castPal(f).kind === 'fire') {
      // REBIRTH: the wings of a phoenix, and light that heals
      if (f.castT <= 2) this.power(x, y, z, GOLD, 1)
      this.def.wings(f.id, 1.1)
    }
    if (ab && f.castI >= 0) this.sup.release(f, ab)
    if (!ab || f.castI !== -1) return
    if (f.cast === 3) {
      const u0 = clamp01((f.castT - f.castK) / Math.max(1, (ab.windup ?? 0.1) * 60))
      if (this.sup.windup(world, f, ab, u0, x, y, z, fx, fz, dt)) return
    }
    const h = this.h
    const pal = this.castPal(f)
    const wind = Math.max(1, (ab.windup ?? 0.1) * 60)
    const first = ab.do[0]
    const held = first?.kind === 'beam' && first.charge ? clamp01(f.castK / (first.charge * 60)) : 0
    const u = clamp01((f.castT - f.castK) / wind)
    if (f.cast === 3 || f.cast === 4) {
      // the super: power is pulled in from everywhere around
      h.funnels.now(FUNNEL.AURA, x, y - 0.03, z, 0.95, 3.1, pal.kind === 'earth' ? GOLD : pal, s.seed + 2, 0.4 + u * 0.6, 0.3, 0, 0.08)
      this.gather(x, y + 1, z, pal, 3, dt * 60)
      h.light(x, y + 2.6, z, pal.light, 8 + u * 14, 11)
      if (emitN(dt * 14)) this.v.pebbles(x + S() * 1.2, y, z + S() * 1.2, 1, 2.2, 0.06)
      if (emitN(dt * 5)) this.v.groundRing(x, y, z, 1.6 + u * 2, pal, 0.4)
      if (pal.kind === 'earth') for (let k = 0; k < 12; k++) {
        // boulders tear out of the floor and circle up
        const a = h.time * (1.5 + u * 3) + k * 0.524, d = 2.4 - u * 1.1, c = rockColor(k), e = (0.2 + (k % 4) * 0.08) * Math.min(1, u * 4)
        h.solid[k % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * d, y + u * (0.5 + (k % 3) * 0.7) + 0.1, z + Math.sin(a) * d, a, a * 1.3, k, e, e, e, c[0], c[1], c[2])
      }
      if (pal.kind === 'air') {
        h.funnels.now(FUNNEL.TORNADO, x, y, z, 1.5 + u, 3.4, CLEAR, s.seed, 0.3 + u * 0.35, 1.2, 1.4, 0.1, 0)
        if (emitN(dt * 24)) this.v.swirl(x, y + R() * 2, z, 1.2 + u * 1.6, AIR, 0.35, true, 0.08)
      }
      if (first?.kind === 'projectile' && (first.shape ?? 'orb') === 'orb') {
        // the ball grows over the head, then drops into the throw
        const r = Math.max(0.5, first.radius) * (0.12 + 0.88 * u) * 0.95
        const down = clamp01((u - 0.86) / 0.14)
        this.ball(x + fx * lerp(0.1, 0.9, down), y + lerp(2.5 + r, 1.1 + r * 0.2, down * down), z + fz * lerp(0.1, 0.9, down), r, pal, s.seed, 0, 1, 0, dt, false)
      }
      if (pal.kind === 'water') this.waterCoil(x, y, z, u, s.seed)
    } else {
      if (this.build.draw(world, f, ab, u, x, y, z, fx, fz, dt)) return
      this.gather(x + fx * 0.6, y + 1.2, z + fz * 0.6, pal, 1.1, dt * 34)
      if (held > 0 || first?.kind === 'beam') this.projBody(pal, x + fx * 0.8, y + 1.15, z + fz * 0.8, 0.12 + held * 0.24, s.seed, 0, 0, 0, h.time)
      if (pal.kind === 'water') this.waterCoil(x, y, z, u * 0.6, s.seed)
    }
  }

  /** Two bands of water that climb around the body. */
  private waterCoil(x: number, y: number, z: number, u: number, seed: number): void {
    const t = this.h.time * 5
    for (let b = 0; b < 2; b++) this.h.tubes.now((q, o) => {
      const a = q * 7.5 + t + b * 3.14 + seed
      const r = 0.85 - q * 0.2 + Math.sin(q * 9 + t) * 0.04
      o.set(x + Math.cos(a) * r, y + 0.05 + q * 2 * Math.min(1, u * 1.6), z + Math.sin(a) * r)
    }, q => 0.075 * Math.sin(Math.min(1, q * 1.02) * 3.1416) ** 0.6 + 0.004, WATER.mid)
  }

  // --- shots ---------------------------------------------------------------------------------------------
  /** A small thrown thing in the fighter's element. */
  private projBody(pal: Pal, x: number, y: number, z: number, r: number, seed: number, dx: number, dy: number, dz: number, t: number): void {
    const h = this.h
    const fly = dx !== 0 || dy !== 0 || dz !== 0
    switch (pal.kind) {
      case 'fire':
        h.blobs.now(x, y, z, r, FIRE, seed, 0.4, 1.3, 0.22, -dx, fly ? -dy : 1, -dz, fly ? 1.1 : 0.5)
        h.blobs.now(x - dx * r * 0.5, y - dy * r * 0.5, z - dz * r * 0.5, r * 1.12, FIRE, seed + 3, 0.55, 1.5, -0.12, -dx, fly ? -dy : 1, -dz, fly ? 1.7 : 0.7, 0.2, 0.42)
        break
      case 'water':
        // ice lances that turn around each other
        if (fly) for (let k = 0; k < 3; k++) {
          const a = t * 9 + k * 2.094, o = r * 0.62
          const ux = -dz, uz = dx
          h.solid.crystal0.along(x + ux * Math.cos(a) * o - dx * r * 1.4, y + Math.sin(a) * o, z + uz * Math.cos(a) * o - dz * r * 1.4, dx, dy, dz, a, r * 2.4, r * 3.6, r * 2.4, 1, 1, 1)
        } else {
          h.blobs.now(x, y, z, r * 0.85, WATER, seed, 0.22, 0.8, 0.05)
          for (let k = 0; k < 5; k++) {
            const a = t * 3 + k * 1.257
            h.solid.crystal1.along(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, z + Math.sin(a + 1) * r * 0.5, Math.cos(a), Math.sin(a), 0.3, a, r * 1.4, r * 1.5, r * 1.4, 1, 1, 1)
          }
        }
        break
      case 'earth':
        h.solid.rock0.now(x, y, z, t * 5, seed, t * 3.1, r * 1.12, r * 1.12, r * 1.12, 0.5, 0.41, 0.31)
        for (let k = 0; k < 4; k++) {
          const a = t * 6 + k * 1.57 + seed
          h.solid.rock1.now(x + Math.cos(a) * r * 1.7 - dx * r, y + Math.sin(a * 1.2) * r * 0.8, z + Math.sin(a) * r * 1.7 - dz * r, a, a * 1.4, 0, r * 0.32, r * 0.32, r * 0.32, 0.42, 0.33, 0.26)
        }
        break
      case 'air':
        h.shells.now(SHELL.WIND, x, y, z, r * 1.45, AIR, 1, 0, seed)
        h.shells.now(SHELL.WIND, x, y, z, r * 0.95, AIR, 0.9, 0, seed + 2.2)
        if (fly) for (let k = 0; k < 2; k++) {
          const s = r * (1.7 - k * 0.45)
          h.energy.crescent.along(x - dx * k * r, y, z - dz * k * r, dx, dy, dz, k * 1.57 + t * 6, s, s, s, 0.62, 0.92, 1)
        }
        break
      case 'lightning':
        // a ball of current: a white heart, arcs that never rest
        h.blobs.now(x, y, z, r * 0.8, pal, seed, 0.2, 2.2, 0.3, -dx, fly ? -dy : 1, -dz, fly ? 0.4 : 0)
        h.cards.star.now(x, y, z, r * 5.4, r * 5.4, MODE.FACE, 0, 1, 0, Math.floor(t * 20) * 1.7, 0.2, seed, pal.core, pal.edge, 0.9, 0.9)
        h.cards.glow.now(x, y, z, r * 5, r * 5, MODE.FACE, 0, 1, 0, 0, 0.1, seed, pal.mid, pal.edge, 1, 0.5)
        if (R() < 0.45) this.v.bolt(x, y, z, x + S() * r * 3.4 - dx * r * 2, y + S() * r * 3.4, z + S() * r * 3.4 - dz * r * 2, pal, 0.02 + r * 0.05, 0.06)
        break
      case 'shadow': {
        // a black crescent that turns, with a rose edge and a tail of smoke
        h.blobs.now(x, y, z, r * 0.72, pal, seed, 0.45, 1.5, -0.25, -dx, fly ? -dy : 1, -dz, fly ? 1.1 : 0.3)
        const s = r * 2.1
        for (let k = 0; k < 2; k++) h.energy.crescent.along(x, y, z, fly ? dx : 0, fly ? dy : 1, fly ? dz : 0, t * 11 + k * Math.PI, s, s, s, 1.5, 0.5, 1.1)
        h.cards.ring.now(x, y, z, r * 3, r * 3, MODE.FACE, 0, 1, 0, -t * 5, 0.35, seed, pal.core, pal.mid, 0.5, 0.8)
        if (fly && R() < 0.5) h.blobs.add(x - dx * r, y - dy * r, z - dz * r, { pal, r0: r * 0.6, r1: 0.03, life: 0.3, vx: S() * 0.6, vy: S() * 0.6, vz: S() * 0.6, amp: 0.5, flow: 1 })
        break
      }
      default:
        h.blobs.now(x, y, z, r, pal, seed, 0.18, 1.1, 0.2, -dx, fly ? -dy : 1, -dz, fly ? 0.5 : 0)
        h.cards.glow.now(x, y, z, r * 5, r * 5, MODE.FACE, 0, 1, 0, 0, 0.1, seed, pal.mid, pal.edge, 1, 0.55)
        h.cards.ring.now(x, y, z, r * 3.2, r * 3.2, MODE.FLAT, Math.sin(t * 5), 0.8, Math.cos(t * 5), 0, 0.5, seed, pal.core, pal.edge, 0.7, 0.8)
    }
  }

  /** The big ball of a super: a boiling sun for fire, a storm of energy for the rest. */
  private ball(x: number, y: number, z: number, r: number, pal: Pal, seed: number, dx: number, dy: number, dz: number, dt: number, fly: boolean): void {
    const h = this.h, t = h.time
    if (pal.kind === 'fire' || pal.kind === 'energy' || pal.kind === 'lightning') {
      h.suns.now(x, y, z, r, pal, seed)
      h.cards.glow.now(x, y, z, r * 5.4, r * 5.4, MODE.FACE, 0, 1, 0, 0, 0.05, seed, pal.mid, pal.edge, 1, 0.6)
      // corona: rays that turn two ways behind the ball
      h.cards.star.now(x, y, z, r * 4.4, r * 4.4, MODE.FACE, 0, 1, 0, t * 0.7, 0.3, seed, pal.mid, pal.edge, 0.75, 0.65)
      h.cards.star.now(x, y, z, r * 3.7, r * 3.7, MODE.FACE, 0, 1, 0, -t * 0.9 + 1, 0.3, seed + 4, pal.core, pal.mid, 0.75, 0.6)
      // flares that leap from the skin
      for (let k = 0; k < 9; k++) {
        const a = k * 0.698 + t * 0.6, e = Math.sin(k * 2.4 + t * 0.8), c = Math.sqrt(Math.max(0, 1 - e * e * 0.8))
        const ux = Math.cos(a) * c, uy = e * 0.9, uz = Math.sin(a) * c
        const pop = 0.5 + 0.5 * Math.sin(t * 3 + k * 1.9)
        h.blobs.now(x + ux * r * 0.94, y + uy * r * 0.94, z + uz * r * 0.94, r * (0.2 + pop * 0.12), pal, seed + k, 0.45, 1.2, 0.05, ux - dx, uy + 0.3 - dy, uz - dz, 0.6 + pop, 0.1, 0.1 + pop * 0.12)
      }
      for (const tilt of [0.35, -0.5]) h.cards.ring.now(x, y, z, r * 3.5, r * 3.5, MODE.FLAT, Math.sin(t * 0.8) * tilt, 1, tilt, 0, 0.62, seed + tilt, pal.core, pal.edge, 0.7, 0.75)
    } else this.projBody(pal, x, y, z, r, seed, fly ? dx : 0, fly ? dy : 0, fly ? dz : 0, t)
    if (pal.kind === 'fire') this.v.embers(x, y, z, dt * 40, 1.5, r * 2)
    h.light(x, y, z, pal.light, 40 + r * 60, 10 + r * 5)
  }

  private seen(map: Map<number, Seen>, id: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, pal: Pal, r: number, boom: boolean): Seen {
    let s = map.get(id)
    if (!s) map.set(id, (s = { x, y, z, pal, r, boom, hist: new Float32Array(12 * 3), n: 0, dx, dy, dz, shape: '', mx: x, my: y, mz: z }))
    s.x = x
    s.y = y
    s.z = z
    s.dx = dx
    s.dy = dy
    s.dz = dz
    if (s.n >= 12) s.hist.copyWithin(0, 3)
    else s.n++
    s.hist.set([x, y, z], (s.n - 1) * 3)
    return s
  }

  private drawShots(world: World, dt: number): void {
    const h = this.h, v = this.v, t = h.time
    for (const sh of world.shots) {
      const known = this.shots.get(sh.id)
      const pal = known?.pal ?? this.shotPal(world, sh)
      const s = this.seen(this.shots, sh.id, sh.x, sh.y, sh.z, sh.dx, sh.dy, sh.dz, pal, sh.r, sh.explode > 0)
      const { x, y, z, dx, dy, dz } = sh
      const r = Math.max(0.24, sh.r)
      const c = pal.edge
      const shape = SHAPES[sh.shape]
      s.key ??= this.sup.shotKey(sh, shape ?? '')
      if (s.key && this.sup.shot(sh, shape ?? '', Math.hypot(x - s.mx, y - s.my, z - s.mz), (world.tick - sh.born) / 60, dt)) {
        s.shape = shape ?? ''
        s.mx = x
        s.my = y
        s.mz = z
        continue
      }
      if (this.special.draw(sh, shape ?? '', pal, Math.hypot(x - s.mx, y - s.my, z - s.mz), world.tick, dt)) {
        s.shape = shape ?? ''
        s.mx = x
        s.my = y
        s.mz = z
        continue
      }
      if (shape === 'orb') {
        if (r > 0.95) this.ball(x, y, z, r, pal, sh.id, dx, dy, dz, dt, true)
        else this.projBody(pal, x, y, z, r, sh.id, dx, dy, dz, t)
      } else if (shape === 'crescent') {
        const k = r * 2.1
        h.energy.crescent.along(x, y, z, dx, dy, dz, 1.57, k, k, k * 1.4, c[0], c[1], c[2])
        h.energy.crescent.along(x - dx * k * 0.45, y - dy * k * 0.45, z - dz * k * 0.45, dx, dy, dz, 1.57, k * 0.8, k * 0.8, k, pal.mid[0], pal.mid[1], pal.mid[2])
      } else if (shape === 'spear' || shape === 'arrow') {
        h.energy.spear.along(x, y, z, dx, dy, dz, t * 8, r * 1.6, r * (shape === 'arrow' ? 2.4 : 1.8), r * 1.6, c[0], c[1], c[2])
        h.cards.ring.now(x - dx * r, y - dy * r, z - dz * r, r * 3, r * 3, MODE.FLAT, dx, dy + 0.001, dz, 0, 0.4, sh.id, pal.core, pal.edge, 0.6, 0.8)
      } else if (shape === 'shuriken') {
        h.energy.star.now(x, y, z, 1.57, t * 22, 0, r * 2.2, r * 2.2, r * 2.2, c[0], c[1], c[2])
        h.cards.ring.now(x, y, z, r * 5, r * 5, MODE.FLAT, 0, 1, 0, t * 9, 0.45, sh.id, pal.core, pal.edge, 0.5, 0.9)
      } else if (shape === 'leaf') {
        for (let k = 0; k < 14; k++) {
          const a = t * 7 + k * 0.9 + sh.id, o = r * (0.7 + (k % 4) * 0.35), b = ((k * 0.37) % 1) * 1.8
          h.energy.leaf.now(x + Math.cos(a) * o - dx * b, y + Math.sin(a * 1.3) * o * 0.8 - dy * b, z + Math.sin(a) * o - dz * b, a, a * 1.7, a * 0.6, 0.13, 0.13, 0.13, c[0], c[1], c[2])
        }
      } else if (shape === 'giantfist') {
        const skin = heroDef(world.fighters[sh.owner]!.hero).look?.skin ?? 0xe8b48a
        const k = new THREE.Color(skin)
        const o = world.fighters[sh.owner]!
        h.tubes.now((u, q) => q.set(lerp(o.pos.x, x, u), lerp(o.pos.y + 1.2, y, u), lerp(o.pos.z, z, u)), u => lerp(0.1, r * 0.5, u * u), [k.r, k.g, k.b], TUBE.SKIN)
        h.tubes.now((u, q) => q.set(x + dx * r * (u * 2 - 0.9), y + dy * r * (u * 2 - 0.9), z + dz * r * (u * 2 - 0.9)), u => r * (0.25 + 0.8 * Math.sqrt(Math.max(0, 1 - (u * 2 - 1.05) ** 2))), [k.r, k.g, k.b], TUBE.SKIN)
        h.cards.ring.now(x + dx * r, y + dy * r, z + dz * r, r * 4, r * 4, MODE.FLAT, dx, dy + 0.001, dz, 0, 0.45, sh.id, pal.core, pal.edge, 0.4, 0.8)
      } else {
        h.energy.bolt.along(x, y, z, dx, dy, dz, t * 20, r * 1.6, r * 1.6, r * 1.6, c[0], c[1], c[2])
        if (emitN(dt * 40)) v.bolt(x, y, z, x + S() * 0.8, y + S() * 0.8, z + S() * 0.8, pal, 0.035, 0.1)
      }
      this.tail(s, pal, r, dt)
    }
    for (const [id, s] of this.shots) {
      if (world.shots.some(q => q.id === id)) continue
      if ((s.key && this.sup.shotEnd(s.key, s.x, s.y, s.z)) || this.special.end(s.shape, s.x, s.y, s.z, s.pal)) {
        this.shots.delete(id)
        continue
      }
      if (!s.boom) v.hit(s.x, s.y, s.z, 0.25, s.pal, -s.dx, 0.2, -s.dz)
      this.shots.delete(id)
    }
  }

  /** What a flying thing leaves behind. */
  private tail(s: Seen, pal: Pal, r: number, dt: number): void {
    const h = this.h, v = this.v
    const { x, y, z, dx, dy, dz } = s
    h.light(x, y, z, pal.light, 14 + r * 30, 6 + r * 4)
    if (pal.kind === 'fire') {
      for (let k = emitN(dt * (70 + r * 30) * h.amount); k > 0; k--) h.blobs.add(x - dx * r * 0.7 + S() * r * 0.4, y - dy * r * 0.7 + S() * r * 0.4, z - dz * r * 0.7 + S() * r * 0.4, { pal, r0: r * 0.55, r1: r * 0.24, life: 0.26 + R() * 0.24, vx: dx * 5 + S() * 1.2, vy: dy * 5 + 0.8 + S(), vz: dz * 5 + S() * 1.2, drag: 2, g: -1.5, stretch: 0.5, heat: 0.06, hold: 0.25 })
      v.embers(x, y, z, dt * 24, 1.4)
    } else if (pal.kind === 'earth') {
      if (emitN(dt * 40)) h.blobs.add(x - dx * r, y + S() * 0.15, z - dz * r, { pal: DUST, lit: 1, r0: r * 0.35, r1: r * 0.85, life: 0.45, vx: S() * 0.5, vy: 0.2, vz: S() * 0.5, amp: 0.4, flow: 0.1, hold: 0.15 })
      if (emitN(dt * 16)) v.pebbles(x, y, z, 1, 1.5, 0.06, h.groundAt(x, z, y - 1.2))
    } else if (pal.kind === 'water') {
      if (s.n > 2) h.strips.lineNow(s.hist, s.n, r * 0.45, pal, s.r + 1, 2, 0.25, 0.8)
      if (emitN(dt * 40)) h.cards.dot.add(x + S() * 0.2, y + S() * 0.2, z + S() * 0.2, { life: 0.5, w0: 0.08, w1: 0.02, a: ICE.core, b: ICE.mid, vx: S(), vy: S(), vz: S(), g: 3 })
      if (emitN(dt * 14)) v.steam(x - dx, y - 0.1, z - dz, 0.24)
    } else if (pal.kind === 'air') {
      if (emitN(dt * 30)) v.swirl(x - dx * 0.5, y, z - dz * 0.5, r * (1 + R()), AIR, 0.3)
      if (emitN(dt * 8)) v.leaves(x, y, z, 1, 2)
      if (s.n > 2) h.strips.lineNow(s.hist, s.n, r * 0.4, pal, s.r + 2, 1, 0.3, 0.6)
    } else {
      if (s.n > 2) h.strips.lineNow(s.hist, s.n, r * 0.8, pal, s.r + 3, 1, 0.55, 0.9)
      if (emitN(dt * 50 * h.amount)) h.cards.dot.add(x + S() * r, y + S() * r, z + S() * r, { life: 0.35, w0: 0.1 + r * 0.1, w1: 0.02, a: pal.core, b: pal.edge, vx: S() * 1.5, vy: S() * 1.5, vz: S() * 1.5 })
      if (pal.kind === 'lightning' && emitN(dt * 26)) v.bolt(x, y, z, x + S() * 0.9, y + S() * 0.9, z + S() * 0.9, pal, 0.035, 0.1)
    }
  }

  private drawProjs(world: World, dt: number): void {
    for (const p of world.projs) {
      const pal = this.projs.get(p.id)?.pal ?? this.palOf(world.fighters[p.owner]!)
      const r = 0.32 + p.charge * 0.34
      const s = this.seen(this.projs, p.id, p.x, p.y, p.z, p.dx, p.dy, p.dz, pal, r, false)
      this.projBody(pal, p.x, p.y, p.z, r, p.id * 1.3, p.dx, p.dy, p.dz, this.h.time)
      this.tail(s, pal, r, dt)
    }
    for (const [id, s] of this.projs) {
      if (world.projs.some(q => q.id === id)) continue
      const k = (s.r - 0.32) / 0.34
      this.v.blast(s.x, s.y, s.z, 1 + k * 1.3, s.pal)
      this.v.hit(s.x, s.y, s.z, 0.35 + k * 0.5, s.pal, -s.dx * 0.5, 0.3, -s.dz * 0.5)
      this.projs.delete(id)
    }
  }

  // --- zones ------------------------------------------------------------------------------------------------
  private drawZones(world: World, dt: number): void {
    const h = this.h, v = this.v, t = h.time
    for (const z of world.zones) {
      let s = this.zones.get(z)
      if (!s) this.zones.set(z, (s = { seed: R() * 9, t: 0 }))
      s.t += dt
      const left = (z.left * z.every) / 60
      const grow = Math.min(1, s.t / 0.35), end = clamp01(1 - left / 0.45)
      const k = backOut(grow)
      const g = h.groundAt(z.x, z.z, z.y - 0.9)
      const owner = world.fighters[z.owner]
      const pal = BY_ELEM[z.elem] ?? (z.burn > 0 ? FIRE : owner ? this.castPal(owner) : energyPal(z.tint))
      if (this.sup.zone(z, owner && owner.cast > 0 ? abilityOf(owner, owner.cast - 1)?.name : undefined, g, left)) continue
      if (pal.kind === 'air') this.tornado(z, s.seed, g, k, end, dt)
      else if (pal.kind === 'water') this.kraken(z, s.seed, g, k, end, dt)
      else if (pal.kind === 'lightning') this.tesla(z, s.seed, g, k, end, dt, pal)
      else if (pal.kind === 'shadow') this.hole(z, s.seed, g, k, end, dt, pal)
      else if (pal.kind === 'earth') this.tomb(z, s, g, dt)
      else {
        // a column or a storm in the hero's colours
        const tall = z.shape === 1
        h.funnels.now(tall ? FUNNEL.COLUMN : FUNNEL.TORNADO, z.x, g, z.z, z.r * (tall ? 0.7 : 0.95) * k, tall ? 7 : z.r * 1.5, pal, s.seed, 0.95, 1.1, 1.4, 0.1, end)
        if (tall) h.funnels.now(FUNNEL.COLUMN, z.x, g, z.z, z.r * 0.4 * k, 9, pal, s.seed + 3, 1, 1.1, 1.4, 0, end)
        for (let i = emitN(dt * 60 * h.amount); i > 0; i--) {
          const a = R() * 6.283, d = z.r * Math.sqrt(R())
          if (pal.kind === 'fire') h.blobs.add(z.x + Math.cos(a) * d * 0.7, g + 0.2, z.z + Math.sin(a) * d * 0.7, { pal, r0: 0.3, r1: 0.16, life: 0.5, vy: 6 + R() * 4, vx: 0, vz: 0, stretch: 0.8, heat: 0.1 })
          else h.cards.streak.add(z.x + Math.cos(a) * d, g + R(), z.z + Math.sin(a) * d, { life: 0.35, w0: 0.07, w1: 0.02, h0: 0.9, h1: 1.6, a: pal.core, b: pal.edge, mode: MODE.ALONG, ay: 1, vy: 6 + R() * 5 })
        }
        h.light(z.x, g + 1.5, z.z, pal.light, 60 * (1 - end), z.r * 3)
      }
    }
    for (const z of this.zones.keys()) if (!world.zones.includes(z)) this.zones.delete(z)
    void v
    void t
    for (let i = this.columns.length - 1; i >= 0; i--) {
      const c = this.columns[i]!
      c.t += dt
      const u = c.t / c.life
      if (u >= 1) this.columns.splice(i, 1)
      else h.funnels.now(FUNNEL.COLUMN, c.x, c.y, c.z, c.r * (1 - u * u * 0.8), c.h * Math.min(1, u * 5), c.pal, c.seed, 0.95 * (1 - u * u), 1, 1, 0, 0)
    }
  }

  /** A cage of current: four balls stand in the air around the place, arcs jump between them, to the floor and to the middle. */
  private tesla(z: Zone, seed: number, g: number, k: number, end: number, dt: number, pal: Pal): void {
    const h = this.h, v = this.v, t = h.time, on = (1 - end) * k, r = z.r * 0.92 * k, n = z.r > 5 ? 6 : 4
    const at = (i: number): [number, number, number] => {
      const a = seed + (i / n) * 6.283 + t * 0.9
      return [z.x + Math.cos(a) * r, g + 1.5 + z.r * 0.12 + Math.sin(t * 3 + i * 2) * 0.25, z.z + Math.sin(a) * r]
    }
    for (let i = 0; i < n; i++) {
      const [x, y, q] = at(i), w = (0.26 + z.r * 0.025) * on
      h.cards.star.now(x, y, q, w * 7, w * 7, MODE.FACE, 0, 1, 0, Math.floor(t * 18 + i) * 1.7, 0.2, seed + i, pal.core, pal.edge, 0.8, 0.9)
      h.blobs.now(x, y, q, w, pal, seed + i, 0.2, 2, 0.3)
    }
    for (let i = emitN(dt * (22 + z.r * 5) * on); i > 0; i--) {
      const a = Math.floor(R() * n), [x0, y0, z0] = at(a), [x1, y1, z1] = at(a + 1)
      v.bolt(x0, y0, z0, x1, y1, z1, pal, 0.075 + z.r * 0.006, 0.09)
      const b = R() * 6.283, d = R() * r, gx = z.x + Math.cos(b) * d, gz = z.z + Math.sin(b) * d
      if (i % 2) v.bolt(x0, y0, z0, gx, h.groundAt(gx, gz, g) + 0.05, gz, pal, 0.05, 0.08)
    }
    // the sky joins in
    if (emitN(dt * (1.2 + z.r * 0.45) * on)) {
      const b = R() * 6.283, d = Math.sqrt(R()) * r, gx = z.x + Math.cos(b) * d, gz = z.z + Math.sin(b) * d, gy = h.groundAt(gx, gz, g)
      v.bolt(gx + S() * 3, gy + 17, gz + S() * 3, gx, gy, gz, pal, 0.2, 0.16)
      v.sparks(gx, gy + 0.2, gz, 10, 6, pal)
      h.decals.add(gx, gy, gz, { tile: TILE.SCORCH, r: 0.9, life: 5, color: [0.03, 0.02, 0.02], alpha: 0.8, glow: pal.edge, glowLife: 0.8 })
    }
    if (emitN(dt * 30 * on)) v.sparks(z.x + S() * r * 0.7, g + 0.1, z.z + S() * r * 0.7, 1, 4, pal)
    h.light(z.x, g + 1.8, z.z, pal.light, (50 + 50 * R()) * on, z.r * 3)
  }

  /** A hole in the light: a black ball with a burning rim, everything around it runs into it. */
  private hole(z: Zone, seed: number, g: number, k: number, end: number, dt: number, pal: Pal): void {
    const h = this.h, v = this.v, t = h.time, on = (1 - end) * k, big = z.r > 5
    const y = g + (big ? 3.4 + z.r * 0.18 : 1.5), r = (big ? 0.9 + z.r * 0.1 : 0.5 + z.r * 0.09) * (0.94 + 0.06 * Math.sin(t * 9)) * on
    if (r <= 0.02) return
    h.blobs.now(z.x, y, z.z, r, VOID, seed, 0.14, 0.6, 0)
    h.cards.glow.now(z.x - h.view.x * -r, y, z.z - h.view.z * -r, r * 5, r * 5, MODE.FACE, 0, 1, 0, 0, 0.1, seed, pal.mid, pal.edge, 0.9, 0.7)
    h.cards.ring.now(z.x, y, z.z, r * 2.5, r * 2.5, MODE.FACE, 0, 1, 0, t * 2, 0.2, seed, [2.2, 1.3, 1.1], [1.7, 0.4, 0.9], 0.8, 1)
    // the disc of light around it
    for (let q = 0; q < 3; q++) h.cards.ring.now(z.x, y, z.z, r * (3.6 + q * 1.1), r * (3.6 + q * 1.1), MODE.FLAT, 0.28 * Math.sin(seed), 1, 0.28 * Math.cos(seed), -t * (5 - q), 0.42 + q * 0.12, seed + q, pal.core, pal.mid, 0.6, 0.9 - q * 0.22)
    // arms that turn over the floor and climb into it
    for (let b = 0; b < (big ? 6 : 4); b++) {
      for (let i = 0; i < 16; i++) {
        const u = i / 15, a = seed + b * (6.283 / (big ? 6 : 4)) - t * 2.6 + u * 3.6, d = z.r * (1 - u) ** 1.25 + r * 0.5 * u
        ARM[i * 3] = z.x + Math.cos(a) * d
        ARM[i * 3 + 1] = g + 0.12 + (y - g) * u ** 2.4
        ARM[i * 3 + 2] = z.z + Math.sin(a) * d
      }
      h.strips.lineNow(ARM, 16, 0.16 + z.r * 0.03, pal, seed + b, 1, 0.3, 0.85 * on, 0.35)
    }
    for (let i = emitN(dt * (60 + z.r * 6) * on * h.amount); i > 0; i--) {
      const a = R() * 6.283, d = z.r * (0.6 + R() * 0.5), life = 0.32 + R() * 0.16, x = z.x + Math.cos(a) * d, q = z.z + Math.sin(a) * d, y0 = g + 0.1 + R() * 2.4
      h.cards.streak.add(x, y0, q, { life, w0: 0.07, w1: 0.02, h0: 0.5, h1: 1.5, a: pal.core, b: pal.mid, mode: MODE.ALONG, ax: z.x - x, ay: y - y0, az: z.z - q, vx: (z.x - x) / life, vy: (y - y0) / life, vz: (z.z - q) / life, add: 0.5 })
    }
    if (emitN(dt * 12 * on)) v.pebbles(z.x + S() * z.r * 0.6, g, z.z + S() * z.r * 0.6, 1, 3, 0.1, g)
    h.light(z.x, y, z.z, pal.light, 46 * on, z.r * 3)
  }

  private tornado(z: Zone, seed: number, g: number, k: number, end: number, dt: number): void {
    const h = this.h, v = this.v, t = h.time
    // the wind took up fire or water
    // it is full of stones and dust: brown, and heavier
    const load = (z.deb ?? 0) * (1 - end)
    const STORM = z.took === 1 ? FIRE : z.took === 2 ? WATER : load > 0.12 ? dusty(load) : CLEAR
    // the stones that it tore out of the floor and out of the houses, big ones outside where one sees them
    if (load > 0.12) for (let i = Math.round(34 * load * Math.max(0.6, h.amount)); i > 0; i--) {
      const own = (i * 0.618) % 1, u = (t * (0.12 + own * 0.1) + own * 7.3) % 1, a = t * (3.4 - u * 1.2 + own) + i * 2.4
      const d = z.r * (0.42 + 0.72 * u + own * 0.14) * k, e = (0.12 + own * own * 0.34) * Math.min(1, u * 9, (1 - u) * 6), c = rockColor(i)
      h.solid[i % 3 ? 'rock0' : 'rock1'].now(z.x + Math.cos(a) * d, g + 0.3 + u * z.r * 2, z.z + Math.sin(a) * d, a * 1.3, i + t * 3, a * 0.8, e, e, e, c[0], c[1], c[2])
    }
    if (load > 0.15) for (let i = emitN(dt * 46 * load * h.amount); i > 0; i--) {
      const a = R() * 6.283, d = z.r * (0.45 + R() * 0.5) * k, up = R() * z.r * 1.2
      h.blobs.add(z.x + Math.cos(a) * d, g + 0.3 + up, z.z + Math.sin(a) * d, { pal: i % 3 ? DUST : DIRT, lit: 1, r0: 0.25, r1: 0.6 + z.r * 0.09, life: 0.6 + R() * 0.3, vx: -Math.sin(a) * 9, vy: 2, vz: Math.cos(a) * 9, drag: 1, amp: 0.45, flow: 0.18, hold: 0.3 })
    }
    if (z.took === 5 && emitN(dt * 12)) {
      const a = R() * 6.283, d = z.r * 0.8, q = g + z.r * (0.8 + R())
      v.bolt(z.x + Math.cos(a) * d, q, z.z + Math.sin(a) * d, z.x + Math.cos(a + 1.4) * d, g + 0.1, z.z + Math.sin(a + 1.4) * d, BY_ELEM[5]!, 0.09, 0.12)
    }
    if (z.took === 6 && emitN(dt * 16)) v.wisps(z.x + S() * z.r * 0.7, g + R() * z.r, z.z + S() * z.r * 0.7, 2, 3)
    if (z.took > 0) {
      for (let i = emitN(dt * 60 * h.amount); i > 0; i--) {
        const a = R() * 6.283, d = z.r * 0.5 * k
        h.blobs.add(z.x + Math.cos(a) * d, g + 0.2 + R() * z.r, z.z + Math.sin(a) * d, { pal: STORM, r0: 0.28 + R() * 0.2, r1: 0.12, life: 0.6, vx: -Math.sin(a) * 8, vy: 5 + R() * 4, vz: Math.cos(a) * 8, stretch: 0.9, heat: 0.15, amp: 0.4 })
      }
      h.light(z.x, g + 2, z.z, STORM.light, 70, z.r * 3)
      if (z.took === 1 && emitN(dt * 24)) v.embers(z.x, g + 1, z.z, 1, 7, 2)
    }
    const field = z.r > 6
    const one = (x: number, zz: number, r: number, ht: number, sd: number, a: number): void => {
      // body, bright inner core, loose outer veil
      h.funnels.now(FUNNEL.TORNADO, x, g - 0.05, zz, r, ht, STORM, sd, a, 0.95, 1.5, ht * 0.05, end)
      h.funnels.now(FUNNEL.TORNADO, x, g - 0.05, zz, r * 0.7, ht * 1.05, STORM, sd + 2.3, a, 1.4, 1.9, ht * 0.05, end)
      h.funnels.now(FUNNEL.TORNADO, x, g - 0.05, zz, r * 1.25, ht * 0.78, STORM, sd + 5.1, a * 0.45, 0.6, 1.1, ht * 0.05, end)
      // dust skirt: a ring of cloud that turns with the foot
      const n = Math.round((r > 3 ? 30 : 14) * h.amount)
      for (let i = 0; i < n; i++) {
        const q = (i / n) * 6.283 - t * 4.2 + sd, e = Math.sin(i * 7.1 + sd) * 0.5 + 0.5, d = r * (field && r > 3 ? 0.86 : 0.34 + e * 0.25)
        h.blobs.now(x + Math.cos(q) * d, g + 0.12 + e * 0.22, zz + Math.sin(q) * d, (0.15 + e * 0.17) * Math.min(1.3, 0.6 + r * 0.2) * (1 - end), DUST, i * 1.7, 0.45, 0.3, 0, Math.sin(q), 0.12, -Math.cos(q), 1.7, 0.3, 0.2 + e * 0.12, 1)
      }
    }
    if (field) {
      // the storm wall stands away from the hero, so the middle stays open
      h.funnels.now(FUNNEL.WALL, z.x, g - 0.05, z.z, z.r * 1.05 * k, 6.5, STORM, seed, 0.75, 0.55, 1.2, 0.2, end)
      h.funnels.now(FUNNEL.WALL, z.x, g - 0.05, z.z, z.r * 1.3 * k, 8.5, STORM, seed + 3, 0.5, 0.4, 0.9, 0.3, end)
      for (let i = 0; i < 4; i++) {
        const a = t * 1.2 + i * 1.571 + seed, d = z.r * 0.78 * k
        one(z.x + Math.cos(a) * d, z.z + Math.sin(a) * d, 2 * k, 6.5, seed + i * 3, 1)
      }
      // the lid of the storm with its eye, and the dust it drags over the floor
      h.plates.now(PLATE.SPIRAL, z.x, g + 8.4, z.z, z.r * 1.35 * k, AIR.core, STORM.edge, 0, seed, 0.85 * (1 - end), 0, 1, 0.2)
      h.plates.now(PLATE.SPIRAL, z.x, g + 0.08, z.z, z.r * k, AIR.core, AIR.edge, 0, seed + 2, 0.55 * (1 - end), 0, 1, 0.16)
      h.walls.now(WALL.CLOUD, z.x, g, z.z, z.r * 0.98 * k, 1.8, DUST, seed, 0.28 + end * 0.7, 0.8, 0.2, 5, 0.5)
      if (emitN(dt * 16)) v.swirl(z.x, g + 0.25, z.z, z.r * (0.35 + R() * 0.6), AIR, 0.5, true, 0.12)
      if (emitN(dt * 5)) v.groundRing(z.x, g, z.z, z.r, AIR, 0.6)
    } else one(z.x, z.z, z.r * 0.9 * k, z.r * 2.1, seed, 1)
    // things caught in the wind
    const n = field ? 40 : 28
    for (let i = 0; i < n; i++) {
      const u = (t * (0.22 + (i % 5) * 0.04) + i * 0.137) % 1
      const a = t * (5 - u * 2) + i * 2.4, d = z.r * (field ? 0.9 : 0.8) * (0.2 + 0.85 * u ** 1.4) * k
      const x = z.x + Math.cos(a) * d, y = g + u * (field ? 6 : z.r * 2), zz = z.z + Math.sin(a) * d
      const s = Math.min(1, (1 - u) * 5, u * 8) * (1 - end)
      if (i % 3 === 0) h.solid.rock0.now(x, y, zz, a, i, a * 0.7, (0.13 + (i % 4) * 0.05) * s, (0.13 + (i % 4) * 0.05) * s, (0.13 + (i % 4) * 0.05) * s, 0.55, 0.47, 0.38)
      else h.cards.leaf.now(x, y, zz, 0.2 * s, 0.28 * s, MODE.FACE, 0, 1, 0, a * 2 + i, 0.2, 5 + (i % 2) * 2, [0.36, 0.62, 0.16], [0.2, 0.42, 0.1], 0, 1)
    }
    for (let i = emitN(dt * 34 * h.amount); i > 0; i--) {
      const a = R() * 6.283, d = z.r * (field ? 0.9 : 0.35)
      v.puff(z.x + Math.cos(a) * d, g, z.z + Math.sin(a) * d, -Math.sin(a) * 5 + Math.cos(a) * 1.5, Math.cos(a) * 5 + Math.sin(a) * 1.5, 0.32)
    }
    if (emitN(dt * 12)) v.swirl(z.x, g + 0.3 + R() * 0.8, z.z, z.r * (0.6 + R() * 0.4), AIR, 0.45, true, 0.1)
  }

  private kraken(z: Zone, seed: number, g: number, k: number, end: number, dt: number): void {
    const h = this.h, v = this.v, t = h.time
    const arms = 8
    const up = k * (1 - end * end)
    const age = this.zones.get(z)?.t ?? 1
    for (let i = 0; i < arms; i++) {
      const a0 = (i / arms) * 6.283 + seed
      const big = i % 2 === 0
      // each arm rises after the one before it; the big ones strike down in turn
      const rise = backOut(clamp01((age - i * 0.035) / 0.3)) * up
      const beat = Math.max(0, Math.sin(age * 7 - i * 0.9)) ** 3 * (big ? 1 : 0.35)
      const hgt = (big ? 5.6 : 3.7) * rise * (1 - beat * 0.45)
      const root = z.r * (big ? 0.92 : 0.66)
      h.tubes.now((u, o) => {
        const r = root * (1 + Math.sin(u * 2.6) * 0.28) * (1 - u * u * (0.72 + beat * 0.22))
        const a = a0 + u * 1.15 + Math.sin(t * 2.4 + i + u * 5) * 0.13 * u
        // up, over, and the tip rolls into a hook
        const y = Math.sin(Math.min(1, u * 1.12) * 2.2) * hgt + (u > 0.84 ? Math.sin((u - 0.84) * 19) * 0.55 * rise : 0)
        o.set(z.x + Math.cos(a) * r, g - 0.4 + y, z.z + Math.sin(a) * r)
      }, u => ((big ? 0.62 : 0.4) * (1 - u) ** 0.7 + 0.05) * Math.min(1, rise + 0.1) * (1 + Math.sin(u * 24 - t * 10) * 0.07), big ? DEEP : WATER.mid)
      if (emitN(dt * 9)) h.blobs.add(z.x + Math.cos(a0) * root, g + 0.15, z.z + Math.sin(a0) * root, { pal: WATER, r0: 0.22, r1: 0.1, life: 0.55, vx: Math.cos(a0) * 1.8 + S(), vy: 3.6, vz: Math.sin(a0) * 1.8 + S(), g: 10, stretch: 0.8, hold: 0.7 })
      if (big && beat > 0.93 && emitN(dt * 22)) v.splash(z.x + Math.cos(a0 + 1.1) * 1.1, g, z.z + Math.sin(a0 + 1.1) * 1.1, 1)
    }
    // the pool turns, foam stands at its rim; at the end all arms strike and the sea jumps
    h.plates.now(PLATE.SPIRAL, z.x, g + 0.06, z.z, z.r * 1.22 * k, [1, 1.08, 1.1], [0.05, 0.3, 0.62], 0, seed, 0.96 * (1 - end), 0, 1, 0.08)
    h.walls.now(WALL.ICE, z.x, g, z.z, z.r * 1.08 * k, 0.75, WATER, seed, 0.2 + end * 0.75, 0.9, 0.3, 4, 0.3)
    if (end > 0 && end - dt / 0.45 <= 0) {
      v.splash(z.x, g, z.z, z.r * 0.9)
      v.shell(z.x, g + 0.8, z.z, z.r, WATER, 0.45)
      for (let i = 0; i < 6; i++) v.splash(z.x + Math.cos(i * 1.047) * z.r * 0.8, g, z.z + Math.sin(i * 1.047) * z.r * 0.8, 1.7)
    }
    // the whirlpool: bands of water that run inward
    for (let b = 0; b < 4; b++) h.tubes.now((u, o) => {
      const a = seed + b * 1.571 - u * 4.4 - t * 3.6, r = z.r * 1.05 * k * (1 - u * 0.86)
      o.set(z.x + Math.cos(a) * r, g + 0.03 + Math.sin(u * 11 + t * 6) * 0.03, z.z + Math.sin(a) * r)
    }, u => 0.17 * Math.sin(clamp01(u * 0.96 + 0.02) * 3.1416) ** 0.6 * up + 0.004, WATER.mid)
    // the pool they come from
    if (emitN(dt * 9)) h.decals.add(z.x + S() * z.r * 0.4, g, z.z + S() * z.r * 0.4, { tile: TILE.WET, r: z.r * 0.7, life: 3, color: [0.05, 0.22, 0.42], alpha: 0.6 })
    for (let i = emitN(dt * 14); i > 0; i--) v.swirl(z.x, g + 0.12, z.z, z.r * (0.35 + R() * 0.6), WATER, 0.5, true, 0.16)
    for (let i = emitN(dt * 40 * h.amount); i > 0; i--) h.cards.dot.add(z.x + S() * z.r * 0.8, g + R() * 3, z.z + S() * z.r * 0.8, { life: 0.6, w0: 0.09, w1: 0.03, a: ICE.core, b: WATER.mid, vy: 1.5, g: 7, add: 0.3 })
    h.light(z.x, g + 1.5, z.z, WATER.light, 40 * up, z.r * 2.4)
  }

  // --- orbs, stones --------------------------------------------------------------------------------------------
  private drawOrbs(world: World, dt: number): void {
    const h = this.h
    for (let k = 0; k < world.orbs.length; k++) {
      const o = world.orbs[k]!
      const on = o.on ? 1 : 0
      const a = (this.orbT[k] = (this.orbT[k] ?? on) + (on - (this.orbT[k] ?? on)) * (1 - Math.exp(-dt * 7)))
      if (a < 0.04) continue
      const t = h.time + k * 1.7
      const y = o.y + 0.15 + Math.sin(t * 1.8) * 0.12
      h.blobs.now(o.x, y, o.z, 0.25 * a, GOLD, k * 2.1, 0.14, 0.7, 0.28)
      h.shells.now(SHELL.BUBBLE, o.x, y, o.z, 0.46 * a, GOLD, 0.8, 0, k)
      h.cards.glow.now(o.x, y, o.z, 2.3 * a, 2.3 * a, MODE.FACE, 0, 1, 0, 0, 0.1, k, GOLD.mid, GOLD.edge, 1, 0.42)
      h.cards.ring.now(o.x, y, o.z, 1.5 * a, 1.5 * a, MODE.FLAT, Math.sin(t * 1.4) * 0.7, 1, Math.cos(t * 1.4) * 0.7, t, 0.72, 3, GOLD.core, GOLD.edge, 0.6, 0.95)
      h.cards.ring.now(o.x, y, o.z, 1.15 * a, 1.15 * a, MODE.FLAT, 1, Math.sin(t * 1.1) * 0.8, Math.cos(t * 1.9), -t, 0.72, 7, GOLD.core, GOLD.edge, 0.6, 0.95)
      const g = h.groundAt(o.x, o.z, o.y - 1)
      h.funnels.now(FUNNEL.COLUMN, o.x, g, o.z, 0.42 * a, 4.6, GOLD, k * 3, 0.3 * a, 0.3, 0, 0)
      h.cards.ring.now(o.x, g + 0.08, o.z, 1.8 * a, 1.8 * a, MODE.FLAT, 0, 1, 0, t * 0.3, 0.6, 5, GOLD.mid, GOLD.edge, 0.7, 0.55)
      if (emitN(dt * 7)) h.cards.dot.add(o.x + S() * 0.6, g + 0.1, o.z + S() * 0.6, { life: 1.1, w0: 0.05, w1: 0.015, a: GOLD.core, b: GOLD.mid, vy: 1 + R(), flutter: 0.8 })
      h.light(o.x, y, o.z, GOLD.light, 9 * a, 6)
    }
  }

  private stone(x: number, y: number, z: number, yaw: number, s: number, life: number, lean: number): void {
    if (this.h.decals.floor(x, z, y) === null) return // stones come out of a floor, not out of the air
    const q = this.stones[this.nextStone]!
    this.nextStone = (this.nextStone + 1) % this.stones.length
    Object.assign(q, { on: true, x, y, z, yaw, t: 0, life, s, k: this.nextStone, lean })
  }
  private drawStones(world: World, dt: number): void {
    const h = this.h
    for (const q of this.stones) {
      if (!q.on) continue
      q.t += dt
      const u = q.t / q.life
      if (u >= 1) {
        q.on = false
        continue
      }
      // the floor under it is gone: it falls
      if ((q.k + Math.floor(h.time * 60)) % 9 === 0 && !h.holds(q.x, q.y, q.z)) {
        q.on = false
        h.bit('rock0', q.x, q.y + q.s * 0.3, q.z, S(), 0, S(), q.s * 0.8, 2.5, rockColor(q.k), q.y - 0.3)
        continue
      }
      const up = u < 0.2 ? backOut(u / 0.2) : u > 0.6 ? 1 - ((u - 0.6) / 0.4) ** 2 : 1
      const c = rockColor(q.k)
      h.solid[q.k % 3 ? 'spire' : 'rock0'].now(q.x, q.y - q.s * (1.5 - up * (q.k % 3 ? 1.35 : 1.2)), q.z, q.lean, q.yaw, (q.k % 5) * 0.12 - 0.24, q.s * 0.75, q.s * 1.5, q.s * 0.75, c[0], c[1], c[2])
    }
    // the rock ramp of the earth ride: pieces of the sim's road
    for (const r of world.roads) {
      if (r.kind !== 1) continue
      const life = world.profiles[world.fighters[r.owner]?.hero ?? 'boulder']!.shift.earth_ride.ramp_life * 60
      const age = world.tick - r.born
      const u = age / life
      const up = age < 10 ? backOut(age / 10) : u > 0.86 ? Math.max(0, 1 - (u - 0.86) / 0.14) : 1
      const cy = Math.cos(r.yaw), sy = Math.sin(r.yaw)
      for (let k = 0; k < 3; k++) {
        const side = (k - 1) * 0.52, j = ((r.born * 7 + k * 13) % 10) / 10
        const c = rockColor(r.born + k)
        h.solid[k === 1 ? 'rock1' : 'rock0'].now(r.x + side * cy, r.y - 0.42 - (1 - up) * 1.2 - j * 0.08, r.z - side * sy, r.pitch + j * 0.4 - 0.2, r.yaw + j, (k - 1) * 0.3, 0.55 + j * 0.2, k === 1 ? 0.72 : 0.5 + j * 0.2, 0.62, c[0], c[1], c[2])
      }
      if (u > 0.86 && u < 0.88) this.v.puff(r.x, r.y - 0.4, r.z, S(), S(), 0.3, DIRT)
    }
  }
}
const LINE = new Float32Array(HIST * 3)
/** nothing at all */
const VOID: Pal = { kind: 'shadow', core: [0.05, 0.015, 0.09], mid: [0.02, 0.008, 0.045], edge: [0.006, 0.003, 0.014], light: 0 }
const ARM = new Float32Array(16 * 3)
