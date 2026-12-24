// Where bots can go on a map of islands. The map gives the islands and places to walk to. A bot that wants to reach another
// island runs to a wind pad. Near an edge, or near lava, it turns back to the middle of its island.
import type { Fighter } from '../fighter'
import { nearObbs, terrainAt } from '../physics/geom'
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

/** The island where the action is: where the player is, or a place that changes every 40 s in a match of bots only. */
function hotIsle(w: World, n: Nav): number {
  for (const f of w.fighters) if (f.bot === 0 && f.respawnT <= 0) return navIsle(n, f.pos.x, f.pos.z)
  const k = Math.floor(w.tick / 2400)
  return k % 2 === 0 ? 0 : 1 + (((k - 1) / 2 + w.seed) % (n.isles.length - 1))
}

/**
 * A place to run to when no enemy is close, or null: the bot's own plan is fine. foeAt: place of the nearest enemy.
 */
export function navGoal(w: World, f: Fighter, foe: Fighter | null): { x: number; z: number; far: boolean } | null {
  const n = w.level.nav
  if (!n) return null
  const here = navIsle(n, f.pos.x, f.pos.z)
  // a duel of two bots (watch mode) stays where the fighters are: nobody walks away from a fight
  const duel = w.fighters.every(q => q.bot > 0) && w.fighters.filter(q => q.clone === 0).length === 2
  let to = hotIsle(w, n)
  if (duel && !foe) to = here // the other one is knocked out: he comes back here
  else if (duel && foe) {
    const there = navIsle(n, foe.pos.x, foe.pos.z)
    if (there === here) return null
    // the first one waits near the pads, the second one comes to him
    to = f.id < foe.id ? here : there
  }
  if (foe) {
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
