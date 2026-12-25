// Fast ways across a map, as level data: wind pads that throw a fighter along an arc, and rails to slide on.
// A ride holds the fighter on its line until he lands, jumps off, uses a Shift move, attacks or gets hit.
// Deterministic: the line is a function of the tick count. State: Living.rides (only on maps that have pads or rails).
import { ACT, type Fighter } from '../fighter'
import { BTN, type Intent } from '../input'
import { startDive } from '../movement/flow'
import type { World } from '../world'
import { wantsPad } from './nav'

/** A wind pad: stand on it and fly to (tx, ty, tz). ty is the ground there. isle: name of the place it leads to. */
export type Pad = { x: number; y: number; z: number; r: number; tx: number; ty: number; tz: number; to: string }
/** A rail: a chain of points. It carries in the direction you move along it. */
export type Rail = { name: string; pts: [number, number, number][]; speed: number; look: 'rope' | 'chain' | 'ice' | 'vine' }
/** kind 0 pad, 1 rail. at: ticks (pad) or metres along the rail. dir: 1 or -1 along the rail. */
export type Ride = { f: number; kind: number; i: number; at: number; dir: number; jumps: number; ox: number; oz: number; /** he wants to end the flight with a smash */ dive?: boolean }
export type Rides = { on: Ride[]; /** ticks until a fighter can ride again, per fighter */ wait: number[] }

const PG = 27 // gravity of the arc
const sq = (x: number): number => Math.sqrt(x)
/** Flight time of a pad in ticks. */
export function padTicks(p: Pad): number {
  const dx = p.tx - p.x
  const dz = p.tz - p.z
  return Math.round(60 * (0.95 + sq(dx * dx + dz * dz) / 40 + Math.max(0, p.ty - p.y) * 0.02))
}
/** Place on the arc after t ticks, feet. The render draws the same line. */
export function padAt(p: Pad, t: number): [number, number, number] {
  const T = padTicks(p) / 60
  const s = t / 60
  const k = s / T
  const v0 = (p.ty - p.y + 0.5 * PG * T * T) / T
  return [p.x + (p.tx - p.x) * k, p.y + v0 * s - 0.5 * PG * s * s, p.z + (p.tz - p.z) * k]
}

const lens = new WeakMap<Rail, number[]>()
/** Metres from the start to each point of the rail. */
export function railLen(r: Rail): number[] {
  let l = lens.get(r)
  if (l) return l
  l = [0]
  for (let k = 1; k < r.pts.length; k++) {
    const a = r.pts[k - 1]!
    const b = r.pts[k]!
    l.push(l[k - 1]! + sq((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2])))
  }
  lens.set(r, l)
  return l
}
/** Point and direction (unit) at d metres: [x, y, z, dx, dy, dz]. */
export function railAt(r: Rail, d: number): [number, number, number, number, number, number] {
  const l = railLen(r)
  let k = 0
  while (k < l.length - 2 && l[k + 1]! < d) k++
  const a = r.pts[k]!
  const b = r.pts[k + 1]!
  const s = l[k + 1]! - l[k]!
  const t = (d - l[k]!) / s
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, (b[0] - a[0]) / s, (b[1] - a[1]) / s, (b[2] - a[2]) / s]
}

export const makeRides = (n: number): Rides => ({ on: [], wait: Array.from({ length: n }, () => 0) })
export const riding = (w: World, f: Fighter): Ride | undefined => w.living.rides?.on.find(r => r.f === f.id)

/** On a wind pad flight the attack keys and C mean one thing: come down as a smash. They do not end the flight. */
export function padInput(w: World, f: Fighter, i: Intent): Intent {
  const q = riding(w, f)
  if (!q || q.kind !== 0) return i
  const keys = BTN.LIGHT | BTN.HEAVY | BTN.CROUCH
  if (i.buttons & ~f.prevButtons & keys && q.at > 8) q.dive = true
  return i.buttons & keys ? { ...i, buttons: i.buttons & ~keys } : i
}

const free = (f: Fighter): boolean => f.act === ACT.NONE && f.fly === 0 && (f.state === 'air' || f.state === 'ground' || f.state === 'slide' || f.state === 'roll')

function startPad(w: World, f: Fighter, i: number): void {
  const p = w.level.pads![i]!
  f.state = 'air'
  f.st = 0
  f.grounded = false
  f.coyote = 0
  f.jumpBuf = 0
  f.jumpCut = false
  f.airJumps = Math.max(1, f.airJumps)
  f.airTopY = f.pos.y
  const q: Ride = { f: f.id, kind: 0, i, at: 0, dir: 1, jumps: f.airJumps, ox: f.pos.x - p.x, oz: f.pos.z - p.z }
  w.living.rides!.on.push(q)
  carry(w, f, q) // the speed for the next step
  w.events.push({ kind: 'pad', f: f.id, x: p.x, y: p.y, z: p.z, a: i })
}

function tryRail(w: World, f: Fighter, i: number, r: Rail): boolean {
  const l = railLen(r)
  for (let k = 0; k + 1 < r.pts.length; k++) {
    const a = r.pts[k]!
    const b = r.pts[k + 1]!
    if (f.pos.x < Math.min(a[0], b[0]) - 1.2 || f.pos.x > Math.max(a[0], b[0]) + 1.2 || f.pos.z < Math.min(a[2], b[2]) - 1.2 || f.pos.z > Math.max(a[2], b[2]) + 1.2) continue
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
    const L = l[k + 1]! - l[k]!
    const t = ((f.pos.x - a[0]) * dx + (f.pos.y - a[1]) * dy + (f.pos.z - a[2]) * dz) / (L * L)
    if (t < 0 || t > 1) continue
    const ex = f.pos.x - a[0] - dx * t, ey = f.pos.y - a[1] - dy * t, ez = f.pos.z - a[2] - dz * t
    if (ex * ex + ez * ez > 0.9 || ey > 0.55 || ey < -0.7) continue
    const along = (f.vel.x * dx + f.vel.y * dy + f.vel.z * dz) / L
    // from a stand the rail goes downhill
    const dir = along > 1.5 ? 1 : along < -1.5 ? -1 : dy <= 0 ? 1 : -1
    const at = l[k]! + t * L
    const left = dir > 0 ? l[l.length - 1]! - at : at
    if (left < 2.5) continue
    const q: Ride = { f: f.id, kind: 1, i, at, dir, jumps: 0, ox: 0, oz: 0 }
    f.vel.y = 0
    w.living.rides!.on.push(q)
    carry(w, f, q)
    w.events.push({ kind: 'rail', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: i })
    return true
  }
  return false
}

/** Move one rider. False: the ride is over. */
function carry(w: World, f: Fighter, q: Ride): boolean {
  if (f.act !== ACT.NONE || f.kbT > 0 || f.hitstop > 0) return false
  if (q.kind === 0) {
    const p = w.level.pads![q.i]!
    const T = padTicks(p)
    if (q.dive && q.at > T * 0.52 && f.state === 'air') {
      startDive(w, f, { x: p.tx, y: p.ty, z: p.tz })
      return false
    }
    if (f.state !== 'air' || f.airJumps < q.jumps || (f.grounded && q.at > 4) || q.at >= T + 30) return false
    // the speed that puts him on the line at the next tick; his keys can push him a little to the side near the end
    const [x, y, z] = padAt(p, q.at + 1)
    const k = q.at < T * 0.8 ? 0.25 : 0
    const fade = Math.max(0, 1 - q.at / 30)
    f.vel.y = (y - f.pos.y) * 60
    if (k > 0 || q.at < T * 0.8) {
      const vx = ((p.tx - p.x) / T) * 60
      const vz = ((p.tz - p.z) / T) * 60
      f.vel.x = vx + (x + q.ox * fade - f.pos.x) * 60 * k * 0.4
      f.vel.z = vz + (z + q.oz * fade - f.pos.z) * 60 * k * 0.4
    }
    f.gravMul = 0
    f.jumpCut = false
    // no landing roll damage of any kind: the wind sets him down
    f.airTopY = Math.min(f.airTopY, f.pos.y + 5)
    q.at += 1
    return true
  }
  const r = w.level.rails![q.i]!
  const l = railLen(r)
  const end = l[l.length - 1]!
  if (f.state !== 'air' && f.state !== 'slide' && f.state !== 'ground') return false
  const before = railAt(r, q.at)
  if (f.vel.y > Math.max(0, before[4] * q.dir * r.speed) + 4) return false // he jumped off
  q.at += (q.dir * r.speed) / 60
  const over = q.at <= 0 || q.at >= end
  const [x, y, z, dx, dy, dz] = railAt(r, Math.min(end, Math.max(0, q.at)))
  f.pos.x = x
  f.pos.y = y
  f.pos.z = z
  f.vel.x = dx * q.dir * r.speed
  f.vel.y = dy * q.dir * r.speed
  f.vel.z = dz * q.dir * r.speed
  const h = sq(dx * dx + dz * dz) || 1
  f.modeX = (dx * q.dir) / h
  f.modeZ = (dz * q.dir) / h
  f.modeSpeed = r.speed
  f.airJumps = 1
  f.airTopY = y
  f.gravMul = 0
  if (over) {
    // a hop at the end
    f.state = 'air'
    f.st = 0
    f.grounded = false
    f.vel.y = 7
    // up the rail he steps off, he does not shoot over the top
    if (dy * q.dir > 0) {
      f.vel.x *= 0.05
      f.vel.z *= 0.05
    }
    f.gravMul = 1
    return false
  }
  f.state = 'slide'
  f.st = 2
  f.grounded = true
  return true
}

/** Once per tick, after all fighters moved. */
export function stepRides(w: World): void {
  const st = w.living.rides
  if (!st) return
  for (let k = 0; k < st.on.length; k++) {
    const q = st.on[k]!
    const f = w.fighters[q.f]
    if (f && f.act !== ACT.DEAD && carry(w, f, q)) continue
    st.on.splice(k--, 1)
    st.wait[q.f] = q.kind === 0 ? 20 : 26
  }
  const pads = w.level.pads ?? []
  const rails = w.level.rails ?? []
  for (const f of w.fighters) {
    if ((st.wait[f.id] ?? 0) > 0) {
      st.wait[f.id] = st.wait[f.id]! - 1
      continue
    }
    if (f.act === ACT.DEAD || !free(f) || f.arc.n > 0 || st.on.some(q => q.f === f.id)) continue
    if (f.grounded) {
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i]!
        const dx = f.pos.x - p.x
        const dz = f.pos.z - p.z
        if (dx * dx + dz * dz > p.r * p.r || Math.abs(f.pos.y - p.y) > 0.7) continue
        if (f.bot > 0 && !wantsPad(w, f)) break
        startPad(w, f, i)
        break
      }
    }
    if (f.state === 'slide' && f.grounded) continue
    if (f.vel.y > 3) continue
    for (let i = 0; i < rails.length; i++) if (tryRail(w, f, i, rails[i]!)) break
  }
}
