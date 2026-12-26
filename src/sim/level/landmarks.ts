// Landmarks: the permanent buildings of a finished map can break too. Every column, wall and roof slab is a box with its
// own health. A box that breaks is gone, for players too. When a building lost too many supports, all of it comes down,
// and so does everything that stands on it. The map lists what belongs together (Level.landmarks).
import { ACT } from '../fighter'
import type { Obb } from '../physics/geom'
import { launchVel } from '../physics/launch'
import type { World } from '../world'
import { leaveRubble } from './living'

export type Landmark = {
  name: string
  /** falls when this part of its supports, or less, still stands (0..1) */
  keep: number
  /** landmarks that stand on this one */
  above: string[]
}
/** One entry per permanent box of the map; null = can never break. */
/** mark -1: a heavy part (steps, terrace, cliff) that belongs to no building: it breaks alone */
export type SolidDef = { mark: number; hp: number; support: boolean } | null
export type Landmarks = { marks: Landmark[]; solids: SolidDef[]; /** for every box: the heavy parts it stands on */ on?: number[][] }

/** State, part of Living (hashed). falls: landmarks that come down soon. */
export type Solids = { hp: number[]; down: boolean[]; falls: { mark: number; t: number; x: number; y: number; z: number }[] }

export const makeSolids = (lm: Landmarks | undefined): Solids => ({ hp: lm ? lm.solids.map(s => s?.hp ?? 0) : [], down: lm ? lm.marks.map(() => false) : [], falls: [] })

const GONE = 10000
/** Take a box out of the world, or put it back. */
function shift(b: Obb, gone: boolean): void {
  if (b.c.y < -500 === gone) return
  const d = gone ? -GONE : GONE
  b.c.y += d
  b.min.y += d
  b.max.y += d
}

/** Before a new round: all buildings stand again. */
export function restoreSolids(w: World): void {
  const lm = w.level.landmarks
  if (!lm) return
  lm.solids.forEach((s, i) => {
    if (s) shift(w.geo.obbs[i]!, false)
  })
}

/** Distance from a point to a box (0 inside). */
export function boxGap(b: Obb, x: number, y: number, z: number): number {
  const dx = x - b.c.x, dy = y - b.c.y, dz = z - b.c.z
  const u = Math.max(0, Math.abs(dx * b.ax.x + dy * b.ax.y + dz * b.ax.z) - b.half.x)
  const v = Math.max(0, Math.abs(dx * b.ay.x + dy * b.ay.y + dz * b.ay.z) - b.half.y)
  const t = Math.max(0, Math.abs(dx * b.az.x + dy * b.az.y + dz * b.az.z) - b.half.z)
  return Math.sqrt(u * u + v * v + t * t)
}

function breakSolid(w: World, i: number, x: number, y: number, z: number): void {
  w.living.solid.hp[i] = 0
  const ob = w.geo.obbs[i]!
  leaveRubble(w, ob.c.x, ob.c.z, Math.min(5, 1 + ob.half.x * ob.half.y * ob.half.z * 0.6))
  shift(ob, true)
  w.events.push({ kind: 'solid', f: -1, x, y, z, a: i })
  const lm = w.level.landmarks!
  if (lm.solids[i]!.mark >= 0 || !lm.on) return
  // what stood on it has lost its feet
  const st = w.living.solid
  for (let j = 0; j < lm.on.length; j++) {
    const feet = lm.on[j]!
    if (feet.length === 0 || st.hp[j]! <= 0 || !feet.includes(i) || feet.some(k => st.hp[k]! > 0)) continue
    const b = w.geo.obbs[j]!
    const bx = b.c.x, by = b.min.y, bz = b.c.z
    breakSolid(w, j, bx, by, bz)
    checkMark(w, lm, lm.solids[j]!.mark, bx, by, bz)
  }
}

// earth breaks stone well, water and air less
const ELEM = [1, 1.15, 0.9, 1.45, 0.9, 1.1]

/** A hit on the buildings at a point. Returns how many boxes broke. */
export function hitSolids(w: World, x: number, y: number, z: number, r: number, dmg: number, elem: number): number {
  const lm = w.level.landmarks
  if (!lm || dmg <= 0) return 0
  const st = w.living.solid
  const d = dmg * (ELEM[elem] ?? 1)
  let broke = 0
  for (let i = 0; i < lm.solids.length; i++) {
    const s = lm.solids[i]
    if (!s || st.hp[i]! <= 0) continue
    const b = w.geo.obbs[i]!
    if (x < b.min.x - r || x > b.max.x + r || y < b.min.y - r || y > b.max.y + r || z < b.min.z - r || z > b.max.z + r) continue
    const g = boxGap(b, x, y, z)
    if (g > r) continue
    st.hp[i] = st.hp[i]! - d * (1 - 0.5 * (g / Math.max(0.01, r)))
    if (st.hp[i]! > 0) {
      if (d > 3) w.events.push({ kind: 'crack', f: -1, x, y, z, a: i })
      continue
    }
    breakSolid(w, i, x, y, z)
    broke++
    checkMark(w, lm, s.mark, x, y, z)
  }
  return broke
}

function checkMark(w: World, lm: Landmarks, m: number, x: number, y: number, z: number): void {
  const st = w.living.solid
  if (m < 0 || st.down[m]) return
  let all = 0
  let up = 0
  for (let i = 0; i < lm.solids.length; i++) {
    const s = lm.solids[i]
    if (!s || s.mark !== m || !s.support) continue
    all++
    if (st.hp[i]! > 0) up++
  }
  // a lantern or a rail is no building: it is gone, and that is all
  if (all < 3 && up === 0 && lm.marks[m]!.above.length === 0 && !lm.marks.some(q => q.above.includes(lm.marks[m]!.name))) st.down[m] = true
  else if (all > 0 && up / all <= lm.marks[m]!.keep) fall(w, m, 6, x, y, z)
}

function fall(w: World, mark: number, t: number, x: number, y: number, z: number): void {
  w.living.solid.down[mark] = true
  w.living.solid.falls.push({ mark, t, x, y, z })
}

/** Once per tick: landmarks that come down. */
export function stepSolids(w: World): void {
  const lm = w.level.landmarks
  if (!lm) return
  const st = w.living.solid
  for (let k = 0; k < st.falls.length; k++) {
    const q = st.falls[k]!
    if (--q.t > 0) continue
    st.falls.splice(k--, 1)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9
    for (let i = 0; i < lm.solids.length; i++) {
      const s = lm.solids[i]
      if (!s || s.mark !== q.mark) continue
      const b = w.geo.obbs[i]!
      const off = b.c.y < -500 ? GONE : 0
      x0 = Math.min(x0, b.min.x)
      x1 = Math.max(x1, b.max.x)
      y0 = Math.min(y0, b.min.y + off)
      y1 = Math.max(y1, b.max.y + off)
      z0 = Math.min(z0, b.min.z)
      z1 = Math.max(z1, b.max.z)
      if (st.hp[i]! > 0) {
        st.hp[i] = 0
        shift(b, true)
      }
    }
    w.events.push({ kind: 'demolish', f: -1, x: q.x, y: q.y, z: q.z, a: q.mark })
    const big = Math.min(1, (x1 - x0 + z1 - z0) / 24)
    if (big > 0.2) w.phys.shake = Math.max(w.phys.shake, 0.4 + 0.6 * big)
    // who stands in or under a big building is hit by the beams and thrown out
    if (big > 0.2) for (const f of w.fighters) {
      if (f.act === ACT.DEAD || f.invuln > 0 || f.pos.x < x0 - 0.5 || f.pos.x > x1 + 0.5 || f.pos.z < z0 - 0.5 || f.pos.z > z1 + 0.5 || f.pos.y > y1 + 1 || f.pos.y < y0 - 3) continue
      const dx = f.pos.x - (x0 + x1) / 2
      const dz = f.pos.z - (z0 + z1) / 2
      const l = Math.sqrt(dx * dx + dz * dz) || 1
      f.hp -= 9
      launchVel(f, (dx / l) * 9, 7, (dz / l) * 9, 26)
      w.events.push({ kind: 'debris_hit', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: 9 })
      if (f.hp <= 0) w.killQueue.push(f.id)
    }
    for (const n of lm.marks[q.mark]!.above) {
      const j = lm.marks.findIndex(m => m.name === n)
      if (j >= 0 && !st.down[j]) fall(w, j, 1, q.x, (y0 + y1) / 2, q.z) // the floors above go with it, nothing hangs in the air
    }
  }
}

const sq = (x: number): number => x * x
/** The middle of every building of a level, once. */
const HOUSES = new WeakMap<object, { m: number; x: number; z: number; r: number }[]>()
function housesOf(w: World): { m: number; x: number; z: number; r: number }[] {
  const lm = w.level.landmarks
  if (!lm) return []
  let list = HOUSES.get(lm)
  if (list) return list
  list = []
  for (let m = 0; m < lm.marks.length; m++) {
    let n = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9
    for (let i = 0; i < lm.solids.length; i++) {
      if (lm.solids[i]?.mark !== m) continue
      const b = w.geo.obbs[i]!
      n++
      x0 = Math.min(x0, b.min.x)
      x1 = Math.max(x1, b.max.x)
      z0 = Math.min(z0, b.min.z)
      z1 = Math.max(z1, b.max.z)
    }
    if (n >= 4) list.push({ m, x: (x0 + x1) / 2, z: (z0 + z1) / 2, r: Math.max(x1 - x0, z1 - z0) / 2 })
  }
  HOUSES.set(lm, list)
  return list
}
/** The nearest building that still stands near a place. */
export function houseNear(w: World, x: number, z: number, far = 30): { x: number; z: number; d: number } | null {
  let best: { x: number; z: number; d: number } | null = null
  for (const h of housesOf(w)) {
    if (w.living.solid.down[h.m]) continue
    const d = Math.max(0, Math.sqrt(sq(h.x - x) + sq(h.z - z)) - h.r * 0.7)
    if (d < far && (best === null || d < best.d)) best = { x: h.x, z: h.z, d }
  }
  return best
}
