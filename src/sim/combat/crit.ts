// Critical hits. A blow that lands has a chance (World.crit, 1 in 5 in matches) to be critical. The one who is hit is blown away:
// 1. he flies, through walls, and nobody can stop it: no slip, no break free, no other hit
// 2. he crashes down and lies there
// 3. he gets up, and only then he can act again
// On a map of islands the throw can go over the void to the next island, on a high arc. The one who struck leaps after him.
// Only a strong blow that goes forward or up can do that (canCarry). A light blow or a blow from above never does.
// The knock at the end of an air combo throws a fighter in the same way, but not to another island.
import { footing, navIsle } from '../level/nav'
import { hurtWorld } from '../level/living'
import { BTN, NO_INPUT, type Intent } from '../input'
import { raycast, terrainAt } from '../physics/geom'
import { throwFar, THROW, type Throw } from '../physics/throw'
import { cos, sin, TWO_PI } from '../dmath'
import { startDive } from '../movement/flow'
import { rollAway } from './breakout'
import { BREATH } from './breath'
import { ACT, type Fighter } from '../fighter'
import { next } from '../rng'
import type { World } from '../world'

export const CRIT = {
  /** of the matches; a world without `crit` in its setup has none (tests, tutorial) */
  chance: 0.2,
  damage: 1.5,
  /** weaker hits (sparks, burns, pulses) never crit */
  least: 14,
  /** ticks: the hits of one flurry or one volley count as one chance */
  wait: 24,
  lie: 18,
  rise: 38,
  /** ticks of safety after he stands */
  after: 24,
  /** chance that the flight goes to another island, if one lies that way. Only for a blow that can carry him there: see canCarry */
  isle: 0.85,
  /** such a blow does at least this much damage, and pushes at least this hard (m/s along the ground, or up) */
  carry: { damage: 60, push: 8, up: 6 },
  /** the one who strikes is higher than this over the other one: the blow comes from above */
  above: 1.1,
  /** ticks between two journeys to another island: they are special, and nobody fights while they last */
  skyRest: 1300,
  /** ticks after one critical hit in which he cannot get another one */
  rest: 260,
  /** cosine: how near to the line of the blow the island has to be */
  toward: 0.25,
  /** ticks until the other one leaps after him */
  follow: 14,
  /** ticks that he slides after the crash */
  slide: 22,
  /** a landing smash this near hits one who lies there */
  stomp: 3.4,
  /** a flight that finds no floor ends here */
  most: 300,
} as const
/** crit of a fighter: */
export const FLY = 1, LIE = 2, RISE = 3, SKY = 4

// --- the arc to another island ------------------------------------------------------------
export type Spot = { x: number; y: number; z: number }
const flat = (a: Spot, b: Spot): number => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z))
/** Open ground at (x, z), or null: a roof, a tree or the void. */
export function open(w: World, x: number, z: number): Spot | null {
  const g = terrainAt(w.geo.hf, x, z)
  if (!g || g.h < -20 || !footing(w, x, g.h + 0.5, z)) return null
  const t = raycast(w.geo, { x, y: g.h + 40, z }, { x: 0, y: -1, z: 0 }, 60)
  return t < 0 || t > 39.2 ? { x, y: g.h, z } : null
}

/** Where a blow in the direction (dx, dz) can send him: a place on another island. */
function landing(w: World, t: Fighter, dx: number, dz: number): Spot | null {
  const n = w.level.nav
  if (!n || n.isles.length < 2) return null
  const here = navIsle(n, t.pos.x, t.pos.z)
  let best = -1, top: number = CRIT.toward
  for (let i = 0; i < n.isles.length; i++) {
    if (i === here) continue
    const q = n.isles[i]!, x = q.x - t.pos.x, z = q.z - t.pos.z, l = Math.sqrt(x * x + z * z) || 1
    // the near ones first: not over the whole world
    const c = (x * dx + z * dz) / l - Math.max(0, l - 190) * 0.02
    if (c > top) {
      top = c
      best = i
    }
  }
  if (best < 0) return null
  const spots = n.isles[best]!.way.map(p => open(w, p[0], p[1])).filter(p => p !== null)
  return spots.length ? spots[Math.floor(next(w.rng) * spots.length)]! : null
}

function setArc(f: Fighter, to: Spot, wait: number): void {
  f.arc = { x: f.pos.x, y: f.pos.y, z: f.pos.z, tx: to.x, ty: to.y, tz: to.z, n: wait > 0 ? -wait : 1, t: Math.round(60 * (0.85 + flat(f.pos, to) / 92)) }
}
/** Place on the arc after n ticks, feet: a parabola with a top that fits the distance. */
export function arcAt(a: Fighter['arc'], n: number): Spot {
  const k = n / a.t
  const dx = a.tx - a.x, dz = a.tz - a.z
  const top = Math.min(40, 9 + Math.sqrt(dx * dx + dz * dz) * 0.2)
  return { x: a.x + dx * k, y: a.y + (a.ty - a.y) * k + 4 * top * k * (1 - k), z: a.z + dz * k }
}
/** The speed that puts him on the arc at the next tick. False: something held him back, or he is there. */
function onArc(f: Fighter): boolean {
  const a = f.arc, p = arcAt(a, a.n)
  const x = p.x - f.pos.x, y = p.y - f.pos.y, z = p.z - f.pos.z
  if (a.n >= a.t || x * x + y * y + z * z > 12 * 12 || (a.n > a.t * 0.6 && f.grounded)) return false
  f.vel.x = x * 60
  f.vel.y = y * 60
  f.vel.z = z * 60
  f.gravMul = 0
  f.grounded = false
  f.airTopY = Math.min(f.airTopY, f.pos.y + 4)
  a.n += 1
  return true
}

/** He leaps after the enemy whom he sent away. Block (a new press) before the leap: he stays. */
export function chaseTick(w: World, f: Fighter, i: Intent): Intent {
  const a = f.arc
  if (a.n === 0 || f.crit > 0) return i
  if (f.act === ACT.DEAD || f.state === 'launched' || f.act === ACT.STAGGER) {
    a.n = 0
    return i
  }
  if (a.n < 0) {
    if (i.buttons & ~f.prevButtons & BTN.GUARD) {
      a.n = 0
      return i
    }
    a.n += 1
    if (a.n < 0) return i
    // off he goes, out of whatever he does
    f.act = ACT.NONE
    f.actT = 0
    f.follow = f.hang = f.fly = 0
    f.state = 'air'
    f.st = 0
    f.jumpCut = false
    f.airJumps = Math.max(1, f.airJumps)
    setArc(f, { x: a.tx, y: a.ty, z: a.tz }, 0)
    w.events.push({ kind: 'sky', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: f.arc.t, src: -1 })
  }
  // near the end of the leap he does not land beside him: he comes down on him
  if (a.n > a.t * 0.74 && f.state === 'air') {
    const t = w.fighters.find(q => q.team !== f.team && isDown(q) && flat(q.pos, f.pos) < 20 && f.pos.y - q.pos.y > 4)
    if (t && t.critH === 0) {
      a.n = 0
      startDive(w, f, { x: t.pos.x, y: t.pos.y, z: t.pos.z })
      return { ...NO_INPUT, yaw: i.yaw, pitch: i.pitch }
    }
  }
  if (f.state !== 'air' || !onArc(f)) {
    f.arc.n = 0
    f.vel.x *= 0.35
    f.vel.z *= 0.35
    f.vel.y = Math.max(f.vel.y, -16)
    return i
  }
  f.invuln = Math.max(f.invuln, 2)
  return { ...NO_INPUT, yaw: i.yaw, pitch: i.pitch }
}

/** true: he is on the way to another island. */
function skyThrow(w: World, a: Fighter, t: Fighter, dx: number, dz: number): boolean {
  if (!w.level.nav || t.clone > 0 || w.tick < w.skyT || next(w.rng) >= CRIT.isle) return false
  const to = landing(w, t, dx, dz)
  if (!to) return false
  t.crit = SKY
  w.skyT = w.tick + CRIT.skyRest
  setArc(t, to, 0)
  t.arc.n = 1
  w.events.push({ kind: 'sky', f: t.id, x: t.pos.x, y: t.pos.y, z: t.pos.z, a: t.arc.t, src: a.id })
  // the other one comes down some steps before him
  if (a.clone === 0 && a.act !== ACT.DEAD) {
    const l = flat(t.pos, to) || 1, ux = (t.pos.x - to.x) / l, uz = (t.pos.z - to.z) / l
    let at: Spot | null = null
    for (const [r, s] of [[8, 0], [7, 4], [7, -4], [5, 0], [-6, 0]] as const) if ((at = open(w, to.x + ux * r - uz * s, to.z + uz * r + ux * s))) break
    setArc(a, at ?? to, CRIT.follow)
  }
  return true
}

/** What the skills tell about the blow that lands now: it comes down on him (a dive, a falling star, a shot from the sky). */
export const blow = { down: false }
export function fromAbove<T>(down: boolean, f: () => T): T {
  const was = blow.down
  blow.down = was || down
  const r = f()
  blow.down = was
  return r
}
/**
 * Can this blow carry him over the void to another island? Only a strong one that goes forward or up. A light blow has no power
 * for it, and a blow from above drives him into the ground, not away.
 */
export function canCarry(a: Fighter, t: Fighter, dmg: number, kb: number, up: number, strong: boolean): boolean {
  if (!strong || dmg < CRIT.carry.damage || (kb < CRIT.carry.push && up < CRIT.carry.up)) return false
  return !blow.down && up >= 0 && a.state !== 'pound' && a.pos.y - t.pos.y < CRIT.above
}

/** One chance. Uses the dice of the match, so a replay has the same critical hits. */
export function rollCrit(w: World, a: Fighter, t: Fighter, dmg: number): boolean {
  if (w.crit <= 0 || a === t || t.crit > 0 || dmg < CRIT.least || t.critW > w.tick) return false
  t.critW = w.tick + CRIT.wait
  return next(w.rng) < w.crit
}

export function blowAway(w: World, a: Fighter, t: Fighter, dx: number, dz: number, p: Throw = THROW.crit, carry = false): void {
  const l = Math.sqrt(dx * dx + dz * dz)
  if (l > 0.05) throwFar(w, t, dx / l, dz / l, p)
  else throwFar(w, t, 1, 0, p)
  t.crit = FLY
  t.critW = Math.max(t.critW, w.tick + (t.bot > 0 ? CRIT.rest : BREATH.critRest))
  t.arc.n = 0
  t.critT = t.critD = t.critH = 0
  t.follow = 0
  t.hang = 0
  t.invuln = Math.max(t.invuln, 3)
  t.cmbT = t.cmbN = 0
  if (a.follow === t.id + 1) a.follow = 0
  if (l > 0.05 && carry) skyThrow(w, a, t, dx / l, dz / l)
}

/** He is on the floor: he slides, lies or gets up. */
export const isDown = (t: Fighter): boolean => t.crit === LIE || t.crit === RISE || (t.crit === FLY && t.critD > 5 && t.grounded)
/**
 * Nobody stands there and waits until the other one is up. A landing smash also hits an enemy who lies there: it throws him up, and
 * the fight goes on. Once for each fall. He sees it come, and he can roll away from under it.
 */
export function pursue(w: World, a: Fighter): void {
  for (const t of w.fighters) {
    if (t.team === a.team || !isDown(t) || t.critH > 0) continue
    const x = t.pos.x - a.pos.x, y = t.pos.y - a.pos.y, z = t.pos.z - a.pos.z
    if (x * x + z * z > CRIT.stomp * CRIT.stomp || y > 1.6 || y < -2) continue
    free(t)
    t.critH = 1
    t.invuln = 0
    t.critW = w.tick + 100 // not one critical hit after the other
  }
}
/** An enemy comes down on him now. */
function threat(w: World, f: Fighter): Fighter | null {
  for (const o of w.fighters) {
    if (o.team === f.team || o.state !== 'pound') continue
    const x = o.pos.x - f.pos.x, z = o.pos.z - f.pos.z
    if (x * x + z * z < 11 * 11) return o
  }
  return null
}

/** Every tick, before the fighter moves. i: his keys. */
export function critTick(w: World, f: Fighter, i: Intent = NO_INPUT): void {
  if (f.crit === 0) return
  if (f.act === ACT.DEAD) {
    f.crit = 0
    return
  }
  f.critT += 1
  // nobody ends this but the floor
  f.invuln = Math.max(f.invuln, 3)
  f.act = ACT.STAGGER
  f.stagger = Math.max(f.stagger, 3)
  if (f.crit === SKY) {
    f.launchT = Math.max(f.launchT, 40)
    f.smash = Math.max(f.smash, 10)
    f.burst = 0
    if (f.state === 'launched' && onArc(f)) return
    // down: the ground breaks under him, he slides on and stops
    f.crit = FLY
    f.critT = 7
    f.critD = 1
    f.arc.n = 0
    f.bounces = 1
    f.smash = 0
    f.vel.x *= 0.34
    f.vel.z *= 0.34
    f.vel.y = Math.min(f.vel.y, -12)
    hurtWorld(w, f.pos.x, f.pos.y + 0.6, f.pos.z, 3.2, 60, 0)
    w.events.push({ kind: 'crash', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 2 })
  }
  // a player does not have to wait: a key turns him over in the air, or gets him up from the floor at once
  if (f.bot === 0 && f.clone === 0 && canRecover(w, f) && (i.buttons & ~f.prevButtons & (BTN.JUMP | BTN.SHIFT | BTN.GUARD)) !== 0) {
    const mx = i.mx / 127, mz = i.mz / 127, yaw = (i.yaw / 65536) * TWO_PI
    free(f)
    // the press is used up: it does not jump, slide or block as well
    f.prevButtons |= BTN.JUMP | BTN.SHIFT | BTN.GUARD
    const x = mx * cos(yaw) - mz * sin(yaw), z = -mx * sin(yaw) - mz * cos(yaw)
    if (mx !== 0 || mz !== 0) rollAway(w, f, x, z)
    else {
      f.vel.x *= 0.25
      f.vel.z *= 0.25
      if (!f.grounded) f.vel.y = Math.max(f.vel.y, 3)
      w.events.push({ kind: 'slip', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 0 })
    }
    return
  }
  if (f.crit === FLY) {
    if (f.critD > 0) f.critD += 1
    if (f.grounded && f.critD === 0 && f.critT > 6) {
      f.critD = 1
      w.events.push({ kind: 'crash', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 1 })
    }
    if (f.state === 'launched') {
      const hs = Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z)
      // he does not slide for seconds
      if (f.critD > CRIT.slide && f.grounded) {
        f.vel.x *= 0.8
        f.vel.z *= 0.8
      }
      f.launchT = f.grounded && hs < 2.5 ? Math.min(f.launchT, 2) : Math.max(f.launchT, 30)
      // no cheap ring-out: over the edge of an island the air holds him back
      const n = w.level.nav
      if (n && f.critD === 0 && f.critT > 6 && !footing(w, f.pos.x, f.pos.y, f.pos.z)) {
        const q = n.isles[navIsle(n, f.pos.x, f.pos.z)]!, x = q.x - f.pos.x, z = q.z - f.pos.z, l = Math.sqrt(x * x + z * z) || 1
        f.vel.x += (x / l) * 1.2
        f.vel.z += (z / l) * 1.2
      } else if (hs > 0.5) {
        const r = Math.max(1.6 / hs, 0.45)
        const g = terrainAt(w.geo.hf, f.pos.x + f.vel.x * r, f.pos.z + f.vel.z * r)
        if ((!g || g.h < f.pos.y - 16) && !footing(w, f.pos.x + f.vel.x * r, f.pos.y, f.pos.z + f.vel.z * r)) {
          const k = hs < 7 ? 0 : 0.82
          f.vel.x *= k
          f.vel.z *= k
        }
      }
    } else if (f.grounded) {
      f.crit = LIE
      f.critT = 0
    }
    if (f.crit === FLY && f.critT > CRIT.most) free(f)
    return
  }
  // somebody comes down on him: a key (Shift, jump or block) and he rolls away. Bots see it about every second time
  const o = threat(w, f)
  if (o && (f.bot > 0 ? next(w.rng) < 0.05 : (i.buttons & ~f.prevButtons & (BTN.SHIFT | BTN.JUMP | BTN.GUARD)) !== 0)) {
    free(f)
    const mx = i.mx / 127, mz = i.mz / 127, yaw = (i.yaw / 65536) * TWO_PI
    const s = (f.id + Math.floor(w.tick / 16)) % 2 ? 1 : -1, x = f.pos.x - o.pos.x, z = f.pos.z - o.pos.z, l = Math.sqrt(x * x + z * z) || 1
    if (f.bot > 0 || (mx === 0 && mz === 0)) rollAway(w, f, (-z / l) * s + (x / l) * 0.5, (x / l) * s + (z / l) * 0.5)
    else rollAway(w, f, mx * cos(yaw) - mz * sin(yaw), -mx * sin(yaw) - mz * cos(yaw))
    return
  }
  f.downT = 0
  f.stagger = Math.max(f.stagger, 3)
  if (f.crit === LIE && f.critT >= CRIT.lie && f.grounded) {
    f.crit = RISE
    f.critT = 0
  } else if (f.crit === RISE && f.critT >= CRIT.rise) free(f)
  else if (f.critT > CRIT.most) free(f)
}

/** He can get up or turn over in the air now. Not over the void: there the throw carries him to firm ground. */
export const canRecover = (w: World, f: Fighter): boolean =>
  f.crit === LIE || f.crit === RISE || (f.crit === FLY && f.critT >= BREATH.recover && (f.grounded || !w.level.nav || footing(w, f.pos.x, f.pos.y, f.pos.z)))

function free(f: Fighter): void {
  f.crit = f.critT = 0
  f.act = ACT.NONE
  f.actT = 0
  f.stagger = f.downT = f.launchT = f.smash = f.burst = f.juggle = 0
  if (f.state === 'launched') {
    f.state = 'air'
    f.st = 0
    f.airTopY = f.pos.y
  }
  f.invuln = Math.max(f.invuln, CRIT.after)
}
