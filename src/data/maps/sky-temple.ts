// SKY TEMPLE: the main map. A floating island with a stone court, a temple, a hill and a village.
// Shape of the ground: sky-temple-layout.ts. This file adds the solids, breakable structures, props and spawns.
// The scenery (src/render/world/architecture.ts) reads the same lists (ROOFS, COLUMNS, STYLE ...), so a visible
// surface and its collider always agree. Pure numbers and dmath only.
import { HILL, heightAt, POND, SIZE, TERRACE } from './sky-temple-layout'
import { CRYSTAL, GORGE, VOLCANO } from './isles'
import { makeObb, type Heightfield, type Obb } from '../../sim/physics/geom'
import { atan2, cos, sin } from '../../sim/dmath'
import type { Level, StructDef } from '../../sim/level/greybox'
import type { Landmarks, SolidDef } from '../../sim/level/landmarks'
import type { LevelLiving } from '../../sim/level/living'
import { BLOCKS, D_COLUMNS, D_FLOATS, D_HOUSES, D_LANTERNS, D_MARKS, D_ORBS, D_PROPS, D_ROOFS, D_STAIRS, D_STALLS, D_STOREYS, D_WALLS, LAVA, NAV, PADS, RAILS, SPANS, spanAt } from './districts'

const H90 = Math.PI / 2
/** gorge, market, forge, crystal, arena: the outer islands, see isles.ts and districts.ts */
export type Region = 'temple' | 'pagoda' | 'court' | 'west' | 'rim' | 'gorge' | 'market' | 'forge' | 'crystal' | 'arena'
const MAIN: Record<string, boolean> = { temple: true, pagoda: true, court: true, west: true, rim: true }
export const isMain = (r: Region): boolean => MAIN[r] === true

/**
 * A curved tiled roof on a rectangle. hx, hz: half size at the eave. ix, iz: half size at the top (ridge or upper wall).
 * Height above the eave at slope position t (0 eave, 1 top): roofH(). gable: from this t up, the two short sides are
 * upright gables (0 = no hipped skirt, undefined = hipped to the top). up: corner lift in metres (visual only).
 */
export type Roof = { region: Region; x: number; y: number; z: number; hx: number; hz: number; ix: number; iz: number; rise: number; sag: number; gable?: number; up: number; strips: number; ridge: number; tone: number; /** landmark; the main island finds it from the place */ mark?: string }
export const roofH = (r: Roof, t: number): number => r.rise * ((1 - r.sag) * t + r.sag * t * t)

const TY = TERRACE.y
export const TZ = -36.5 // temple centre
export const FLOOR = TY + 0.9 // temple floor
const HY = heightAt(HILL.x, HILL.z)
export const PAGODA = { x: HILL.x, z: HILL.z, base: HY + 0.75 }
const PB = PAGODA.base

export const ROOFS: Roof[] = [
  // the hall: a wide skirt roof, then the high hip-and-gable roof
  { region: 'temple', x: 0, y: 9.4, z: TZ, hx: 15.2, hz: 8.9, ix: 7.7, iz: 3.9, rise: 3.6, sag: 0.3, up: 1.4, strips: 5, ridge: 0, tone: 0 },
  { region: 'temple', x: 0, y: 16.0, z: TZ, hx: 12.0, hz: 7.6, ix: 6.6, iz: 0, rise: 5.6, sag: 0.34, gable: 0.42, up: 1.6, strips: 6, ridge: 0.6, tone: 0 },
  // bell and drum towers beside the terrace
  { region: 'temple', x: -21.9, y: 6.7, z: -28, hx: 3.9, hz: 3.9, ix: 0.25, iz: 0.25, rise: 2.7, sag: 0.35, up: 0.7, strips: 3, ridge: 0, tone: 0 },
  { region: 'temple', x: 21.9, y: 6.7, z: -28, hx: 3.9, hz: 3.9, ix: 0.25, iz: 0.25, rise: 2.7, sag: 0.35, up: 0.7, strips: 3, ridge: 0, tone: 0 },
  // pagoda, three storeys
  { region: 'pagoda', x: PAGODA.x, y: PB + 3.5, z: PAGODA.z, hx: 5.7, hz: 5.7, ix: 2.9, iz: 2.9, rise: 1.6, sag: 0.3, up: 0.8, strips: 2, ridge: 0, tone: 1 },
  { region: 'pagoda', x: PAGODA.x, y: PB + 7.1, z: PAGODA.z, hx: 5.0, hz: 5.0, ix: 2.4, iz: 2.4, rise: 1.5, sag: 0.3, up: 0.75, strips: 2, ridge: 0, tone: 1 },
  { region: 'pagoda', x: PAGODA.x, y: PB + 10.6, z: PAGODA.z, hx: 4.4, hz: 4.4, ix: 0.3, iz: 0.3, rise: 3.0, sag: 0.35, up: 0.75, strips: 3, ridge: 0, tone: 1 },
  // galleries on the west and east side of the court
  { region: 'court', x: -20.4, y: 4.2, z: -10.6, hx: 3.0, hz: 5.6, ix: 0, iz: 2.7, rise: 1.75, sag: 0.25, gable: 0.4, up: 0.5, strips: 3, ridge: 0.3, tone: 0 },
  { region: 'court', x: 20.4, y: 4.2, z: -10.6, hx: 3.0, hz: 5.6, ix: 0, iz: 2.7, rise: 1.75, sag: 0.25, gable: 0.4, up: 0.5, strips: 3, ridge: 0.3, tone: 0 },
]

export type Column = { region: Region; x: number; z: number; y0: number; y1: number; r: number; brackets: boolean; mark?: string }
export const COLUMNS: Column[] = []
const col = (region: Region, x: number, z: number, y0: number, y1: number, r: number, brackets = true): void => {
  COLUMNS.push({ region, x, z, y0, y1, r, brackets })
}
export const CX = [11.4, 7.5, 3.1] // temple column lines, both sides of the middle
export const CZ = 5.3
export const CT = 10.0 // top of the temple columns
for (const x of CX) for (const s of [-1, 1]) {
  col('temple', s * x, TZ + CZ, FLOOR, CT, 0.44)
  col('temple', s * x, TZ - CZ, FLOOR, CT, 0.44)
}
for (const s of [-1, 1]) for (const e of [-1, 1]) {
  col('temple', s * CX[0]!, TZ + e * 1.8, FLOOR, CT, 0.44)
  col('temple', s * 5.2, TZ + e * 2.0, FLOOR, 11.4, 0.46, false)
  for (const k of [-1, 1]) col('temple', k * 21.9 + s * 1.9, -28 + e * 1.9, 3.4, 7.3, 0.2)
  col('pagoda', PAGODA.x + s * 3.1, PAGODA.z + e * 3.1, PB, PB + 3.7, 0.3)
}
for (const s of [-1, 1]) for (const z of [-15, -12.1, -9.1, -6.2]) col('court', s * 18.7, z, 0.35, 4.6, 0.22)

/** Plaster walls with a timber frame. axis: the direction the wall runs along. window: glowing lattice. */
export type Wall = { region: Region; x: number; z: number; y0: number; y1: number; len: number; axis: 'x' | 'z'; t: number; window: boolean; mark?: string }
export const WALLS: Wall[] = [
  { region: 'temple', x: 0, z: TZ - CZ, y0: FLOOR, y1: 10.2, len: 22.8, axis: 'x', t: 0.16, window: false },
  { region: 'temple', x: -9.45, z: TZ + CZ, y0: FLOOR, y1: CT, len: 3.1, axis: 'x', t: 0.13, window: true },
  { region: 'temple', x: 9.45, z: TZ + CZ, y0: FLOOR, y1: CT, len: 3.1, axis: 'x', t: 0.13, window: true },
]
for (const s of [-1, 1]) for (const e of [-1, 1]) WALLS.push({ region: 'temple', x: s * CX[0]!, z: TZ + e * 3.55, y0: FLOOR, y1: CT, len: 3.1, axis: 'z', t: 0.13, window: true })
for (const e of [-1, 1]) WALLS.push({ region: 'pagoda', x: PAGODA.x, z: PAGODA.z + e * 3.1, y0: PB, y1: PB + 3.7, len: 5.9, axis: 'x', t: 0.13, window: true })
for (const s of [-1, 1]) WALLS.push({ region: 'court', x: s * 22.2, z: -10.6, y0: -0.6, y1: 4.7, len: 9.2, axis: 'z', t: 0.16, window: true })

/** Solid upper storeys: the look is a plaster box with lattice windows and a rail. */
export type Storey = { region: Region; x: number; z: number; y0: number; y1: number; hx: number; hz: number; bays: [number, number]; mark?: string }
export const STOREYS: Storey[] = [
  { region: 'temple', x: 0, z: TZ, y0: 11.7, y1: 17.2, hx: 7.4, hz: 3.7, bays: [6, 3] },
  { region: 'pagoda', x: PAGODA.x, z: PAGODA.z, y0: PB + 4.2, y1: PB + 8.0, hx: 2.75, hz: 2.75, bays: [3, 3] },
  { region: 'pagoda', x: PAGODA.x, z: PAGODA.z, y0: PB + 7.8, y1: PB + 11.6, hx: 2.25, hz: 2.25, bays: [3, 3] },
]

/** Stairs: a ramp collider under visual steps. (x, z) is the middle of the top edge, dir the way down. */
export type Stairs = { region: Region; x: number; z: number; y0: number; y1: number; hw: number; run: number; dir: 'z+' | 'z-' | 'x-' | 'x+' }
export const FRONT = TERRACE.z + TERRACE.hz
export const STAIRS: Stairs[] = [
  { region: 'temple', x: 0, z: FRONT + 0.35, y0: 0, y1: TY, hw: 4.6, run: 5.6, dir: 'z+' },
  { region: 'temple', x: 0, z: -30, y0: TY, y1: FLOOR, hw: 3.4, run: 1.7, dir: 'z+' },
  { region: 'pagoda', x: PAGODA.x - 5, z: PAGODA.z, y0: HY - 0.05, y1: PB, hw: 1.7, run: 1.5, dir: 'x-' },
]

export const BRIDGE = { x: -32.4, z: -3.2, half: 5.6, w: 1.6, rise: 1.45, n: 6, y: 0 }
export const bridgeY = (u: number): number => BRIDGE.y + BRIDGE.rise * (1 - u * u) // u -1..1 along x

export const LANTERNS: { x: number; z: number; y: number; big: boolean }[] = []
/** Floating stones off the rim. bob: metres of slow up and down travel. */
export const FLOATS: { x: number; y: number; z: number; r: number; bob: number; ice?: boolean }[] = [
  { x: 55.5, y: 1.4, z: -22, r: 2.0, bob: 0 },
  { x: 55.5, y: 2.6, z: -29.5, r: 1.6, bob: 1.6 },
  { x: 49.5, y: 3.6, z: -36, r: 1.9, bob: 0 },
  { x: 43, y: 2.6, z: -42.5, r: 1.6, bob: 1.4 },
  { x: -48, y: 1.2, z: 36.5, r: 2.0, bob: 0 },
  { x: -42, y: 2.4, z: 43, r: 1.7, bob: 1.6 },
  { x: -34.5, y: 1.6, z: 48.5, r: 2.0, bob: 0 },
]

// the outer islands use the same lists, so they get the same solids and the same look
ROOFS.push(...D_ROOFS)
COLUMNS.push(...D_COLUMNS)
WALLS.push(...D_WALLS)
STOREYS.push(...D_STOREYS)
STAIRS.push(...D_STAIRS)
FLOATS.push(...D_FLOATS)

/** STYLE[i] tells the scenery how to draw level.geo.obbs[i]. 'none' = drawn from the lists above. */
export const STYLE: string[] = []

// ---- breakable structures ---------------------------------------------------------------------
/** style: how ChunkView draws the chunks of this part. roof: slope of a tile panel, metres of drop per metre, and its direction. */
export type Part = StructDef['parts'][number] & { style?: string; slope?: { axis: 'x' | 'z'; dir: 1 | -1; k: number; end?: boolean } }

/** A village house on flat ground: stone footing, timber frame, plaster, paper windows, stepped roof under tile panels. The ridge runs along x. */
function house(x: number, z: number, hx: number, hz: number, h: number, door: 1 | -1, tone: string, y0 = 0): Part[] {
  const p: Part[] = []
  const put = (style: string, mat: Part['mat'], px: number, py: number, pz: number, bx: number, by: number, bz: number): Part => {
    const q: Part = { mat, x: x + px, y: y0 + py, z: z + pz, hx: bx, hy: by, hz: bz, style }
    p.push(q)
    return q
  }
  const f = 0.24
  put('footing', 'concrete', 0, f / 2 - 0.1, 0, hx + 0.25, f / 2 + 0.1, hz + 0.25)
  const top = f + h
  const post = 0.13
  const nx = 4
  const step = (2 * hx) / nx
  const mid = f + h * 0.36
  // long sides: posts, sill, rail and head beam, then plaster or windows between them
  for (const s of [-1, 1] as const) {
    for (let k = 0; k <= nx; k++) put('post', 'wood', -hx + k * step, f + h / 2, s * hz, post, h / 2, post)
    for (let k = 0; k < nx; k++) {
      const cx = -hx + (k + 0.5) * step
      const w = step / 2 - post
      const isDoor = s === door && k === 1
      put('beam', 'wood', cx, top - 0.11, s * hz, w, 0.11, 0.1)
      if (isDoor) continue
      put('beam', 'wood', cx, mid, s * hz, w, 0.07, 0.1)
      put('plaster', 'concrete', cx, (f + mid - 0.07) / 2, s * hz, w, (mid - 0.07 - f) / 2, 0.07)
      const y0 = mid + 0.07
      const y1 = top - 0.22
      if (s === door ? k !== 1 : k === 1 || k === 2) put('lattice', 'glass', cx, (y0 + y1) / 2, s * hz, w, (y1 - y0) / 2, 0.05)
      else put('plaster', 'concrete', cx, (y0 + y1) / 2, s * hz, w, (y1 - y0) / 2, 0.07)
    }
  }
  // short sides
  for (const s of [-1, 1] as const) {
    put('post', 'wood', s * hx, f + h / 2, 0, post, h / 2, post)
    for (const e of [-1, 1]) {
      const w = hz / 2 - post
      const cz = (e * hz) / 2
      put('beam', 'wood', s * hx, top - 0.11, cz, 0.1, 0.11, w)
      put('beam', 'wood', s * hx, mid, cz, 0.1, 0.07, w)
      put('plaster', 'concrete', s * hx, (f + mid - 0.07) / 2, cz, 0.07, (mid - 0.07 - f) / 2, w)
      put('plaster', 'concrete', s * hx, (mid + 0.07 + top - 0.22) / 2, cz, 0.07, (top - 0.22 - mid - 0.07) / 2, w)
    }
  }
  // roof: rows that a player can walk up (0.3 m steps), the tile panels are visual
  const over = 0.75
  const rows = 7
  const run = (hz + over) / rows
  const rise = 0.32
  const base = top - Math.floor(over / run) * rise + 0.02
  for (let k = 0; k < rows; k++) {
    const y = base + k * rise
    for (const s of [-1, 1] as const) {
      const q = put('roof-' + tone, 'wood', 0, y + 0.1, s * (hz + over - run * (k + 0.5)), hx + over, 0.18, run / 2)
      q.slope = { axis: 'z', dir: s, k: rise / run, end: k === 0 }
    }
    // gable plaster under the row
    const w = hz + over - run * (k + 1)
    if (y > top - 0.05 && w > 0.25) for (const s of [-1, 1]) put('gable', 'concrete', s * hx, y + 0.1 - rise / 2, 0, 0.07, rise / 2, w)
  }
  put('ridge-' + tone, 'wood', 0, base + rows * rise + 0.02, 0, hx + over, 0.18, 0.2)
  return p
}

function fence(x0: number, z0: number, x1: number, z1: number): Part[] {
  const p: Part[] = []
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0)
  const len = alongX ? x1 - x0 : z1 - z0
  const n = Math.max(1, Math.round(len / 1.7))
  for (let k = 0; k <= n; k++) {
    const u = (k / n) * len
    p.push({ mat: 'wood', x: x0 + (alongX ? u : 0), y: 0.45, z: z0 + (alongX ? 0 : u), hx: 0.09, hy: 0.75, hz: 0.09, style: 'fencepost' })
  }
  for (const y of [0.5, 0.95]) p.push({ mat: 'wood', x: x0 + (alongX ? len / 2 : 0), y, z: z0 + (alongX ? 0 : len / 2), hx: alongX ? len / 2 : 0.045, hy: 0.07, hz: alongX ? 0.045 : len / 2, style: 'rail' })
  return p
}

function stall(x: number, z: number, side: 1 | -1, cloth: string, y0 = 0): Part[] {
  const p: Part[] = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.push({ mat: 'wood', x: x + sx * 1.5, y: y0 + 1.15, z: z + sz * 0.9, hx: 0.07, hy: 1.25 + (sz === side ? -0.1 : 0.1), hz: 0.07, style: 'post' })
  p.push({ mat: 'wood', x, y: y0 + 0.5, z: z + side * 0.75, hx: 1.45, hy: 0.5, hz: 0.3, style: 'crate' })
  p.push({ mat: 'wood', x, y: y0 + 1.06, z: z + side * 0.75, hx: 1.6, hy: 0.06, hz: 0.42, style: 'plank' })
  for (let k = 0; k < 3; k++) {
    const q: Part = { mat: 'wood', x, y: y0 + 2.62 - k * 0.14, z: z + side * (-0.75 + k * 0.8), hx: 1.8, hy: 0.1, hz: 0.4, style: 'cloth-' + cloth }
    q.slope = { axis: 'z', dir: side, k: 0.175 }
    p.push(q)
  }
  return p
}

/** The village gate: vermilion posts, two beams, a small tiled roof on top. */
function gate(x: number, z: number, y0 = 0): Part[] {
  const p: Part[] = []
  const w = 4
  for (const s of [-1, 1]) {
    p.push({ mat: 'stone', x: x + s * w, y: y0 + 0.1, z, hx: 0.55, hy: 0.55, hz: 0.55, style: 'stone' })
    p.push({ mat: 'wood', x: x + s * w, y: y0 + 3.45, z, hx: 0.3, hy: 2.8, hz: 0.3, style: 'lacquer' })
    for (const e of [-1, 1]) p.push({ mat: 'wood', x: x + s * w, y: y0 + 1.4, z: z + e * 0.95, hx: 0.16, hy: 1.8, hz: 0.16, style: 'lacquer' })
    p.push({ mat: 'wood', x: x + s * w, y: y0 + 2.6, z, hx: 0.12, hy: 0.14, hz: 0.8, style: 'lacquer' }) // hold the rear posts
    for (const e of [-1, 1]) p.push({ mat: 'wood', x: x + s * w, y: y0 + 2.6, z: z + e * 0.95, hx: 0.2, hy: 0.16, hz: 0.2, style: 'gold' })
  }
  p.push({ mat: 'wood', x, y: y0 + 5.05, z, hx: 4.9, hy: 0.24, hz: 0.18, style: 'lacquer' })
  p.push({ mat: 'wood', x, y: y0 + 5.75, z, hx: 0.75, hy: 0.46, hz: 0.12, style: 'plaque' })
  p.push({ mat: 'wood', x, y: y0 + 6.45, z, hx: 5.5, hy: 0.24, hz: 0.3, style: 'lacquer' })
  for (const s of [-1, 1] as const) {
    const q: Part = { mat: 'wood', x, y: y0 + 6.86, z: z + s * 0.5, hx: 6.0, hy: 0.17, hz: 0.5, style: 'roof-blue' }
    q.slope = { axis: 'z', dir: s, k: 0.42, end: true }
    p.push(q)
  }
  p.push({ mat: 'wood', x, y: y0 + 7.16, z, hx: 6.0, hy: 0.15, hz: 0.16, style: 'ridge-blue' })
  return p
}

export const HOUSES: { x: number; z: number; hx: number; hz: number; h: number; door: 1 | -1; tone: string }[] = [
  { x: -11.5, z: 30.2, hx: 3.6, hz: 2.6, h: 2.9, door: 1, tone: 'teal' },
  { x: 12.5, z: 30.4, hx: 4.0, hz: 2.7, h: 2.9, door: 1, tone: 'rust' },
  { x: -11, z: 42, hx: 4.0, hz: 2.7, h: 3.0, door: -1, tone: 'rust' },
  { x: 13, z: 41.6, hx: 3.6, hz: 2.6, h: 2.8, door: -1, tone: 'blue' },
]

function structures(): StructDef[] {
  const S: StructDef[] = []
  HOUSES.forEach((h, i) => S.push({ name: `house ${i}`, parts: house(h.x, h.z, h.hx, h.hz, h.h, h.door, h.tone) }))
  S.push({ name: 'village gate', parts: gate(0, 21.5) })
  S.push({ name: 'stall a', parts: stall(-4.2, 32.6, 1, 'red') })
  S.push({ name: 'stall b', parts: stall(4.6, 32.4, 1, 'blue') })
  S.push({ name: 'stall c', parts: stall(2.6, 40.4, -1, 'gold') })
  D_HOUSES.forEach((h, i) => S.push({ name: `market house ${i}`, parts: house(h.x, h.z, h.hx, h.hz, h.h, h.door, h.tone, h.y) }))
  D_STALLS.forEach((q, i) => S.push({ name: `market stall ${i}`, parts: stall(q.x, q.z, q.side, q.cloth, q.y) }))
  S.push({ name: 'market gate', parts: gate(61.2, 52.4, 2) })
  S.push({ name: 'fence a', parts: fence(-20, 27.6, -20, 34) })
  S.push({ name: 'fence b', parts: fence(-20, 46.2, -5.5, 46.2) })
  S.push({ name: 'fence c', parts: fence(8, 46.2, 20, 46.2) })
  S.push({ name: 'fence d', parts: fence(20.5, 28, 20.5, 33.5) })
  return S
}

function props(): LevelLiving['props'] {
  const P: LevelLiving['props'] = []
  const put = (kind: 'barrel' | 'tnt' | 'crate', x: number, z: number, up = 0): void => {
    P.push({ x, y: heightAt(x, z) + up, z, kind })
  }
  put('barrel', -7.0, 33.4); put('barrel', -6.1, 33.9); put('crate', 7.6, 33.3); put('crate', 8.55, 33.3); put('crate', 8.05, 33.3, 0.9)
  put('tnt', 5.2, 40.2); put('tnt', 0.3, 40.8); put('barrel', 17.6, 39.4); put('crate', -16, 38.8); put('crate', -15.9, 39.8); put('barrel', -5.9, 40.6)
  put('tnt', 17.4, 32.2); put('crate', 19, 36); put('barrel', 24.4, 27.4)
  // court and temple
  put('crate', 15.4, -15.2); put('barrel', 14.3, -15.4); put('barrel', -15.2, 15.6); put('crate', -14.8, -15.3); put('tnt', -15.8, -15.4)
  put('barrel', 14.6, -29.2); put('crate', -14.8, -29); put('crate', -14.7, -30)
  for (const [kind, x, z] of D_PROPS) put(kind, x, z)
  return P
}

// ---- landmarks: what can break, and what falls with it ----------------------------------------
/** single things that break alone: health */
/** What the scenery draws for the plain solids, in one piece, although the sim holds them as many parts (see parts below). */
export const SHOWN: { style: string; c: [number, number, number]; h: [number, number, number] }[] = []
/** Heavy things: they break part by part. [health of a part, size of a part in map metres] */
const MASS: Record<string, [number, number]> = {
  terrace: [62, 3.2], podium: [52, 2.6], dais: [30, 2.2], towerbase: [64, 1.9], platform: [46, 2.1], cliff: [95, 3.4], boulder: [60, 3], mastfoot: [44, 3], anvil: [70, 2.4], ford: [56, 2.4], crucible: [70, 3], float: [80, 9], icefloat: [60, 9],
}
const SOLO: Record<string, number> = { lantern: 9, lowwall: 22, capwall: 48, rail: 26, cheek: 40 }
/** blocks of wood: they can burn down */
const BURNS = /^(scaffold|fallen trunk|trunk|bamboo)/
/** Where the elements are at home: the pond, the river in the gorge, the snow and the frozen lake, the volcano. */
const wells = (): NonNullable<LevelLiving['wells']> => [
  { el: 2, x: POND.x, y: heightAt(POND.x, POND.z) + POND.depth, z: POND.z, r: 8 },
  { el: 2, x: GORGE.x, y: heightAt(GORGE.x, GORGE.z), z: GORGE.z, r: 7 },
  { el: 2, x: CRYSTAL.x, y: CRYSTAL.y, z: CRYSTAL.z, r: 24 },
  { el: 1, x: VOLCANO.x, y: heightAt(VOLCANO.x + 6, VOLCANO.z), z: VOLCANO.z, r: 7 },
]
const MARKS: Landmarks['marks'] = [
  { name: 'hall', keep: 0.6, above: ['hall top'] },
  { name: 'hall top', keep: 0, above: [] },
  { name: 'bell tower', keep: 0.5, above: [] },
  { name: 'drum tower', keep: 0.5, above: [] },
  { name: 'pagoda 1', keep: 0.5, above: ['pagoda 2'] },
  { name: 'pagoda 2', keep: 0, above: ['pagoda 3'] },
  { name: 'pagoda 3', keep: 0, above: [] },
  { name: 'gallery west', keep: 0.5, above: [] },
  { name: 'gallery east', keep: 0.5, above: [] },
  { name: 'bridge', keep: 0.5, above: [] },
  ...D_MARKS,
]
const mark = (name: string): number => {
  let i = MARKS.findIndex(m => m.name === name)
  if (i < 0) i = MARKS.push({ name, keep: 0, above: [] }) - 1
  return i
}
/** The landmark a building part belongs to, from its region and place. */
function markOf(region: Region, x: number, y: number, z: number): number {
  if (region === 'pagoda') return mark(y > PB + 7.7 ? 'pagoda 3' : y > PB + 4.1 && y !== PB + 7.1 ? 'pagoda 2' : y === PB + 7.1 ? 'pagoda 2' : 'pagoda 1')
  if (region === 'court') return mark(x < 0 ? 'gallery west' : 'gallery east')
  if (Math.abs(x) > 15 && z > -33) return mark(x < 0 ? 'drum tower' : 'bell tower')
  return mark(y > 11.5 ? 'hall top' : 'hall')
}

/**
 * What stands on what: for every part the parts under its feet. When all of them are gone it falls too, so nothing hangs in
 * the air: a hole in the floor of the hall takes the columns above it.
 */
function restsOn(obbs: Obb[], solids: SolidDef[]): number[][] {
  return obbs.map((b, i) => {
    if (!solids[i]) return []
    const under: number[] = []
    for (let j = 0; j < obbs.length; j++) {
      const q = obbs[j]!
      if (j === i || solids[j]?.mark !== -1 || q.c.y >= b.c.y) continue
      // its feet are inside the part or on the top of it
      if (b.min.y > q.max.y + 0.2 || b.min.y < q.min.y - 0.1 || b.c.x < q.min.x - 0.15 || b.c.x > q.max.x + 0.15 || b.c.z < q.min.z - 0.15 || b.c.z > q.max.z + 0.15) continue
      if (b.max.y < q.max.y + 0.15) continue
      // the ground carries it as well
      if (heightAt(b.c.x, b.c.z) > b.min.y - 0.12) return []
      under.push(j)
    }
    return under
  })
}

export function buildSkyTemple(): Level {
  const solids: SolidDef[] = []
  /** the next boxes belong to this landmark (null: they never break) */
  let now: SolidDef = null
  const half = SIZE / 2
  const h: number[] = []
  for (let j = 0; j <= SIZE; j++) for (let i = 0; i <= SIZE; i++) h.push(heightAt(i - half, j - half))
  const hf: Heightfield = { ox: -half, oz: -half, cell: 1, nx: SIZE, nz: SIZE, h }
  const obbs: Obb[] = []
  STYLE.length = 0
  LANTERNS.length = 0
  SHOWN.length = 0
  const box = (style: string, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw = 0, pitch = 0): number => {
    if (style !== 'none' && style !== 'part') SHOWN.push({ style, c: [cx, cy, cz], h: [hx, hy, hz] })
    const m = MASS[style]
    if (m && now === null) {
      const n = [hx, hy, hz].map(v => Math.max(1, Math.round((v * 2) / m[1])))
      const [nx, ny, nz] = n as [number, number, number]
      const flat = yaw === 0 && pitch === 0
      now = { mark: -1, hp: m[0], support: true }
      let first = -1
      if (nx * ny * nz === 1 || !flat) first = box(style === 'float' || style === 'icefloat' ? `${style}!` : 'part', cx, cy, cz, hx, hy, hz, yaw, pitch)
      else for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
        const o = box('part', cx - hx + (hx * (2 * i + 1)) / nx, cy - hy + (hy * (2 * j + 1)) / ny, cz - hz + (hz * (2 * k + 1)) / nz, hx / nx, hy / ny, hz / nz)
        if (first < 0) first = o
      }
      now = null
      return first
    }
    if (style.endsWith('!')) {
      SHOWN.pop() // the outer call has it already
      style = style.slice(0, -1)
    }
    obbs.push(makeObb(obbs.length, { x: cx, y: cy, z: cz }, { x: hx, y: hy, z: hz }, yaw, pitch))
    STYLE.push(style)
    const own = SOLO[style]
    solids.push(now ?? (own ? { mark: mark(`${style} ${obbs.length}`), hp: own, support: true } : null))
    return obbs.length - 1
  }
  /** A slab whose top face goes from (d0, y0) to (d1, y1); d is measured from (x, z) along the direction yaw points to. */
  const slab = (style: string, x: number, z: number, yaw: number, d0: number, y0: number, d1: number, y1: number, hw: number, th: number): void => {
    const run = d0 - d1
    const rise = y1 - y0
    const len = Math.sqrt(run * run + rise * rise)
    const a = atan2(rise, run)
    const nd = rise / len // top normal along d, and up
    const nu = run / len
    const d = (d0 + d1) / 2 - (nd * th) / 2
    const y = (y0 + y1) / 2 - (nu * th) / 2
    const flat = yaw === 0 || yaw === H90 || yaw === -H90 || yaw === Math.PI
    const sx = flat ? (yaw === H90 ? 1 : yaw === -H90 ? -1 : 0) : sin(yaw)
    const sz = flat ? (yaw === 0 ? 1 : yaw === Math.PI ? -1 : 0) : cos(yaw)
    box(style, x + sx * d, y, z + sz * d, hw, th / 2, len / 2, yaw, a)
  }

  // --- terrace: thick retaining walls with a coping, and the wide stairs
  const X = TERRACE.hx
  const zb = TERRACE.z - TERRACE.hz
  const sw = STAIRS[0]!.hw
  const wl = (X + 0.5 - sw) / 2
  box('terrace', -(sw + wl), 1.0, FRONT - 0.4, wl, 2, 0.75)
  box('terrace', sw + wl, 1.0, FRONT - 0.4, wl, 2, 0.75)
  box('terrace', 0, 0.98, FRONT - 0.75, sw, 2, 0.6)
  box('terrace', -X + 0.25, 0.6, TERRACE.z, 0.75, 2.4, TERRACE.hz + 0.35)
  box('terrace', X - 0.25, 0.6, TERRACE.z, 0.75, 2.4, TERRACE.hz + 0.35)
  box('terrace', 0, 0.6, zb + 0.25, X + 0.5, 2.4, 0.75)
  // stone rails on the terrace edge, and the cheeks beside the stairs
  for (const s of [-1, 1]) {
    box('rail', s * (sw + wl + 0.35), 3.45, FRONT + 0.1, wl - 0.5, 0.45, 0.14)
    box('cheek', s * (sw + 0.32), 0.9, FRONT + 3.1, 0.32, 1.35, 2.75)
  }
  // --- podium of the hall
  box('podium', 0, FLOOR - 0.75, TZ + 0.25, 12.9, 0.75, 6.75)
  box('dais', 0, FLOOR + 0.35, TZ - 4.1, 3.2, 0.35, 0.95)
  // --- towers
  for (const s of [-1, 1]) box('towerbase', s * 21.9, 1.2, -28, 2.6, 2.2, 2.6)
  // --- pagoda podium
  box('podium', PAGODA.x, PB - 1, PAGODA.z, 5, 1, 5)
  box('dais', PAGODA.x, PB + 0.4, PAGODA.z, 0.75, 0.4, 0.75)
  // --- galleries
  for (const s of [-1, 1]) box('podium', s * 20.5, -0.15, -10.6, 2.2, 0.5, 5.1)

  for (const st of STAIRS) {
    const yaw = st.dir === 'z+' ? 0 : st.dir === 'z-' ? Math.PI : st.dir === 'x+' ? H90 : -H90
    // the steps break in parts: across and up
    const nu = Math.max(1, Math.round(st.run / 1.5)), nw = Math.max(1, Math.round((st.hw * 2) / 2.4))
    now = { mark: -1, hp: 34, support: true }
    for (let u = 0; u < nu; u++) for (let v = 0; v < nw; v++) {
      const off = st.hw * ((2 * v + 1) / nw - 1)
      const side = st.dir === 'z+' || st.dir === 'z-'
      const at = (q: number): number => st.y1 + ((st.y0 - st.y1) * q) / st.run
      const d1 = (st.run * u) / nu, d0 = (st.run * (u + 1)) / nu
      slab('none', st.x + (side ? off : 0), st.z + (side ? 0 : off), yaw, d0, at(d0), d1, at(d1), st.hw / nw, 0.5)
    }
    now = null
  }
  for (const c of COLUMNS) {
    now = { mark: c.mark ? mark(c.mark) : markOf(c.region, c.x, c.y0, c.z), hp: 14 + c.r * 70, support: true, wood: true }
    box('none', c.x, (c.y0 + c.y1) / 2, c.z, c.r * 0.92, (c.y1 - c.y0) / 2, c.r * 0.92)
  }
  for (const w of WALLS) {
    const a = w.axis === 'x'
    now = { mark: w.mark ? mark(w.mark) : markOf(w.region, w.x, w.y0, w.z), hp: w.window ? 26 : 45, support: true, wood: true }
    box('none', w.x, (w.y0 + w.y1) / 2, w.z, a ? w.len / 2 : w.t, (w.y1 - w.y0) / 2, a ? w.t : w.len / 2)
  }
  for (const s of STOREYS) {
    now = { mark: s.mark ? mark(s.mark) : markOf(s.region, s.x, s.y0, s.z), hp: s.hx > 5 ? 110 : 60, support: true, wood: true }
    box('none', s.x, (s.y0 + s.y1) / 2, s.z, s.hx, (s.y1 - s.y0) / 2, s.hz)
  }

  // --- roofs: strips of slabs that follow the curve
  for (const r of ROOFS) {
    now = { mark: r.mark ? mark(r.mark) : markOf(r.region, r.x, r.y, r.z), hp: r.hx > 8 ? 48 : 30, support: false, wood: true }
    const zr = r.ix >= r.iz // the ridge (or the long side) runs along x
    const at = (a: number, b: number, t: number): number => a + (b - a) * t
    for (let k = 0; k < r.strips; k++) {
      const t0 = k / r.strips
      const t1 = (k + 1) / r.strips
      const tm = (t0 + t1) / 2
      const y0 = r.y + roofH(r, t0)
      const y1 = r.y + roofH(r, t1)
      const g = r.gable ?? 2
      const wx = zr && tm > g ? at(r.hx, r.ix, g) : at(r.hx, r.ix, tm)
      const wz = !zr && tm > g ? at(r.hz, r.iz, g) : at(r.hz, r.iz, tm)
      if (zr || tm <= g) for (const yaw of [0, Math.PI]) slab('none', r.x, r.z, yaw, at(r.hz, r.iz, t0), y0, at(r.hz, r.iz, t1), y1, wx, 0.25)
      if (!zr || tm <= g) for (const yaw of [H90, -H90]) slab('none', r.x, r.z, yaw, at(r.hx, r.ix, t0), y0, at(r.hx, r.ix, t1), y1, wz, 0.25)
    }
    if (r.ridge > 0) {
      const g = r.gable ?? 1
      const hx = zr ? at(r.hx, r.ix, g) : 0.2
      const hz = zr ? 0.2 : at(r.hz, r.iz, g)
      box('none', r.x, r.y + r.rise + r.ridge / 2 - 0.1, r.z, hx, r.ridge / 2 + 0.1, hz)
    }
  }

  now = null

  // --- walls for wall runs and wall kicks, 3.4 m apart, beside the court
  for (const s of [-1, 1]) {
    box('capwall', s * 19.4, 1.9, 8.6, 0.3, 2.9, 4.4)
    box('capwall', s * 23.1, 1.9, 8.6, 0.3, 2.9, 4.4)
  }
  // --- court: corner platforms, low walls, lanterns
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box('platform', sx * 14.2, 0.35, sz * 14, 2.0, 0.65, 2.0 - (sz < 0 ? 0.6 : 0))
    LANTERNS.push({ x: sx * 15.2, z: sz * 14.2, y: 1, big: true })
  }
  for (const s of [-1, 1]) {
    box('lowwall', s * 11.4, 0.35, 0, 0.3, 0.75, 2.2)
    box('lowwall', s * 9.4, 0.35, 17.6, 3.0, 0.75, 0.3)
    LANTERNS.push({ x: s * 6.1, z: -18.2, y: 0, big: true }, { x: s * 4.7, z: 17.6, y: 0, big: true })
    LANTERNS.push({ x: s * 12.6, z: -26.8, y: TY, big: false }, { x: s * 5.6, z: -28.4, y: TY, big: false }, { x: s * 17.6, z: 1.6, y: heightAt(s * 17.6, 1.6), big: false }, { x: s * 17.6, z: -3.8, y: heightAt(s * 17.6, -3.8), big: false })
  }
  LANTERNS.push({ x: 28.4, z: -5.2, y: heightAt(28.4, -5.2), big: false }, { x: 28.4, z: -0.6, y: heightAt(28.4, -0.6), big: false }, { x: -26.4, z: -5.6, y: heightAt(-26.4, -5.6), big: false }, { x: -26.4, z: -0.8, y: heightAt(-26.4, -0.8), big: false })
  LANTERNS.push(...D_LANTERNS)
  for (const l of LANTERNS) {
    const k = l.big ? 1.25 : 1
    box('lantern', l.x, l.y + 0.95 * k - 0.1, l.z, 0.3 * k, 0.95 * k + 0.1, 0.3 * k)
  }

  // --- bridge
  {
    const B = BRIDGE
    now = { mark: mark('bridge'), hp: 30, support: true }
    for (let k = 0; k < B.n; k++) {
      now = { mark: mark('bridge'), hp: 30, support: true, wood: true }
      const u0 = -1 + (2 * k) / B.n
      const u1 = -1 + (2 * (k + 1)) / B.n
      const x0 = B.x + u0 * B.half
      const x1 = B.x + u1 * B.half
      const y0 = bridgeY(u0)
      const y1 = bridgeY(u1)
      if (u1 <= 0.001) slab('none', B.x, B.z, -H90, -(x0 - B.x), y0, -(x1 - B.x), y1, B.w, 0.3)
      else slab('none', B.x, B.z, H90, x1 - B.x, y1, x0 - B.x, y0, B.w, 0.3)
      now = { mark: mark('bridge'), hp: 9, support: false, wood: true }
      for (const s of [-1, 1]) box('none', (x0 + x1) / 2, (y0 + y1) / 2 + 0.4, B.z + s * (B.w - 0.05), (x1 - x0) / 2, 0.45, 0.07)
    }
  }

  // --- outer islands: single blocks, and the bridges between the islands
  for (const q of BLOCKS) {
    now = q.hp > 0 ? { mark: mark(q.mark ?? `${q.style} ${obbs.length}`), hp: q.hp, support: !q.free, ...(BURNS.test(q.mark ?? q.style) ? { wood: true } : {}) } : null
    box(q.style, q.x, q.y, q.z, q.hx, q.hy, q.hz, q.yaw ?? 0, q.pitch ?? 0)
  }
  SPANS.forEach((q, i) => {
    const m = mark(`span ${i}`)
    const yaw = atan2(q.b[0] - q.a[0], q.b[2] - q.a[2])
    const len = Math.sqrt((q.b[0] - q.a[0]) * (q.b[0] - q.a[0]) + (q.b[2] - q.a[2]) * (q.b[2] - q.a[2]))
    for (let k = 0; k < q.n; k++) {
      const p0 = spanAt(q, k / q.n)
      const p1 = spanAt(q, (k + 1) / q.n)
      now = { mark: m, hp: 34, support: true, wood: true }
      // the slab runs along the bridge: its low or high end first, both work
      slab('none', q.a[0], q.a[2], yaw, ((k + 1) / q.n) * len, p1[1], (k / q.n) * len, p0[1], q.w, 0.28)
      const y = (p0[1] + p1[1]) / 2 + 0.42
      now = { mark: m, hp: 9, support: false, wood: true }
      const nx = cos(yaw), nz = -sin(yaw)
      for (const s of [-1, 1]) box('none', (p0[0] + p1[0]) / 2 + nx * s * (q.w - 0.05), y, (p0[2] + p1[2]) / 2 + nz * s * (q.w - 0.05), 0.07, 0.42, len / q.n / 2, yaw)
    }
  })

  now = null
  // --- floating stones
  const hazards: LevelLiving['hazards'] = []
  hazards.push({ kind: 'lava', name: 'lava', spots: LAVA, dmg: 9, up: 15 })
  FLOATS.forEach((f, i) => {
    const o = box(f.ice ? 'icefloat' : 'float', f.x, f.y - 0.6, f.z, f.r, 0.6, f.r)
    if (f.bob > 0) hazards.push({ kind: 'mover', name: `stone ${i}`, obb: o, ax: f.x, ay: f.y - 0.6, az: f.z, bx: f.x, by: f.y - 0.6 + f.bob, bz: f.z, speed: 0.6, pause: 1.2, phase: i * 1.7 })
  })

  const s = (x: number, z: number): { x: number; y: number; z: number } => ({ x, y: heightAt(x, z) + 0.05, z })
  return {
    name: 'sky-temple',
    mood: 'golden',
    geo: { hf, obbs },
    spawns: [s(0, 11), s(5, 11), s(-5, 11), s(10, 11), s(0, -11), s(5, -11), s(-5, -11), s(10, -11)],
    labels: [],
    living: { hazards, props: props(), walls: [], wells: wells() },
    pads: PADS,
    rails: RAILS,
    nav: NAV,
    orbs: [[10, -8], [-12, 8], [24, 24], [-30, -20], ...D_ORBS],
    structures: structures(),
    landmarks: { marks: MARKS, solids, on: restsOn(obbs, solids) },
  }
}
