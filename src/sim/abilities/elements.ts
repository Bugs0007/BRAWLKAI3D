// The four elements meet. Attacks of two enemies, walls, fires and winds change each other:
//   water + stone wall : the wave stands at the wall and presses. The wall cracks and breaks, the water splashes back.
//                        A big wall holds, but it stays cracked.
//   fire + water       : steam. The weaker one is gone, equal ones are both gone.
//   fire + air         : the wind feeds the fire: it grows.
//   fire + earth       : the rock glows and burns whoever it hits.
//   water + earth      : mud: a slow place on the ground.
//   water + air        : spray. A strong wind blows the wave back.
//   earth + air        : the wind grinds the rock to gravel.
//   tornado + fire     : a whirl of fire. tornado + water: a waterspout.
// Pure and deterministic. The picture for each case is in src/render/fx/mix.ts (event 'mix').
import type { Fighter } from '../fighter'
import { alive } from '../combat/combat'
import { boxGap } from '../level/landmarks'
import { breakObject, OBJ, spawnObject, type Obj } from '../level/living'
import { terrainAt } from '../physics/geom'
import type { World } from '../world'
import type { Shot, Zone } from './engine'
import { sayOutcome } from './outcome'
import { impactHurt } from '../combat/combat'

export const FIRE = 1, WATER = 2, EARTH = 3, AIR = 4

/** Event 'mix', a = one of these. */
export const MIX = { PRESS: 1, BURST: 2, HELD: 3, STEAM: 10, FED: 11, MOLTEN: 12, MUD: 13, SPRAY: 14, GRAVEL: 15, HISS: 16, FIREWHIRL: 17, SPOUT: 18, SHOCK: 19, SAND: 20, THUNDER: 21, GLOOM: 22, SCALD: 23 } as const

export const HOLD = {
  ticks: 40, // the wave presses this long
  force: 3.6, // wall health that a wave takes, per point of damage
  back: 7, // metres: the caster is pushed by his own water when he stands this near
} as const

const sq = (v: number): number => v * v
const mix = (w: World, a: number, owner: number, x: number, y: number, z: number, src = -1): void => {
  w.events.push({ kind: 'mix', f: owner, x, y, z, a, src })
}
const force = (s: Shot): number => s.dmg * (1 + Math.min(4, s.pierce) * 0.06) + s.explode * 3
const floorAt = (w: World, x: number, y: number, z: number): number | null => {
  const g = terrainAt(w.geo.hf, x, z)
  return g && g.h > -20 && y - g.h < 2.6 ? g.h : null
}

export function steam(w: World, owner: number, x: number, y: number, z: number, r: number): void {
  mix(w, MIX.STEAM, owner, x, y, z)
  spawnObject(w, owner, OBJ.STEAM, x, floorAt(w, x, y, z) ?? y - 0.8, z, 0, Math.max(1.2, Math.min(5, r)), 1, 1, 1, 1.8)
}

/** Take the power of b out of a. False: nothing is left of a. */
function wear(a: Shot, b: Shot): boolean {
  const k = 1 - (force(b) / Math.max(0.1, force(a))) * 0.85
  if (k < 0.3) return false
  a.dmg *= k
  a.explode *= k
  a.r *= 0.6 + 0.4 * k
  return true
}

/** Two enemy shots of different elements touch. null: no rule, use the plain clash. Else which of them stay. */
export function meet(w: World, a: Shot, b: Shot): { a: boolean; b: boolean } | null {
  if (a.elem === b.elem || a.elem < 1 || b.elem < 1) return null
  if (a.elem > 4 || b.elem > 4) {
    // lightning and shadow: the stronger one goes on, weaker. Equal ones are both gone
    const fa = force(a), fb = force(b), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2
    const ka = fa > fb && wear(a, b), kb = fb > fa && wear(b, a)
    sayOutcome(w, a.owner, a.elem, b.elem, x, y, z, 0)
    if ((a.elem === WATER || b.elem === WATER) && Math.max(a.elem, b.elem) === 5) spawnObject(w, a.owner, OBJ.STEAM, x, floorAt(w, x, y, z) ?? y - 0.8, z, 0, 2, 1, 1, 1, 1.4)
    return { a: ka, b: kb }
  }
  // sort by element, so every pair has one place
  const swap = a.elem > b.elem
  const p = swap ? b : a, q = swap ? a : b
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2
  const fp = force(p), fq = force(q)
  let kp = false, kq = false
  if (p.elem === FIRE && q.elem === WATER) {
    if (fp > fq) kp = wear(p, q)
    else kq = wear(q, p)
    steam(w, p.owner, x, y, z, 1.4 + Math.min(fp, fq) * 0.09 + (kp || kq ? 0 : 0.8))
  } else if (p.elem === FIRE && q.elem === AIR) {
    kp = true
    if (p.dmg < 170) {
      p.dmg *= 1.25
      p.r *= 1.25
      p.speed *= 1.12
      p.life += 12
    }
    mix(w, MIX.FED, p.owner, x, y, z, q.owner)
  } else if (p.elem === FIRE && q.elem === EARTH) {
    kq = true
    if (fp > fq * 2) {
      kq = false
      kp = wear(p, q)
      mix(w, MIX.GRAVEL, q.owner, x, y, z, p.owner)
    } else {
      q.burn = Math.max(q.burn, 2.5)
      q.dmg *= 1.15
      mix(w, MIX.MOLTEN, q.owner, x, y, z, p.owner)
    }
  } else if (p.elem === WATER && q.elem === EARTH) {
    if (fp > fq) kp = wear(p, q)
    else kq = wear(q, p)
    mix(w, MIX.MUD, p.owner, x, y, z, q.owner)
    const g = floorAt(w, x, y, z)
    if (g !== null) spawnObject(w, p.owner, OBJ.MUD, x, g, z, 0, Math.min(4.5, 2 + Math.min(fp, fq) * 0.05), 1, 1, 1, 5)
  } else if (p.elem === WATER && q.elem === AIR) {
    mix(w, MIX.SPRAY, p.owner, x, y, z, q.owner)
    if (fq > fp * 0.8) {
      // blown back to the one who sent it
      kp = true
      p.owner = q.owner
      p.dx = -p.dx
      p.dz = -p.dz
      p.dmg *= 0.6
      p.hit = []
      p.born = w.tick
    } else kp = wear(p, q)
  } else {
    // earth and air
    if (fp > fq * 1.6) kp = wear(p, q)
    mix(w, MIX.GRAVEL, p.owner, x, y, z, q.owner)
  }
  return swap ? { a: kq, b: kp } : { a: kp, b: kq }
}

const barrier = (o: Obj): boolean => o.obb >= 0 && (o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR) && o.hp > 0

/**
 * A wave and an enemy stone wall. Returns true while the wave stands at the wall (the caller moves nothing).
 * When it ends the shot has life 0.
 */
export function press(w: World, s: Shot): boolean {
  if (s.elem !== WATER || !s.ground) return false
  if (s.hold > 0) {
    const o = w.living.objs.find(q => q.obb === s.wall)
    s.hold -= 1
    if (o && s.hold > 0) {
      // more and more pressure
      o.hp -= (s.dmg * 0.47 * HOLD.force * 2 * (HOLD.ticks - s.hold)) / (HOLD.ticks * HOLD.ticks)
      if (o.hp > 0) return true
    }
    if (o && o.hp <= 0) {
      mix(w, MIX.BURST, s.owner, o.x, o.y + 1.2, o.z, o.owner)
      breakObject(w, o)
    } else mix(w, MIX.HELD, s.owner, s.x, s.y + 0.8, s.z, o ? o.owner : -1)
    // the water comes back: it hurts nobody, but it carries the caster away when he is near
    const c = w.fighters[s.owner]
    if (c && alive(c) && c.grounded && c.invuln <= 0) {
      const dx = c.pos.x - s.x, dz = c.pos.z - s.z
      const d = Math.sqrt(dx * dx + dz * dz)
      if (d < HOLD.back && d > 0.1 && c.kbT <= 0) {
        c.kbX = (dx / d) * 6
        c.kbZ = (dz / d) * 6
        c.kbT = 14
      }
    }
    s.life = 0
    s.pierce = 0
    s.dmg = 0
    return true
  }
  const team = w.fighters[s.owner]?.team
  const step = s.speed / 60
  for (const o of w.living.objs) {
    if (!barrier(o) || w.fighters[o.owner]?.team === team) continue
    const b = w.geo.obbs[o.obb]!
    // only a wall in front of the wave
    if ((o.x - s.x) * s.dx + (o.z - s.z) * s.dz < 0) continue
    if (boxGap(b, s.x, Math.min(Math.max(s.y, b.min.y), b.max.y), s.z) > 1.15 + step) continue
    s.hold = HOLD.ticks
    s.wall = o.obb
    mix(w, MIX.PRESS, s.owner, s.x, s.y, s.z, o.owner)
    return true
  }
  return false
}

/** A storm drags loose things in from this far, in radii */
const REACH = 2
/** How much loose stone and wood lies in reach of a storm: 0..1. */
function looseAt(w: World, z: Zone): number {
  let n = 0
  const r2 = z.r * z.r * REACH * REACH
  for (const d of w.phys.debris) if (d.alive && (d.x - z.x) * (d.x - z.x) + (d.z - z.z) * (d.z - z.z) < r2 && Math.abs(d.y - z.y) < z.r + 2) n++
  const q = w.living.rubble
  for (let i = 0; i < q.length; i += 3) if ((q[i]! - z.x) * (q[i]! - z.x) + (q[i + 1]! - z.z) * (q[i + 1]! - z.z) < r2) n += q[i + 2]!
  for (const p of w.living.props) if (p.hp > 0 && (p.x - z.x) * (p.x - z.x) + (p.z - z.z) * (p.z - z.z) < r2) n += 1.5
  return Math.min(1, n / 9)
}

/** A storm takes loose pieces with it: they climb and turn around its middle. At the end they fly out. */
function lift(w: World, z: Zone): void {
  if (w.tick % 8 === 0) z.deb = Math.max((z.deb ?? 0) * 0.97, looseAt(w, z))
  if (!z.deb) return
  const last = z.left <= 1 && z.t <= 2
  for (const d of w.phys.debris) {
    if (!d.alive) continue
    const dx = d.x - z.x, dz = d.z - z.z, l2 = dx * dx + dz * dz
    if (l2 > z.r * z.r * REACH * REACH || d.y > z.y + z.r * 1.9 || d.y < z.y - z.r - 1) continue
    const l = Math.sqrt(l2) || 1, ux = dx / l, uz = dz / l
    d.sleep = 0
    d.cd = 3 // the storm does the damage, not each stone
    if (l > z.r * 1.1 && !last) {
      // on the way in
      d.vx += (-ux * 9 - uz * 4 - d.vx) * 0.14
      d.vz += (-uz * 9 + ux * 4 - d.vz) * 0.14
      if (d.y < z.y - z.r * 0.1) d.vy = Math.max(d.vy, 2.5)
      continue
    }
    if (last) {
      d.vx = ux * 15 - uz * 6
      d.vz = uz * 15 + ux * 6
      d.vy = 5
      continue
    }
    const hgt = Math.max(0, d.y - z.y + 1), want = z.r * (0.35 + 0.09 * hgt), sp = 9 + z.r * 0.6
    d.vx += (-uz * sp + ux * (want - l) * 3 - d.vx) * 0.16
    d.vz += (ux * sp + uz * (want - l) * 3 - d.vz) * 0.16
    d.vy += ((hgt < z.r * 1.3 ? 5.5 : -1) - d.vy) * 0.12
  }
  // crates and barrels too
  for (const p of w.living.props) {
    if (p.hp <= 0 || p.fuse > 0) continue
    const dx = p.x - z.x, dz = p.z - z.z, l2 = dx * dx + dz * dz
    if (l2 > z.r * z.r || p.y > z.y + z.r) continue
    const l = Math.sqrt(l2) || 1
    p.rest = 0
    p.vx += ((-dz / l) * 7 - (dx / l) * 2 - p.vx) * 0.12
    p.vz += ((dx / l) * 7 - (dz / l) * 2 - p.vz) * 0.12
    p.vy += (4.5 - p.vy) * 0.12
  }
}

/**
 * The element of a hit stays on him for a moment. Water makes him wet. Lightning on somebody wet bites harder and stops him
 * longer. Fire on somebody wet makes steam, and he does not burn. Water puts a burning one out with a hiss.
 */
export function soak(w: World, a: Fighter, t: Fighter, elem: number): void {
  if (elem === WATER) {
    if (t.burnT > 0) {
      t.burnT = 0
      mix(w, MIX.SCALD, t.id, t.pos.x, t.pos.y + 1, t.pos.z, a.id)
    }
    t.wetT = 240
  } else if (elem === FIRE && t.wetT > 0) {
    t.wetT = 0
    t.burnT = 0
    mix(w, MIX.SCALD, t.id, t.pos.x, t.pos.y + 1, t.pos.z, a.id)
  } else if (elem === 5 && t.wetT > 0) {
    t.wetT = 0
    mix(w, MIX.SHOCK, t.id, t.pos.x, t.pos.y + 1, t.pos.z, a.id)
    t.stagger = Math.max(t.stagger, 22)
    impactHurt(w, t, 9)
  }
}

/** Once per tick: winds take up fire and water. */
export function feedWinds(w: World): void {
  for (const z of w.zones) {
    if ((z.elem === AIR || z.elem === 6) && z.every > 0 && z.pull > 0) lift(w, z)
    if (z.elem !== AIR || z.every <= 0 || z.pull <= 0) continue
    // another storm that stands in it
    if (w.tick % 6 === 0) for (const q of w.zones) if (q !== z && q.elem !== AIR && q.elem !== z.took && (q.x - z.x) * (q.x - z.x) + (q.z - z.z) * (q.z - z.z) < (q.r + z.r) * (q.r + z.r) * 0.3 && z.took === 0) take(w, z, q.elem)
    const r2 = z.r * z.r
    const team = w.fighters[z.owner]?.team
    if (z.took !== FIRE) {
      let n = 0
      for (const f of w.living.fires) if ((f.x - z.x) * (f.x - z.x) + (f.z - z.z) * (f.z - z.z) < r2) n++
      if (n >= 2) take(w, z, FIRE)
    }
    for (let i = w.shots.length - 1; i >= 0; i--) {
      const s = w.shots[i]!
      if (s.elem < 1 || s.elem === AIR || w.fighters[s.owner]?.team === team || s.hold > 0) continue
      if ((s.x - z.x) * (s.x - z.x) + (s.z - z.z) * (s.z - z.z) > r2 || s.y - z.y > z.r * 2) continue
      if (force(s) > 90) continue // a super goes through
      take(w, z, s.elem)
      w.shots.splice(i, 1)
    }
  }
}
function take(w: World, z: Zone, elem: number): void {
  if (z.took === elem) return
  if ((z.took === FIRE && elem === WATER) || (z.took === WATER && elem === FIRE)) {
    z.took = 0
    z.burn = 0
    steam(w, z.owner, z.x, z.y + 1, z.z, z.r)
    return
  }
  if (elem < 1) return
  z.took = elem
  if (elem === FIRE) {
    z.burn = Math.max(z.burn, 1.5)
    z.dmg *= 1.2
  } else if (elem === EARTH) z.deb = 1
  else if (elem === 5) {
    z.dmg *= 1.2
    z.stun += 0.12
  } else if (elem === 6) z.pull *= 1.35
  mix(w, elem === FIRE ? MIX.FIREWHIRL : elem === WATER ? MIX.SPOUT : elem === EARTH ? MIX.SAND : elem === 5 ? MIX.THUNDER : MIX.GLOOM, z.owner, z.x, z.y, z.z)
}

/** A blast of fire or water takes enemy shots of the other one with it. */
export function douse(w: World, a: Fighter, x: number, y: number, z: number, r: number, dmg: number, elem: number): void {
  if (elem !== FIRE && elem !== WATER) return
  const other = elem === FIRE ? WATER : FIRE
  for (let i = w.shots.length - 1; i >= 0; i--) {
    const s = w.shots[i]!
    if (s.elem !== other || w.fighters[s.owner]?.team === a.team) continue
    if (sq(s.x - x) + sq(s.y - y) + sq(s.z - z) > sq(r + s.r)) continue
    if (force(s) > dmg * 2.5 + 8) continue
    steam(w, a.id, s.x, s.y, s.z, 1.5 + s.r)
    w.shots.splice(i, 1)
  }
}
