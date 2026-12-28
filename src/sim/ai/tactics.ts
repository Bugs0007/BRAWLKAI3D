// What a good player would do with the skills of his hero. wander.ts moves the bot and swings his fists; this file picks the skill.
// Every skill that is ready gets a value: the damage it can do, times the chance that it lands from here and now, and the state of
// the enemy (he flies, he staggers, he winds something up). The bot takes the best one when it is worth its mana.
// Levels: 25 EASY, 50 NORMAL, 75 HARD, 100 MASTER. A low level takes a skill by chance more often, and reacts late. Deterministic.
import { atan2, TWO_PI } from '../dmath'
import { abilityOf, manaCost, reachOf, SLOT_KEYS } from '../abilities/engine'
import { formLevel } from '../abilities/forms'
import { ACT, type Fighter } from '../fighter'
import { AIM_UNITS, BTN, NO_INPUT, type Intent } from '../input'
import { OBJ } from '../level/living'
import { raycast } from '../physics/geom'
import { next } from '../rng'
import type { World } from '../world'
import type { Ability } from '../../data/heroes/types'


const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))
/** 0 up to a skill of 0.6, 1 for a master */
export const expert = (skill: number): number => clamp((skill - 0.6) / 0.4, 0, 1)

/** Seconds in which the enemy can do nothing. */
export function helpless(t: Fighter): number {
  return Math.max(t.stagger, t.launchT, t.state === 'launched' ? 20 : 0, t.crit > 0 ? 40 : 0, t.hitstop) / 60
}

const free = (w: World, f: Fighter, t: Fighter): boolean => {
  const dx = t.pos.x - f.pos.x, dy = t.pos.y - f.pos.y, dz = t.pos.z - f.pos.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (l < 1.5) return true
  const q = raycast(w.geo, { x: f.pos.x, y: f.pos.y + 1.2, z: f.pos.z }, { x: dx / l, y: dy / l, z: dz / l }, l)
  return q < 0 || q > l - 0.8
}

/** The worth of a skill now: damage that it will most likely do. */
export function worth(w: World, f: Fighter, t: Fighter, ab: Ability, slot: number, dist: number, sight: boolean): number {
  const art = slot === 2 ? 2.2 : 1.7, up = t.pos.y - f.pos.y, stuck = helpless(t), busy = t.act === ACT.CAST ? 0.2 : t.act === ACT.ATTACK ? 0.08 : 0
  // nothing can hurt him for so long: he comes back, stands up, or builds up a super
  const cast = t.act === ACT.CAST && t.castI === -1 ? abilityOf(t, t.cast - 1) : undefined
  const safe = Math.max(t.invuln / 60, cast?.guarded ? (cast.windup ?? 0) - t.castT / 60 : 0)
  // the chance that he is still there after `sec`, for something with this radius
  const hit = (sec: number, r: number, turn = 0): number => (safe > sec + 0.05 ? 0 : stuck > sec ? 0.96 : clamp(0.75 + busy - (sec - stuck) * 0.3 + (r - 1) * 0.06 + turn * 0.3, 0.06, 0.95))
  let run = 0, sum = 0, late = ab.windup ?? 0, near = false
  for (const p of ab.do) switch (p.kind) {
    case 'dash': {
      const go = p.speed * p.time * (p.back ? -1 : 1)
      if (p.damage > 0 && dist < go + p.radius + 0.4 && Math.abs(up) < 2.2) {
        const sure = hit(late + dist / p.speed, p.radius)
        // it brings him near and leaves the enemy open: a string follows
        sum += p.damage * art * sure + (dist > 3.5 ? 3 : 0) + ((p.stun ?? 0) > 0.4 ? 10 * sure : 0)
      }
      run += go
      late += p.time
      break
    }
    case 'blink':
      // he stands behind the enemy after it
      if (dist < p.range + 4) {
        run = dist
        near = true
      }
      break
    case 'projectile': {
      if (!p.sky && !sight) break
      if (p.ground && (up > 1.6 || !f.grounded)) break
      const far = p.speed * p.life * 0.9, r = p.radius + (p.explode ?? 0) * 0.5
      if (dist > far + r) break
      const n = p.count ?? 1, wide = (p.spread ?? 0) > 0 && (p.homing ?? 0) < 0.3
      // a fan: near all of them hit, far away only one or two
      const land = wide ? clamp((3.2 * n) / (1 + dist * (p.spread ?? 0) * 0.02 * n), 1, n) : n
      sum += (p.damage + (p.dpf ?? 0) * Math.max(0, formLevel(f) - 1)) * art * land * hit(late + dist / p.speed, r, p.homing ?? 0) * (p.gravity && dist > 14 ? 0.5 : 1)
      if (p.slow) sum += 2
      break
    }
    case 'blast': {
      const off = p.at === 'foe' ? 0 : p.at === 'aim' ? Math.max(0, dist - (p.range ?? 10)) : Math.abs(dist - Math.max(0, run))
      if (p.at === 'foe' && dist > (p.range ?? 10) + 4) break
      const r = p.radius + (p.grows ? 1 : 0)
      if (off > r * 0.85) break
      const n = p.pulses ?? 1
      // a storm holds him only for the first pulses
      const land = n === 1 ? 1 : p.pull ? Math.min(n, 2 + n * 0.45) : Math.min(n, 1.5 + n * 0.3)
      sum += (p.damage + (p.dpf ?? 0) * Math.max(0, formLevel(f) - 1)) * (n >= 8 ? 1 : art) * land * hit(late, r) * (off > r * 0.5 ? 0.7 : 1)
      if (n === 1 && (p.stun ?? 0) > 0.4) sum += 4
      // it holds him in one place, and he can be hit there
      if (n > 1 && (p.pull ?? 0) > 1.5) sum += 9 * hit(late, r)
      if (p.burn) sum += Math.min(6, p.burn * 1.5) * hit(late, r)
      break
    }
    case 'beam':
      if (sight && dist < p.range) sum += (p.damageMax ?? p.damage) * art * 0.8 * hit(late + (p.charge ?? 0) * 0.5, p.width)
      break
    case 'dragon':
      if (!w.dragons.some(d => d.owner === f.id)) sum += 34
      break
    case 'object':
      if (p.what === 'fire-ring') break // the blast after it counts
      if (p.what === 'pillar') {
        if (dist > 4 && dist < (p.twin ?? 6) + 5 && t.grounded) sum += 15
      } else if (p.what === 'frost-pool') {
        if (dist < 8 && t.grounded && !w.living.objs.some(o => o.kind === OBJ.FROST_POOL && (o.x - t.pos.x) * (o.x - t.pos.x) + (o.z - t.pos.z) * (o.z - t.pos.z) < 25)) sum += 13
      } else if (p.what === 'stone-wall') {
        // ammunition: his next blow sends the wall at the enemy
        if (dist > 5 && dist < 16 && sight) sum += 14
      } else if (p.what === 'ice-wall' && dist > 5 && dist < 14) sum += t.act === ACT.CAST ? 10 : 3
      else if (p.what === 'ward' && dist > 3) sum += t.act === ACT.CAST ? 10 : 3
      break
    case 'buff':
      if (dist < 12 && f.bT <= 0) sum += 10
      if (p.heal && f.hp < f.maxHp * 0.7) sum += p.heal * 1.5
      break
    case 'flurry':
      if (near || dist < run + p.range + 1) sum += p.damage * (p.time / p.every) * art * 0.65 * hit(late, 2)
      break
    case 'strikes':
      if (near || dist < run + (p.hits[0]?.reach ?? 2) + (p.hits[0]?.radius ?? 1)) for (const h of p.hits) sum += h.damage * art * 0.8 * hit(late, h.radius)
      break
    case 'stretch':
      if (sight && dist < p.range) {
        sum += (p.damage ?? 0) * art * 0.9 + 6
        // what comes after it finds him right here
        dist = 1.8
        run = 0
      }
      break
    case 'summon':
      if (dist < 24 && !w.fighters.some(c => c.owner === f.id && c.clone > 0 && c.act !== ACT.DEAD)) sum += 26
      break
    case 'finale':
      // the first blow of a super has to land. Best when he cannot get away: he staggers, he builds something up, his Shift is used
      if (sight && dist < p.speed * p.time * 0.92 + p.radius) sum += 105 * hit(late + dist / p.speed, p.radius) + (t.shiftCd > 30 ? 12 : 0) - (w.fighters.some(o => o.skT[2]! > 0 && w.tick - o.skT[2]! < 1500) ? 48 : 0) // not one after the other
      break
    default:
      if (dist < reachOf(ab)) sum += 10
  }
  return sum
}

export type Choice = { slot: number; value: number }

/** The best attack skill now (E, F, super, dragon, two arts), or null. */
export function best(w: World, f: Fighter, t: Fighter, dist: number, chain = false): Choice | null {
  const sight = free(w, f, t)
  let out: Choice | null = null
  for (let s = 0; s < 8; s++) {
    const ab = abilityOf(f, s)
    if (!ab || f.ch[s]! <= 0 || (ab.minForm ?? 0) > formLevel(f) || (f.clone > 0 && s !== 0) || f.mana < manaCost(s)) continue
    let v = worth(w, f, t, ab, s, dist, sight)
    if (v <= 0) continue
    // out of a string only what comes fast: he flies away soon
    if (chain && (ab.windup ?? 0) > helpless(t) + 0.12 && s !== 2) v *= 0.5
    // a skill that nobody has seen for a while: the enemy does not wait for it, and the fight stays rich
    v += Math.min(12, Math.max(0, (w.tick - f.skT[s]!) / 60 - 6) * 0.9)
    // dear skills have to be worth it. With a full bar nothing is saved
    v -= manaCost(s) * 0.12 * (1.4 - f.mana / 100)
    if (!out || v > out.value) out = { slot: s, value: v }
  }
  return out
}

const face = (f: Fighter, x: number, z: number): number => {
  const a = Math.round((atan2(f.pos.x - x, f.pos.z - z) / TWO_PI) * AIM_UNITS) % AIM_UNITS
  return a < 0 ? a + AIM_UNITS : a
}
const press = (f: Fighter, b: number): number => (f.prevButtons & b ? 0 : b)

/**
 * Skills, transformation, and the answers to what comes. Returns the keys for this tick, or null: go on with feet and fists.
 * pitch: up or down to the enemy.
 */
export function tactics(w: World, f: Fighter, t: Fighter, dist: number, skill: number, pitch: number): Intent | null {
  const r = next(w.rng), x = expert(skill), yaw = face(f, t.pos.x, t.pos.z)
  const go = (slot: number): Intent => {
    f.skT[slot] = w.tick
    return { ...NO_INPUT, yaw, pitch, buttons: press(f, SLOT_KEYS[slot]!) }
  }
  // out of a string that hits: the fourth blow becomes a skill, while he still cannot act
  if (f.act === ACT.ATTACK && f.aiS === 0 && f.atkConn && f.strN >= 2 && f.mana > 24 && r < 0.02 + 0.2 * skill * skill) {
    const c = best(w, f, t, dist, true)
    if (c && c.value > 44 + 10 * x) return go(c.slot)
  }
  if (f.act !== ACT.NONE) return null
  const stuck = helpless(t)
  // full power: nothing can stop the change, so at once, best while the other one is busy
  if (f.power >= 100 && f.clone === 0 && r < (stuck > 0.3 || dist > 5 ? 0.05 + 0.3 * skill : 0.04 * skill + 0.1 * x)) return go(8)
  // his own pillar or wall stands ready: a blow sends it at the enemy
  if (dist > 3 && dist < 18 && r < 0.35 * skill) {
    for (const o of w.living.objs) {
      if (o.owner !== f.id || (o.kind !== OBJ.PILLAR && o.kind !== OBJ.STONE_WALL) || w.tick - o.born < 26) continue
      const ex = o.x - f.pos.x, ez = o.z - f.pos.z, l = Math.sqrt(ex * ex + ez * ez)
      if (l > 5) continue
      if (l > 2.4) return { ...NO_INPUT, yaw: face(f, o.x, o.z), mz: 127 }
      return { ...NO_INPUT, yaw: face(f, o.x, o.z), mz: 40, buttons: press(f, BTN.LIGHT) }
    }
  }
  if (dist > 24 || f.aiS > 0) return null
  // how often he thinks about a skill
  if (r > 0.02 + 0.1 * skill + 0.12 * x) return null
  const c = best(w, f, t, dist)
  if (!c) return null
  // near him fists are good too: a skill has to be better than a string
  // near him fists are better than most skills (a string does 50 a second); on the way to him a skill has to be good
  const want = (dist < 3.2 ? 58 + 12 * x : dist < 7 ? 24 + 10 * x : 12) * (f.mana > 85 ? 0.75 : f.mana > 60 ? 1 : 1.3)
  if (c.value * (0.8 + 0.4 * next(w.rng)) < want) return null
  return go(c.slot)
}

/** Something comes at him. Master: he sees it nearly every time. */
export function answer(w: World, f: Fighter, t: Fighter, dist: number, skill: number): Intent | null {
  if (f.act !== ACT.NONE || f.clone > 0) return null
  const x = expert(skill), r = next(w.rng), yaw = face(f, t.pos.x, t.pos.z), side = (w.tick + f.id * 17) % 2 ? 127 : -127
  const ready = (s: number): boolean => abilityOf(f, s) !== undefined && f.ch[s]! > 0 && f.mana >= manaCost(s) && f.dfT <= 0
  // fists: the block and the blow after it
  if (dist < 2.9 && t.act === ACT.ATTACK && t.actT < 14 && f.grounded) {
    if (r > 1 - 0.02 * skill - 0.07 * x) return { ...NO_INPUT, yaw, buttons: BTN.GUARD }
  }
  // shots
  for (const s of w.shots) {
    if (w.fighters[s.owner]?.team === f.team || s.hold > 0) continue
    const ex = f.pos.x - s.x, ez = f.pos.z - s.z, l = Math.sqrt(ex * ex + ez * ez)
    if (l > 9 || (ex * s.dx + ez * s.dz) / (l || 1) < 0.85 || l > s.speed * 0.32) continue
    if (r < 0.02 * skill + 0.12 * x) {
      const wall = abilityOf(f, 0)?.do[0]
      if (wall?.kind === 'object' && (wall.what === 'ward' || wall.what === 'ice-wall') && ready(0) && f.grounded) {
        f.skT[0] = w.tick
        return { ...NO_INPUT, yaw: face(f, s.x, s.z), buttons: press(f, SLOT_KEYS[0]!) }
      }
      if (f.shiftCd <= 0) return { ...NO_INPUT, yaw, mx: side, buttons: BTN.SHIFT }
      if (s.ground && f.grounded) return { ...NO_INPUT, yaw, mx: side, buttons: press(f, BTN.JUMP) }
    }
    break
  }
  return null
}
