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
import { deal, alive } from './combat'
import { lockOn } from '../abilities/engine'

export const MOVES = {
  buffer: 8, // ticks a press waits for a cancel window
  tap: 7, // heavy key released inside this many ticks = melee heavy, else the charged bolt
  dashSpeed: 8, // m/s: a light press at this ground speed is the dash attack
  launcherPitch: 0.35, // rad of aim up that makes a heavy tap a launcher
  assistRange: 3.2,
  juggleMax: 7,
  jugDmg: 0.14, // damage lost per juggle hit
  jugDmgMin: 0.3,
  jugLift: 0.12, // lift lost per juggle hit
  jugLiftMin: 0.4,
  jugGrav: 0.18, // gravity added per juggle hit
  jugGravMax: 2.4,
  jugReset: 70, // ticks without a hit on the floor before the count resets
  finisherKb: 13,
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

/** Start a move. `pre` ticks of the timeline have already run (a heavy tap). */
export function startMove(w: World, f: Fighter, kind: MoveKind, idx: number, yaw: number, pre = 0): void {
  const ms = movesOf(f)!
  const m = moveOf(ms, kind, idx)
  const hc = heroCombat(f.hero)
  f.act = ACT.ATTACK
  f.actT = pre
  f.atkK = MOVE_KINDS.indexOf(kind)
  f.atkI = kind === 'light' ? Math.min(idx, ms.light.length - 1) : 0
  f.atkConn = false
  f.atkHi = -1
  f.hitMask = 0
  f.lightBuf = false
  f.bufL = 0
  f.bufH = 0
  f.charge = 0
  // aim assist: turn to a near target in front
  const t = lockOn(w, f, yaw, MOVES.assistRange, 0.9)
  if (t) {
    const dx = t.pos.x - f.pos.x
    const dz = t.pos.z - f.pos.z
    f.facing = atan2(-dx, -dz)
  } else f.facing = yaw
  const fx = -sin(f.facing)
  const fz = -cos(f.facing)
  if (m.lunge) {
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
  if (m.armor) f.invuln = Math.max(f.invuln, tk(m.armor))
  w.events.push({ kind: 'swing', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: kind === 'light' ? f.atkI : 3 + f.atkK })
}

function chooseHeavy(f: Fighter, i: Intent): MoveKind {
  if (!f.grounded) return 'slam'
  if (Math.max(aimPitchRad(i), f.aimPitch) > MOVES.launcherPitch) return 'launcher'
  return 'heavy'
}

/** Start a basic move from a free state. Returns true if a move began. */
export function startFromFree(w: World, f: Fighter, i: Intent, pressed: number, yaw: number): boolean {
  const ms = movesOf(f)
  if (!ms) return false
  if (pressed & BTN.LIGHT || (f.bufL > 0 && f.act === ACT.NONE) || (i.buttons & BTN.LIGHT && f.chain > 0)) {
    const hs = Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z)
    if (!f.grounded) startMove(w, f, 'airLight', 0, yaw)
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
  if (pressed & BTN.LIGHT) f.bufL = MOVES.buffer
  if (pressed & BTN.HEAVY) f.bufH = MOVES.buffer
  if (pressed & BTN.JUMP) f.bufJ = MOVES.buffer
  if (f.bufL > 0) f.bufL -= 1
  if (f.bufH > 0) f.bufH -= 1
  if (f.bufJ > 0) f.bufJ -= 1
  const ts = moveSec(f)
  // --- hits
  let free = 0
  for (let hi = 0; hi < m.hits.length; hi++) {
    const h = m.hits[hi]!
    if (ts < h.t0 || ts >= h.t1 + 1e-6) continue
    if (f.atkHi !== hi) {
      f.atkHi = hi
      f.hitMask = 0
      const cp = hitCapsule(f, h, ts)
      hurtWorld(w, cp.b[0], cp.b[1], cp.b[2], Math.max(0.6, h.r + 0.3), h.damage * hc.damage, 0)
    }
    sweepHit(w, f, m, h, ts)
  }
  // --- cancel windows
  let canceled = false
  if (m.cancels) {
    for (const c of m.cancels) {
      if (ts < c.from || ts > c.to) continue
      if (c.onHit !== false && !f.atkConn) continue
      free = BTN.JUMP | BTN.DASH | BTN.SHIFT
      // jump and dash cancels end the move; the movement code sees the press
      if (f.bufJ > 0 || pressed & (BTN.DASH | BTN.SHIFT)) {
        endAttack(f, m)
        return { mv: 1, free }
      }
      if (f.bufL > 0 || f.bufH > 0) {
        let next: MoveKind | null = null
        if (f.bufH > 0) next = chooseHeavy(f, i)
        else if (!f.grounded) next = 'airLight'
        else next = 'light'
        if (next && c.into.includes(next)) {
          let ni = 0
          if (next === 'light') ni = kind === 'light' ? f.atkI + 1 : 0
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
    const rr = h.r + C.target_radius * 0.8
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
  let dmg = h.damage * hc.damage
  let kb = h.kb * hc.knockback
  let up = h.up ?? 0
  const air = t.state === 'launched' || (!t.grounded && t.state !== 'ground')
  if (air) {
    // juggle: weaker with every hit
    const j = t.juggle
    dmg *= Math.max(MOVES.jugDmgMin, 1 - MOVES.jugDmg * j)
    up *= Math.max(MOVES.jugLiftMin, 1 - MOVES.jugLift * j)
    if (j >= MOVES.juggleMax - 1) {
      kb = Math.max(kb, MOVES.finisherKb)
      up = 0
    }
    t.juggle = j + 1
    t.jugT = 0
  }
  const wasLaunched = t.state === 'launched'
  const before = t.hp + t.formHp
  deal(w, f, t, dmg, kx, kz, kb, up, tk(h.stun ?? 0.3), tk(h.stop ?? 0.06), !!h.heavy)
  if (t.hp + t.formHp >= before && t.act !== ACT.STAGGER && t.state !== 'launched') return // guarded or armoured: no reaction change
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
  void wasLaunched
  // hit reaction by direction and height
  const dy = cy - t.pos.y
  t.reactH = dy < 0.7 ? 0 : dy > 1.3 ? 2 : 1
  emitFx(w, t, f, cx, cy, cz, dmg)
  void m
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
  if (f.juggle > 0) {
    f.jugT += 1
    if (!f.grounded && f.state !== 'ground') {
      f.gravMul *= 1 + Math.min(MOVES.jugGravMax - 1, MOVES.jugGrav * f.juggle)
    } else if (f.state === 'ground' && f.launchT <= 0 && f.downT <= 0 && f.jugT > MOVES.jugReset) f.juggle = 0
  }
}

/** Cancel an attack because the fighter was hit. */
export function breakAttack(f: Fighter): void {
  f.bufL = f.bufH = f.bufJ = 0
  f.atkConn = false
  f.atkHi = -1
}

export const ticksOf = ticks
