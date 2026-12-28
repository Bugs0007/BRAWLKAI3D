// The fighters use the world. When a fighter begins an attack of his element, he takes what lies around him:
//   Boulder: the rubble and the broken stones. They fly to him, some stay in the air beside him for his next blow, and the floor is clean.
//   Tide:    a pond, a river, snow, ice, a frost pool, steam. He puts out flames near him. With no water near he pulls up mist.
//   Ember:   the flames on the floor (they go out) and the heat of burning houses and lava.
//   Gale:    loose stones and the free air high up. His wind sweeps the small parts away.
//   Volt:    lamps, metal and wet ground.
//   Umbra:   the shadow of a house, his own shadow, smoke and steam.
// More of it makes the attack stronger, up to NATURE.most. It is a bonus: with nothing near him his attack is as strong as always.
import type { Fighter } from '../fighter'
import { houseNear } from '../level/landmarks'
import { OBJ } from '../level/living'
import type { World } from '../world'
import { thump } from './rocks'

export const NATURE = { most: 0.2, reach: 11 } as const
const EL: Record<string, number> = { fire: 1, water: 2, earth: 3, air: 4, lightning: 5, shadow: 6 }
const sq = (x: number): number => x * x

/** Lamps and metal things of a level, once. */
const METAL = new WeakMap<object, number[]>()
function metalOf(w: World): number[] {
  const lm = w.level.landmarks
  if (!lm) return []
  let l = METAL.get(lm)
  if (!l) {
    l = []
    lm.solids.forEach((s, i) => {
      if (s && s.mark >= 0 && /^(lantern|anvil|pylon|mast|giant|crystal)/.test(lm.marks[s.mark]!.name)) l!.push(i)
    })
    METAL.set(lm, l)
  }
  return l
}

/** Called when the cast begins. Sets f.nat (0..1), read by dmgMul while he casts. */
export function drawNature(w: World, f: Fighter): void {
  f.nat = 0
  const el = EL[f.element] ?? 0
  if (el === 0 || f.clone > 0) return
  const px = f.pos.x, py = f.pos.y, pz = f.pos.z, r2 = NATURE.reach * NATURE.reach, lv = w.living
  let n = 0, told = 0
  const take = (x: number, y: number, z: number, k: number): void => {
    n += k
    if (told++ < 7) w.events.push({ kind: 'draw', f: f.id, x, y, z, a: Math.min(1, k), el })
  }
  const near = (x: number, z: number, y = py): boolean => sq(x - px) + sq(z - pz) < r2 && Math.abs(y - py) < 9
  if (el === 3 || el === 4) {
    const q = lv.rubble
    for (let i = q.length - 3; i >= 0 && n < 1; i -= 3) {
      if (!near(q[i]!, q[i + 1]!)) continue
      const k = Math.min(q[i + 2]!, 4)
      take(q[i]!, py, q[i + 1]!, k * 0.11)
      q[i + 2] = q[i + 2]! - k
      if (q[i + 2]! <= 0.2) q.splice(i, 3)
    }
    let c = 0
    for (const d of w.phys.debris) {
      if (!d.alive || !near(d.x, d.z, d.y) || c >= 14) continue
      c++
      if (el === 3) d.alive = false
      else {
        const l = Math.sqrt(sq(d.x - px) + sq(d.z - pz)) || 1
        d.vx = ((d.x - px) / l) * 9
        d.vz = ((d.z - pz) / l) * 9
        d.vy = 5
        d.sleep = 0
        d.cd = 70
      }
      if (c % 4 === 1) take(d.x, d.y, d.z, 0.12)
    }
    if (el === 3 && n > 0.5) thump(w, f, px, pz, 1)
    if (el === 4 && !f.grounded) take(px, py + 3, pz, 0.35)
  }
  for (const s of w.level.living.wells ?? []) {
    if (s.el !== el) continue
    const l = Math.sqrt(sq(s.x - px) + sq(s.z - pz)), gap = l - s.r
    if (gap > 6 || Math.abs(s.y - py) > 12) continue
    // from the nearest place of the pond, not from its middle
    const k = gap <= 0 ? 0.35 : 1 - s.r / l
    for (let q = -1; q <= 1; q++) take(px + (s.x - px) * k - (s.z - pz) * 0.25 * q, s.y, pz + (s.z - pz) * k + (s.x - px) * 0.25 * q, 0.3)
  }
  if (el === 1) {
    for (let i = lv.fires.length - 1; i >= 0 && n < 1; i--) {
      const q = lv.fires[i]!
      if (!near(q.x, q.z, q.y)) continue
      take(q.x, q.y + 0.4, q.z, 0.2)
      lv.fires.splice(i, 1)
    }
    lv.solid.burn.forEach((b, i) => {
      const c = w.geo.obbs[i]!.c
      if (b > 60 && n < 1 && near(c.x, c.z, c.y)) take(c.x, c.y, c.z, 0.14)
    })
  }
  for (const o of lv.objs) {
    if (!near(o.x, o.z, o.y)) continue
    if (el === 2 && (o.kind === OBJ.FROST_POOL || o.kind === OBJ.ICE_WALL || o.kind === OBJ.STEAM)) take(o.x, o.y, o.z, 0.4)
    else if (el === 5 && (o.kind === OBJ.FROST_POOL || o.kind === OBJ.MUD || o.kind === OBJ.STEAM)) take(o.x, o.y, o.z, 0.3)
    else if (el === 6 && o.kind === OBJ.STEAM) take(o.x, o.y, o.z, 0.3)
  }
  if (el === 5) for (const i of metalOf(w)) {
    if (n >= 1) break
    const b = w.geo.obbs[i]!
    if (lv.solid.hp[i]! > 0 && near(b.c.x, b.c.z, b.c.y)) take(b.c.x, b.max.y, b.c.z, 0.28)
  }
  if (el === 6) {
    const h = houseNear(w, px, pz, 7)
    if (h) for (const q of [-1, 1]) take(px + (h.x - px) * 0.5 + (h.z - pz) * 0.2 * q, py + 0.1, pz + (h.z - pz) * 0.5 - (h.x - px) * 0.2 * q, 0.35 * (1 - h.d / 9))
  }
  if (el === 2) {
    // he puts out the flames near him, and the steam is his. Else he pulls the mist up from the sea of clouds
    for (let i = lv.fires.length - 1; i >= 0 && n < 1; i--) {
      const q = lv.fires[i]!
      if (!near(q.x, q.z, q.y)) continue
      take(q.x, q.y, q.z, 0.25)
      w.events.push({ kind: 'mix', f: f.id, x: q.x, y: q.y + 0.4, z: q.z, a: 16 })
      lv.fires.splice(i, 1)
    }
    if (n < 0.5) for (const q of [-1, 1]) take(px + q * 3.5, py - 0.5, pz - q * 2, 0.25)
  }
  // his own shadow is always there
  if (el === 6 && n < 0.5) take(px, py, pz, 0.5)
  f.nat = Math.min(1, n)
}
