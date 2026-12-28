// Fire on the ground and on buildings, raised rock and ice, frost pools, wind wards, steam, breaking things.
import type { SimEvent } from '../../sim/events'
import { OBJ, type Obj } from '../../sim/level/living'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, BY_ELEM, DIRT, FIRE, ICE, LIGHTNING, SHADOW, WATER, type RGB } from './palette'
import { Boom } from '../world/arch-boom'
import { BURN } from '../world/ruin'
import * as THREE from 'three/webgpu'
import { MUD, MUDDY } from './mix'
import { SHELL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const backOut = (u: number): number => (u >= 1 ? 1 : 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2)
const hash = (n: number): number => {
  const s = Math.sin(n * 91.7) * 47453.5453
  return s - Math.floor(s)
}
const WOOD: RGB[] = [[0.42, 0.24, 0.12], [0.3, 0.17, 0.09], [0.52, 0.33, 0.18]]
const SOIL: RGB = [0.05, 0.035, 0.03]

const ASHES = { ...DIRT, core: [0.34, 0.32, 0.32] as RGB, mid: [0.2, 0.185, 0.19] as RGB, edge: [0.11, 0.1, 0.11] as RGB }
const P = new THREE.Vector3()

/** Largest number of flame cards for all fires together. */
const FLAMES = 330

export class LivingFx {
  private objs = new Map<Obj, { t: number; seed: number; hp: number; full: number }>()
  private burning: number[] = []
  private scan = 0

  constructor(private h: Hub, private v: Vfx) {}

  event(e: SimEvent, world: World): void {
    const v = this.v, h = this.h
    if (e.kind === 'draw') return this.drawn(e, world)
    if (e.kind === 'crater') {
      this.h.decals.drop(e.x, e.z, e.a * 1.3 + 1)
      const y = h.groundAt(e.x, e.z, e.y)
      v.pebbles(e.x, y, e.z, 8 + e.a * 4, 5 + e.a, 0.12 + e.a * 0.02)
      v.dirt(e.x, y, e.z, 0.6 + e.a * 0.3)
      // lumps of earth stay around the hole for a while
      const n = Math.round(6 + e.a * 3)
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 6.283 + S() * 0.2, d = e.a * (0.85 + R() * 0.3)
        const x = e.x + Math.cos(a) * d, z = e.z + Math.sin(a) * d, g = h.floorUnder(x, y + 2, z) ?? y
        h.bit(k % 2 ? 'rock0' : 'rock1', x, g + 0.2, z, Math.cos(a) * 1.2, 2.5 + R() * 2, Math.sin(a) * 1.2, 0.16 + R() * 0.2 + e.a * 0.02, 5, k % 3 ? [0.33, 0.23, 0.16] : rockColor(k), g - 0.05)
      }
      return
    }
    if (e.a === 3) return // a raised object: it draws itself
    const g = h.groundAt(e.x, e.z, e.y - 0.6)
    if (e.a === 1) return // ice wall: shatters when it leaves the list
    // planks and boards
    for (let k = 0; k < 14; k++) {
      const a = R() * 6.283, sp = 2 + R() * 5
      h.bit('rock1', e.x + S() * 0.5, e.y + 0.4 + R(), e.z + S() * 0.5, Math.cos(a) * sp, 2 + R() * 5, Math.sin(a) * sp, 0.12 + R() * 0.14, 2, WOOD[k % 3]!, g)
    }
    v.dust(e.x, g, e.z, 0.9)
  }

  /** A fighter takes his element out of the world: it streams from the place to his hands. */
  private drawn(e: SimEvent, world: World): void {
    const f = world.fighters[e.f], h = this.h, v = this.v, el = e.el ?? 0, pal = BY_ELEM[el]
    if (!f || !pal) return
    const tx = f.pos.x, ty = f.pos.y + 1.05, tz = f.pos.z, y0 = el === 6 || el === 2 ? h.groundAt(e.x, e.z, e.y) + 0.1 : e.y + 0.3
    const dx = tx - e.x, dy = ty - y0, dz = tz - e.z, d = Math.hypot(dx, dy, dz) || 1, T = 0.3 + d * 0.028, n = Math.round((7 + e.a * 14) * h.amount)
    for (let k = 0; k < n; k++) {
      const delay = k * 0.018, a = R() * 6.283, w = 0.5 + R() * 0.7, sx = Math.cos(a) * w, sz = Math.sin(a) * w
      // it starts wide and all of it meets at his hands; it rises first, so the way is a bow
      const go = { delay, life: T, vx: (dx - sx) / T, vy: dy / T + 5 * T, vz: (dz - sz) / T, g: 10 }
      const x = e.x + sx, z = e.z + sz
      if (el === 1) h.blobs.add(x, y0, z, { pal: FIRE, r0: 0.3, r1: 0.1, ...go, stretch: 1, heat: 0.2, hold: 0.7 })
      else if (el === 2) h.blobs.add(x, y0, z, { pal: k % 3 ? WATER : ICE, r0: 0.2, r1: 0.09, ...go, stretch: 1, amp: 0.25, heat: 0.2, hold: 0.8 })
      else if (el === 3) h.blobs.add(x, y0, z, { pal: DIRT, lit: 1, r0: 0.16, r1: 0.3, ...go, amp: 0.4, flow: 0.1, hold: 0.3 })
      else if (el === 6) h.blobs.add(x, y0, z, { pal: SHADOW, r0: 0.3, r1: 0.07, ...go, stretch: 0.9, amp: 0.5, flow: 0.8, hold: 0.6 })
      else if (el === 4) h.blobs.add(x, y0, z, { pal: AIR, lit: 1, r0: 0.12, r1: 0.4, ...go, stretch: 0.8, amp: 0.4, flow: 0.2, hold: 0.2 })
    }
    if (el === 5) for (let k = 0; k < 3; k++) v.bolt(e.x, e.y, e.z, tx + S() * 0.3, ty + S() * 0.4, tz + S() * 0.3, LIGHTNING, 0.12, 0.16 + k * 0.05)
    if (el === 4) {
      v.swirl(e.x, y0, e.z, 1.6, AIR, 0.5, true, 0.1)
      v.leaves(e.x, y0, e.z, 3, 4)
    }
    if (el === 1 || el === 5) h.flash(e.x, e.y + 0.5, e.z, pal.light, 40, 8, 0.25)
    if (el === 2 && y0 < e.y + 2) v.splash(e.x, y0, e.z, 0.8)
  }

  /** Houses and ruins that burn: the flames sit on the pieces that burn now, ash goes up where one is gone. */
  private houses(world: World, dt: number): void {
    const ruin = Boom.current?.ruin
    if (!ruin) return
    const h = this.h, v = this.v, K = world.level.k ?? 1, hot = ruin.hot, n = hot.length
    if (n > 0) {
      const step = Math.max(1, Math.ceil(n / 46))
      let lamp = 0
      for (let q = 0; q < n; q += step) {
        const id = hot[q]!, u = (ruin.now - ruin.fire[id]!) / BURN
        if (u < 0.03 || u > 0.9) continue
        const p = ruin.where(id, P), x = p.x * K, y = p.y * K, z = p.z * K, r = Math.min(1.5, ruin.sizeOf(id) * K)
        const s = hash(id) * 20, up = Math.min(1, u * 5) * (u > 0.7 ? 1 - (u - 0.7) * 3 : 1)
        this.flames(x, y - r * 0.2, z, s, 3, (0.7 + r * 0.8) * up * Math.min(1.5, 0.85 + step * 0.12), 0.25 + r * 0.55, 0)
        if (emitN((dt * 13) / Math.sqrt(n / step))) v.smoke(x, y + r + 0.8, z, 0.9)
        if (emitN((dt * 22) / Math.sqrt(n / step))) v.embers(x, y + r * 0.5, z, 1, 3.2, 1.8)
        if (lamp++ % 9 === 0) h.light(x, y + 0.6, z, FIRE.light, 46 + 9 * Math.sin(h.time * 13 + s), 14)
      }
    }
    for (const q of ruin.ash) {
      const x = q.x * K, y = q.y * K, z = q.z * K, r = Math.min(1.4, q.r * K)
      h.blobs.add(x, y, z, { pal: ASHES, lit: 1, r0: 0.2 + r * 0.25, r1: 0.7 + r * 0.6, life: 1.1 + R() * 0.7, vx: S() * 0.5, vy: -0.6, vz: S() * 0.5, amp: 0.5, flow: 0.2, hold: 0.15 })
      for (let k = 0; k < 5; k++) h.cards.dot.add(x + S() * r, y + S() * r, z + S() * r, { life: 1.6 + R() * 1.6, w0: 0.09, w1: 0.03, a: [0.1, 0.09, 0.09], b: [0.03, 0.028, 0.03], vx: S(), vy: 0.6 + R() * 1.4, vz: S(), flutter: 2.4, add: 0 })
    }
    ruin.ash.length = 0
  }

  update(world: World, dt: number): void {
    this.fires(world, dt)
    this.houses(world, dt)
    this.objects(world, dt)
  }

  /** One burning spot: a ring of tongues. big: 1 = knee high. */
  private flames(x: number, y: number, z: number, seed: number, n: number, big: number, wide: number, fade: number): void {
    const c = this.h.cards.flame
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + hash(seed + k) * 2, d = wide * (0.25 + hash(seed + k * 3) * 0.75) * (k === 0 ? 0 : 1)
      const s = (0.7 + hash(seed * 2 + k) * 0.6) * big * (k === 0 ? 1.25 : 0.9)
      c.now(x + Math.cos(a) * d, y - 0.08, z + Math.sin(a) * d, 0.85 * s, 1.55 * s, MODE.UP, 0, 1, 0, 0, fade, seed + k * 1.37, FIRE.core, FIRE.edge, 0, 0.85 + hash(seed + k) * 0.5)
    }
  }

  private fires(world: World, dt: number): void {
    const h = this.h, v = this.v
    const fs = world.living.fires
    const per = Math.max(3, Math.min(6, Math.floor((FLAMES * h.amount) / Math.max(1, fs.length + this.burning.length))))
    for (const f of fs) {
      const seed = hash(f.x * 3.1 + f.z * 7.7) * 20
      const g = h.groundAt(f.x, f.z, f.y)
      const end = clamp01(1 - f.t / 40)
      this.flames(f.x, g, f.z, seed, per, 1.25, 0.75, end * 0.9)
      if (emitN(dt * 5)) v.embers(f.x, g + 0.7, f.z, 1, 2.4)
      if (emitN(dt * 1.6 * h.amount)) v.smoke(f.x, g + 1.7, f.z, 0.45)
      if (emitN(dt * 1.2)) h.decals.add(f.x, g, f.z, { tile: TILE.SCORCH, r: 1.2 + R() * 0.3, life: 5, color: [0.012, 0.009, 0.012], alpha: 0.5 })
      h.light(f.x, g + 0.9, f.z, FIRE.light, (15 + 5 * Math.sin(h.time * 11 + seed) + 3 * Math.sin(h.time * 23 + seed)) * (1 - end), 8)
    }
    // burning wood of buildings: look for it a few times per second
    this.scan -= dt
    const ch = world.phys.chunks
    if (this.scan <= 0) {
      this.scan = 0.15
      this.burning.length = 0
      for (let i = 0; i < ch.length; i++) if (ch[i]!.alive && ch[i]!.burn > 0) this.burning.push(i)
    }
    const nb = this.burning.length
    const step = Math.max(1, Math.ceil(nb / 48))
    let lamp = 0
    for (let q = 0; q < nb; q += step) {
      const i = this.burning[q]!
      const c = ch[i]
      if (!c || !c.alive || c.burn <= 0) continue
      const s = hash(i) * 20
      const heat = Math.min(1, c.burn / 40)
      const wide = Math.max(c.hx, c.hz) + 0.12
      this.flames(c.x, c.y - c.hy * 0.5, c.z, s, step > 1 ? 4 : 3, (0.75 + Math.min(1.1, wide)) * (0.4 + 0.6 * heat) * (step > 2 ? 1.5 : 1.15), wide, 0)
      if (emitN((dt * 9) / Math.sqrt(nb / step))) v.smoke(c.x, c.y + c.hy + 1, c.z, 0.75)
      if (emitN((dt * 26) / Math.sqrt(nb / step))) v.embers(c.x, c.y + c.hy, c.z, 1, 3.4, 1.6)
      if (lamp++ % 7 === 0) h.light(c.x, c.y + 0.8, c.z, FIRE.light, 34 + 8 * Math.sin(h.time * 13 + s), 13)
    }
    for (const [k, w] of world.living.walls.entries()) {
      if (w.burn <= 0 || w.dead) continue
      const b = world.geo.obbs[world.level.living.walls[k]!.obb]!
      const len = Math.max(b.half.x, b.half.z)
      for (let j = -1; j <= 1; j++) this.flames(b.c.x + b.ax.x * b.half.x * 0.7 * j, b.min.y + 0.4 + (j + 1) * 0.6, b.c.z + b.ax.z * b.half.x * 0.7 * j, k * 3 + j, 4, 1.5, Math.min(1.2, len * 0.4), 0)
      if (emitN(dt * 8)) v.smoke(b.c.x + S() * len, b.max.y + 0.4, b.c.z, 0.8)
    }
  }

  /** Stones that hover after a thump: they shake loose, rise and turn slowly. */
  private rocks(world: World, dt: number): void {
    const h = this.h, v = this.v
    for (const r of world.rocks) {
      const c = rockColor(r.id)
      const a = h.time * 1.4 + r.id
      const k = r.size * Math.min(1, r.t / 6)
      const y = r.y + Math.sin(h.time * 3 + r.id) * 0.07
      h.solid.rock0.now(r.x, y, r.z, a * 0.7, a, a * 0.4, k, k, k, c[0], c[1], c[2])
      if (r.t < 4) {
        v.pebbles(r.x, r.y, r.z, 3, 4, 0.12)
        v.dust(r.x, r.y, r.z, 0.4, DIRT)
        h.decals.add(r.x, h.groundAt(r.x, r.z, r.y + 0.3), r.z, { tile: TILE.CRACK, r: 0.9, life: 6, color: SOIL, alpha: 0.9 })
      } else if (emitN(dt * 7)) v.pebbles(r.x, y - k, r.z, 1, 0.8, 0.06)
    }
  }

  private objects(world: World, dt: number): void {
    this.rocks(world, dt)
    const h = this.h, v = this.v
    for (const o of world.living.objs) {
      let s = this.objs.get(o)
      const g = h.groundAt(o.x, o.z, o.y + 0.3)
      if (!s) {
        this.objs.set(o, (s = { t: 0, seed: hash(o.born + o.owner * 7) * 50, hp: o.hp, full: o.hp }))
        this.born(o, g, world)
      }
      s.t += dt
      s.full = Math.max(s.full, o.hp)
      const hurt = clamp01(1 - o.hp / s.full), pressed = world.shots.some(q => q.hold > 0 && q.wall === o.obb)
      if (o.hp < s.hp - 0.5) {
        const n = Math.min(10, 3 + (s.hp - o.hp) * 0.4)
        if (o.kind === OBJ.ICE_WALL) v.shards(o.x + S(), g + 1, o.z + S(), n, 4, 0.2, g)
        else v.pebbles(o.x + S() * 0.5, g + 1.2, o.z + S() * 0.5, n, 4, 0.13, g)
        s.hp = o.hp
      }
      const left = (o.life - (world.tick - o.born)) / 60
      const b = o.obb >= 0 ? world.geo.obbs[o.obb] : undefined
      switch (o.kind) {
        case OBJ.STONE_WALL:
          if (b) this.stoneWall(b.c.x, g, b.c.z, b.ax.x, b.ax.z, b.half.x, b.half.y * 2 - 0.3, s.t, s.seed, left, hurt, pressed)
          break
        case OBJ.PILLAR:
          if (b) this.pillar(b.c.x, g, b.c.z, b.half.x, b.half.y * 2 - 0.3, s.t, s.seed, left, clamp01((b.max.y - g) / (b.half.y * 2 - 0.3)))
          break
        case OBJ.ICE_WALL:
          if (b) this.iceWall(b.c.x, g, b.c.z, b.ax.x, b.ax.z, b.half.x, b.half.y * 2 - 0.2, s.t, s.seed, dt)
          break
        case OBJ.FROST_POOL:
          this.frostPool(o, g, s.t, s.seed, left, dt)
          break
        case OBJ.WARD: {
          const k = backOut(Math.min(1, s.t / 0.25)) * Math.min(1, left * 4)
          h.shells.now(SHELL.WIND, o.x, o.y, o.z, o.r * k, AIR, 0.62, 0, s.seed)
          h.shells.now(SHELL.WIND, o.x, o.y, o.z, o.r * 0.93 * k, AIR, 0.3, 0, s.seed + 2.6)
          h.shells.now(SHELL.BUBBLE, o.x, o.y, o.z, o.r * 1.01 * k, AIR, 0.22, 0, s.seed)
          if (emitN(dt * 11)) v.swirl(o.x, g + 0.2 + R() * o.r, o.z, o.r * (0.8 + R() * 0.25), AIR, 0.4, true, 0.05)
          for (let i = 0; i < 8; i++) {
            const a = h.time * (2.6 + (i % 3) * 0.4) + i * 0.785, y = Math.sin(a * 0.7 + i) * o.r * 0.6
            const d = Math.sqrt(Math.max(0, o.r * o.r - y * y)) * k
            h.cards.leaf.now(o.x + Math.cos(a) * d, Math.max(g + 0.1, o.y + y), o.z + Math.sin(a) * d, 0.17, 0.24, MODE.FACE, 0, 1, 0, a * 2, 0.2, 5 + (i % 2) * 2, [0.36, 0.62, 0.16], [0.2, 0.42, 0.1], 0, 1)
          }
          if (emitN(dt * 12)) {
            const a = R() * 6.283
            v.puff(o.x + Math.cos(a) * o.r * 0.9, g, o.z + Math.sin(a) * o.r * 0.9, -Math.sin(a) * 3, Math.cos(a) * 3, 0.2)
          }
          break
        }
        case OBJ.MUD:
          if (emitN(dt * 5)) h.blobs.add(o.x + S() * o.r * 0.6, g + 0.05, o.z + S() * o.r * 0.6, { pal: MUD, r0: 0.05, r1: 0.2, life: 0.6, amp: 0.2, hold: 0.8 })
          break
        default:
          for (let k = emitN(dt * 40 * h.amount); k > 0; k--) v.steam(o.x + S() * o.r * 0.7, g + 0.2, o.z + S() * o.r * 0.7, 0.8)
      }
    }
    for (const [o, s] of this.objs) if (!world.living.objs.includes(o)) {
      this.objs.delete(o)
      this.gone(o, s.seed, world)
    }
  }

  private born(o: Obj, g: number, world: World): void {
    const h = this.h, v = this.v
    const b = o.obb >= 0 ? world.geo.obbs[o.obb] : undefined
    if (o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR) {
      const w = o.kind === OBJ.PILLAR ? 0 : (b?.half.x ?? 3)
      const n = o.kind === OBJ.PILLAR ? 1 : 4
      for (let k = 0; k < n; k++) {
        const u = n === 1 ? 0 : (k / (n - 1)) * 2 - 1
        const x = o.x + (b?.ax.x ?? 1) * w * 0.8 * u, z = o.z + (b?.ax.z ?? 0) * w * 0.8 * u
        v.pebbles(x, g, z, n === 1 ? 14 : 6, 5.5, 0.14)
        v.dust(x, g, z, n === 1 ? 1.2 : 0.7, DIRT)
        h.decals.add(x, g, z, { tile: TILE.CRACK, r: n === 1 ? 2.6 : 1.7, life: 9, color: SOIL, alpha: 0.95 })
      }
    } else if (o.kind === OBJ.ICE_WALL) {
      const w = b?.half.x ?? 2.5
      for (let k = -1; k <= 1; k++) {
        const x = o.x + (b?.ax.x ?? 1) * w * 0.7 * k, z = o.z + (b?.ax.z ?? 0) * w * 0.7 * k
        v.shards(x, g, z, 6, 4.4, 0.2)
        h.decals.add(x, g, z, { tile: TILE.FROST, r: 1.9, life: 9, color: [0.45, 0.7, 0.9], alpha: 0.75 })
        for (let q = 0; q < 3; q++) v.steam(x, g + 0.2, z, 0.9)
      }
      h.flash(o.x, g + 1, o.z, ICE.light, 45, 9, 0.35)
    } else if (o.kind === OBJ.FROST_POOL) {
      h.decals.add(o.x, g, o.z, { tile: TILE.FROST, r: o.r * 1.08, life: o.life / 60 + 1.2, color: [0.42, 0.68, 0.9], alpha: 0.8, glow: [0.12, 0.35, 0.6], glowLife: 1.6, rot: 0 })
      h.decals.add(o.x, g, o.z, { tile: TILE.FROST, r: o.r * 0.72, life: o.life / 60 + 1.2, color: [0.26, 0.55, 0.82], alpha: 0.5, rot: 1.3 })
      h.decals.add(o.x, g, o.z, { tile: TILE.RUNE, r: o.r * 1.12, life: o.life / 60 + 1, color: [0.85, 0.97, 1], alpha: 0.9, glow: [0.3, 0.75, 1.1], glowLife: 2.4, rot: 0 })
      v.groundRing(o.x, g, o.z, o.r * 1.15, ICE, 0.5)
      for (let k = 0; k < 10; k++) v.steam(o.x + S() * o.r * 0.7, g + 0.1, o.z + S() * o.r * 0.7, 1)
      h.flash(o.x, g + 1, o.z, ICE.light, 60, 12, 0.5)
    } else if (o.kind === OBJ.WARD) v.windBurst(o.x, o.y, o.z, o.r)
    else if (o.kind === OBJ.MUD) for (let k = 0; k < 3; k++) h.decals.add(o.x + S() * o.r * 0.3, g, o.z + S() * o.r * 0.3, { tile: TILE.WET, r: o.r * (1.15 - k * 0.2), life: o.life / 60 + 1, color: MUDDY, alpha: 0.95 })
  }

  private gone(o: Obj, seed: number, world: World): void {
    const v = this.v, h = this.h
    const b = o.obb >= 0 ? world.geo.obbs[o.obb] : undefined
    const g = h.groundAt(o.x, o.z, o.y + 0.3)
    void seed
    if (o.kind === OBJ.ICE_WALL && b) for (let k = -2; k <= 2; k++) {
      const x = o.x + b.ax.x * b.half.x * 0.42 * k, z = o.z + b.ax.z * b.half.x * 0.42 * k
      v.shards(x, g + 0.9, z, 9, 4, 0.34, g)
      v.steam(x, g + 0.4, z, 0.8)
    } else if (o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR) {
      const n = o.kind === OBJ.PILLAR ? 1 : 4
      for (let k = 0; k < n; k++) {
        const u = n === 1 ? 0 : (k / (n - 1)) * 2 - 1
        const x = o.x + (b?.ax.x ?? 1) * (b?.half.x ?? 1) * 0.8 * u, z = o.z + (b?.ax.z ?? 0) * (b?.half.x ?? 1) * 0.8 * u
        v.pebbles(x, g + 0.3, z, 8, 2.6, 0.24, g)
        v.dust(x, g, z, 0.8, DIRT)
      }
    } else if (o.kind === OBJ.WARD) v.windBurst(o.x, o.y, o.z, o.r * 0.8)
  }

  /** Tall rough columns, shoulder to shoulder. The middle comes first. */
  private stoneWall(x: number, g: number, z: number, ax: number, az: number, hw: number, ht: number, t: number, seed: number, left: number, hurt = 0, pressed = false): void {
    const h = this.h
    const n = Math.max(3, Math.round(hw * 2.7))
    const yaw = Math.atan2(-az, ax)
    for (let k = 0; k < n; k++) {
      const u = (k / (n - 1)) * 2 - 1
      const e = hash(seed + k)
      const up = backOut(clamp01((t - Math.abs(u) * 0.12) / 0.2)) * clamp01(left * 3 + 0.02)
      if (up <= 0.01) continue
      const w = (hw / n) * (1.25 + e * 0.35)
      const tall = ht * (0.88 + e * 0.3 - Math.abs(u) * 0.12)
      const off = (hash(seed + k * 5) - 0.5) * 0.24
      const c = rockColor(k + Math.floor(seed))
      const shake = pressed ? Math.sin(h.time * 60 + k * 2.1) * 0.035 : 0
      const px = x + ax * hw * u * 0.93 - az * (off + shake), pz = z + az * hw * u * 0.93 + ax * (off + shake), py = g - 0.12 - (1 - up) * tall
      if (hurt < 0.2) h.solid.column.now(px, py, pz, (e - 0.5) * 0.12, yaw + e * 6, -u * 0.07, w, tall, w * 1.15, c[0], c[1], c[2])
      else {
        // cracked: every column is in three blocks that shift against each other, with dark gaps between them
        for (let q = 0; q < 3; q++) {
          const j = hash(seed + k * 7 + q * 3), i = hash(seed + k * 3 + q * 11)
          const m = (hurt - 0.1) * (0.1 + q * 0.09)
          const sx = (j - 0.5) * 2 * m, sz = (i - 0.5) * 2 * m
          h.solid.column.now(px + sx, py + (tall / 3) * q * 1.01, pz + sz, (e - 0.5) * 0.12 + (j - 0.5) * hurt * 0.5, yaw + e * 6 + (i - 0.5) * hurt, -u * 0.07 + (i - 0.5) * hurt * 0.5, w * (0.98 - hurt * 0.08), (tall / 3) * (0.97 - hurt * 0.07), w * 1.1, c[0] * (1 - hurt * 0.25), c[1] * (1 - hurt * 0.25), c[2] * (1 - hurt * 0.2))
        }
        if (pressed && R() < 0.12) h.blobs.add(px, g + R() * tall, pz, { pal: WATER, r0: 0.09, r1: 0.03, life: 0.4, vx: S() * 5, vy: 1, vz: S() * 5, g: 10, stretch: 0.9, heat: 0.25 })
      }
      // broken ground at the foot, both sides
      for (const s of [-1, 1]) {
        const q = hash(seed + k * 3 + s), r = (0.2 + q * 0.2) * Math.min(1, up)
        h.solid[q > 0.5 ? 'rock0' : 'rock1'].now(x + ax * hw * u * 0.97 - az * s * (0.5 + q * 0.25), g + r * 0.15, z + az * hw * u * 0.97 + ax * s * (0.5 + q * 0.25), q * 3, q * 9, q, r, r, r, 0.36, 0.28, 0.22)
      }
    }
  }

  /** One big spire with smaller ones around it. */
  private pillar(x: number, g: number, z: number, hw: number, ht: number, t: number, seed: number, left: number, rise = 1): void {
    const h = this.h
    // the top follows the sim: a fighter can stand on it while it grows
    const up = rise * clamp01(left * 3 + 0.02)
    const c = rockColor(Math.floor(seed))
    h.solid.column.now(x, g - 0.15 - (1 - up) * ht, z, 0, seed, 0, hw * 1.05, ht * 1.02, hw * 1.05, c[0], c[1], c[2])
    h.solid.spire.now(x + 0.05, g - 0.15 - (1 - up) * ht + ht * 0.27 * up, z, 0.04, seed + 2, 0.03, hw * 0.92, ht * 0.72, hw * 0.92, c[0] * 1.08, c[1] * 1.08, c[2] * 1.08)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + seed, e = hash(seed + k)
      const u2 = backOut(clamp01((t - 0.05 - e * 0.08) / 0.18)) * clamp01(left * 3 + 0.02)
      const tall = ht * (0.24 + e * 0.32), d = hw * 0.95
      const q = rockColor(k + 1)
      h.solid.spire.now(x + Math.cos(a) * d, g - 0.15 - (1 - u2) * tall, z + Math.sin(a) * d, Math.sin(a) * 0.22, a * 3, -Math.cos(a) * 0.22, hw * (0.42 + e * 0.2), tall, hw * (0.42 + e * 0.2), q[0], q[1], q[2])
    }
    for (let k = 0; k < 8; k++) {
      const a = k * 0.785 + seed, e = hash(seed + k * 3), r = (0.2 + e * 0.22) * up
      h.solid[k % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * hw * (1.55 + e * 0.4), g + r * 0.1, z + Math.sin(a) * hw * (1.55 + e * 0.4), Math.sin(a) * 0.7, a, -Math.cos(a) * 0.7, r, r, r, 0.35, 0.27, 0.21)
    }
  }

  /** A cluster of crystals that lean out from the middle. */
  private iceWall(x: number, g: number, z: number, ax: number, az: number, hw: number, ht: number, t: number, seed: number, dt: number): void {
    const h = this.h
    const n = Math.max(5, Math.round(hw * 4.4))
    for (let k = 0; k < n; k++) {
      const u = (k / (n - 1)) * 2 - 1, e = hash(seed + k)
      const up = backOut(clamp01((t - Math.abs(u) * 0.14) / 0.17))
      if (up <= 0.01) continue
      const front = k % 2 ? 0.22 : -0.2
      const tall = ht * (0.95 + e * 0.42 - Math.abs(u) * 0.24) * up
      const w = (1.25 + e * 0.5) * hw * 0.5
      h.solid[k % 3 ? 'crystal0' : 'crystal1'].along(x + ax * hw * u * 0.86 - az * front, g - 0.15, z + az * hw * u * 0.86 + ax * front, ax * (u * 0.36 + (e - 0.5) * 0.2) - az * front * 0.55, 1, az * (u * 0.36 + (e - 0.5) * 0.2) + ax * front * 0.55, e * 6, w * up, tall, w * up, 1, 1, 1)
      if (k % 2) {
        const s = (0.5 + e * 0.5) * up
        const side = e > 0.5 ? 1 : -1
        h.solid.crystal1.along(x + ax * hw * u * 0.9 - az * side * 0.45, g - 0.08, z + az * hw * u * 0.9 + ax * side * 0.45, ax * u * 0.5 - az * side, 0.9, az * u * 0.5 + ax * side, e * 9, s * 1.3, s, s * 1.3, 1, 1, 1)
      }
    }
    if (emitN(dt * 8)) h.cards.star.add(x + ax * S() * hw, g + 0.4 + R() * ht, z + az * S() * hw, { life: 0.35, w0: 0.05, w1: 0.4, a: ICE.core, b: ICE.mid, rot: 0.78, add: 0.8 })
    if (emitN(dt * 5)) this.v.steam(x + ax * S() * hw, g + 0.1, z + az * S() * hw, 0.5)
  }

  private frostPool(o: Obj, g: number, t: number, seed: number, left: number, dt: number): void {
    const h = this.h
    const n = 34
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + hash(seed + k) * 0.16, e = hash(seed + k * 7)
      const inside = k % 3 === 0
      const d = o.r * (inside ? 0.35 + e * 0.45 : 0.93 + e * 0.1)
      const up = backOut(clamp01((t - 0.05 - e * 0.25) / 0.2)) * clamp01(left * 2.5)
      if (up <= 0.01) continue
      const x = o.x + Math.cos(a) * d, z = o.z + Math.sin(a) * d
      const s = (inside ? 0.28 : 0.42 + e * 0.5) * up
      const gy = h.groundAt(x, z, g)
      h.solid[k % 2 ? 'crystal0' : 'crystal1'].along(x, gy - 0.06, z, Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55, e * 6, s * 1.35, s, s * 1.35, 1, 1, 1)
      if (!inside && k % 2) h.solid.crystal1.along(x + Math.cos(a + 1.5) * 0.2, gy - 0.05, z + Math.sin(a + 1.5) * 0.2, Math.cos(a) * 0.9 + e - 0.5, 0.8, Math.sin(a) * 0.9 + e - 0.5, e * 4, s * 0.8, s * 0.6, s * 0.8, 1, 1, 1)
    }
    for (let k = emitN(dt * 16 * h.amount); k > 0; k--) {
      const a = R() * 6.283, d = o.r * Math.sqrt(R())
      h.cards.dot.add(o.x + Math.cos(a) * d, g + 0.1 + R() * 0.4, o.z + Math.sin(a) * d, { life: 1 + R(), w0: 0.05, w1: 0.02, a: ICE.core, b: ICE.mid, vy: 0.5 + R() * 0.6, flutter: 0.7 })
    }
    if (emitN(dt * 6 * h.amount)) {
      const a = R() * 6.283, d = o.r * Math.sqrt(R())
      h.blobs.add(o.x + Math.cos(a) * d, g + 0.05, o.z + Math.sin(a) * d, { pal: ICE, lit: 1, r0: 0.12, r1: 0.42, life: 1, vx: Math.cos(a) * 0.5, vy: 0.25, vz: Math.sin(a) * 0.5, amp: 0.4, flow: 0.08, hold: 0.15 })
    }
    h.light(o.x, g + 0.8, o.z, ICE.light, 16 * clamp01(left), o.r * 2)
  }
}
