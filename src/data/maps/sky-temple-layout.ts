// SKY TEMPLE layout: the shape of the island, shared by the map (sim) and the scenery (render).
// Pure numbers and dmath only: the sim uses this file, so it must stay deterministic.
//
//            north (-z): TEMPLE terrace, 3 m high, wide stairs
//   west (-x): POND and stream, bridge      east (+x): PAGODA hill, big blossom tree
//            south (+z): VILLAGE, wooden houses that break and burn, gate
//   middle: the stone COURT. Around everything: the island edge, then a long fall.
import { cos, sin } from '../../sim/dmath'

export const SIZE = 136 // heightfield side in metres, cell 1 m, centred on 0
export const COURT = { x: 0, z: 0, hx: 17, hz: 17 }
export const TERRACE = { x: 0, z: -35, hx: 17, hz: 10, y: 3 }
export const HILL = { x: 36, z: -6, r: 17, y: 5.5, top: 7 }
export const POND = { x: -37, z: 6, rx: 10, rz: 8, depth: 0.9 }
export const VILLAGE = { x: 2, z: 38, hx: 22, hz: 11 }
export const VOID_Y = -70

export type Zone = 'grass' | 'path' | 'court' | 'bed' | 'cliff'

const sq = (x: number): number => Math.sqrt(x)
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
export const ease = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Metres from the island edge: > 0 inside, < 0 over the void. */
export function edgeDist(x: number, z: number): number {
  const d = sq(x * x + z * z)
  if (d < 1) return 55
  const cx = x / d
  const cz = z / d
  // wobble by direction, without atan2
  const wob = 2.6 * sin(cx * 5.1 + cz * 2.3) + 1.9 * cos(cz * 7.3 - cx * 3.1) + 1.1 * sin(cx * 13.7 + cz * 11.9)
  return 55 + wob - d
}

/** Distance to the middle line of the stream: from the pond west to the edge, and from the north side into the pond. */
export function streamDist(x: number, z: number): number {
  // north branch: x = -30 - wave, z from -45 to 2
  let best = 1e9
  if (z < 4 && z > -60) {
    const mx = -31 + 3.2 * sin(z * 0.16)
    const d = x > mx ? x - mx : mx - x
    if (d < best) best = d
  }
  if (x < -38) {
    const mz = 9 + 2.2 * sin(x * 0.22)
    const d = z > mz ? z - mz : mz - z
    if (d < best) best = d
  }
  return best
}

function pondK(x: number, z: number): number {
  const a = (x - POND.x) / POND.rx
  const b = (z - POND.z) / POND.rz
  return sq(a * a + b * b)
}

export function pathDist(x: number, z: number): number {
  let best = 1e9
  const line = (d: number): void => {
    if (d < best) best = d
  }
  const ab = (v: number): number => (v < 0 ? -v : v)
  if (z > 14 && z < 46) line(ab(x - 1.6 * sin(z * 0.2))) // south road
  if (x > 15 && x < 30) line(ab(z + 2 - 1.8 * sin(x * 0.25))) // to the hill
  if (x < -15 && x > -52) line(ab(z + 3 - 1.5 * sin(x * 0.2))) // to the bridge
  if (z < -15 && z > -27) line(ab(x) - 4) // to the stairs
  if (x > -20 && x < 24) line(ab(z - 36 - 1.2 * sin(x * 0.3)) + 0.4) // village street
  return best
}

const inBox = (x: number, z: number, b: { x: number; z: number; hx: number; hz: number }, m = 0): boolean => x > b.x - b.hx - m && x < b.x + b.hx + m && z > b.z - b.hz - m && z < b.z + b.hz + m

export function heightAt(x: number, z: number): number {
  const e = edgeDist(x, z)
  if (e < 0) return VOID_Y
  // soft rolling ground, flat where people fight
  let y = 0.55 * sin(x * 0.11 + 0.6) * cos(z * 0.09) + 0.3 * sin(x * 0.23 - z * 0.17)
  const ax = x < 0 ? -x : x
  const az = z < 0 ? -z : z
  const court = ease(17, 25, ax > az ? ax : az)
  y *= court
  if (z > 0) y *= ease(0, 12, (inBox(x, z, VILLAGE) ? 0 : 1) * (ax > VILLAGE.hx ? ax - VILLAGE.hx : 12))
  // pagoda hill with a flat top
  const hd = sq((x - HILL.x) * (x - HILL.x) + (z - HILL.z) * (z - HILL.z))
  y += HILL.y * (1 - ease(HILL.top, HILL.r, hd))
  // temple terrace: the walls are boxes in the map, the ground under it is raised
  if (inBox(x, z, TERRACE, -0.5)) return TERRACE.y
  if (inBox(x, z, TERRACE, 3)) y *= 0.2
  // water beds
  y -= POND.depth * (1 - ease(0.72, 1.08, pondK(x, z)))
  if (pondK(x, z) > 0.8) y -= 0.6 * (1 - ease(1.2, 2.8, streamDist(x, z)))
  // the edge rounds off a little
  y -= 0.8 * (1 - ease(0, 4, e))
  return y
}

export function zoneAt(x: number, z: number): Zone {
  if (edgeDist(x, z) < 0.6) return 'cliff'
  if (inBox(x, z, COURT) || inBox(x, z, TERRACE)) return 'court'
  if (pondK(x, z) < 1.02 || streamDist(x, z) < 2.0) return 'bed'
  if (pathDist(x, z) < 1.7) return 'path'
  return 'grass'
}

/** Water surface height, or null where there is no water. */
export const WATER_Y = -0.28
