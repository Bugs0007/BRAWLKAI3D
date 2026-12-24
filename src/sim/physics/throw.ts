// Big throws: every hard hit sends the enemy across the arena. The throw turns a little towards a wall or a house
// (the better show) and away from the edge of an island, so a hard hit does not become a cheap ring-out.
import { cos, sin } from '../dmath'
import { ACT, type Fighter } from '../fighter'
import { launchVel } from './launch'
import { raycast, terrainAt } from './geom'
import type { World } from '../world'

export type Throw = {
  speed: number // m/s along the ground
  up: number // m/s
  time: number // ticks of helpless flight
  smash: number // ticks in which he flies flat and goes through walls, 0 = none
  angles: readonly number[] // turns that are allowed, best first
}
const WIDE = [0, 0.18, -0.18, 0.36, -0.36, 0.54, -0.54] as const
const NEAR = [0, 0.15, -0.15, 0.3, -0.3] as const

export const THROW = {
  /** end of a light string, dash attack */
  ender: { speed: 19, up: 6, time: 48, smash: 0, angles: NEAR },
  /** heavy, guard counter, full charged bolt */
  heavy: { speed: 25, up: 5, time: 56, smash: 26, angles: NEAR },
  /** last hit of the air combo */
  smash: { speed: 31, up: 3.5, time: 66, smash: 66, angles: WIDE },
  /** the hit that knocks out, and the one that ends the match */
  ko: { speed: 24, up: 7, time: 60, smash: 40, angles: NEAR },
  final: { speed: 33, up: 9, time: 90, smash: 70, angles: WIDE },
} as const satisfies Record<string, Throw>

/**
 * The weight of a blow. A hit stop is long enough to feel it: `stopK` x the data + `stopAdd` ticks. The one who is hit
 * stays frozen `late` ticks longer on heavy blows. A push and a throw start fast and slow down (same distance as before).
 */
export const WEIGHT = { stopK: 1.45, stopAdd: 1.5, stopMax: 13, late: 2, push: 1.9, pushKeep: 0.885, burst: 1.4, burstKeep: 0.975, burstT: 16, wall: 5, splat: 6 } as const
/** Ticks of hit stop from the ticks in the data. Quick flurries (2 ticks or less) stay quick. */
export const stopTicks = (n: number): number => (n <= 2 ? n + 1 : Math.min(WEIGHT.stopMax, Math.round(n * WEIGHT.stopK + WEIGHT.stopAdd)))

/** Skills: knockback up to `from` m/s stays as it is, above it the flight grows by `k`. */
export const BLOW = { from: 5, k: 2.1, max: 30, through: 19, reach: 26 } as const
export const blowSpeed = (kb: number): number => (kb <= BLOW.from ? kb : Math.min(Math.max(kb, BLOW.max), BLOW.from + (kb - BLOW.from) * BLOW.k))

/** Turn the unit direction (x, z) as described above. Returns the direction and how much of the speed is safe. */
export function aimThrow(w: World, t: Fighter, fx: number, fz: number, angles: readonly number[]): { x: number; z: number; k: number } {
  const o = { x: t.pos.x, y: t.pos.y + 0.9, z: t.pos.z }
  for (const a of angles) {
    const x = fx * cos(a) - fz * sin(a), z = fx * sin(a) + fz * cos(a)
    const d = raycast(w.geo, o, { x, y: -0.02, z }, BLOW.reach)
    if (d >= 1.5) return { x, z, k: 1 }
  }
  const land = (x: number, z: number, d: number): boolean => {
    const g = terrainAt(w.geo.hf, t.pos.x + x * d, t.pos.z + z * d)
    return !!g && g.h > t.pos.y - 14
  }
  for (const a of angles) {
    const x = fx * cos(a) - fz * sin(a), z = fx * sin(a) + fz * cos(a)
    if (land(x, z, 12) && land(x, z, 26)) return { x, z, k: 1 }
  }
  return { x: fx, z: fz, k: 0.6 }
}

export function throwFar(w: World, t: Fighter, fx: number, fz: number, p: Throw): void {
  const d = aimThrow(w, t, fx, fz, p.angles)
  const s = p.speed * d.k
  t.hang = 0
  t.kbT = 0
  launchVel(t, d.x * s * WEIGHT.burst, p.up, d.z * s * WEIGHT.burst, p.time)
  t.burst = WEIGHT.burstT
  t.smash = Math.max(t.act === ACT.DEAD ? 0 : t.smash, Math.round(p.smash * d.k))
}
