// The supers of the four Elementalists (key R, one per form level) and the upgraded skills.
// Every super runs in layers: the element gathers, a short bright flash, the main shape, pieces that fly, marks that stay.
// The scenes start from sim events, so they keep their time when the sim changes. Nothing is made during play:
// all bodies come from the pooled systems of the hub (see shapes.ts for the new ones). Reads the sim.
import * as THREE from 'three/webgpu'
import type { Ability } from '../../data/heroes/types'
import { lockOn, type Shot, type Zone } from '../../sim/abilities/engine'
import type { SimEvent } from '../../sim/events'
import type { Fighter } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import type { Attacks } from './attacks'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, DIRT, DUST, FIRE, GOLD, ICE, LIGHTNING, SMOKE, STEAM, WATER, type Pal, type RGB } from './palette'
import { PLATE, WALL } from './shapes'
import type { SolidKind } from './solids'
import { STRIP } from './strips'
import { FUNNEL, SHELL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u
const smooth = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const out3 = (u: number): number => 1 - (1 - clamp01(u)) ** 3
const backOut = (u: number): number => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2
const WHITE: RGB = [1.8, 1.8, 1.8]
const INK: RGB = [0.03, 0.012, 0.05]
const SOIL: RGB = [0.05, 0.035, 0.03]
const PALE: RGB = [0.8, 0.94, 1]
const ICEC: RGB = [1, 1, 1]

const mixPal = (a: Pal, b: Pal, u: number, kind = a.kind): Pal => {
  const m = (x: RGB, y: RGB): RGB => [lerp(x[0], y[0], u), lerp(x[1], y[1], u), lerp(x[2], y[2], u)]
  return { kind, core: m(a.core, b.core), mid: m(a.mid, b.mid), edge: m(a.edge, b.edge), light: u < 0.5 ? a.light : b.light }
}
/** sunlight: white, gold, orange */
const SUNP: Pal = { kind: 'fire', core: [1.42, 1.16, 0.5], mid: [1.24, 0.68, 0.08], edge: [1.02, 0.3, 0.01], light: 0xffd080 }
/** a star before it dies */
const NOVA: Pal = { kind: 'fire', core: [1.7, 1.7, 1.7], mid: [1.15, 1.3, 1.6], edge: [0.7, 0.9, 1.5], light: 0xffffff }
/** clouds of the big storm: violet-grey, light rim */
const THUNDER: Pal = { kind: 'air', core: [0.86, 0.88, 1.05], mid: [0.5, 0.52, 0.74], edge: [0.2, 0.2, 0.36], light: 0xb0a0ff }
const VOLT: Pal = { kind: 'lightning', core: [2.1, 2.1, 2.3], mid: [1.35, 1.35, 2.3], edge: [0.62, 0.45, 1.9], light: 0xa89aff }
const FROST: Pal = { kind: 'water', core: [0.98, 1.04, 1.08], mid: [0.72, 0.88, 1.0], edge: [0.42, 0.64, 0.88], light: 0xc8ecff }
const SEA: Pal = { kind: 'water', core: [1.02, 1.1, 1.12], mid: [0.32, 0.72, 0.95], edge: [0.05, 0.32, 0.68], light: 0x62c0ff }
const ASH: Pal = { kind: 'earth', core: [0.5, 0.42, 0.42], mid: [0.28, 0.23, 0.26], edge: [0.13, 0.1, 0.14], light: 0xffffff }
const AMBER: Pal = { kind: 'earth', core: [1.7, 1.3, 0.6], mid: [1.5, 0.72, 0.18], edge: [0.9, 0.3, 0.05], light: 0xffb050 }

/** The supers and upgrades that this file draws. */
type Key = 'phoenix' | 'flare' | 'nova' | 'glacier' | 'freeze' | 'goddess' | 'spear' | 'cutter' | 'eye' | 'ripper' | 'erupt' | 'breaker' | 'sunfall' | 'kraken' | 'field' | 'meteor' | 'sundive' | 'flock' | 'lances' | 'tsunami' | 'blades' | 'piercer' | 'barrage' | 'magma'
const KEY: Record<string, Key> = {
  'PHOENIX DIVE': 'phoenix', 'SOLAR FLARE': 'flare', SUPERNOVA: 'nova', GLACIER: 'glacier', 'DEEP FREEZE': 'freeze', 'SEA GODDESS': 'goddess',
  'STORM SPEAR': 'spear', 'HEAVEN CUTTER': 'cutter', 'EYE OF THE STORM': 'eye', 'EARTH RIPPER': 'ripper', ERUPTION: 'erupt', 'WORLD BREAKER': 'breaker',
  'SUN FALL': 'sunfall', KRAKEN: 'kraken', 'TORNADO FIELD': 'field', 'METEOR SLAM': 'meteor', 'SUN DIVE': 'sundive',
  'PHOENIX FLOCK': 'flock', 'LANCE STORM': 'lances', TSUNAMI: 'tsunami', 'BLADE GALE': 'blades', 'THUNDER PIERCER': 'piercer', 'BOULDER BARRAGE': 'barrage', 'MAGMA LINE': 'magma',
}
/** Shots keep only the colour of their move: this gives the move back. */
const BY_TINT: Record<string, Key> = {
  'spear8fb4ff': 'spear', 'windbladea8e6f4': 'cutter', 'windblade8fb4ff': 'blades', 'spikes86603f': 'ripper', 'spikesff6a1f': 'magma', 'wave2a8ae0': 'goddess', 'wave2a86d8': 'tsunami',
  'firebirdff7a1f': 'flock', 'icelance9fe0ff': 'lances', 'rock9a7a58': 'barrage', 'orbffb02e': 'sunfall',
}

type Scene = { key: Key | 'land'; x: number; g: number; z: number; r: number; t: number; life: number; seed: number; s: number; fx: number; fz: number; pal: Pal; step: number; who: number; zone: Zone | null }
type Rise = { on: boolean; kind: SolidKind; x: number; y: number; z: number; yaw: number; lean: number; lx: number; lz: number; w: number; h: number; t: number; wait: number; up: number; life: number; burst: number; c: RGB }
type Bomb = { on: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; floor: number }
type Scar = { on: boolean; x: number; y: number; z: number; r: number; rot: number; asp: number; t: number; life: number; a: RGB; b: RGB; seed: number }
type Cast = { key: Key; t: number; step: number; boom: boolean; x: number; y: number; z: number; tx: number; tz: number; seed: number }

export class Supers {
  private scenes: Scene[] = []
  private rises: Rise[] = Array.from({ length: 240 }, () => ({ on: false }) as Rise)
  private nextRise = 0
  private bombs: Bomb[] = Array.from({ length: 26 }, () => ({ on: false }) as Bomb)
  private nextBomb = 0
  private scars: Scar[] = Array.from({ length: 96 }, () => ({ on: false }) as Scar)
  private nextScar = 0
  private casts: (Cast | undefined)[] = []
  private zoneOf = new Map<Zone, Key | undefined>()
  private late: { t: number; f: () => void }[] = []
  private acc = new Map<number, number>()
  private lz = new Map<number, [number, number, number]>()

  constructor(private h: Hub, private v: Vfx, private atk: Attacks) {}

  keyOf(ab: Ability | undefined): Key | undefined {
    return ab ? KEY[ab.name] : undefined
  }
  shotKey(sh: Shot, shape: string): Key | undefined {
    return BY_TINT[shape + sh.tint.toString(16).padStart(6, '0')]
  }

  // --- small tools ----------------------------------------------------------------------------------------------
  private after(t: number, f: () => void): void {
    if (this.late.length < 60) this.late.push({ t, f })
  }
  private scene(key: Scene['key'], x: number, g: number, z: number, r: number, life: number, pal: Pal, o: Partial<Scene> = {}): Scene {
    const s: Scene = { key, x, g, z, r, t: 0, life, seed: R() * 9, s: 1, fx: 0, fz: -1, pal, step: 0, who: -1, zone: null, ...o }
    if (this.scenes.length > 14) this.scenes.shift()
    this.scenes.push(s)
    return s
  }
  /** A solid that breaks out of the floor. burst 1: it shatters at the end, 0: it sinks. lean: radians away from (lx,lz). */
  private rise(kind: SolidKind, x: number, y: number, z: number, w: number, hgt: number, lean: number, lx: number, lz: number, wait: number, life: number, burst = 0, c: RGB = ICEC, up = 0.16): void {
    if (!this.h.footing(x, y, z)) return
    const q = this.rises[this.nextRise]!
    this.nextRise = (this.nextRise + 1) % this.rises.length
    Object.assign(q, { on: true, kind, x, y, z, yaw: R() * 6.283, lean, lx, lz, w, h: hgt, t: 0, wait, up, life, burst, c })
  }
  private scar(x: number, y: number, z: number, r: number, rot: number, asp: number, life: number, a: RGB, b: RGB): void {
    const q = this.scars[this.nextScar]!
    this.nextScar = (this.nextScar + 1) % this.scars.length
    Object.assign(q, { on: true, x, y, z, r, rot, asp, t: 0, life, a, b, seed: R() * 9 })
  }
  private bomb(x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, floor: number): void {
    const q = this.bombs[this.nextBomb]!
    this.nextBomb = (this.nextBomb + 1) % this.bombs.length
    Object.assign(q, { on: true, x, y, z, vx, vy, vz, s, floor })
  }
  /** The bright first moment: ink star, white star, glow, white picture. */
  private flash(x: number, y: number, z: number, r: number, pal: Pal, punch: number): void {
    const h = this.h
    h.cards.star.add(x, y, z, { life: 0.16, w0: r * 1.5, w1: r * 2.1, a: INK, b: INK, rot: R() * 6, add: 0, alpha: 0.8 })
    h.cards.star.add(x, y, z, { life: 0.2, w0: r * 0.9, w1: r * 1.7, a: WHITE, b: pal.mid, rot: R() * 6, add: 0.2 })
    h.cards.glow.add(x, y, z, { life: 0.34, w0: r * 2.6, w1: r * 1.4, a: pal.core, b: pal.edge, alpha: 0.55 })
    h.flash(x, y + 1, z, pal.light, 90 + r * 24, 10 + r * 2.4, 0.6)
    h.punch = Math.max(h.punch, punch)
  }
  private ringOut(x: number, y: number, z: number, r: number, pal: Pal, life: number, delay = 0): void {
    this.h.cards.ring.add(x, y, z, { life, delay, w0: r * 0.3, w1: r * 2, a: pal.core, b: pal.edge, mode: MODE.FLAT, ay: 1, add: 0.4, alpha: 0.9 })
  }
  /** A bolt from the sky with a soft shell around it and side branches. */
  private thunder(x: number, g: number, z: number, high: number, w: number, pal: Pal, life = 0.2): void {
    const v = this.v, ox = S() * high * 0.18, oz = S() * high * 0.18
    v.bolt(x + ox, g + high, z + oz, x, g, z, pal, w, life)
    v.bolt(x + ox, g + high, z + oz, x, g, z, pal, w * 0.42, life * 1.4)
    for (let k = 0; k < 3; k++) {
      const u = 0.25 + R() * 0.5, bx = x + ox * u, by = g + high * u, bz = z + oz * u
      v.bolt(bx, by, bz, bx + S() * high * 0.3, by - high * 0.2 * R(), bz + S() * high * 0.3, pal, w * 0.4, life)
    }
    this.h.flash(x, g + 1.5, z, pal.light, 90, 15, 0.18)
  }
  /** Lightning that crawls over the floor, away from a point. */
  private crawl(x: number, g: number, z: number, r: number, n: number, pal: Pal, w: number, life: number): void {
    const off = R() * 6
    for (let k = 0; k < n; k++) {
      const a = off + (k / n) * 6.283 + S() * 0.3, m = r * (0.45 + R() * 0.2), b = a + S() * 0.5
      const mx = x + Math.cos(a) * m, mz = z + Math.sin(a) * m
      this.v.bolt(x, g + 0.2, z, mx, g + 0.14 + R() * 0.3, mz, pal, w, life)
      this.v.bolt(mx, g + 0.14, mz, x + Math.cos(b) * r, g + 0.1, z + Math.sin(b) * r, pal, w * 0.6, life * 1.2)
      if (k % 2) this.v.bolt(mx, g + 0.14, mz, x + Math.cos(b + 0.7) * r * 0.85, g + 0.1, z + Math.sin(b + 0.7) * r * 0.85, pal, w * 0.45, life)
    }
  }
  private zoneRing(x: number, g: number, z: number, r: number, pal: Pal, alpha: number): void {
    this.h.plates.now(PLATE.ZONE, x, g + 0.1, z, r, pal.core, pal.mid, 0, 0, alpha)
  }
  private bird(x: number, y: number, z: number, s: number, fx: number, fy: number, fz: number, bank: number, beat: number, lift: number, fold: number, flap: number, erode: number, pal: Pal, seed: number): void {
    F.set(fx, fy, fz).normalize()
    // right side: level when it can be
    X.set(-F.z, 0, F.x)
    if (X.lengthSq() < 0.02) X.set(Math.cos(seed), 0, Math.sin(seed))
    X.normalize().applyAxisAngle(F, bank)
    X.addScaledVector(F, -X.dot(F)).normalize()
    this.h.birds.now(x, y, z, s, F, X, beat, lift, fold, flap, erode, pal, seed)
  }
  /** Burning feathers that sail down. */
  private feathers(x: number, y: number, z: number, n: number, spread: number, pal: Pal = FIRE): void {
    for (let k = emitN(n * this.h.amount); k > 0; k--) this.h.cards.leaf.add(x + S() * spread, y + S() * spread * 0.5, z + S() * spread, { life: 1.3 + R() * 1.4, w0: 0.16 + R() * 0.1, w1: 0.05, h0: 0.42 + R() * 0.2, h1: 0.2, a: pal.core, b: pal.edge, add: 0.15, rot: R() * 6, spin: S() * 4, vx: S() * 2.4, vy: 1.2 + R() * 2, vz: S() * 2.4, drag: 1.3, g: 1.5, flutter: 3.4 })
  }

  // --- the cast -------------------------------------------------------------------------------------------------
  /** The key was pressed. True when the super draws its own start. */
  begin(world: World, f: Fighter, ab: Ability): boolean {
    const key = this.keyOf(ab)
    this.casts[f.id] = undefined
    if (!key || f.cast !== 3) return false
    const { x, y, z } = f.pos
    this.casts[f.id] = { key, t: 0, step: 0, boom: false, x, y, z, tx: x, tz: z, seed: R() * 9 }
    void world
    this.v.groundRing(x, y, z, 2.6, this.pal(key), 0.4)
    this.v.dust(x, y, z, 0.7)
    return true
  }
  pal(key: Key): Pal {
    switch (key) {
      case 'flare': case 'sunfall': case 'sundive': return SUNP
      case 'phoenix': case 'nova': case 'erupt': case 'magma': case 'flock': return FIRE
      case 'glacier': case 'freeze': case 'lances': return ICE
      case 'goddess': case 'kraken': case 'tsunami': return SEA
      case 'spear': case 'eye': case 'piercer': case 'blades': return VOLT
      case 'cutter': case 'field': return AIR
      default: return AMBER
    }
  }
  /** Where a move with at: 'foe' will come out. */
  private aim(world: World, f: Fighter, c: Cast, range: number): void {
    const t = lockOn(world, f, f.aimYaw, range + 6, 0.9)
    c.tx = t ? t.pos.x : f.pos.x - Math.sin(f.aimYaw) * range
    c.tz = t ? t.pos.z : f.pos.z - Math.cos(f.aimYaw) * range
  }

  /** The time before the hit. u: 0..1. True when this file draws it. */
  windup(world: World, f: Fighter, ab: Ability, u: number, x: number, y: number, z: number, fx: number, fz: number, dt: number): boolean {
    const c = this.casts[f.id]
    if (!c) return false
    void ab
    const h = this.h, v = this.v, t = h.time, rx = -fz, rz = fx
    c.t += dt
    c.x = x
    c.y = y
    c.z = z
    const pal = this.pal(c.key)
    h.light(x, y + 1.6, z, pal.light, 20 + u * 60, 12)
    const step = (at: number, n: number): boolean => {
      if (u < at || c.step >= n) return false
      c.step = n
      return true
    }
    switch (c.key) {
      case 'phoenix': {
        // fire runs around the feet, wings unfold behind the back
        this.gather(x, y + 1, z, FIRE, 3.4, dt * 60)
        this.fireRing(x, y, z, 1.5 - u * 0.5, 0.5 + u * 0.9, 18, c.seed + t * 2.2)
        const s = out3((u - 0.2) / 0.6) * 0.95
        if (s > 0.02) this.bird(x + fx * 0.5, y + 2.5 + u * 0.35, z + fz * 0.5, s, fx, 0.35, fz, 0, t * 7, 0.35 + u * 0.4, 0.25 * (1 - u), 0.25, 0.32 - u * 0.2, FIRE, c.seed)
        if (emitN(dt * 60)) v.embers(x, y + 0.5, z, 2, 4, 2)
        if (step(0.86, 1)) this.ringOut(x, y + 0.15, z, 4.5, FIRE, 0.35)
        return true
      }
      case 'flare': {
        const held = Math.max(u, clamp01(f.castK / 60))
        this.sunDisc(x + f.cdx * 1.1, y + 1.25, z + f.cdz * 1.1, f.cdx, f.cdy, f.cdz, 0.35 + held * 0.5, 0.08 + held * 0.14, u, c.seed)
        h.plates.now(PLATE.SUN, x + f.cdx * 1.7, y + 1.45, z + f.cdz * 1.7, 0.3 + 3.2 * out3(u), SUNP.core, SUNP.edge, 0, c.seed, 0.75 * u, t * 0.5, 1, 0, f.cdx, f.cdy + 0.001, f.cdz)
        this.gather(x + f.cdx * 1.1, y + 1.25, z + f.cdz * 1.1, SUNP, 2.6, dt * (40 + held * 70))
        h.plates.now(PLATE.SUN, x, y + 0.08, z, 2.3 * out3(u * 2), SUNP.core, SUNP.edge, 0, c.seed, 0.6)
        return true
      }
      case 'sunfall': {
        const down = clamp01((u - 0.88) / 0.12), r = 0.3 + 1.05 * out3(u)
        this.star(x + fx * lerp(0.1, 0.9, down), y + lerp(2.5 + r, 1.2 + r * 0.2, down * down), z + fz * lerp(0.1, 0.9, down), r, SUNP, c.seed, 1)
        this.gather(x, y + 2.6 + r, z, SUNP, 4, dt * 70)
        h.plates.now(PLATE.SUN, x, y + 0.08, z, 2.6 * out3(u * 2), SUNP.core, SUNP.edge, 0, c.seed, 0.5)
        return true
      }
      case 'nova': {
        // it grows, turns white, then falls into one point: silence
        const grow = out3(u / 0.7), hush = smooth(0.84, 0.96, u), white = smooth(0.45, 0.8, u)
        const r = lerp(0.2, 2.1, grow) * (1 - hush * 0.9) * (1 + Math.sin(t * 40) * 0.02 * white)
        const cy = y + 3.1 + 2.1 * grow
        this.star(x, cy, z, r, mixPal(SUNP, NOVA, white), c.seed, 1 - hush)
        if (hush < 0.5) {
          this.gather(x, cy, z, mixPal(SUNP, NOVA, white), 6.5, dt * 90)
          // the floor breaks up and falls into the star
          for (let k = 0; k < 22; k++) {
            const q = (t * 0.75 + k * 0.137) % 1, a = k * 2.4 + q * 5, d = lerp(6.5, r, q * q), e = (0.12 + (k % 4) * 0.07) * Math.min(1, q * 5) * (1 - q * 0.6), cc = rockColor(k)
            h.solid[k % 3 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * d, y + lerp(0.1, cy - y, q ** 1.6), z + Math.sin(a) * d, a, k, a * 0.7, e, e, e, cc[0], cc[1], cc[2])
          }
          h.plates.now(PLATE.SPIRAL, x, y + 0.09, z, 5.5 * grow, SUNP.core, SUNP.edge, 0, c.seed, 0.3 * grow, t * 1.6, 1, 0.3)
        } else if (hush > 0.95) h.cards.star.now(x, cy, z, 4.5, 0.5, MODE.FACE, 0, 1, 0, 0, 0.2, 2, WHITE, WHITE, 0.6, 1)
        this.zoneRing(x, y, z, 15 * out3(u * 3), FIRE, 0.75)
        if (step(0.93, 2)) h.cards.ring.add(x, cy, z, { life: 0.12, w0: 9, w1: 0.4, a: WHITE, b: NOVA.mid, add: 0.6 })
        return true
      }
      case 'glacier': {
        this.aim(world, f, c, 18)
        const g = h.groundAt(c.tx, c.tz, y)
        this.zoneRing(c.tx, g, c.tz, 6.5 * out3(u * 3), ICE, 0.9)
        h.plates.now(PLATE.FROST, c.tx, g + 0.06, c.tz, 1 + 5.4 * u, PALE, FROST.mid, 0.1, c.seed, 0.8)
        this.gather(c.tx, g + 0.4, c.tz, ICE, 4, dt * 50)
        this.shardHalo(x, y, z, u, c.seed)
        for (let k = 0; k < 9; k++) {
          const a = k * 2.4 + c.seed, d = 0.6 + (k % 3) * 1.3, e = 0.5 + u * 0.9 + Math.sin(t * 50 + k) * 0.03
          h.solid.crystal0.along(c.tx + Math.cos(a) * d, g - 0.15, c.tz + Math.sin(a) * d, Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4, k, e * 1.3, e * u * 1.6 + 0.01, e * 1.3, 1, 1, 1)
        }
        if (emitN(dt * 26)) v.steam(c.tx + S() * 4, g + 0.2, c.tz + S() * 4, 1.1)
        return true
      }
      case 'freeze': {
        this.zoneRing(x, y, z, 14 * out3(u * 2.5), ICE, 0.75)
        h.plates.now(PLATE.FROST, x, y + 0.06, z, 0.6 + 2.6 * u, PALE, FROST.mid, 0.1, c.seed, 0.8)
        this.shardHalo(x, y, z, u, c.seed)
        this.gather(x, y + 1.1, z, ICE, 6, dt * 80)
        for (let k = emitN(dt * 60 * h.amount); k > 0; k--) {
          const a = R() * 6.283, d = 5 + R() * 4
          h.blobs.add(x + Math.cos(a) * d, y + 0.25, z + Math.sin(a) * d, { pal: STEAM, lit: 1, r0: 0.25, r1: 0.6, life: 0.7, vx: -Math.cos(a) * d * 1.3, vy: 0.2, vz: -Math.sin(a) * d * 1.3, amp: 0.4, flow: 0.12, hold: 0.3 })
        }
        h.cards.glow.now(x + rx * 0.2, y + 2.5, z + rz * 0.2, 1 + u * 1.5, 1 + u * 1.5, MODE.FACE, 0, 1, 0, 0, 0.1, 1, ICE.core, ICE.edge, 1, 0.7)
        h.solid.crystal0.along(x, y + 2.15, z, 0, 1, 0, t * 3, 2.2 * u, 0.9 * u + 0.05, 2.2 * u, 1, 1, 1)
        return true
      }
      case 'goddess': {
        // a well opens beside her, the figure stands up out of it
        const gx = x - rx * 4.4 + fx * 3.6, gz = z - rz * 4.4 + fz * 3.6, g = h.groundAt(gx, gz, y)
        c.tx = gx
        c.tz = gz
        h.plates.now(PLATE.SPIRAL, x, y + 0.07, z, 3 * out3(u * 2), SEA.core, SEA.mid, 0, c.seed, 0.8, 0, 1, 0.12)
        h.plates.now(PLATE.SPIRAL, gx, g + 0.07, gz, 5 * out3(u * 2), SEA.core, SEA.edge, 0, c.seed + 2, 0.95, 0, 1, 0.05)
        const up = smooth(0.1, 0.95, u)
        h.goddess.now(gx, g, gz, 2.25, fx, fz, up, 0.1 * (1 - u), SEA)
        this.waterRing(gx, g, gz, 2.6, up, c.seed)
        this.waterRing(x, y, z, 1.25, u, c.seed + 4)
        for (let k = emitN(dt * 70 * h.amount); k > 0; k--) {
          const a = R() * 6.283
          h.blobs.add(gx + Math.cos(a) * 2.6, g + 0.2, gz + Math.sin(a) * 2.6, { pal: WATER, r0: 0.16, r1: 0.05, life: 0.7, vx: Math.cos(a) * 1.4, vy: 5 + R() * 3, vz: Math.sin(a) * 1.4, g: 12, stretch: 0.9, amp: 0.25, hold: 0.8 })
        }
        if (step(0.1, 1)) v.splash(gx, g, gz, 3)
        if (step(0.9, 2)) this.ringOut(gx, g + 0.2, gz, 6, SEA, 0.5)
        h.light(gx, g + 4, gz, WATER.light, 60 * up, 14)
        return true
      }
      case 'spear': {
        // the spear grows over the right shoulder, the sky strikes into it
        const px = x + rx * 0.62 - fx * 0.2, py = y + 2.35, pz = z + rz * 0.62 - fz * 0.2
        this.lance(px, py, pz, f.cdx, f.cdy, f.cdz, 0.35 + 0.85 * out3(u * 1.4), c.seed, 0.55 + u * 0.45)
        this.gather(px, py, pz, VOLT, 3, dt * 60)
        for (const [q, n] of [[0.28, 1], [0.6, 2], [0.88, 3]] as const) if (step(q, n)) {
          this.thunder(px, py, pz, 13, 0.16 + n * 0.05, VOLT, 0.16)
          h.cards.star.add(px, py, pz, { life: 0.14, w0: 1.4 + n * 0.5, w1: 2.4 + n * 0.6, a: WHITE, b: VOLT.edge, rot: R() * 6, add: 0.4 })
          this.crawl(x, y, z, 2 + n * 0.5, 4, VOLT, 0.05, 0.16)
        }
        if (emitN(dt * 26)) v.bolt(px, py, pz, px + S() * 1.4, py + S(), pz + S() * 1.4, VOLT, 0.035, 0.1)
        h.plates.now(PLATE.SPIRAL, x, y + 0.08, z, 2.6 * out3(u * 2), VOLT.core, VOLT.edge, 0, c.seed, 0.5, 0, 1, 0.25)
        return true
      }
      case 'cutter': {
        // nine blades stand in a fan over the shoulders
        for (let k = 0; k < 9; k++) {
          const q = clamp01(u * 1.5 - Math.abs(k - 4) * 0.09), a = (k - 4) * 0.33, d = 2.15 + (1 - q) * 1.4
          if (q <= 0) continue
          const px = x + rx * Math.sin(a) * d - fx * 0.5, py = y + 1.15 + Math.cos(a) * d * 0.86, pz = z + rz * Math.sin(a) * d - fz * 0.5
          const s = 0.82 * backOut(q)
          h.energy.crescent.along(px, py, pz, rx * Math.sin(a), Math.cos(a) + 0.1, rz * Math.sin(a), Math.atan2(rx, rz), s, s, s * 1.2, AIR.mid[0] * 0.7, AIR.mid[1], AIR.mid[2] * 1.1)
        }
        if (emitN(dt * 26)) v.swirl(x, y + 0.4 + R() * 1.6, z, 1.2 + u, AIR, 0.3, true, 0.05)
        h.plates.now(PLATE.SPIRAL, x, y + 0.08, z, 3 * out3(u * 2), AIR.core, AIR.edge, 0, c.seed, 0.6, -t * 3, 1, 0.3)
        if (emitN(dt * 12)) v.leaves(x, y + 0.4, z, 2, 4)
        return true
      }
      case 'eye': {
        this.aim(world, f, c, 20)
        const g = h.groundAt(c.tx, c.tz, y), k = smooth(0.1, 1, u)
        this.zoneRing(c.tx, g, c.tz, 11 * out3(u * 3), VOLT, 0.9)
        h.plates.now(PLATE.SPIRAL, c.tx, g + 15, c.tz, 13 * k + 1, THUNDER.core, THUNDER.edge, 0, c.seed, 0.95 * k, 0, 1, 0.16)
        h.plates.now(PLATE.SPIRAL, c.tx, g + 0.09, c.tz, 9 * k + 1, AIR.core, THUNDER.mid, 0, c.seed + 3, 0.5 * k, 0, 1, 0.12)
        if (emitN(dt * 7 * (1 + u))) {
          const a = R() * 6.283, d = R() * 10
          v.bolt(c.tx + Math.cos(a) * d, g + 14.6, c.tz + Math.sin(a) * d, c.tx + Math.cos(a + 1) * d, g + 13.6, c.tz + Math.sin(a + 1) * d, VOLT, 0.12, 0.14)
        }
        if (emitN(dt * 24)) v.swirl(x, y + R() * 2, z, 1.1 + u * 0.8, VOLT, 0.3, true, 0.05)
        if (emitN(dt * 12)) v.bolt(x + S() * 0.8, y + R() * 2, z + S() * 0.8, x + S() * 1.6, y + R() * 2.4, z + S() * 1.6, VOLT, 0.035, 0.1)
        if (step(0.75, 1)) this.thunder(x, y + 2.2, z, 13, 0.16, VOLT, 0.18)
        return true
      }
      case 'field': {
        const k = out3(u)
        this.zoneRing(x, y, z, 10 * out3(u * 3), AIR, 0.7)
        h.plates.now(PLATE.SPIRAL, x, y + 0.08, z, 9 * k, AIR.core, AIR.edge, 0, c.seed, 0.6 * k, 0, 1, 0.14)
        if (emitN(dt * 40)) v.swirl(x, y + R() * 2.4, z, 1 + u * 2.4, AIR, 0.35, true, 0.08)
        if (emitN(dt * 16)) v.leaves(x + S() * 3, y + 0.3, z + S() * 3, 2, 4)
        this.stonesUp(x, y, z, u, 0.6)
        return true
      }
      case 'kraken': {
        this.aim(world, f, c, 14)
        const g = h.groundAt(c.tx, c.tz, y)
        this.zoneRing(c.tx, g, c.tz, 5 * out3(u * 3), SEA, 0.9)
        h.plates.now(PLATE.SPIRAL, c.tx, g + 0.07, c.tz, 5.6 * out3(u * 1.3), SEA.core, SEA.edge, 0, c.seed, 0.95, 0, 1, 0.1)
        this.waterRing(x, y, z, 1.2, u, c.seed)
        for (let k = emitN(dt * 40 * h.amount); k > 0; k--) {
          const a = R() * 6.283, d = 5 * Math.sqrt(R())
          h.blobs.add(c.tx + Math.cos(a) * d, g + 0.1, c.tz + Math.sin(a) * d, { pal: WATER, r0: 0.12, r1: 0.05, life: 0.4, vy: 2 + R() * 3 * u, g: 10, stretch: 0.6, amp: 0.25, hold: 0.8 })
        }
        return true
      }
      case 'ripper': case 'meteor': case 'breaker': {
        this.stonesUp(x, y, z, u, c.key === 'breaker' ? 1.5 : 1)
        if (c.key === 'ripper') for (let k = 0; k < 5; k++) {
          // five seams open first: the enemy sees the lines
          const a = (k - 2) * 0.244, dx = fx * Math.cos(a) + rx * Math.sin(a), dz = fz * Math.cos(a) + rz * Math.sin(a), l = 1 + 7 * smooth(0.15, 1, u)
          const px = x + dx * (l * 0.5 + 0.6), pz = z + dz * (l * 0.5 + 0.6)
          h.plates.now(PLATE.CUT, px, h.groundAt(px, pz, y) + 0.07, pz, l * 0.5, AMBER.core, AMBER.mid, 0.12, c.seed + k, 0.95, Math.atan2(dz, dx), 0.5 / l)
        } else {
          for (let k = 0; k < 7; k++) {
            const a = k * 0.898 + c.seed, l = (c.key === 'breaker' ? 4.4 : 2.8) * out3(u)
            const px = x + Math.cos(a) * l * 0.5, pz = z + Math.sin(a) * l * 0.5
            h.plates.now(PLATE.CUT, px, h.groundAt(px, pz, y) + 0.07, pz, l * 0.5 + 0.05, AMBER.core, AMBER.edge, 0.15, c.seed + k, 0.95, a, 0.12)
          }
        }
        this.gather(x, y + 1, z, AMBER, 3.2, dt * 50)
        if (emitN(dt * 24)) v.pebbles(x + S() * 2, y, z + S() * 2, 1, 4, 0.09)
        if (emitN(dt * 14)) v.puff(x + S() * 2.4, y, z + S() * 2.4, S(), S(), 0.35)
        if (step(0.5, 1)) v.slam(x, y, z, 1.6, AMBER)
        return true
      }
      case 'erupt': {
        this.aim(world, f, c, 16)
        const g = h.groundAt(c.tx, c.tz, y)
        this.zoneRing(c.tx, g, c.tz, 8.5 * out3(u * 3), FIRE, 0.9)
        h.plates.now(PLATE.LAVA, c.tx, g + 0.06, c.tz, 1.5 + 4.6 * u, SUNP.mid, FIRE.edge, 0.42 - u * 0.3, c.seed, 0.95 * Math.min(1, u * 4))
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + c.seed, l = 6.5 * smooth(0.1, 1, u) + 0.2
          h.plates.now(PLATE.CUT, c.tx + Math.cos(a) * l * 0.55, g + 0.08, c.tz + Math.sin(a) * l * 0.55, l * 0.5, SUNP.core, FIRE.edge, 0.1, c.seed + k, 0.95, a, 0.13)
        }
        if (emitN(dt * 30 * u)) v.embers(c.tx + S() * 3, g + 0.1, c.tz + S() * 3, 2, 4)
        if (emitN(dt * 16)) v.pebbles(c.tx + S() * 3, g, c.tz + S() * 3, 1, 4 * u + 1, 0.12)
        if (emitN(dt * 12)) h.blobs.add(c.tx + S() * 4, g + 0.1, c.tz + S() * 4, { pal: SMOKE, lit: 1, r0: 0.2, r1: 0.7, life: 0.9, vy: 2.4, amp: 0.4, flow: 0.15, hold: 0.3 })
        this.stonesUp(x, y, z, u, 0.8)
        h.light(c.tx, g + 1, c.tz, FIRE.light, 70 * u, 12)
        return true
      }
      default:
        return false
    }
  }

  // --- shapes that more than one super uses -------------------------------------------------------------------------
  private gather(x: number, y: number, z: number, pal: Pal, r: number, n: number): void {
    for (let k = emitN(n * this.h.amount); k > 0; k--) {
      const a = R() * 6.283, e = S() * 0.8, c = Math.sqrt(1 - e * e), t = 0.26 + R() * 0.18, d = r * (0.7 + R() * 0.5)
      const dx = Math.cos(a) * c, dz = Math.sin(a) * c
      this.h.cards.streak.add(x + dx * d, y + e * d, z + dz * d, { life: t, w0: 0.055, w1: 0.02, h0: 0.2 * d, h1: 0.4 * d, a: pal.core, b: pal.edge, mode: MODE.ALONG, ax: -dx, ay: -e, az: -dz, vx: (-dx * d) / t, vy: (-e * d) / t, vz: (-dz * d) / t })
    }
  }
  private fireRing(x: number, y: number, z: number, r: number, hgt: number, n: number, turn: number, pal: Pal = FIRE): void {
    if (!this.h.footing(x, y, z)) return
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + turn, e = 0.75 + 0.35 * Math.sin(k * 5.1 + turn * 2)
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
      this.h.cards.flame.now(px, this.h.groundAt(px, pz, y) - 0.05, pz, hgt * 0.6 * e, hgt * e, MODE.UP, 0, 1, 0, 0, 0.12, k * 1.7, pal.core, pal.edge, 0, 1.5)
    }
  }
  /** A burning star: boiling skin, halo, arcs of fire that leave the skin and fall back. rich 0..1 */
  star(x: number, y: number, z: number, r: number, pal: Pal, seed: number, rich: number): void {
    const h = this.h, t = h.time
    h.suns.now(x, y, z, r, pal, seed)
    h.cards.glow.now(x, y, z, r * 5.2, r * 5.2, MODE.FACE, 0, 1, 0, 0, 0.05, seed, pal.mid, pal.edge, 1, 0.55)
    if (rich <= 0.05) return
    h.cards.star.now(x, y, z, r * 4.3, r * 4.3, MODE.FACE, 0, 1, 0, t * 0.5, 0.3, seed, pal.mid, pal.edge, 0.85, 0.42 * rich)
    // prominences
    for (let k = 0; k < 7; k++) {
      const a = k * 2.4 + seed, e = Math.sin(k * 1.9 + seed) * 0.8, c = Math.sqrt(1 - e * e), life = (t * 0.45 + k * 0.143) % 1
      const wide = 0.5 + 0.16 * (k % 3), hi = r * (0.25 + 0.45 * Math.sin(life * 3.14)) * rich
      const ux = Math.cos(a) * c, uz = Math.sin(a) * c
      // a side vector on the skin
      const sx = -uz, sz = ux, l = Math.hypot(sx, sz) || 1
      for (let i = 0; i < 12; i++) {
        const q = i / 11, b = (q - 0.5) * 2 * wide, up = r * 0.97 + Math.sin(q * 3.14) * hi, co = Math.cos(b), si = Math.sin(b)
        L[i * 3] = x + (ux * co + (sx / l) * si) * up
        L[i * 3 + 1] = y + e * co * up + si * up * 0.25
        L[i * 3 + 2] = z + (uz * co + (sz / l) * si) * up
      }
      h.strips.lineNow(L, 12, r * 0.1 * Math.sin(life * 3.14) + 0.02, pal, seed + k, STRIP.TRAIL, 0.4, 0.95)
    }
    h.light(x, y, z, pal.light, 50 + r * 60, 10 + r * 6)
  }
  private sunDisc(x: number, y: number, z: number, dx: number, dy: number, dz: number, r: number, core: number, u: number, seed: number): void {
    const h = this.h, t = h.time
    h.plates.now(PLATE.SUN, x, y, z, r * 1.5, SUNP.core, SUNP.edge, 0, seed, 0.95 * Math.min(1, u * 3), t * 0.8, 1, 0, dx, dy + 0.001, dz)
    h.plates.now(PLATE.SUN, x + dx * 0.35, y + dy * 0.35, z + dz * 0.35, r * 0.85, SUNP.core, SUNP.mid, 0, seed + 2, 0.8 * Math.min(1, u * 3), -t * 1.3, 1, 0, dx, dy + 0.001, dz)
    h.suns.now(x, y, z, core, SUNP, seed)
    h.cards.glow.now(x, y, z, core * 7, core * 7, MODE.FACE, 0, 1, 0, 0, 0.05, seed, SUNP.mid, SUNP.edge, 1, 0.55)
  }
  private shardHalo(x: number, y: number, z: number, u: number, seed: number): void {
    const t = this.h.time
    for (let k = 0; k < 10; k++) {
      const a = t * (1.6 + u * 2.5) + k * 0.628 + seed, d = 1.75 - u * 0.5, e = Math.min(1, u * 4) * (0.75 + (k % 3) * 0.2)
      this.h.solid[k % 2 ? 'crystal0' : 'crystal1'].along(x + Math.cos(a) * d, y + 0.5 + (k % 5) * 0.42 + Math.sin(t * 2 + k) * 0.1, z + Math.sin(a) * d, Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35, a, e, e * 0.62, e, 1, 1, 1)
    }
  }
  /** Bands of water that climb around a point. */
  private waterRing(x: number, y: number, z: number, r: number, u: number, seed: number): void {
    const t = this.h.time * 3.4
    for (let b = 0; b < 3; b++) this.h.tubes.now((q, o) => {
      const a = q * 5.6 + t + b * 2.094 + seed
      o.set(x + Math.cos(a) * r * (1 - q * 0.25), y + 0.06 + q * r * 1.15 * Math.min(1, u * 1.4), z + Math.sin(a) * r * (1 - q * 0.25))
    }, q => r * 0.075 * Math.sin(clamp01(q * 0.98 + 0.02) * 3.1416) ** 0.6 + 0.003, SEA.mid)
  }
  private stonesUp(x: number, y: number, z: number, u: number, k0: number): void {
    if (!this.h.footing(x, y, z)) return
    const h = this.h, t = h.time
    for (let k = 0; k < 14; k++) {
      const a = t * (1.3 + u * 2.6) + k * 0.449, d = (2.5 - u * 0.9) * (0.75 + k0 * 0.25), c = rockColor(k), e = (0.15 + (k % 4) * 0.07) * Math.min(1, u * 4) * k0
      h.solid[k % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * d, y + u * (0.35 + (k % 3) * 0.75) + 0.1, z + Math.sin(a) * d, a, a * 1.3, k, e, e, e, c[0], c[1], c[2])
    }
  }
  /** The lightning spear with its two coils. k: size, 1 is 3.6 m long. */
  private lance(x: number, y: number, z: number, dx: number, dy: number, dz: number, k: number, seed: number, bright: number): void {
    const h = this.h, t = h.time
    h.energy.lance.along(x, y, z, dx, dy, dz, t * 7, k * 1.25, k * 1.15, k * 1.25, VOLT.mid[0] * 0.75, VOLT.mid[1] * 0.75, VOLT.mid[2] * 0.75)
    h.energy.lance.along(x, y, z, dx, dy, dz, t * 7 + 1.571, k * 1.25, k * 1.15, k * 1.25, VOLT.mid[0] * 0.75, VOLT.mid[1] * 0.75, VOLT.mid[2] * 0.75)
    F.set(dx, dy, dz).normalize()
    X.set(-F.z, 0, F.x).normalize()
    Y.crossVectors(X, F)
    for (let c = 0; c < 2; c++) {
      for (let i = 0; i < 16; i++) {
        const q = i / 15, a = q * 13 + t * 16 + c * 3.14, w = k * 0.34 * (0.35 + 0.65 * Math.sin(q * 3.1)), l = (q - 0.5) * 3.7 * k
        L[i * 3] = x + F.x * l + (X.x * Math.cos(a) + Y.x * Math.sin(a)) * w
        L[i * 3 + 1] = y + F.y * l + (X.y * Math.cos(a) + Y.y * Math.sin(a)) * w
        L[i * 3 + 2] = z + F.z * l + (X.z * Math.cos(a) + Y.z * Math.sin(a)) * w
      }
      h.strips.lineNow(L, 16, 0.045 * k, VOLT, seed + c, STRIP.TRAIL, 0.7, bright)
    }
    h.cards.glow.now(x + dx * k, y + dy * k, z + dz * k, 2.6 * k, 2.6 * k, MODE.FACE, 0, 1, 0, 0, 0.1, seed, VOLT.mid, VOLT.edge, 1, 0.5 * bright)
    h.light(x, y, z, VOLT.light, 50 * bright, 11)
  }

  // --- blasts ----------------------------------------------------------------------------------------------------------
  /** A blast of the sim. True when this file draws it. g: floor height. */
  blast(world: World, e: SimEvent, f: Fighter | undefined, ab: Ability | undefined, shot: Key | undefined, g: number): boolean {
    const key = shot ?? this.keyOf(ab)
    if (!f || !key) return false
    const c = this.casts[f.id]
    const { x, y, z } = e, r = e.a
    switch (key) {
      case 'phoenix': case 'sundive':
        if (r < 4) return false
        this.diveLand(x, g, z, r, key === 'phoenix', f)
        return true
      case 'sunfall':
        if (!shot) return false
        this.sunLand(x, y, z, g, r)
        return true
      case 'nova': {
        const now = this.scenes.find(s => s.key === 'nova' && s.who === f.id && s.t < 2.4)
        if (r > 14 && c) c.boom = true
        if (r > 14) this.novaBurst(x, y, z, g, r, f.id)
        else if (now) this.v.groundRing(x, g, z, r, FIRE, 0.45)
        return true
      }
      case 'glacier':
        this.glacier(x, g, z, r, f)
        return true
      case 'freeze': {
        const s = this.scenes.find(q => q.key === 'freeze' && q.who === f.id && q.t < 3)
        if (!s) this.freezeWave(x, g, z, 14, f)
        else if (r > 13.5 && s.t > 0.4) this.shatter(s)
        else if (s.t > 0.1) this.h.cards.ring.add(x, g + 0.3, z, { life: 0.4, w0: r * 2, w1: r * 0.6, a: ICE.core, b: ICE.mid, mode: MODE.FLAT, ay: 1, add: 0.3, alpha: 0.6 })
        return true
      }
      case 'eye': {
        const s = this.scenes.find(q => q.key === 'eye' && q.who === f.id && q.t < 3.4)
        if (!s) this.storm(x, g, z, r, f)
        else if (s.t > 0.6 && this.isLast(world, e, f)) this.stormBurst(s)
        else if (s.t > 0.05) this.thunder(x + S() * r * 0.7, g, z + S() * r * 0.7, 15, 0.2, VOLT, 0.18)
        return true
      }
      case 'erupt': {
        const s = this.scenes.find(q => q.key === 'erupt' && q.who === f.id && q.t < 1.4)
        const s2 = s ?? this.volcano(x, g, z, f)
        if (r > 8) this.eruptBoom(s2)
        else if (s2.t > 0.05) this.lavaBurst(s2, 0.6)
        return true
      }
      case 'breaker': case 'meteor':
        this.worldBreak(x, g, z, r, key === 'breaker')
        return true
      case 'spear':
        if (!shot) return false
        this.spearLand(x, y, z, g, r)
        return true
      case 'piercer':
        this.v.windBurst(x, y, z, r * 0.8)
        this.v.shell(x, y, z, r, VOLT, 0.35)
        this.flash(x, y, z, 2.2, VOLT, 0.4)
        this.crawl(x, g, z, r, 7, VOLT, 0.09, 0.28)
        this.thunder(x, g, z, 13, 0.2, VOLT, 0.18)
        this.h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 0.8, life: 5, color: SOIL, alpha: 0.85, glow: VOLT.edge, glowLife: 1 })
        return true
      default:
        return false
    }
  }
  private skyT = new Map<number, number>()
  /**
   * A super that goes off in the air, with nothing under it. Everything flies to all sides of a ball: no lava, no cracks, no walls.
   * Burning pieces fall down to the real floor, however deep it is. True when this file draws it.
   */
  sky(e: SimEvent, f: Fighter | undefined, ab: Ability | undefined, shot: Key | undefined): boolean {
    const key = shot ?? this.keyOf(ab)
    if (!f || !key || ((key === 'sunfall' || key === 'spear') && !shot) || e.a < 2.5) return false
    const h = this.h, v = this.v, { x, y, z } = e, r = Math.min(e.a, 11), pal = this.pal(key), c = this.casts[f.id]
    if (key === 'nova' && c && e.a > 14) c.boom = true
    const last = this.skyT.get(f.id) ?? -9
    const again = h.time - last < 0.9 && h.time >= last
    if (!again || e.a > 10) this.skyT.set(f.id, h.time)
    if (again && e.a <= 10) {
      v.shell(x, y, z, r * 0.8, pal, 0.25)
      v.pieces(x, y, z, 0.8, pal)
      return true
    }
    this.flash(x, y, z, r * 0.62, pal, 0.85)
    v.ballBurst(x, y, z, Math.min(7, r * 0.8), pal, true)
    v.shell(x, y, z, r * 0.95, pal, 0.4)
    this.after(0.07, () => v.shell(x, y, z, r * 0.7, key === 'nova' ? SUNP : pal, 0.45))
    // rings in the picture plane and long rays: the force has no side
    for (let k = 0; k < 2; k++) h.cards.ring.add(x, y, z, { life: 0.42 + k * 0.14, delay: k * 0.06, w0: r * 0.4, w1: r * (2.6 + k * 0.9), a: pal.core, b: pal.edge, add: 0.55, alpha: 0.9 - k * 0.25 })
    for (let k = Math.round((16 + r * 2) * h.amount); k > 0; k--) {
      const a = R() * 6.283, q = S(), w = Math.sqrt(1 - q * q), sp = r * (2.4 + R() * 2)
      h.cards.streak.add(x + Math.cos(a) * w * r * 0.2, y + q * r * 0.2, z + Math.sin(a) * w * r * 0.2, { life: 0.35 + R() * 0.3, w0: 0.1 + r * 0.014, w1: 0.03, h0: 1 + r * 0.22, h1: 0.6, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: Math.cos(a) * w * sp, vy: q * sp, vz: Math.sin(a) * w * sp, drag: 2.8 })
    }
    if (pal.kind === 'fire') {
      const floor = h.floorUnder(x, y, z, 60) ?? -99
      for (let k = 0; k < 7; k++) this.bomb(x, y, z, S() * 11, 2 + R() * 9, S() * 11, 0.2 + R() * 0.18, floor)
      if (key === 'phoenix' || key === 'sundive' || key === 'flock') this.feathers(x, y, z, 30, r * 0.5, pal)
    } else if (pal.kind === 'lightning' || pal.kind === 'air') {
      for (let k = 0; k < 9; k++) {
        const a = R() * 6.283, q = S(), w = Math.sqrt(1 - q * q)
        v.bolt(x, y, z, x + Math.cos(a) * w * r * 1.3, y + q * r * 1.3, z + Math.sin(a) * w * r * 1.3, VOLT, 0.1, 0.2 + R() * 0.12)
      }
    }
    return true
  }
  private isLast(world: World, e: SimEvent, f: Fighter): boolean {
    // the big blast is the one without a running zone at its place, or with a zone that is almost over
    for (const z of world.zones) if (z.owner === f.id && Math.abs(z.x - e.x) < 0.05 && Math.abs(z.z - e.z) < 0.05 && z.left > 1) return false
    return true
  }

  /** PHOENIX DIVE and SUN DIVE: fire walls run out, the bird flies up out of the crater. */
  private diveLand(x: number, g: number, z: number, r: number, phoenix: boolean, f: Fighter): void {
    const h = this.h, v = this.v, pal = phoenix ? FIRE : SUNP
    this.flash(x, g + 1, z, r * 0.6, pal, 0.8)
    this.scene('land', x, g, z, r, phoenix ? 5.5 : 4.5, pal, { s: phoenix ? 1 : 0, fx: -Math.sin(f.facing), fz: -Math.cos(f.facing) })
    this.ringOut(x, g + 0.2, z, r * 1.25, pal, 0.5)
    v.pebbles(x, g, z, 22, 9, 0.24)
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.05, life: 9, color: SOIL, alpha: 0.95, glow: FIRE.edge, glowLife: 2.6 })
    h.decals.add(x, g, z, { tile: TILE.SCORCH, r: r * 0.95, life: 10, color: [0.012, 0.009, 0.012], alpha: 0.85, glow: FIRE.edge, glowLife: 3 })
    for (let k = Math.round(26 * h.amount); k > 0; k--) {
      const a = R() * 6.283, sp = r * (0.9 + R() * 1.5)
      h.blobs.add(x + Math.cos(a), g + 0.4, z + Math.sin(a), { pal, r0: 0.35 + R() * 0.3, r1: 0.6 + R() * 0.5, life: 0.4 + R() * 0.35, vx: Math.cos(a) * sp, vy: 3 + R() * 9, vz: Math.sin(a) * sp, drag: 2.6, g: 2, stretch: 0.6, amp: 0.45, hold: 0.2, heat: 0.1 })
    }
    this.feathers(x, g + 2.5, z, phoenix ? 34 : 12, 3, pal)
    v.embers(x, g + 1, z, 30, 7, 3)
    if (!phoenix) for (let k = 0; k < 3; k++) this.after(k * 0.07, () => this.ringOut(x, g + 0.4 + k * 0.6, z, r * (1.2 - k * 0.25), SUNP, 0.45))
  }

  /** SUN FALL: the sun breaks open on the floor. */
  private sunLand(x: number, y: number, z: number, g: number, r: number): void {
    const h = this.h, v = this.v
    this.flash(x, y, z, r * 0.75, SUNP, 0.85)
    v.shell(x, y, z, r * 0.95, SUNP, 0.42)
    this.scene('sunfall', x, g, z, r, 7, SUNP, { s: y - g < 3 ? 1 : 0 })
    this.ringOut(x, g + 0.25, z, r * 1.5, SUNP, 0.55)
    h.cards.ring.add(x, y + 1, z, { life: 0.5, w0: r * 0.5, w1: r * 3, a: SUNP.core, b: SUNP.edge, add: 0.6 })
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.15, life: 10, color: SOIL, alpha: 0.95, glow: SUNP.edge, glowLife: 3 })
    h.decals.add(x, g, z, { tile: TILE.SCORCH, r, life: 11, color: [0.012, 0.009, 0.012], alpha: 0.9 })
    for (let k = Math.round(30 * h.amount); k > 0; k--) {
      const a = R() * 6.283, sp = r * (0.8 + R() * 1.3)
      h.blobs.add(x + Math.cos(a) * 0.8, y + 0.4, z + Math.sin(a) * 0.8, { pal: k % 3 ? FIRE : SUNP, r0: 0.4 + R() * 0.4, r1: 0.8 + R() * 0.7, life: 0.45 + R() * 0.45, vx: Math.cos(a) * sp, vy: 3 + R() * 11, vz: Math.sin(a) * sp, drag: 2.4, g: 1, stretch: 0.5, amp: 0.45, hold: 0.22, heat: 0.1 })
    }
    v.pebbles(x, g, z, 26, 10, 0.26)
    for (let k = 0; k < 8; k++) this.bomb(x, g + 1, z, S() * 7, 9 + R() * 5, S() * 7, 0.22 + R() * 0.16, g)
    v.embers(x, y + 1, z, 40, 8, 4)
  }

  private novaBurst(x: number, y: number, z: number, g: number, r: number, who: number): void {
    const h = this.h, v = this.v
    this.scene('nova', x, g, z, r, 9, NOVA, { who })
    h.cards.star.add(x, y + 3, z, { life: 0.3, w0: r * 0.9, w1: r * 1.8, a: WHITE, b: SUNP.mid, rot: R() * 6, add: 0.3 })
    h.cards.glow.add(x, y + 2, z, { life: 0.36, w0: r * 2, w1: r * 1.2, a: SUNP.core, b: SUNP.edge, alpha: 0.5 })
    v.shell(x, y + 1, z, r * 1.05, NOVA, 0.4)
    this.after(0.07, () => v.shell(x, y + 1, z, r * 0.86, SUNP, 0.5))
    this.after(0.16, () => v.shell(x, y + 1, z, r * 0.6, FIRE, 0.5))
    // rings that leave the star on three tilted planes
    for (const [ax, az, d] of [[0, 0, 0], [0.5, 0.2, 0.05], [-0.35, 0.5, 0.1]] as const) h.cards.ring.add(x, y + 2.4, z, { life: 0.75, delay: d, w0: 3, w1: r * 3.6, a: NOVA.core, b: SUNP.edge, mode: MODE.FLAT, ax, ay: 1, az, add: 0.6 })
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.1, life: 12, color: SOIL, alpha: 0.95, glow: SUNP.edge, glowLife: 4 })
    h.decals.add(x, g, z, { tile: TILE.SCORCH, r: r * 0.95, life: 13, color: [0.012, 0.009, 0.012], alpha: 0.95 })
    for (let k = Math.round(36 * h.amount); k > 0; k--) {
      const a = R() * 6.283, sp = r * (1.3 + R() * 1.4), d = 2.5 + R() * 2
      h.blobs.add(x + Math.cos(a) * d, g + 0.5, z + Math.sin(a) * d, { pal: k % 3 ? FIRE : SUNP, r0: 0.6 + R() * 0.5, r1: 1.2 + R() * 1.1, life: 0.55 + R() * 0.55, vx: Math.cos(a) * sp, vy: 2 + R() * 12, vz: Math.sin(a) * sp, drag: 2.1, g: -1, stretch: 0.4, amp: 0.45, hold: 0.2, heat: 0.1 })
    }
    for (let k = Math.round(44 * h.amount); k > 0; k--) {
      const a = R() * 6.283, e = R() * 0.9, sp = 26 + R() * 16
      h.cards.streak.add(x, y + 2, z, { life: 0.4 + R() * 0.3, w0: 0.24, w1: 0.05, h0: 3, h1: 1.4, a: NOVA.core, b: SUNP.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: e * sp, vz: Math.sin(a) * sp, drag: 2.6, follow: true, add: 0.5 })
    }
    this.slabs(x, g, z, [[4, 9, 1.0], [7.4, 14, 0.9], [11, 18, 0.72]], 0.04, 1.5, 0.75)
    v.pebbles(x, g, z, 40, 14, 0.3)
    for (let k = 0; k < 10; k++) this.bomb(x + S() * 3, g + 2, z + S() * 3, S() * 11, 10 + R() * 7, S() * 11, 0.28 + R() * 0.2, g)
    h.flash(x, y + 3, z, 0xffffff, 520, 44, 0.9)
    h.punch = 1
  }

  private glacier(x: number, g: number, z: number, r: number, f: Fighter): void {
    const h = this.h, v = this.v
    let fx = x - f.pos.x, fz = z - f.pos.z
    const l = Math.hypot(fx, fz) || 1
    fx /= l
    fz /= l
    this.scene('glacier', x, g, z, r, 6.5, FROST, { fx, fz })
    this.flash(x, g + 1.6, z, r * 0.55, ICE, 0.6)
    const stay = 1.45
    // the heart of the mountain stands behind the enemy, so he stays in sight
    this.rise('berg', x + fx * 1.7, g - 0.4, z + fz * 1.7, 5.6, 8.6, 0.05, fx, fz, 0, stay + 0.2, 1, ICEC, 0.13)
    for (let k = 0; k < 7; k++) {
      const a = k * 0.898 + 0.3, d = r * 0.42, ox = Math.cos(a), oz = Math.sin(a), far = 0.65 + 0.35 * (ox * fx + oz * fz)
      this.rise('berg', x + ox * d + fx, g - 0.4, z + oz * d + fz, 3.6, (4.4 + R() * 1.6) * (0.55 + far * 0.6), 0.3 + R() * 0.12, ox, oz, 0.03 + k * 0.012, stay + R() * 0.15, 1, ICEC, 0.14)
    }
    for (let k = 0; k < 13; k++) {
      const a = (k / 13) * 6.283 + R() * 0.2, d = r * (0.68 + R() * 0.1), ox = Math.cos(a), oz = Math.sin(a)
      this.rise('berg', x + ox * d, g - 0.3, z + oz * d, 2.1 + R() * 0.7, 1.9 + R() * 1.4, 0.5 + R() * 0.2, ox, oz, 0.07 + R() * 0.06, stay + R() * 0.25, 1, ICEC, 0.13)
    }
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * 6.283 + R() * 0.3, d = r * (0.88 + R() * 0.16), ox = Math.cos(a), oz = Math.sin(a)
      this.rise(k % 2 ? 'crystal0' : 'crystal1', x + ox * d, g - 0.1, z + oz * d, 2.2 + R(), 0.9 + R() * 0.7, 0.6, ox, oz, 0.12 + R() * 0.08, stay + 1.2 + R() * 0.8, 0)
    }
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.1, life: 7, color: [0.05, 0.12, 0.2], alpha: 0.8, glow: ICE.edge, glowLife: 0.8 })
    v.shards(x, g + 1, z, 26, 10, 0.4, g)
    this.ringOut(x, g + 0.2, z, r * 1.3, ICE, 0.45)
    for (let k = Math.round(20 * h.amount); k > 0; k--) {
      const a = R() * 6.283
      h.blobs.add(x + Math.cos(a) * r * 0.5, g + 0.3, z + Math.sin(a) * r * 0.5, { pal: STEAM, lit: 1, r0: 0.4, r1: 1.2, life: 0.8 + R() * 0.5, vx: Math.cos(a) * 7, vy: 0.8 + R(), vz: Math.sin(a) * 7, drag: 2.6, amp: 0.4, flow: 0.12, hold: 0.25 })
    }
    this.after(stay, () => {
      this.flash(x, g + 2.5, z, r * 0.42, ICE, 0.35)
      v.shell(x, g + 1.5, z, r * 0.9, ICE, 0.35)
      this.ringOut(x, g + 0.3, z, r * 1.4, ICE, 0.5)
    })
  }

  private freezeWave(x: number, g: number, z: number, r: number, f: Fighter): void {
    const h = this.h, v = this.v
    this.scene('freeze', x, g, z, r, 7, FROST, { who: f.id, step: 0 })
    this.flash(x, g + 1.2, z, 5, ICE, 0.7)
    v.shell(x, g + 1, z, r * 0.6, ICE, 0.4)
    this.ringOut(x, g + 0.2, z, r * 1.05, ICE, 0.55)
    // ice grows where the wave has passed
    for (let k = 0; k < 74; k++) {
      const q = Math.sqrt((k + 6) / 80), a = k * 2.39996, d = q * r * 0.97, ox = Math.cos(a), oz = Math.sin(a)
      const px = x + ox * d, pz = z + oz * d, big = k % 7 === 0
      this.rise(big ? 'berg' : k % 2 ? 'crystal0' : 'crystal1', px, h.groundAt(px, pz, g) - 0.12, pz, big ? 2.2 + R() * 0.8 : 1.8 + R() * 1.6, big ? 1.5 + R() * 1.2 : 0.6 + R() * 0.7, 0.35 + R() * 0.3, ox, oz, 0.55 * q ** 1.4 + R() * 0.04, 1.5 + R() * 0.12, 1, ICEC, 0.12)
    }
    // snow that hangs in the air and does not fall
    for (let k = Math.round(90 * h.amount); k > 0; k--) {
      const a = R() * 6.283, d = r * Math.sqrt(R())
      h.cards.dot.add(x + Math.cos(a) * d, g + 0.3 + R() * 4.5, z + Math.sin(a) * d, { life: 1.5 + R() * 0.5, delay: (d / r) * 0.5, w0: 0.09 + R() * 0.08, w1: 0.1, a: ICE.core, b: ICE.mid, add: 0.5, vy: -0.05 })
    }
  }
  private shatter(s: Scene): void {
    if (s.step >= 2) return
    s.step = 2
    const { x, g, z, r } = s, h = this.h, v = this.v
    for (const q of this.rises) if (q.on && q.burst && Math.hypot(q.x - x, q.z - z) < r + 1 && q.kind !== 'slab') q.life = Math.min(q.life, q.t - q.wait + Math.hypot(q.x - x, q.z - z) * 0.012)
    this.flash(x, g + 1.4, z, r * 0.45, ICE, 0.6)
    v.shell(x, g + 1, z, r, ICE, 0.45)
    this.ringOut(x, g + 0.3, z, r * 1.2, ICE, 0.5)
    v.shards(x, g + 1, z, 30, 14, 0.34, g)
    for (let k = Math.round(50 * h.amount); k > 0; k--) {
      const a = R() * 6.283, d = r * Math.sqrt(R()), sp = 9 + R() * 8
      h.cards.streak.add(x + Math.cos(a) * d, g + 0.4 + R() * 2, z + Math.sin(a) * d, { life: 0.3 + R() * 0.2, w0: 0.13, w1: 0.03, h0: 0.9, h1: 0.5, a: ICE.core, b: ICE.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: 3 + R() * 6, vz: Math.sin(a) * sp, drag: 3, g: 8, follow: true, add: 0.4 })
    }
  }

  private storm(x: number, g: number, z: number, r: number, f: Fighter): void {
    const h = this.h, v = this.v
    this.scene('eye', x, g, z, r, 6, THUNDER, { who: f.id })
    this.flash(x, g + 1.5, z, 5, VOLT, 0.7)
    this.thunder(x, g, z, 16, 0.42, VOLT, 0.28)
    this.crawl(x, g, z, r * 0.8, 9, VOLT, 0.12, 0.3)
    this.ringOut(x, g + 0.2, z, r * 1.15, VOLT, 0.5)
    v.pebbles(x, g, z, 30, 10, 0.26)
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 0.8, life: 9, color: SOIL, alpha: 0.9, glow: VOLT.edge, glowLife: 2.4 })
  }
  private stormBurst(s: Scene): void {
    if (s.step >= 2) return
    s.step = 2
    s.s = s.t
    s.life = s.t + 3.2
    const { x, g, z, r } = s, h = this.h, v = this.v
    this.flash(x, g + 4, z, r * 0.7, VOLT, 0.85)
    v.shell(x, g + 3, z, r * 0.95, VOLT, 0.45)
    h.cards.ring.add(x, g + 14, z, { life: 0.8, w0: 8, w1: 46, a: AIR.core, b: THUNDER.mid, mode: MODE.FLAT, ay: 1, add: 0.3 })
    this.ringOut(x, g + 0.3, z, r * 1.6, AIR, 0.6)
    this.thunder(x, g, z, 18, 0.55, VOLT, 0.32)
    this.crawl(x, g, z, r, 10, VOLT, 0.13, 0.34)
    for (let k = 0; k < 36; k++) {
      const a = R() * 6.283, sp = 8 + R() * 12
      h.bit(k % 4 === 0 ? 'slab' : k % 2 ? 'rock0' : 'rock1', x + Math.cos(a) * r * 0.6, g + 2 + R() * 9, z + Math.sin(a) * r * 0.6, Math.cos(a) * sp, 2 + R() * 8, Math.sin(a) * sp, 0.2 + R() * 0.4, 2, rockColor(k), g)
    }
    for (let k = 0; k < 14; k++) v.swirl(x, g + 0.6 + R() * 7, z, r * (0.7 + R() * 0.6), AIR, 0.5, true, 0.12)
    v.leaves(x, g + 3, z, 26, 12)
  }

  private volcano(x: number, g: number, z: number, f: Fighter): Scene {
    const h = this.h
    this.v.slam(x, g, z, 4, FIRE)
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: 9.5, life: 11, color: SOIL, alpha: 0.95, glow: FIRE.edge, glowLife: 4 })
    h.decals.add(x, g, z, { tile: TILE.SCORCH, r: 8, life: 12, color: [0.012, 0.009, 0.012], alpha: 0.9, glow: FIRE.edge, glowLife: 3 })
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * 6.283 + R() * 0.2, d = 5.2 + R() * 1.2, c = rockColor(k)
      this.rise('spire', x + Math.cos(a) * d, g - 0.2, z + Math.sin(a) * d, 0.5 + R() * 0.3, 1.2 + R() * 1.3, 0.5, Math.cos(a), Math.sin(a), R() * 0.1, 2.6 + R() * 0.5, 0, [c[0] * 0.5, c[1] * 0.45, c[2] * 0.45])
    }
    return this.scene('erupt', x, g, z, 8.5, 8, FIRE, { who: f.id })
  }
  private eruptBoom(s: Scene): void {
    const { x, g, z } = s, h = this.h, v = this.v, y = g + 2.6
    this.flash(x, y + 0.6, z, 5.2, SUNP, 0.85)
    h.cards.ring.add(x, y + 0.4, z, { life: 0.55, w0: 3, w1: 19, a: SUNP.core, b: FIRE.edge, mode: MODE.FLAT, ay: 1, add: 0.5 })
    this.ringOut(x, g + 0.2, z, 11, FIRE, 0.55)
    this.lavaBurst(s, 1.6)
    s.s = Math.max(s.s, 2)
    v.pebbles(x, y, z, 26, 11, 0.24, g)
    v.embers(x, y + 1, z, 40, 10, 3)
  }
  private lavaBurst(s: Scene, k: number): void {
    const { x, g, z } = s, h = this.h, y = g + 2.7
    for (let i = Math.round(6 * k); i > 0; i--) {
      const a = R() * 6.283, sp = 2.4 + R() * 5
      this.bomb(x + Math.cos(a) * 0.6, y, z + Math.sin(a) * 0.6, Math.cos(a) * sp, 11 + R() * 6, Math.sin(a) * sp, 0.24 + R() * 0.24, g)
    }
    for (let i = Math.round(14 * k * h.amount); i > 0; i--) h.blobs.add(x + S() * 0.8, y, z + S() * 0.8, { pal: i % 3 ? FIRE : SUNP, r0: 0.34 + R() * 0.2, r1: 0.5 + R() * 0.4, life: 0.6 + R() * 0.4, vx: S() * 3.4, vy: 10 + R() * 8 * k, vz: S() * 3.4, drag: 1, g: 11, stretch: 0.8, amp: 0.4, hold: 0.35, heat: 0.1 })
    h.cards.star.add(x, y + 0.4, z, { life: 0.12, w0: 2.4 * k, w1: 4 * k, a: WHITE, b: FIRE.mid, rot: R() * 6, add: 0.2 })
    h.flash(x, y + 1, z, FIRE.light, 130 * k, 18, 0.35)
  }

  /** Rings of floor plates that tilt up. rings: distance, count, size. run: seconds per metre. */
  private slabs(x: number, g: number, z: number, rings: readonly (readonly [number, number, number])[], run: number, stay: number, lean: number): void {
    for (const [d, n, s] of rings) {
      const off = R()
      for (let k = 0; k < n; k++) {
        const a = ((k + off) / n) * 6.283 + S() * 0.05, ox = Math.cos(a), oz = Math.sin(a), px = x + ox * d, pz = z + oz * d, c = rockColor(k + n), w = s * (0.85 + R() * 0.4)
        this.rise('slab', px, this.h.groundAt(px, pz, g), pz, w * 1.25, w * 1.5, lean + S() * 0.16, ox, oz, d * run, stay + R() * 0.3, 0, c, 0.14)
      }
    }
  }
  private worldBreak(x: number, g: number, z: number, r: number, huge: boolean): void {
    const h = this.h, v = this.v
    this.scene(huge ? 'breaker' : 'meteor', x, g, z, r, huge ? 8 : 6, DUST)
    this.flash(x, g + 1, z, huge ? 9 : 5.5, AMBER, huge ? 1 : 0.8)
    v.shell(x, g + 0.6, z, r * 0.62, AMBER, 0.42)
    this.ringOut(x, g + 0.25, z, r * 1.25, AMBER, 0.55)
    if (huge) this.after(0.09, () => this.ringOut(x, g + 0.4, z, r * 0.9, AMBER, 0.55))
    this.slabs(x, g, z, huge ? [[3.2, 8, 0.95], [6.2, 13, 1.1], [9.6, 18, 1.1], [13, 24, 0.95]] : [[2.4, 7, 0.75], [4.6, 12, 0.8], [6.9, 17, 0.7]], 0.032, huge ? 1.7 : 1.3, 0.72)
    const teeth = huge ? 16 : 9
    for (let k = 0; k < teeth; k++) {
      const a = (k / teeth) * 6.283 + R() * 0.25, d = r * (huge ? 0.5 : 0.42), c = rockColor(k)
      this.rise('spire', x + Math.cos(a) * d, g - 0.3, z + Math.sin(a) * d, 0.55 + R() * 0.35, 1.5 + R() * (huge ? 1.7 : 1), 0.55, Math.cos(a), Math.sin(a), d * 0.03, (huge ? 1.8 : 1.3) + R() * 0.3, 0, c)
    }
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.1, life: 12, color: SOIL, alpha: 0.95, glow: AMBER.edge, glowLife: 3 })
    h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 0.55, life: 12, color: SOIL, alpha: 0.95, glow: AMBER.mid, glowLife: 2.4 })
    h.decals.add(x, g, z, { tile: TILE.DUST, r: r * 1.2, life: 9, color: [0.3, 0.24, 0.19], alpha: 0.6 })
    v.pebbles(x, g, z, huge ? 46 : 26, huge ? 13 : 9, huge ? 0.34 : 0.26)
    for (let k = Math.round((huge ? 26 : 16) * h.amount); k > 0; k--) {
      const a = R() * 6.283
      h.blobs.add(x + Math.cos(a) * 1.6, g + 0.4, z + Math.sin(a) * 1.6, { pal: k % 2 ? DIRT : DUST, lit: 1, r0: 0.5, r1: 1.4 + R() * 0.8, life: 0.9 + R() * 0.7, vx: Math.cos(a) * r * 0.5, vy: 7 + R() * 9, vz: Math.sin(a) * r * 0.5, drag: 2, g: 6, amp: 0.42, flow: 0.12, hold: 0.25 })
    }
    if (huge) for (let k = 0; k < 9; k++) this.after(0.12 + k * 0.05, () => {
      // the pressure leaves through the cracks
      const a = R() * 6.283, d = 4 + R() * 9, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
      for (let i = Math.round(5 * h.amount); i > 0; i--) h.blobs.add(px, g + 0.1, pz, { pal: FIRE, r0: 0.3, r1: 0.18, life: 0.4 + R() * 0.2, delay: i * 0.02, vx: S(), vy: 8 + R() * 6, vz: S(), drag: 1.5, stretch: 0.9, hold: 0.3 })
      v.pebbles(px, g, pz, 4, 7, 0.2)
    })
  }

  private spearLand(x: number, y: number, z: number, g: number, r: number): void {
    const h = this.h, v = this.v, low = y - g < 3
    this.flash(x, y, z, r * 0.8, VOLT, 0.85)
    v.shell(x, y, z, r, VOLT, 0.4)
    this.after(0.06, () => v.shell(x, y, z, r * 0.6, LIGHTNING, 0.35))
    this.scene('spear', x, low ? g : y, z, r, 2.8, VOLT, { s: low ? 1 : 0 })
    this.thunder(x, low ? g : y, z, 17, 0.6, VOLT, 0.32)
    this.after(0.09, () => this.thunder(x, low ? g : y, z, 17, 0.42, VOLT, 0.2))
    if (low) {
      this.crawl(x, g, z, r * 1.15, 10, VOLT, 0.15, 0.4)
      this.ringOut(x, g + 0.2, z, r * 1.3, VOLT, 0.5)
      h.decals.add(x, g, z, { tile: TILE.CRACK, r: r * 1.05, life: 8, color: SOIL, alpha: 0.95, glow: VOLT.edge, glowLife: 2.6 })
      this.slabs(x, g, z, [[1.9, 7, 0.55], [3.9, 11, 0.6]], 0.02, 0.9, 0.8)
      v.pebbles(x, g, z, 26, 10, 0.22)
      v.dust(x, g, z, 2)
    }
    for (let k = Math.round(26 * h.amount); k > 0; k--) {
      const a = R() * 6.283, e = low ? R() : S(), sp = 18 + R() * 12
      h.cards.streak.add(x, y, z, { life: 0.25 + R() * 0.2, w0: 0.14, w1: 0.02, h0: 1.6, h1: 0.8, a: VOLT.core, b: VOLT.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: e * sp * 0.8, vz: Math.sin(a) * sp, drag: 4, follow: true })
    }
  }

  // --- zones ---------------------------------------------------------------------------------------------------------------
  /** A pulsing zone. True when this file draws it. */
  zone(z: Zone, name: string | undefined, g: number, left: number): boolean {
    let key = this.zoneOf.get(z)
    if (!this.zoneOf.has(z)) {
      key = name ? KEY[name] : undefined
      this.zoneOf.set(z, key)
      if (this.zoneOf.size > 12) for (const q of this.zoneOf.keys()) {
        this.zoneOf.delete(q)
        break
      }
    }
    const s = key && this.scenes.find(q => q.key === key && q.who === z.owner && q.t < 5)
    if (key === 'nova' || key === 'freeze' || key === 'eye' || key === 'erupt') {
      if (s) {
        s.zone = z
        // the shapes end with the zone when the big hit came first
        if (key === 'freeze' && left < 0.05) this.shatter(s)
        if (key === 'eye' && left < 0.05) this.stormBurst(s)
        if (key === 'erupt' && s.step === 0 && s.t > 0.03) s.step = 1
      }
      void g
      return true
    }
    return false
  }

  // --- the falls: phoenix, comet, meteor --------------------------------------------------------------------------------------
  /** The body while it rises or falls. rising: the dash part. moved: metres since the last frame. */
  flight(world: World, f: Fighter, ab: Ability, rising: boolean, x: number, y: number, z: number, fx: number, fz: number, moved: number, dt: number): boolean {
    const key = this.keyOf(ab)
    if (key !== 'phoenix' && key !== 'sundive' && key !== 'breaker' && key !== 'meteor') return false
    const h = this.h, t = h.time
    const g = h.floorUnder(x, y, z, 40) ?? h.groundAt(x, z, y - 3)
    const land = ab.do.find(p => p.kind === 'blast')
    const r = land?.kind === 'blast' ? land.radius : 8
    const l = Math.hypot(f.vel.x, f.vel.y, f.vel.z) || 1, dx = f.vel.x / l, dy = f.vel.y / l, dz = f.vel.z / l
    const pal = key === 'phoenix' ? FIRE : key === 'sundive' ? SUNP : AMBER
    this.zoneRing(x, g, z, r, pal, rising ? 0.6 : 1)
    const c = this.casts[f.id]
    if (key === 'phoenix') {
      const open = rising ? 1 : 0
      const beat = t * (rising ? 15 : 5)
      this.bird(x - dx * 0.4, y + 1.0, z - dz * 0.4, rising ? 1.55 : 1.75, rising ? fx * 0.7 : dx + fx * 0.15, rising ? 0.55 : dy, rising ? fz * 0.7 : dz + fz * 0.15, 0, beat, rising ? 0.25 : 0.12, open ? 0.05 : 0.95, rising ? 0.65 : 0.08, 0.02, FIRE, c?.seed ?? 1)
      if (emitN(dt * (rising ? 40 : 60))) this.feathers(x, y + 1, z, 2, 1.6)
      for (let k = Math.round(Math.min(8, moved / 0.2) * h.amount); k > 0; k--) h.blobs.add(x + S() * 0.6, y + 0.8 + R() * moved, z + S() * 0.6, { pal: FIRE, r0: 0.42, r1: 0.16, life: 0.4 + R() * 0.25, vx: S() * 1.5, vy: rising ? -2 : 3, vz: S() * 1.5, drag: 2, stretch: 0.7, hold: 0.25, heat: 0.08 })
    } else if (key === 'sundive') {
      this.star(x, y + 0.9, z, rising ? 0.5 : 0.9, SUNP, c?.seed ?? 2, 0)
      if (!rising) for (let k = 0; k < 5; k++) {
        const a = k * 1.257 + t * 5
        h.blobs.now(x + Math.cos(a) * 0.5, y + 1.7, z + Math.sin(a) * 0.5, 0.6, k % 2 ? FIRE : SUNP, k + 1, 0.45, 1.8, 0.1, 0, 1, 0, 2, 0.1, 0.12)
      }
      h.plates.now(PLATE.SUN, x, y + 0.9 - dy * 0.4, z, 2.2, SUNP.core, SUNP.edge, 0, 1, 0.8, t * 2, 1, 0, dx, dy + 0.001, dz)
      for (let k = Math.round(Math.min(8, moved / 0.25) * h.amount); k > 0; k--) h.blobs.add(x + S() * 0.5, y + 0.9 + R() * moved, z + S() * 0.5, { pal: k % 2 ? SUNP : FIRE, r0: 0.45, r1: 0.18, life: 0.4 + R() * 0.2, vy: 2, vx: S(), vz: S(), stretch: 0.8, hold: 0.2 })
      if (emitN(dt * 40)) this.v.embers(x, y + 1, z, 2, 3)
    } else {
      // a mountain that falls: rock shell, fire in front, a long tail
      const k0 = key === 'breaker' ? 1.35 : 1
      if (rising) this.stonesUp(x, y, z, 1, 1.2 * k0)
      else {
        for (let k = 0; k < 16; k++) {
          const a = k * 2.4 + t * 2.4, e = -0.8 + (k / 15) * 1.6, d = Math.sqrt(1 - Math.min(0.95, e * e * 0.8)) * 1.05 * k0, cc = rockColor(k)
          h.solid[k % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * d, y + 0.8 + e * 1.05 * k0, z + Math.sin(a) * d, a, k, a * 0.5, 0.52 * k0, 0.48 * k0, 0.52 * k0, cc[0], cc[1], cc[2])
        }
        for (let k = 0; k < 8; k++) {
          const a = k * 0.785 + t * 3
          h.blobs.now(x + Math.cos(a) * 1.1 * k0, y + 0.7 + (k % 2) * 0.5, z + Math.sin(a) * 1.1 * k0, 0.75 * k0, k % 3 ? FIRE : SUNP, k, 0.5, 1.8, 0.1, Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3, 2.4, 0.1, 0.16)
        }
        h.cards.ring.now(x, y - 0.4, z, 5.4 * k0, 5.4 * k0, MODE.FLAT, 0, 1, 0, t * 9, 0.35, 2, SUNP.core, FIRE.edge, 0.5, 0.85)
        for (let k = Math.round(Math.min(9, moved / 0.22) * h.amount); k > 0; k--) h.blobs.add(x + S() * k0, y + 1.4 + R() * moved, z + S() * k0, { pal: k % 3 ? FIRE : ASH, lit: k % 3 ? 0 : 1, r0: 0.6 * k0, r1: 0.35, life: 0.45 + R() * 0.3, vy: 2, vx: S(), vz: S(), stretch: k % 3 ? 0.8 : 0, hold: 0.2 })
      }
      if (emitN(dt * 40)) this.v.pebbles(x, y, z, 1, 3, 0.16, g)
    }
    h.light(x, y + 1, z, pal.light, 90, 15)
    void world
    return true
  }

  // --- the sunlight beam ---------------------------------------------------------------------------------------------------------
  /** SOLAR FLARE. k: 1 new .. 0 over. True when drawn. */
  beam(f: Fighter, ab: Ability | undefined, bx: number, by: number, bz: number, len: number, half: number, k: number, dt: number): boolean {
    if (this.keyOf(ab) !== 'flare') return false
    const h = this.h, t = h.time, dx = f.cdx, dy = f.cdy, dz = f.cdz
    const s0 = 1.1, x = bx + dx * s0, y = by + dy * s0 + 0.05, z = bz + dz * s0
    const w = half * (k < 0.3 ? k / 0.3 : 1) * (1 + Math.sin(t * 55) * 0.05)
    this.sunDisc(x, y, z, dx, dy, dz, 0.7, 0.2, 1, 3)
    // the great disc stands around him like a gate of light
    h.plates.now(PLATE.SUN, x + dx * 0.6, y + 0.2, z + dz * 0.6, 3.5 + Math.sin(t * 9) * 0.08, SUNP.core, SUNP.edge, 0, 1, 0.9 * Math.min(1, k * 3), t * 0.5, 1, 0, dx, dy + 0.001, dz)
    h.plates.now(PLATE.SUN, x + dx * 2.2, y + 0.2, z + dz * 2.2, 2.4, SUNP.mid, SUNP.edge, 0, 4, 0.7 * Math.min(1, k * 3), -t * 0.8, 1, 0, dx, dy + 0.001, dz)
    h.beams.now(x, y, z, dx, dy, dz, len - s0, w * 0.82, SUNP, 1)
    F.set(dx, dy, dz)
    X.set(-dz, 0, dx).normalize()
    Y.crossVectors(X, F)
    // loops of fire that jump from the beam and run along it
    for (let q = 0; q < 7; q++) {
      const run = (t * 1.1 + q / 7) % 1, at = 2.5 + run * Math.min(34, len - 4), a = q * 2.4 + t * 0.7, hi = w * 0.8 + 0.9 + Math.sin(run * 3.14) * 1.9, wide = 1.4 + w * 1.2
      if (at > len - 1) continue
      for (let i = 0; i < 12; i++) {
        const u = i / 11, up = w * 0.8 + Math.sin(u * 3.14) * hi, along = at + (u - 0.5) * 2 * wide, b = a + (u - 0.5) * 0.9
        L[i * 3] = x + dx * along + (X.x * Math.cos(b) + Y.x * Math.sin(b)) * up
        L[i * 3 + 1] = y + dy * along + (X.y * Math.cos(b) + Y.y * Math.sin(b)) * up
        L[i * 3 + 2] = z + dz * along + (X.z * Math.cos(b) + Y.z * Math.sin(b)) * up
      }
      h.strips.lineNow(L, 12, 0.16 + w * 0.12, q % 2 ? FIRE : SUNP, q, STRIP.TRAIL, 0.35, 0.9)
    }
    for (let q = 0; q < 5; q++) {
      const at = ((t * 2.6 + q * 0.2) % 1) * len
      h.cards.ring.now(x + dx * at, y + dy * at, z + dz * at, w * 4.2, w * 4.2, MODE.FLAT, dx, dy + 0.001, dz, 0, 0.55, q, SUNP.core, SUNP.edge, 0.5, 0.8)
    }
    // where it lands
    const ex = bx + dx * len, ey = by + dy * len, ez = bz + dz * len
    h.cards.star.now(ex, ey, ez, w * 7, w * 7, MODE.FACE, 0, 1, 0, t * 7, 0.2, 1, WHITE, SUNP.edge, 0.4, 0.9)
    for (let q = emitN(dt * 60 * h.amount); q > 0; q--) h.blobs.add(ex + S() * w, ey + S() * w, ez + S() * w, { pal: q % 2 ? FIRE : SUNP, r0: 0.4, r1: 0.7, life: 0.35 + R() * 0.25, vx: -dx * 5 + S() * 7, vy: 2 + R() * 6, vz: -dz * 5 + S() * 7, drag: 3, stretch: 0.5, hold: 0.2 })
    for (let q = emitN(dt * 40 * h.amount); q > 0; q--) {
      const u = R() * len
      h.cards.streak.add(x + dx * u + S() * w * 1.4, y + dy * u + S() * w * 1.4, z + dz * u + S() * w * 1.4, { life: 0.2, w0: 0.07, w1: 0.02, h0: 1.8, h1: 0.8, a: SUNP.core, b: SUNP.edge, mode: MODE.ALONG, ax: dx, ay: dy, az: dz, vx: dx * 22, vy: dy * 22, vz: dz * 22 })
    }
    // the floor under the beam glows
    if (emitN(dt * 16)) {
      const u = 3 + R() * Math.max(1, Math.min(len, 26) - 3), px = bx + dx * u, pz = bz + dz * u, g = h.groundAt(px, pz, by - 1)
      if (by + dy * u - g < 3) this.scar(px, g + 0.06, pz, 1.5, Math.atan2(dz, dx) + S() * 0.2, 0.22, 2.6, SUNP.core, SUNP.edge)
    }
    for (const u of [0.1, 0.4, 0.9]) h.light(bx + dx * len * u, by + dy * len * u + 0.5, bz + dz * len * u, SUNP.light, 90 * Math.min(1, k * 3), 13)
    return true
  }

  // --- shots ----------------------------------------------------------------------------------------------------------------------
  /** A shot of a super or of an upgraded skill. True when drawn. */
  shot(sh: Shot, shape: string, moved: number, age: number, dt: number): boolean {
    const key = this.shotKey(sh, shape)
    if (!key) return false
    const h = this.h, v = this.v, t = h.time
    const { x, y, z, dx, dy, dz } = sh
    const l = Math.hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, rx = -fz, rz = fx
    const pop = Math.min(1, age * 7 + 0.15)
    switch (key) {
      case 'sunfall':
        this.star(x, y, z, sh.r, SUNP, sh.id, 1)
        for (let k = emitN(dt * 60 * h.amount); k > 0; k--) h.blobs.add(x - dx * sh.r * 0.6 + S() * sh.r * 0.7, y - dy + S() * sh.r * 0.7, z - dz * sh.r * 0.6 + S() * sh.r * 0.7, { pal: k % 2 ? FIRE : SUNP, r0: 0.5, r1: 0.2, life: 0.4 + R() * 0.25, vx: dx * 4 + S(), vy: dy * 4 + 1, vz: dz * 4 + S(), drag: 2, stretch: 0.6, hold: 0.25 })
        v.embers(x, y, z, dt * 40, 2, 2)
        return true
      case 'flock': {
        const k = 0.42 * pop
        this.bird(x, y, z, k, dx, dy, dz, Math.sin(t * 5 + sh.id) * 0.35, t * 19 + sh.id * 2, 0.2, 0.12, 0.75, 0.02, sh.id % 3 ? FIRE : SUNP, sh.id)
        for (let i = 0; i < 6; i++) {
          L[i * 3] = x - dx * (5 - i) * 0.42 + Math.sin(t * 9 + i + sh.id) * 0.08
          L[i * 3 + 1] = y - dy * (5 - i) * 0.42 + Math.cos(t * 8 + i) * 0.08
          L[i * 3 + 2] = z - dz * (5 - i) * 0.42
        }
        h.strips.lineNow(L, 6, 0.17, FIRE, sh.id, STRIP.TRAIL, 0.3, 0.85)
        if (emitN(dt * 20)) v.embers(x, y, z, 1, 1.4)
        h.light(x, y, z, FIRE.light, 20, 7)
        return true
      }
      case 'spear': {
        this.lance(x - dx * 1.2, y - dy * 1.2, z - dz * 1.2, dx, dy, dz, 1.35, sh.id, 1)
        for (let i = 0; i < 8; i++) for (let c = 0; c < 3; c++) L[i * 3 + c] = [x, y, z][c]! - [dx, dy, dz][c]! * (7 - i) * 1.1
        h.strips.lineNow(L, 8, 0.5, VOLT, sh.id, STRIP.TRAIL, 0.6, 0.75)
        if (this.every(sh.id, moved, 2.4)) {
          h.cards.ring.add(x, y, z, { life: 0.34, w0: 0.8, w1: 4.6, a: VOLT.core, b: VOLT.edge, mode: MODE.FLAT, ax: dx, ay: dy + 0.001, az: dz, add: 0.5 })
          const px = x + rx * S() * 2.2, pz = z + rz * S() * 2.2, g = h.groundAt(px, pz, y - 1)
          if (y - g < 6) {
            v.bolt(x, y, z, px, g, pz, VOLT, 0.09, 0.2)
            h.decals.add(px, g, pz, { tile: TILE.CRACK, r: 0.9, life: 4, color: SOIL, alpha: 0.85, glow: VOLT.edge, glowLife: 1.2 })
            v.pebbles(px, g, pz, 3, 4, 0.1)
          }
        }
        return true
      }
      case 'cutter': case 'blades': {
        const big = key === 'cutter', k = (big ? 3.1 : 2.0) * pop, tilt = big ? ((sh.id % 3) - 1) * 0.5 : 0.35 + ((sh.id % 3) - 1) * 0.6
        const c = big ? AIR : VOLT
        const spin = Math.atan2(rx, rz) // the wings of the blade stand level across the flight
        for (let q = 0; q < 2; q++) {
          const s = k * (1 - q * 0.2), b = q * k * 0.3
          h.energy.crescent.along(x - dx * b, y - dy * b, z - dz * b, dx, dy, dz, spin + tilt, s, s * 0.9, s * 1.2, c.mid[0] * (big ? 0.62 : 0.5), c.mid[1] * (big ? 0.95 : 0.6), c.mid[2])
        }
        // one long cut stays in the air
        if (this.every(sh.id, moved, big ? 3.4 : 2.6)) {
          const w = k * 0.95, ct = Math.cos(tilt), st = Math.sin(tilt)
          for (let i = 0; i < 12; i++) {
            const a = (i / 11 - 0.5) * 2.7, o = Math.sin(a) * w, b = (Math.cos(a) - 1) * w * 0.9
            L[i * 3] = x + rx * o * ct + dx * b
            L[i * 3 + 1] = y + o * st + dy * b
            L[i * 3 + 2] = z + rz * o * ct + dz * b
          }
          h.strips.line(L, 12, big ? 0.13 : 0.08, c, big ? 0.5 : 0.28, STRIP.TRAIL, 0.5, 0.75)
          if (big) {
            const g = h.groundAt(x, z, y - 1)
            if (y - g < 3.2) {
              this.scar(x - fx * 1.7, g + 0.06, z - fz * 1.7, 2.1, Math.atan2(fz, fx), 0.12, 3.2, AIR.core, [0.3, 0.75, 1.2])
              v.puff(x, g, z, rx * S() * 3, rz * S() * 3, 0.4)
              v.pebbles(x, g, z, 2, 5, 0.12)
            }
          } else if (R() < 0.6) v.bolt(x - rx * w, y, z - rz * w, x + rx * w, y, z + rz * w, VOLT, 0.05, 0.12)
        }
        for (let q = emitN(dt * 40 * h.amount); q > 0; q--) h.cards.streak.add(x + rx * S() * k, y + S() * 0.5, z + rz * S() * k, { life: 0.18, w0: 0.055, w1: 0.01, h0: 1.8, h1: 0.7, a: c.core, b: c.edge, mode: MODE.ALONG, ax: dx, ay: dy, az: dz, add: 0.4 })
        h.light(x, y, z, c.light, big ? 26 : 16, 8)
        return true
      }
      case 'ripper': case 'magma': {
        const g = h.groundAt(x, z, y - 0.8), hot = key === 'magma', big = hot ? 0.8 : 1
        if (this.every(sh.id, moved, hot ? 0.95 : 1.05)) {
          const c = rockColor(sh.id + Math.round(age * 20)), cc: RGB = hot ? [c[0] * 0.55, c[1] * 0.45, c[2] * 0.45] : c, grow = Math.min(1, 0.55 + age * 0.9)
          this.rise('spire', x + rx * S() * 0.4, g - 0.4, z + rz * S() * 0.4, 0.72 * big * grow, (3.1 + R() * 0.9) * big * grow, 0.42, fx, fz, 0, 1.0 + R() * 0.25, 0, cc, 0.12)
          for (const q of [-1, 1]) this.rise('spire', x + rx * q * (0.85 + R() * 0.4) - fx * 0.4, g - 0.3, z + rz * q * (0.85 + R() * 0.4) - fz * 0.4, 0.46 * big, (1.5 + R() * 0.7) * big, 0.5, rx * q * 0.8 + fx * 0.6, rz * q * 0.8 + fz * 0.6, 0.03, 0.85 + R() * 0.2, 0, cc, 0.12)
          this.scar(x, g + 0.06, z, 1.25, Math.atan2(fz, fx) + S() * 0.25, 0.42, hot ? 4.5 : 3.6, hot ? SUNP.core : AMBER.core, hot ? FIRE.edge : AMBER.edge)
          v.pebbles(x, g, z, 5, 7, 0.19)
          if (hot) {
            h.cards.flame.add(x, g, z, { life: 0.1, w0: 1, w1: 1, a: FIRE.core, b: FIRE.edge })
            for (let q = Math.round(3 * h.amount); q > 0; q--) h.blobs.add(x + S() * 0.5, g + 0.2, z + S() * 0.5, { pal: FIRE, r0: 0.34, r1: 0.18, life: 0.45 + R() * 0.2, vx: S() * 1.5, vy: 5 + R() * 4, vz: S() * 1.5, drag: 1.5, g: 3, stretch: 0.8, hold: 0.3 })
          }
          for (let q = Math.round(3 * h.amount); q > 0; q--) h.blobs.add(x + rx * S(), g + 0.3, z + rz * S(), { pal: hot ? ASH : q % 2 ? DIRT : DUST, lit: 1, r0: 0.35, r1: 1.0 + R() * 0.4, life: 0.7 + R() * 0.4, vx: rx * S() * 3 + fx * 2, vy: 2 + R() * 2.5, vz: rz * S() * 3 + fz * 2, drag: 2.2, amp: 0.42, flow: 0.12, hold: 0.22 })
        }
        h.light(x, g + 0.8, z, hot ? FIRE.light : AMBER.light, 34, 8)
        return true
      }
      case 'goddess': case 'tsunami':
        this.wave(sh, x, y, z, fx, fz, rx, rz, age, moved, key === 'goddess' ? 1.55 : 1.22, dt)
        return true
      case 'lances': {
        const len = 3.3 * pop, w = 1.35 * pop, bx = x - dx * len * 0.72, by = y - dy * len * 0.72, bz = z - dz * len * 0.72
        h.solid.crystal0.along(bx, by, bz, dx, dy, dz, t * 6 + sh.id, w, len, w, 1, 1, 1)
        for (let k = 0; k < 3; k++) {
          const a = t * 9 + k * 2.094
          h.solid.crystal1.along(bx + rx * Math.cos(a) * 0.26, by + Math.sin(a) * 0.26, bz + rz * Math.cos(a) * 0.26, dx + rx * Math.cos(a) * 0.2, dy + Math.sin(a) * 0.2, dz + rz * Math.cos(a) * 0.2, a, 0.9, 1.7 * pop, 0.9, 1, 1, 1)
        }
        for (let i = 0; i < 12; i++) {
          const u = i / 11, a = u * 9 - t * 14
          L[i * 3] = bx - dx * (1 - u) * 5 + rx * Math.cos(a) * 0.32 * (1 - u)
          L[i * 3 + 1] = by - dy * (1 - u) * 5 + Math.sin(a) * 0.32 * (1 - u)
          L[i * 3 + 2] = bz - dz * (1 - u) * 5 + rz * Math.cos(a) * 0.32 * (1 - u)
        }
        h.strips.lineNow(L, 12, 0.24 * pop, ICE, sh.id, STRIP.TRAIL, 0.4, 0.85)
        if (this.every(sh.id, moved, 2.2)) h.cards.ring.add(x, y, z, { life: 0.26, w0: 0.4, w1: 2, a: ICE.core, b: ICE.edge, mode: MODE.FLAT, ax: dx, ay: dy + 0.001, az: dz, add: 0.4 })
        if (emitN(dt * 40)) h.cards.dot.add(bx + S() * 0.3, by + S() * 0.3, bz + S() * 0.3, { life: 0.7, w0: 0.1, w1: 0.02, a: ICE.core, b: ICE.mid, vx: S(), vy: S(), vz: S(), g: 1.5 })
        if (emitN(dt * 24)) v.steam(bx, by, bz, 0.4)
        h.light(x, y, z, ICE.light, 22, 7)
        return true
      }
      case 'barrage': {
        const c = rockColor(sh.id), k = 1.5 * pop
        h.solid.rock0.now(x, y, z, t * 6, sh.id, t * 3.8, k, k, k, c[0], c[1], c[2])
        for (let q = 0; q < 7; q++) {
          const a = q * 0.9 + t * 6, c2 = rockColor(q), e = k * (0.2 + (q % 3) * 0.06)
          h.solid.rock1.now(x + rx * Math.cos(a) * k * 1.3 - dx * k * 0.7, y + Math.sin(a) * k * 1.15, z + rz * Math.cos(a) * k * 1.3 - dz * k * 0.7, a, a * 2, q, e, e, e, c2[0], c2[1], c2[2])
        }
        h.cards.ring.now(x + dx * k * 0.6, y + dy * k * 0.6, z + dz * k * 0.6, k * 3.1, k * 3.1, MODE.FLAT, dx, dy + 0.001, dz, 0, 0.5, sh.id, AMBER.core, AMBER.edge, 0.5, 0.7)
        for (let q = emitN(dt * 60 * h.amount); q > 0; q--) h.blobs.add(x - dx * k + S() * 0.5, y + S() * 0.5, z - dz * k + S() * 0.5, { pal: q % 2 ? DIRT : DUST, lit: 1, r0: 0.35, r1: 1.0, life: 0.65, vx: S(), vy: 0.4, vz: S(), amp: 0.4, flow: 0.12, hold: 0.2 })
        if (emitN(dt * 36)) v.pebbles(x, y, z, 1, 3, 0.16, h.groundAt(x, z, y - 1))
        return true
      }
      default:
        return false
    }
  }

  /** A tall breaking wave: curl, torn crest, foam at the foot. big: size, 1 is 2.5 m high. */
  private wave(sh: Shot, x: number, y: number, z: number, fx: number, fz: number, rx: number, rz: number, age: number, moved: number, big: number, dt: number): void {
    const h = this.h, t = h.time
    const g = h.groundAt(x, z, y - 0.8), end = clamp01((sh.life / 60 - age) / 0.25), k = Math.min(1, age / 0.24) * (0.2 + 0.8 * end)
    const wide = sh.r * (big > 1.4 ? 1.62 : 1.75)
    h.sheets.now((u, q, o) => {
      const e = Math.sin(clamp01(u * 0.98 + 0.01) * 3.1416) ** 0.5, c = (u - 0.5) * 2
      const f = q * (CURL.length - 1), i = Math.min(CURL.length - 2, Math.floor(f)), w = f - i, a = CURL[i]!, b = CURL[i + 1]!
      // the crest is a row of peaks
      const peak = 1 + 0.13 * Math.sin(u * 11 + sh.id) * q + 0.07 * Math.sin(u * 23 - t * 7) * q
      const fw = (lerp(a[0], b[0], w) * (0.5 + 0.5 * e) - c * c * 1.1) * big + Math.sin(u * 13 + t * 9 + q * 3) * 0.1 * q
      const up = lerp(a[1], b[1], w) * e * k * big * peak
      o.set(x + rx * c * wide + fx * fw, g + up, z + rz * c * wide + fz * fw)
    }, big > 1.4 ? SEA.edge : WATER.edge)
    const top = 2.45 * big * k
    for (let q = emitN(dt * 120 * h.amount); q > 0; q--) {
      const c = S(), e = Math.sqrt(Math.max(0, 1 - c * c * 0.85))
      h.blobs.add(x + rx * c * wide + fx * (1.25 - c * c) * big, g + top * e, z + rz * c * wide + fz * (1.25 - c * c) * big, { pal: WATER, r0: (0.1 + R() * 0.12) * big, r1: 0.04, life: 0.5 + R() * 0.2, vx: fx * 8 + S() * 2, vy: 1.4 + R() * 2.4, vz: fz * 8 + S() * 2, g: 13, stretch: 0.9, amp: 0.25, heat: 0.3, hold: 0.8 })
    }
    for (let q = emitN(dt * 50 * h.amount); q > 0; q--) {
      const c = S()
      h.blobs.add(x + rx * c * wide + fx * 0.9 * big, g + 0.2, z + rz * c * wide + fz * 0.9 * big, { pal: ICE, lit: 1, r0: 0.22 * big, r1: 0.6 * big, life: 0.55, vx: fx * 6 + rx * c * 2, vy: 1.1, vz: fz * 6 + rz * c * 2, drag: 2, amp: 0.4, flow: 0.15, hold: 0.3 })
    }
    if (this.every(sh.id, moved, 2.4)) h.decals.add(x, g, z, { tile: TILE.WET, r: wide * 1.15, life: 6, color: [0.03, 0.06, 0.1], alpha: 0.5 })
    h.light(x, g + 1.8 * big, z, WATER.light, 40 * k, 12)
  }

  /** The shot is gone. True when this file draws the end. */
  shotEnd(key: Key, x: number, y: number, z: number): boolean {
    const h = this.h, v = this.v, g = h.groundAt(x, z, y - 0.8)
    switch (key) {
      case 'flock':
        v.fireBlast(x, y, z, 1.25)
        this.feathers(x, y, z, 5, 0.4)
        return true
      case 'cutter': case 'blades':
        v.windBurst(x, y, z, key === 'cutter' ? 1.8 : 1.2)
        for (let k = 0; k < 3; k++) v.swirl(x, y, z, 1.4, key === 'cutter' ? AIR : VOLT, 0.3)
        return true
      case 'ripper': case 'magma':
        v.slam(x, g, z, 1.7, key === 'magma' ? FIRE : AMBER)
        return true
      case 'goddess': case 'tsunami':
        for (let k = -1; k <= 1; k++) v.splash(x + k * 1.9, g, z + k * 0.4, key === 'goddess' ? 2.6 : 2)
        for (let k = Math.round(10 * h.amount); k > 0; k--) h.blobs.add(x + S() * 3, g + 0.4, z + S() * 3, { pal: STEAM, lit: 1, r0: 0.4, r1: 1.3, life: 0.9 + R() * 0.4, vy: 1.6, vx: S() * 2, vz: S() * 2, drag: 1.4, amp: 0.4, flow: 0.12, hold: 0.25 })
        return true
      case 'lances':
        v.shards(x, y, z, 16, 7, 0.3, g)
        v.hit(x, y, z, 0.55, ICE)
        v.shell(x, y, z, 1.4, ICE, 0.25)
        return true
      case 'spear': case 'sunfall':
        return true // the blast draws it
      default:
        return false
    }
  }
  private every(id: number, moved: number, step: number): boolean {
    const a = (this.acc.get(id) ?? step) + moved
    this.acc.set(id, a >= step ? a - step : a)
    if (this.acc.size > 60) this.acc.clear()
    return a >= step
  }

  // --- every frame ----------------------------------------------------------------------------------------------------------------------
  update(world: World, dt: number): void {
    const h = this.h, v = this.v
    for (let i = this.late.length - 1; i >= 0; i--) {
      const q = this.late[i]!
      q.t -= dt
      if (q.t > 0) continue
      this.late.splice(i, 1)
      q.f()
    }
    for (let i = this.scenes.length - 1; i >= 0; i--) {
      const s = this.scenes[i]!
      s.t += dt
      if (s.t >= s.life) this.scenes.splice(i, 1)
      else this.draw(s, dt)
    }
    let i = 0
    for (const q of this.rises) {
      if (!q.on) continue
      q.t += dt
      const t = q.t - q.wait
      if (t < 0) continue
      if (t >= q.life) {
        q.on = false
        if (q.burst) this.breakUp(q)
        continue
      }
      // what it stood on is gone
      if (t > 0.3 && (i++ + Math.floor(h.time * 60)) % 8 === 0 && !h.holds(q.x, q.y, q.z)) {
        q.on = false
        h.bit(q.kind, q.x, q.y + q.h * 0.3, q.z, S(), 0, S(), Math.min(1.6, q.h * 0.5), 3, q.c, q.y - 0.3)
        continue
      }
      const up = t < q.up ? backOut(t / q.up) : 1
      const down = q.burst ? 0 : smooth(q.life - 0.45, q.life, t)
      // near the end ice trembles
      const j = q.burst && t > q.life - 0.22 ? Math.sin(q.t * 90 + q.x) * 0.03 : 0
      const c = q.c
      if (q.kind === 'slab') {
        // a plate turns around its inner edge
        const a = q.lean * up * (1 - down), y = q.y + Math.sin(a) * q.w * 0.75 - 0.12 - down * 0.7
        Y.set(-q.lx * Math.sin(a), Math.cos(a), -q.lz * Math.sin(a))
        h.solid.slab.along(q.x + q.lx * q.w * 0.12, y, q.z + q.lz * q.w * 0.12, Y.x, Y.y, Y.z, q.yaw, q.w, q.h, q.w, c[0], c[1], c[2])
      } else {
        const k = Math.max(0.02, up * (1 - down)), s = Math.sin(q.lean), co = Math.cos(q.lean)
        h.solid[q.kind].along(q.x + j, q.y - down * q.h * 0.25, q.z - j, q.lx * s, co, q.lz * s, q.yaw, q.w * (0.6 + 0.4 * k), q.h * k, q.w * (0.6 + 0.4 * k), c[0], c[1], c[2])
      }
      if (t < q.up && t + dt >= q.up && q.h > 1.2 && q.kind !== 'slab') v.puff(q.x + q.lx * 0.5, q.y + 0.4, q.z + q.lz * 0.5, q.lx * 3, q.lz * 3, 0.32, q.c === ICEC ? STEAM : DUST)
    }
    for (const b of this.bombs) {
      if (!b.on) continue
      b.vy -= 17 * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.z += b.vz * dt
      const l = Math.hypot(b.vx, b.vy, b.vz) || 1
      h.blobs.now(b.x, b.y, b.z, b.s * 1.5, FIRE, b.s * 30, 0.45, 1.6, 0.12, -b.vx / l, -b.vy / l, -b.vz / l, 1.9)
      h.solid.rock0.now(b.x + (b.vx / l) * b.s * 0.5, b.y + (b.vy / l) * b.s * 0.5, b.z + (b.vz / l) * b.s * 0.5, b.y * 2, b.x, 1, b.s * 1.1, b.s * 1.1, b.s * 1.1, 0.14, 0.1, 0.1)
      if (emitN(dt * 14)) h.blobs.add(b.x, b.y, b.z, { pal: ASH, lit: 1, r0: b.s * 0.7, r1: b.s * 1.6, life: 0.6, vy: 0.6, amp: 0.4, flow: 0.12, hold: 0.2 })
      if (b.y < b.floor && b.vy < 0) {
        b.on = false
        const g = h.groundAt(b.x, b.z, b.floor)
        this.atk.wave(b.x, g, b.z, 0.1, 0.55 + b.s, 0.1, 0.5, 0.7)
        h.decals.add(b.x, g, b.z, { tile: TILE.SCORCH, r: 1 + b.s * 1.6, life: 6, color: [0.012, 0.009, 0.012], alpha: 0.9, glow: FIRE.mid, glowLife: 2.6 })
        v.pebbles(b.x, g, b.z, 3, 4, 0.1)
        h.cards.star.add(b.x, g + 0.3, b.z, { life: 0.1, w0: 0.9, w1: 1.6, a: WHITE, b: FIRE.mid, rot: R() * 6, add: 0.2 })
      }
    }
    for (const q of this.scars) {
      if (!q.on) continue
      q.t += dt
      const u = q.t / q.life
      if (u >= 1 || (q.t > 0.2 && !h.holds(q.x, q.y, q.z))) q.on = false
      else h.plates.now(PLATE.CUT, q.x, q.y, q.z, q.r * (0.5 + 0.5 * Math.min(1, q.t * 14)), q.a, q.b, u, q.seed, 1, q.rot, q.asp)
    }
    void world
  }

  /** A piece of ice falls apart where it stands. */
  private breakUp(q: Rise): void {
    const h = this.h, n = q.kind === 'berg' ? Math.min(7, 2 + q.h) * h.amount : 1.4 * h.amount
    for (let k = emitN(n); k > 0; k--) {
      const u = R(), px = q.x + q.lx * Math.sin(q.lean) * q.h * u, pz = q.z + q.lz * Math.sin(q.lean) * q.h * u
      h.bit(k % 2 ? 'crystal0' : 'crystal1', px + S() * q.w * 0.2, q.y + q.h * u, pz + S() * q.w * 0.2, q.lx * 3 + S() * 5, 2 + R() * 5, q.lz * 3 + S() * 5, 0.2 + q.h * 0.075 * R(), 1.1, ICEC, q.y)
    }
    if (q.h > 1.2) h.blobs.add(q.x, q.y + q.h * 0.4, q.z, { pal: STEAM, lit: 1, r0: 0.3 + q.h * 0.08, r1: 0.6 + q.h * 0.2, life: 0.7 + R() * 0.3, vx: q.lx * 2, vy: 0.4, vz: q.lz * 2, drag: 2, amp: 0.4, flow: 0.12, hold: 0.2 })
  }

  private draw(s: Scene, dt: number): void {
    const h = this.h, v = this.v, t = s.t, { x, g, z, r } = s
    switch (s.key) {
      case 'land': {
        const run = out3(t / 0.5)
        if (t < 0.95) h.walls.now(WALL.FIRE, x, g, z, lerp(1, r * 0.96, run), 2.6 * (1 - t * 0.6), s.pal, s.seed, smooth(0.25, 0.95, t), 1, 0.25, 4)
        if (t < 0.7) h.walls.now(WALL.FIRE, x, g, z, lerp(0.4, r * 0.5, run), 3.8 * (1 - t * 0.7), SUNP, s.seed + 3, smooth(0.12, 0.7, t), 1, 0.5, 3)
        if (t > 0.12 && t < 1.7) h.walls.now(WALL.CLOUD, x, g, z, lerp(2, r * 1.15, out3((t - 0.12) / 0.9)), 1.9, SMOKE, s.seed + 5, smooth(0.6, 1.7, t), 0.7, 0.3, 5)
        h.plates.now(PLATE.LAVA, x, g + 0.05, z, r * 0.52, SUNP.mid, FIRE.edge, 0.3 + (t / s.life) * 0.7, s.seed, 0.95)
        if (s.s > 0 && t < 1.15) {
          // the phoenix leaves the fire and burns away in the sky
          const u = t / 1.15, up = out3(u)
          this.bird(x + s.fx * 2.6, g + 1.2 + up * 9, z + s.fz * 2.6, lerp(1.1, 2.8, up), s.fx * 0.35, 1, s.fz * 0.35, 0, t * 9, lerp(-0.5, 0.5, up), lerp(0.75, 0, Math.min(1, u * 2)), 0.42, smooth(0.35, 1, u) * 0.85, FIRE, s.seed)
          if (emitN(dt * 34)) this.feathers(x, g + 1 + up * 7, z, 2, 2)
        }
        // small fires stay at the rim
        if (t > 0.3 && t < 4) this.fireSpots(s, 14, 0.75, 0.8 * (1 - t / 4))
        if (t < 3 && emitN(dt * 16)) v.embers(x + S() * r * 0.6, g + 0.2, z + S() * r * 0.6, 1, 3)
        h.light(x, g + 1.5, z, FIRE.light, 90 * Math.max(0, 1 - t / 2.5), 16)
        break
      }
      case 'sunfall': {
        const run = out3(t / 0.55)
        if (s.s > 0) {
          if (t < 1.1) h.walls.now(WALL.FIRE, x, g, z, lerp(1, r * 1.05, run), 3.4 * (1 - t * 0.5), FIRE, s.seed, smooth(0.3, 1.1, t), 1, 0.3, 4)
          if (t < 0.75) h.walls.now(WALL.FIRE, x, g, z, lerp(0.5, r * 0.55, run), 5.4 * (1 - t * 0.6), SUNP, s.seed + 3, smooth(0.15, 0.75, t), 1, 0.5, 3)
          if (t > 0.15 && t < 2) h.walls.now(WALL.CLOUD, x, g, z, lerp(2, r * 1.3, out3((t - 0.15) / 1.1)), 2.4, SMOKE, s.seed + 5, smooth(0.7, 2, t), 0.75, 0.3, 5)
          h.plates.now(PLATE.LAVA, x, g + 0.05, z, r * 0.62, SUNP.mid, FIRE.edge, 0.3 + (t / s.life) * 0.7, s.seed, 0.95)
          if (t > 0.3 && t < 4.5) this.fireSpots(s, 18, 0.8, 1 - t / 4.5)
          this.smokeUp(s, dt, 0.25, 2.4, 8, 2)
        }
        h.light(x, g + 2, z, FIRE.light, 130 * Math.max(0, 1 - t / 3), 20)
        break
      }
      case 'nova': {
        const run = out3(t / 0.65)
        if (t < 1.3) h.walls.now(WALL.FIRE, x, g, z, lerp(2, r, run), 5 * (1 - t * 0.45), FIRE, s.seed, smooth(0.35, 1.3, t), 1, 0.3, 6)
        if (t < 0.9) h.walls.now(WALL.FIRE, x, g, z, lerp(1, r * 0.72, run), 7.5 * (1 - t * 0.6), SUNP, s.seed + 2, smooth(0.15, 0.85, t), 1, 0.45, 5)
        if (t < 0.45) h.walls.now(WALL.FIRE, x, g, z, lerp(1, r * 1.12, out3(t / 0.4)), 1.6, NOVA, s.seed + 4, smooth(0.1, 0.45, t), 1, 0, 6)
        if (t > 0.2 && t < 2.6) h.walls.now(WALL.CLOUD, x, g, z, lerp(3, r * 1.4, out3((t - 0.2) / 1.6)), 3.4, ASH, s.seed + 5, smooth(1, 2.6, t), 0.8, 0.35, 7)
        h.plates.now(PLATE.LAVA, x, g + 0.05, z, r * 0.5, SUNP.mid, FIRE.edge, 0.3 + (t / s.life) * 0.7, s.seed, 0.95)
        // the pull that is left: a wheel of fire turns into the middle
        if (s.zone && t > 0.35 && t < 1.7) {
          h.plates.now(PLATE.SPIRAL, x, g + 0.35, z, r * 0.7, SUNP.core, FIRE.edge, 0, s.seed, 0.45 * smooth(0.35, 0.6, t) * (1 - smooth(1.2, 1.7, t)), h.time, 1, 0.12)
          this.gather(x, g + 1.4, z, SUNP, 7, dt * 80)
        }
        if (t > 0.5 && t < 6) this.fireSpots(s, 26, 0.72, 1 - t / 6)
        this.smokeUp(s, dt, 0.3, 3, 12, 3)
        // glowing ash
        if (t > 0.5 && t < 4) for (let k = emitN(dt * 40 * h.amount); k > 0; k--) h.cards.dot.add(x + S() * r, g + 4 + R() * 5, z + S() * r, { life: 1.6 + R(), w0: 0.12, w1: 0.03, a: SUNP.core, b: FIRE.edge, vy: -1.2 - R(), flutter: 2.4 })
        h.light(x, g + 3, z, SUNP.light, 260 * Math.max(0, 1 - t / 2.6), 30)
        break
      }
      case 'glacier': {
        if (t < 0.9) h.walls.now(WALL.ICE, x, g, z, lerp(2, r * 1.15, out3(t / 0.5)), 1.5, FROST, s.seed, smooth(0.2, 0.9, t), 0.9, 0.2, 4)
        if (t > 1.4 && t < 2.5) h.walls.now(WALL.CLOUD, x, g, z, lerp(2, r * 1.3, out3((t - 1.4) / 0.8)), 2.1, STEAM, s.seed + 3, smooth(1.7, 2.5, t), 0.7, 0.3, 4)
        h.plates.now(PLATE.FROST, x, g + 0.055, z, r * 1.15 * Math.min(1, 0.7 + t * 3), PALE, FROST.mid, smooth(3, 6.5, t), s.seed, 0.95)
        if (t < 3 && emitN(dt * 18)) v.steam(x + S() * r * 0.8, g + 0.2, z + S() * r * 0.8, 1.2)
        if (t < 1.6 && emitN(dt * 22)) h.cards.star.add(x + S() * 3.4, g + 0.8 + R() * 5, z + S() * 3.4, { life: 0.16, w0: 0.2, w1: 0.7, a: WHITE, b: ICE.mid, add: 0.5 })
        h.light(x, g + 3, z, ICE.light, 70 * Math.max(0, 1 - t / 2.2), 14)
        break
      }
      case 'freeze': {
        const run = clamp01(t / 0.55)
        if (t < 0.85) {
          h.walls.now(WALL.ICE, x, g, z, lerp(1, r, run ** 0.8), 2.4, FROST, s.seed, smooth(0.45, 0.85, t), 1, 0.4, 5)
          h.walls.now(WALL.CLOUD, x, g, z, lerp(0.6, r * 0.93, run ** 0.8), 1.8, STEAM, s.seed + 2, smooth(0.4, 0.85, t), 0.7, 0.2, 5)
        }
        h.plates.now(PLATE.FROST, x, g + 0.055, z, r * (0.06 + 0.94 * run ** 0.8), PALE, FROST.mid, smooth(3.6, 7, t), s.seed, 0.97)
        // the light turns pale, all is still
        if (s.step < 2 && t > 0.3) {
          h.shells.now(SHELL.BUBBLE, x, g, z, r * 0.98, FROST, 0.4 * smooth(0.3, 0.6, t), 0, s.seed)
          if (emitN(dt * 20)) h.cards.star.add(x + S() * r * 0.7, g + 0.4 + R() * 3, z + S() * r * 0.7, { life: 0.22, w0: 0.15, w1: 0.6, a: WHITE, b: ICE.mid, add: 0.5 })
        }
        if (s.step >= 2 && t < 5 && emitN(dt * 18)) v.steam(x + S() * r * 0.8, g + 0.2, z + S() * r * 0.8, 1.2)
        if (s.step < 2 && t > 2.2) this.shatter(s)
        h.light(x, g + 3, z, 0xdff4ff, 90 * Math.max(0, 1 - t / 2.6), 24)
        break
      }
      case 'goddess': {
        // she holds the sea, then becomes spray
        const fade = smooth(1.2, 2.1, t)
        h.goddess.now(x, g - fade * 1.2, z, 2.25, s.fx, s.fz, 1, fade * 0.95, SEA)
        h.plates.now(PLATE.SPIRAL, x, g + 0.07, z, 5 * (1 - fade * 0.4), SEA.core, SEA.edge, 0, s.seed, 0.95 * (1 - fade), 0, 1, 0.05)
        if (t < 1.4) this.waterRing(x, g, z, 2.6, 1, s.seed)
        if (t > 1.1 && t < 2.1) for (let k = emitN(dt * 90 * h.amount); k > 0; k--) h.blobs.add(x + S() * 1.6, g + R() * 6.5, z + S() * 1.6, { pal: WATER, r0: 0.16, r1: 0.05, life: 0.7, vx: S() * 3, vy: 1 + R() * 2, vz: S() * 3, g: 12, stretch: 0.8, amp: 0.25, hold: 0.8 })
        if (s.step === 0 && t > 1.5) {
          s.step = 1
          v.splash(x, g, z, 3)
        }
        h.light(x, g + 4, z, WATER.light, 60 * (1 - fade), 14)
        break
      }
      case 'eye':
        this.drawStorm(s, dt)
        break
      case 'erupt': {
        const up = backOut(clamp01(t / 0.24)), down = smooth(3.4, 4.6, t), heat = clamp01(1.25 - t / 4.2)
        if (down < 1) h.solid.volcano.now(x, g - 0.1 - (1 - up) * 2.6 - down * 3.1, z, 0, s.seed, 0, 4.9 * (0.75 + 0.25 * up), 3.0, 4.9 * (0.75 + 0.25 * up), heat, 0, s.seed)
        // the fountain dies down with time
        const force = Math.max(0, (s.zone && s.step < 2 ? 1 : 0.4) * (1 - smooth(1.1, 2.8, t)) + (t < 0.5 ? 0.5 : 0))
        for (let k = emitN(dt * 95 * force * h.amount); k > 0; k--) h.blobs.add(x + S() * 0.8, g + 2.5, z + S() * 0.8, { pal: k % 3 ? FIRE : SUNP, r0: 0.28 + R() * 0.16, r1: 0.34, life: 0.8 + R() * 0.4, vx: S() * 3, vy: 9 + R() * 7 * force, vz: S() * 3, drag: 0.7, g: 15, stretch: 0.8, amp: 0.4, hold: 0.45, heat: 0.12 })
        if (t < 0.9) h.walls.now(WALL.FIRE, x, g, z, lerp(3.5, r, out3(t / 0.5)), 1.9, FIRE, s.seed, smooth(0.25, 0.9, t), 1, 0.25, 4)
        if (t > 0.1 && t < 2.1) h.walls.now(WALL.CLOUD, x, g, z, lerp(4, r * 1.35, out3((t - 0.1) / 1.2)), 2.6, ASH, s.seed + 5, smooth(0.8, 2.1, t), 0.72, 0.35, 5)
        h.plates.now(PLATE.LAVA, x, g + 0.055, z, r * 0.92, SUNP.mid, FIRE.edge, 0.3 + (t / s.life) * 0.7, s.seed, 0.95)
        this.smokeUp(s, dt, 0.1, 3.4, 14, 2.4, 2.8, ASH)
        if (t < 4 && emitN(dt * 30 * heat)) v.embers(x + S() * 1.5, g + 3, z + S() * 1.5, 2, 6)
        h.light(x, g + 4, z, FIRE.light, 170 * heat, 20)
        break
      }
      case 'breaker': case 'meteor': {
        const huge = s.key === 'breaker', run = out3(t / (huge ? 0.9 : 0.65)), end = huge ? 2.4 : 1.7
        if (t < end) h.walls.now(WALL.CLOUD, x, g, z, lerp(1.5, r * 1.12, run), huge ? 4.6 : 3, DUST, s.seed, smooth(end * 0.4, end, t), 0.92, 0.45, huge ? 7 : 5)
        if (t < end * 0.7) h.walls.now(WALL.CLOUD, x, g, z, lerp(0.8, r * 0.7, run), huge ? 3 : 2, DIRT, s.seed + 3, smooth(end * 0.2, end * 0.7, t), 0.85, 0.6, huge ? 5 : 4)
        if (t < 0.55) h.walls.now(WALL.FIRE, x, g, z, lerp(0.8, r * 0.5, out3(t / 0.35)), huge ? 3.4 : 2.4, FIRE, s.seed + 5, smooth(0.1, 0.55, t), 1, 0.4, 4)
        h.plates.now(PLATE.LAVA, x, g + 0.05, z, r * (huge ? 0.36 : 0.34), SUNP.mid, FIRE.edge, 0.08 + (t / s.life) * 0.92, s.seed, 0.95)
        if (t < 3.4) for (let k = emitN(dt * 14 * h.amount); k > 0; k--) h.blobs.add(x + S() * r, g + 0.3, z + S() * r, { pal: DUST, lit: 1, r0: 0.4, r1: 1.4, life: 1.5 + R(), vy: 0.5, vx: S(), vz: S(), amp: 0.4, flow: 0.1, hold: 0.3 })
        h.light(x, g + 1.6, z, FIRE.light, 120 * Math.max(0, 1 - t / 1.8), 18)
        break
      }
      case 'spear': {
        // the lance stands in the floor and burns out, arcs jump around it
        const fade = smooth(0.5, 1.3, t)
        if (s.s > 0 && fade < 1) this.lance(x, g + 1.1 - fade * 0.4, z, 0.12, -1, 0.1, 1.2 * (1 - fade * 0.7), s.seed, 1 - fade)
        if (t < 2.3 && emitN(dt * 24 * (1 - t / 2.3))) {
          const a = R() * 6.283, d = r * R() * 0.8, b = a + S()
          const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d
          v.bolt(px, g + 0.1, pz, px + Math.cos(b) * 1.8, g + 0.2 + R() * 0.8, pz + Math.sin(b) * 1.8, VOLT, 0.06, 0.13)
        }
        if (t < 1.2 && s.s > 0) h.walls.now(WALL.CLOUD, x, g, z, lerp(1, r * 1.1, out3(t / 0.6)), 1.7, DUST, s.seed, smooth(0.3, 1.2, t), 0.75, 0.3, 4)
        h.light(x, g + 1.5, z, VOLT.light, 110 * Math.max(0, 1 - t / 1.8), 15)
        break
      }
      default:
        break
    }
  }

  private fireSpots(s: Scene, n: number, at: number, k: number): void {
    if (k <= 0.05) return
    for (let i = 0; i < n; i++) {
      const e = Math.sin(i * 12.9 + s.seed) * 0.5 + 0.5, a = i * 2.4 + s.seed, d = s.r * at * Math.sqrt(0.25 + 0.75 * e), px = s.x + Math.cos(a) * d, pz = s.z + Math.sin(a) * d
      const w = (0.5 + e * 0.6) * Math.min(1, k * 1.6)
      this.h.cards.flame.now(px, this.h.groundAt(px, pz, s.g) - 0.06, pz, w * 0.75, w * 1.25, MODE.UP, 0, 1, 0, 0, 0.15 + (1 - k) * 0.4, i * 1.3, FIRE.core, FIRE.edge, 0, 1.3)
    }
  }
  /** A column of smoke that climbs and spreads. */
  private smokeUp(s: Scene, dt: number, from: number, to: number, rate: number, w: number, base = 0.6, pal: Pal = SMOKE): void {
    if (s.t < from || s.t > to) return
    for (let k = emitN(dt * rate * this.h.amount); k > 0; k--) this.h.blobs.add(s.x + S() * w * 0.5, s.g + base, s.z + S() * w * 0.5, { pal, lit: 1, r0: w * 0.35, r1: w * (0.75 + R() * 0.4), life: 1.5 + R() * 0.7, vx: S() * 0.9 + 0.4, vy: 4.2 + R() * 2.4, vz: S() * 0.9, drag: 0.35, amp: 0.4, flow: 0.14, hold: 0.35 })
  }

  /** EYE OF THE STORM: the wall of cloud, the disc with its eye, rings of floor in the air. */
  private drawStorm(s: Scene, dt: number): void {
    const h = this.h, v = this.v, { x, g, z, r } = s, tt = h.time
    const end = s.step >= 2 ? smooth(0, 0.6, s.t - s.s) : 0, k = out3(s.t / 0.35), a = 1 - end
    if (a > 0.02) {
      const top = 15
      h.funnels.now(FUNNEL.TORNADO, x, g - 0.05, z, r * 0.78 * k * (1 + end), top, THUNDER, s.seed, 0.8 * a, 0.75, 1.3, 0.5, end)
      h.funnels.now(FUNNEL.TORNADO, x, g - 0.05, z, r * 0.34 * k * (1 + end), top, AIR, s.seed + 2, 0.62 * a, 1.25, 1.9, 0.5, end)
      h.plates.now(PLATE.SPIRAL, x, g + top, z, 14.5 * k * (1 + end * 0.5), THUNDER.core, THUNDER.edge, 0, s.seed, 0.97 * a, 0, 1, 0.15)
      h.plates.now(PLATE.SPIRAL, x, g + top - 1.6, z, 9.5 * k, AIR.core, THUNDER.mid, 0, s.seed + 1, 0.8 * a, tt * 0.8, 1, 0.24)
      h.walls.now(WALL.CLOUD, x, g, z, r * 0.94 * k, 1.9, DUST, s.seed, 0.25 + end * 0.7, 0.8 * a, 0.2, 5, 0.55)
      h.plates.now(PLATE.SPIRAL, x, g + 0.08, z, r * k, AIR.core, THUNDER.mid, 0, s.seed + 4, 0.6 * a, 0, 1, 0.12)
      this.zoneRing(x, g, z, r, VOLT, 0.8 * a)
      // three rings of broken floor climb one after the other
      for (let q = 0; q < 3; q++) for (let i = 0; i < 11; i++) {
        const e = smooth(q * 0.35, q * 0.35 + 0.7, s.t), b = tt * (1.9 - q * 0.35) + i * 0.571 + q, d = r * (0.42 + q * 0.17) + Math.sin(i * 4 + tt) * 0.3
        const yy = g + 0.2 + e * (2.2 + q * 3.4) + Math.sin(tt * 2 + i * 1.7) * 0.35, w = (0.34 + ((i * 7) % 5) * 0.12) * Math.min(1, s.t * 4) * a, c = rockColor(i + q)
        h.solid[i % 3 === 0 ? 'slab' : i % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(b) * d, yy, z + Math.sin(b) * d, b, b * 0.7 + i, i, w, w, w, c[0], c[1], c[2])
      }
      if (s.step < 2) {
        if (emitN(dt * 8)) {
          const b = R() * 6.283, d = r * Math.sqrt(R()) * 0.9, px = x + Math.cos(b) * d, pz = z + Math.sin(b) * d
          this.thunder(px, h.groundAt(px, pz, g), pz, 15, 0.2, VOLT, 0.17)
          h.decals.add(px, g, pz, { tile: TILE.SCORCH, r: 1, life: 4, color: [0.012, 0.009, 0.012], alpha: 0.85, glow: VOLT.edge, glowLife: 0.9 })
          v.pebbles(px, g, pz, 4, 5, 0.13)
        }
        if (emitN(dt * 14)) {
          const b = R() * 6.283
          v.bolt(x + Math.cos(b) * r * 0.7, g + 3 + R() * 9, z + Math.sin(b) * r * 0.7, x + Math.cos(b + 0.9) * r * 0.75, g + 3 + R() * 9, z + Math.sin(b + 0.9) * r * 0.75, VOLT, 0.09, 0.13)
        }
        if (emitN(dt * 14)) v.swirl(x, g + 0.3 + R() * 6, z, r * (0.5 + R() * 0.45), AIR, 0.45, true, 0.1)
        if (emitN(dt * 14)) v.leaves(x + S() * r * 0.7, g + R() * 4, z + S() * r * 0.7, 2, 6)
      }
      h.light(x, g + 5, z, VOLT.light, 90 * a, 20)
    }
    if (s.step >= 2 && s.t - s.s < 1.6) h.walls.now(WALL.CLOUD, x, g, z, lerp(r * 0.5, r * 1.9, out3((s.t - s.s) / 1.1)), 2.8, DUST, s.seed + 6, smooth(s.s + 0.5, s.s + 1.6, s.t), 0.8, 0.3, 7)
    if (s.t > 3.6 && emitN(dt * 6)) v.leaves(x + S() * r, g + 6, z + S() * r, 1, 1)
  }

  /** SEA GODDESS: the windup is over, the figure stays for the waves. */
  release(f: Fighter, ab: Ability): void {
    const c = this.casts[f.id]
    if (!c || c.boom) return
    c.boom = true
    if (this.keyOf(ab) !== 'goddess') return
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    this.scene('goddess', c.tx, this.h.groundAt(c.tx, c.tz, f.pos.y), c.tz, 5, 2.2, SEA, { fx, fz })
    this.flash(f.pos.x + fx * 2, f.pos.y + 1.2, f.pos.z + fz * 2, 3.4, SEA, 0.5)
    this.v.splash(f.pos.x + fx * 1.6, f.pos.y, f.pos.z + fz * 1.6, 2.6)
    this.ringOut(f.pos.x, f.pos.y + 0.2, f.pos.z, 7, SEA, 0.5)
  }
}
const CURL: [number, number][] = [[-2.1, -0.1], [-1.5, 0.35], [-0.95, 0.95], [-0.48, 1.65], [0.02, 2.25], [0.55, 2.58], [1.1, 2.52], [1.48, 2.18], [1.56, 1.78], [1.32, 1.5]]
const L = new Float32Array(16 * 3)
const F = new THREE.Vector3()
const X = new THREE.Vector3()
const Y = new THREE.Vector3()
