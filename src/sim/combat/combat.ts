// Combat core: light string, charged heavy (a homing bolt), guard, hit stop,
// knockback, stagger, armour, forms (layered form health), orbs, KO, respawn,
// ring-out credit. Pure and deterministic; the render layer only reads it.
// Hit volumes are sim volumes in front of the fighter (a short arc and a
// sphere on the bolt), not render bones, so the sim stays render free.
import { ACT, type Fighter } from '../fighter'
import { atan2, cos, DEG, sin, TWO_PI } from '../dmath'
import { aimPitchRad, aimYawRad, BTN, type Intent } from '../input'
import { next } from '../rng'
import { terrainAt, raycast } from '../physics/geom'
import type { World } from '../world'
import { combat as C, heroCombat, ticks } from './tuning'
import { hurtWorld } from '../level/living'
import { meleeForce } from '../level/force'
import { hangUp, LAUNCH, launchFighter, launchVel } from '../physics/launch'
import { blowAway, canCarry, CRIT, rollCrit } from './crit'
import { duelSpot } from '../level/nav'
import { gather, plunge, REBIRTH, rescue } from './rebirth'
import { abilityInput, cancelCast, castRecovering, castTick, skillReady } from '../abilities/engine'
import { coiled } from '../abilities/dragon'
import { SHIFT_STATES } from '../movement/flow'
import { spend } from './breath'
import { comboDmg, comboStun, comboTick } from './breakout'
import { THROW, WEIGHT, aimThrow, blowSpeed, BLOW, throwFar } from '../physics/throw'
import { knockedOut, ROYALE } from '../rules'
import { flare } from './boom'
import { FROM, tally } from './tally'
import { finaleTick, SCENE } from './finale'
import { grabTick, holdToGrab, startGrab } from './grab'
import { attackTick, breakAttack, juggleTick, movesOf, MOVES, startFromFree, startHeavyTap, startMove } from './moves'
import { dmgMul, dodgeChance, formLevel, kbMul, reachAdd, addPower, formDef, POWER } from '../abilities/forms'

/** So many light blows does a fighter stand while he builds up a skill. */
const STEADY = 3
export type Proj = { id: number; owner: number; x: number; y: number; z: number; dx: number; dy: number; dz: number; speed: number; born: number; dmg: number; kb: number; charge: number }
export type Orb = { x: number; y: number; z: number; on: boolean }

export const formOf = formLevel
export const alive = (f: Fighter): boolean => f.act !== ACT.DEAD

function emit(w: World, kind: Parameters<typeof w.events.push>[0]['kind'], f: Fighter, a = 0): void {
  w.events.push({ kind, f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a })
}

export function makeOrbs(w: Pick<World, 'geo'> & Partial<Pick<World, 'level'>>): Orb[] {
  return (w.level?.orbs ?? C.orbs.spots).map(([x, z]) => {
    const h = terrainAt(w.geo.hf, x!, z!)
    return { x: x!, y: (h?.h ?? 0) + 1, z: z!, on: false }
  })
}

const fwd = (yaw: number): [number, number] => [-sin(yaw), -cos(yaw)]

function startSwing(w: World, f: Fighter, yaw: number): void {
  const hc = heroCombat(f.hero)
  const s = C.light[f.combo]!
  f.act = ACT.LIGHT
  f.actT = 0
  f.hitMask = 0
  f.lightBuf = false
  f.facing = yaw
  const [fx, fz] = fwd(yaw)
  if (f.grounded) {
    f.kbX = fx * s.lunge * hc.attack_speed
    f.kbZ = fz * s.lunge * hc.attack_speed
    f.kbT = ticks(0.1)
  }
  emit(w, 'swing', f, f.combo)
}

function endAct(f: Fighter): void {
  f.act = ACT.NONE
  f.actT = 0
}

/** The grab button, or light and heavy together. */
const wantsGrab = (f: Fighter, i: Intent, pressed: number): boolean => f.held === 0 && ((pressed & BTN.GRAB) !== 0 || ((pressed & ATTACKS) !== 0 && (i.buttons & ATTACKS) === ATTACKS))

/** Combat part of one fighter's tick, before movement. Returns the intent movement should see. */
/** Idle fighters turn toward the nearest living enemy, so a front hit reads as a front hit. */
function autoFace(w: World, f: Fighter, i: Intent): void {
  if (!f.grounded || (f.act !== ACT.NONE && f.act !== ACT.GUARD) || (f.state !== 'ground') || i.mx !== 0 || i.mz !== 0) return
  let best = 81
  let tx = 0
  let tz = 0
  for (const o of w.fighters) {
    if (o === f || o.team === f.team || o.act === ACT.DEAD) continue
    const dx = o.pos.x - f.pos.x
    const dz = o.pos.z - f.pos.z
    const d = dx * dx + dz * dz
    if (d < best) {
      best = d
      tx = dx
      tz = dz
    }
  }
  if (best >= 81) return
  const want = atan2(-tx, -tz)
  let df = want - f.facing
  while (df > Math.PI) df -= TWO_PI
  while (df < -Math.PI) df += TWO_PI
  const step = 0.2
  f.facing += df > step ? step : df < -step ? -step : df
}

const ATTACKS = BTN.LIGHT | BTN.HEAVY

/** An attack or a skill leaves a Shift move, slide or roll at once and keeps the speed. */
function leaveMove(w: World, f: Fighter, pressed: number): void {
  if (f.act !== ACT.NONE || f.st < 5) return
  const shift = SHIFT_STATES[f.state] === true
  if (!shift && f.state !== 'slide' && f.state !== 'roll') return
  if ((pressed & ATTACKS) === 0 && !skillReady(f, pressed)) return
  f.state = f.grounded ? 'ground' : 'air'
  f.st = 0
  f.airTopY = f.pos.y
  if (shift) emit(w, 'shift_end', f)
}

export function combatPre(w: World, f: Fighter, i: Intent): Intent {
  const hc = heroCombat(f.hero)
  const pressed = i.buttons & ~f.prevButtons
  const yaw = aimYawRad(i)
  autoFace(w, f, i)
  leaveMove(w, f, pressed)
  if (f.invuln > 0) f.invuln -= 1
  if (f.chain > 0) f.chain -= 1
  else if (f.act === ACT.NONE) f.combo = 0
  if (f.lastHitT > 0) f.lastHitT -= 1
  juggleTick(f)
  {
    // the move keys as a direction in the world, for the slip out of a combo
    const c = cos(yaw), s = sin(yaw)
    comboTick(w, f, pressed, i.mx * c + i.mz * -s, -i.mx * s - i.mz * c)
  }
  const hasMoves = movesOf(f) !== undefined
  if (f.act !== ACT.ATTACK) {
    if (pressed & BTN.LIGHT) f.bufL = f.follow ? 40 : MOVES.buffer
    else if (f.bufL > 0) f.bufL -= 1
    if (f.bufH > 0) f.bufH -= 1
    if (f.bufJ > 0) f.bufJ -= 1
  }
  if (hasMoves && holdToGrab(w, f, i, yaw)) startGrab(w, f, yaw)
  const started = abilityInput(w, f, i, pressed)
  void started
  const maxPoise = Math.max(hc.poise, formDef(f)?.poise ?? 0)
  if (maxPoise > 0 && f.poise < maxPoise && f.act !== ACT.STAGGER) f.poise = Math.min(maxPoise, f.poise + C.poise_regen / 60)
  if (f.act !== ACT.GUARD && f.guardHp < C.guard.max) f.guardHp = Math.min(C.guard.max, f.guardHp + C.guard.regen / 60)

  if (f.act === ACT.GRAB) {
    if (f.holdM === SCENE) {
      finaleTick(w, f, pressed, i.buttons)
      return { buttons: 0, mx: 0, mz: 0, yaw: i.yaw, pitch: i.pitch }
    }
    // the hands are full: no jump, no Shift, no skill
    const k = grabTick(w, f, i, pressed, yaw)
    return { buttons: 0, mx: Math.round(i.mx * k), mz: Math.round(i.mz * k), yaw: i.yaw, pitch: i.pitch }
  }
  const canAct = (f.state === 'ground' || f.state === 'air') && f.act !== ACT.STAGGER && !f.follow
  let mv = 1
  let mask = i.buttons
  switch (f.act) {
    case ACT.NONE: {
      if (!canAct) break
      if (i.buttons & BTN.GUARD && f.guardHp > 5) {
        f.act = ACT.GUARD
        f.actT = 0
      } else if (hasMoves) {
        if (wantsGrab(f, i, pressed)) {
          startGrab(w, f, yaw)
          break
        }
        if (startFromFree(w, f, i, pressed, yaw)) break
        if (i.buttons & BTN.HEAVY) {
          f.act = ACT.CHARGE
          f.actT = 0
          f.charge = 0
          f.facing = yaw
          emit(w, 'charge', f)
        }
      } else if (pressed & BTN.LIGHT || (i.buttons & BTN.LIGHT && f.chain > 0)) startSwing(w, f, yaw)
      else if (i.buttons & BTN.HEAVY) {
        f.act = ACT.CHARGE
        f.actT = 0
        f.charge = 0
        f.facing = yaw
        emit(w, 'charge', f)
      }
      break
    }
    case ACT.LIGHT: {
      const s = C.light[f.combo]!
      const sp = hc.attack_speed
      const startup = Math.round(ticks(s.startup) / sp)
      const active = Math.round(ticks(s.active) / sp)
      const recovery = Math.round(ticks(s.recovery) / sp)
      mv = C.move_scale_light
      if (pressed & BTN.LIGHT) f.lightBuf = true
      if (f.actT >= startup && f.actT < startup + active) hitMelee(w, f, yaw, s, hc)
      const endAt = startup + active + recovery
      const chainFrom = startup + active + (recovery >> 1)
      if (f.lightBuf && f.combo < 2 && f.actT >= chainFrom) {
        f.combo += 1
        f.chain = ticks(C.chain_window)
        startSwing(w, f, yaw)
        break
      }
      f.actT += 1
      if (f.actT >= endAt) {
        f.combo = f.combo >= 2 ? 0 : f.combo + 1
        f.chain = f.combo === 0 ? 0 : ticks(C.chain_window)
        endAct(f)
      }
      break
    }
    case ACT.CHARGE: {
      mv = C.move_scale_charge
      if (hasMoves && f.charge < 7 && wantsGrab(f, i, pressed)) {
        startGrab(w, f, yaw)
        break
      }
      if (!f.grounded && f.hangN < MOVES.airHold) {
        hangUp(f, 2)
        f.hangN += 1
      }
      f.facing = yaw
      f.charge = Math.min(ticks(C.heavy.charge_max), f.charge + 1)
      f.actT += 1
      if (!(i.buttons & BTN.HEAVY)) {
        if (hasMoves && f.charge < MOVES.tap) {
          startHeavyTap(w, f, i, yaw)
          break
        }
        f.act = ACT.RELEASE
        f.actT = 0
      }
      break
    }
    case ACT.RELEASE: {
      mv = C.move_scale_charge
      f.facing = yaw
      const wind = Math.round(ticks(C.heavy.windup) / hc.attack_speed)
      if (f.actT === wind) shoot(w, f, i)
      f.actT += 1
      if (f.actT >= wind + ticks(C.heavy.recovery)) endAct(f)
      break
    }
    case ACT.GUARD: {
      mv = C.move_scale_guard
      f.guardHp -= 0.02 // holding costs a little
      if (hasMoves && pressed & BTN.LIGHT && f.counterT > 0 && canAct) {
        startMove(w, f, 'counter', 0, yaw)
        break
      }
      f.actT += 1
      if (!(i.buttons & BTN.GUARD) || f.guardHp <= 0 || !canAct) endAct(f)
      break
    }
    case ACT.ATTACK: {
      const r = attackTick(w, f, i, pressed, yaw)
      mv = r.mv
      mask = (i.buttons & ~(BTN.JUMP | BTN.SHIFT | BTN.CROUCH)) | (i.buttons & r.free)
      if (!f.grounded && f.act === ACT.ATTACK) {
        const m = movesOf(f)
        void m
      }
      break
    }
    case ACT.CAST: {
      // a light or heavy press cuts the end of a cast
      if (pressed & ATTACKS && castRecovering(f)) {
        cancelCast(f)
        endAct(f)
        break
      }
      mv = castTick(w, f, i)
      if (f.hang > 0 && !f.grounded) mask &= ~(BTN.JUMP | BTN.SHIFT | BTN.CROUCH)
      break
    }
    case ACT.STAGGER: {
      mv = 0
      mask = 0
      f.stagger -= 1
      if (f.stagger <= 0) endAct(f)
      break
    }
  }
  if (mv === 1 && mask === i.buttons) return i
  return { buttons: mask & ~(BTN.LIGHT | BTN.HEAVY | BTN.GUARD), mx: Math.round(i.mx * mv), mz: Math.round(i.mz * mv), yaw: i.yaw, pitch: i.pitch }
}

function hitMelee(w: World, f: Fighter, yaw: number, s: (typeof C.light)[number], hc: ReturnType<typeof heroCombat>): void {
  const [fx, fz] = fwd(yaw)
  const reach = s.reach * hc.reach + reachAdd(f) + C.target_radius
  if (f.actT === Math.round(ticks(s.startup) / hc.attack_speed)) hurtWorld(w, f.pos.x + fx * reach * 0.6, f.pos.y + 1, f.pos.z + fz * reach * 0.6, 0.8, s.damage * hc.damage * meleeForce(f, false).k, 0, false, meleeForce(f, false).force)
  for (const t of w.fighters) {
    if (t === f || t.team === f.team || !alive(t) || t.invuln > 0 || f.hitMask & (1 << t.id)) continue
    const dx = t.pos.x - f.pos.x
    const dz = t.pos.z - f.pos.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d > reach || Math.abs(t.pos.y - f.pos.y) > C.hit_range_vertical) continue
    if (d > 0.3 && (dx * fx + dz * fz) / d < C.hit_arc_cos) continue
    f.hitMask |= 1 << t.id
    const kbDir = d > 0.01 ? [dx / d, dz / d] : [fx, fz]
    deal(w, f, t, s.damage * hc.damage, kbDir[0]!, kbDir[1]!, s.knockback * hc.knockback, s.up, ticks(s.stagger), ticks(s.hitstop), f.combo === 2) // the string's third hit pierces armour
  }
}

function shoot(w: World, f: Fighter, i: Intent): void {
  const hc = heroCombat(f.hero)
  const k = f.charge / ticks(C.heavy.charge_max)
  const yaw = aimYawRad(i)
  const pit = aimPitchRad(i)
  const cp = cos(pit)
  const h = C.heavy
  w.projs.push({
    id: w.nextProj++,
    owner: f.id,
    x: f.pos.x - sin(yaw) * 0.9,
    y: f.pos.y + 1.2,
    z: f.pos.z - cos(yaw) * 0.9,
    dx: -sin(yaw) * cp,
    dy: sin(pit),
    dz: -cos(yaw) * cp,
    speed: h.speed,
    born: w.tick,
    dmg: (h.damage_min + (h.damage_max - h.damage_min) * k) * hc.damage,
    kb: (h.knockback_min + (h.knockback_max - h.knockback_min) * k) * hc.knockback,
    charge: k,
  })
  emit(w, 'shoot', f, k)
  f.charge = 0
}

/** Apply a hit. Handles guard, armour, form health, stagger, knockback, hit stop, KO. */
export function deal(w: World, a: Fighter, t: Fighter, dmgIn: number, kx: number, kz: number, kb: number, up: number, stagger: number, hitstop: number, heavy: boolean, /** a skill, not a fist */ art = false): void {
  let dmg = dmgIn * dmgMul(a) * (a.clone > 0 ? a.cloneDmg : 1)
  kb *= kbMul(a)
  const dodge = dodgeChance(t)
  if (dodge > 0 && t.act !== ACT.STAGGER && next(w.rng) < dodge) {
    t.invuln = Math.max(t.invuln, ticks(0.3))
    emit(w, 'block', t, 0)
    return
  }
  if (t.act !== ACT.GUARD && dmgIn > 0.1) dmg *= comboDmg(t)
  if (t.bT > 0 && t.bReduce > 0) dmg *= 1 - t.bReduce
  dmg *= 1 - (formDef(t)?.reduce ?? 0)
  // counter stance: the hit does nothing, the answer comes from the cast
  if (t.pyT > 0 && dmgIn > 0) {
    t.pyT = 0
    t.pyHit = true
    t.invuln = Math.max(t.invuln, ticks(0.25))
    a.hitstop = Math.max(a.hitstop, 7)
    w.events.push({ kind: 'warded', f: t.id, x: t.pos.x, y: t.pos.y + 1, z: t.pos.z, a: 4, src: a.id })
    return
  }
  // defence skill
  if (t.dfT > 0) {
    dmg *= 1 - t.dfReduce
    if (t.dfThorn > 0 && a !== t && a.invuln <= 0) {
      const dx = a.pos.x - t.pos.x
      const dz = a.pos.z - t.pos.z
      if (dx * dx + dz * dz < 9) {
        applyDamage(w, t, a, t.dfThorn)
        if (t.dfKind === 1) a.burnT = Math.max(a.burnT, ticks(1.5))
        w.events.push({ kind: 'warded', f: t.id, x: a.pos.x, y: a.pos.y + 1, z: a.pos.z, a: 3, src: a.id })
      }
    }
  }
  // guard: attacker must be in front of the guarding fighter
  const [gx, gz] = fwd(t.facing)
  const coil = t.act === ACT.GUARD && coiled(w, t) // his dragon is around him
  if (t.act === ACT.GUARD && (coil || -(kx * gx + kz * gz) >= C.guard.arc_cos)) {
    dmg *= C.guard.damage_mult
    kb *= C.guard.knockback_mult
    up = 0
    t.guardHp -= coil ? dmgIn * 0.5 : dmgIn
    t.counterT = MOVES.counterWindow
    t.hitstop = a.hitstop = Math.max(a.hitstop, ticks(C.guard.hitstop))
    if (t.guardHp <= 0) {
      t.guardHp = 0
      t.act = ACT.STAGGER
      t.stagger = ticks(C.guard.break_stagger)
      emit(w, 'guardbreak', t)
    } else emit(w, 'block', t, dmg)
    applyDamage(w, a, t, dmg)
    pushBack(w, t, kx, kz, kb, up, false)
    return
  }
  const crit = rollCrit(w, a, t, dmg)
  const carry = crit && canCarry(a, t, dmg, kb, up, art || heavy)
  if (crit) {
    dmg *= CRIT.damage
    heavy = true // no armour holds this
  }
  const armoured = t.poise >= dmg && (t.act === ACT.LIGHT || t.act === ACT.CHARGE || t.act === ACT.RELEASE || t.act === ACT.ATTACK) && !heavy || (t.rushA > 0 && t.act === ACT.ATTACK && !heavy && !crit && up < LAUNCH.upMin)
  // light blows and skills do not stop an attack that he builds up: they hurt, but his skill comes. What stops it: heavy blows,
  // what throws him up, a grab, a critical hit
  const steady = !crit && (art ? up < LAUNCH.upMin : !heavy) && t.act === ACT.CAST && (t.castI === -1 || t.leapT > 0) && t.steadyN < (t.leapT > 0 ? STEADY * 3 : STEADY)
  if (steady) {
    t.steadyN += 1
    kb *= 0.2
    up = 0
  } else if (armoured) {
    t.poise = Math.max(0, t.poise - dmg) // armour wears off; a hit bigger than what is left staggers
    kb *= 0.3
    up = 0
  } else {
    t.poise = 0
    cancelCast(t)
    t.act = ACT.STAGGER
    t.actT = 0
    t.stagger = comboStun(t, stagger)
    t.follow = 0
    t.hang = 0
    t.strN = 0
    t.charge = 0
    t.lightBuf = false
    breakAttack(t)
  }
  if (!armoured && !steady && a !== t && (kx !== 0 || kz !== 0)) {
    // a fighter who is hit looks at the one who hits him, never away (stepFighter holds this while he is helpless)
    const ex = a.pos.x - t.pos.x, ez = a.pos.z - t.pos.z
    if (ex * ex + ez * ez > 0.04) t.facing = atan2(-ex, -ez)
  }
  {
    const tx = -sin(t.facing)
    const tz = -cos(t.facing)
    const fr = -(kx * tx + kz * tz) // 1 when the push comes from in front
    const sd = -(kx * tz - kz * tx)
    t.reactDir = Math.abs(fr) >= Math.abs(sd) ? (fr >= 0 ? 0 : 2) : sd >= 0 ? 1 : 3
    t.reactH = 1
    t.reactT = 0
  }
  // a blow with the body freezes both, a shot from far away only the one it hits
  const gx2 = t.pos.x - a.pos.x, gz2 = t.pos.z - a.pos.z
  if (gx2 * gx2 + gz2 * gz2 < 20) a.hitstop = Math.max(a.hitstop, hitstop)
  t.hitstop = Math.max(t.hitstop, hitstop + (heavy && hitstop > 7 ? WEIGHT.late : 0))
  spend(a)
  applyDamage(w, a, t, dmg)
  emit(w, 'hit', t, dmg)
  if (crit && alive(t)) {
    blowAway(w, a, t, kx, kz, undefined, carry)
    t.hitstop = Math.max(t.hitstop, 15)
    if (gx2 * gx2 + gz2 * gz2 < 20) a.hitstop = Math.max(a.hitstop, 12)
    w.events.push({ kind: 'crit', f: t.id, x: t.pos.x, y: t.pos.y + 1.1, z: t.pos.z, a: dmg, src: a.id })
    return
  }
  pushBack(w, t, kx, kz, kb, up)
}

/** Damage from an impact (splat, body hit, debris). Credits the last attacker for kills. */
export function impactHurt(w: World, t: Fighter, dmg: number): void {
  if (dmg <= 0 || t.act === ACT.DEAD || (t.invuln > 0 && t.crit === 0)) return
  tally.on?.(t.lastHitBy, t.id, FROM.world, dmg)
  t.hp -= dmg
  if (t.hp <= 0) ko(w, t, false)
}

function pushBack(w: World, t: Fighter, kx: number, kz: number, kb: number, up: number, allowLaunch = true): void {
  if (t.act === ACT.DEAD) {
    if (t.corpse > 0 && kx * kx + kz * kz > 0.5) koThrow(w, t, kx, kz)
    return
  }
  if (allowLaunch && (kb >= LAUNCH.min || up >= LAUNCH.upMin) && t.act !== ACT.DEAD) {
    const s = blowSpeed(kb)
    if (s > kb + 2) {
      const d = aimThrow(w, t, kx, kz, THROW.ender.angles)
      launchFighter(t, d.x, d.z, Math.max(kb, s * d.k), up)
      if (s >= BLOW.through) t.smash = Math.max(t.smash, 24)
    } else launchFighter(t, kx, kz, kb, up)
    return
  }
  t.kbX = kx * kb * WEIGHT.push
  t.kbZ = kz * kb * WEIGHT.push
  t.kbT = ticks(C.knockback_time)
  if (up > 0) {
    t.vel.y = up
    t.grounded = false
    t.state = 'air'
    t.st = 0
  }
}

function applyDamage(w: World, a: Fighter, t: Fighter, dmg: number): void {
  // Boulder's hovering stones are armour: one of them takes half of a real hit and breaks
  if (dmg >= 4) {
    const i = w.rocks.findIndex(r => r.owner === t.id)
    if (i >= 0) {
      const r = w.rocks[i]!
      w.rocks.splice(i, 1)
      w.events.push({ kind: 'break', f: t.id, x: r.x, y: r.y, z: r.z, a: 0 })
      dmg *= 0.5
    }
  }
  if (a !== t) addPower(a, dmg * POWER.deal)
  addPower(t, dmg * POWER.take)
  t.hp -= dmg
  t.lastHitBy = a.id
  t.lastHitT = ticks(C.ringout_credit_time)
  if (t.hp <= 0) ko(w, t, false)
}

/** Damage of a blow in a grab: no push, no stagger, no critical hit. */
export function hurtBy(w: World, a: Fighter, t: Fighter, dmg: number): void {
  dmg *= comboDmg(t) * (1 - (t.dfT > 0 ? t.dfReduce : 0)) * (1 - (formDef(t)?.reduce ?? 0)) * (t.bT > 0 && t.bReduce > 0 ? 1 - t.bReduce : 1)
  t.lastHitBy = a.id
  applyDamage(w, a, t, dmg)
  tally.on?.(a.id, t.id, FROM.grab, dmg)
  emit(w, 'hit', t, dmg)
  w.events.push({ kind: 'hitfx', f: t.id, x: (t.pos.x + a.pos.x) / 2, y: t.pos.y + 1.15, z: (t.pos.z + a.pos.z) / 2, a: dmg, src: a.id })
}

export const killFighter = (w: World, t: Fighter): void => ko(w, t, false)

function ko(w: World, t: Fighter, ringout: boolean): void {
  if (t.act === ACT.DEAD) return
  t.hp = 0
  cancelCast(t)
  t.fly = 0
  t.burnT = 0
  t.dfT = 0
  t.pyT = 0
  t.crit = 0
  t.giant = 1
  t.act = ACT.DEAD
  t.actT = 0
  t.respawnT = ticks(C.respawn_time)
  t.deaths += 1
  t.power *= POWER.keep
  t.kbT = 0
  if (t.lastHitBy >= 0 && t.lastHitT > 0) {
    const by = w.fighters[t.lastHitBy], k = by && by.clone > 0 ? w.fighters[by.owner] : by // a shadow fights for its owner
    if (k && k !== t) {
      k.kills += 1
      if (w.killLimit > 0 && w.winner < 0) {
        let tk = 0
        for (const o of w.fighters) if (o.team === k.team) tk += o.kills
        if (tk >= w.killLimit) {
          w.winner = k.team
          emit(w, 'victory', k)
        }
      }
    }
  }
  {
    const by = t.lastHitBy >= 0 && t.lastHitT > 0 ? w.fighters[t.lastHitBy] : undefined
    knockedOut(w, t, by && by.clone > 0 ? w.fighters[by.owner] : by)
  }
  // the body flies on (physics, no input) until he comes back. The hit that follows gives the direction
  t.corpse = ringout ? 0 : 1
  t.born = 0
  if (!ringout) {
    const k = w.fighters[t.lastHitBy]
    let dx = k ? t.pos.x - k.pos.x : -sin(t.facing), dz = k ? t.pos.z - k.pos.z : -cos(t.facing)
    const l = Math.sqrt(dx * dx + dz * dz)
    if (l > 0.05) {
      dx /= l
      dz /= l
    } else {
      dx = 1
      dz = 0
    }
    if (t.state !== 'launched' || Math.sqrt(t.vel.x * t.vel.x + t.vel.z * t.vel.z) < 14) koThrow(w, t, dx, dz)
    t.hang = 0
    keepFlight(t)
  }
  emit(w, 'ko', t, ringout ? 1 : 0)
}

/** The knock-out blow throws the body far; the one that ends the match throws it through houses. */
function koThrow(w: World, t: Fighter, kx: number, kz: number): void {
  const last = w.winner >= 0
  throwFar(w, t, kx, kz, last ? THROW.final : THROW.ko)
  const n = last ? 20 : 14
  t.hitstop = Math.max(t.hitstop, n)
  const k = w.fighters[t.lastHitBy]
  if (k && k !== t) k.hitstop = Math.max(k.hitstop, n)
  keepFlight(t)
}

/** His own move may still run in the tick of the knock-out: the flight waits here and starts in the next tick (startBody). */
function keepFlight(t: Fighter): void {
  t.corpse = 1
  t.fling = [t.vel.x, t.vel.y, t.vel.z]
}

/** First tick of a knocked-out body. */
export function startBody(t: Fighter): void {
  const s = t.smash
  launchVel(t, t.fling[0], t.fling[1], t.fling[2], 60)
  t.smash = s
  t.corpse = 2
}

/** After movement: ring-out check, respawn timer. Returns true while the fighter is out of play. */
export function combatPost(w: World, f: Fighter, fallsBefore: number): void {
  if (f.born === 2) {
    if (f.state !== 'pound' && f.dive === 0) f.born = 0
    else rescue(f)
  }
  if (f.falls !== fallsBefore && f.act !== ACT.DEAD) {
    f.invuln = 0
    ko(w, f, true)
  }
}

/** Dead fighters wait here instead of moving. */
export function deadTick(w: World, f: Fighter): void {
  if (w.winner >= 0 && f.corpse > 0) return // the match is over: he stays down
  if (f.respawnT > 1e8) {
    // out for good (battle royale, survival): the body goes after some seconds
    f.actT += 1
    if (f.actT > 260) f.corpse = 0
    return
  }
  f.respawnT -= 1
  if (f.respawnT > 0) {
    if (f.born !== 1 && f.respawnT <= REBIRTH.form) gather(w, f, duelSpot(w, f) ?? f.spawn)
    return
  }
  f.corpse = 0
  f.smash = f.launchT = f.stagger = f.hitstop = f.downT = f.burst = 0
  f.grounded = false
  if (f.born !== 1) gather(w, f, duelSpot(w, f) ?? f.spawn)
  f.kbT = 0
  f.hp = f.maxHp
  f.act = ACT.NONE
  f.airTopY = f.pos.y
  f.invuln = ticks(C.respawn_invuln)
  plunge(f)
  f.lastHitBy = -1
  f.guardHp = C.guard.max
  f.poise = heroCombat(f.hero).poise
  f.stam = 100
  f.mana = 100
  f.hang = f.follow = f.strN = f.bufST = 0
  emit(w, 'respawn', f)
}

/** Projectiles and orbs, once per tick after all fighters moved. */
export function stepWorldCombat(w: World): void {
  const h = C.heavy
  let k = 0
  while (k < w.projs.length) {
    const p = w.projs[k]!
    const o = w.fighters[p.owner]!
    // turn slowly toward where the owner now aims
    const yaw = o.aimYaw
    const pit = o.aimPitch
    const cp = cos(pit)
    const ax = -sin(yaw) * cp
    const ay = sin(pit)
    const az = -cos(yaw) * cp
    const r = Math.min(1, (h.turn_deg_s * DEG) / 60)
    let nx = p.dx + (ax - p.dx) * r
    let ny = p.dy + (ay - p.dy) * r
    let nz = p.dz + (az - p.dz) * r
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
    nx /= l
    ny /= l
    nz /= l
    p.dx = nx
    p.dy = ny
    p.dz = nz
    const step = p.speed / 60
    let dead = w.tick - p.born >= ticks(h.life)
    // static geometry
    const hit = raycast(w.geo, { x: p.x, y: p.y, z: p.z }, { x: nx, y: ny, z: nz }, step + 0.2)
    if (hit >= 0 && hit < step + 0.2) dead = true
    p.x += nx * step
    p.y += ny * step
    p.z += nz * step
    const ter = terrainAt(w.geo.hf, p.x, p.z)
    if (ter && p.y < ter.h) dead = true
    if (!dead) {
      for (const t of w.fighters) {
        if (t === o || t.team === o.team || !alive(t) || t.invuln > 0) continue
        const dy = p.y - Math.min(Math.max(p.y, t.pos.y + 0.3), t.pos.y + 1.4)
        const dx = p.x - t.pos.x
        const dz = p.z - t.pos.z
        const rr = h.radius + C.target_radius
        if (dx * dx + dy * dy + dz * dz <= (rr + (t.dfShots > 0 ? 0.6 : 0)) * (rr + (t.dfShots > 0 ? 0.6 : 0))) {
          if (t.dfT > 0 && t.dfShots > 0) {
            // shells stop a bolt, mirrors turn it to the shooter
            w.events.push({ kind: 'warded', f: t.id, x: p.x, y: p.y, z: p.z, a: t.dfShots })
            if (t.dfShots === 2) {
              p.owner = t.id
              p.dx = -p.dx
              p.dy = -p.dy
              p.dz = -p.dz
              p.born = w.tick
            } else dead = true
            break
          }
          const d = Math.sqrt(dx * dx + dz * dz) || 1
          deal(w, o, t, p.dmg, nx / (Math.sqrt(nx * nx + nz * nz) || 1), nz / (Math.sqrt(nx * nx + nz * nz) || 1), p.kb, h.up, ticks(h.stagger), ticks(h.hitstop), true)
          tally.on?.(o.id, t.id, FROM.bolt, p.dmg)
          void d
          dead = true
          break
        }
      }
    }
    if (dead) {
      if (p.charge > 0.55) flare(w, p.owner, p.x, p.y, p.z, 1 + p.charge * 1.6, Math.max(0, ['', 'fire', 'water', 'earth', 'air'].indexOf(o.element)))
      w.projs.splice(k, 1)
    }
    else k++
  }

  // orbs
  const active = w.orbs.reduce((n, o) => n + (o.on ? 1 : 0), 0)
  if (active < (w.rule.kind === 'royale' ? ROYALE.orbs : C.orbs.target)) {
    w.orbT -= 1
    if (w.orbT <= 0) {
      const off = w.orbs.filter(o => !o.on)
      if (off.length > 0) off[Math.floor(next(w.rng) * off.length) % off.length]!.on = true
      w.orbT = ticks(C.orbs.respawn)
    }
  }
  for (const o of w.orbs) {
    if (!o.on) continue
    for (const f of w.fighters) {
      if (!alive(f) || f.clone > 0) continue
      const dx = f.pos.x - o.x
      const dz = f.pos.z - o.z
      if (dx * dx + dz * dz <= C.orbs.radius * C.orbs.radius && Math.abs(f.pos.y + 0.9 - o.y) < 2) {
        // half of the way to the next form, and some health
        addPower(f, POWER.orb)
        f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.08)
        if (!w.infOrbs) o.on = false
        emit(w, 'orb', f, formOf(f))
        break
      }
    }
  }
}
