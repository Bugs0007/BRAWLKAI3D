// Move engine (M4). Runs the data timelines of src/data/heroes/moves.ts:
// - a move is ACT.ATTACK; actT counts ticks; the timeline second is actT x attack_speed / 60
// - every tick each active hit sweeps a capsule (base to a moving tip, fighter space)
//   against the target capsules; a target is hit once per hit keyframe
// - an input buffer (8 ticks) and cancel windows chain moves; a hit opens hit cancels
// - juggle: every hit on an airborne target counts; damage and lift fall off and gravity
//   grows, so a juggle always ends; the 7th hit knocks the target away
// Pure and deterministic. The render reads the same data to show the volumes.
import { ACT, type Fighter } from '../fighter'
import { cos, sin, atan2 } from '../dmath'
import { BTN, aimPitchRad, type Intent } from '../input'
import type { World } from '../world'
import { combat as C, heroCombat, ticks } from './tuning'
import { heroDef } from '../../data/heroes'
import { MOVE_KINDS, baseOf, moveOf, tk, type Hit, type Move, type MoveKind, type MoveSet } from '../../data/heroes/moves'
import { hurtWorld } from '../level/living'
import { meleeForce } from '../level/force'
import { deal, alive } from './combat'
import { FROM, tally } from './tally'
import { lockOn } from '../abilities/engine'
import { meant } from './aim'
import { punchRocks, thump } from '../abilities/rocks'
import { blowAway } from './crit'
import { startGrab } from './grab'
import { hangUp } from '../physics/launch'
import { stopTicks, THROW, throwFar } from '../physics/throw'

export const MOVES = {
  buffer: 8, // ticks a press waits for a cancel window
  tap: 13, // heavy key released inside this many ticks = melee heavy, else the charged bolt. A normal click is 6 to 10 ticks long
  // a player who attacks from further away runs to his enemy first: no blow into the air in front of him
  hunt: 9.5, // metres
  huntCone: 1.35, huntNear: 5, // rad; nearer than this he finds him nearly all around
  huntUp: 6.5, // metres up or down
  rush: 26, // ticks at most
  rushSpeed: 25, // m/s
  rushEnd: 1.55, // metres: here the blow starts
  sure: 0.45, // metres: the blow reaches this much further to the enemy it means
  dashSpeed: 8, // m/s: a light press at this ground speed is the dash attack
  launcherPitch: 0.35, // rad of aim up that makes a heavy tap a launcher
  assistRange: 3.6,
  // the step of an attack fits the real distance: it ends `gap` metres from the target when the hit comes out
  closeLight: 5, // metres: a light hit finds a target this far away
  closeHeavy: 6.5, // heavy hits, finishers, dash attack
  cone: 1.15, // rad to each side of the view in which a blow finds its target
  nearCone: 2.4, // the same for somebody nearer than `near` metres: nearly all around
  near: 3,
  up: 4.5, // metres: in the air he goes up or down this far to his target
  hop: 3.4, // metres: from the ground a light blow jumps up to an enemy who hangs above
  gap: 1.15,
  closeSpeed: 19, // m/s, the fastest step
  track: 0.16, // rad per tick: the turn to the target before the hit
  juggleMax: 7,
  fist: 1, // all blows and grabs
  jugDmg: 0.14, // damage lost per juggle hit
  jugDmgMin: 0.3,
  jugLift: 0.12, // lift lost per juggle hit
  jugLiftMin: 0.4,
  jugGrav: 0.18, // gravity added per juggle hit
  jugGravMax: 2.4,
  jugReset: 70, // ticks without a hit on the floor before the count resets
  finisherKb: 13,
  airHold: 170, // ticks of own air hold for attacks in one jump, so nobody floats for ever
  airString: 4, // air hits after a launch: the last one throws the enemy away
  follow: 40, // ticks to reach a launched enemy
  wake: 24, // ticks of get-up invulnerability
  counterWindow: 18, // ticks after a block in which a guard counter may start
} as const

/** Survey switch: false runs the old shared light string (the balance survey 'before'). */
export const moveCfg = { on: true }
export const movesOf = (f: Fighter): MoveSet | undefined => (moveCfg.on ? heroDef(f.hero).moves : undefined)
export const currentMove = (f: Fighter): Move | null => {
  const ms = movesOf(f)
  if (!ms || f.act !== ACT.ATTACK) return null
  return moveOf(ms, MOVE_KINDS[f.atkK]!, f.atkI)
}

/** Fighter-space point to world space. x right, y up, z forward. */
export function worldPt(f: Fighter, p: readonly [number, number, number], out: { x: number; y: number; z: number }): void {
  const s = sin(f.facing)
  const c = cos(f.facing)
  out.x = f.pos.x + c * p[0] - s * p[2] * 1
  out.y = f.pos.y + p[1]
  out.z = f.pos.z - s * p[0] - c * p[2]
}
// facing 0 looks down -z: forward = (-sin, -cos), right = (cos, -sin). world = pos + right*x + fwd*z
// => x: c*px + (-s)*pz, z: (-s)*px + (-c)*pz. (matches the lines above)

const lerp3 = (a: readonly number[], b: readonly number[], u: number): [number, number, number] => [a[0]! + (b[0]! - a[0]!) * u, a[1]! + (b[1]! - a[1]!) * u, a[2]! + (b[2]! - a[2]!) * u]

/** Timeline second of the fighter's running move (attack speed scales it). */
export const moveSec = (f: Fighter): number => (f.actT * heroCombat(f.hero).attack_speed) / 60

/** Capsule (base, tip) of a hit at timeline second ts, in world space, with the hero reach scale. */
export function hitCapsule(f: Fighter, h: Hit, ts: number): { a: [number, number, number]; b: [number, number, number]; r: number } {
  const span = Math.max(1e-4, h.t1 - h.t0)
  const u = Math.min(1, Math.max(0, (ts - h.t0) / span))
  const hc = heroCombat(f.hero)
  const base = baseOf(h)
  const tip = lerp3(h.from, h.to, u)
  // reach scale: the tip moves away from the base by the hero reach stat
  const k = hc.reach
  const t2: [number, number, number] = [base[0] + (tip[0] - base[0]) * k, base[1] + (tip[1] - base[1]) * (k > 1 ? 1 + (k - 1) * 0.3 : k), base[2] + (tip[2] - base[2]) * k]
  const o = { x: 0, y: 0, z: 0 }
  worldPt(f, base, o)
  const a: [number, number, number] = [o.x, o.y, o.z]
  worldPt(f, t2, o)
  return { a, b: [o.x, o.y, o.z], r: h.r }
}

/** Squared distance between segments P1-Q1 and P2-Q2 (Ericson, Real-Time Collision Detection). */
export function segSegDist2(p1: readonly number[], q1: readonly number[], p2: readonly number[], q2: readonly number[]): number {
  const d1x = q1[0]! - p1[0]!, d1y = q1[1]! - p1[1]!, d1z = q1[2]! - p1[2]!
  const d2x = q2[0]! - p2[0]!, d2y = q2[1]! - p2[1]!, d2z = q2[2]! - p2[2]!
  const rx = p1[0]! - p2[0]!, ry = p1[1]! - p2[1]!, rz = p1[2]! - p2[2]!
  const a = d1x * d1x + d1y * d1y + d1z * d1z
  const e = d2x * d2x + d2y * d2y + d2z * d2z
  const f = d2x * rx + d2y * ry + d2z * rz
  let s: number, t: number
  const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
  if (a <= 1e-9 && e <= 1e-9) {
    s = t = 0
  } else if (a <= 1e-9) {
    s = 0
    t = clamp(f / e)
  } else {
    const c = d1x * rx + d1y * ry + d1z * rz
    if (e <= 1e-9) {
      t = 0
      s = clamp(-c / a)
    } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z
      const den = a * e - b * b
      s = den > 1e-9 ? clamp((b * f - c * e) / den) : 0
      t = (b * s + f) / e
      if (t < 0) {
        t = 0
        s = clamp(-c / a)
      } else if (t > 1) {
        t = 1
        s = clamp((b - c) / a)
      }
    }
  }
  const cx = p1[0]! + d1x * s - (p2[0]! + d2x * t)
  const cy = p1[1]! + d1y * s - (p2[1]! + d2y * t)
  const cz = p1[2]! + d1z * s - (p2[2]! + d2z * t)
  return cx * cx + cy * cy + cz * cz
}

/** Capsule of a fighter's body for hit tests. */
const bodyA = (t: Fighter): [number, number, number] => [t.pos.x, t.pos.y + 0.35, t.pos.z]
const bodyB = (t: Fighter): [number, number, number] => [t.pos.x, t.pos.y + 1.45, t.pos.z]

const emitFx = (w: World, t: Fighter, a: Fighter, x: number, y: number, z: number, dmg: number): void => {
  w.events.push({ kind: 'hitfx', f: t.id, x, y, z, a: dmg, src: a.id })
}

/** The run to the enemy is for players. A bot walks to him and picks his moment. */
const hunts = (f: Fighter): boolean => f.bot === 0 && f.clone === 0

/** One tick of the run to the enemy. false: he is there, or it takes too long. The blow starts now. */
function rush(w: World, f: Fighter): boolean {
  const t = f.atkV > 0 ? w.fighters[f.atkV - 1] : undefined
  f.rushN -= 1
  if (!t || !alive(t) || f.rushN <= 0) return false
  const dx = t.pos.x - f.pos.x, dy = t.pos.y - f.pos.y, dz = t.pos.z - f.pos.z, d = Math.sqrt(dx * dx + dz * dz)
  if (d > 0.05) f.facing = atan2(-dx, -dz)
  if (d <= MOVES.rushEnd && Math.abs(dy) < 1.1) return false
  const v = Math.min(MOVES.rushSpeed, Math.max(0, d - MOVES.gap) * 60)
  f.kbX = d > 0.05 ? (dx / d) * v : 0
  f.kbZ = d > 0.05 ? (dz / d) * v : 0
  f.kbT = 2
  // he is in the air, or higher up: up to him
  if (!f.grounded || (dy > 1.1 && !t.grounded)) {
    if (f.grounded) {
      f.state = 'air'
      f.st = 0
      f.grounded = false
      f.airTopY = f.pos.y
    }
    const y = f.pos.y + Math.max(-0.42, Math.min(0.42, dy))
    hangUp(f, 3, y)
  }
  return true
}

/** Start a move. `pre` ticks of the timeline have already run (a heavy tap). */
export function startMove(w: World, f: Fighter, kind: MoveKind, idx: number, yaw: number, pre = 0): void {
  const ms = movesOf(f)!
  const m = moveOf(ms, kind, idx)
  const hc = heroCombat(f.hero)
  f.act = ACT.ATTACK
  f.actT = pre
  f.atkK = MOVE_KINDS.indexOf(kind)
  f.atkI = kind === 'light' ? Math.min(idx, ms.light.length - 1) : kind === 'airLight' ? idx % Math.max(1, ms.air?.length ?? 1) : 0
  f.atkConn = false
  f.atkHi = -1
  f.hitMask = 0
  f.lightBuf = false
  f.bufL = 0
  f.bufH = 0
  f.charge = 0
  // aim assist: turn to a near target in front
  const big = kind !== 'airLight' && !(kind === 'light' && idx < ms.light.length - 1)
  const own = hunts(f)
  const t = own
    ? meant(w, f, yaw, MOVES.hunt, MOVES.huntCone, MOVES.nearCone, MOVES.huntNear, MOVES.huntUp)
    : meant(w, f, yaw, big ? MOVES.closeHeavy : MOVES.closeLight, MOVES.cone, MOVES.nearCone, MOVES.near)
  f.atkV = t ? t.id + 1 : 0
  f.rushN = f.rushA = 0
  if (t) {
    const dx = t.pos.x - f.pos.x
    const dz = t.pos.z - f.pos.z
    f.facing = atan2(-dx, -dz)
  } else f.facing = yaw
  const fx = -sin(f.facing)
  const fz = -cos(f.facing)
  if (t && !f.clone && m.hits.length > 0) {
    // close the gap: arrive just as the hit comes out
    const dx = t.pos.x - f.pos.x
    const dz = t.pos.z - f.pos.z
    const need = Math.sqrt(dx * dx + dz * dz) - MOVES.gap
    const n = Math.max(3, Math.round((m.hits[0]!.t0 / hc.attack_speed) * 60) - pre)
    // knockback speed falls by 0.94 each tick: this is the distance factor of n ticks
    let k = 0
    for (let i = 0, q = 1; i < n; i++, q *= 0.94) k += q / 60
    const v = need <= 0 ? 0 : Math.min(MOVES.closeSpeed, need / k)
    // too far for the build-up, or he is up there: run to him first
    if (own && (need > k * MOVES.closeSpeed * 0.8 || Math.abs(t.pos.y - f.pos.y) > 1.3) && kind !== 'slam') {
      f.rushN = MOVES.rush
      w.events.push({ kind: 'lunge', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: need, src: t.id })
    }
    // who goes in is not stopped by a jab: light blows hurt him, but his attack comes
    if (own && (kind !== 'light' || f.atkI === 0) && kind !== 'airLight') f.rushA = 1
    f.kbX = fx * v
    f.kbZ = fz * v
    f.kbT = n
  } else if (m.lunge) {
    const v = m.lunge * hc.attack_speed
    if (f.grounded) {
      f.kbX = fx * v
      f.kbZ = fz * v
      f.kbT = tk(m.lungeT ?? 0.12)
    } else {
      f.vel.x = fx * v * 0.7
      f.vel.z = fz * v * 0.7
    }
  }
  if (!f.grounded && kind !== 'slam' && f.hangN < MOVES.airHold) {
    // in the air: stay up for the whole move, at the height of a near enemy
    const n = Math.round((m.dur / hc.attack_speed) * 60) + 6
    const dy = t ? t.pos.y - f.pos.y : 9
    hangUp(f, n, t && !t.grounded && Math.abs(dy) < MOVES.up ? t.pos.y : undefined)
    f.hangN += n
  }
  if (kind === 'slam') {
    // both wait in the air until the blow lands, then the dive starts
    const n = Math.ceil((m.hits[0]!.t1 / hc.attack_speed) * 60) - pre
    f.hang = 0
    if (t && !t.grounded && Math.abs(t.pos.y - f.pos.y) < 3) {
      hangUp(f, n, t.pos.y + 0.3)
      if (t.hang > 0) hangUp(t, n + 4)
    } else if (!f.grounded) hangUp(f, Math.round(n * 0.6))
  }
  if (m.armor) f.invuln = Math.max(f.invuln, tk(m.armor))
  w.events.push({ kind: 'swing', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: kind === 'light' ? Math.min(2, f.atkI) : 3 + f.atkK })
}

/** Two light hits in a row on one enemy open the launcher (one hit for heroes with a two-step string). */
export function launchReady(f: Fighter): boolean {
  const ms = movesOf(f)
  return ms !== undefined && f.strN >= Math.min(2, ms.light.length - 1)
}

function chooseHeavy(f: Fighter, i: Intent): MoveKind {
  if (!f.grounded) return 'slam'
  if (Math.max(aimPitchRad(i), f.aimPitch) > MOVES.launcherPitch) return 'launcher'
  if (launchReady(f)) return 'launcher'
  return 'heavy'
}

/** An enemy hangs in the air right above: the light blow from the ground jumps up to him. */
function hop(w: World, f: Fighter, yaw: number): boolean {
  const t = f.clone ? null : meant(w, f, yaw, MOVES.closeLight, MOVES.cone, MOVES.nearCone, MOVES.near)
  if (!t || t.grounded || t.crit > 0) return false
  const dy = t.pos.y - f.pos.y
  if (dy < 1.4 || dy > MOVES.hop) return false
  f.state = 'air'
  f.st = 0
  f.grounded = false
  f.airTopY = f.pos.y
  return true
}

/** Start a basic move from a free state. Returns true if a move began. */
export function startFromFree(w: World, f: Fighter, i: Intent, pressed: number, yaw: number): boolean {
  const ms = movesOf(f)
  if (!ms) return false
  if (pressed & BTN.LIGHT || (f.bufL > 0 && f.act === ACT.NONE) || (i.buttons & BTN.LIGHT && f.chain > 0)) {
    const hs = Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z)
    if (!f.grounded || hop(w, f, yaw)) startMove(w, f, 'airLight', 0, yaw)
    else if (hs >= MOVES.dashSpeed && f.chain <= 0) startMove(w, f, 'dashAtk', 0, yaw)
    else startMove(w, f, 'light', f.chain > 0 ? f.combo : 0, yaw)
    return true
  }
  return false
}

/** Heavy tap: called by the charge state when the key is released early. */
export function startHeavyTap(w: World, f: Fighter, i: Intent, yaw: number): void {
  startMove(w, f, chooseHeavy(f, i), 0, yaw, Math.min(f.charge, 6))
}

/** One tick of a running move. Returns the movement scale. */
export function attackTick(w: World, f: Fighter, i: Intent, pressed: number, yaw: number): { mv: number; free: number } {
  const ms = movesOf(f)!
  const kind = MOVE_KINDS[f.atkK]!
  const m = moveOf(ms, kind, f.atkI)
  const hc = heroCombat(f.hero)
  // a held button keeps the string of a bot going. For a player it is the grab (grab.ts)
  if (pressed & BTN.LIGHT) f.bufL = MOVES.buffer
  else if (f.bot > 0 && i.buttons & BTN.LIGHT && f.atkConn && f.actT > 6) f.bufL = Math.max(f.bufL, 2)
  if (pressed & BTN.HEAVY) f.bufH = MOVES.buffer
  if (pressed & BTN.JUMP) f.bufJ = MOVES.buffer
  if (f.bufL > 0) f.bufL -= 1
  if (f.bufH > 0) f.bufH -= 1
  if (f.bufJ > 0) f.bufJ -= 1
  const ts = moveSec(f)
  // both buttons at once, or the grab button in the first moment of a blow or after it has landed
  if (!f.clone && (f.actT <= 4 || f.atkConn) && ((pressed & BTN.GRAB) !== 0 || (f.actT <= 4 && (pressed & (BTN.LIGHT | BTN.HEAVY)) !== 0 && (i.buttons & (BTN.LIGHT | BTN.HEAVY)) === (BTN.LIGHT | BTN.HEAVY)))) {
    startGrab(w, f, yaw)
    return { mv: 0.3, free: 0 }
  }
  // --- the run to the enemy: the clock of the blow stands still
  if (f.rushN > 0) {
    if (rush(w, f)) return { mv: 0, free: 0 }
    // he stands in front of the enemy, he does not slide through him
    f.rushN = 0
    f.kbX = f.kbZ = f.kbT = 0
    f.vel.x = f.vel.z = 0
  }
  if (f.rushA > 0 && (m.hits.length === 0 || ts >= m.hits[0]!.t1)) f.rushA = 0
  // --- before the hit: keep the target in front, and do not run through it
  if (m.hits.length > 0 && ts < m.hits[0]!.t0 && kind !== 'counter') {
    const q = f.atkV > 0 && hunts(f) ? w.fighters[f.atkV - 1] : undefined
    const t = q && alive(q) ? q : lockOn(w, f, f.facing, MOVES.assistRange, 1.1)
    if (t) {
      const dx = t.pos.x - f.pos.x
      const dz = t.pos.z - f.pos.z
      let d = atan2(-dx, -dz) - f.facing
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      f.facing += Math.max(-MOVES.track, Math.min(MOVES.track, d))
      if (f.facing > Math.PI) f.facing -= Math.PI * 2
      if (f.facing < -Math.PI) f.facing += Math.PI * 2
      const gap = Math.sqrt(dx * dx + dz * dz)
      if (f.kbT > 0 && gap < 0.95) f.kbT = 0
      else if (!f.clone && f.actT > 2 && gap > MOVES.gap + 0.1 && gap < MOVES.closeLight) {
        // the last blow still pushes the enemy away: the step grows with it, so the build-up does not lose him
        const left = Math.max(2, (m.hits[0]!.t0 / hc.attack_speed) * 60 - f.actT)
        const v = Math.min(MOVES.closeSpeed, ((gap - MOVES.gap) / left) * 66)
        f.kbX = (dx / gap) * v
        f.kbZ = (dz / gap) * v
        f.kbT = 2
      }
    }
  }
  // --- hits
  let free = 0
  for (let hi = 0; hi < m.hits.length; hi++) {
    const h = m.hits[hi]!
    if (ts < h.t0 || ts >= h.t1 + 1e-6) continue
    if (f.atkHi !== hi) {
      f.atkHi = hi
      f.hitMask = 0
      const cp = hitCapsule(f, h, ts)
      const ev = w.events.length
      const rocky = heroDef(f.hero).rocks === true
      const blow = meleeForce(f, kind === 'heavy')
      hurtWorld(w, cp.b[0], cp.b[1], cp.b[2], Math.max(0.6, h.r + 0.3), h.damage * hc.damage * blow.k, rocky ? 3 : 0, false, blow.force + (rocky ? 0.3 : 0))
      if (rocky && !f.clone) {
        let broke = 0
        for (let q = ev; q < w.events.length; q++) if (w.events[q]!.kind === 'solid' || w.events[q]!.kind === 'shatter') broke++
        punchRocks(w, f, cp.b[0], cp.b[1], cp.b[2], broke)
        // overhead blows shake loose stones out of the floor
        if (f.grounded && m.style === 'overhead') thump(w, f, f.pos.x, f.pos.z, kind === 'heavy' ? 4 : 2)
      }
    }
    sweepHit(w, f, m, h, ts)
  }
  // --- cancel windows
  let canceled = false
  if (m.cancels) {
    for (const c of m.cancels) {
      if (ts < c.from || ts > c.to) continue
      if (c.onHit !== false && !f.atkConn) continue
      free = BTN.JUMP | BTN.SHIFT
      // jump and dash cancels end the move; the movement code sees the press
      if (f.bufJ > 0 || pressed & BTN.SHIFT) {
        endAttack(f, m)
        return { mv: 1, free }
      }
      if (f.bufH > 0 && kind === 'light' && f.atkConn && f.strN === 1 && f.grounded && !f.clone && Math.max(aimPitchRad(i), f.aimPitch) <= MOVES.launcherPitch) {
        // one hit, then heavy: he takes him
        startGrab(w, f, yaw)
        return { mv: 0.3, free: 0 }
      }
      if (f.bufL > 0 || f.bufH > 0) {
        let next: MoveKind | null = null
        if (f.bufH > 0) next = chooseHeavy(f, i)
        else if (!f.grounded) next = 'airLight'
        else next = 'light'
        if (next && c.into.includes(next)) {
          let ni = 0
          if (next === 'light' || next === 'airLight') ni = kind === next ? f.atkI + 1 : 0
          if (next === 'light' && ni >= ms.light.length) ni = 0
          f.chain = tk(m.chain ?? 0.4)
          f.combo = ni
          startMove(w, f, next, ni, yaw)
          canceled = true
          break
        }
      }
    }
  }
  if (canceled) return { mv: C.move_scale_light, free }
  // the launcher hit: fly up after the enemy (hold S to stay down)
  if (kind === 'launcher' && f.atkConn && !f.clone && i.mz > -60 && ts >= m.hits[m.hits.length - 1]!.t1) {
    const v = w.fighters[f.strV]
    if (v && alive(v) && v.state === 'launched') {
      endAttack(f, m)
      f.follow = v.id + 1
      f.followT = MOVES.follow
      f.state = 'air'
      f.st = 0
      f.grounded = false
      f.vel.y = 10
      f.kbT = 0
      f.bufH = 0
      w.events.push({ kind: 'follow', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 0, src: v.id })
      return { mv: 0, free: 0 }
    }
  }
  // the slam takes the attacker down too
  if (kind === 'slam' && !f.grounded && (f.atkConn || ts >= m.hits[0]!.t1)) {
    f.hang = 0
    f.vel.y = Math.min(f.vel.y, -20)
  }
  f.actT += 1
  if (moveSec(f) >= m.dur) endAttack(f, m)
  return { mv: m.move ?? 0.3, free }
}

function endAttack(f: Fighter, m: Move): void {
  f.act = ACT.NONE
  f.actT = 0
  if (m.kind === 'light') {
    const n = movesOf(f)!.light.length
    f.combo = f.atkI + 1 >= n ? 0 : f.atkI + 1
    f.chain = f.combo === 0 ? 0 : tk(m.chain ?? 0.4)
  }
}

function sweepHit(w: World, f: Fighter, m: Move, h: Hit, ts: number): void {
  const hc = heroCombat(f.hero)
  const dts = (heroCombat(f.hero).attack_speed) / 60
  // sample the tip at the start, middle and end of this tick so a fast swing cannot skip a target
  const caps = [hitCapsule(f, h, Math.max(h.t0, ts - dts)), hitCapsule(f, h, ts - dts * 0.5 < h.t0 ? ts : ts - dts * 0.5), hitCapsule(f, h, ts)]
  for (const t of w.fighters) {
    if (t === f || t.team === f.team || !alive(t) || t.invuln > 0 || f.hitMask & (1 << t.id)) continue
    const ta = bodyA(t)
    const tb = bodyB(t)
    const rr = h.r + C.target_radius * 0.8 + (f.atkV === t.id + 1 && hunts(f) ? MOVES.sure : 0)
    let hit = false
    let cx = 0, cy = 0, cz = 0
    for (const c of caps) {
      if (segSegDist2(c.a, c.b, ta, tb) <= rr * rr) {
        hit = true
        cx = c.b[0]
        cy = c.b[1]
        cz = c.b[2]
        break
      }
    }
    if (!hit) continue
    f.hitMask |= 1 << t.id
    f.atkConn = true
    landHit(w, f, t, m, h, cx, cy, cz)
  }
  void hc
}

function landHit(w: World, f: Fighter, t: Fighter, m: Move, h: Hit, cx: number, cy: number, cz: number): void {
  const hc = heroCombat(f.hero)
  const fx = -sin(f.facing)
  const fz = -cos(f.facing)
  let kx = t.pos.x - f.pos.x
  let kz = t.pos.z - f.pos.z
  const d = Math.sqrt(kx * kx + kz * kz)
  if (h.dir === 'fwd' || d < 0.05) {
    kx = fx
    kz = fz
  } else {
    kx /= d
    kz /= d
  }
  let dmg = h.damage * hc.damage * MOVES.fist
  let kb = h.kb * hc.knockback
  let up = h.up ?? 0
  const air = t.state === 'launched' || (!t.grounded && t.state !== 'ground')
  if (air) {
    // juggle: weaker with every hit
    const j = t.juggle
    dmg *= Math.max(MOVES.jugDmgMin, 1 - MOVES.jugDmg * j)
    up *= Math.max(MOVES.jugLiftMin, 1 - MOVES.jugLift * j)
    if (j >= MOVES.juggleMax - 1 || (m.kind === 'airLight' && !f.grounded && j >= MOVES.airString)) {
      kb = Math.max(kb, MOVES.finisherKb)
      up = 0
    }
    t.juggle = j + 1
    t.jugT = 0
  }
  // air combo: the victim stays in front of the attacker until the last hit
  const lock = air && !f.grounded && m.kind === 'airLight' && t.juggle <= MOVES.airString
  if (lock) {
    kb = 0.5
    up = 0
  } else t.hang = 0
  const before = t.hp
  // inside a string the blows are quick and the freeze is short; it grows from hit to hit until the last one, which is heavy
  const chain = (m.kind === 'light' || m.kind === 'airLight') && !h.heavy
  const stop = chain ? Math.min(7, (hc.attack_speed < 1 || f.bot === 0 ? 5 : 3) + (f.atkI >> 1)) : stopTicks(tk(h.stop ?? 0.06))
  deal(w, f, t, dmg, kx, kz, kb, up, tk(h.stun ?? 0.3), stop, !!h.heavy)
  tally.on?.(f.id, t.id, FROM.fist, before - Math.max(0, t.hp))
  if (t.act === ACT.DEAD) {
    if (h.down) t.fling[1] = -22 // into the floor, and up again
    emitFx(w, t, f, cx, cy, cz, dmg)
    return
  }
  if (t.crit > 0) {
    f.strN = 0
    emitFx(w, t, f, cx, cy, cz, dmg)
    return
  }
  if (t.hp >= before && t.act !== ACT.STAGGER && t.state !== 'launched') return // guarded or armoured: no reaction change
  if (m.kind === 'light') {
    f.strN = f.strV === t.id ? f.strN + 1 : 1
    f.strV = t.id
  } else if (m.kind === 'launcher') {
    f.strN = 0
    f.strV = t.id
  }
  if (lock) {
    const n = Math.round((m.dur / hc.attack_speed) * 60) + 16
    t.kbT = 0
    t.vel.x = (f.pos.x + fx * 1.25 - t.pos.x) * 8
    t.vel.z = (f.pos.z + fz * 1.25 - t.pos.z) * 8
    t.vel.y = 0
    hangUp(t, n, f.hang > 0 ? f.hangY : f.pos.y)
    t.stagger = Math.max(t.stagger, n)
    if (t.state === 'launched') t.launchT = Math.max(t.launchT, n)
    hangUp(f, n)
  }
  if (!air && t.state === 'launched') {
    t.juggle = 1 // the launch itself starts the juggle
    t.jugT = 0
  }
  if (h.dir === 'up') {
    t.vel.y = Math.max(t.vel.y, up || 10)
  }
  if (t.state === 'launched' || !t.grounded) {
    if (h.stun !== undefined && t.state === 'launched') {
      t.launchT = Math.max(t.launchT, tk(h.stun))
      t.stagger = Math.max(t.stagger, t.launchT)
    }
    if (h.down) {
      t.vel.y = -Math.max(18, kb * 1.2)
      t.vel.x *= 0.3
      t.vel.z *= 0.3
    }
  }
  // the last hit of an air combo: SMASH, far away and through walls
  if (m.kind === 'airLight' && !f.grounded && !lock && t.juggle > MOVES.airString && t.act !== ACT.DEAD) smash(w, f, t, fx, fz)
  // the end of a string, a dash attack, a heavy or a guard counter: he flies across the arena
  else if (!lock && !h.down && h.dir !== 'up' && t.state === 'launched') {
    const ends = m.kind === 'light' && !!h.heavy
    const p = m.kind === 'heavy' || m.kind === 'counter' ? THROW.heavy : ends || m.kind === 'dashAtk' ? THROW.ender : null
    if (p && f.actT >= 0 && h === m.hits[m.hits.length - 1]) {
      throwFar(w, t, fx, fz, { ...p, speed: p.speed * Math.max(1, Math.min(1.25, hc.knockback)) })
      if (p === THROW.heavy) {
        t.hitstop = Math.max(t.hitstop, 13)
        f.hitstop = Math.max(f.hitstop, 11)
      }
      w.events.push({ kind: 'throw', f: t.id, x: t.pos.x, y: t.pos.y, z: t.pos.z, a: p.speed, src: f.id })
    }
  }
  // hit reaction by direction and height
  const dy = cy - t.pos.y
  t.reactH = dy < 0.7 ? 0 : dy > 1.3 ? 2 : 1
  emitFx(w, t, f, cx, cy, cz, dmg)
  void m
}


/** The end of an air combo. When a wall or a house stands a little to the side, the throw goes there: it is the better show. */
export function smash(w: World, f: Fighter, t: Fighter, fx: number, fz: number): void {
  if (w.crit > 0) blowAway(w, f, t, fx, fz, THROW.smash) // the same journey: he flies, crashes, gets up
  else throwFar(w, t, fx, fz, THROW.smash)
  t.smash = THROW.smash.time
  t.hitstop = Math.max(t.hitstop, 15)
  f.hitstop = Math.max(f.hitstop, 13)
  w.events.push({ kind: 'smash', f: t.id, x: t.pos.x, y: t.pos.y, z: t.pos.z, a: THROW.smash.speed, src: f.id })
}

/** Per tick upkeep of juggle, knockdown and wake-up state. Call for every fighter before its move. */
export function juggleTick(f: Fighter): void {
  if (f.reactT < 999) f.reactT += 1
  if (f.downT > 0) {
    f.downT -= 1
    if (f.downT === 0) {
      f.wakeT = MOVES.wake
      f.invuln = Math.max(f.invuln, MOVES.wake)
      f.juggle = 0
    }
  }
  if (f.wakeT > 0) f.wakeT -= 1
  if (f.counterT > 0) f.counterT -= 1
  if (f.act === ACT.NONE && f.chain <= 0) f.strN = 0
  if (f.juggle > 0) {
    f.jugT += 1
    if (!f.grounded && f.state !== 'ground') {
      f.gravMul *= 1 + Math.min(MOVES.jugGravMax - 1, MOVES.jugGrav * f.juggle)
    } else if (f.state === 'ground' && f.launchT <= 0 && f.downT <= 0 && f.jugT > MOVES.jugReset) f.juggle = 0
  }
}

/** Cancel an attack because the fighter was hit. */
export function breakAttack(f: Fighter): void {
  f.rushN = f.rushA = f.atkV = 0
  f.bufL = f.bufH = f.bufJ = 0
  f.atkConn = false
  f.atkHi = -1
}

export const ticksOf = ticks
