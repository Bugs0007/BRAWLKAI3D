// Physics state of the world (hashed). Chunks are boxes in geo.obbs with HP.
// Debris and dynamic props are small deterministic bodies. See docs/PHYSICS.md.

/** A destructible box. obb = index in geo.obbs (obb.id === index), -1 when dead. Axis-aligned. */
export type Chunk = {
  obb: number
  mat: number
  x: number
  y: number
  z: number
  hx: number
  hy: number
  hz: number
  hp: number
  maxHp: number
  struct: number
  anchored: boolean // fixed part (stands on the ground or is pinned)
  burn: number // fire damage ticks left (wood)
  alive: boolean
}
export type Struct = { id: number; name: string; dirty: boolean; chunks: number[]; /** volume when it was built, m3 */ vol: number }
/** Unsupported chunks that fall together, then shatter on landing. */
export type Group = { id: number; chunks: number[]; vy: number; born: number }
export type Debris = { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; mat: number; sleep: number; cd: number; born: number; alive: boolean }
export type LastImpact = { tick: number; fighter: number; energy: number; absorbed: number; damage: number; speed: number; lost: number; kind: number }

export type Phys = {
  chunks: Chunk[]
  structs: Struct[]
  groups: Group[]
  debris: Debris[]
  freeObb: number[] // killed obb slots that can be reused
  freeChunk: number[] // dead chunk slots that can be reused
  debrisHead: number // next debris slot to recycle when the pool is full
  live: number // live chunk count
  nextGroup: number
  checkQueue: number[] // structure ids to check for support, in order
  last: LastImpact
  shake: number // camera shake, render hint decays in the sim so tests can read it
}

export const LIMITS = { chunks: 3000, debris: 256, checkBudget: 400 } as const

export function createPhys(): Phys {
  return {
    chunks: [],
    structs: [],
    groups: [],
    debris: [],
    freeObb: [],
    freeChunk: [],
    debrisHead: 0,
    live: 0,
    nextGroup: 0,
    checkQueue: [],
    last: { tick: -1, fighter: -1, energy: 0, absorbed: 0, damage: 0, speed: 0, lost: 0, kind: 0 },
    shake: 0,
  }
}
