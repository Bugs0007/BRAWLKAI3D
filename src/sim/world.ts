// One round. Fixed 60 Hz step, seeded RNG, plain data. The render layer reads
// this and never writes it.
import { setForm } from './abilities/forms'
import { hide, makeRule, royaleStart, stepRule, type Rule, type RuleSetup } from './rules'
import type { Later } from './combat/boom'
import { pushClash, type Clash } from './combat/clash'
import { carry, heldTick } from './combat/grab'
import { createPhys, type Phys } from './physics/phys'
import { addBox, newStruct, stepPhys } from './physics/chunks'
import { stepGusts } from './physics/gust'
import { stepBodies } from './physics/bodies'
import { botIntent } from './ai/wander'
import { breathe } from './combat/breath'
import { explodeEnv } from './level/living'
import { restoreSolids, stepSolids } from './level/landmarks'
import { stepRocks, type Rock } from './abilities/rocks'
import { killFighter, startBody, combatPost, combatPre, deadTick, makeOrbs, stepWorldCombat, type Orb, type Proj } from './combat/combat'
import type { Dragon } from './abilities/dragon'
import { bufferSkill, stepAbilitiesWorld, initAbilities, smashDown, type Shot, type Zone } from './abilities/engine'
import { combat as CT, ticks } from './combat/tuning'
import { ACT } from './fighter'
import { chaseTick, critTick, pursue } from './combat/crit'
import type { SimEvent } from './events'
import { createFighter, type Fighter } from './fighter'
import { hashState } from './hash'
import type { Intent } from './input'
import { BTN, NO_INPUT } from './input'
import { padInput } from './level/flowlines'
import { greybox, type Level } from './level/greybox'
import { makeLiving, stepLiving, type Living } from './level/living'
import { loadLevel } from './level/registry'
import { stepFighter, tk } from './movement/flow'
import { heroTuning, HERO_IDS, type HeroId, type Tuning } from './movement/tuning'
import type { Geo } from './physics/geom'
import type { V3 } from './vec'
import { makeRng, type Rng } from './rng'

export const STEP_HZ = 60
export const DT = 1 / STEP_HZ

/** A road piece: kind 0 = ice (ice surf), 1 = rock (earth ride ramp). pitch = climb angle in radians. */
export type Road = { x: number; y: number; z: number; yaw: number; pitch: number; kind: number; born: number; owner: number }

export type World = {
  tick: number
  phys: Phys
  /** match end: a team with this many kills wins (0 = never ends) */
  killLimit: number
  /** the kind of match: knock-outs, deathmatch, battle royale, king of the hill, survival */
  rule: Rule
  /** chance of a critical hit, 0..1 */
  crit: number
  /** winning team, or -1 while the match runs */
  winner: number
  seed: number
  rng: Rng
  fighters: Fighter[]
  roads: Road[]
  projs: Proj[]
  nextProj: number
  orbs: Orb[]
  orbT: number
  shots: Shot[]
  nextShot: number
  zones: Zone[]
  /** stones that hover after a thump */
  rocks: Rock[]
  dragons: Dragon[]
  clashes: Clash[]
  /** from this tick on a blow can send somebody to another island again */
  skyT: number
  booms: Later[]
  /** training: no cooldowns */
  free: boolean
  living: Living
  killQueue: number[]
  explosions: { x: number; y: number; z: number; r: number; dmg: number; kb: number; fire: number }[]
  /** training: orbs never run out */
  infOrbs: boolean
  profiles: Record<HeroId, Tuning>
  /** this tick's events (cleared at the start of each step, not hashed) */
  events: SimEvent[]
  /** static level geometry (not hashed: it never changes in Phase 1 and 2) */
  geo: Geo
  level: Level
}

export type WorldSetup = { seed: number; map?: string; killLimit?: number; crit?: number; rule?: RuleSetup; fighters: { hero: HeroId; bot?: number; team?: number; /** start place. More than the map has: beside that place again */ spawn?: number; /** power-up form he starts in, 0..4 */ form?: number }[] }

/** The place of a fighter at the start. When all places are taken, the next one stands three metres nearer to the middle. */
function startAt(places: readonly V3[], k: number): V3 {
  const p = places[k % places.length]!, n = Math.floor(k / places.length)
  if (n === 0) return p
  const l = Math.sqrt(p.x * p.x + p.z * p.z) || 1
  return { x: p.x - (p.x / l) * 3 * n, y: p.y + 0.5, z: p.z - (p.z / l) * 3 * n }
}

export function createWorld(setup: WorldSetup): World {
  const level = loadLevel(setup.map)
  const profiles = {} as Record<HeroId, Tuning>
  for (const h of HERO_IDS) profiles[h] = heroTuning(h)
  const fighters = setup.fighters.map((s, i) => createFighter(i, s.hero, startAt(level.spawns, s.spawn ?? i), s.bot ?? 0, s.team ?? i))
  const w0 = { geo: level.geo, level }
  for (const f of fighters) initAbilities(f)
  setup.fighters.forEach((s, i) => {
    if (s.form) setForm(fighters[i]!, s.form)
  })
  const w: World = { tick: 0, killLimit: setup.rule && setup.rule.kind !== 'ko' ? 0 : (setup.killLimit ?? 0), rule: null as unknown as Rule, crit: setup.crit ?? 0, winner: -1, phys: createPhys(), seed: setup.seed, rng: makeRng(setup.seed), fighters, roads: [], projs: [], nextProj: 0, orbs: makeOrbs(w0), orbT: ticks(CT.orbs.first_spawn), shots: [], nextShot: 0, zones: [], rocks: [], dragons: [], clashes: [], skyT: 0, booms: [], free: false, infOrbs: false, living: null as unknown as Living, killQueue: [], explosions: [], profiles, events: [], geo: level.geo, level }
  w.rule = makeRule(w, setup.rule)
  if (w.rule.kind === 'royale') fighters.forEach((f, i) => {
    const p = royaleStart(w, i)
    if (!p) return
    f.pos = { ...p }
    f.spawn = { ...p }
  })
  if (w.rule.kind === 'waves') for (const f of fighters) if (f.team !== 0) hide(f)
  w.living = makeLiving(w)
  for (const s of level.structures ?? []) {
    const id = newStruct(w, s.name)
    for (const b of s.parts) addBox(w, id, b.mat, b.x, b.y, b.z, b.hx, b.hy, b.hz, b.fixed)
  }
  return w
}

/** Rebuild every structure, drop debris and groups, reset props and fires (training panel, tests). */
export function resetYard(w: World): void {
  const old = w.phys
  const fresh = createPhys()
  for (const c of old.chunks) if (c.alive && c.obb >= 0) {
    const b = w.geo.obbs[c.obb]!
    const d = -10000 - b.c.y
    b.c.y += d
    b.min.y += d
    b.max.y += d
    fresh.freeObb.push(c.obb)
  }
  fresh.freeObb.push(...old.freeObb)
  w.phys = fresh
  for (const s of w.level.structures ?? []) {
    const id = newStruct(w, s.name)
    for (const b of s.parts) addBox(w, id, b.mat, b.x, b.y, b.z, b.hx, b.hy, b.hz, b.fixed)
  }
  const lv = makeLiving(w)
  restoreSolids(w)
  w.living.solid = lv.solid
  w.living.props = lv.props
  w.living.fires = []
}

/** Explosions of props and queued deaths (hazards), after all other steps. */
function resolveLiving(w: World): void {
  while (w.explosions.length > 0) {
    const e = w.explosions.shift()!
    explodeEnv(w, e)
  }
  for (const id of w.killQueue) {
    const f = w.fighters[id]
    if (f && f.act !== ACT.DEAD) killFighter(w, f)
  }
  w.killQueue.length = 0
}

/** Advance one fixed step. intents[i] drives fighters[i]; bots ignore it. */
export function step(w: World, intents: readonly Intent[]): void {
  w.events.length = 0
  for (let i = 0; i < w.fighters.length; i++) {
    const f = w.fighters[i]!
    breathe(w, f)
    const raw = f.bot > 0 ? botIntent(w, f) : (intents[i] ?? NO_INPUT)
    pushClash(w, f, raw)
    if (f.act === ACT.DEAD) {
      deadTick(w, f)
      if (f.act === ACT.DEAD && f.corpse > 0) {
        if (f.corpse === 1) startBody(f)
        if (f.hitstop > 0) f.hitstop -= 1
        else stepFighter(w, f, NO_INPUT)
      }
      f.prevButtons = raw.buttons
      continue
    }
    if (f.hitstop > 0) {
      f.hitstop -= 1
      {
        // presses during hit stop wait in the input buffer
        const pr = raw.buttons & ~f.prevButtons
        if (pr & BTN.LIGHT) f.bufL = 8
        if (pr & BTN.HEAVY) f.bufH = 8
        if (pr & BTN.JUMP) f.bufJ = 8
        bufferSkill(f, pr)
      }
      f.prevButtons = raw.buttons
      continue
    }
    if (f.held > 0) {
      heldTick(w, f, raw.buttons)
      f.prevButtons = raw.buttons
      continue
    }
    const falls = f.falls
    critTick(w, f, raw)
    stepFighter(w, f, combatPre(w, f, chaseTick(w, f, padInput(w, f, raw))))
    f.prevButtons = raw.buttons // combat edges use the unmasked buttons
    combatPost(w, f, falls)
  }
  carry(w)
  // landing smashes hit everybody near
  for (const f of w.fighters) if (f.dive > 0 && f.state !== 'pound') {
    pursue(w, f)
    smashDown(w, f, f.dive)
    f.dive = 0
  }
  stepBodies(w)
  stepWorldCombat(w)
  stepAbilitiesWorld(w)
  stepRocks(w)
  stepLiving(w)
  stepGusts(w)
  stepPhys(w)
  stepSolids(w)
  stepRule(w)
  resolveLiving(w)
  // ice roads melt
  let k = 0
  while (k < w.roads.length) {
    const r = w.roads[k]!
    const prof = w.profiles[w.fighters[r.owner]?.hero ?? 'tide']!.shift
    const life = tk(r.kind === 1 ? prof.earth_ride.ramp_life : prof.ice_surf.road_life)
    if (w.tick - r.born >= life) w.roads.splice(k, 1)
    else k++
  }
  w.tick += 1
}

/** Hash of everything that decides the future of the round. */
export function snapshotHash(w: World): string {
  return hashState({ rule: w.rule, tick: w.tick, rng: w.rng.state, fighters: w.fighters, roads: w.roads, living: w.living, phys: w.phys, projs: w.projs, shots: w.shots, zones: w.zones, rocks: w.rocks, dragons: w.dragons, clashes: w.clashes, skyT: w.skyT, booms: w.booms, orbs: w.orbs, orbT: w.orbT, profiles: w.profiles })
}
