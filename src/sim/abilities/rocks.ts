// Boulder uses the ground and the buildings as ammunition:
// - a thump (overhead blows, ground pound) lifts loose stones out of the floor, they hover for some seconds
// - his next blow sends every hovering stone near him at the enemy
// - a blow against a stone pillar, a stone wall or a part of a building breaks it, and the pieces fly at the enemy
import { atan2, cos, sin } from '../dmath'
import type { Fighter } from '../fighter'
import { breakObject, OBJ, type Obj } from '../level/living'
import { boxGap } from '../level/landmarks'
import { terrainAt } from '../physics/geom'
import { next } from '../rng'
import type { World } from '../world'
import { lockOn, SHAPES } from './engine'
import { dmgMul } from './forms'

/** A stone in the air. t: ticks since it left the floor. */
export type Rock = { id: number; owner: number; x: number; y: number; z: number; t: number; size: number }

const LIFE = 260
const RISE = 16
const MAX = 8

/** Lift n stones out of the floor around a point. */
export function thump(w: World, f: Fighter, x: number, z: number, n: number): void {
  for (let k = 0; k < n; k++) {
    if (w.rocks.filter(r => r.owner === f.id).length >= MAX) return
    const a = f.facing + (k - (n - 1) / 2) * 0.9 + (next(w.rng) - 0.5) * 0.4
    const d = 1.3 + next(w.rng) * 0.7
    const rx = x - sin(a) * d
    const rz = z - cos(a) * d
    const g = terrainAt(w.geo.hf, rx, rz)
    if (!g || g.h < -20) continue
    // on a floor of stone above the terrain: start at the feet
    const y = Math.max(g.h, f.grounded ? f.pos.y : g.h)
    w.rocks.push({ id: w.nextShot++, owner: f.id, x: rx, y, z: rz, t: 0, size: 0.34 + next(w.rng) * 0.2 })
  }
}

/** One flying stone, aimed at the enemy in front or along the aim. */
function shoot(w: World, f: Fighter, x: number, y: number, z: number, size: number, dmg: number, off: number, wait: number): void {
  const t = lockOn(w, f, f.facing, 26, 0.9)
  const yaw = (t ? atan2(-(t.pos.x - x), -(t.pos.z - z)) : f.facing) + off
  let up = 0.06
  let near = false
  if (t) {
    const h = Math.sqrt((t.pos.x - x) * (t.pos.x - x) + (t.pos.z - z) * (t.pos.z - z)) || 1
    // point blank: the stones add to the string and do not push the enemy out of it
    near = h < 4.5
    up = Math.max(-0.7, Math.min(0.7, (t.pos.y + 0.9 - y) / h))
  }
  const l = Math.sqrt(1 + up * up)
  w.shots.push({
    id: w.nextShot++, owner: f.id, x, y, z, dx: -sin(yaw) / l, dy: up / l, dz: -cos(yaw) / l,
    speed: 25 - wait, born: w.tick, life: 80, dmg: dmg * dmgMul(f), r: size, kb: near ? 0.6 : 5 + size * 5, up: near ? 0 : 2.5, pierce: 0, explode: size > 0.6 && !near ? 1.8 : 0, stun: near ? 0.36 : 0.3, burn: 0,
    grav: 2, homing: 0.25, cal: 8, shape: SHAPES.indexOf('rock'), tint: 0x9a7a58, hit: [], elem: 3, crater: 0, ground: false, slow: 0, hold: 0, wall: -1,
  })
}

/** Called when a blow of a rock fighter comes out. (x, y, z): the fist. broke: parts of the map that this blow broke. */
export function punchRocks(w: World, f: Fighter, x: number, y: number, z: number, broke: number): void {
  let n = 0
  // stones that hover near him
  for (let k = w.rocks.length - 1; k >= 0; k--) {
    const r = w.rocks[k]!
    if (r.owner !== f.id || r.t < 6 || Math.abs(r.x - f.pos.x) > 5 || Math.abs(r.z - f.pos.z) > 5 || Math.abs(r.y - f.pos.y) > 4) continue
    w.rocks.splice(k, 1)
    shoot(w, f, r.x, r.y, r.z, r.size, 13, 0, n++ * 1.5)
  }
  // a pillar or a wall: his own, or one of another player
  const lv = w.living
  for (let k = lv.objs.length - 1; k >= 0; k--) {
    const o: Obj = lv.objs[k]!
    if (o.obb < 0 || (o.kind !== OBJ.PILLAR && o.kind !== OBJ.STONE_WALL)) continue
    const b = w.geo.obbs[o.obb]!
    if (boxGap(b, x, y, z) > 0.95) continue
    const g = o.grow
    if (o.kind === OBJ.PILLAR) {
      const parts = Math.min(5, Math.round(2 + g))
      for (let q = 0; q < parts; q++) shoot(w, f, o.x - sin(f.facing) * 0.6, Math.min(b.max.y - 0.5, f.pos.y + 0.9 + q * 0.75), o.z - cos(f.facing) * 0.6, 0.62 + 0.12 * g, 12, (q % 2 ? 0.05 : -0.05) * q, q * 1.5)
    } else {
      const parts = Math.min(9, Math.round(3 + g * 2))
      for (let q = 0; q < parts; q++) {
        const u = parts === 1 ? 0 : (q / (parts - 1)) * 2 - 1
        shoot(w, f, b.c.x + b.ax.x * b.half.x * 0.85 * u, f.pos.y + 0.8 + (q % 2) * 0.8, b.c.z + b.ax.z * b.half.x * 0.85 * u, 0.55, 11, 0, (q % 3) * 1.5)
      }
    }
    breakObject(w, o)
    n++
  }
  // a piece of a building
  for (let q = 0; q < Math.min(3, broke); q++) shoot(w, f, x, y + 0.3 * q, z, 0.45, 12, (q - 1) * 0.12, q * 1.5)
  if (n + broke > 0) w.phys.shake = Math.max(w.phys.shake, 0.25)
}

/** Once per tick: hovering stones rise, wait and fall back. */
export function stepRocks(w: World): void {
  for (let k = 0; k < w.rocks.length; k++) {
    const r = w.rocks[k]!
    r.t += 1
    const o = w.fighters[r.owner]
    if (r.t >= LIFE || !o || o.hp <= 0) {
      w.rocks.splice(k--, 1)
      continue
    }
    if (r.t > RISE) {
      // they float along with him, at his sides
      const dx = r.x - o.pos.x
      const dz = r.z - o.pos.z
      const d = Math.sqrt(dx * dx + dz * dz) || 1
      if (d > 2.3) {
        const k = ((d - 2.1) / d) * 0.14
        r.x -= dx * k
        r.z -= dz * k
      }
      r.y += (o.pos.y + 1.2 + r.size - r.y) * 0.1
    }
    if (r.t <= RISE) r.y += ((1 - (r.t - 0.5) / RISE) * 2 * (1.15 + r.size)) / RISE
  }
}
