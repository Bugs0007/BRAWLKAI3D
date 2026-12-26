// Where bots can go on a map of islands. The map gives the islands and places to walk to. A bot that wants to reach another
// island runs to a wind pad. Near an edge, or near lava, it turns back to the middle of its island.
import { ACT, type Fighter } from '../fighter'
import { nearObbs, terrainAt } from '../physics/geom'
import { call, returns } from '../rules'
import type { World } from '../world'

export type NavIsle = { name: string; x: number; z: number; r: number; /** waypoints */ way: [number, number][] }
export type Nav = { isles: NavIsle[] }

const NEARBY = 28
/** The island at a place, or the nearest one. */
export function navIsle(n: Nav, x: number, z: number): number {
  let best = 0
  let gap = 1e9
  for (let i = 0; i < n.isles.length; i++) {
    const q = n.isles[i]!
    const g = Math.sqrt((x - q.x) * (x - q.x) + (z - q.z) * (z - q.z)) - q.r
    if (g < gap) {
      gap = g
      best = i
    }
  }
  return best
}

/** Is there something to stand on at (x, z), not far below y, and no lava? */
export function footing(w: World, x: number, y: number, z: number): boolean {
  for (const h of w.level.living.hazards) if (h.kind === 'lava') for (const s of h.spots) if ((x - s[0]) * (x - s[0]) + (z - s[1]) * (z - s[1]) < (s[2] + 0.5) * (s[2] + 0.5) && y < s[3] + 2) return onBox(w, x, y, z)
  const t = terrainAt(w.geo.hf, x, z)
  return (t !== null && t.h > y - 9 && t.h > -20) || onBox(w, x, y, z)
}
function onBox(w: World, x: number, y: number, z: number): boolean {
  for (const i of nearObbs(w.geo, x, z)) {
    const b = w.geo.obbs[i]!
    if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y < y + 0.6 && b.max.y > y - 5) return true
  }
  return false
}

/** Who falls off an island comes back on the same island, not on the other side of the world: the open place nearest to where he fell. */
export function backSpot(w: World, x: number, z: number): { x: number; y: number; z: number } | null {
  const n = w.level.nav
  if (!n) return null
  let best: { x: number; y: number; z: number } | null = null
  let bd = 1e9
  for (const p of n.isles[navIsle(n, x, z)]!.way) {
    const g = terrainAt(w.geo.hf, p[0], p[1])
    const d = (p[0] - x) * (p[0] - x) + (p[1] - z) * (p[1] - z)
    if (!g || g.h < -20 || d >= bd) continue
    bd = d
    best = { x: p[0], y: g.h + 1.6, z: p[1] }
  }
  return best
}

/** The island where the action is: where the player is, or a place that changes every 40 s in a match of bots only. */
function hotIsle(w: World, n: Nav): number {
  for (const f of w.fighters) if (f.bot === 0 && f.respawnT <= 0) return navIsle(n, f.pos.x, f.pos.z)
  const k = Math.floor(w.tick / 2400)
  return k % 2 === 0 ? 0 : 1 + (((k - 1) / 2 + w.seed) % (n.isles.length - 1))
}

/** Two bots alone: the one who was knocked out comes back on the island of the fight, not on the other side of the world. */
export function duelSpot(w: World, f: Fighter): { x: number; y: number; z: number } | null {
  const n = w.level.nav
  const all = w.fighters.filter(q => q.clone === 0)
  if (!n || all.length !== 2 || all.some(q => q.bot === 0)) return null
  const foe = all.find(q => q !== f)!
  let best: { x: number; y: number; z: number } | null = null
  let bd = 1e9
  for (const p of n.isles[navIsle(n, foe.pos.x, foe.pos.z)]!.way) {
    const g = terrainAt(w.geo.hf, p[0], p[1])
    if (!g || g.h < -20) continue
    const d = Math.sqrt((p[0] - foe.pos.x) * (p[0] - foe.pos.x) + (p[1] - foe.pos.z) * (p[1] - foe.pos.z))
    const off = Math.abs(d - 20)
    if (off < bd) {
      bd = off
      best = { x: p[0], y: g.h + 1.6, z: p[1] }
    }
  }
  return best
}

/**
 * A place to run to when no enemy is close, or null: the bot's own plan is fine. foeAt: place of the nearest enemy.
 */
export function navGoal(w: World, f: Fighter, foe: Fighter | null, /** he has to go there (rules.ts) */ must: { x: number; z: number; isle: number } | null = null): { x: number; z: number; far: boolean } | null {
  const n = w.level.nav
  if (!n) return must ? { x: must.x, z: must.z, far: false } : null
  const here = navIsle(n, f.pos.x, f.pos.z)
  // a duel of two bots (watch mode) stays where the fighters are: nobody walks away from a fight
  // two are left (nobody comes back in a battle royale and in a wave): the same
  const up = w.fighters.filter(q => q.clone === 0 && (returns(w) || q.act !== ACT.DEAD))
  const duel = up.length === 2 && up.every(q => q.bot > 0)
  let to = must ? must.isle : hotIsle(w, n)
  if (must) {
    if (must.isle === here) return { x: must.x, z: must.z, far: false }
  } else if (duel) {
    // nobody travels for nothing: a fight goes to another island only when a blow sends one of them there (combat/crit.ts).
    // Apart all the same: one goes to the other, who waits. Not both, or they change places for ever
    if (!foe) return null
    const there = navIsle(n, foe.pos.x, foe.pos.z)
    if (there === here) return null
    to = f.id < foe.id ? there : here
  } else if (foe) {
    const there = navIsle(n, foe.pos.x, foe.pos.z)
    const dx = foe.pos.x - f.pos.x
    const dz = foe.pos.z - f.pos.z
    if (there === here && dx * dx + dz * dz < (to === here ? NEARBY * NEARBY : 7 * 7)) return null
    if (to === here && dx * dx + dz * dz < NEARBY * NEARBY) to = there
  }
  if (here === to) {
    const way = n.isles[here]!.way
    const p = way[(Math.floor(w.tick / 240) + f.id * 3) % way.length]!
    return { x: p[0], z: p[1], far: false }
  }
  // a pad that leads there, else one that leads to the main island
  const pads = w.level.pads ?? []
  let best = -1
  let bd = 1e9
  for (const want of [n.isles[to]!.name, n.isles[0]!.name]) {
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i]!
      if (p.to !== want || navIsle(n, p.x, p.z) !== here) continue
      const d = (p.x - f.pos.x) * (p.x - f.pos.x) + (p.z - f.pos.z) * (p.z - f.pos.z)
      if (d < bd) {
        bd = d
        best = i
      }
    }
    if (best >= 0) break
  }
  if (best < 0) return { x: n.isles[here]!.x, z: n.isles[here]!.z, far: false }
  return { x: pads[best]!.x, z: pads[best]!.z, far: true }
}

/** Does this bot want to use a wind pad now? A bot that only fights near a pad must not be carried away. */
export function wantsPad(w: World, f: Fighter): boolean {
  if (!w.level.nav) return true
  let foe: Fighter | null = null, best = 1e9
  for (const o of w.fighters) {
    if (o === f || o.team === f.team || o.respawnT > 0) continue
    const d = (o.pos.x - f.pos.x) * (o.pos.x - f.pos.x) + (o.pos.z - f.pos.z) * (o.pos.z - f.pos.z)
    if (d < best) {
      best = d
      foe = o
    }
  }
  return navGoal(w, f, foe, call(w, f))?.far === true
}

/** Turn a run direction away from an edge. (dx, dz): unit direction. Returns the direction to use, or null: it is safe. */
export function navGuard(w: World, f: Fighter, dx: number, dz: number): [number, number] | null {
  const n = w.level.nav
  if (!n || w.living.rides?.on.some(r => r.f === f.id)) return null
  const { x, y, z } = f.pos
  const sp = Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z)
  const a = 1.4 + sp * 0.12
  // along the keys and along the speed
  const vx = sp > 2 ? f.vel.x / sp : dx
  const vz = sp > 2 ? f.vel.z / sp : dz
  const ahead = f.grounded ? footing(w, x + dx * a, y, z + dz * a) && footing(w, x + vx * a, y, z + vz * a) && footing(w, x + dx * a * 2, y, z + dz * a * 2) : footing(w, x, y, z) && footing(w, x + vx * 1.5, y, z + vz * 1.5)
  if (ahead) return null
  // the side that has ground, else back to the middle
  if (f.grounded) for (const s of [0.6, -0.6, 1.2, -1.2]) {
    const c = 1 - s * s * 0.5
    const l = Math.sqrt(c * c + s * s)
    const nx = (dx * c - dz * s) / l
    const nz = (dx * s + dz * c) / l
    if (footing(w, x + nx * a, y, z + nz * a) && footing(w, x + nx * a * 2, y, z + nz * a * 2)) return [nx, nz]
  }
  const q = n.isles[navIsle(n, x, z)]!
  const l = Math.sqrt((q.x - x) * (q.x - x) + (q.z - z) * (q.z - z)) || 1
  return [(q.x - x) / l, (q.z - z) / l]
}
