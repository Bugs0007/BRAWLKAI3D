// Collision shapes for the sim: one heightfield and a list of oriented boxes
// (static level boxes and element objects). Contacts are found for a capsule
// given as a vertical segment and a radius. Deterministic: plain arithmetic,
// arrays walked in index order.
import { cos, sin } from '../dmath'
import type { V3 } from '../vec'

export type Heightfield = {
  ox: number
  oz: number
  cell: number
  nx: number // cells along x
  nz: number
  h: number[] // (nx + 1) * (nz + 1) vertex heights, row-major in z
}

export type Obb = {
  id: number
  c: V3
  half: V3
  ax: V3
  ay: V3
  az: V3
  min: V3
  max: V3
  /** 'ground' boxes can be walked on; 'ice' surfaces are slippery (Phase 5) */
  surface: 'stone' | 'ice' | 'wood'
  /** set for chunk boxes: the render draws them as instances */
  chunk?: boolean
}

export type Geo = { hf: Heightfield; obbs: Obb[] }

export type Contact = {
  nx: number
  ny: number
  nz: number
  depth: number
  /** contact point on the shape */
  px: number
  py: number
  pz: number
  obb: number // -1 for terrain
}

export type TerrainSample = { h: number; nx: number; ny: number; nz: number }

/** Height and normal of the terrain under (x, z); null outside the field. */
export function terrainAt(hf: Heightfield, x: number, z: number): TerrainSample | null {
  const u = (x - hf.ox) / hf.cell
  const v = (z - hf.oz) / hf.cell
  if (u < 0 || v < 0 || u > hf.nx || v > hf.nz) return null
  let i = Math.floor(u)
  let j = Math.floor(v)
  if (i >= hf.nx) i = hf.nx - 1
  if (j >= hf.nz) j = hf.nz - 1
  const fu = u - i
  const fv = v - j
  const w = hf.nx + 1
  const h00 = hf.h[j * w + i]!
  const h10 = hf.h[j * w + i + 1]!
  const h01 = hf.h[(j + 1) * w + i]!
  const h11 = hf.h[(j + 1) * w + i + 1]!
  let h: number
  let gx: number
  let gz: number
  if (fu + fv <= 1) {
    h = h00 + (h10 - h00) * fu + (h01 - h00) * fv
    gx = (h10 - h00) / hf.cell
    gz = (h01 - h00) / hf.cell
  } else {
    h = h11 + (h01 - h11) * (1 - fu) + (h10 - h11) * (1 - fv)
    gx = (h11 - h01) / hf.cell
    gz = (h11 - h10) / hf.cell
  }
  const l = Math.sqrt(gx * gx + 1 + gz * gz)
  return { h, nx: -gx / l, ny: 1 / l, nz: -gz / l }
}

/** Box from centre, half sizes and yaw / pitch / roll (radians, R = Ry Rx Rz). */
export function makeObb(
  id: number,
  c: V3,
  half: V3,
  yaw = 0,
  pitch = 0,
  roll = 0,
  surface: Obb['surface'] = 'stone',
): Obb {
  const cy = cos(yaw), sy = sin(yaw), cp = cos(pitch), sp = sin(pitch), cr = cos(roll), sr = sin(roll)
  const rot = (x: number, y: number, z: number): V3 => {
    // Rz
    const x1 = cr * x - sr * y
    const y1 = sr * x + cr * y
    const z1 = z
    // Rx
    const y2 = cp * y1 - sp * z1
    const z2 = sp * y1 + cp * z1
    const x2 = x1
    // Ry
    return { x: cy * x2 + sy * z2, y: y2, z: -sy * x2 + cy * z2 }
  }
  const ax = rot(1, 0, 0)
  const ay = rot(0, 1, 0)
  const az = rot(0, 0, 1)
  const ex = Math.abs(ax.x) * half.x + Math.abs(ay.x) * half.y + Math.abs(az.x) * half.z
  const ey = Math.abs(ax.y) * half.x + Math.abs(ay.y) * half.y + Math.abs(az.y) * half.z
  const ez = Math.abs(ax.z) * half.x + Math.abs(ay.z) * half.y + Math.abs(az.z) * half.z
  return {
    id,
    c: { x: c.x, y: c.y, z: c.z },
    half: { x: half.x, y: half.y, z: half.z },
    ax,
    ay,
    az,
    min: { x: c.x - ex, y: c.y - ey, z: c.z - ez },
    max: { x: c.x + ex, y: c.y + ey, z: c.z + ez },
    surface,
  }
}

// ---------- broad phase ----------
// Boxes sorted into 4 m cells by x and z (never by height: buildings break by moving a box straight down, that needs no
// update). A cell also lists the boxes up to SLACK metres outside it, so a query looks at one cell only. The lists are in
// index order: the contacts come out in the same order as a scan of all boxes. Not part of the state, never hashed.
const CELL = 4
const SIDE = 72
const SLACK = 1.05
type Grid = { obbs: Obb[]; n: number; cells: number[][]; at: number[] }
const grids = new WeakMap<Obb[], Grid>()
const cellOf = (v: number): number => {
  const c = Math.floor(v / CELL) + SIDE / 2
  return c < 0 ? 0 : c >= SIDE ? SIDE - 1 : c
}
function drop(g: Grid, i: number): void {
  const o = i * 4
  if (g.at[o] === undefined || g.at[o]! < 0) return
  for (let b = g.at[o + 2]!; b <= g.at[o + 3]!; b++) for (let a = g.at[o]!; a <= g.at[o + 1]!; a++) {
    const l = g.cells[b * SIDE + a]!
    const k = l.indexOf(i)
    if (k >= 0) l.splice(k, 1)
  }
  g.at[o] = -1
}
function insert(g: Grid, i: number): void {
  const b = g.obbs[i]!
  const o = i * 4
  g.at[o] = cellOf(b.min.x - SLACK)
  g.at[o + 1] = cellOf(b.max.x + SLACK)
  g.at[o + 2] = cellOf(b.min.z - SLACK)
  g.at[o + 3] = cellOf(b.max.z + SLACK)
  for (let v = g.at[o + 2]!; v <= g.at[o + 3]!; v++) for (let u = g.at[o]!; u <= g.at[o + 1]!; u++) {
    const l = g.cells[v * SIDE + u]!
    let k = l.length
    while (k > 0 && l[k - 1]! > i) k--
    if (k === l.length) l.push(i)
    else l.splice(k, 0, i)
  }
}
/** Call this after a box got a new place in x or z, a new size, or was replaced by another box. New boxes at the end are found without it. */
export function touchObb(geo: Geo, i: number): void {
  const g = grids.get(geo.obbs)
  if (!g || i >= g.n) return
  drop(g, i)
  insert(g, i)
}
/** Indices of the boxes that can be within SLACK metres of (x, z), in index order. */
export function nearObbs(geo: Geo, x: number, z: number): number[] {
  let g = grids.get(geo.obbs)
  if (!g) {
    g = { obbs: geo.obbs, n: 0, cells: Array.from({ length: SIDE * SIDE }, () => []), at: [] }
    grids.set(geo.obbs, g)
  }
  while (g.n < geo.obbs.length) insert(g, g.n++)
  return g.cells[cellOf(z) * SIDE + cellOf(x)]!
}

const clampAbs = (v: number, h: number) => (v < -h ? -h : v > h ? h : v)

/**
 * Contacts of a vertical capsule segment (x, ya..yb, z) with radius r.
 * Terrain is tested with the bottom sphere only (the field never overhangs).
 */
export function capsuleContacts(geo: Geo, x: number, ya: number, yb: number, z: number, r: number, out: Contact[]): Contact[] {
  out.length = 0
  // terrain: bottom sphere vs the closest point of the nearby triangles (not
  // the infinite plane: a steep pit wall must not block a capsule above its rim)
  terrainContact(geo.hf, x, ya, z, r, out)
  const minx = x - r, maxx = x + r, minz = z - r, maxz = z + r, miny = ya - r, maxy = yb + r
  const obbs = geo.obbs
  const near = r <= SLACK ? nearObbs(geo, x, z) : null
  const count = near ? near.length : obbs.length
  for (let q = 0; q < count; q++) {
    const b = obbs[near ? near[q]! : q]
    if (!b) continue
    if (b.max.x < minx || b.min.x > maxx || b.max.z < minz || b.min.z > maxz || b.max.y < miny || b.min.y > maxy) continue
    // segment endpoints in box space
    const ox = x - b.c.x, oz = z - b.c.z
    const oya = ya - b.c.y, oyb = yb - b.c.y
    const ax = ox * b.ax.x + oya * b.ax.y + oz * b.ax.z
    const ay = ox * b.ay.x + oya * b.ay.y + oz * b.ay.z
    const az = ox * b.az.x + oya * b.az.y + oz * b.az.z
    const bx = ox * b.ax.x + oyb * b.ax.y + oz * b.ax.z
    const by = ox * b.ay.x + oyb * b.ay.y + oz * b.ay.z
    const bz = ox * b.az.x + oyb * b.az.y + oz * b.az.z
    const dx = bx - ax, dy = by - ay, dz = bz - az
    const dd = dx * dx + dy * dy + dz * dz
    // alternating projection between the segment and the box (both convex)
    let s = 0.5
    let qx = 0, qy = 0, qz = 0, px = 0, py = 0, pz = 0
    for (let k = 0; k < 6; k++) {
      px = ax + dx * s
      py = ay + dy * s
      pz = az + dz * s
      qx = clampAbs(px, b.half.x)
      qy = clampAbs(py, b.half.y)
      qz = clampAbs(pz, b.half.z)
      if (dd < 1e-12) break
      let ns = ((qx - ax) * dx + (qy - ay) * dy + (qz - az) * dz) / dd
      ns = ns < 0 ? 0 : ns > 1 ? 1 : ns
      if (ns === s) break
      s = ns
    }
    px = ax + dx * s
    py = ay + dy * s
    pz = az + dz * s
    qx = clampAbs(px, b.half.x)
    qy = clampAbs(py, b.half.y)
    qz = clampAbs(pz, b.half.z)
    const ex = px - qx, ey = py - qy, ez = pz - qz
    const dist2 = ex * ex + ey * ey + ez * ez
    let lnx: number, lny: number, lnz: number, depth: number
    if (dist2 > 1e-12) {
      if (dist2 >= r * r) continue
      const dist = Math.sqrt(dist2)
      lnx = ex / dist
      lny = ey / dist
      lnz = ez / dist
      depth = r - dist
    } else {
      // segment point inside the box: push out along the axis of least depth
      const pxd = b.half.x - Math.abs(px), pyd = b.half.y - Math.abs(py), pzd = b.half.z - Math.abs(pz)
      lnx = 0
      lny = 0
      lnz = 0
      if (pxd <= pyd && pxd <= pzd) {
        lnx = px < 0 ? -1 : 1
        depth = pxd + r
      } else if (pyd <= pzd) {
        lny = py < 0 ? -1 : 1
        depth = pyd + r
      } else {
        lnz = pz < 0 ? -1 : 1
        depth = pzd + r
      }
    }
    out.push({
      nx: b.ax.x * lnx + b.ay.x * lny + b.az.x * lnz,
      ny: b.ax.y * lnx + b.ay.y * lny + b.az.y * lnz,
      nz: b.ax.z * lnx + b.ay.z * lny + b.az.z * lnz,
      depth,
      px: b.c.x + b.ax.x * qx + b.ay.x * qy + b.az.x * qz,
      py: b.c.y + b.ax.y * qx + b.ay.y * qy + b.az.y * qz,
      pz: b.c.z + b.ax.z * qx + b.ay.z * qy + b.az.z * qz,
      obb: b.id,
    })
  }
  return out
}

/** Ray against terrain and boxes; returns hit distance or -1. For probes and bots. */
export function raycast(geo: Geo, o: V3, d: V3, maxDist: number): number {
  let best = -1
  const obbs = geo.obbs
  for (let i = 0; i < obbs.length; i++) {
    const b = obbs[i]!
    const rx = o.x - b.c.x, ry = o.y - b.c.y, rz = o.z - b.c.z
    let t0 = 0, t1 = maxDist
    let miss = false
    const axes = [b.ax, b.ay, b.az]
    const halves = [b.half.x, b.half.y, b.half.z]
    for (let k = 0; k < 3; k++) {
      const a = axes[k]!
      const e = a.x * rx + a.y * ry + a.z * rz
      const f = a.x * d.x + a.y * d.y + a.z * d.z
      const h = halves[k]!
      if (Math.abs(f) < 1e-12) {
        if (e < -h || e > h) {
          miss = true
          break
        }
      } else {
        let ta = (-h - e) / f
        let tb = (h - e) / f
        if (ta > tb) {
          const tmp = ta
          ta = tb
          tb = tmp
        }
        if (ta > t0) t0 = ta
        if (tb < t1) t1 = tb
        if (t0 > t1) {
          miss = true
          break
        }
      }
    }
    if (!miss && (best < 0 || t0 < best)) best = t0
  }
  // terrain: march in 0.25 m steps, then bisect
  const step = 0.25
  let prevT = 0
  const lim = best >= 0 ? best : maxDist
  for (let t = step; t <= lim + 1e-9; t += step) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t
    const s = terrainAt(geo.hf, x, z)
    if (s && y <= s.h) {
      let lo = prevT, hi = t
      for (let k = 0; k < 12; k++) {
        const m = (lo + hi) * 0.5
        const sm = terrainAt(geo.hf, o.x + d.x * m, o.z + d.z * m)
        if (sm && o.y + d.y * m <= sm.h) hi = m
        else lo = m
      }
      return hi
    }
    prevT = t
  }
  return best
}

// ---------- sphere vs heightfield triangles ----------
const TRI = { x: 0, y: 0, z: 0 }

/** Closest point on triangle abc to p (Ericson, Real-Time Collision Detection 5.1.5). Result in TRI. */
function closestOnTri(
  px: number, py: number, pz: number,
  ax: number, ay: number, az: number,
  bx: number, by: number, bz: number,
  cx: number, cy: number, cz: number,
): void {
  const abx = bx - ax, aby = by - ay, abz = bz - az
  const acx = cx - ax, acy = cy - ay, acz = cz - az
  const apx = px - ax, apy = py - ay, apz = pz - az
  const d1 = abx * apx + aby * apy + abz * apz
  const d2 = acx * apx + acy * apy + acz * apz
  if (d1 <= 0 && d2 <= 0) return set(ax, ay, az)
  const bpx = px - bx, bpy = py - by, bpz = pz - bz
  const d3 = abx * bpx + aby * bpy + abz * bpz
  const d4 = acx * bpx + acy * bpy + acz * bpz
  if (d3 >= 0 && d4 <= d3) return set(bx, by, bz)
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3)
    return set(ax + abx * v, ay + aby * v, az + abz * v)
  }
  const cpx = px - cx, cpy = py - cy, cpz = pz - cz
  const d5 = abx * cpx + aby * cpy + abz * cpz
  const d6 = acx * cpx + acy * cpy + acz * cpz
  if (d6 >= 0 && d5 <= d6) return set(cx, cy, cz)
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6)
    return set(ax + acx * w, ay + acy * w, az + acz * w)
  }
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return set(bx + (cx - bx) * w, by + (cy - by) * w, bz + (cz - bz) * w)
  }
  const den = 1 / (va + vb + vc)
  const v = vb * den
  const w = vc * den
  return set(ax + abx * v + acx * w, ay + aby * v + acy * w, az + abz * v + acz * w)
}

function set(x: number, y: number, z: number): void {
  TRI.x = x
  TRI.y = y
  TRI.z = z
}

/** Deepest sphere contact with the heightfield triangles around (x, z); pushed to out. */
function terrainContact(hf: Heightfield, x: number, y: number, z: number, r: number, out: Contact[]): void {
  const u0 = Math.floor((x - r - hf.ox) / hf.cell)
  const u1 = Math.floor((x + r - hf.ox) / hf.cell)
  const v0 = Math.floor((z - r - hf.oz) / hf.cell)
  const v1 = Math.floor((z + r - hf.oz) / hf.cell)
  const w = hf.nx + 1
  let best = -1
  let bx = 0, by = 0, bz = 0, bd2 = 0
  for (let j = Math.max(0, v0); j <= Math.min(hf.nz - 1, v1); j++) {
    for (let i = Math.max(0, u0); i <= Math.min(hf.nx - 1, u1); i++) {
      const x0 = hf.ox + i * hf.cell, x1 = x0 + hf.cell
      const z0 = hf.oz + j * hf.cell, z1 = z0 + hf.cell
      const h00 = hf.h[j * w + i]!, h10 = hf.h[j * w + i + 1]!
      const h01 = hf.h[(j + 1) * w + i]!, h11 = hf.h[(j + 1) * w + i + 1]!
      for (let k = 0; k < 2; k++) {
        if (k === 0) closestOnTri(x, y, z, x0, h00, z0, x1, h10, z0, x0, h01, z1)
        else closestOnTri(x, y, z, x1, h11, z1, x0, h01, z1, x1, h10, z0)
        const dx = x - TRI.x, dy = y - TRI.y, dz = z - TRI.z
        const d2 = dx * dx + dy * dy + dz * dz
        if (d2 >= r * r) continue
        // a point below the surface (centre under the triangle) counts as deepest
        const below = dy < 0
        const score = below ? -1 - d2 : d2
        if (best < 0 || score < bd2) {
          best = 1
          bd2 = score
          bx = TRI.x
          by = TRI.y
          bz = TRI.z
        }
      }
    }
  }
  if (best < 0) {
    // centre below the terrain and farther than r from it: fall back to the surface under it
    const t = terrainAt(hf, x, z)
    if (t && y < t.h) out.push({ nx: t.nx, ny: t.ny, nz: t.nz, depth: r + (t.h - y) * t.ny, px: x, py: t.h, pz: z, obb: -1 })
    return
  }
  const dx = x - bx, dy = y - by, dz = z - bz
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
  const t = terrainAt(hf, x, z)
  let nx: number, ny: number, nz: number
  if (d < 1e-9 || dy < 0) {
    // touching or under the surface: use the face normal under the centre
    nx = t ? t.nx : 0
    ny = t ? t.ny : 1
    nz = t ? t.nz : 0
  } else {
    nx = dx / d
    ny = dy / d
    nz = dz / d
  }
  const depth = dy < 0 && t ? r + (t.h - y) * t.ny : r - d
  out.push({ nx, ny, nz, depth, px: bx, py: by, pz: bz, obb: -1 })
}
