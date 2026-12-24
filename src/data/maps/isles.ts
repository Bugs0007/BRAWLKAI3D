// The five outer islands of SKY TEMPLE: their place, their rim and the shape of their ground.
// Shared by the sim and the scenery. Pure numbers and dmath only.
//
//   north-west CRYSTAL shrine        north-east FORGE under the volcano
//                       (main island in the middle)
//   south-west bamboo GORGE   south ARENA   south-east night MARKET
import { cos, sin } from '../../sim/dmath'

const sq = (x: number): number => Math.sqrt(x)
const ab = (x: number): number => (x < 0 ? -x : x)
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
export const ease = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export type IsleId = 'main' | 'gorge' | 'market' | 'forge' | 'crystal' | 'arena'
/** r: mean radius. y: height of the flat ground. seed: shape of the rim. */
export type Isle = { id: IsleId; x: number; z: number; r: number; y: number; seed: number }
export const ISLES: Isle[] = [
  { id: 'main', x: 0, z: 0, r: 55, y: 0, seed: 0 },
  { id: 'gorge', x: -76, z: 64, r: 30, y: 4, seed: 1.7 },
  { id: 'market', x: 76, z: 64, r: 30, y: 2, seed: 4.1 },
  { id: 'forge', x: 78, z: -64, r: 29.5, y: 4, seed: 2.6 },
  { id: 'crystal', x: -76, z: -66, r: 29.5, y: 8, seed: 5.3 },
  { id: 'arena', x: 0, z: 91, r: 17, y: 5, seed: 3.2 },
]
export const isle = (id: IsleId): Isle => ISLES.find(i => i.id === id)!
export const GORGE = isle('gorge')
export const MARKET = isle('market')
export const FORGE = isle('forge')
export const CRYSTAL = isle('crystal')
export const ARENA = isle('arena')

/** Metres from the rim of one island: > 0 inside. */
export function isleEdge(i: Isle, x: number, z: number): number {
  const u = x - i.x
  const v = z - i.z
  const d = sq(u * u + v * v)
  if (d < 1) return i.r
  const cx = u / d
  const cz = v / d
  if (i.id === 'main') return i.r + 2.6 * sin(cx * 5.1 + cz * 2.3) + 1.9 * cos(cz * 7.3 - cx * 3.1) + 1.1 * sin(cx * 13.7 + cz * 11.9) - d
  const k = i.r / 30
  return i.r + k * (1.5 * sin(cx * 3.3 + cz * 2.1 + i.seed) + 0.9 * cos(cz * 5.7 - cx * 4.2 + i.seed * 2) + 0.6 * sin(cx * 12.1 - cz * 10.3 + i.seed)) - d
}

/** The island at a place, or the one that is nearest. */
export function isleAt(x: number, z: number): Isle {
  if (x * x + z * z < 62 * 62) return ISLES[0]!
  let best = ISLES[0]!
  let gap = sq(x * x + z * z) - best.r
  for (let k = 1; k < ISLES.length; k++) {
    const i = ISLES[k]!
    const u = x - i.x
    const v = z - i.z
    const g = sq(u * u + v * v) - i.r
    if (g < gap) {
      gap = g
      best = i
    }
  }
  return best
}

/** Distance from a point to a chain of points [x, z]. */
export function lineDist(x: number, z: number, pts: readonly (readonly [number, number])[]): number {
  let best = 1e9
  for (let k = 0; k + 1 < pts.length; k++) {
    const [ax, az] = pts[k]!
    const [bx, bz] = pts[k + 1]!
    const dx = bx - ax
    const dz = bz - az
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))
    const ex = x - ax - dx * t
    const ez = z - az - dz * t
    const d = ex * ex + ez * ez
    if (d < best) best = d
  }
  return sq(best)
}

// ---- GORGE: two green plateaus, a deep cut between them, a pool under a waterfall ---------------
/** The cut runs along z at x = GORGE.x. hw: half width. floor0: height at the pool, floor1: at the north rim. */
export const CUT = { hw: 5, v0: -40, v1: 16.5, floor0: -1.6, floor1: -3.4, west: 7, east: 4 }
export const POOL = { x: GORGE.x, z: GORGE.z + 12, r: 5.2, y: -1.45 }
/** height of the bottom of the cut */
const cutFloor = (v: number): number => CUT.floor1 + (CUT.floor0 - CUT.floor1) * clamp01((v + 30) / 38)
export const gorgeStreamX = (z: number): number => GORGE.x + 1.1 * sin((z - GORGE.z) * 0.22)
/** water level of the gorge stream and pool */
export const gorgeWaterY = (z: number): number => (z > POOL.z - 5 ? POOL.y : cutFloor(z - GORGE.z) - 0.05 + 0.2 * ease(POOL.z - 11, POOL.z - 5, z))
/** < 0 in the water */
export function gorgeBed(x: number, z: number): number {
  const u = x - POOL.x
  const v = z - POOL.z
  let d = sq(u * u + v * v) - POOL.r + 0.9
  if (z < POOL.z) {
    const e = ab(x - gorgeStreamX(z)) - 1.7
    if (e < d) d = e
  }
  return d
}
function gorgeHeight(x: number, z: number): number {
  const u = x - GORGE.x
  const v = z - GORGE.z
  const roll = 0.35 * sin(x * 0.19) * cos(z * 0.23) + 0.2 * sin(x * 0.41 + z * 0.3)
  const side = ease(-6, 6, u)
  let y = CUT.west + (CUT.east - CUT.west) * side + roll
  // the plateau behind the waterfall is higher
  y += 1.8 * ease(14, 20, v)
  // a lookout on the west side
  const lu = u + 19
  const lv = v + 3
  y += 1.6 * (1 - ease(4.5, 9, sq(lu * lu + lv * lv)))
  if (v < CUT.v1) {
    // steep, but the rock boxes of the map stand in front of the slope
    const k = 1 - ease(CUT.hw - 0.2, CUT.hw + 1.1, ab(u))
    const end = 1 - ease(CUT.v1 - 1.4, CUT.v1, v)
    let f = cutFloor(v)
    const b = gorgeBed(x, z)
    f -= 0.75 * (1 - ease(-1.4, 0.3, b))
    y += (f - y) * k * end
  }
  return y
}

// ---- MARKET: a flat town ------------------------------------------------------------------------
export const SQUARE = { x: MARKET.x - 2, z: MARKET.z + 0.5, hx: 9, hz: 8 }
function marketHeight(x: number, z: number, e: number): number {
  return MARKET.y + (0.35 * sin(x * 0.21) * cos(z * 0.17) + 0.15) * ease(9, 3, e)
}

// ---- FORGE: a volcano with a lake of lava, and a river of lava that crosses the island ---------
export const VOLCANO = { x: FORGE.x + 9, z: FORGE.z - 9, r: 17.5, top: 5.4, h: 10, bowl: 2.6 }
/** the lava river, from the lip of the crater to the rim */
export const RIVER: readonly (readonly [number, number])[] = [
  [VOLCANO.x - 1, VOLCANO.z + 1], [VOLCANO.x - 4.6, VOLCANO.z + 4.4], [FORGE.x - 2.5, FORGE.z + 2.5], [FORGE.x - 4.5, FORGE.z + 9], [FORGE.x - 1.5, FORGE.z + 17], [FORGE.x + 3, FORGE.z + 24], [FORGE.x + 4.5, FORGE.z + 33],
]
export const RIVER_W = 1.75
export const LAKE_Y = FORGE.y + VOLCANO.h - 1.5
/** < 0 in the lava */
export function lavaDist(x: number, z: number): number {
  const u = x - VOLCANO.x
  const v = z - VOLCANO.z
  const lake = sq(u * u + v * v) - 4.1
  const river = lineDist(x, z, RIVER) - RIVER_W
  return lake < river ? lake : river
}
/** ground of the forge without the lava bed */
function forgeBase(x: number, z: number): number {
  const u = x - VOLCANO.x
  const v = z - VOLCANO.z
  const d = sq(u * u + v * v)
  let y = FORGE.y + 0.3 * sin(x * 0.27 + 1) * cos(z * 0.21) * ease(8, 14, d)
  y += VOLCANO.h * (1 - ease(VOLCANO.top, VOLCANO.r, d)) * (1 + 0.06 * sin(x * 0.7) * cos(z * 0.6) * ease(5, 9, d))
  return y
}
/** surface of the lava */
export function lavaY(x: number, z: number): number {
  const u = x - VOLCANO.x
  const v = z - VOLCANO.z
  if (u * u + v * v < 5 * 5) return LAKE_Y
  const y = forgeBase(x, z) - 0.32
  return y < LAKE_Y ? y : LAKE_Y
}
function forgeHeight(x: number, z: number): number {
  const u = x - VOLCANO.x
  const v = z - VOLCANO.z
  const d = sq(u * u + v * v)
  let y = forgeBase(x, z) - VOLCANO.bowl * (1 - ease(3.4, 5.6, d))
  y -= 1.05 * (1 - ease(-1.0, 0.45, lineDist(x, z, RIVER) - RIVER_W)) * ease(3.5, 5.2, d)
  return y
}

// ---- CRYSTAL: a frozen lake in a bowl, snow terraces behind it ----------------------------------
export const ICE = { x: CRYSTAL.x + 3, z: CRYSTAL.z + 3, r: 11 }
export const iceDist = (x: number, z: number): number => {
  const u = x - ICE.x
  const v = z - ICE.z
  return sq(u * u + v * v * 1.15) - ICE.r - 0.9 * sin(u * 0.5) * cos(v * 0.6)
}
function crystalHeight(x: number, z: number): number {
  const u = x - CRYSTAL.x
  const v = z - CRYSTAL.z
  let y = CRYSTAL.y + 0.4 * sin(x * 0.17 + 0.4) * cos(z * 0.15)
  const i = iceDist(x, z)
  y += (CRYSTAL.y - 0.55 - y) * (1 - ease(-0.4, 2.2, i))
  // two terraces toward the far corner
  const far = -(u * 0.755 + v * 0.656)
  y += 2.4 * ease(12.5, 15, far) + 2.2 * ease(19.5, 22, far)
  return y
}

// ---- ARENA: a paved ring --------------------------------------------------------------------
export const RING = { r: 10.6 }
function arenaHeight(x: number, z: number): number {
  const u = x - ARENA.x
  const v = z - ARENA.z
  const d = sq(u * u + v * v)
  return ARENA.y + 0.9 * ease(RING.r + 0.2, RING.r + 1.6, d)
}

/** Ground of an outer island. e: metres to its rim. */
export function isleHeight(i: Isle, x: number, z: number, e: number): number {
  let y = 0
  if (i.id === 'gorge') y = gorgeHeight(x, z)
  else if (i.id === 'market') y = marketHeight(x, z, e)
  else if (i.id === 'forge') y = forgeHeight(x, z)
  else if (i.id === 'crystal') y = crystalHeight(x, z)
  else y = arenaHeight(x, z)
  return y - 0.7 * (1 - ease(0, 3, e))
}

// ---- roads ----------------------------------------------------------------------------------
/** Bridges from the main island. The bridge head is 2.2 m inside the rim on both sides. */
export type Link = { id: IsleId; ax: number; az: number; bx: number; bz: number }
export const LINKS: Link[] = (['gorge', 'market', 'forge', 'crystal', 'arena'] as const).map(id => {
  const i = isle(id)
  const d = sq(i.x * i.x + i.z * i.z)
  const cx = i.x / d
  const cz = i.z / d
  const a = 50 + isleEdge(ISLES[0]!, cx * 50, cz * 50) - 2.2
  const b = d - i.r - isleEdge(i, i.x - cx * i.r, i.z - cz * i.r) + 2.2
  return { id, ax: cx * a, az: cz * a, bx: cx * b, bz: cz * b }
})
const head = (id: IsleId): Link => LINKS.find(l => l.id === id)!
/** Paths, as chains of points. The first ones lie on the main island. */
export const ROADS: Record<IsleId, readonly (readonly [number, number])[][]> = {
  main: [
    [[-18, 36], [-32, 35], [head('gorge').ax, head('gorge').az]],
    [[22, 36], [33, 34.5], [head('market').ax, head('market').az]],
    [[23, -4], [27.5, -22], [35, -29], [head('forge').ax, head('forge').az]],
    [[-22, -4], [-25.5, -17], [-33, -27], [head('crystal').ax, head('crystal').az]],
    [[0, 45], [0.4, 50], [head('arena').ax, head('arena').az]],
  ],
  gorge: [
    [[head('gorge').bx, head('gorge').bz], [GORGE.x + 15, GORGE.z - 13], [GORGE.x + 11, GORGE.z - 2], [GORGE.x + 13, GORGE.z + 10], [GORGE.x + 6, GORGE.z + 21], [GORGE.x - 8, GORGE.z + 21], [GORGE.x - 15, GORGE.z + 9], [GORGE.x - 17, GORGE.z - 2]],
    [[GORGE.x + 11, GORGE.z - 2], [GORGE.x + 6.5, GORGE.z - 2]],
    [[GORGE.x - 17, GORGE.z - 2], [GORGE.x - 6.5, GORGE.z - 2]],
  ],
  market: [
    [[head('market').bx, head('market').bz], [MARKET.x - 15, MARKET.z - 13], [MARKET.x - 12, MARKET.z - 5]],
    [[MARKET.x + 6, MARKET.z + 1], [MARKET.x + 23, MARKET.z + 2]],
    [[MARKET.x - 2, MARKET.z + 7], [MARKET.x - 1, MARKET.z + 24]],
    [[MARKET.x - 9, MARKET.z + 2], [MARKET.x - 23, MARKET.z + 3]],
  ],
  forge: [
    [[head('forge').bx, head('forge').bz], [FORGE.x - 14, FORGE.z + 12], [FORGE.x - 11, FORGE.z + 1], [FORGE.x - 11, FORGE.z - 12]],
    [[FORGE.x - 14, FORGE.z + 12], [FORGE.x - 4, FORGE.z + 13.5], [FORGE.x + 9, FORGE.z + 14]],
  ],
  crystal: [
    [[head('crystal').bx, head('crystal').bz], [CRYSTAL.x + 15, CRYSTAL.z + 13]],
    [[CRYSTAL.x - 6, CRYSTAL.z - 5], [CRYSTAL.x - 6, CRYSTAL.z - 10.6]],
  ],
  arena: [[[head('arena').bx, head('arena').bz], [0, ARENA.z - 9]]],
}
