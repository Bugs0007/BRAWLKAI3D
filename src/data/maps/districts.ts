// What stands on the five outer islands and between them. Lists only: sky-temple.ts turns them into solids, landmarks and
// structures, src/render/world draws the same lists. Pure numbers and dmath only.
import { cos, sin } from '../../sim/dmath'
import type { Pad, Rail } from '../../sim/level/flowlines'
import type { Landmark } from '../../sim/level/landmarks'
import type { Nav } from '../../sim/level/nav'
import { ARENA, CRYSTAL, CUT, FORGE, GORGE, ISLES, LINKS, lavaY, MARKET, POOL, RIVER, RIVER_W, LAKE_Y, VOLCANO, type IsleId } from './isles'
import { heightAt } from './sky-temple-layout'
import type { Column, Region, Roof, Stairs, Storey, Wall } from './sky-temple'

const PI = 3.141592653589793
export const D_ROOFS: Roof[] = []
export const D_COLUMNS: Column[] = []
export const D_WALLS: Wall[] = []
export const D_STOREYS: Storey[] = []
export const D_STAIRS: Stairs[] = []
export const D_MARKS: Landmark[] = []
/** plain boxes with a look of their own. hp 0: never breaks. mark: the landmark it belongs to ('' = it breaks alone). */
export type Block = { style: string; region: Region; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw?: number; pitch?: number; hp: number; mark?: string; free?: boolean; /** look: variant or size */ k?: number }
// Who draws which style (src/render/world):
//   isle-gorge.ts    cliff, bamboo, boulder, trunk
//   isle-market.ts   mast, mastfoot
//   isle-forge.ts    chimney, anvil, basalt, ford, crucible, pylon
//   isle-crystal.ts  crystal
//   isle-arena.ts    pier, lintel, blade, hilt
//   the shared code  podium, deck, leg (architecture.ts), all SPANS, RAILS, PADS, floats and lanterns (isles-ways.ts)
export const BLOCKS: Block[] = []
export type Lamp = { x: number; z: number; y: number; big: boolean }
export const D_LANTERNS: Lamp[] = []

const block = (style: string, region: Region, x: number, y: number, z: number, hx: number, hy: number, hz: number, hp: number, more: Partial<Block> = {}): void => {
  BLOCKS.push({ style, region, x, y, z, hx, hy, hz, hp, ...more })
}

// ---- a tiled tower house ------------------------------------------------------------------------
const H = 3.6
export type Tower = { name: string; region: Region; x: number; z: number; y: number; tiers: [number, number][]; tone: number; front: 'z+' | 'z-' | 'x+' | 'x-'; floor: number; top: number }
export const TOWERS: Tower[] = []
/** The ground floor is open to the front: columns, windows on three sides. Every storey above is smaller, with a roof you can run on. */
function tower(name: string, region: Region, x: number, z: number, y: number, tiers: [number, number][], tone: number, front: Tower['front'], closed = true): void {
  const F = y + 0.5
  const n = tiers.length
  const mk = (k: number): string => `${name} ${k + 1}`
  tiers.forEach((_, k) => D_MARKS.push({ name: mk(k), keep: k === 0 ? 0.5 : 0, above: k + 1 < n ? [mk(k + 1)] : [] }))
  const [hx, hz] = tiers[0]!
  block('podium', region, x, F - 1.2, z, hx + 1.0, 1.2, hz + 1.0, 0, { k: y })
  const y1 = F + H
  const nx = hx > 4.5 ? [-1, -0.34, 0.34, 1] : [-1, 1]
  const nz = hz > 4.5 ? [-0.34, 0.34] : []
  const col = (cx: number, cz: number): void => void D_COLUMNS.push({ region, x: cx, z: cz, y0: F, y1, r: 0.24, brackets: true, mark: mk(0) })
  for (const s of [-1, 1]) {
    for (const u of nx) col(x + u * hx, z + s * hz)
    for (const v of nz) col(x + s * hx, z + v * hz)
  }
  if (closed) {
    const wall = (cx: number, cz: number, len: number, axis: 'x' | 'z'): void => void D_WALLS.push({ region, x: cx, z: cz, y0: F, y1, len, axis, t: 0.12, window: true, mark: mk(0) })
    if (front !== 'z+') wall(x, z + hz, hx * 2 - 0.4, 'x')
    if (front !== 'z-') wall(x, z - hz, hx * 2 - 0.4, 'x')
    if (front !== 'x+') wall(x + hx, z, hz * 2 - 0.4, 'z')
    if (front !== 'x-') wall(x - hx, z, hz * 2 - 0.4, 'z')
  }
  let top = y1
  for (let k = 0; k < n; k++) {
    const [a, b] = tiers[k]!
    const eave = F + H * (k + 1) - 0.12
    if (k > 0) D_STOREYS.push({ region, x, z, y0: F + H * k + 0.55, y1: eave + 0.5, hx: a, hz: b, bays: [Math.max(2, Math.round(a / 0.95)), Math.max(2, Math.round(b / 0.95))], mark: mk(k) })
    const over = k === 0 ? 1.9 : 1.6
    if (k + 1 < n) {
      const [c, d] = tiers[k + 1]!
      D_ROOFS.push({ region, x, y: eave, z, hx: a + over, hz: b + over, ix: c + 0.12, iz: d + 0.12, rise: 1.45, sag: 0.3, up: 0.75, strips: 2, ridge: 0, tone, mark: mk(k) })
    } else {
      const zr = a >= b
      const flat = a === b
      const rise = 0.85 * (Math.min(a, b) + over)
      D_ROOFS.push(flat
        ? { region, x, y: eave, z, hx: a + over, hz: b + over, ix: 0.25, iz: 0.25, rise, sag: 0.35, up: 0.8, strips: 3, ridge: 0, tone, mark: mk(k) }
        : { region, x, y: eave, z, hx: a + over, hz: b + over, ix: zr ? a * 0.72 : 0, iz: zr ? 0 : b * 0.72, rise, sag: 0.3, gable: 0.4, up: 0.8, strips: 4, ridge: 0.4, tone, mark: mk(k) })
      top = eave + rise
    }
  }
  TOWERS.push({ name, region, x, z, y, tiers, tone, front, floor: F, top })
  // steps up to the open front
  const run = 1.4
  if (front === 'z+') D_STAIRS.push({ region, x, z: z + hz + 1.0, y0: y - 0.05, y1: F, hw: 1.7, run, dir: 'z+' })
  if (front === 'z-') D_STAIRS.push({ region, x, z: z - hz - 1.0, y0: y - 0.05, y1: F, hw: 1.7, run, dir: 'z-' })
  if (front === 'x+') D_STAIRS.push({ region, x: x + hx + 1.0, z, y0: y - 0.05, y1: F, hw: 1.7, run, dir: 'x+' })
  if (front === 'x-') D_STAIRS.push({ region, x: x - hx - 1.0, z, y0: y - 0.05, y1: F, hw: 1.7, run, dir: 'x-' })
}

/** A wooden deck on four legs. */
function deck(name: string, region: Region, x: number, z: number, y: number, hx: number, hz: number): void {
  D_MARKS.push({ name, keep: 0.5, above: [] })
  const g = heightAt(x, z)
  block('deck', region, x, y - 0.12, z, hx, 0.12, hz, 34, { mark: name, free: true })
  for (const a of [-1, 1]) for (const b of [-1, 1]) block('leg', region, x + a * (hx - 0.18), (g + y) / 2 - 0.15, z + b * (hz - 0.18), 0.13, (y - g) / 2 + 0.1, 0.13, 14, { mark: name })
}

// ---- MARKET ------------------------------------------------------------------------------------
const MY = MARKET.y
tower('tea house', 'market', 77, 49.8, MY + 0.15, [[5.4, 3.3], [4.0, 2.5], [2.8, 1.9]], 0, 'z+')
tower('tall inn', 'market', 90.4, 60, MY + 0.15, [[3.4, 5.0], [3.0, 4.2], [2.5, 3.3], [2.0, 2.0]], 2, 'x-')
tower('bath house', 'market', 83.4, 80.4, MY + 0.15, [[4.8, 3.1], [3.6, 2.3]], 1, 'z-')
tower('puppet theatre', 'market', 65.6, 80.4, MY + 0.15, [[4.3, 3.1], [3.3, 2.4], [2.3, 1.7]], 3, 'z-')
deck('scaffold a', 'market', 85.3, 71.4, MY + 3.3, 1.7, 1.7)
deck('scaffold b', 'market', 68.0, 53.2, MY + 3.4, 1.6, 1.5)
deck('scaffold c', 'market', 96.0, 70.6, MY + 6.4, 1.6, 1.6)
/** The mast in the middle of the square: lantern strings run from it to the houses. */
export const MAST = { x: 74, z: 64.5, y: MY, h: 11 }
D_MARKS.push({ name: 'mast', keep: 0, above: [] })
block('mast', 'market', MAST.x, MAST.y + MAST.h / 2, MAST.z, 0.3, MAST.h / 2, 0.3, 46, { mark: 'mast' })
block('mastfoot', 'market', MAST.x, MAST.y + 0.3, MAST.z, 1.3, 0.45, 1.3, 0)
for (const [x, z] of [[65.6, 57.2], [82.4, 57.2], [65.6, 71.8], [82.4, 71.8]] as const) D_LANTERNS.push({ x, z, y: MY + 0.1, big: true })
for (const [x, z] of [[63.4, 53.2], [72.2, 86], [77.4, 86], [97, 66], [56.6, 65.2]] as const) D_LANTERNS.push({ x, z, y: heightAt(x, z), big: false })

// ---- GORGE -------------------------------------------------------------------------------------
{
  const g = GORGE
  tower('lookout', 'gorge', g.x - 19, g.z - 3, CUT.west + 1.55, [[2.7, 2.7]], 4, 'x+', false)
  tower('dojo', 'gorge', g.x + 19, g.z + 8, CUT.east + 0.25, [[3.6, 3.0], [2.6, 2.1]], 4, 'z-')
  // the cliffs of the cut: boxes with a flat face, 9 m apart; tops at the plateau, some stand higher
  const up = [1.6, 0.0, 2.4, 0.2, 0, 1.4, 0.1, 2.9]
  for (const s of [-1, 1]) {
    const base = s < 0 ? CUT.west : CUT.east
    for (let k = 0; k < 8; k++) {
      const v0 = -30 + k * 5.85
      const cz = g.z + v0 + 2.92
      if (k === 0 && s < 0) continue
      const tall = k === 4 ? 0.02 : up[(k * 3 + (s > 0 ? 2 : 0)) % 8]!
      const top = Math.max(heightAt(g.x + s * 6.9, cz), base) + tall
      const bot = CUT.floor1 - 2.5
      const off = ((k * 7 + (s > 0 ? 3 : 0)) % 5) * 0.13
      block('cliff', 'gorge', g.x + s * (CUT.hw + 1.25 + off), (top + bot) / 2, cz, 1.55, (top - bot) / 2, 2.98, 0, { k: k + (s > 0 ? 10 : 0) })
    }
  }
  // the wall behind the waterfall
  const back = CUT.west - 0.4
  for (const u of [-3.6, 0, 3.6]) block('cliff', 'gorge', g.x + u, (back + (u === 0 ? 0 : 1.1) - 5) / 2, g.z + CUT.v1 + 1.5, 1.95, (back + (u === 0 ? 0 : 1.1) + 5) / 2, 1.5, 0, { k: 30 + u })
  // rocks to jump on, in and beside the pool
  for (const [u, v, r, h] of [[-3.1, 9.2, 0.9, 1.0], [3.4, 13.2, 1.0, 1.7], [-2.6, -9, 0.8, 0.9], [2.9, -17.5, 1.0, 1.3], [-3.2, -23, 0.9, 1.7]] as const) {
    const y = heightAt(g.x + u, g.z + v)
    block('boulder', 'gorge', g.x + u, y + h / 2 - 0.3, g.z + v, r, h / 2 + 0.3, r, 0, { k: u * 7 + v, yaw: u })
  }
  // a fallen trunk over the cut, high up
  D_MARKS.push({ name: 'fallen trunk', keep: 0, above: [] })
  block('trunk', 'gorge', g.x + 0.2, 6.2, g.z - 17.5, 7.4, 0.5, 0.5, 60, { mark: 'fallen trunk', yaw: 0.12, pitch: 0 })
}
function ROAD_NEAR(x: number, z: number): boolean {
  // the way from the bridge to the cut and round the fall
  const g = GORGE
  const L: [number, number][] = [[20.5, -17.3], [15, -13], [11, -2], [13, 10], [6, 21], [-8, 21], [-15, 9], [-17, -2]]
  for (let k = 0; k + 1 < L.length; k++) {
    const [ax, az] = L[k]!
    const [bx, bz] = L[k + 1]!
    const dx = bx - ax, dz = bz - az
    const t = Math.min(1, Math.max(0, ((x - g.x - ax) * dx + (z - g.z - az) * dz) / (dx * dx + dz * dz)))
    const ex = x - g.x - ax - dx * t, ez = z - g.z - az - dz * t
    if (ex * ex + ez * ez < 2.4 * 2.4) return true
  }
  return false
}

// ---- FORGE -------------------------------------------------------------------------------------
{
  const g = FORGE
  tower('smithy', 'forge', g.x - 14.5, g.z - 11, g.y + 0.2, [[5.0, 3.4], [3.6, 2.4]], 3, 'z+')
  D_MARKS.push({ name: 'chimney', keep: 0.5, above: ['chimney top'] }, { name: 'chimney top', keep: 0, above: [] })
  block('chimney', 'forge', g.x - 21.4, g.y + 3.2, g.z - 9, 1.5, 3.6, 1.5, 85, { mark: 'chimney' })
  block('chimney', 'forge', g.x - 21.4, g.y + 9.6, g.z - 9, 1.1, 2.9, 1.1, 60, { mark: 'chimney top', k: 1 })
  // the great anvil
  D_MARKS.push({ name: 'anvil', keep: 0, above: ['anvil top'] }, { name: 'anvil top', keep: 0, above: [] })
  const ax = g.x - 15.5
  const az = g.z + 3.5
  block('anvil', 'forge', ax, g.y + 0.5, az, 2.2, 0.75, 1.6, 0, { k: 0 })
  block('anvil', 'forge', ax, g.y + 1.9, az, 1.15, 0.75, 0.9, 130, { mark: 'anvil', k: 1 })
  block('anvil', 'forge', ax - 0.3, g.y + 3.2, az, 3.0, 0.62, 1.25, 110, { mark: 'anvil top', k: 2, free: true })
  // basalt: six-sided columns in groups, close enough for wall kicks
  const groups: [number, number, number[]][] = [
    [-5.2, -18.2, [8.5, 6.4, 9.6, 4.4]], [-1.5, -22.5, [5.2, 7.6, 3.4]], [20.5, 6.5, [7.6, 9.8, 5.6, 3.6]], [23.4, 1.2, [4.6, 6.8]], [2.8, 6.2, [5.6, 7.4, 3.2]], [15.6, 21.5, [6.2, 8.4, 4.6]], [-20.5, 13.5, [3.4, 5.6]], [-8.6, 21.5, [4.4, 6.6, 3.0]],
  ]
  groups.forEach(([u, v, hs], q) => hs.forEach((h, k) => {
    const a = q * 1.3 + k * 1.05
    const d = k === 0 ? 0 : 1.62
    const x = g.x + u + cos(a) * d
    const z = g.z + v + sin(a) * d
    const y = heightAt(x, z)
    block('basalt', 'forge', x, y + h / 2 - 0.6, z, 0.84, h / 2 + 0.6, 0.84, 62, { yaw: (q + k) * 0.5, k: q * 5 + k })
  }))
  // flat stones to cross the river
  for (const [k, w] of [[3, 0], [4, 1]] as const) {
    const [x, z] = RIVER[k]!
    block('ford', 'forge', x, lavaY(x, z) + 0.2, z, 3.4, 0.56, 1.35, 0, { k: w })
  }
  // iron pylons on the lip of the crater: the great chain starts here
  D_MARKS.push({ name: 'pylon', keep: 0, above: [] })
  const px = VOLCANO.x - 5.2, pz = VOLCANO.z + 1.6
  block('pylon', 'forge', px - 0.2, heightAt(px, pz) + 1.4, pz - 1.4, 0.3, 2.2, 0.3, 60, { mark: 'pylon' })
  // the casting yard
  block('crucible', 'forge', g.x + 11, g.y + 0.95, g.z + 15.5, 1.5, 1.15, 1.5, 0)
  for (const [x, z] of [[-13.5, 8], [-8, 11.5], [-18, -5.5], [6, 11.8], [16, 12]] as const) D_LANTERNS.push({ x: g.x + x, z: g.z + z, y: heightAt(g.x + x, g.z + z), big: false })
}
/** Discs of lava for the hazard: [x, z, radius, surface]. */
export const LAVA: [number, number, number, number][] = [[VOLCANO.x, VOLCANO.z, 4.6, LAKE_Y]]
for (let k = 0; k + 1 < RIVER.length; k++) {
  const [ax, az] = RIVER[k]!
  const [bx, bz] = RIVER[k + 1]!
  const n = Math.max(1, Math.round(Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) / 1.2))
  for (let i = k === 0 ? 2 : 0; i < n; i++) {
    const x = ax + ((bx - ax) * i) / n
    const z = az + ((bz - az) * i) / n
    LAVA.push([x, z, RIVER_W - 0.15, lavaY(x, z)])
  }
}

// ---- CRYSTAL -----------------------------------------------------------------------------------
/** top of the great crystal platform */
export const PEAK = { x: CRYSTAL.x + 3, z: CRYSTAL.z + 3, y: CRYSTAL.y + 16.5 }
{
  const g = CRYSTAL
  tower('ice shrine', 'crystal', g.x - 12.6, g.z - 10.6, g.y + 2.6, [[3.4, 3.4], [2.5, 2.5], [1.7, 1.7]], 5, 'x+')
  // hexagonal crystals: [u, v, height, half width, lean yaw, lean]
  const C: [number, number, number, number, number, number][] = [
    [-20.5, -13.5, 21, 1.7, 0.8, 0.1], [-17.6, -17.6, 14, 1.3, 2.4, 0.2], [-23.4, -9.2, 11, 1.1, -0.6, 0.22], [-14.4, -20.6, 8, 0.9, 1.9, 0.3],
    [17.2, 1.4, 9.5, 1.05, 1.2, 0.14], [18.6, 5.2, 6.4, 0.85, 0.2, 0.3], [20.4, 0, 5, 0.75, 2.2, 0.32],
    [1.6, 18.6, 10.5, 1.1, 0.3, 0.12], [-2.2, 19.8, 7, 0.9, -0.8, 0.26], [4.2, 20.2, 5.2, 0.75, 1.0, 0.3],
    [6.5, -14.5, 8.2, 1.0, 2.7, 0.1], [9.8, -15.8, 11.2, 1.15, 3.0, 0.12], [13.2, -14.2, 5.4, 0.8, 2.2, 0.3],
    [-13.5, 9.6, 8.8, 1.05, -1.2, 0.1], [-14.2, 13.4, 6, 0.85, -0.5, 0.24], [-17.4, 8.4, 4.8, 0.75, -1.9, 0.34],
    [23.2, 13.2, 7.2, 0.95, -2.3, 0.36], [15.4, 22, 7.6, 0.95, 0.8, 0.36],
  ]
  C.forEach(([u, v, h, w, yaw, lean], k) => {
    const x = g.x + u
    const z = g.z + v
    const y = heightAt(x, z)
    // the foot stays on the ground: shift the middle along the lean
    const s = sin(lean)
    block('crystal', 'crystal', x + (sin(yaw) * s * h) / 2, y + (h / 2) * cos(lean) - 0.7, z + (cos(yaw) * s * h) / 2, w * 0.84, h / 2 + 0.5, w * 0.84, 18 + w * 30, { yaw, pitch: lean, k })
  })
  for (const [u, v] of [[12.8, 14.6], [16.6, 10.6], [-9.8, -5.0], [-6.6, -9.4]] as const) D_LANTERNS.push({ x: g.x + u, z: g.z + v, y: heightAt(g.x + u, g.z + v), big: false })
}

// ---- ARENA -------------------------------------------------------------------------------------
{
  const g = ARENA
  const N = 18
  const R = 13.1
  // height of every pier; the north side is open for the bridge
  const h = [0, 3.0, 6.2, 6.2, 2.4, 1.6, 6.2, 10.6, 10.6, 10.6, 10.6, 6.2, 6.2, 2.0, 3.2, 6.2, 6.2, 1.6]
  const at = (i: number): [number, number, number] => {
    const a = -PI / 2 + (i / N) * 2 * PI
    return [g.x + cos(a) * R, g.z + sin(a) * R, PI / 2 - a]
  }
  const mark = (i: number): string => `arcade ${Math.floor(((i + N) % N) / 3)}`
  for (let q = 0; q < N / 3; q++) D_MARKS.push({ name: mark(q * 3), keep: 0.34, above: [] })
  const y0 = g.y + 0.9
  for (let i = 1; i < N; i++) {
    const [x, z, yaw] = at(i)
    const t = h[i]!
    block('pier', 'arena', x, y0 + t / 2 - 0.4, z, 0.62, t / 2 + 0.4, 0.85, 70, { yaw, mark: mark(i), k: t < 6 ? 1 : 0 })
    const n = h[(i + 1) % N]!
    const [x1, z1] = at(i + 1)
    const mid = -PI / 2 + ((i + 0.5) / N) * 2 * PI
    const len = Math.sqrt((x1 - x) * (x1 - x) + (z1 - z) * (z1 - z)) / 2
    for (const top of [6.2, 10.6]) if (t >= top && n >= top) block('lintel', 'arena', (x + x1) / 2, y0 + top - 0.35, (z + z1) / 2, len + 0.1, 0.42, 0.8, 55, { yaw: PI / 2 - mid, mark: mark(i), k: top, free: true })
  }
  // a stone sword as tall as a house, stuck in the ground
  D_MARKS.push({ name: 'giant sword', keep: 0, above: ['giant hilt'] }, { name: 'giant hilt', keep: 0, above: [] })
  block('blade', 'arena', 3.6, g.y + 6.3, g.z + 7.6, 1.15, 6.4, 0.24, 120, { yaw: 0.35, pitch: 0.16, mark: 'giant sword' })
  block('hilt', 'arena', 3.6 + 0.34 * 2.05, g.y + 13.6, g.z + 7.6 + 0.94 * 2.05, 1.9, 1.5, 0.34, 60, { yaw: 0.35, pitch: 0.16, mark: 'giant hilt', free: true })
  for (const [x, z] of [[-5.4, -9.0], [5.4, -9.0], [-10.4, 3.4], [10.4, 3.4]] as const) D_LANTERNS.push({ x: g.x + x, z: g.z + z, y: g.y, big: true })
}

// ---- bridges -----------------------------------------------------------------------------------
export type Span = { id: IsleId; region: Region; a: [number, number, number]; b: [number, number, number]; w: number; rise: number; n: number; look: 'wood' | 'stone' | 'iron' | 'ice' | 'rope' }
export const spanAt = (s: Span, t: number): [number, number, number] => [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t + s.rise * 4 * t * (1 - t), s.a[2] + (s.b[2] - s.a[2]) * t]
export const SPANS: Span[] = LINKS.map(l => {
  const look = ({ gorge: 'rope', market: 'wood', forge: 'iron', crystal: 'ice', arena: 'stone' } as const)[l.id as 'gorge']
  return { id: l.id, region: l.id === 'main' ? 'rim' : l.id, a: [l.ax, heightAt(l.ax, l.az) + 0.06, l.az], b: [l.bx, heightAt(l.bx, l.bz) + 0.06, l.bz], w: look === 'rope' ? 1.35 : 1.75, rise: look === 'rope' ? -0.9 : 1.1, n: 8, look } as Span
})
// the plank bridge over the cut
SPANS.push({ id: 'gorge', region: 'gorge', a: [GORGE.x - 6.0, heightAt(GORGE.x - 7.2, GORGE.z - 2) + 0.05, GORGE.z - 2], b: [GORGE.x + 6.0, heightAt(GORGE.x + 7.2, GORGE.z - 2) + 0.05, GORGE.z - 2], w: 1.2, rise: -0.35, n: 6, look: 'rope' })
SPANS.forEach((_, i) => D_MARKS.push({ name: `span ${i}`, keep: 0.45, above: [] }))

// ---- stones in the sky ---------------------------------------------------------------------------
export type Float = { x: number; y: number; z: number; r: number; bob: number; ice?: boolean }
export const D_FLOATS: Float[] = []
{
  const row = (l: [number, number, number, number][]): void => l.forEach(([x, y, z, r], i) => D_FLOATS.push({ x, y, z, r, bob: r > 3 || i % 2 ? 0 : 1.1 }))
  // the northern arc: crystal, middle rock, forge
  row([[-42.5, 8.0, -80, 2.0], [-34, 7.6, -84, 1.8], [-25, 7.2, -83.5, 2.0], [-16, 6.7, -84.5, 1.8], [-8.2, 6.3, -82.6, 1.7], [0, 6.0, -82, 4.2], [8.2, 5.9, -82.8, 1.7], [16, 5.7, -84.5, 1.9], [25, 5.4, -82.5, 1.8], [34, 5.0, -80, 2.0], [42.5, 4.6, -76, 1.9]])
  // the southern arcs
  row([[-41, 4.2, 73.5, 1.9], [-33.5, 4.6, 78.5, 1.7], [-25.5, 5.0, 83, 2.0]])
  row([[41, 2.8, 73.5, 1.9], [33.5, 3.6, 78.5, 1.7], [25.5, 4.4, 83, 2.0]])
  // ice steps that wind up to the peak over the frozen lake
  const p = PEAK
  for (let k = 0; k < 7; k++) {
    const a = 0.9 + k * 0.92
    D_FLOATS.push({ x: p.x + cos(a) * 6.6, y: CRYSTAL.y + 1.7 + k * 2.15, z: p.z + sin(a) * 6.6, r: 1.45, bob: 0, ice: true })
  }
  D_FLOATS.push({ x: p.x, y: p.y, z: p.z, r: 3.1, bob: 0, ice: true })
}

// ---- wind pads -----------------------------------------------------------------------------------
export const PADS: Pad[] = []
const pad = (x: number, z: number, tx: number, tz: number, to: IsleId | 'rock' | 'up', ty?: number, y?: number): void => {
  PADS.push({ x, y: y ?? heightAt(x, z), z, r: 1.35, tx, ty: ty ?? heightAt(tx, tz), tz, to })
}
// from the main island, round the court, and back
pad(-29, 25, GORGE.x + 13.5, GORGE.z - 6, 'gorge')
pad(30, 27, MARKET.x - 5, MARKET.z - 5, 'market')
pad(29, -28.5, FORGE.x - 8, FORGE.z + 5.5, 'forge')
pad(-26, -24.5, CRYSTAL.x + 13.5, CRYSTAL.z + 10, 'crystal')
pad(5.2, 49.5, 0, ARENA.z - 2, 'arena')
pad(GORGE.x + 17.5, GORGE.z - 8, -22, 20, 'main')
pad(MARKET.x - 17.5, MARKET.z - 8, 21, 21, 'main')
pad(FORGE.x - 17.6, FORGE.z + 8.5, 22, -14.5, 'main')
pad(CRYSTAL.x + 18, CRYSTAL.z + 8.5, -23, -8, 'main')
pad(-3.4, ARENA.z - 6.6, 0, 25.5, 'main')
// the ring road: island to island
pad(GORGE.x + 12, GORGE.z + 17.5, 2.6, ARENA.z + 2.4, 'arena')
pad(ARENA.x + 8.2, ARENA.z + 1, MARKET.x - 9, MARKET.z + 4, 'market')
pad(ARENA.x - 8.2, ARENA.z + 1, GORGE.x + 14, GORGE.z + 13, 'gorge')
pad(MARKET.x + 11.5, MARKET.z - 16.5, FORGE.x + 13, FORGE.z + 14.6, 'forge')
pad(FORGE.x + 16.5, FORGE.z + 17, MARKET.x + 5.6, MARKET.z + 2.4, 'market')
pad(CRYSTAL.x - 5.5, CRYSTAL.z + 17.5, GORGE.x - 12, GORGE.z - 9, 'gorge')
pad(GORGE.x - 12.5, GORGE.z - 16, CRYSTAL.x - 7, CRYSTAL.z + 12.5, 'crystal')
pad(CRYSTAL.x + 21, CRYSTAL.z - 7.5, 0, -83.2, 'rock', 6.0)
pad(FORGE.x - 20, FORGE.z - 4.8, 0, -80.8, 'rock', 6.0)
pad(-3.0, -82, CRYSTAL.x + 15, CRYSTAL.z - 6, 'crystal', undefined, 6.0)
pad(3.0, -82, FORGE.x - 9.4, FORGE.z + 2.0, 'forge', undefined, 6.0)
// straight up: the lip of the crater, the peak, the bottom of the cut
pad(FORGE.x + 9.6, FORGE.z + 9.4, VOLCANO.x + 1.2, VOLCANO.z + 5.7, 'up')
pad(CRYSTAL.x + 10.2, CRYSTAL.z - 4.5, PEAK.x + 1.0, PEAK.z - 0.6, 'up', PEAK.y)
pad(GORGE.x + 2.9, GORGE.z - 3, GORGE.x + 9.5, GORGE.z - 5.5, 'up')
pad(MARKET.x + 9.2, MARKET.z + 9.4, 90.4 - 3.2, 60 + 1.4, 'up', MY + 0.65 + H * 3 - 0.12 + 0.55)

/** Bamboo: every clump is one solid that a skill cuts down. */
export const BAMBOO: { x: number; z: number; y: number; h: number; seed: number }[] = []
{
  const g = GORGE
  let s = 77
  const r = (): number => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  const clear = (x: number, z: number): boolean => {
    const u = x - g.x
    const v = z - g.z
    if (u < 0 ? u > -9 : u < 9) if (v < 17.5) return false
    if (u * u + v * v > 27 * 27) return false
    if ((u + 19) * (u + 19) + (v + 3) * (v + 3) < 5.6 * 5.6 || (u - 19) * (u - 19) + (v - 8) * (v - 8) < 6.4 * 6.4) return false
    // nothing in the way of the wind pads: the last metres of every arc, and the pad itself
    for (const p of PADS) {
      const lx = p.x - p.tx, lz = p.z - p.tz
      const l = Math.sqrt(lx * lx + lz * lz)
      for (const d of [0, 3, 6, 9]) if (sq2(x - p.tx - (lx / l) * d, z - p.tz - (lz / l) * d) < 2.6 * 2.6 || sq2(x - p.x + (lx / l) * d * 0.6, z - p.z + (lz / l) * d * 0.6) < 2.6 * 2.6) return false
    }
    return true
  }
  const sq2 = (a: number, b: number): number => a * a + b * b
  for (let i = 0; i < 900 && BAMBOO.length < 46; i++) {
    const a = r() * 2 * PI
    const d = 27 * Math.sqrt(r())
    const x = g.x + cos(a) * d
    const z = g.z + sin(a) * d
    if (!clear(x, z) || BAMBOO.some(b => (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z) < 2.9 * 2.9)) continue
    if (ROAD_NEAR(x, z)) continue
    BAMBOO.push({ x, z, y: heightAt(x, z), h: 8.5 + r() * 4.5, seed: i })
  }
  for (const b of BAMBOO) block('bamboo', 'gorge', b.x, b.y + b.h / 2 - 0.2, b.z, 0.36, b.h / 2 + 0.2, 0.36, 11, { k: b.seed })
}

// ---- slide rails -----------------------------------------------------------------------------------
const sag = (a: [number, number, number], b: [number, number, number], s: number, n = 26): [number, number, number][] => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]
})
export const RAILS: Rail[] = [
  // from the roof of the tall inn over the square to the village
  { name: 'lantern line', look: 'rope', speed: 17, pts: sag([86.2, MY + 13.6, 60.6], [25.5, 1.3, 38.5], 3.4) },
  // the great chain from the crater to the foot of the pagoda hill
  { name: 'great chain', look: 'chain', speed: 18, pts: sag([VOLCANO.x - 5.6, heightAt(VOLCANO.x - 5.2, VOLCANO.z + 1.6) + 1.15, VOLCANO.z + 1.6], [46.5, heightAt(46.5, -24) + 1.3, -24], 4.2) },
  // a ribbon of ice from the peak to the west side of the court
  { name: 'ice ribbon', look: 'ice', speed: 19, pts: sag([PEAK.x + 2.2, PEAK.y + 0.75, PEAK.z + 1.7], [-26.5, heightAt(-26.5, -13) + 1.3, -13], 3.2) },
  // a vine from the lookout over the cut to the pond
  { name: 'long vine', look: 'vine', speed: 16, pts: sag([GORGE.x - 15.2, CUT.west + 3.4, GORGE.z - 6.4], [-42.5, heightAt(-42.5, 25) + 1.25, 25], 2.6) },
]

// ---- orbs, bots, breakable wood ------------------------------------------------------------------
export const D_ORBS: [number, number][] = [[GORGE.x + 0.4, GORGE.z + 5.5], [MARKET.x + 2.5, MARKET.z + 3.8], [FORGE.x - 9.5, FORGE.z - 2.5], [CRYSTAL.x + 3.2, CRYSTAL.z + 3], [ARENA.x, ARENA.z]]
const way = (id: IsleId, l: [number, number][]): Nav['isles'][number] => {
  const i = ISLES.find(q => q.id === id)!
  return { name: id, x: i.x, z: i.z, r: i.r, way: l.map(([u, v]) => [i.x + u, i.z + v]) }
}
export const NAV: Nav = {
  isles: [
    way('main', [[0, 10], [14, 6], [20, -4], [8, -16], [-10, -12], [-25, -6], [-25, 14], [-6, 24], [12, 24]]),
    way('gorge', [[14, -8], [11, 3], [13, 11], [18, -4], [12, 17]]),
    way('market', [[-5, -2.5], [5, -2], [5, 3], [-5, 3], [-14, -8], [-2, 9.5]]),
    way('forge', [[-9, 5], [-9, -4], [-14, 10], [-8, 12.5], [-13, -4]]),
    way('crystal', [[12, 8], [3, 3], [-3, 8], [8, -4], [2, -6]]),
    way('arena', [[0, 0], [5, 3], [-5, 3], [3, -5], [-4, -4]]),
  ],
}
export const D_HOUSES: { x: number; z: number; y: number; hx: number; hz: number; h: number; door: 1 | -1; tone: string }[] = [
  { x: 56.6, z: 73.2, y: MY, hx: 3.3, hz: 2.4, h: 2.8, door: -1, tone: 'rust' },
  { x: 57.0, z: 58.8, y: MY, hx: 3.2, hz: 2.3, h: 2.8, door: 1, tone: 'blue' },
  { x: 95.0, z: 77.4, y: MY, hx: 3.2, hz: 2.4, h: 2.8, door: -1, tone: 'teal' },
]
export const D_STALLS: { x: number; z: number; y: number; side: 1 | -1; cloth: string }[] = [
  { x: 68.4, z: 60.4, y: MY, side: 1, cloth: 'red' }, { x: 74.0, z: 58.6, y: MY, side: 1, cloth: 'gold' }, { x: 79.4, z: 60.4, y: MY, side: 1, cloth: 'blue' },
  { x: 68.6, z: 69.4, y: MY, side: -1, cloth: 'blue' }, { x: 75.4, z: 70.6, y: MY, side: -1, cloth: 'red' },
]
export const D_PROPS: ['barrel' | 'tnt' | 'crate', number, number][] = [
  ['crate', 71.2, 57.6], ['crate', 71.0, 58.6], ['barrel', 81.9, 63], ['tnt', 77.6, 67.6], ['barrel', 66, 65.4], ['tnt', 80.2, 74.4], ['crate', 88.6, 73.6], ['barrel', 62.6, 74.6], ['crate', 93.6, 68.4], ['tnt', 61.8, 58.2],
  ['tnt', FORGE.x - 9.4, FORGE.z - 8], ['barrel', FORGE.x - 8.2, FORGE.z - 7.6], ['tnt', FORGE.x + 8.4, FORGE.z + 17.5], ['crate', FORGE.x + 13.6, FORGE.z + 15], ['barrel', FORGE.x - 19, FORGE.z - 1.6], ['crate', FORGE.x - 12, FORGE.z + 14.8],
  ['crate', GORGE.x + 14.6, GORGE.z + 4.4], ['barrel', GORGE.x + 15.5, GORGE.z + 4.2], ['crate', GORGE.x - 14.8, GORGE.z + 1.6], ['barrel', CRYSTAL.x + 8.5, CRYSTAL.z + 17], ['crate', CRYSTAL.x + 9.6, CRYSTAL.z + 17.3], ['barrel', ARENA.x + 7, ARENA.z - 6], ['tnt', ARENA.x - 7.4, ARENA.z + 5.6],
]
void POOL
