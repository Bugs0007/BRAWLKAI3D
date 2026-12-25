// Destructible structures: axis-aligned chunks with HP and material, hierarchical
// fracture (big -> 8 smaller -> debris), a support graph, falling groups, debris
// bodies. Deterministic: fixed iteration order, seeded rng only, no wall clock.
import { makeObb, terrainAt, capsuleContacts, touchObb, type Contact } from './geom'
import { LIMITS, type Chunk, type Debris, type Group } from './phys'
import { MAT, matIndex, type MaterialId } from './materials'
import { next } from '../rng'
import { cos, sin } from '../dmath'
import type { World } from '../world'

const G = 9.81
const DT = 1 / 60
const evt = (w: World, kind: Parameters<typeof w.events.push>[0]['kind'], x: number, y: number, z: number, a = 0): void => {
  w.events.push({ kind, f: -1, x, y, z, a })
}
const SURF = ['stone', 'stone', 'wood', 'stone', 'ice', 'stone', 'stone', 'stone'] as const

// --- obb slots ---------------------------------------------------------------
function placeObb(w: World, c: Chunk): number {
  const idx = w.phys.freeObb.pop() ?? w.geo.obbs.length
  const b = makeObb(idx, { x: c.x, y: c.y, z: c.z }, { x: c.hx, y: c.hy, z: c.hz }, 0, 0, 0, SURF[c.mat] ?? 'stone')
  b.chunk = true
  w.geo.obbs[idx] = b
  touchObb(w.geo, idx)
  return idx
}
function moveObb(w: World, c: Chunk): void {
  const b = w.geo.obbs[c.obb]!
  b.c.x = c.x
  b.c.y = c.y
  b.c.z = c.z
  b.min.x = c.x - c.hx
  b.min.y = c.y - c.hy
  b.min.z = c.z - c.hz
  b.max.x = c.x + c.hx
  b.max.y = c.y + c.hy
  b.max.z = c.z + c.hz
}
function freeObbSlot(w: World, c: Chunk): void {
  const b = w.geo.obbs[c.obb]!
  const d = -10000 - b.c.y
  b.c.y += d
  b.min.y += d
  b.max.y += d
  w.phys.freeObb.push(c.obb)
  c.obb = -1
}

// --- creation -----------------------------------------------------------------
const hpOf = (mat: number, hx: number, hy: number, hz: number): number => MAT[mat]!.hp * 8 * hx * hy * hz

function addChunk(w: World, c: Omit<Chunk, 'obb' | 'alive'>): number {
  const p = w.phys
  const ch: Chunk = { ...c, obb: -1, alive: true }
  ch.obb = placeObb(w, ch)
  let i = p.freeChunk.pop() ?? -1
  if (i < 0) {
    i = p.chunks.length
    p.chunks.push(ch)
  } else p.chunks[i] = ch
  p.live += 1
  const st = p.structs[c.struct]
  if (st) st.chunks.push(i)
  return i
}

export function newStruct(w: World, name: string): number {
  const id = w.phys.structs.length
  w.phys.structs.push({ id, name, dirty: false, chunks: [], vol: 0 })
  return id
}

/** Add a box of material in a structure; it is cut into chunks of at most 4 leaf sizes. Returns chunk count. */
export function addBox(w: World, st: number, mat: MaterialId, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, fixed = false): number {
  const mi = matIndex(mat)
  // in a world that is k times larger a wall has the same number of pieces and falls after the same number of blows
  const large = w.level.k ?? 1
  const start = MAT[mi]!.leaf * 4 * large
  const nx = Math.max(1, Math.round((2 * hx) / start))
  const ny = Math.max(1, Math.round((2 * hy) / start))
  const nz = Math.max(1, Math.round((2 * hz) / start))
  const sx = hx / nx
  const sy = hy / ny
  const sz = hz / nz
  let n = 0
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const x = cx - hx + sx * (2 * i + 1)
        const y = cy - hy + sy * (2 * j + 1)
        const z = cz - hz + sz * (2 * k + 1)
        const hp = hpOf(mi, sx, sy, sz) / (large * large * large)
        const ground = terrainAt(w.geo.hf, x, z)?.h ?? -1e9
        const anchored = fixed || y - sy <= ground + 0.06
        w.phys.structs[st]!.vol += 8 * sx * sy * sz
        addChunk(w, { mat: mi, x, y, z, hx: sx, hy: sy, hz: sz, hp, maxHp: hp, struct: st, anchored, burn: 0 })
        n++
      }
  return n
}

// --- fracture ------------------------------------------------------------------
const longest = (c: Chunk): number => 2 * Math.max(c.hx, c.hy, c.hz)
export const isLeaf = (c: Chunk): boolean => longest(c) <= MAT[c.mat]!.leaf * 1.01

function markDirty(w: World, st: number): void {
  const s = w.phys.structs[st]
  if (s && !s.dirty) {
    s.dirty = true
    w.phys.checkQueue.push(st)
  }
}

/** A falling chunk that breaks or splits must leave its group (its slot can be reused at once). */
function leaveGroup(p: World['phys'], i: number): Group | null {
  if (p.chunks[i]!.struct >= 0) return null
  for (const g of p.groups) {
    const k = g.chunks.indexOf(i)
    if (k >= 0) {
      g.chunks.splice(k, 1)
      return g
    }
  }
  return null
}

/** Split a chunk into up to 8 smaller ones (keeps its damage ratio). Returns false if it is a leaf or the pool is full. */
export function fracture(w: World, i: number): boolean {
  const p = w.phys
  const c = p.chunks[i]!
  if (!c.alive || isLeaf(c)) return false
  const leaf = MAT[c.mat]!.leaf * 1.01
  const sx = 2 * c.hx > leaf ? 2 : 1
  const sy = 2 * c.hy > leaf ? 2 : 1
  const sz = 2 * c.hz > leaf ? 2 : 1
  const n = sx * sy * sz
  if (p.live - 1 + n > LIMITS.chunks) return false
  const ratio = c.hp / c.maxHp
  const px = c.x, py = c.y, pz = c.z, hx = c.hx / sx, hy = c.hy / sy, hz = c.hz / sz
  const bottom = c.y - c.hy
  const anchored = c.anchored
  const st = c.struct, mat = c.mat, burn = c.burn
  const g = leaveGroup(p, i)
  freeObbSlot(w, c)
  c.alive = false
  p.live -= 1
  p.freeChunk.push(i)
  const s = p.structs[st]
  if (s) s.chunks.splice(s.chunks.indexOf(i), 1)
  for (let a = 0; a < sx; a++)
    for (let b = 0; b < sy; b++)
      for (let d = 0; d < sz; d++) {
        const x = px - c.hx + hx * (2 * a + 1)
        const y = py - c.hy + hy * (2 * b + 1)
        const z = pz - c.hz + hz * (2 * d + 1)
        const maxHp = hpOf(mat, hx, hy, hz) / ((w.level.k ?? 1) * (w.level.k ?? 1) * (w.level.k ?? 1))
        const id = addChunk(w, { mat, x, y, z, hx, hy, hz, hp: maxHp * ratio, maxHp, struct: st, anchored: anchored && y - hy <= bottom + 1e-6, burn })
        if (g) g.chunks.push(id) // the pieces keep falling
      }
  markDirty(w, st)
  return true
}

// --- debris ----------------------------------------------------------------------
export function spawnDebris(w: World, x: number, y: number, z: number, mat: number, r: number, vx: number, vy: number, vz: number): void {
  const p = w.phys
  const d: Debris = { x, y, z, vx, vy, vz, r, mat, sleep: 0, cd: 0, born: w.tick, alive: true }
  if (p.debris.length < LIMITS.debris) p.debris.push(d)
  else {
    p.debris[p.debrisHead] = d
    p.debrisHead = (p.debrisHead + 1) % LIMITS.debris
  }
}

/** Remove a chunk and throw debris. vx, vz = base velocity of the break (m/s). */
export function breakChunk(w: World, i: number, vx: number, vy: number, vz: number): void {
  const p = w.phys
  const c = p.chunks[i]!
  if (!c.alive) return
  const m = MAT[c.mat]!
  const vol = 8 * c.hx * c.hy * c.hz
  const n = Math.min(4, Math.max(1, Math.round(vol / (m.leaf * m.leaf * m.leaf) * 2)))
  const r = Math.min(0.3, Math.max(0.08, m.leaf * 0.3))
  const x = c.x, y = c.y, z = c.z, st = c.struct, mat = c.mat
  leaveGroup(p, i)
  freeObbSlot(w, c)
  c.alive = false
  p.live -= 1
  p.freeChunk.push(i)
  const s = p.structs[st]
  if (s) s.chunks.splice(s.chunks.indexOf(i), 1)
  for (let k = 0; k < n; k++) {
    const a = next(w.rng) * 6.2831853
    const sp = 1 + next(w.rng) * 3
    spawnDebris(w, x + (next(w.rng) - 0.5) * c.hx, y + (next(w.rng) - 0.3) * c.hy, z + (next(w.rng) - 0.5) * c.hz, mat, r, vx * 0.5 + cos(a) * sp, vy * 0.3 + 1 + next(w.rng) * 3, vz * 0.5 + sin(a) * sp)
  }
  evt(w, 'shatter', x, y, z, mat)
  markDirty(w, st)
}

// --- energy into chunks -----------------------------------------------------------
const boxDist = (c: Chunk, x: number, y: number, z: number): number => {
  const dx = Math.max(Math.abs(x - c.x) - c.hx, 0)
  const dy = Math.max(Math.abs(y - c.y) - c.hy, 0)
  const dz = Math.max(Math.abs(z - c.z) - c.hz, 0)
  return Math.sqrt(dx * dx + dy * dy + dz * dz)
}
export type Absorb = { absorbed: number; broke: number; hit: number }

/**
 * Spend `energy` (J) on the chunks near (x, y, z), nearest first. A big chunk that gets
 * at least its fracture energy splits (cost 10% of it); a leaf takes damage and breaks
 * at 0 HP. Returns the energy absorbed and the number of chunks that broke.
 * dirx, dirz: horizontal direction of the blow, for the debris throw.
 */
export function damageChunks(w: World, x: number, y: number, z: number, radius: number, energy: number, dirx: number, dirz: number, speed: number): Absorb {
  const p = w.phys
  let remaining = energy
  let absorbed = 0
  let broke = 0
  let hit = 0
  for (let it = 0; it < 96 && remaining > 1; it++) {
    let best = -1
    let bd = radius
    for (let i = 0; i < p.chunks.length; i++) {
      const c = p.chunks[i]!
      if (!c.alive) continue
      if (Math.abs(c.x - x) > radius + c.hx || Math.abs(c.z - z) > radius + c.hz || Math.abs(c.y - y) > radius + c.hy) continue
      // a leaf counts when its centre is inside the patch; a big chunk when the patch touches it (so it can split)
      const d = isLeaf(c) ? Math.sqrt((c.x - x) * (c.x - x) + (c.y - y) * (c.y - y) + (c.z - z) * (c.z - z)) : boxDist(c, x, y, z)
      if (d < bd - 1e-9) {
        bd = d
        best = i
      }
    }
    if (best < 0) break
    const c = p.chunks[best]!
    const m = MAT[c.mat]!
    const ft = c.maxHp * m.fracture
    if (!isLeaf(c) && remaining >= ft) {
      const cost = ft * 0.1
      if (fracture(w, best)) {
        remaining -= cost
        absorbed += cost
        continue
      }
    }
    const d = Math.min(remaining, c.hp)
    c.hp -= d
    remaining -= d
    absorbed += d
    hit++
    if (c.hp <= 1e-6) {
      breakChunk(w, best, dirx * speed, 0, dirz * speed)
      broke++
    } else break
  }
  return { absorbed, broke, hit }
}

// --- support graph and falling groups ------------------------------------------------
const EPS = 0.04
const STAND = 0.68 // part of a building's volume that must be left, else it collapses
function touching(a: Chunk, b: Chunk): boolean {
  return Math.abs(a.x - b.x) <= a.hx + b.hx + EPS && Math.abs(a.y - b.y) <= a.hy + b.hy + EPS && Math.abs(a.z - b.z) <= a.hz + b.hz + EPS
}

/** Find chunks of structure `sid` that no anchored chunk can reach. They become a falling group. Returns chunks visited. */
function checkSupport(w: World, sid: number): number {
  const p = w.phys
  const s = p.structs[sid]!
  s.dirty = false
  const ids = s.chunks.filter(i => p.chunks[i]!.alive).sort((a, b) => a - b)
  // a building that lost a third of its body gives up: only its footing still holds, the rest comes down
  let vol = 0
  for (const i of ids) vol += 8 * p.chunks[i]!.hx * p.chunks[i]!.hy * p.chunks[i]!.hz
  if (s.vol > 8 && vol < s.vol * STAND) for (const i of ids) {
    const c = p.chunks[i]!
    if (c.anchored && c.hy * 2 > 0.5) c.anchored = false
    if (c.anchored && c.y + c.hy > (terrainAt(w.geo.hf, c.x, c.z)?.h ?? 0) + 0.6) c.anchored = false
  }
  // grid of 1 m cells for neighbour lookup
  const cell = new Map<number, number[]>()
  const key = (x: number, y: number, z: number): number => (Math.floor(x) + 512) * 1048576 + (Math.floor(y) + 512) * 1024 + (Math.floor(z) + 512)
  for (const i of ids) {
    const c = p.chunks[i]!
    for (let x = Math.floor(c.x - c.hx - EPS); x <= Math.floor(c.x + c.hx + EPS); x++)
      for (let y = Math.floor(c.y - c.hy - EPS); y <= Math.floor(c.y + c.hy + EPS); y++)
        for (let z = Math.floor(c.z - c.hz - EPS); z <= Math.floor(c.z + c.hz + EPS); z++) {
          const k = key(x, y, z)
          const l = cell.get(k)
          if (l) l.push(i)
          else cell.set(k, [i])
        }
  }
  const seen = new Set<number>()
  const stack: number[] = []
  for (const i of ids) if (p.chunks[i]!.anchored) {
    seen.add(i)
    stack.push(i)
  }
  while (stack.length > 0) {
    const i = stack.pop()!
    const c = p.chunks[i]!
    for (let x = Math.floor(c.x - c.hx - EPS); x <= Math.floor(c.x + c.hx + EPS); x++)
      for (let y = Math.floor(c.y - c.hy - EPS); y <= Math.floor(c.y + c.hy + EPS); y++)
        for (let z = Math.floor(c.z - c.hz - EPS); z <= Math.floor(c.z + c.hz + EPS); z++) {
          const l = cell.get(key(x, y, z))
          if (!l) continue
          for (const j of l) {
            if (seen.has(j)) continue
            if (touching(c, p.chunks[j]!)) {
              seen.add(j)
              stack.push(j)
            }
          }
        }
  }
  const loose = ids.filter(i => !seen.has(i))
  if (loose.length > 0) {
    // split the loose chunks into connected groups, in index order
    const left = new Set(loose)
    for (const i0 of loose) {
      if (!left.has(i0)) continue
      const members: number[] = []
      const st2 = [i0]
      left.delete(i0)
      while (st2.length > 0) {
        const i = st2.pop()!
        members.push(i)
        const c = p.chunks[i]!
        for (const j of loose) if (left.has(j) && touching(c, p.chunks[j]!)) {
          left.delete(j)
          st2.push(j)
        }
      }
      members.sort((a, b) => a - b)
      p.groups.push({ id: p.nextGroup++, chunks: members, vy: 0, born: w.tick })
      for (const i of members) {
        const s2 = p.structs[p.chunks[i]!.struct]
        if (s2) s2.chunks.splice(s2.chunks.indexOf(i), 1)
        p.chunks[i]!.struct = -1
      }
    }
  }
  return ids.length
}

function landGroup(w: World, gi: number, vy: number): void {
  const p = w.phys
  const g = p.groups[gi]!
  let mass = 0
  let cx = 0
  let cz = 0
  let cy = 1e9
  for (const i of g.chunks) {
    const c = p.chunks[i]!
    mass += MAT[c.mat]!.density * 8 * c.hx * c.hy * c.hz
    cx += c.x
    cz += c.z
    cy = Math.min(cy, c.y - c.hy)
  }
  cx /= g.chunks.length
  cz /= g.chunks.length
  const energy = 0.5 * mass * vy * vy
  // damage to fighters under or near the pile
  for (const f of w.fighters) {
    if (f.act === 6) continue
    let near = false
    for (const i of g.chunks) {
      const c = p.chunks[i]!
      if (Math.abs(f.pos.x - c.x) <= c.hx + 0.8 && Math.abs(f.pos.z - c.z) <= c.hz + 0.8 && f.pos.y + 1.8 >= c.y - c.hy - 0.3 && f.pos.y <= c.y + c.hy + 1.0) {
        near = true
        break
      }
    }
    if (!near) continue
    const dmg = Math.min(40, 4 + energy / 60000)
    f.hp -= dmg
    f.vel.y = Math.max(f.vel.y, 3)
    f.stagger = Math.max(f.stagger, 30)
    w.events.push({ kind: 'debris_hit', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: dmg })
    if (f.hp <= 0) w.killQueue.push(f.id)
  }
  const n = g.chunks.length
  for (const i of [...g.chunks]) {
    const c = p.chunks[i]!
    c.struct = -1
    breakChunk(w, i, 0, 2, 0)
  }
  evt(w, 'collapse', cx, cy, cz, n)
  p.shake = Math.max(p.shake, Math.min(1, energy / 400000))
  p.groups.splice(gi, 1)
}

function stepGroups(w: World): void {
  const p = w.phys
  for (let gi = 0; gi < p.groups.length; gi++) {
    const g = p.groups[gi]!
    if (g.chunks.length === 0) {
      p.groups.splice(gi, 1)
      gi--
      continue
    }
    g.vy = Math.max(-25, g.vy - G * DT)
    const dy = g.vy * DT
    let land = false
    const members = new Set(g.chunks)
    for (const i of g.chunks) {
      const c = p.chunks[i]!
      c.y += dy
      moveObb(w, c)
    }
    for (const i of g.chunks) {
      const c = p.chunks[i]!
      const ground = terrainAt(w.geo.hf, c.x, c.z)?.h ?? -1e9
      if (c.y - c.hy <= ground + 0.01) land = true
      if (land) break
      for (let j = 0; j < p.chunks.length && !land; j++) {
        const o = p.chunks[j]!
        if (!o.alive || members.has(j) || o.struct < 0 && !o.anchored) continue
        if (Math.abs(c.x - o.x) < c.hx + o.hx - 0.02 && Math.abs(c.z - o.z) < c.hz + o.hz - 0.02 && Math.abs(c.y - o.y) < c.hy + o.hy - 0.02) land = true
      }
    }
    if (land) {
      landGroup(w, gi, -g.vy)
      gi--
    }
  }
}

// --- debris -----------------------------------------------------------------------------
const out: Contact[] = []
function stepDebris(w: World): void {
  const p = w.phys
  for (let i = 0; i < p.debris.length; i++) {
    const d = p.debris[i]!
    if (!d.alive) continue
    if (d.cd > 0) d.cd -= 1
    if (d.sleep >= 45) {
      // asleep: wake when the floor under it is gone
      if ((w.tick + i) % 20 === 0) {
        capsuleContacts(w.geo, d.x, d.y - 0.06, d.y - 0.06, d.z, d.r, out)
        const t = terrainAt(w.geo.hf, d.x, d.z)
        const onGround = t !== null && d.y - d.r <= t.h + 0.06
        if (out.length === 0 && !onGround) d.sleep = 0
      }
      continue
    }
    d.vy -= G * DT
    d.vx *= 0.998
    d.vz *= 0.998
    d.x += d.vx * DT
    d.y += d.vy * DT
    d.z += d.vz * DT
    let touch = false
    const t = terrainAt(w.geo.hf, d.x, d.z)
    if (t && d.y - d.r < t.h) {
      d.y = t.h + d.r
      if (d.vy < 0) d.vy = -d.vy * 0.35
      d.vx *= 0.8
      d.vz *= 0.8
      touch = true
    }
    capsuleContacts(w.geo, d.x, d.y, d.y, d.z, d.r, out)
    for (let k = 0; k < out.length; k++) {
      const c = out[k]!
      d.x += c.nx * c.depth
      d.y += c.ny * c.depth
      d.z += c.nz * c.depth
      const vn = d.vx * c.nx + d.vy * c.ny + d.vz * c.nz
      if (vn < 0) {
        d.vx -= 1.35 * vn * c.nx
        d.vy -= 1.35 * vn * c.ny
        d.vz -= 1.35 * vn * c.nz
        d.vx *= 0.9
        d.vz *= 0.9
      }
      touch = true
    }
    if (d.y < -60) d.alive = false
    const sp2 = d.vx * d.vx + d.vy * d.vy + d.vz * d.vz
    if (touch && sp2 < 0.2) d.sleep += 1
    else d.sleep = 0
    // hits a fighter
    if (sp2 > 25 && d.cd === 0) {
      for (const f of w.fighters) {
        if (f.act === 6) continue
        const dx = f.pos.x - d.x
        const dz = f.pos.z - d.z
        if (dx * dx + dz * dz > (d.r + 0.4) * (d.r + 0.4) || d.y < f.pos.y - d.r || d.y > f.pos.y + 1.8 + d.r) continue
        const sp = Math.sqrt(sp2)
        const dmg = Math.min(5, 0.8 + sp * 0.2)
        f.hp -= dmg
        f.vel.x += d.vx * 0.05
        f.vel.z += d.vz * 0.05
        d.vx *= -0.3
        d.vz *= -0.3
        d.cd = 20
        w.events.push({ kind: 'debris_hit', f: f.id, x: d.x, y: d.y, z: d.z, a: dmg })
        if (f.hp <= 0) w.killQueue.push(f.id)
        break
      }
    }
  }
}

// --- elements, fire -----------------------------------------------------------------
const JOULES_PER_DMG = 750
/**
 * An element attack at a point (docs/specs/element-rules.md): damage becomes energy.
 * Earth hits harder on stone-like material, fire ignites wood and melts ice, water and air are weak.
 * elem: 0 none, 1 fire, 2 water, 3 earth, 4 air, 5 lightning.
 */
export function worldHit(w: World, x: number, y: number, z: number, r: number, dmg: number, elem: number, dirx: number, dirz: number): Absorb {
  const p = w.phys
  let e = dmg * JOULES_PER_DMG * (elem === 4 || elem === 2 ? 0.5 : elem === 1 ? 0.6 : 1)
  const stoneLike = elem === 3
  if (stoneLike) e *= 1.5
  const res = damageChunks(w, x, y, z, Math.max(0.5, r), e, dirx, dirz, Math.min(15, 3 + dmg * 0.35))
  if (elem === 1) {
    for (let i = 0; i < p.chunks.length; i++) {
      const c = p.chunks[i]!
      if (!c.alive || boxDist(c, x, y, z) > r) continue
      const m = MAT[c.mat]!
      if (m.flammable && c.burn === 0) c.burn = 1
      else if (m.meltable) breakChunk(w, i, dirx, 0, dirz) // fire melts ice at once
    }
  }
  return res
}

const FIRE_T = 192 // 3.2 s of burning breaks a wood chunk
function stepBurn(w: World): void {
  const p = w.phys
  const fires = w.living.fires
  // fires ignite flammable chunks near them (checked every 8 ticks per fire)
  for (let k = 0; k < fires.length; k++) {
    if ((w.tick + k) % 8 !== 0) continue
    const fr = fires[k]!
    for (let i = 0; i < p.chunks.length; i++) {
      const c = p.chunks[i]!
      if (!c.alive || c.burn > 0 || !MAT[c.mat]!.flammable) continue
      if (Math.abs(c.x - fr.x) > c.hx + 1.2 || Math.abs(c.z - fr.z) > c.hz + 1.2 || fr.y > c.y + c.hy + 1) continue
      if (boxDist(c, fr.x, fr.y, fr.z) <= 1.2) c.burn = 1
    }
  }
  for (let i = 0; i < p.chunks.length; i++) {
    const c = p.chunks[i]!
    if (!c.alive || c.burn === 0) continue
    c.burn += 1
    if (c.burn % 45 === 0 && fires.length < 60) fires.push({ x: c.x, y: c.y - c.hy + 0.2, z: c.z, t: 210, spread: 24 })
    if (c.burn >= FIRE_T) breakChunk(w, i, 0, 1, 0)
  }
}

// --- per tick ---------------------------------------------------------------------------
export function stepPhys(w: World): void {
  const p = w.phys
  if (p.shake > 0) p.shake = Math.max(0, p.shake - 0.02)
  let budget = LIMITS.checkBudget
  while (p.checkQueue.length > 0 && budget > 0) {
    const sid = p.checkQueue.shift()!
    budget -= checkSupport(w, sid)
  }
  stepBurn(w)
  stepGroups(w)
  stepDebris(w)
}
