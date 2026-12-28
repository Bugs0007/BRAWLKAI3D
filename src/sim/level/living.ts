// Living level: map hazards, explosive props, breakable walls, spreading fire,
// craters and element objects (stone and ice walls, pillars, frost pool, ward).
// Pure and deterministic (seeded rng, tick-derived timers). Destruction here is
// sim state; the render layer adds debris as visuals only (docs/DECISIONS.md).
import { heroDef } from '../../data/heroes'
import { cos, sin } from '../dmath'
import { next } from '../rng'
import { makeObb, touchObb, type Obb } from '../physics/geom'
import { hitSolids, makeSolids, stepSolids, type Solids } from './landmarks'
import { makeRides, stepRides, type Rides } from './flowlines'
import { ACT } from '../fighter'
import { LAUNCH, launchFighter } from '../physics/launch'
import { spawnDebris, worldHit } from '../physics/chunks'
import { capsuleContacts, terrainAt, type Contact } from '../physics/geom'
import { massOf } from '../physics/launch'
import { matIndex } from '../physics/materials'
import type { World } from '../world'

export type Box = { x: number; y: number; z: number; hx: number; hy: number; hz: number }

/** Map hazards, as data. Times in seconds, speeds in m/s. */
export type Hazard =
  | { kind: 'crusher' | 'laser' | 'fissure'; name: string; box: Box; on: number; off: number; warn: number; phase: number; dmg: number; kb: number; up: number }
  | { kind: 'belt'; name: string; box: Box; vx: number; vz: number }
  | { kind: 'lowgrav'; name: string; box: Box; mul: number; on?: number; off?: number; phase?: number }
  | { kind: 'water'; name: string; box: Box }
  | { kind: 'mover'; name: string; obb: number; ax: number; ay: number; az: number; bx: number; by: number; bz: number; speed: number; pause: number; dmg?: number; kb?: number; phase?: number }
  /** lava: discs [x, z, radius, surface height] */
  | { kind: 'lava'; name: string; spots: [number, number, number, number][]; dmg: number; up: number }
  | { kind: 'cannon'; name: string; x: number; y: number; z: number; yaw: number; pitch: number; every: number; phase: number; dmg: number }

export type PropKind = 'barrel' | 'tnt' | 'crate'
export type LevelLiving = {
  hazards: Hazard[]
  props: { x: number; y: number; z: number; kind: PropKind }[]
  walls: { obb: number; hp: number; flammable: boolean }[]
  /** places where an element is at home: a pond, snow, lava (abilities/nature.ts). el: 1 fire, 2 water */
  wells?: { el: number; x: number; y: number; z: number; r: number }[]
}
export const NO_LIVING: LevelLiving = { hazards: [], props: [], walls: [] }

export type WallState = { hp: number; burn: number; dead: boolean }
/** A prop is a small rigid body (sphere): it can be pushed, launched, thrown by blasts, and it hurts what it hits. */
export type PropState = { x: number; y: number; z: number; kind: number; hp: number; fuse: number; vx: number; vy: number; vz: number; rest: number; cd: number }
/** kind: 0 stone wall, 1 stone pillar, 2 ice wall, 3 frost pool, 4 ward, 5 steam */
export type Obj = { kind: number; obb: number; x: number; y: number; z: number; r: number; hp: number; born: number; life: number; owner: number; /** size from holding the key, 1 = normal */ grow: number; grown: number; h0: number; w0: number }
export type Fire = { x: number; y: number; z: number; t: number; spread: number }
export type Living = { walls: WallState[]; props: PropState[]; objs: Obj[]; fires: Fire[]; craters: number[]; /** where parts of buildings came down: x, z, how much (storms lift it) */ rubble: number[]; staticObbs: number; solid: Solids; /** only on maps with pads or rails */ rides?: Rides }

export const OBJ = { STONE_WALL: 0, PILLAR: 1, ICE_WALL: 2, FROST_POOL: 3, WARD: 4, STEAM: 5, MUD: 6 } as const
const PROP_KIND = { barrel: 0, tnt: 1, crate: 2 } as const
const PROP_HP = [30, 20, 40]
const MAX_FIRES = 60

const sq = (x: number): number => x * x
const T = (s: number): number => Math.max(1, Math.round(s * 60))

export function makeLiving(w: Pick<World, 'level' | 'geo'>): Living {
  const lv = w.level.living
  return {
    walls: lv.walls.map(x => ({ hp: x.hp, burn: 0, dead: false })),
    props: lv.props.map(p => ({ x: p.x, y: p.y, z: p.z, kind: PROP_KIND[p.kind], hp: PROP_HP[PROP_KIND[p.kind]]!, fuse: 0, vx: 0, vy: 0, vz: 0, rest: 0, cd: 0 })),
    objs: [],
    fires: [],
    craters: [],
    rubble: [],
    staticObbs: w.geo.obbs.length,
    solid: makeSolids(w.level.landmarks),
    ...(w.level.pads || w.level.rails ? { rides: makeRides(16) } : {}),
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
  t.hp -= dmg
  if (kb >= LAUNCH.min) launchFighter(t, kx, kz, kb, up)
  else {
  t.kbX = kx * kb
  t.kbZ = kz * kb
  t.kbT = 12
  }
  if (up > 0 && kb < LAUNCH.min) {
    t.vel.y = up
    t.grounded = false
    t.state = 'air'
  }
  if (t.hp <= 0) w.killQueue.push(t.id)
}
const aliveList = (w: World): World['fighters'] => w.fighters.filter(f => f.act !== ACT.DEAD)

const fireProof = (hero: string): boolean => {
  const sh = heroDef(hero).shift
  return sh?.kind === 'element' && sh.element === 'fire'
}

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
        if (dx !== 0 || dz !== 0) touchObb(geo, h.obb)
        break
      }
      case 'lava':
        for (const f of fs) for (const s of h.spots) {
          if (f.pos.y > s[3] + 0.08 || f.pos.y < s[3] - 3 || sq(f.pos.x - s[0]) + sq(f.pos.z - s[1]) > s[2] * s[2] || f.vel.y > 4) continue
          // it burns and throws him out; heroes of fire take half
          const hot = fireProof(f.hero)
          envHit(w, f, hot ? h.dmg * 0.5 : h.dmg, 0, 0, 0, h.up)
          if (!hot) f.burnT = Math.max(f.burnT, T(1.5))
          f.airJumps = Math.max(1, f.airJumps)
          w.events.push({ kind: 'lava', f: f.id, x: f.pos.x, y: s[3], z: f.pos.z, a: h.dmg })
          break
        }
        break
      case 'cannon':
        break
    }
  }
  stepRides(w)
  // killQueue is resolved by the combat module (needs ko)
  stepProps(w)
  stepFires(w)
  stepObjs(w)
}

export const PROP_R = [0.45, 0.4, 0.5]
export const PROP_MASS = [40, 30, 25]
const propScratch: Contact[] = []

/** One rigid-body step for a prop (gravity, terrain and box contacts, sleep). */
function moveProp(w: World, p: PropState): boolean {
  const r = PROP_R[p.kind]!
  p.vy -= 9.81 / 60
  p.vx *= 0.997
  p.vz *= 0.997
  p.x += p.vx / 60
  p.y += p.vy / 60
  p.z += p.vz / 60
  let touch = false
  const t = terrainAt(w.geo.hf, p.x, p.z)
  if (t && p.y < t.h) {
    p.y = t.h
    if (p.vy < 0) p.vy = -p.vy * 0.25
    p.vx *= 0.9
    p.vz *= 0.9
    touch = true
  }
  const cs = capsuleContacts(w.geo, p.x, p.y + r, p.y + r, p.z, r, propScratch)
  for (let k = 0; k < cs.length; k++) {
    const c = cs[k]!
    p.x += c.nx * c.depth
    p.y += c.ny * c.depth
    p.z += c.nz * c.depth
    const vn = p.vx * c.nx + p.vy * c.ny + p.vz * c.nz
    if (vn < 0) {
      p.vx -= 1.25 * vn * c.nx
      p.vy -= 1.25 * vn * c.ny
      p.vz -= 1.25 * vn * c.nz
      p.vx *= 0.92
      p.vz *= 0.92
      // a hard crash hurts the prop
      if (vn < -9) {
        p.hp -= (-vn - 9) * 4
        if (p.hp <= 0 && p.fuse === 0) p.fuse = p.kind === 2 ? 1 : 8
      }
    }
    touch = true
  }
  if (p.y < -60) p.hp = 0
  return touch
}

function stepPropBodies(w: World): void {
  const lv = w.living
  const ps = lv.props
  const touchP = new Array<boolean>(ps.length).fill(false)
  // prop against prop: spheres push apart and trade momentum (stacks stand, hits move them)
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i]!
    if (a.hp <= 0 || a.fuse > 0 || a.y < -500) continue
    for (let j = i + 1; j < ps.length; j++) {
      const b = ps[j]!
      if (b.hp <= 0 || b.fuse > 0 || b.y < -500) continue
      const ra = PROP_R[a.kind]!
      const rb = PROP_R[b.kind]!
      const dx = b.x - a.x
      const dy = b.y + rb - (a.y + ra)
      const dz = b.z - a.z
      const d2 = dx * dx + dy * dy + dz * dz
      const rr = ra + rb
      if (d2 >= rr * rr) continue
      const d = Math.sqrt(d2) || 1e-4
      const nx = dx / d
      const ny = dy / d
      const nz = dz / d
      const ma = PROP_MASS[a.kind]!
      const mb = PROP_MASS[b.kind]!
      const push = rr - d
      const asleep = (q: PropState): boolean => q.rest >= 45
      const wa = asleep(a) ? 0 : mb / (ma + mb)
      const wb = asleep(b) ? 0 : ma / (ma + mb)
      const tw = wa + wb || 1
      a.x -= nx * push * (wa / tw)
      a.y -= ny * push * (wa / tw)
      a.z -= nz * push * (wa / tw)
      b.x += nx * push * (wb / tw)
      b.y += ny * push * (wb / tw)
      b.z += nz * push * (wb / tw)
      const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny + (a.vz - b.vz) * nz
      if (vn > 0) {
        const jn = (1.2 * vn) / (1 / ma + 1 / mb)
        a.vx -= (jn / ma) * nx
        a.vy -= (jn / ma) * ny
        a.vz -= (jn / ma) * nz
        b.vx += (jn / mb) * nx
        b.vy += (jn / mb) * ny
        b.vz += (jn / mb) * nz
        if (vn > 1) {
          a.rest = 0
          b.rest = 0
        }
      }
      if (ny > 0.5) touchP[i] = true // a rests on b? (b above a: a is under)
      if (ny < -0.5) touchP[j] = true
      touchP[i] = touchP[i] || Math.abs(ny) > 0.5
      touchP[j] = touchP[j] || Math.abs(ny) > 0.5
    }
  }
  for (let pi = 0; pi < ps.length; pi++) {
    const p = ps[pi]!
    if (p.hp <= 0 || p.fuse > 0 || p.y < -500) continue
    const r = PROP_R[p.kind]!
    const mp = PROP_MASS[p.kind]!
    if (p.cd > 0) p.cd -= 1
    for (const f of w.fighters) {
      if (f.act === ACT.DEAD) continue
      const dx = p.x - f.pos.x
      const dz = p.z - f.pos.z
      const rr = r + 0.4
      const d2 = dx * dx + dz * dz
      if (d2 >= rr * rr || f.pos.y > p.y + 2 * r || f.pos.y + 1.8 < p.y) continue
      const d = Math.sqrt(d2) || 1e-4
      const nx = dx / d
      const nz = dz / d
      const vn = f.vel.x * nx + f.vel.z * nz - (p.vx * nx + p.vz * nz) // closing speed of the fighter on the prop
      if (vn <= 0.3) continue
      p.rest = 0
      if (f.state === 'launched' || vn > 7) {
        // body hit: momentum transfer, the prop takes damage, the fighter loses speed
        const mf = massOf(f)
        const j = (1.2 * vn) / (1 / mf + 1 / mp)
        p.vx += (j / mp) * nx
        p.vz += (j / mp) * nz
        p.vy += 1.5
        f.vel.x -= (j / mf) * nx
        f.vel.z -= (j / mf) * nz
        p.hp -= 0.5 * (mf * mp / (mf + mp)) * vn * vn / 600
        if (p.hp <= 0) p.fuse = p.kind === 2 ? 1 : 8
        w.events.push({ kind: 'impact', f: f.id, x: p.x, y: p.y + r, z: p.z, a: 0.5 * mf * vn * vn })
      } else {
        // walking: push it along (light props move easily)
        p.vx += nx * Math.min(vn, 6) * 0.35
        p.vz += nz * Math.min(vn, 6) * 0.35
      }
      p.x += nx * (rr - d) * 0.5
      p.z += nz * (rr - d) * 0.5
    }
    if (p.rest >= 45 && (w.tick + pi) % 30 === 0) p.rest = 40 // wake for a few ticks to re-check the support
    if (p.rest >= 45) continue
    const touch = moveProp(w, p)
    const sp0 = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz
    if ((touch || touchP[pi]) && sp0 < 0.15) p.rest += 1
    else p.rest = 0
    // a fast prop hurts a fighter it hits
    const sp = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz)
    if (sp > 5 && p.cd === 0) {
      for (const f of w.fighters) {
        if (f.act === ACT.DEAD || f.invuln > 0) continue
        const dx = f.pos.x - p.x
        const dz = f.pos.z - p.z
        if (dx * dx + dz * dz > (r + 0.4) * (r + 0.4) || p.y > f.pos.y + 1.8 || p.y + 2 * r < f.pos.y) continue
        const dmg = Math.min(15, 1 + sp * mp * 0.012)
        const l = Math.sqrt(dx * dx + dz * dz) || 1
        envHit(w, f, dmg, dx / l, dz / l, Math.min(10, sp * 0.8), 2)
        p.vx *= -0.3
        p.vz *= -0.3
        p.cd = 24
        w.events.push({ kind: 'debris_hit', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: dmg })
        break
      }
    }
  }
}

function stepProps(w: World): void {
  const lv = w.living
  stepPropBodies(w)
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
        const wood = matIndex('wood')
        for (let k = 0; k < 4; k++) spawnDebris(w, p.x, p.y + 0.5, p.z, wood, 0.12, (next(w.rng) - 0.5) * 6, 2 + next(w.rng) * 3, (next(w.rng) - 0.5) * 6)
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
      if (fireProof(f.hero)) continue // fire heroes walk through fire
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

export function leaveRubble(w: World, x: number, z: number, n: number): void {
  const q = w.living.rubble
  for (let i = 0; i < q.length; i += 3) if (sq(q[i]! - x) + sq(q[i + 1]! - z) < 6) {
    q[i + 2] = Math.min(12, q[i + 2]! + n)
    return
  }
  q.push(x, z, n)
  if (q.length > 180) q.splice(0, 3)
}

function destroyWall(w: World, i: number): void {
  const ws = w.living.walls[i]!
  if (ws.dead) return
  ws.dead = true
  const b = w.geo.obbs[w.level.living.walls[i]!.obb]!
  w.events.push({ kind: 'break', f: -1, x: b.c.x, y: b.c.y, z: b.c.z, a: 0 })
  leaveRubble(w, b.c.x, b.c.z, 3)
  killObb(b)
}

function stepObjs(w: World): void {
  const lv = w.living
  let k = 0
  while (k < lv.objs.length) {
    const o = lv.objs[k]!
    const age = w.tick - o.born
    let dead = age >= o.life || o.hp <= 0
    if (o.kind === OBJ.PILLAR && o.obb >= 0 && (w.tick - o.born <= PILLAR_RISE || w.tick - o.grown <= 2)) risePillar(w, o)
    if (o.kind === OBJ.FROST_POOL || o.kind === OBJ.MUD) {
      for (const f of w.fighters) {
        if (f.act === ACT.DEAD) continue
        if (sq(f.pos.x - o.x) + sq(f.pos.z - o.z) < sq(o.r) && Math.abs(f.pos.y - o.y) < 1.5) {
          f.slowT = Math.max(f.slowT, 8)
          if (o.kind === OBJ.FROST_POOL) f.burnT = 0
          f.wetT = Math.max(f.wetT, 60)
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
    if (kind === OBJ.PILLAR) {
      // starts below the floor, risePillar lifts it
      b.c.y -= hy * 2
      b.min.y -= hy * 2
      b.max.y -= hy * 2
    }
    w.geo.obbs.push(b)
    obb = w.geo.obbs.length - 1
  }
  lv.objs.push({ kind, obb, x, y, z, r: hx, hp, born: w.tick, life: T(life), owner, grow: 1, grown: -9, h0: hy, w0: hx })
  w.events.push({ kind: 'break', f: owner, x, y, z, a: 3 })
}

const PILLAR_RISE = 13 // ticks

/** The key is still held: the object gets bigger. s: size, 1 = normal. */
export function growObject(w: World, o: Obj, s: number): void {
  o.hp *= s / o.grow
  o.grow = s
  o.grown = w.tick
  if (o.kind === OBJ.FROST_POOL || o.kind === OBJ.WARD || o.kind === OBJ.STEAM) {
    o.r = o.w0 * s
    return
  }
  const b = w.geo.obbs[o.obb]
  if (!b) return
  if (o.kind === OBJ.PILLAR) {
    b.half.y = o.h0 * s
    b.half.x = b.half.z = o.w0 * (1 + (s - 1) * 0.35)
  } else {
    b.half.x = o.w0 * s
    b.half.y = o.h0 * (1 + (s - 1) * 0.7)
    b.c.y = o.y + b.half.y
  }
  const rx = Math.abs(b.ax.x) * b.half.x + Math.abs(b.az.x) * b.half.z
  const rz = Math.abs(b.ax.z) * b.half.x + Math.abs(b.az.z) * b.half.z
  b.min.x = b.c.x - rx
  b.max.x = b.c.x + rx
  b.min.z = b.c.z - rz
  b.max.z = b.c.z + rz
  b.min.y = b.c.y - b.half.y
  b.max.y = b.c.y + b.half.y
  touchObb(w.geo, o.obb)
}

/** Remove a raised object at once (Boulder hits it). */
export function breakObject(w: World, o: Obj): void {
  if (o.obb >= 0) killObb(w.geo.obbs[o.obb]!)
  const i = w.living.objs.indexOf(o)
  if (i >= 0) w.living.objs.splice(i, 1)
  w.events.push({ kind: 'break', f: o.owner, x: o.x, y: o.y, z: o.z, a: 0 })
}

/** The pillar grows out of the ground. It carries its maker up and throws an enemy into the air. */
function risePillar(w: World, o: Obj): void {
  const b = w.geo.obbs[o.obb]!
  // it is born at the floor and follows its own growing height
  const k = Math.min(1, (w.tick - o.born + 1) / PILLAR_RISE)
  const top = o.y + b.half.y * 2 * k * (2 - k)
  b.c.y = top - b.half.y
  b.min.y = b.c.y - b.half.y
  b.max.y = top
  for (const f of w.fighters) {
    if (f.act === ACT.DEAD || sq(f.pos.x - o.x) + sq(f.pos.z - o.z) > sq(b.half.x + 0.4) || f.pos.y > top + 0.05 || f.pos.y < o.y - 1) continue
    f.pos.y = top
    f.airTopY = top
    if (f.team === w.fighters[o.owner]?.team) {
      f.vel.y = 0
      f.hang = 0
      f.grounded = true
      if (f.state === 'air') {
        f.state = 'ground'
        f.st = 0
      }
    } else {
      f.vel.y = 13
      f.grounded = false
      if (f.state !== 'launched') {
        f.state = 'air'
        f.st = 0
      }
    }
  }
}

/**
 * The world takes a hit from an element attack at a point: walls and props take
 * damage, fire and ice and water follow docs/specs/element-rules.md.
 * wave: a running wave; raised stone is not hurt here, because the wave presses against it (abilities/elements.ts)
 * force: how hard it is (force.ts)
 * elem: 0 none, 1 fire, 2 water, 3 earth, 4 air, 5 lightning
 */
export function hurtWorld(w: World, x: number, y: number, z: number, r: number, dmg: number, elem: number, wave = false, force = 2.2): void {
  const lv = w.living
  worldHit(w, x, y, z, r, dmg, elem, 0, 0)
  hitSolids(w, x, y, z, r, dmg, elem, force)
  const lw = w.level.living.walls
  for (let i = 0; i < lw.length; i++) {
    const ws = lv.walls[i]!
    if (ws.dead) continue
    const b = w.geo.obbs[lw[i]!.obb]!
    if (x < b.min.x - r || x > b.max.x + r || y < b.min.y - r || y > b.max.y + r || z < b.min.z - r || z > b.max.z + r) continue
    ws.hp -= dmg * (elem === 3 ? 1.5 : 1)
    if ((elem === 1 || elem === 5) && lw[i]!.flammable && ws.burn === 0) ws.burn = 1
    if (ws.hp <= 0) destroyWall(w, i)
  }
  for (const p of lv.props) {
    if (p.hp <= 0 || p.fuse > 0) continue
    if (sq(p.x - x) + sq(p.y + 0.6 - y) + sq(p.z - z) > sq(r + 0.9)) continue
    p.hp -= dmg
    // the blow throws the prop away from the point
    const px = p.x - x
    const pz = p.z - z
    const pl = Math.sqrt(px * px + pz * pz)
    const v = (dmg * 14) / PROP_MASS[p.kind]!
    if (pl > 1e-4) {
      p.vx += (px / pl) * v
      p.vz += (pz / pl) * v
    }
    p.vy += 2 + v * 0.3
    p.rest = 0
    if (p.hp <= 0) p.fuse = p.kind === 2 ? 1 : 8
  }
  for (const o of lv.objs) {
    if (sq(o.x - x) + sq(o.z - z) > sq(r + o.r + 1.5)) continue
    if (o.kind === OBJ.ICE_WALL) {
      if (elem === 1 || elem === 5) {
        o.hp = 0 // fire melts ice at once into a water pool
        spawnObject(w, o.owner, OBJ.STEAM, o.x, o.y, o.z, 0, 2, 1, 2, 1, 1)
      } else if (elem === 3 && dmg >= 8) o.hp = 0
      else if (elem !== 4) o.hp -= dmg
    } else if (!wave && (o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR)) o.hp -= dmg * (elem === 3 ? 1.5 : 1)
  }
  if (elem === 2) {
    let hiss = 0
    for (let i = lv.fires.length - 1; i >= 0; i--) {
      const q = lv.fires[i]!
      if (sq(q.x - x) + sq(q.z - z) >= sq(r + 1.5)) continue
      if (hiss++ < 4) w.events.push({ kind: 'mix', f: -1, x: q.x, y: q.y + 0.4, z: q.z, a: 16 })
      lv.fires.splice(i, 1)
    }
    for (const ws of lv.walls) if (ws.burn > 0 && !ws.dead) ws.burn = 0
  }
  if (elem === 4) {
    for (const fr of lv.fires) if (sq(fr.x - x) + sq(fr.z - z) < sq(r + 2)) fr.t += 30
  }
}

/** The top of the terrain or of a box under (x, y, z), at most `max` metres down. Null: nothing there. */
export function floorBelow(w: World, x: number, y: number, z: number, max: number): number | null {
  const t = terrainAt(w.geo.hf, x, z)
  let best = t && t.h <= y + 0.5 && y - t.h <= max ? t.h : null
  for (const b of w.geo.obbs) {
    if (x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z || b.max.y > y + 0.5 || y - b.max.y > max) continue
    if (best === null || b.max.y > best) best = b.max.y
  }
  return best
}

/** Fire burns on a floor. In the middle of the air there is nothing that can burn. */
export function addFire(w: World, x: number, y: number, z: number, sec: number): void {
  if (w.living.fires.length >= MAX_FIRES) return
  const g = floorBelow(w, x, y, z, 1.6)
  if (g === null) return
  y = g + 0.1
  w.living.fires.push({ x, y, z, t: T(sec), spread: 24 })
}

/** deepest hole under the first floor, metres */
export const DIG_MAX = 2.6
const firstFloor = new WeakMap<object, readonly number[]>()

/** Dig a crater in the heightfield (cosine bowl). Stays for the round. */
export function crater(w: World, x: number, z: number, r: number, depth: number): void {
  const hf = w.geo.hf
  let base = firstFloor.get(hf)
  if (!base) firstFloor.set(hf, (base = hf.h.slice()))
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
      // the deeper the hole already is, the less it goes down: a long fight digs a bowl, not a pit
      const dug = base[idx]! - hf.h[idx]!
      const left = 1 - dug / DIG_MAX
      if (left <= 0) continue
      hf.h[idx] = hf.h[idx]! - depth * left * (0.5 + 0.5 * cos((d / r) * 3.141592653589793))
    }
  w.living.craters.push(x, z, r, depth)
  leaveRubble(w, x, z, Math.min(6, r * 1.8)) // the stones that were in the hole
  w.events.push({ kind: 'crater', f: -1, x, y: terrainAt(hf, x, z)?.h ?? 0, z, a: r })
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
  for (const p of w.living.props) {
    if (p.hp <= 0 || p.y < -500) continue
    const dx = p.x - e.x
    const dz = p.z - e.z
    const d = Math.sqrt(dx * dx + sq(p.y + 0.5 - e.y) + dz * dz)
    if (d > e.r + 0.4 || d < 1e-6) continue
    const k = 1 - d / (e.r + 0.4)
    const l = Math.sqrt(dx * dx + dz * dz) || 1
    const m = PROP_MASS[p.kind]!
    const v = (e.kb * (0.35 + 0.65 * k) * 40) / m
    p.vx += (dx / l) * v
    p.vz += (dz / l) * v
    p.vy += 4 + v * 0.4
    p.rest = 0
  }
  hurtWorld(w, e.x, e.y, e.z, e.r, e.dmg, 1, false, 5)
  w.events.push({ kind: 'boom', f: -1, x: e.x, y: e.y, z: e.z, a: e.r, src: 1 })
  for (let i = 0; i < e.fire; i++) addFire(w, e.x + (next(w.rng) - 0.5) * e.r, e.y - 0.5, e.z + (next(w.rng) - 0.5) * e.r, 4)
  crater(w, e.x, e.z, e.r * 0.5, 0.5)
}
