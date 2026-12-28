// Grabs. A grab beats a block. The holder can hit the held one some times (light), throw him (heavy: forward, with the move keys to
// another side), throw him over the head (back), or throw him up and fly after him (jump). In the air he takes him down into the
// ground. The held one can break it in the first moment, and every press makes the hold shorter.
// Input: the grab button, light and heavy together, or heavy right after the first light hit of a string.
// Pure and deterministic. The place of the held one comes from holdAt(), the render reads the same clock (f.holdM, f.holdT).
import { ACT, type Fighter } from '../fighter'
import { atan2, cos, sin } from '../dmath'
import { BTN, type Intent } from '../input'
import { next } from '../rng'
import { terrainAt } from '../physics/geom'
import { hangUp } from '../physics/launch'
import { THROW, throwFar } from '../physics/throw'
import { addPower, dmgMul } from '../abilities/forms'
import { blastAt, lockOn } from '../abilities/engine'
import { hurtWorld } from '../level/living'
import { heroCombat } from './tuning'
import { flare } from './boom'
import { keepScene, SCENE } from './finale'
import { hurtBy } from './combat'
import { MOVES } from './moves'
import type { World } from '../world'

/** Parts of a grab: f.holdM */
export const HOLD = { reach: 0, hold: 1, beat: 2, heave: 3, over: 4, up: 5, down: 6 } as const
export const GRAB = {
  wind: 5, // ticks before the hands close
  active: 6,
  whiff: 27, // ticks of a grab that catches nobody
  range: 2.05,
  far: 4.2, // he steps this far to a target in front of him
  hold: 46, // ticks he can hold without doing something
  tech: 15, // ticks in which the held one can break it at once
  press: 7, // ticks that a later press takes from the hold
  beats: 4,
  beat: 11, // ticks of one hit
  beatHit: 5,
  heave: { ember: 17, tide: 27, gale: 27, boulder: 25, volt: 15, umbra: 27 } as Record<string, number>,
  over: 21,
  up: 13,
  down: 70, // longest fall
  dmgBeat: 5,
  dmgThrow: 14,
  again: 40, // ticks in which nobody can hold him again
} as const

const ev = (w: World, kind: 'grab' | 'grabhit' | 'grabbreak' | 'heave', f: Fighter, a: number, src: number): void => {
  w.events.push({ kind, f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a, src })
}
export const heaveT = (f: Fighter): number => GRAB.heave[f.hero] ?? 20

/** A player who keeps the light button down takes the enemy in front of him: after so many ticks, and for so long he looks for one. */
export const HOLD_LIGHT = { from: 14, until: 60 } as const

/** Counts the held button. True: now he grabs. The blow of the press comes first, the grab follows out of it. */
export function holdToGrab(w: World, f: Fighter, i: Intent, yaw: number): boolean {
  if ((i.buttons & BTN.LIGHT) === 0) {
    f.lightT = 0
    return false
  }
  if (f.lightT < 1000) f.lightT += 1
  if (f.bot > 0 || f.clone > 0 || f.lightT < HOLD_LIGHT.from || f.lightT > HOLD_LIGHT.until || f.held > 0 || f.follow > 0 || f.rushN > 0) return false
  if ((f.act !== ACT.NONE && f.act !== ACT.ATTACK) || (f.state !== 'ground' && f.state !== 'air')) return false
  const t = lockOn(w, f, yaw, GRAB.far, 1.2)
  if (!t || !can(f, t) || Math.abs(t.pos.y - f.pos.y) > 2) return false
  f.lightT = 1000
  f.rushA = f.atkV = 0
  return true
}

export function startGrab(w: World, f: Fighter, yaw: number): void {
  f.act = ACT.GRAB
  f.actT = 0
  f.holdM = HOLD.reach
  f.holdT = 0
  f.holdN = 0
  f.hold = 0
  f.charge = 0
  f.lightBuf = false
  f.bufL = f.bufH = 0
  const t = lockOn(w, f, yaw, GRAB.far, 0.7)
  f.facing = t ? atan2(-(t.pos.x - f.pos.x), -(t.pos.z - f.pos.z)) : yaw
  const d = t ? Math.sqrt((t.pos.x - f.pos.x) * (t.pos.x - f.pos.x) + (t.pos.z - f.pos.z) * (t.pos.z - f.pos.z)) : 2.6
  const v = Math.max(0, Math.min(13, (d - 0.95) * 7.4))
  f.kbX = -sin(f.facing) * v
  f.kbZ = -cos(f.facing) * v
  f.kbT = GRAB.wind + 2
  if (!f.grounded && f.hangN < MOVES.airHold) {
    const up = t && !t.grounded && Math.abs(t.pos.y - f.pos.y) < 3
    hangUp(f, GRAB.wind + GRAB.active + 2, up ? t.pos.y : undefined)
    f.hangN += GRAB.wind + GRAB.active
  }
  ev(w, 'grab', f, 0, f.id)
}

const can = (f: Fighter, t: Fighter): boolean => t !== f && t.team !== f.team && t.act !== ACT.DEAD && t.invuln <= 0 && t.held === 0 && t.crit === 0 && t.downT <= 0 && t.arc.n === 0 && t.noHold <= 0

/** Where the held one is, seen from the holder: forward, up, and how much he turns with him (radians). u: 0..1 of the part. */
export function holdAt(hero: string, m: number, u: number): { fwd: number; up: number; turn: number } {
  const e = u * u * (3 - 2 * u)
  if (m === HOLD.heave) {
    if (hero === 'tide' || hero === 'gale' || hero === 'umbra') {
      // round and round, faster and faster
      const g = u * u * (hero === 'gale' ? 1 : 1) * (2 - u)
      return { fwd: 0.95 + 1.35 * Math.min(1, u * 2.4), up: 0.1 + 0.95 * Math.min(1, u * 1.8), turn: g * Math.PI * 2 * (hero === 'gale' ? 2 : 1) }
    }
    if (hero === 'boulder') {
      const lift = Math.min(1, u / 0.42), go = Math.max(0, (u - 0.72) / 0.28)
      return { fwd: 0.9 * (1 - lift) + 1.5 * go * go, up: 0.1 + 2.05 * lift * (2 - lift) - 0.55 * go * go, turn: 0 }
    }
    return { fwd: 0.95 - 0.16 * Math.min(1, u * 1.6) + 0.1 * Math.max(0, u - 0.8), up: 0.12 + 0.1 * u, turn: 0 }
  }
  if (m === HOLD.over) {
    const a = Math.PI * 1.06 * e
    return { fwd: 1.05 * cos(a), up: 0.1 + 2.1 * sin(Math.min(Math.PI, a)) * (1 - 0.12 * u), turn: 0 }
  }
  if (m === HOLD.up) return { fwd: 0.85, up: -0.05 + 1.3 * e, turn: 0 }
  if (m === HOLD.down) return { fwd: 0.35, up: -0.75, turn: 0 }
  return { fwd: 0.92, up: 0.12, turn: 0 }
}

const go = (f: Fighter, m: number): void => {
  f.holdM = m
  f.holdT = 0
}

export function letGo(w: World, f: Fighter): void {
  const t = w.fighters[f.hold - 1]
  if (t && t.held === f.id + 1) {
    t.held = 0
    t.noHold = GRAB.again
  }
  f.hold = 0
  if (f.act === ACT.GRAB) {
    f.act = ACT.NONE
    f.actT = 0
  }
}

/** How far the holder is in this part, 0..1. */
export function grabU(f: Fighter): number {
  const m = f.holdM
  const n = m === HOLD.heave ? heaveT(f) : m === HOLD.over ? GRAB.over : m === HOLD.up ? GRAB.up : m === HOLD.beat ? GRAB.beat : m === HOLD.reach ? GRAB.whiff : 12
  return Math.min(1, f.holdT / n)
}

/** One tick of the one who holds. Returns the movement scale. */
export function grabTick(w: World, f: Fighter, i: Intent, pressed: number, yaw: number): number {
  f.actT += 1
  f.holdT += 1
  if (pressed & BTN.LIGHT) f.bufL = MOVES.buffer
  if (pressed & (BTN.HEAVY | BTN.GRAB)) f.bufH = MOVES.buffer
  if (f.bufL > 0) f.bufL -= 1
  if (f.bufH > 0) f.bufH -= 1
  if (f.holdM === HOLD.reach) {
    if (f.holdT >= GRAB.wind && f.holdT < GRAB.wind + GRAB.active) reach(w, f)
    if (f.hold === 0 && f.holdT >= GRAB.whiff) letGo(w, f)
    return f.holdT < GRAB.wind ? 0.35 : 0.12
  }
  const t = w.fighters[f.hold - 1]
  if (!t || t.held !== f.id + 1 || t.act === ACT.DEAD) {
    letGo(w, f)
    return 0.3
  }
  t.stagger = Math.max(t.stagger, 6)
  switch (f.holdM) {
    case HOLD.hold: {
      let m: number = HOLD.hold
      const toss = i.mz < -60 ? HOLD.over : HOLD.heave
      if (!f.grounded) m = HOLD.down
      else if (pressed & BTN.JUMP) m = HOLD.up
      else if (f.bufH > 0) m = toss
      else if (f.bufL > 0 || (i.buttons & BTN.LIGHT && f.holdT > 2)) {
        f.bufL = 0
        if (f.holdN >= GRAB.beats) m = toss
        else {
          f.holdN += 1
          m = HOLD.beat
        }
      } else if (f.holdT >= GRAB.hold - t.holdN) m = HOLD.heave
      if (m === HOLD.hold) return 0
      go(f, m)
      if (m === HOLD.heave) {
        // the keys choose the side: he turns there while he throws
        const mx = i.mx / 127, mz = i.mz / 127
        f.holdA = mx * mx + mz * mz > 0.2 ? yaw + atan2(-mx, mz) : yaw
        ev(w, 'heave', t, 0, f.id)
      } else if (m !== HOLD.beat) ev(w, 'heave', t, m === HOLD.over ? 1 : m === HOLD.up ? 2 : 3, f.id)
      return 0
    }
    case HOLD.beat:
      if (f.holdT === GRAB.beatHit) {
        const last = f.holdN >= GRAB.beats
        blow(w, f, t, GRAB.dmgBeat * (last ? 1.5 : 1), last ? 6 : 4)
        ev(w, 'grabhit', t, f.holdN, f.id)
      }
      if (f.holdT >= GRAB.beat) go(f, HOLD.hold)
      return 0
    case HOLD.heave: {
      const n = heaveT(f)
      // he turns to the side of the throw before he lets go
      let d = f.holdA - f.facing
      while (d > Math.PI) d -= Math.PI * 2
      while (d < -Math.PI) d += Math.PI * 2
      f.facing += Math.max(-0.24, Math.min(0.24, d))
      if (f.holdT >= n) toss(w, f, t)
      return 0
    }
    case HOLD.over:
      if (f.holdT >= GRAB.over) slamBehind(w, f, t)
      return 0
    case HOLD.up:
      if (f.holdT >= GRAB.up) {
        free(f, t)
        blow(w, f, t, GRAB.dmgThrow * 0.6, 4)
        if (t.act === ACT.DEAD) return 0
        t.state = 'launched'
        t.launchT = 50
        t.stagger = 50
        t.grounded = false
        t.st = 0
        t.vel.x = -sin(f.facing) * 1.5
        t.vel.z = -cos(f.facing) * 1.5
        t.vel.y = 14.5
        t.juggle = 1
        t.jugT = 0
        // and he flies after him: the air string goes on
        f.act = ACT.NONE
        f.actT = 0
        f.strV = t.id
        f.follow = t.id + 1
        f.followT = MOVES.follow
        f.state = 'air'
        f.st = 0
        f.grounded = false
        f.vel.y = 10
        f.kbT = 0
        w.events.push({ kind: 'follow', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 0, src: t.id })
      }
      return 0
    case HOLD.down:
      f.hang = 0
      f.vel.x *= 0.9
      f.vel.z *= 0.9
      f.vel.y = f.holdT < 8 ? 3 : -30
      if (f.holdT > 8 && (f.grounded || f.holdT >= GRAB.down)) driven(w, f, t)
      return 0
  }
  return 0
}

function reach(w: World, f: Fighter): void {
  const fx = -sin(f.facing), fz = -cos(f.facing)
  let best: Fighter | null = null, bd = 1e9
  for (const t of w.fighters) {
    if (!can(f, t)) continue
    const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.sqrt(dx * dx + dz * dz)
    if (d > GRAB.range * Math.max(1, heroCombat(f.hero).reach) || Math.abs(t.pos.y - f.pos.y) > 1.7) continue
    if (d > 0.4 && (dx * fx + dz * fz) / d < 0.35) continue
    if (d < bd) {
      bd = d
      best = t
    }
  }
  if (!best) return
  if (best.act === ACT.GRAB && best.hold === 0 && best.holdT <= GRAB.wind + GRAB.active) {
    // both reach for each other: nobody gets it
    part(w, f, best)
    return
  }
  const t = best
  // whoever he held falls out of his hands
  if (t.hold > 0) letGo(w, t)
  f.hold = t.id + 1
  t.held = f.id + 1
  t.holdT = 0
  t.holdN = 0
  t.act = ACT.STAGGER
  t.actT = 0
  t.stagger = 10
  t.cast = 0
  t.castI = -1
  t.follow = 0
  t.hang = 0
  t.kbT = 0
  t.charge = 0
  t.bufL = t.bufH = t.bufJ = 0
  t.launchT = 0
  t.state = t.grounded ? 'ground' : 'air'
  t.vel.x = t.vel.y = t.vel.z = 0
  t.lastHitBy = f.id
  t.lastHitT = 300
  f.kbT = 0
  f.vel.x = f.vel.z = 0
  f.hitstop = 5
  t.hitstop = 5
  go(f, HOLD.hold)
  ev(w, 'grab', t, 1, f.id)
}

const free = (f: Fighter, t: Fighter): void => {
  t.held = 0
  t.noHold = GRAB.again
  f.hold = 0
}

function part(w: World, f: Fighter, t: Fighter): void {
  const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, l = Math.sqrt(dx * dx + dz * dz) || 1
  for (const [q, s] of [[f, -1], [t, 1]] as const) {
    q.hold = q.held = 0
    q.noHold = GRAB.again
    q.act = ACT.NONE
    q.actT = 0
    q.stagger = 0
    q.kbX = (dx / l) * 9 * s
    q.kbZ = (dz / l) * 9 * s
    q.kbT = 12
    q.hitstop = 4
    q.invuln = Math.max(q.invuln, 14)
  }
  ev(w, 'grabbreak', t, 0, f.id)
}

function blow(w: World, f: Fighter, t: Fighter, dmg: number, stop: number): void {
  hurtBy(w, f, t, dmg * MOVES.fist * heroCombat(f.hero).damage * dmgMul(f))
  t.reactT = 0
  t.reactDir = 0
  t.reactH = 1
  addPower(f, 1)
  f.hitstop = Math.max(f.hitstop, stop)
  t.hitstop = Math.max(t.hitstop, stop)
}

function toss(w: World, f: Fighter, t: Fighter): void {
  const fx = -sin(f.facing), fz = -cos(f.facing), hc = heroCombat(f.hero)
  free(f, t)
  f.act = ACT.NONE
  f.actT = 0
  t.pos.x = f.pos.x + fx * 1.2
  t.pos.z = f.pos.z + fz * 1.2
  if (f.hero === 'ember' || f.hero === 'volt') {
    // a blast in his hands
    blastAt(w, f, t.pos.x, t.pos.y + 1, t.pos.z, 2.6, 0.1, 0, 0, 0.3, true, 0, 0, undefined, f.hero === 'volt' ? 5 : 1, 0.4)
    flare(w, f.id, t.pos.x, t.pos.y + 1, t.pos.z, 2.4, f.hero === 'volt' ? 5 : 1)
  }
  blow(w, f, t, GRAB.dmgThrow, 9)
  if (t.act === ACT.DEAD) return
  throwFar(w, t, fx, fz, { ...THROW.heavy, speed: THROW.heavy.speed * Math.max(1, Math.min(1.25, hc.knockback)), up: f.hero === 'boulder' ? 6.5 : 5 })
  t.act = ACT.STAGGER
  t.stagger = Math.max(t.stagger, t.launchT)
  w.events.push({ kind: 'throw', f: t.id, x: t.pos.x, y: t.pos.y, z: t.pos.z, a: THROW.heavy.speed, src: f.id })
}

/** Over the head into the floor behind him. He jumps up from it again and flies on. */
function slamBehind(w: World, f: Fighter, t: Fighter): void {
  const bx = sin(f.facing), bz = cos(f.facing)
  free(f, t)
  f.act = ACT.NONE
  f.actT = 0
  t.pos.x = f.pos.x + bx * 1.1
  t.pos.z = f.pos.z + bz * 1.1
  crater(w, f, t, 1.1)
  if (t.act === ACT.DEAD) return
  t.state = 'launched'
  t.st = 0
  t.grounded = false
  t.launchT = 34
  t.act = ACT.STAGGER
  t.stagger = 34
  t.vel.x = bx * 7
  t.vel.z = bz * 7
  t.vel.y = 7.5
  t.juggle = 1
  t.jugT = 0
  // he looks at his work
  f.facing = atan2(-bx, -bz)
}

/** Out of the air into the ground, the other one below. */
function driven(w: World, f: Fighter, t: Fighter): void {
  free(f, t)
  f.act = ACT.NONE
  f.actT = 0
  f.vel.x = f.vel.z = 0
  const g = terrainAt(w.geo.hf, t.pos.x, t.pos.z)
  if (g && t.pos.y < g.h) t.pos.y = g.h
  crater(w, f, t, 1.45)
  if (t.act === ACT.DEAD) return
  const fx = -sin(f.facing), fz = -cos(f.facing)
  t.state = 'launched'
  t.st = 0
  t.grounded = false
  t.launchT = 40
  t.act = ACT.STAGGER
  t.stagger = 40
  t.vel.x = fx * 6
  t.vel.z = fz * 6
  t.vel.y = 9
  t.juggle = 2
  t.jugT = 0
}

function crater(w: World, f: Fighter, t: Fighter, k: number): void {
  const elem = f.element === 'none' ? 0 : ({ fire: 1, water: 2, earth: 3, air: 4 } as Record<string, number>)[f.element] ?? 0
  blastAt(w, f, t.pos.x, t.pos.y + 0.4, t.pos.z, 2.4 + k, 0.1, 0, 0, 0.3, true, 0, 0, undefined, elem, 0.5 * k)
  flare(w, f.id, t.pos.x, t.pos.y + 0.4, t.pos.z, 1.6 + k, elem)
  hurtWorld(w, t.pos.x, t.pos.y + 0.3, t.pos.z, 1.6 * k, 30 * k, elem, true)
  blow(w, f, t, GRAB.dmgThrow * k, 10)
  w.events.push({ kind: 'groundbounce', f: t.id, x: t.pos.x, y: t.pos.y, z: t.pos.z, a: 20 * k })
}

/** The held one: his presses, and the hands of the holder that carry him. He does not move by himself. */
export function heldTick(w: World, t: Fighter, buttons: number): void {
  const f = w.fighters[t.held - 1]
  if (!f || f.hold !== t.id + 1 || f.act !== ACT.GRAB) {
    // somebody hit the holder: he drops him
    t.held = 0
    t.noHold = GRAB.again
    t.act = ACT.STAGGER
    t.stagger = 8
    return
  }
  if (f.holdM === SCENE) return // nobody gets out of a scene
  t.holdT += 1
  t.cmbGap = 0
  const pressed = buttons & ~t.prevButtons
  const early = t.holdT <= GRAB.tech && f.holdM <= HOLD.beat && f.holdN === 0
  let brk = false
  if (pressed & (BTN.LIGHT | BTN.HEAVY | BTN.GUARD | BTN.GRAB | BTN.JUMP | BTN.SHIFT)) {
    if (early) brk = true
    else t.holdN += GRAB.press
  }
  // a bot thinks one time
  if (t.bot > 0 && t.holdT === 9 && early && next(w.rng) < 0.12 + 0.0022 * t.bot) brk = true
  if (brk) part(w, f, t)
}

/** After all fighters moved: the held one goes where the hands are. */
export function carry(w: World): void {
  for (const f of w.fighters) {
    if (f.noHold > 0) f.noHold -= 1
    if (keepScene(w, f)) continue
    if (f.hold === 0) continue
    const t = w.fighters[f.hold - 1]
    if (!t || t.held !== f.id + 1) {
      f.hold = 0
      continue
    }
    // a third one threw him out of the hands
    const lost = t.state === 'launched'
    if (lost || f.act !== ACT.GRAB || t.act === ACT.DEAD) {
      letGo(w, f)
      continue
    }
    const u = grabU(f), p = holdAt(f.hero, f.holdM, u)
    t.holdM = f.holdM
    t.holdA = u
    const a = f.facing + p.turn, fx = -sin(a), fz = -cos(a)
    const k = f.holdM === HOLD.hold ? Math.min(1, 0.35 + f.holdT * 0.2) : 1
    t.pos.x += (f.pos.x + fx * p.fwd - t.pos.x) * k
    t.pos.y += (f.pos.y + p.up - t.pos.y) * k
    t.pos.z += (f.pos.z + fz * p.fwd - t.pos.z) * k
    const g = terrainAt(w.geo.hf, t.pos.x, t.pos.z)
    if (g && t.pos.y < g.h && g.h - t.pos.y < 2) t.pos.y = g.h
    t.vel.x = t.vel.y = t.vel.z = 0
    t.grounded = false
    t.state = 'air'
    t.airTopY = t.pos.y
    t.act = ACT.STAGGER
    t.facing = atan2(fx, fz)
  }
}
