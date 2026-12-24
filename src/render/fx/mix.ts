// What it looks like when two elements meet (event 'mix', rules in src/sim/abilities/elements.ts).
import type { SimEvent } from '../../sim/events'
import { MIX } from '../../sim/abilities/elements'
import { SHAPES } from '../../sim/abilities/engine'
import type { World } from '../../sim/world'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, DIRT, DUST, FIRE, ICE, STEAM, WATER, type Pal, type RGB } from './palette'
import { Surge } from './surge'

const R = Math.random
const S = (): number => R() * 2 - 1
export const MUD: Pal = { kind: 'earth', core: [0.42, 0.29, 0.17], mid: [0.3, 0.19, 0.1], edge: [0.17, 0.1, 0.05], light: 0x7a5a3c }
const MUDDY: RGB = [0.1, 0.06, 0.03]

export class Mix {
  private surges: Surge[] = []
  /** waves of the last frame: a wave that ends spreads out as water */
  private waves = new Map<number, { x: number; y: number; z: number; dx: number; dz: number; r: number; held: boolean }>()

  constructor(private h: Hub, private v: Vfx) {}

  event(e: SimEvent, w: World): void {
    const h = this.h, v = this.v, { x, y, z } = e
    const g = h.groundAt(x, z, y - 0.6)
    switch (e.a) {
      case MIX.PRESS: {
        const s = w.shots.find(q => q.owner === e.f && q.hold > 0 && Math.abs(q.x - x) + Math.abs(q.z - z) < 1)
        if (!s) break
        const q = new Surge(h, x, y - 0.6, z, s.dx, s.dz)
        const b = w.geo.obbs[s.wall]
        if (b) q.block(b)
        q.wall = s.wall
        this.add(q.pour(s.r * 1.75, 1.9, 3.6, 11, 0.55))
        v.splash(x + s.dx * 0.8, g, z + s.dz * 0.8, 1.6)
        h.flash(x, y + 1, z, WATER.light, 60, 12, 0.35)
        break
      }
      case MIX.BURST: {
        // the wall gives way: blocks fly with the water
        const q = this.surges.find(k => k.wall >= 0 && Math.hypot(k.x - x, k.z - z) < 5)
        const dx = q?.dx ?? 0, dz = q?.dz ?? 0
        q?.open()
        if (q) q.wall = -1
        for (let k = 0; k < 26; k++) {
          const a = S() * 2.4, sp = 5 + R() * 9
          h.bit(k % 3 ? 'rock0' : 'rock1', x - dz * a, g + 0.3 + R() * 2, z + dx * a, dx * sp + S() * 3, 2 + R() * 6, dz * sp + S() * 3, 0.16 + R() * 0.34, 4 + R() * 3, rockColor(k), g)
        }
        for (let k = 0; k < 40; k++) {
          const a = S() * 2.2, back = R() < 0.55
          h.blobs.add(x - dz * a, g + 0.6 + R() * 1.6, z + dx * a, { pal: k % 4 ? WATER : ICE, r0: 0.18 + R() * 0.2, r1: 0.06, life: 0.8 + R() * 0.5, vx: dx * (back ? -7 : 8) * R() + S() * 3, vy: 4 + R() * 7, vz: dz * (back ? -7 : 8) * R() + S() * 3, g: 17, stretch: 0.9, amp: 0.3, heat: 0.25, hold: 0.85 })
        }
        v.dust(x, g, z, 1.6, DIRT)
        h.cards.ring.add(x, y, z, { life: 0.4, w0: 1, w1: 8, a: WATER.core, b: WATER.edge, mode: MODE.FLAT, ax: dx, ay: 0.001, az: dz, add: 0.4 })
        h.decals.add(x, g, z, { tile: TILE.CRACK, r: 3.2, life: 12, color: [0.05, 0.035, 0.03], alpha: 0.9 })
        h.punch = Math.max(h.punch, 0.45)
        break
      }
      case MIX.HELD: {
        const q = this.surges.find(k => k.wall >= 0 && Math.hypot(k.x - x, k.z - z) < 5)
        v.splash(x, g, z, 1.4)
        if (q) for (let k = 0; k < 24; k++) h.blobs.add(x - q.dz * S() * 2.4, g + 1 + R(), z + q.dx * S() * 2.4, { pal: WATER, r0: 0.18 + R() * 0.16, r1: 0.06, life: 0.8, vx: -q.dx * (3 + R() * 6), vy: 3 + R() * 4, vz: -q.dz * (3 + R() * 6), g: 16, stretch: 0.9, amp: 0.3, heat: 0.25, hold: 0.85 })
        break
      }
      case MIX.STEAM: {
        for (const [id, q] of this.waves) if (Math.hypot(q.x - x, q.z - z) < 4 && !w.shots.some(s => s.id === id)) this.waves.delete(id)
        // both lose their shape: a white flash, a hiss, and a cloud that rolls up
        h.cards.star.add(x, y, z, { life: 0.12, w0: 1.8, w1: 3, a: [1.6, 1.6, 1.6], b: STEAM.mid, rot: R() * 6, add: 0.2 })
        for (let k = 0; k < 2; k++) h.cards.ring.add(x, y, z, { life: 0.4 + k * 0.12, w0: 0.8, w1: 6 + k * 3, a: STEAM.core, b: STEAM.edge, add: 0.2, alpha: 0.7 })
        for (let k = Math.round(34 * h.amount); k > 0; k--) {
          const a = R() * 6.283, sp = 1.5 + R() * 5
          h.blobs.add(x + Math.cos(a) * 0.5, y + S() * 0.5, z + Math.sin(a) * 0.5, { pal: STEAM, lit: 1, r0: 0.3 + R() * 0.3, r1: 1 + R() * 1.1, life: 1 + R() * 1.1, delay: R() * 0.12, vx: Math.cos(a) * sp, vy: 0.8 + R() * 2.6, vz: Math.sin(a) * sp, drag: 2.6, g: -1.3, amp: 0.45, flow: 0.16, hold: 0.25 })
        }
        for (let k = 0; k < 12; k++) h.blobs.add(x, y, z, { pal: k % 2 ? WATER : FIRE, r0: 0.14, r1: 0.03, life: 0.35 + R() * 0.2, vx: S() * 7, vy: 2 + R() * 4, vz: S() * 7, g: 9, stretch: 0.7 })
        h.decals.add(x, g, z, { tile: TILE.WET, r: 2.6, life: 6, color: [0.03, 0.05, 0.08], alpha: 0.5 })
        h.flash(x, y, z, 0xffffff, 70, 10, 0.25)
        break
      }
      case MIX.FED:
        for (let k = 0; k < 3; k++) v.swirl(x, y - 0.5 + k * 0.4, z, 1.1 + k * 0.4, AIR, 0.35, true, 0.12)
        for (let k = 0; k < 16; k++) {
          const a = k * 0.393
          h.blobs.add(x + Math.cos(a) * 0.8, y, z + Math.sin(a) * 0.8, { pal: FIRE, r0: 0.35, r1: 0.8, life: 0.4 + R() * 0.25, vx: -Math.sin(a) * 6, vy: 2 + R() * 4, vz: Math.cos(a) * 6, stretch: 0.6, heat: 0.15, amp: 0.45 })
        }
        h.flash(x, y, z, FIRE.light, 110, 14, 0.35)
        break
      case MIX.MOLTEN:
        v.embers(x, y, z, 24, 5, 1.4)
        h.cards.ring.add(x, y, z, { life: 0.35, w0: 0.5, w1: 4, a: FIRE.core, b: FIRE.edge, add: 0.5 })
        h.flash(x, y, z, FIRE.light, 90, 11, 0.4)
        break
      case MIX.MUD:
        for (let k = Math.round(34 * h.amount); k > 0; k--) h.blobs.add(x + S() * 0.6, y + S() * 0.3, z + S() * 0.6, { pal: MUD, r0: 0.16 + R() * 0.2, r1: 0.08, life: 0.7 + R() * 0.4, vx: S() * 6, vy: 3 + R() * 6, vz: S() * 6, g: 18, stretch: 0.6, amp: 0.35, hold: 0.8 })
        v.pebbles(x, g, z, 8, 5, 0.14)
        v.splash(x, g, z, 0.9)
        break
      case MIX.SPRAY:
        for (let k = Math.round(46 * h.amount); k > 0; k--) h.blobs.add(x + S(), y + S() * 0.7, z + S(), { pal: k % 3 ? WATER : ICE, r0: 0.08 + R() * 0.1, r1: 0.03, life: 0.6 + R() * 0.4, vx: S() * 10, vy: 1 + R() * 6, vz: S() * 10, g: 9, drag: 1, stretch: 0.9, heat: 0.25 })
        for (let k = 0; k < 9; k++) h.blobs.add(x, y, z, { pal: STEAM, lit: 1, r0: 0.4, r1: 1.2, life: 0.8, vx: S() * 5, vy: 1, vz: S() * 5, drag: 2.5, amp: 0.4, flow: 0.15, hold: 0.2 })
        for (let k = 0; k < 4; k++) v.swirl(x, y - 0.6 + k * 0.4, z, 1.3, AIR, 0.35, true, 0.1)
        break
      case MIX.GRAVEL:
        v.pebbles(x, y - 0.4, z, 22, 7, 0.12, g)
        for (let k = 0; k < 14; k++) h.blobs.add(x, y, z, { pal: DUST, lit: 1, r0: 0.35, r1: 1.2 + R() * 0.6, life: 0.7 + R() * 0.5, vx: S() * 6, vy: 0.5 + R() * 2, vz: S() * 6, drag: 2.6, amp: 0.45, flow: 0.14, hold: 0.2 })
        v.swirl(x, y, z, 1.6, AIR, 0.4, true, 0.12)
        break
      case MIX.HISS:
        for (let k = 0; k < 6; k++) v.steam(x + S() * 0.4, y - 0.2, z + S() * 0.4, 1.1)
        break
      case MIX.FIREWHIRL:
        v.embers(x, g + 0.6, z, 40, 9, 2)
        v.groundRing(x, g, z, 5, FIRE, 0.5)
        h.flash(x, g + 2, z, FIRE.light, 150, 18, 0.6)
        break
      case MIX.SPOUT:
        v.splash(x, g, z, 2.4)
        v.groundRing(x, g, z, 5, WATER, 0.5)
        break
    }
  }

  private add(s: Surge): void {
    if (this.surges.length >= 3) this.surges.shift()
    this.surges.push(s)
  }

  update(w: World, dt: number): void {
    const wave = SHAPES.indexOf('wave')
    for (const s of w.shots) if (s.shape === wave) this.waves.set(s.id, { x: s.x, y: s.y, z: s.z, dx: s.dx, dz: s.dz, r: s.r, held: s.hold > 0 })
    for (const [id, q] of this.waves) if (!w.shots.some(s => s.id === id)) {
      this.waves.delete(id)
      if (!q.held && dt > 0) this.add(new Surge(this.h, q.x, q.y - 0.6, q.z, q.dx, q.dz).pour(q.r * 1.75, 1.3, 3, 8))
    }
    for (let k = this.surges.length - 1; k >= 0; k--) {
      const q = this.surges[k]!
      if (q.wall >= 0 && !w.living.objs.some(o => o.obb === q.wall)) {
        q.open()
        q.wall = -1
      }
      if (!q.update(dt)) this.surges.splice(k, 1)
    }
  }
}
export { MUDDY }
