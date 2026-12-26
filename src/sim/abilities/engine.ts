// Ability engine. Heroes are data (src/data/heroes/<id>.ts): each move is a list
// of library patterns. This file runs them. Pure and deterministic.
// Slots: 0 = E, 1 = F, 2 = R (super), 3 = V (dragon, chord, special), 4 = key 1, 5 = key 2 (attack), 6 = key 3, 7 = key 4 (defence).
import { heroDef } from '../../data/heroes'
import { callDragon, DRAGON_STAY, stepDragons } from './dragon'
import type { Ability, AreaBlast, Beam, Blink, Buff, Counter, DashStrike, Elem, Flurry, Guardian, Obj as ObjP, Pattern, Projectile, Strikes, Stretch, Summon, Transform } from '../../data/heroes/types'
import { chain, flare, stepBooms, type BlastFn } from '../combat/boom'
import { attract, lock, stepClashes, superClash } from '../combat/clash'
import { douse, feedWinds, meet, press, soak } from './elements'
import { addFire, crater, growObject, hurtWorld, OBJ, spawnObject } from '../level/living'
import { atan2, cos, sin } from '../dmath'
import { ACT, createFighter, type Fighter } from '../fighter'
import { BTN, type Intent } from '../input'
import { raycast, terrainAt } from '../physics/geom'
import { next } from '../rng'
import { hangUp } from '../physics/launch'
import type { World } from '../world'
import { HP_K, combat as C, ticks } from '../combat/tuning'
import { impactHurt, alive, deal } from '../combat/combat'
import { thump } from './rocks'
import { dmgMul, formLevel, kbMul, maxFormHp, reachAdd, reflectKeep, layerOf, speedMul, POWER, addPower, formDef } from './forms'

export type Shot = {
  id: number
  owner: number
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  speed: number
  born: number
  life: number
  dmg: number
  r: number
  kb: number
  up: number
  pierce: number
  explode: number
  stun: number
  burn: number
  grav: number
  homing: number
  cal: number // clash caliber: 10 x tier + form
  shape: number // index into SHAPES (render)
  tint: number
  hit: number[] // ids already hit
  elem: number
  crater: number
  ground: boolean
  slow: number
  hold: number // ticks that a wave still presses against a wall
  wall: number // the box of that wall, -1 = none
}
export type Zone = { /** damage of the burst at the end of a super that is a storm, 0 = none */ fin: number; owner: number; x: number; y: number; z: number; r: number; dmg: number; kb: number; up: number; stun: number; t: number; left: number; every: number; pull: number; burn: number; fall: boolean; shape: number; tint: number; hit: number[]; solo: boolean; elem: number; crater: number; /** what the wind took up: element number */ took: number; /** loose stones and wood that fly in it, 0..1: they make it hit harder */ deb?: number }

const ELEM: Record<Elem, number> = { fire: 1, water: 2, earth: 3, air: 4, lightning: 5, shadow: 6 }
export const SHAPES = ['orb', 'crescent', 'spear', 'arrow', 'shuriken', 'leaf', 'bolt', 'giantfist', 'firebird', 'icelance', 'wave', 'rock', 'spikes', 'windblade'] as const
/** how much wider than its core a shot hits, by shape: as wide as it looks */
const SHOT_WIDE = SHAPES.map(s => (s === 'wave' ? 1.3 : s === 'spikes' ? 0.8 : s === 'orb' ? 0.2 : 0.25))
/** all shots turn a little to the enemy; ground waves turn more */
const STEER = SHAPES.map(s => (s === 'wave' || s === 'spikes' ? 0.5 : s === 'windblade' ? 0.7 : 0.22))
/** Skills hit harder than fists: normal arts, supers. A zone with many pulses already sums up. */
const ART = { normal: 1.5, ult: 2, pulses: 8 }
export const DEFENCES = ['', 'cloak', 'shell', 'stone', 'mirror'] as const
export const SLOTS = 9
/** Slot of the transformation (T). */
export const S_POWER = 8
const AWAKEN: Ability = {
  name: 'AWAKEN', cd: 1, windup: 0.95, recover: 0.2, anim: 'spin_kick', guarded: true, tint: { main: 0xffd35a, accent: 0xffffff },
  do: [{ kind: 'transform', levels: 1, heal: 15 }, { kind: 'blast', radius: 6, damage: 8, knockback: 15, up: 7, stun: 0.5, crater: 0.15 }],
  note: 'Full power bar: go up one form. Nothing can stop you while you change.',
}
/**
 * Mana: all skills of a fighter drink from one bar. It fills with time only, and waits a moment after each cast. So a fighter
 * can open with some skills, then he must fight with his hands and choose his next skill. The cooldowns stay as they were.
 */
export const MANA = {
  max: 100,
  regen: 8.5, // per second
  wait: 0.7, // seconds after a cast before it fills again
  /** by slot: E, F, super, special (dragon), two attack arts, two defence arts, transformation */
  cost: [18, 20, 45, 45, 26, 26, 20, 20, 0],
} as const
export const manaCost = (slot: number): number => MANA.cost[slot] ?? 0

const SKILL_BUFFER = 14 // ticks a skill press waits for its turn
export const SLOT_KEYS = [BTN.SKILL1, BTN.SKILL2, BTN.ULT, BTN.SPECIAL, BTN.ART1, BTN.ART2, BTN.WARD1, BTN.WARD2, BTN.POWER] as const

const sq = (x: number): number => x * x
const AIM_Y = 1.1
const rangeOf = (p: Pattern): number => ('range' in p && p.range !== undefined ? Math.max(8, p.range) : 24)

/** How far away a skill can still hit, metres. Bots use a skill only when it can. 0: it is not an attack. */
export function reachOf(ab: Ability): number {
  let run = 0, best = 0
  for (const p of ab.do) {
    if (p.kind === 'dash') {
      run += p.speed * p.time * (p.back ? -1 : 0.9)
      if (p.radius > 0) best = Math.max(best, run + p.radius)
    } else if (p.kind === 'blink') run += 'range' in p && typeof p.range === 'number' ? p.range : 6
    else if (p.kind === 'projectile') best = Math.max(best, p.sky ? 24 : run + Math.min(24, p.speed * p.life * 0.85) + (p.explode ?? 0) * 0.5)
    else if (p.kind === 'blast') best = Math.max(best, (p.at === 'aim' || p.at === 'foe' ? (p.range ?? 10) + (p.at === 'foe' ? 4 : 1) : run) + p.radius * 0.75)
    else if (p.kind === 'strikes') best = Math.max(best, run + (p.reach ?? p.hits[0]?.reach ?? 2) + (p.hits[0]?.radius ?? 1) + (p.marked ? 3 : 0) + (p.lunge ? 2 : 0))
    else if (p.kind === 'beam') best = Math.max(best, 20)
    else if (p.kind === 'flurry') best = Math.max(best, run + 3)
    else if (p.kind === 'dragon' || p.kind === 'summon' || p.kind === 'stretch') best = Math.max(best, 22)
    else if (p.kind === 'object') best = Math.max(best, p.twin !== undefined ? p.twin + 6 : p.what === 'fire-ring' ? 5 : p.what === 'ward' ? 0 : (p.range ?? 3) + 3)
    else if (p.kind === 'buff' || p.kind === 'transform') best = Math.max(best, 22)
  }
  return best
}

export function abilityOf(f: Fighter, slot: number): Ability | undefined {
  const k = heroDef(f.hero).kit
  if (!k) return undefined
  if (slot === S_POWER) return AWAKEN
  // a running cast keeps the level that it started with
  const lv = f.cast === slot + 1 ? f.castL : formLevel(f)
  if (k.evo) {
    let best: Ability | undefined
    for (const e of k.evo) if (e.slot === slot && lv >= e.from) best = e.ability
    if (best) return best
  }
  if (slot === 0) return k.e
  if (slot === 1) return k.fForm && lv >= k.fForm.from ? k.fForm.ability : k.f
  if (slot === 2) {
    const u = k.ult
    if (!u || u.length === 0) return undefined
    const l = Math.max(1, lv)
    return u[Math.min(l, u.length) - 1]
  }
  if (slot === 3) return k.q
  return slot === 4 ? k.a1 : slot === 5 ? k.a2 : slot === 6 ? k.d1 : slot === 7 ? k.d2 : undefined
}

/** Cooldown left in seconds for a slot (training panel, HUD). */
export const cdLeft = (f: Fighter, slot: number): number => (f.cd[slot] ?? 0) / 60

const dirOf = (yaw: number, pit: number): [number, number, number] => {
  const cp = cos(pit)
  return [-sin(yaw) * cp, sin(pit), -cos(yaw) * cp]
}

/** Nearest living enemy in front (cone, range). */
export function lockOn(w: World, f: Fighter, yaw: number, range: number, cone = 0.6): Fighter | null {
  let best: Fighter | null = null
  let bd = range * range
  const [fx, , fz] = dirOf(yaw, 0)
  for (const t of w.fighters) {
    if (t === f || t.team === f.team || !alive(t)) continue
    const dx = t.pos.x - f.pos.x
    const dz = t.pos.z - f.pos.z
    const d2 = dx * dx + dz * dz
    if (d2 > bd || d2 < 1e-6) continue
    const d = Math.sqrt(d2)
    if ((dx * fx + dz * fz) / d < cos(cone)) continue
    bd = d2
    best = t
  }
  return best
}

/** Where a target will be when a shot from here arrives: a skill is thrown at that place, not at where he was. */
function ahead(f: Fighter, t: Fighter, speed: number): { x: number; y: number; z: number } {
  const dx = t.pos.x - f.pos.x, dy = t.pos.y - f.pos.y, dz = t.pos.z - f.pos.z
  let s = Math.min(1.1, Math.sqrt(dx * dx + dy * dy + dz * dz) / speed)
  const vx = t.vel.x, vz = t.vel.z
  for (let k = 0; k < 2; k++) s = Math.min(1.1, Math.sqrt(sq(dx + vx * s) + dy * dy + sq(dz + vz * s)) / speed)
  // up and down: he falls, but not through the floor he stands over
  const fall = t.grounded ? 0 : Math.max(-3, Math.min(2, t.vel.y * s - 9 * s * s))
  return { x: t.pos.x + vx * s * LEAD, y: t.pos.y + fall, z: t.pos.z + vz * s * LEAD }
}
const LEAD = 0.9
/** players get a wide cone for skills; it turns the skill to the enemy that they look at */
const CONE = 0.75

function aimAssist(w: World, f: Fighter, range: number, p?: Pattern): void {
  const t = lockOn(w, f, f.aimYaw, range, CONE)
  if (!t) {
    f.cdx = -sin(f.aimYaw) * cos(f.aimPitch)
    f.cdy = sin(f.aimPitch)
    f.cdz = -cos(f.aimYaw) * cos(f.aimPitch)
    return
  }
  const shot = p?.kind === 'projectile' && !p.sky ? p : undefined
  const at = shot ? ahead(f, t, shot.speed) : t.pos
  const dx = at.x - f.pos.x
  const dz = at.z - f.pos.z
  let dy = at.y - f.pos.y
  // a thrown rock falls: aim as much higher
  if (shot?.gravity) {
    const s = Math.sqrt(dx * dx + dz * dz) / shot.speed
    dy += 0.05 * shot.gravity * s * s * shot.speed
  }
  const h = Math.sqrt(dx * dx + dz * dz) || 1
  const l = Math.sqrt(h * h + dy * dy) || 1
  f.cdx = dx / l
  f.cdy = dy / l
  f.cdz = dz / l
}

function emit(w: World, kind: 'cast' | 'castgo' | 'blast' | 'beam' | 'blink' | 'summon' | 'transform' | 'denied' | 'clash', f: Fighter, a = 0, x = f.pos.x, y = f.pos.y, z = f.pos.z): void {
  w.events.push({ kind, f: f.id, x, y, z, a })
}

/** Try to start a move. Returns true when the cast began. */
/** Remember a skill press for a moment (also during hit stop). */
export function bufferSkill(f: Fighter, pressed: number): void {
  for (let s = 0; s < SLOTS; s++) {
    if (!(pressed & SLOT_KEYS[s]!)) continue
    f.bufS = s + 1
    f.bufST = SKILL_BUFFER
  }
}

/** Can one of the pressed skill keys start now (charge and form)? */
export function skillReady(f: Fighter, pressed: number): boolean {
  for (let s = 0; s < SLOTS; s++) {
    if (!(pressed & SLOT_KEYS[s]!)) continue
    const ab = abilityOf(f, s)
    if (ab && f.ch[s]! > 0 && (ab.minForm ?? 0) <= formLevel(f) && f.mana >= manaCost(s) && (s !== S_POWER || f.power >= POWER.max)) return true
  }
  return false
}

/** The cast did its work and only the recovery is left. */
export function castRecovering(f: Fighter): boolean {
  const ab = f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined
  return ab !== undefined && f.castI >= ab.do.length && f.castP >= 5
}

function startCast(w: World, f: Fighter, slot: number): boolean {
  const ab = abilityOf(f, slot)
  if (!ab || f.clone > 0 && slot !== 0) return false
  if (slot === S_POWER && f.power < POWER.max) {
    emit(w, 'denied', f, slot)
    return false
  }
  if (f.ch[slot]! <= 0) return false
  if (f.mana < manaCost(slot) && f.clone === 0) {
    emit(w, 'denied', f, slot)
    return false
  }
  if ((ab.minForm ?? 0) > formLevel(f)) {
    emit(w, 'denied', f, slot)
    return false
  }
  const max = ab.charges ?? 1
  if (manaCost(slot) > 0) {
    f.mana = Math.max(0, f.mana - manaCost(slot))
    f.manaT = ticks(MANA.wait)
  }
  f.ch[slot] = f.ch[slot]! - 1
  if (f.chT[slot]! <= 0) f.chT[slot] = ticks(ab.cd)
  f.cd[slot] = f.ch[slot]! <= 0 ? f.chT[slot]! : max > 1 ? ticks(0.2) : 0
  if (slot === S_POWER) f.power = 0
  f.castL = formLevel(f)
  f.cast = slot + 1
  f.castT = 0
  f.castI = -1
  f.castP = 0
  f.castK = 0
  f.castHit = []
  f.act = ACT.CAST
  f.actT = 0
  f.charge = 0
  const rng0 = ab.do[0]
  aimAssist(w, f, rng0 ? rangeOf(rng0) : 24, rng0)
  f.facing = atan2(-f.cdx, -f.cdz)
  emit(w, 'cast', f, slot)
  return true
}

/** Ability input and cooldowns, once per tick. Returns true when a cast started. */
export function abilityInput(w: World, f: Fighter, i: Intent, pressed: number): boolean {
  const kit = heroDef(f.hero).kit
  if (!kit) return false
  const free = w.free
  if (free) f.mana = MANA.max
  else if (f.manaT > 0) f.manaT -= 1
  else f.mana = Math.min(MANA.max, f.mana + MANA.regen / 60)
  for (let s = 0; s < SLOTS; s++) {
    const ab = abilityOf(f, s)
    if (!ab) continue
    const max = ab.charges ?? 1
    // refill
    if (f.cd[s]! > 0) f.cd[s] = f.cd[s]! - 1
    if (f.chT[s]! > 0) {
      f.chT[s] = f.chT[s]! - 1
      if (f.chT[s]! <= 0) {
        f.ch[s] = Math.min(max, f.ch[s]! + 1)
        if (f.ch[s]! < max) f.chT[s] = ticks(ab.cd)
      }
    }
    if (free && f.ch[s]! < max) {
      f.ch[s] = max
      f.chT[s] = 0
      f.cd[s] = 0
    }
  }
  bufferSkill(f, pressed)
  if (f.bufST > 0) {
    f.bufST -= 1
    // a skill may follow a hit that landed, or the end of another skill
    const chain = (f.act === ACT.ATTACK && f.atkConn) || (f.act === ACT.CAST && castRecovering(f))
    if ((f.act === ACT.NONE || chain) && !f.follow && (f.state === 'ground' || f.state === 'air')) {
      const s = f.bufS - 1
      f.bufST = 0
      if (!skillReady(f, SLOT_KEYS[s]!)) {
        // tells the player why (no form), or does nothing (cooldown)
        if (f.act === ACT.NONE) startCast(w, f, s)
        return false
      }
      if (f.act === ACT.ATTACK) {
        f.atkConn = false
        f.atkHi = -1
        f.kbT = 0
      }
      f.act = ACT.NONE
      if (startCast(w, f, s)) return true
    }
  }
  void i
  return false
}

/** Initial charges when a fighter is created. */
export function initAbilities(f: Fighter): void {
  for (let s = 0; s < SLOTS; s++) {
    const ab = abilityOf(f, s)
    f.ch[s] = ab ? (ab.charges ?? 1) : 0
    f.chT[s] = 0
    f.cd[s] = 0
  }
  // supers start empty (2D rule): one full cooldown at the start
  const u = abilityOf(f, 2)
  if (u) {
    f.ch[2] = 0
    f.chT[2] = ticks(u.cd)
    f.cd[2] = ticks(u.cd)
  }
  // a dragon starts half way
  const q = abilityOf(f, 3)
  if (q && q.do[0]?.kind === 'dragon') {
    f.ch[3] = 0
    f.chT[3] = ticks(q.cd * 0.5)
    f.cd[3] = ticks(q.cd * 0.5)
  }
}

const artMul = (f: Fighter): number => dmgMul(f) * (f.cast === 3 ? ART.ult : ART.normal)

function hurt(w: World, a: Fighter, t: Fighter, dmg: number, kx: number, kz: number, kb: number, up: number, stun: number): void {
  const l = Math.sqrt(kx * kx + kz * kz) || 1
  deal(w, a, t, dmg / dmgMul(a), kx / l, kz / l, kb / kbMul(a), up, ticks(Math.max(0.1, stun)), Math.round(Math.min(8, 3 + dmg * 0.2)), true)
}

function foes(w: World, f: Fighter): Fighter[] {
  return w.fighters.filter(t => t !== f && t.team !== f.team && alive(t) && t.invuln <= 0 && t.id !== f.owner)
}

/** Damage and push every enemy in a sphere. */
export function blastAt(w: World, a: Fighter, x: number, y: number, z: number, r: number, dmg: number, kb: number, up: number, stun: number, fall: boolean, burn: number, pull: number, hit?: number[], elem = 0, dig = 0): number {
  let n = 0
  // blasts are big against buildings: this is what brings houses down
  hurtWorld(w, x, y, z, r * 1.6 + 0.6, dmg * 1.7, burn > 0 && elem === 0 ? 1 : elem)
  if (burn > 0) addFire(w, x, y - 0.8, z, 3)
  douse(w, a, x, y, z, r, dmg, burn > 0 && elem === 0 ? 1 : elem)
  if (dig > 0) {
    const g = terrainAt(w.geo.hf, x, z)
    if (g && y - g.h < r + 1) crater(w, x, z, Math.min(r, 6), dig)
  }
  for (const t of foes(w, a)) {
    if (hit && hit.includes(t.id)) continue
    const dx = t.pos.x - x
    const dz = t.pos.z - z
    const dy = t.pos.y + 0.9 - y
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (d > r + 0.4) continue
    if (hit) hit.push(t.id)
    // full damage inside 0.55 r, half at the rim (2D SUPER_AREA)
    const k = fall ? (d <= r * 0.55 ? 1 : 1 - 0.5 * ((d - r * 0.55) / Math.max(0.01, r * 0.45))) : 1
    if (dmg > 0) hurt(w, a, t, dmg * Math.max(0.3, k), pull > 0 ? 0 : dx, pull > 0 ? 0 : dz, pull > 0 ? 0 : kb, up, stun)
    // after the hit: the hit sets its own push
    if (pull > 0 && alive(t)) {
      const l = d || 1
      t.kbX = (-dx / l) * pull
      t.kbZ = (-dz / l) * pull
      t.kbT = Math.max(t.kbT, 14)
    }
    else if (stun > 0 && dmg <= 0) hurt(w, a, t, 0.01, dx, dz, kb, up, stun)
    const wet = t.wetT > 0
    if (alive(t)) soak(w, a, t, elem)
    if (burn > 0 && !wet) t.burnT = Math.max(t.burnT, ticks(burn))
    n++
  }
  w.events.push({ kind: 'blast', f: a.id, x, y, z, a: r })
  return n
}

/** The landing smash: more damage and a wider ring from high up. fall: metres. */
export function smashDown(w: World, f: Fighter, fall: number): void {
  const r = 3 + Math.min(3, Math.max(0, fall - 2) * 0.3)
  if (fall > 6) flare(w, f.id, f.pos.x, f.pos.y + 0.6, f.pos.z, r * 0.75, f.element === 'none' ? 0 : (ELEM[f.element as Elem] ?? 0))
  const el = f.element === 'none' ? 0 : (ELEM[f.element as Elem] ?? 0)
  blastAt(w, f, f.pos.x, f.pos.y + 0.6, f.pos.z, r, (9 + Math.min(17, fall * 1.3)) * dmgMul(f), 9 + Math.min(9, fall * 0.6), 6, 0.45, true, 0, 0, undefined, el, fall > 5 ? 0.5 : 0)
}

function spawnShot(w: World, f: Fighter, p: Projectile, ab: Ability, dx: number, dy: number, dz: number, ox: number, oy: number, oz: number): void {
  const l = formLevel(f)
  const form = Math.max(0, l - 1)
  const isUlt = f.cast === 3
  const shapeIdx = Math.max(0, SHAPES.indexOf(p.shape ?? 'orb'))
  w.shots.push({
    id: w.nextShot++,
    owner: f.id,
    x: ox,
    y: oy,
    z: oz,
    dx,
    dy,
    dz,
    speed: p.speed,
    born: w.tick,
    life: ticks(p.life),
    dmg: (p.damage + (p.dpf ?? 0) * form) * artMul(f),
    r: p.radius * (p.size ?? 1 > 1 ? 1 : 1),
    kb: (p.knockback ?? 6) * 1,
    up: p.up ?? 2,
    pierce: p.pierce ?? 0,
    explode: (p.explode ?? 0) + (p.epf ?? 0) * form,
    stun: p.stun ?? 0.3,
    burn: p.burn ?? 0,
    grav: p.gravity ?? 0,
    homing: p.homing ?? 0,
    cal: (isUlt ? 20 : 10) + l,
    shape: shapeIdx,
    tint: ab.tint.main,
    hit: [],
    elem: p.elem ? ELEM[p.elem] : 0,
    crater: p.crater ?? 0,
    ground: p.ground === true,
    slow: p.slow ?? 0,
    hold: 0,
    wall: -1,
  })
}

function nearestFoeTo(w: World, f: Fighter, x: number, z: number, range: number): Fighter | null {
  let best: Fighter | null = null
  let bd = range * range
  for (const t of foes(w, f)) {
    const d = sq(t.pos.x - x) + sq(t.pos.z - z)
    if (d < bd) {
      bd = d
      best = t
    }
  }
  return best
}

// --- patterns ----------------------------------------------------------------
type Held = boolean

/** Start of a pattern. */
function begin(w: World, f: Fighter, ab: Ability, p: Pattern): void {
  f.castP = 0
  f.castHit = []
  aimAssist(w, f, rangeOf(p), p)
  switch (p.kind) {
    case 'blink':
      doBlink(w, f, p)
      break
    case 'stretch':
      doStretch(w, f, p)
      break
    case 'buff':
      doBuff(f, p)
      break
    case 'summon':
      doSummon(w, f, p)
      break
    case 'defend':
      doDefend(w, f, p)
      break
    case 'counter':
      f.pyT = ticks(p.time)
      f.pyHit = false
      break
    case 'dragon': {
      const k = dmgMul(f)
      callDragon(w, f, {
        elem: ELEM[p.elem], tint: ab.tint.main, life: ticks(p.life + DRAGON_STAY), speed: p.speed, r: p.radius, dmg: p.damage * k, tail: p.tail * k, kb: p.knockback, up: p.up,
        stun: p.stun, burn: p.burn ?? 0, slow: p.slow ?? 0, explode: p.explode, boom: p.boom * k, crater: p.crater ?? 0,
      })
      break
    }
    case 'transform':
      doTransform(w, f, p)
      break
    case 'blast': {
      let x = f.pos.x
      let y = f.pos.y + 0.9
      let z = f.pos.z
      if (p.at === 'aim' || p.at === 'foe') {
        const rg = p.range ?? 10
        const t = lockOn(w, f, f.aimYaw, p.at === 'foe' ? rg + 6 : rg + 2, p.at === 'foe' ? 0.9 : 0.5)
        if (t) {
          x = t.pos.x
          y = t.pos.y + 0.9
          z = t.pos.z
        } else {
          x += f.cdx * rg
          z += f.cdz * rg
        }
        f.mkx = x
        f.mkz = z
      }
      f.mky = y
      f.castP = 0
      break
    }
    case 'strikes': {
      const reach = p.reach ?? p.hits[0]?.reach ?? 2
      f.mkx = f.pos.x + f.cdx * reach
      f.mkz = f.pos.z + f.cdz * reach
      if (p.marked) {
        const t = lockOn(w, f, f.aimYaw, reach + 4, 0.9)
        if (t) {
          f.mkx = t.pos.x
          f.mkz = t.pos.z
        }
      }
      break
    }
    case 'dash':
      if (p.aimed) {
        // along the aim, up and down too; never into the floor
        if (f.grounded && f.cdy < 0.12) f.cdy = 0
      } else {
        const l = Math.sqrt(f.cdx * f.cdx + f.cdz * f.cdz) || 1
        f.cdy = 0
        f.cdx /= l
        f.cdz /= l
      }
      if (p.invuln) f.invuln = Math.max(f.invuln, ticks(p.time))
      break
    default:
      break
  }
  void ab
}

/** One tick of a pattern. Returns true when it is done. */
function tickPattern(w: World, f: Fighter, ab: Ability, p: Pattern, held: Held): boolean {
  const l = formLevel(f)
  const form = Math.max(0, l - 1)
  const t = f.castP
  f.castP += 1
  switch (p.kind) {
    case 'projectile': {
      const n = p.count ?? 1
      const gap = p.delay ? ticks(p.delay) : 0
      const per = gap > 0 ? 1 : n
      if (gap === 0 && t === 0) {
        for (let k = 0; k < n; k++) shotAt(w, f, p, ab, k, n)
        return true
      }
      if (gap > 0 && t % gap === 0) {
        shotAt(w, f, p, ab, Math.floor(t / gap), n)
        if (Math.floor(t / gap) + 1 >= n) return true
      }
      void per
      return false
    }
    case 'object': {
      if (t === 0) {
        doObject(w, f, p)
        if (heroDef(f.hero).rocks) thump(w, f, f.pos.x, f.pos.z, 2)
        if (p.twin !== undefined) {
          doObject(w, f, { ...p, at: 'foe', range: p.twin, size: 1 })
          // the second pillar comes up under the enemy and throws him into the air
          const t = lockOn(w, f, f.aimYaw, p.twin + 8, 0.9)
          if (t && t.invuln <= 0 && t.pos.y - (terrainAt(w.geo.hf, t.pos.x, t.pos.z)?.h ?? -99) < 3.5) hurt(w, f, t, 9 * artMul(f), 0, 0, 0, 12, 0.5)
        }
        f.growT = w.tick
        f.growK = 1
      }
      if (!p.grow || !held || t >= ticks(p.grow.time)) return true
      // the key is held: everything this press raised gets bigger
      f.growK = 1 + ((p.grow.size - 1) * (t + 1)) / ticks(p.grow.time)
      for (const o of w.living.objs) if (o.owner === f.id && o.born === f.growT) growObject(w, o, f.growK)
      if (p.what === 'fire-ring' && t % 18 === 17) {
        const g = terrainAt(w.geo.hf, f.pos.x, f.pos.z)
        const r = 4 * (p.size ?? 1) * f.growK
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * 6.2832 + t
          addFire(w, f.pos.x + cos(a) * r, g ? g.h : f.pos.y, f.pos.z + sin(a) * r, 4)
        }
      }
      return false
    }
    case 'dash':
      return tickDash(w, f, p, held, t, form)
    case 'blast': {
      const pulses = p.pulses ?? 1
      if (p.grow && t > 0) {
        // a tornado in the hands: hold to make it bigger and longer
        let z: Zone | undefined
        for (const q of w.zones) if (q.owner === f.id) z = q
        if (!held || t >= ticks(p.grow.time) || !z) return true
        f.growK = 1 + ((p.grow.size - 1) * t) / ticks(p.grow.time)
        z.r = (p.radius + (p.rpf ?? 0) * form) * f.growK
        if (t % 18 === 0) z.left += 1
        return false
      }
      if (p.onLand) {
        if (!f.grounded && t < 100) {
          f.vel.y = Math.min(f.vel.y, -26)
          // he steers his fall
          const e = lockOn(w, f, f.facing, 14, 1.2)
          if (e) {
            const dx = e.pos.x - f.pos.x, dz = e.pos.z - f.pos.z
            const d = Math.sqrt(dx * dx + dz * dz) || 1
            const v = Math.min(15, d * 5)
            f.kbX = (dx / d) * v
            f.kbZ = (dz / d) * v
            f.kbT = 2
          }
          return false
        }
      }
      if (pulses <= 1) {
        const r = (p.radius + (p.rpf ?? 0) * form) * (p.grows ? f.growK : 1)
        const at = p.at ?? 'self'
        const x = at === 'self' ? f.pos.x : f.mkx
        const z = at === 'self' ? f.pos.z : f.mkz
        const y = at === 'self' ? f.pos.y + 0.9 : f.mky
        blastAt(w, f, x, y, z, r, (p.damage + (p.dpf ?? 0) * form) * artMul(f), p.knockback ?? 8, p.up ?? 4, p.stun ?? 0.35, p.fall !== false, p.burn ?? 0, p.pull ?? 0, undefined, p.elem ? ELEM[p.elem] : 0, p.crater ?? 0)
        const big = p.damage >= 10 && r >= 3.5
        if (big && f.cast === 3) {
          flare(w, f.id, x, y, z, Math.min(11, r), superElem(f))
          chain(w, f, x, y, z, Math.min(11, r), superElem(f), 7)
        } else if (big && f.cast >= 5) flare(w, f.id, x, y, z, Math.min(5, r * 0.8), p.elem ? ELEM[p.elem] : 0)
        return true
      }
      const at = p.at ?? 'self'
      w.zones.push({ took: 0, 
        owner: f.id,
        x: at === 'self' ? f.pos.x : f.mkx,
        y: at === 'self' ? f.pos.y + 0.9 : f.mky,
        z: at === 'self' ? f.pos.z : f.mkz,
        r: p.radius + (p.rpf ?? 0) * form,
        dmg: (p.damage + (p.dpf ?? 0) * form) * (pulses >= ART.pulses ? dmgMul(f) : artMul(f)), // each pulse
        kb: p.knockback ?? 3,
        up: p.up ?? 1,
        stun: p.stun ?? 0.2,
        t: 0,
        left: pulses,
        every: ticks(p.every ?? 0.2),
        pull: p.pull ?? 0,
        burn: p.burn ?? 0,
        fall: false,
        shape: p.shape === 'column' ? 1 : p.shape === 'burst' ? 2 : 0,
        tint: ab.tint.main,
        hit: [],
        solo: false,
        fin: f.cast === 3 && pulses >= 5 && ab.do[ab.do.length - 1] === p ? 12 * artMul(f) : 0,
        elem: p.elem ? ELEM[p.elem] : 0,
        crater: p.crater ?? 0,
      })
      return !(p.grow && held)
    }
    case 'beam':
      return tickBeam(w, f, p, ab, held, t, form)
    case 'flurry':
      return tickFlurry(w, f, p, t, form)
    case 'strikes':
      return tickStrikes(w, f, p, t)
    case 'counter':
      return tickCounter(w, f, p, t)
    default:
      return true // blink, stretch, buff, summon, transform finish when they start
  }
}

function shotAt(w: World, f: Fighter, p: Projectile, ab: Ability, k: number, n: number): void {
  let [dx, dy, dz] = [f.cdx, f.cdy, f.cdz]
  if (n > 1 && p.spread) {
    const off = (k - (n - 1) / 2) * p.spread * 0.0174533
    const yaw = atan2(-dx, -dz) + off
    const cp = Math.sqrt(dx * dx + dz * dz)
    dx = -sin(yaw) * cp
    dz = -cos(yaw) * cp
  }
  let ox = f.pos.x + dx * 0.9
  let oy = f.pos.y + AIM_Y + dy * 0.9
  let oz = f.pos.z + dz * 0.9
  if (p.sky) {
    const t = lockOn(w, f, f.aimYaw, 30, 0.9)
    const tx = t ? t.pos.x : f.pos.x + f.cdx * 14
    const tz = t ? t.pos.z : f.pos.z + f.cdz * 14
    const spread = n > 1 ? (k - (n - 1) / 2) * 3 : 0
    ox = tx + spread
    oz = tz + (k % 2 === 0 ? 1 : -1) * 1.5
    oy = f.pos.y + 20
    dx = 0
    dy = -1
    dz = 0
  }
  spawnShot(w, f, p, ab, dx, dy, dz, ox, oy, oz)
}

function tickDash(w: World, f: Fighter, p: DashStrike, held: Held, t: number, form: number): boolean {
  const max = ticks(p.time)
  const hold = p.hold ? ticks(p.hold) : max
  const lim = held && t >= max - 1 ? hold : max
  const sgn = p.back ? -1 : 1
  if (p.aimed && t >= max - 1 && held) {
    // held: the jet goes on and follows the aim
    const c = cos(f.aimPitch)
    const tx = -sin(f.aimYaw) * c
    const ty = f.grounded ? Math.max(0, sin(f.aimPitch)) : sin(f.aimPitch)
    const tz = -cos(f.aimYaw) * c
    f.cdx += (tx - f.cdx) * 0.2
    f.cdy += (ty - f.cdy) * 0.2
    f.cdz += (tz - f.cdz) * 0.2
    f.facing = atan2(-f.cdx, -f.cdz)
  }
  // a leap or a strike goes to the enemy in front, not past him
  const prey = !p.aimed && !p.back && (p.lift || p.radius > 0) ? lockOn(w, f, f.facing, 16, 0.8) : null
  let speed = p.speed
  if (prey) {
    const dx = prey.pos.x + prey.vel.x * 0.15 - f.pos.x, dz = prey.pos.z + prey.vel.z * 0.15 - f.pos.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d > 0.6) {
      f.cdx += (dx / d - f.cdx) * 0.25
      f.cdz += (dz / d - f.cdz) * 0.25
      const l = Math.sqrt(f.cdx * f.cdx + f.cdz * f.cdz) || 1
      f.cdx /= l
      f.cdz /= l
      f.facing = atan2(-f.cdx, -f.cdz)
    }
    // a leap is as long as the way to him
    if (p.lift && p.radius <= 0) speed = Math.max(p.speed * 0.3, Math.min(p.speed * 1.9, (d * 60) / Math.max(12, max - t + 14)))
  }
  f.kbX = f.cdx * speed * sgn
  f.kbZ = f.cdz * speed * sgn
  f.kbT = 3
  f.vel.y = p.aimed ? f.cdy * p.speed : (p.lift ?? 0)
  f.airTopY = f.pos.y
  const hs = Math.sqrt(sq(f.vel.x) + sq(f.vel.z))
  let hitSomeone = false
  for (const o of foes(w, f)) {
    const dx = o.pos.x - f.pos.x
    const dz = o.pos.z - f.pos.z
    if (dx * dx + dz * dz > sq(p.radius + 1.1) || Math.abs(o.pos.y - f.pos.y) > 2.2) continue
    hurt(w, f, o, (p.damage + (p.dpf ?? 0) * form) * artMul(f), f.cdx, f.cdz, p.knockback ?? 6, p.up ?? 3, p.stun ?? 0.35)
    if (p.arcs && p.arcs > 0) {
      let n = p.arcs
      for (const e of foes(w, f)) {
        if (e === o || n <= 0) continue
        if (sq(e.pos.x - o.pos.x) + sq(e.pos.z - o.pos.z) > sq(p.arcRange ?? 5)) continue
        hurt(w, f, e, (p.damage + (p.dpf ?? 0) * form) * 0.5 * dmgMul(f), e.pos.x - o.pos.x, e.pos.z - o.pos.z, 2, 1, p.stun ?? 0.35)
        n--
      }
    }
    hitSomeone = true
    break
  }
  const wall = t > 4 && hs < p.speed * 0.25 * (p.aimed ? Math.sqrt(1 - f.cdy * f.cdy) : 1)
  if (hitSomeone || wall || t + 1 >= lim) {
    f.kbX *= p.aimed ? 0.5 : 0.3
    f.kbZ *= p.aimed ? 0.5 : 0.3
    if (p.aimed) f.vel.y *= 0.4
    return true
  }
  return false
}

function tickBeam(w: World, f: Fighter, p: Beam, ab: Ability, held: Held, t: number, form: number): boolean {
  const k = p.charge ? Math.min(1, f.castK / ticks(p.charge)) : 1
  const dmg = ((p.damage + ((p.damageMax ?? p.damage) - p.damage) * k + (p.dpf ?? 0) * form) * dmgMul(f))
  const half = p.width + ((p.widthMax ?? p.width) - p.width) * k + (p.wpf ?? 0) * form
  const kb = (p.knockback ?? 5) + ((p.knockbackMax ?? p.knockback ?? 5) - (p.knockback ?? 5)) * k
  const dur = ticks(p.time)
  const every = p.every ? ticks(p.every) : dur
  const pulses = Math.max(1, Math.round(dur / every))
  f.kbX *= 0.5
  f.kbZ *= 0.5
  if (t % every === 0 && t < dur) {
    const o = { x: f.pos.x, y: f.pos.y + AIM_Y, z: f.pos.z }
    const d = { x: f.cdx, y: f.cdy, z: f.cdz }
    let range = p.range
    const hit = raycast(w.geo, o, d, range)
    if (hit >= 0) range = hit
    for (const e of foes(w, f)) {
      const rx = e.pos.x - o.x
      const ry = e.pos.y + 0.9 - o.y
      const rz = e.pos.z - o.z
      const along = rx * d.x + ry * d.y + rz * d.z
      if (along < 0 || along > range + 0.4) continue
      const px2 = rx - d.x * along
      const py2 = ry - d.y * along
      const pz2 = rz - d.z * along
      if (px2 * px2 + py2 * py2 + pz2 * pz2 > sq(half + 0.45)) continue
      hurt(w, f, e, dmg / pulses, d.x, d.z, kb, 2, p.stun ?? 0.3)
    }
    w.events.push({ kind: 'beam', f: f.id, x: o.x, y: o.y, z: o.z, a: range })
  }
  void held
  void ab
  return t + 1 >= dur
}

function tickFlurry(w: World, f: Fighter, p: Flurry, t: number, form: number): boolean {
  const dur = ticks(p.time)
  const every = ticks(p.every)
  f.kbX = f.cdx * (p.step ?? 0)
  f.kbZ = f.cdz * (p.step ?? 0)
  f.kbT = 2
  if (t % every === 0) {
    const last = t + every >= dur
    const reach = p.range + reachAdd(f)
    for (const e of foes(w, f)) {
      const dx = e.pos.x - f.pos.x
      const dz = e.pos.z - f.pos.z
      const d = Math.sqrt(dx * dx + dz * dz)
      if (d > reach + 0.4 || Math.abs(e.pos.y - f.pos.y) > 1.6) continue
      if (d > 0.4 && (dx * f.cdx + dz * f.cdz) / d < 0.3) continue
      const dmg = (p.damage + (p.dpf ?? 0) * form) * dmgMul(f) * (last ? (p.last ?? 1) : 1)
      hurt(w, f, e, dmg, dx, dz, last ? (p.lastKnockback ?? 9) : (p.knockback ?? 1.2), last ? 4 : 0.3, last ? 0.45 : (p.stun ?? 0.2))
    }
  }
  return t + 1 >= dur
}

function tickStrikes(w: World, f: Fighter, p: Strikes, t: number): boolean {
  let end = 0
  for (const h of p.hits) end = Math.max(end, ticks(h.t))
  end += 8
  if (p.lunge) {
    f.kbX = f.cdx * p.lunge
    f.kbZ = f.cdz * p.lunge
    f.kbT = 2
  }
  if (p.absorb) {
    for (let i = w.shots.length - 1; i >= 0; i--) {
      const s = w.shots[i]!
      if (s.owner !== f.id && sq(s.x - f.pos.x - f.cdx * 1.5) + sq(s.z - f.pos.z - f.cdz * 1.5) < sq(p.absorb) && w.fighters[s.owner]?.team !== f.team) w.shots.splice(i, 1)
    }
  }
  for (const h of p.hits) {
    if (t !== ticks(h.t)) continue
    const cx = p.marked ? f.mkx : f.pos.x + f.cdx * h.reach
    const cz = p.marked ? f.mkz : f.pos.z + f.cdz * h.reach
    for (const e of foes(w, f)) {
      if (sq(e.pos.x - cx) + sq(e.pos.z - cz) > sq(h.radius + 0.6) || Math.abs(e.pos.y - f.pos.y) > 2.6) continue
      hurt(w, f, e, h.damage * artMul(f), e.pos.x - f.pos.x, e.pos.z - f.pos.z, h.knockback ?? 4, h.up ?? 2, h.stun ?? 0.3)
      if (h.down) e.vel.y = -h.down
      if (h.lift) e.vel.y = h.lift
    }
    w.events.push({ kind: 'blast', f: f.id, x: cx, y: f.pos.y + 0.9, z: cz, a: h.radius })
  }
  return t >= end
}

/** A wall that comes up under an enemy throws him up. */
function wallBump(w: World, f: Fighter, x: number, y: number, z: number, half: number): void {
  for (const e of foes(w, f)) {
    const dx = e.pos.x - x
    const dz = e.pos.z - z
    const along = dx * f.cdz - dz * f.cdx
    const deep = dx * f.cdx + dz * f.cdz
    if (Math.abs(along) > half + 0.6 || Math.abs(deep) > 2.2 || Math.abs(e.pos.y - y) > 2) continue
    hurt(w, f, e, 9 * artMul(f), f.cdx, f.cdz, 5, 8, 0.45)
  }
}

/** The cold of a frost pool bites enemies who stay inside. */
function poolBite(w: World): void {
  for (const o of w.living.objs) {
    const f = w.fighters[o.owner]
    if (o.kind !== OBJ.FROST_POOL || !f || (w.tick - o.born) % 24 !== 23) continue
    for (const e of foes(w, f)) if (sq(e.pos.x - o.x) + sq(e.pos.z - o.z) < sq(o.r) && Math.abs(e.pos.y - o.y) < 1.5) {
      e.lastHitBy = f.id
      e.lastHitT = 180
      impactHurt(w, e, 2.4 * dmgMul(f))
    }
  }
}

function doObject(w: World, f: Fighter, p: ObjP): void {
  const k = p.size ?? 1
  const rg = p.range ?? 3
  let x = f.pos.x + f.cdx * rg
  let z = f.pos.z + f.cdz * rg
  if (p.at === 'foe') {
    const t = lockOn(w, f, f.aimYaw, rg + 8, 0.9)
    if (t) {
      x = t.pos.x
      z = t.pos.z
    }
    // the caster stands on a pillar already
    if (p.what === 'pillar' && sq(x - f.pos.x) + sq(z - f.pos.z) < 4.5) return
  } else if (p.at === 'self') {
    x = f.pos.x
    z = f.pos.z
  }
  const g = terrainAt(w.geo.hf, x, z)
  const y = g ? g.h : f.pos.y
  const yaw = atan2(-f.cdx, -f.cdz)
  const life = p.life ?? 8
  switch (p.what) {
    case 'stone-wall':
      spawnObject(w, f.id, OBJ.STONE_WALL, x, y - 0.3, z, yaw, 3 * k, 1.6 * k, 0.5, p.hp ?? 60, life)
      wallBump(w, f, x, y, z, 3 * k)
      break
    case 'pillar':
      // it grows out of the ground and carries who stands on it (stepLiving)
      spawnObject(w, f.id, OBJ.PILLAR, x, y - 0.3, z, yaw, (p.at === 'self' ? 1.05 : 0.8) * k, 3 * k, (p.at === 'self' ? 1.05 : 0.8) * k, p.hp ?? 40, life)
      break
    case 'ice-wall':
      spawnObject(w, f.id, OBJ.ICE_WALL, x, y - 0.2, z, yaw, 2.5 * k, 1.5 * k, 0.4, p.hp ?? 30, life)
      wallBump(w, f, x, y, z, 2.5 * k)
      break
    case 'frost-pool':
      spawnObject(w, f.id, OBJ.FROST_POOL, x, y, z, 0, 5 * k, 0.1, 5 * k, 1, life)
      break
    case 'ward':
      spawnObject(w, f.id, OBJ.WARD, f.pos.x, f.pos.y + 1, f.pos.z, 0, 4 * k, 1, 4 * k, 1, life)
      break
    case 'fire-ring':
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.2832
        addFire(w, f.pos.x + cos(a) * 4 * k, y, f.pos.z + sin(a) * 4 * k, 5)
      }
      break
  }
}

function doDefend(w: World, f: Fighter, p: Guardian): void {
  f.dfT = ticks(p.time)
  f.dfKind = DEFENCES.indexOf(p.what)
  f.dfReduce = p.reduce ?? 0
  f.dfThorn = p.thorns ?? 0
  f.dfRegen = p.regen ?? 0
  f.dfShots = p.shots === 'absorb' ? 1 : p.shots === 'reflect' ? 2 : 0
  if (p.poise) f.poise = Math.max(f.poise, p.poise)
  if (p.what !== 'cloak') f.burnT = 0
  w.events.push({ kind: 'defend', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: f.dfKind })
}

/** The stance waits for a hit. A hit starts the answer; no hit ends the stance. */
function tickCounter(w: World, f: Fighter, p: Counter, t: number): boolean {
  if (f.pyHit) {
    f.pyHit = false
    f.pyT = 0
    const near = foes(w, f).filter(e => sq(e.pos.x - f.pos.x) + sq(e.pos.z - f.pos.z) < sq(p.radius + 0.4))
    blastAt(w, f, f.pos.x, f.pos.y + 0.9, f.pos.z, p.radius, p.damage * dmgMul(f), p.knockback ?? 9, p.up ?? 5, p.stun ?? 0.6, true, p.burn ?? 0, 0, undefined, p.elem ? ELEM[p.elem] : 0, p.crater ?? 0)
    if (p.slow) for (const e of near) e.slowT = Math.max(e.slowT, ticks(p.slow))
    f.invuln = Math.max(f.invuln, ticks(0.35))
    return true
  }
  if (t >= ticks(p.time)) {
    f.pyT = 0
    return true
  }
  return false
}

function doBlink(w: World, f: Fighter, p: Blink): void {
  const range = p.range
  // aim from the move keys is not known here: use the aim direction, assist to a foe
  let dx = f.cdx
  let dz = f.cdz
  const l0 = Math.sqrt(dx * dx + dz * dz) || 1
  dx /= l0
  dz /= l0
  let dist = range
  const foe = lockOn(w, f, f.aimYaw, range + 4, 0.7)
  let tx = f.pos.x + dx * dist
  let tz = f.pos.z + dz * dist
  if (foe) {
    // land behind the foe, facing it
    const fx = -sin(foe.facing)
    const fz = -cos(foe.facing)
    tx = foe.pos.x - (p.behind === false ? 0 : fx * 1.6)
    tz = foe.pos.z - (p.behind === false ? 0 : fz * 1.6)
    dist = Math.sqrt(sq(tx - f.pos.x) + sq(tz - f.pos.z))
  }
  const o = { x: f.pos.x, y: f.pos.y + 0.9, z: f.pos.z }
  const ddx = tx - f.pos.x
  const ddz = tz - f.pos.z
  const dl = Math.sqrt(ddx * ddx + ddz * ddz) || 1
  const hit = raycast(w.geo, o, { x: ddx / dl, y: 0, z: ddz / dl }, dl)
  if (hit >= 0 && hit < dl) {
    tx = f.pos.x + (ddx / dl) * Math.max(0, hit - 0.6)
    tz = f.pos.z + (ddz / dl) * Math.max(0, hit - 0.6)
  }
  emit(w, 'blink', f, 0)
  f.pos.x = tx
  f.pos.z = tz
  f.vel.x = f.vel.z = 0
  if (foe) f.facing = atan2(foe.pos.x - tx, foe.pos.z - tz) + 0 * dist
  f.invuln = Math.max(f.invuln, ticks(p.invuln ?? 0.2))
  const ter = terrainAt(w.geo.hf, tx, tz)
  if (ter && f.pos.y < ter.h) f.pos.y = ter.h
  emit(w, 'blink', f, 1)
}

function doStretch(w: World, f: Fighter, p: Stretch): void {
  const o = { x: f.pos.x, y: f.pos.y + AIM_Y, z: f.pos.z }
  const d = { x: f.cdx, y: f.cdy, z: f.cdz }
  let range = p.range
  const wall = raycast(w.geo, o, d, range)
  if (wall >= 0) range = wall
  let best: Fighter | null = null
  let bd = 1e9
  for (const e of foes(w, f)) {
    const rx = e.pos.x - o.x
    const ry = e.pos.y + 0.9 - o.y
    const rz = e.pos.z - o.z
    const along = rx * d.x + ry * d.y + rz * d.z
    if (along < 0 || along > range + 0.4) continue
    const off = sq(rx - d.x * along) + sq(ry - d.y * along) + sq(rz - d.z * along)
    if (off < 1.4 && along < bd) {
      bd = along
      best = e
    }
  }
  w.events.push({ kind: 'beam', f: f.id, x: o.x, y: o.y, z: o.z, a: best ? bd : range })
  if (best) {
    if (p.damage || p.knockback) hurt(w, f, best, (p.damage ?? 0) * dmgMul(f), d.x, d.z, p.knockback ?? 5, 2, 0.3)
    if (p.pull === 'foe') {
      best.pos.x = f.pos.x + d.x * 2
      best.pos.z = f.pos.z + d.z * 2
    } else if (p.pull === 'self') {
      f.pos.x = best.pos.x - d.x * 1.6
      f.pos.z = best.pos.z - d.z * 1.6
      f.vel.x = f.vel.z = 0
    }
  } else if (p.pull === 'self' && wall >= 0) {
    // grapple to the wall or ledge
    f.pos.x = o.x + d.x * Math.max(0, wall - 0.8)
    f.pos.z = o.z + d.z * Math.max(0, wall - 0.8)
    f.pos.y = Math.max(f.pos.y, o.y + d.y * wall - AIM_Y)
    f.vel.x = f.vel.z = 0
    f.vel.y = 6
  }
}

function doBuff(f: Fighter, p: Buff): void {
  f.bT = ticks(p.time)
  f.bSpeed = p.speed ?? 1
  f.bDmg = p.damage ?? 1
  f.bKb = p.knockback ?? 1
  f.bReduce = p.reduce ?? 0
  f.bFly = p.fly === true
  f.bReflect = p.reflect ?? 0
  f.bDodge = p.dodge ?? 0
  if (p.poise) f.poise += p.poise
  if (p.heal) f.hp = Math.min(f.maxHp, f.hp + p.heal * HP_K)
}

function doSummon(w: World, f: Fighter, p: Summon): void {
  const form = Math.max(0, formLevel(f) - 1)
  const n = p.count + (p.cpf ?? 0) * form
  const hero = p.hero ?? f.hero
  let made = 0
  // recall: a second press removes the clones
  const mine = w.fighters.filter(c => c.owner === f.id && c.clone > 0 && alive(c))
  if (mine.length > 0) {
    for (const c of mine) c.clone = 1
    return
  }
  for (let k = 0; k < n; k++) {
    let slot = w.fighters.findIndex(c => c.owner === f.id && c.clone > 0 && !alive(c))
    const ang = ((k + 1) / (n + 1)) * 3.1416 - 1.5708
    const sx = f.pos.x + cos(f.facing + ang) * 2
    const sz = f.pos.z - sin(f.facing + ang) * 2 * -1
    if (slot < 0) {
      if (w.fighters.length >= 31) break
      slot = w.fighters.length
      const c = createFighter(slot, hero, { x: sx, y: f.pos.y + 0.3, z: sz }, 70, f.team)
      w.fighters.push(c)
    }
    const c = w.fighters[slot]!
    c.pos.x = sx
    c.pos.y = f.pos.y + 0.3
    c.pos.z = sz
    c.vel.x = c.vel.y = c.vel.z = 0
    c.act = ACT.NONE
    c.hp = Math.max(8, f.maxHp * p.hpFrac)
    c.maxHp = c.hp
    c.team = f.team
    c.owner = f.id
    c.clone = ticks(p.life)
    c.cloneDmg = p.damage
    c.formHp = 0
    c.invuln = ticks(0.4)
    c.bot = 70
    initAbilities(c)
    made++
  }
  if (made > 0) emit(w, 'summon', f, made)
}

function doTransform(w: World, f: Fighter, p: Transform): void {
  if (p.levels) f.formHp = Math.min(maxFormHp(f.hero), f.formHp + layerOf(f.hero) * p.levels)
  if (p.scale) {
    f.giant = p.scale
    f.giantT = ticks(p.time ?? 3)
  }
  if (p.heal) f.hp = Math.min(f.maxHp, f.hp + p.heal * HP_K)
  emit(w, 'transform', f, formLevel(f))
}

/** Patterns that move the caster themselves: no air hold. */
const ownMotion = (p: Pattern | undefined): boolean => p !== undefined && (p.kind === 'dash' || p.kind === 'blink' || (p.kind === 'blast' && p.onLand === true))

/** The element of the super that he throws now. */
function superElem(f: Fighter): number {
  for (const p of abilityOf(f, 2)?.do ?? []) if ('elem' in p && p.elem) return ELEM[p.elem as Elem]
  return f.element === 'none' ? 0 : (ELEM[f.element as Elem] ?? 0)
}

/** Combat tick while casting. Returns the movement scale. In the air the caster is held up until the cast ends. */
export function castTick(w: World, f: Fighter, i: Intent): number {
  const slot = f.cast - 1
  const ab = abilityOf(f, slot)
  if (ab && !f.grounded && !ownMotion(ab.do[Math.max(0, Math.min(f.castI, ab.do.length - 1))])) hangUp(f, 3)
  if (!ab || f.act !== ACT.CAST) {
    f.cast = 0
    return 1
  }
  if (f.duel > 0) {
    // his super stands against another one: he holds it with both hands
    f.castT += 1
    f.actT = f.castT
    f.invuln = Math.max(f.invuln, 2)
    if (!f.grounded) hangUp(f, 3)
    return 0
  }
  const key = SLOT_KEYS[slot]!
  const held = (i.buttons & key) !== 0
  f.castT += 1
  f.actT = f.castT
  // charge hold (first pattern with a charge field)
  const first = ab.do[0]
  if (f.castI === -1) {
    f.facing = f.aimYaw
    if (first && first.kind === 'beam' && first.charge && held && f.castK < ticks(first.charge)) {
      f.castK += 1
      return 0.2
    }
    const wind = ticks(ab.windup ?? 0.1)
    if (ab.guarded) f.invuln = Math.max(f.invuln, 2)
    if (f.castT - f.castK < wind) return ab.guarded ? 0.2 : slot < 3 || slot === S_POWER ? 0.2 : 0.5
    f.castI = 0
    if (wind > 14) emit(w, 'castgo', f, slot)
    if (slot === 2 && superClash(w, f, superElem, q => q.castT < 999)) return 0
    begin(w, f, ab, ab.do[0]!)
  }
  let mv = 0.3
  while (f.castI >= 0 && f.castI < ab.do.length) {
    const p = ab.do[f.castI]!
    const done = tickPattern(w, f, ab, p, held)
    if (p.kind === 'dash') mv = 0
    if (!done) return mv
    f.castI += 1
    if (f.castI < ab.do.length) begin(w, f, ab, ab.do[f.castI]!)
    else {
      f.castP = 0
      break
    }
  }
  // recovery
  if (f.castI >= ab.do.length) {
    f.castP += 1
    if (f.castP >= ticks(ab.recover ?? 0.2)) {
      f.cast = 0
      f.act = ACT.NONE
      f.actT = 0
    }
  }
  return mv
}

export function cancelCast(f: Fighter): void {
  // hit in the build-up: the attack never came, so most of the power comes back
  if (f.cast > 0 && f.castI === -1) f.mana = Math.min(MANA.max, f.mana + manaCost(f.cast - 1) * 0.7)
  f.cast = 0
  f.castT = 0
  f.castI = -1
  f.duel = 0
  f.pyT = 0
  f.pyHit = false
}

const BOOMS: BlastFn = (w, a, x, y, z, r, dmg, kb, up, stun, burn, elem, dig) => void blastAt(w, a, x, y, z, r, dmg, kb, up, stun, true, burn, 0, undefined, elem, dig)

// --- world step: shots, zones, burn, clones, buffs -----------------------------
export function stepAbilitiesWorld(w: World): void {
  poolBite(w)
  attract(w)
  stepShots(w)
  stepClashes(w, BOOMS)
  stepBooms(w, BOOMS)
  stepZones(w)
  stepDragons(w, (ww, a, x, y, z, r, dmg, kb, up, stun, burn, elem, dig) => void blastAt(ww, a, x, y, z, r, dmg, kb, up, stun, true, burn, 0, undefined, elem, dig), hurt)
  for (const f of w.fighters) {
    if (f.state === 'rush' && alive(f)) rushStrike(w, f)
    if (f.bT > 0) f.bT -= 1
    if (f.slowT > 0) f.slowT -= 1
    if (f.wetT > 0) f.wetT -= 1
    if (f.pyT > 0) f.pyT -= 1
    if (f.dfT > 0) {
      f.dfT -= 1
      if (f.dfRegen > 0 && alive(f) && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + (f.dfRegen * HP_K) / 60)
      if (f.dfT === 0) {
        f.dfKind = 0
        f.dfReduce = 0
        f.dfThorn = 0
        f.dfRegen = 0
        f.dfShots = 0
      }
    }
    if (alive(f)) {
      addPower(f, POWER.second / 60)
      const fd = formDef(f)
      if (fd?.regen && f.hp < f.maxHp) f.hp = Math.min(f.maxHp, f.hp + fd.regen / 60)
    }
    if (f.giantT > 0) {
      f.giantT -= 1
      if (f.giantT <= 0) f.giant = 1
    }
    if (f.burnT > 0 && alive(f)) {
      f.burnT -= 1
      if (f.burnT % 30 === 0 && f.act !== ACT.DEAD) {
        f.hp -= 1.5
        if (f.hp <= 0) deal(w, w.fighters[f.lastHitBy] ?? f, f, 0, 0, 0, 0, 0, 1, 0, true)
      }
    }
    if (f.clone > 0 && alive(f)) {
      f.clone -= 1
      if (f.clone === 0 || w.fighters[f.owner]?.act === ACT.DEAD) {
        f.act = ACT.DEAD
        f.hp = 0
        f.respawnT = 1e9
        f.pos.y = -200
        f.clone = 0
      }
    }
  }
}

/** The shoulder hit of a rush Shift: one hit per foe per rush, at the front of the fighter. */
function rushStrike(w: World, f: Fighter): void {
  const fx = -sin(f.facing)
  const fz = -cos(f.facing)
  hurtWorld(w, f.pos.x + fx * 1.0, f.pos.y + 1, f.pos.z + fz * 1.0, 0.9, 12, 0) // the shoulder breaks what is in front
  for (const t of foes(w, f)) {
    if (f.rushHit.includes(t.id)) continue
    const dx = t.pos.x - (f.pos.x + fx * 0.8)
    const dz = t.pos.z - (f.pos.z + fz * 0.8)
    const dy = t.pos.y - f.pos.y
    if (dx * dx + dz * dz > 1.5 * 1.5 || dy > 1.8 || dy < -1.8) continue
    f.rushHit.push(t.id)
    hurt(w, f, t, 10, fx, fz, 11, 3, 0.35)
    w.events.push({ kind: 'rush_hit', f: f.id, x: t.pos.x, y: t.pos.y + 0.9, z: t.pos.z, a: 10 })
  }
}

function stepShots(w: World): void {
  // clashes: a stronger shot wins, equal ones both burst
  for (let a = 0; a < w.shots.length; a++) {
    const A = w.shots[a]
    if (!A) continue
    for (let b = a + 1; b < w.shots.length; b++) {
      const B = w.shots[b]
      if (!B || w.fighters[A.owner]?.team === w.fighters[B.owner]?.team) continue
      if (sq(A.x - B.x) + sq(A.y - B.y) + sq(A.z - B.z) > sq(A.r + B.r + 0.6)) continue
      if (lock(w, A, B)) {
        // strong against strong: they stand and push
        w.shots.splice(b, 1)
        w.shots.splice(a, 1)
        a--
        break
      }
      const m = meet(w, A, B)
      if (m) {
        if (!m.b) w.shots.splice(b--, 1)
        if (m.a) continue
        w.shots.splice(a--, 1)
        break
      }
      if (A.cal === B.cal) {
        const o = w.fighters[A.owner]!
        blastAt(w, o, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, 3 + A.r + B.r, (A.dmg + B.dmg) / 4, 8, 2, 0.3, true, 0, 0)
        w.shots.splice(b, 1)
        w.shots.splice(a, 1)
        w.events.push({ kind: 'clash', f: A.owner, x: A.x, y: A.y, z: A.z, a: 0 })
        a--
        break
      }
      if (A.cal > B.cal) w.shots.splice(b, 1)
      else {
        w.shots.splice(a, 1)
        a--
        break
      }
      b--
    }
  }
  let k = 0
  while (k < w.shots.length) {
    const s = w.shots[k]!
    const o = w.fighters[s.owner]!
    let dead = w.tick - s.born >= s.life
    if (!dead && press(w, s)) {
      if (s.life > 0) s.born += 1 // it does not get older while it stands
      k++
      continue
    }
    const steer = Math.max(s.homing, STEER[s.shape]!)
    {
      const t = nearestFoeTo(w, o, s.x, s.z, s.homing > 0 ? 30 : 14)
      // only an enemy in front: a shot that is past him does not come back
      if (t && !s.hit.includes(t.id) && (s.homing > 0 || (t.pos.x - s.x) * s.dx + (t.pos.z - s.z) * s.dz > 0)) {
        const tx = t.pos.x - s.x
        const ty = t.pos.y + 1 - s.y
        const tz = t.pos.z - s.z
        const l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1
        const r = Math.min(1, (steer / 60) * 4)
        s.dx += (tx / l - s.dx) * r
        s.dy += (ty / l - s.dy) * r
        s.dz += (tz / l - s.dz) * r
        const m = Math.sqrt(s.dx * s.dx + s.dy * s.dy + s.dz * s.dz) || 1
        s.dx /= m
        s.dy /= m
        s.dz /= m
      }
    }
    if (s.grav) s.dy -= (s.grav / 60) * 0.1
    const step = s.speed / 60
    const hit = raycast(w.geo, { x: s.x, y: s.y, z: s.z }, { x: s.dx, y: s.dy, z: s.dz }, step + 0.2)
    if (hit >= 0 && hit < step + 0.2) dead = true
    s.x += s.dx * step
    s.y += s.dy * step
    s.z += s.dz * step
    const ter = terrainAt(w.geo.hf, s.x, s.z)
    if (s.ground) {
      // waves and spikes follow the ground and stop at the edge
      if (!ter || ter.h < -20 || ter.h - s.y > 1.6) dead = true
      else {
        s.y = ter.h + 0.6
        s.dy = 0
        if ((w.tick - s.born) % 5 === 0) hurtWorld(w, s.x, s.y, s.z, s.r, s.dmg * 0.9, s.burn > 0 && s.elem === 0 ? 1 : s.elem, s.elem === 2)
      }
    } else if (ter && s.y < ter.h) dead = true
    if (!dead) {
      for (const t of w.fighters) {
        if (t === o || t.team === o.team || !alive(t) || t.invuln > 0 || s.hit.includes(t.id)) continue
        const dy = s.y - Math.min(Math.max(s.y, t.pos.y + 0.2), t.pos.y + 1.6)
        const dx = s.x - t.pos.x
        const dz = s.z - t.pos.z
        const rr = s.r + SHOT_WIDE[s.shape]! + C.target_radius + (t.dfShots > 0 ? 0.6 : 0)
        if (dx * dx + dy * dy + dz * dz > rr * rr) continue
        if (t.dfT > 0 && t.dfShots > 0) {
          w.events.push({ kind: 'warded', f: t.id, x: s.x, y: s.y, z: s.z, a: t.dfShots })
          if (t.dfShots === 2) {
            s.owner = t.id
            s.dx = -s.dx
            s.dy = -s.dy
            s.dz = -s.dz
            s.hit = []
            s.born = w.tick
          } else {
            s.explode = 0
            dead = true
          }
          break
        }
        const keep = t.act === ACT.GUARD ? reflectKeep(t) : -1
        const gx = -sin(t.facing)
        const gz = -cos(t.facing)
        if (keep >= 0 && -(s.dx * gx + s.dz * gz) > 0.3) {
          // the guard throws the shot back
          s.owner = t.id
          s.dx = -s.dx
          s.dy = -s.dy
          s.dz = -s.dz
          s.dmg *= keep
          s.hit = []
          s.born = w.tick
          break
        }
        s.hit.push(t.id)
        if (s.explode <= 0) hurt(w, o, t, s.dmg, s.dx, s.dz, s.kb, s.up, s.stun)
        else hurt(w, o, t, s.dmg, s.dx, s.dz, s.kb, s.up, s.stun)
        const wet = t.wetT > 0
        soak(w, o, t, s.elem)
        if (s.burn > 0 && !wet) t.burnT = Math.max(t.burnT, ticks(s.burn))
        if (s.slow > 0) t.slowT = Math.max(t.slowT, ticks(s.slow))
        if (s.pierce > 0) s.pierce -= 1
        else {
          dead = true
          break
        }
      }
    }
    // a shot that explodes does it at the place where it is nearest to an enemy
    if (!dead && s.explode > 0) {
      for (const t of foes(w, o)) {
        const x = t.pos.x - s.x, y = t.pos.y + 0.9 - s.y, z = t.pos.z - s.z
        if (x * x + y * y + z * z < sq(s.explode * 0.6) && x * s.dx + y * s.dy + z * s.dz <= step * 0.5) dead = true
      }
    }
    if (dead) {
      if (s.explode > 0) {
        blastAt(w, o, s.x, s.y, s.z, s.explode, s.dmg * 0.85, s.kb, s.up, s.stun, true, s.burn, 0, s.hit, s.elem, s.crater)
        flare(w, o.id, s.x, s.y, s.z, s.explode, s.elem)
        if (s.explode > 5) chain(w, o, s.x, s.y, s.z, s.explode, s.elem, 5)
      } else if (s.dmg >= 10) flare(w, o.id, s.x, s.y, s.z, Math.min(2.6, 1.1 + s.r), s.elem)
      else hurtWorld(w, s.x, s.y, s.z, 1.3 + s.r, s.dmg * 1.6, s.burn > 0 && s.elem === 0 ? 1 : s.elem)
      w.shots.splice(k, 1)
    } else k++
  }
}

/**
 * A pulse of a zone that pulls (tornado, water arms). It takes hold of each enemy only HOLD times. After that it still does
 * its damage and drags at him, but he can act: run, jump, or use Shift to get out. So no zone can lock anybody.
 */
const HOLD = 2
function windPulse(w: World, o: Fighter, z: Zone): void {
  const free: Fighter[] = []
  for (const t of foes(w, o)) {
    let n = 0
    for (const h of z.hit) if (h === t.id) n++
    if (n < HOLD) continue
    free.push(t)
  }
  const ids = free.map(t => t.id)
  const before = ids.length
  const dmg = z.dmg * (1 + 0.6 * (z.deb ?? 0))
  blastAt(w, o, z.x, z.y, z.z, z.r, dmg, z.kb, z.up, z.stun, z.fall, z.burn, z.pull, ids, z.took === 2 || z.took === 5 ? z.took : z.elem, z.crater)
  for (let k = before; k < ids.length; k++) z.hit.push(ids[k]!)
  for (const t of free) {
    const dx = z.x - t.pos.x, dz = z.z - t.pos.z
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d > z.r + 0.4 || Math.abs(t.pos.y + 0.9 - z.y) > z.r + 1) continue
    t.lastHitBy = o.id
    t.lastHitT = 180
    impactHurt(w, t, dmg)
    w.events.push({ kind: 'gust', f: t.id, x: t.pos.x, y: t.pos.y + 0.9, z: t.pos.z, a: z.elem })
    const v = Math.min(z.pull, 8) * 0.55
    t.vel.x += (dx / (d || 1)) * v
    t.vel.z += (dz / (d || 1)) * v
  }
}

function stepZones(w: World): void {
  feedWinds(w)
  let k = 0
  while (k < w.zones.length) {
    const z = w.zones[k]!
    const o = w.fighters[z.owner]!
    if (z.t <= 0) {
      if (z.pull > 0 && !z.solo) windPulse(w, o, z)
      else blastAt(w, o, z.x, z.y, z.z, z.r, z.dmg, z.kb, z.up, z.stun, z.fall, z.burn, z.pull, z.solo ? z.hit : undefined, z.elem, z.crater)
      z.left -= 1
      z.t = z.every
    } else z.t -= 1
    if (z.left <= 0) {
      if (z.fin > 0) {
        // the end of a super that was a storm: it bursts
        blastAt(w, o, z.x, z.y, z.z, z.r, z.fin, 15, 7, 0.5, true, z.burn, 0, undefined, z.elem, 0.8)
        flare(w, o.id, z.x, z.y, z.z, Math.min(9, z.r), z.elem)
        chain(w, o, z.x, z.y, z.z, Math.min(9, z.r), z.elem, 5)
      }
      w.zones.splice(k, 1)
    }
    else k++
  }
}

void speedMul
void next
