// Living level: map hazards, explosive props, breakable walls, spreading fire,
// craters and element objects (stone and ice walls, pillars, frost pool, ward).
// Pure and deterministic (seeded rng, tick-derived timers). Destruction here is
// sim state; the render layer adds debris as visuals only (docs/DECISIONS.md).
import { cos, sin } from '../dmath'
import { next } from '../rng'
import { makeObb, type Obb } from '../physics/geom'
import { ACT } from '../fighter'
import type { World } from '../world'

export type Box = { x: number; y: number; z: number; hx: number; hy: number; hz: number }

/** Map hazards, as data. Times in seconds, speeds in m/s. */
export type Hazard =
  | { kind: 'crusher' | 'laser' | 'fissure'; name: string; box: Box; on: number; off: number; warn: number; phase: number; dmg: number; kb: number; up: number }
  | { kind: 'belt'; name: string; box: Box; vx: number; vz: number }
  | { kind: 'lowgrav'; name: string; box: Box; mul: number; on?: number; off?: number; phase?: number }
  | { kind: 'water'; name: string; box: Box }
  | { kind: 'mover'; name: string; obb: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number; speed: number; pause: number; dmg?: number; kb?: number; phase?: number }
  | { kind: 'cannon'; name: string; x: number; y: number; z: number; yaw: number; pitch: number; every: number; phase: number; dmg: number }

export type PropKind = 'barrel' | 'tnt' | 'crate'
export type LevelLiving = {
  hazards: Hazard[]
  props: { x: number; y: number; z: number; kind: PropKind }[]
  walls: { obb: number; hp: number; flammable: boolean }[]
}
export const NO_LIVING: LevelLiving = { hazards: [], props: [], walls: [] }

export type WallState = { hp: number; burn: number; dead: boolean }
export type PropState = { x: number; y: number; z: number; kind: number; hp: number; fuse: number }
/** kind: 0 stone wall, 1 stone pillar, 2 ice wall, 3 frost pool, 4 ward, 5 steam */
export type Obj = { kind: number; obb: number; x: number; y: number; z: number; r: number; hp: number; born: number; life: number; owner: number }
export type Fire = { x: number; y: number; z: number; t: number; spread: number }
export type Living = { walls: WallState[]; props: PropState[]; objs: Obj[]; fires: Fire[]; craters: number[]; staticObbs: number }

export const OBJ = { STONE_WALL: 0, PILLAR: 1, ICE_WALL: 2, FROST_POOL: 3, WARD: 4, STEAM: 5 } as const
const PROP_KIND = { barrel: 0, tnt: 1, crate: 2 } as const
const PROP_HP = [30, 20, 40]
const MAX_FIRES = 60

const sq = (x: number): number => x * x
const T = (s: number): number => Math.max(1, Math.round(s * 60))

export function makeLiving(w: Pick<World, 'level' | 'geo'>): Living {
  const lv = w.level.living
  return {
    walls: lv.walls.map(x => ({ hp: x.hp, burn: 0, dead: false })),
    props: lv.props.map(p => ({ x: p.x, y: p.y, z: p.z, kind: PROP_KIND[p.kind], hp: PROP_HP[PROP_KIND[p.kind]]!, fuse: 0 })),
    objs: [],
    fires: [],
    craters: [],
    staticObbs: w.geo.obbs.length,
  }
}

// --- helpers ---------------------------------------------------------------
function relocate(b: Obb, dy: number): void {
  b.c.y += dy
  b.min.y += dy
  b.max.y += dy
}
const goneObb = (b: Obb): boolean => b.c.y < -500
function killObb(b: Obb): void {
  if (!goneObb(b)) relocate(b, -10000)
}
const inBox = (b: Box, x: number, y: number, z: number, pad = 0): boolean => Math.abs(x - b.x) <= b.hx + pad && Math.abs(z - b.z) <= b.hz + pad && y >= b.y - b.hy - 0.5 && y <= b.y + b.hy + 1.8

/** Cycle state at a tick: 0 idle, 1 warning, 2 on. */
export function cycleState(h: { on: number; off: number; warn: number; phase: number }, tick: number): number {
  const per = h.on + h.off
  const p = (((tick / 60 + h.phase) % per) + per) % per
  if (p < h.off - h.warn) return 0
  if (p < h.off) return 1
  return 2
}

/** Mover position (ping-pong with pauses), a pure function of the tick. */
export function moverAt(h: Extract<Hazard, { kind: 'mover' }>, tick: number): [number, number, number] {
  const dx = h.bx - h.ax
  const dy = h.by - h.ay
  const dz = h.bz - h.az
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
  const tt = len / h.speed
  const cyc = 2 * (tt + h.pause)
  const p = (((tick / 60 + (h.phase ?? 0)) % cyc) + cyc) % cyc
  let u: number
  if (p < tt) u = p / tt
  else if (p < tt + h.pause) u = 1
  else if (p < 2 * tt + h.pause) u = 1 - (p - tt - h.pause) / tt
  else u = 0
  return [h.ax + dx * u, h.ay + dy * u, h.az + dz * u]
}

/** Damage from the world (no attacker). Honours guard poorly on purpose: hazards go through. */
export function envHit(w: World, t: ReturnType<typeof aliveList>[number], dmg: number, kx: number, kz: number, kb: number, up: number): void {
  if (t.invuln > 0 && dmg < 900) return
  const take = Math.min(t.formHp, dmg < 900 ? dmg : 0)
  t.formHp -= take
  t.hp -= dmg - take
  t.kbX = kx * kb
  t.kbZ = kz * kb
  t.kbT = 12
  if (up > 0) {
    t.vel.y = up
    t.grounded = false
    t.state = 'air'
  }
  if (t.hp <= 0) w.killQueue.push(t.id)
}
const aliveList = (w: World): World['fighters'] => w.fighters.filter(f => f.act !== ACT.DEAD)

// --- per tick ------------------------------------------------------------------
export function stepLiving(w: World): void {
  const lv = w.living
  const tick = w.tick
  const geo = w.geo
  const fs = aliveList(w)
  for (const f of w.fighters) {
    f.gravMul = 1
  }
  for (const h of w.level.living.hazards) {
    switch (h.kind) {
      case 'crusher':
      case 'laser':
      case 'fissure': {
        if (cycleState(h, tick) !== 2) break
        for (const f of fs) {
          if (!inBox(h.box, f.pos.x, f.pos.y, f.pos.z, 0.3)) continue
          if (h.kind === 'crusher' && f.invuln > 0) continue
          envHit(w, f, h.dmg, 0, 0, h.kb, h.up)
          if (h.kind === 'crusher') w.killQueue.push(f.id)
        }
        break
      }
      case 'belt':
        for (const f of fs) if (f.grounded && inBox(h.box, f.pos.x, f.pos.y, f.pos.z)) {
          f.pos.x += h.vx / 60
          f.pos.z += h.vz / 60
        }
        break
      case 'lowgrav': {
        if (h.on !== undefined && h.off !== undefined && cycleState({ on: h.on, off: h.off, warn: 0, phase: h.phase ?? 0 }, tick) !== 2) break
        for (const f of fs) if (inBox(h.box, f.pos.x, f.pos.y, f.pos.z)) f.gravMul = h.mul
        break
      }
      case 'water':
        for (const f of fs) if (Math.abs(f.pos.x - h.box.x) <= h.box.hx && Math.abs(f.pos.z - h.box.z) <= h.box.hz && f.pos.y < h.box.y + h.box.hy - 0.3) {
          f.burnT = 0
          w.killQueue.push(f.id)
        }
        break
      case 'mover': {
        const b = geo.obbs[h.obb]
        if (!b) break
        const [x, y, z] = moverAt(h, tick)
        const [px, py, pz] = moverAt(h, tick - 1)
        const dx = x - px
        const dy = y - py
        const dz = z - pz
        const top = b.max.y
        for (const f of fs) {
          if (!f.grounded) continue
          if (f.pos.x >= b.min.x && f.pos.x <= b.max.x && f.pos.z >= b.min.z && f.pos.z <= b.max.z && Math.abs(f.pos.y - top) < 0.6) {
            f.pos.x += dx
            f.pos.y += dy
            f.pos.z += dz
          }
        }
        // body hit (minecart)
        if (h.dmg) {
          for (const f of fs) {
            if (f.pos.x >= b.min.x - 0.3 && f.pos.x <= b.max.x + 0.3 && f.pos.z >= b.min.z - 0.3 && f.pos.z <= b.max.z + 0.3 && f.pos.y < b.max.y && f.pos.y + 1.7 > b.min.y && !(f.grounded && Math.abs(f.pos.y - top) < 0.6)) {
              const l = Math.sqrt(dx * dx + dz * dz) || 1
              envHit(w, f, h.dmg, dx / l, dz / l, h.kb ?? 6, 3)
            }
          }
        }
        b.c.x = x
        b.c.y = y
        b.c.z = z
        b.min.x = x - (b.max.x - b.min.x) / 2
        b.max.x = x + (b.max.x - b.min.x) / 2
        b.min.z = z - (b.max.z - b.min.z) / 2
        b.max.z = z + (b.max.z - b.min.z) / 2
        {
          const hy = b.half.y
          b.min.y = y - hy
          b.max.y = y + hy
        }
        break
      }
      case 'cannon':
        break
    }
  }
  // killQueue is resolved by the combat module (needs ko)
  stepProps(w)
  stepFires(w)
  stepObjs(w)
}

function stepProps(w: World): void {
  const lv = w.living
  for (const p of lv.props) {
    if (p.hp > 0 && p.fuse === 0) continue
    if (p.fuse > 0) {
      p.fuse -= 1
      if (p.fuse === 0) {
        p.hp = 0
        const r = p.kind === 2 ? 0 : p.kind === 1 ? 5.2 : 5.8
        if (r > 0) {
          w.events.push({ kind: 'blast', f: -1, x: p.x, y: p.y + 0.6, z: p.z, a: r })
          w.explosions.push({ x: p.x, y: p.y + 0.6, z: p.z, r, dmg: p.kind === 1 ? 45 : 48, kb: p.kind === 1 ? 38 : 46, fire: p.kind === 0 ? 3 : 0 })
        }
        w.events.push({ kind: 'break', f: -1, x: p.x, y: p.y, z: p.z, a: 2 })
        p.y = -1000
      }
    }
  }
}

function stepFires(w: World): void {
  const lv = w.living
  let k = 0
  while (k < lv.fires.length) {
    const fr = lv.fires[k]!
    fr.t -= 1
    for (const f of w.fighters) {
      if (f.act === ACT.DEAD) continue
      if (sq(f.pos.x - fr.x) + sq(f.pos.z - fr.z) < 1.6 && Math.abs(f.pos.y - fr.y) < 1.8) f.burnT = Math.max(f.burnT, T(2.5))
    }
    // ignite flammable walls near the fire; a burning wall spreads fire
    const flam = w.level.living.walls
    for (let i = 0; i < flam.length; i++) {
      const def = flam[i]!
      const ws = lv.walls[i]!
      if (!def.flammable || ws.dead) continue
      const b = w.geo.obbs[def.obb]!
      if (fr.x >= b.min.x - 1.2 && fr.x <= b.max.x + 1.2 && fr.z >= b.min.z - 1.2 && fr.z <= b.max.z + 1.2 && fr.y <= b.max.y + 1 && ws.burn === 0) ws.burn = 1
    }
    fr.spread -= 1
    if (fr.spread <= 0) {
      fr.spread = 24
      // grow among burning walls only (grass and wood spread rule; chance 0.35 per 0.4 s)
      if (lv.fires.length < MAX_FIRES && next(w.rng) < 0.35) {
        for (let i = 0; i < flam.length; i++) {
          const ws = lv.walls[i]!
          if (ws.burn > 0 && !ws.dead) {
            const b = w.geo.obbs[flam[i]!.obb]!
            const nx = b.min.x + next(w.rng) * (b.max.x - b.min.x)
            const nz = b.min.z + next(w.rng) * (b.max.z - b.min.z)
            lv.fires.push({ x: nx, y: b.min.y + 0.2, z: nz, t: T(3.5), spread: 24 })
            break
          }
        }
      }
    }
    if (fr.t <= 0) lv.fires.splice(k, 1)
    else k++
  }
  for (let i = 0; i < lv.walls.length; i++) {
    const ws = lv.walls[i]!
    if (ws.burn > 0 && !ws.dead) {
      ws.burn += 1
      if (ws.burn % 45 === 0 && lv.fires.length < MAX_FIRES) {
        const b = w.geo.obbs[w.level.living.walls[i]!.obb]!
        lv.fires.push({ x: (b.min.x + b.max.x) / 2, y: b.min.y + 0.2, z: (b.min.z + b.max.z) / 2, t: T(3.5), spread: 24 })
      }
      if (ws.burn >= T(3.2)) destroyWall(w, i)
    }
  }
}

function destroyWall(w: World, i: number): void {
  const ws = w.living.walls[i]!
  if (ws.dead) return
  ws.dead = true
  const b = w.geo.obbs[w.level.living.walls[i]!.obb]!
  w.events.push({ kind: 'break', f: -1, x: b.c.x, y: b.c.y, z: b.c.z, a: 0 })
  killObb(b)
}

function stepObjs(w: World): void {
  const lv = w.living
  let k = 0
  while (k < lv.objs.length) {
    const o = lv.objs[k]!
    const age = w.tick - o.born
    let dead = age >= o.life || o.hp <= 0
    if (o.kind === OBJ.FROST_POOL) {
      for (const f of w.fighters) {
        if (f.act === ACT.DEAD) continue
        if (sq(f.pos.x - o.x) + sq(f.pos.z - o.z) < sq(o.r) && Math.abs(f.pos.y - o.y) < 1.5) {
          f.slowT = Math.max(f.slowT, 8)
          f.burnT = 0
        }
      }
    }
    if (o.kind === OBJ.WARD) {
      const owner = w.fighters[o.owner]
      for (let i = w.shots.length - 1; i >= 0; i--) {
        const s = w.shots[i]!
        if (w.fighters[s.owner]?.team === owner?.team) continue
        if (sq(s.x - o.x) + sq(s.y - o.y) + sq(s.z - o.z) < sq(o.r)) {
          // the ward throws the shot back
          s.owner = o.owner
          s.dx = -s.dx
          s.dy = -s.dy
          s.dz = -s.dz
          s.born = w.tick
          s.hit = []
        }
      }
    }
    if (dead) {
      if (o.obb >= 0) killObb(w.geo.obbs[o.obb]!)
      if (o.kind === OBJ.ICE_WALL && o.hp <= 0) w.events.push({ kind: 'break', f: -1, x: o.x, y: o.y, z: o.z, a: 1 })
      lv.objs.splice(k, 1)
    } else k++
  }
}

/** Raise a stone wall, pillar or ice wall: a real solid box that expires. */
export function spawnObject(w: World, owner: number, kind: number, x: number, y: number, z: number, yaw: number, hx: number, hy: number, hz: number, hp: number, life: number): void {
  const lv = w.living
  // cap per owner (12)
  let mine = 0
  for (const o of lv.objs) if (o.owner === owner) mine++
  if (mine >= 12) {
    const idx = lv.objs.findIndex(o => o.owner === owner)
    if (idx >= 0) {
      const o = lv.objs[idx]!
      if (o.obb >= 0) killObb(w.geo.obbs[o.obb]!)
      lv.objs.splice(idx, 1)
    }
  }
  let obb = -1
  if (kind === OBJ.STONE_WALL || kind === OBJ.PILLAR || kind === OBJ.ICE_WALL) {
    const b = makeObb(w.geo.obbs.length, { x, y: y + hy, z }, { x: hx, y: hy, z: hz }, yaw, 0, 0, kind === OBJ.ICE_WALL ? 'ice' : 'stone')
    w.geo.obbs.push(b)
    obb = w.geo.obbs.length - 1
  }
  lv.objs.push({ kind, obb, x, y, z, r: hx, hp, born: w.tick, life: T(life), owner })
  w.events.push({ kind: 'break', f: owner, x, y, z, a: 3 })
}

/**
 * The world takes a hit from an element attack at a point: walls and props take
 * damage, fire and ice and water follow docs/specs/element-rules.md.
 * elem: 0 none, 1 fire, 2 water, 3 earth, 4 air, 5 lightning
 */
export function hurtWorld(w: World, x: number, y: number, z: number, r: number, dmg: number, elem: number): void {
  const lv = w.living
  const lw = w.level.living.walls
  for (let i = 0; i < lw.length; i++) {
    const ws = lv.walls[i]!
    if (ws.dead) continue
    const b = w.geo.obbs[lw[i]!.obb]!
    if (x < b.min.x - r || x > b.max.x + r || y < b.min.y - r || y > b.max.y + r || z < b.min.z - r || z > b.max.z + r) continue
    ws.hp -= dmg * (elem === 3 ? 1.5 : 1)
    if (elem === 1 && lw[i]!.flammable && ws.burn === 0) ws.burn = 1
    if (ws.hp <= 0) destroyWall(w, i)
  }
  for (const p of lv.props) {
    if (p.hp <= 0 || p.fuse > 0) continue
    if (sq(p.x - x) + sq(p.y + 0.6 - y) + sq(p.z - z) > sq(r + 0.9)) continue
    p.hp -= dmg
    if (p.hp <= 0) p.fuse = p.kind === 2 ? 1 : 8
  }
  for (const o of lv.objs) {
    if (sq(o.x - x) + sq(o.z - z) > sq(r + o.r + 1.5)) continue
    if (o.kind === OBJ.ICE_WALL) {
      if (elem === 1) {
        o.hp = 0 // fire melts ice at once into a water pool
        spawnObject(w, o.owner, OBJ.STEAM, o.x, o.y, o.z, 0, 2, 1, 2, 1, 1)
      } else if (elem === 3 && dmg >= 8) o.hp = 0
      else if (elem !== 4) o.hp -= dmg
    } else if (o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR) o.hp -= dmg * (elem === 3 ? 1.5 : 1)
  }
  if (elem === 2) {
    for (let i = lv.fires.length - 1; i >= 0; i--) if (sq(lv.fires[i]!.x - x) + sq(lv.fires[i]!.z - z) < sq(r + 1.5)) lv.fires.splice(i, 1)
    for (const ws of lv.walls) if (ws.burn > 0 && !ws.dead) ws.burn = 0
  }
  if (elem === 4) {
    for (const fr of lv.fires) if (sq(fr.x - x) + sq(fr.z - z) < sq(r + 2)) fr.t += 30
  }
}

export function addFire(w: World, x: number, y: number, z: number, sec: number): void {
  if (w.living.fires.length >= MAX_FIRES) return
  w.living.fires.push({ x, y, z, t: T(sec), spread: 24 })
}

/** Dig a crater in the heightfield (cosine bowl). Stays for the round. */
export function crater(w: World, x: number, z: number, r: number, depth: number): void {
  const hf = w.geo.hf
  const nxv = hf.nx + 1
  const i0 = Math.max(0, Math.floor((x - r - hf.ox) / hf.cell))
  const i1 = Math.min(hf.nx, Math.ceil((x + r - hf.ox) / hf.cell))
  const j0 = Math.max(0, Math.floor((z - r - hf.oz) / hf.cell))
  const j1 = Math.min(hf.nz, Math.ceil((z + r - hf.oz) / hf.cell))
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const d = Math.sqrt(sq(hf.ox + i * hf.cell - x) + sq(hf.oz + j * hf.cell - z))
      if (d >= r) continue
      const idx = j * nxv + i
      if (hf.h[idx]! < -5) continue // pit
      hf.h[idx] = hf.h[idx]! - depth * (0.5 + 0.5 * cos((d / r) * 3.141592653589793))
    }
  w.living.craters.push(x, z, r, depth)
  w.events.push({ kind: 'crater', f: -1, x, y: 0, z, a: r })
}

/** Position helpers for yawed walls (render and kits). */
export const rightOf = (yaw: number): [number, number] => [cos(yaw), -sin(yaw)]

/** A prop explosion: damages everyone near (no team), sets off other props, may start fires. */
export function explodeEnv(w: World, e: { x: number; y: number; z: number; r: number; dmg: number; kb: number; fire: number }): void {
  for (const f of w.fighters) {
    if (f.act === ACT.DEAD) continue
    const dx = f.pos.x - e.x
    const dz = f.pos.z - e.z
    const d = Math.sqrt(dx * dx + sq(f.pos.y + 0.9 - e.y) + dz * dz)
    if (d > e.r + 0.4) continue
    const k = 1 - d / (e.r + 0.4)
    const l = Math.sqrt(dx * dx + dz * dz) || 1
    envHit(w, f, e.dmg * (0.2 + 0.8 * k), dx / l, dz / l, e.kb * (0.35 + 0.65 * k), 5)
  }
  hurtWorld(w, e.x, e.y, e.z, e.r, e.dmg, 1)
  for (let i = 0; i < e.fire; i++) addFire(w, e.x + (next(w.rng) - 0.5) * e.r, e.y - 0.5, e.z + (next(w.rng) - 0.5) * e.r, 4)
  crater(w, e.x, e.z, e.r * 0.5, 0.5)
}
