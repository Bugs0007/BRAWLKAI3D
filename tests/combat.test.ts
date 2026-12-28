import { dmgMul, setForm } from '../src/sim/abilities/forms'
import { describe, expect, it } from 'vitest'
import { combat as C, ticks } from '../src/sim/combat/tuning'
import { formOf, killFighter } from '../src/sim/combat/combat'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import type { HeroId } from '../src/sim/movement/tuning'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

/** Two fighters on flat ground: A at the origin looking down -z, B 1.5 m in front. */
function duel(a: HeroId = 'ember', b: HeroId = 'tide', gap = 1.5, teams: [number, number] = [0, 1]): World {
  const w = createWorld({ seed: 7, fighters: [{ hero: a, team: teams[0] }, { hero: b, team: teams[1] }] })
  place(w, 0, 0, 0)
  place(w, 1, 0, -gap)
  for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
  return w
}
function place(w: World, i: number, x: number, z: number): void {
  const f = w.fighters[i]!
  f.pos.x = x
  f.pos.y = 0.2
  f.pos.z = z
  f.vel.x = f.vel.y = f.vel.z = 0
  f.spawn.x = x
  f.spawn.z = z
}
/** Drop fighter 1 into the void pit so it crosses kill_y. */
function intoPit(w: World): void {
  const f = w.fighters[1]!
  f.pos.x = 0
  f.pos.z = -32
  f.pos.y = -24.5
  f.vel.y = -20
}
const press = (b: number): Intent => ({ ...NO_INPUT, buttons: b })
/** Input for fighter 1, who must turn around (yaw pi) to hit fighter 0 behind him. */
const back = (b: number): Intent => ({ ...NO_INPUT, buttons: b, yaw: 32768 })
function run(w: World, n: number, a: Intent = NO_INPUT, b: Intent = NO_INPUT): void {
  for (let i = 0; i < n; i++) step(w, [a, b])
}
const tap = (w: World, b: number, hold = 3): void => {
  run(w, hold, press(b))
  run(w, 1)
}

/** health of one form layer in a match */
const L = C.form_layer_hp * C.hp_scale

describe('combat: light string', () => {
  it('one light hit deals damage and staggers', () => {
    const w = duel()
    tap(w, BTN.LIGHT)
    run(w, 30)
    expect(w.fighters[1]!.hp).toBeLessThan(w.fighters[1]!.maxHp)
    expect(w.fighters[1]!.hp).toBeGreaterThan(85)
  })
  it('pressing light three times chains into a 3-hit string', () => {
    const w = duel('ember', 'tide', 1.2)
    let hits = 0
    for (let t = 0; t < 140; t++) {
      step(w, [press(t % 10 < 4 ? BTN.LIGHT : 0), NO_INPUT])
      hits += w.events.filter(e => e.kind === 'hit').length
      // keep the target in range and un-staggered knock-away does not matter here
      place(w, 1, 0, -1.2)
      w.fighters[1]!.vel.y = 0
    }
    expect(hits).toBeGreaterThanOrEqual(3)
  })
  it('out of reach does nothing', () => {
    const w = duel('ember', 'tide', 14)
    tap(w, BTN.LIGHT)
    run(w, 40)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
  })
  it('a hit behind the attacker misses', () => {
    const w = duel('ember', 'tide', 1.5)
    place(w, 1, 0, 1.5)
    tap(w, BTN.LIGHT)
    run(w, 40)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
  })
  it('no friendly fire', () => {
    const w = duel('ember', 'tide', 1.5, [0, 0])
    tap(w, BTN.LIGHT)
    run(w, 40)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
  })
  it('knockback moves the target away', () => {
    const w = duel()
    tap(w, BTN.LIGHT)
    run(w, 40)
    expect(w.fighters[1]!.pos.z).toBeLessThan(-2.1) // M4: the ember jab pushes 3.5 m/s
  })
  it('hit stop freezes both for a few ticks', () => {
    const w = duel()
    let stopped = 0
    for (let t = 0; t < 40; t++) {
      step(w, [press(t < 3 ? BTN.LIGHT : 0), NO_INPUT])
      if (w.fighters[0]!.hitstop > 0) stopped++
    }
    expect(stopped).toBeGreaterThan(1)
  })
})

describe('combat: heavy', () => {
  it('a charged bolt flies and hits a far target; more charge hurts more', () => {
    const dmg = (charge: number): number => {
      const w = duel('ember', 'tide', 12)
      run(w, charge, press(BTN.HEAVY))
      run(w, 60)
      return w.fighters[1]!.maxHp - w.fighters[1]!.hp
    }
    const lo = dmg(17) // a tap under 13 ticks is the melee heavy (M4)
    const hi = dmg(70)
    expect(lo).toBeGreaterThan(8)
    expect(hi).toBeGreaterThan(lo + 6)
  })
  it('a hit during the charge cancels it', () => {
    const w = duel('ember', 'tide', 1.5)
    place(w, 1, 0, -1.5)
    // B (tide) hits A (ember) while A charges
    let staggered = false
    for (let t = 0; t < 60; t++) {
      step(w, [press(BTN.HEAVY), back(t < 3 ? BTN.LIGHT : 0)])
      if (w.fighters[0]!.act === ACT.STAGGER) staggered = true
    }
    expect(w.fighters[0]!.hp).toBeLessThan(w.fighters[0]!.maxHp)
    expect(staggered).toBe(true)
  })
  it('bolts turn toward the aim', () => {
    const w = duel('ember', 'tide', 30)
    place(w, 1, -20, -20) // off to the side
    run(w, 17, press(BTN.HEAVY))
    run(w, 12)
    const p = w.projs[0]!
    expect(p).toBeDefined()
    const dx0 = p.dx
    // turn the aim to -x
    for (let t = 0; t < 40; t++) step(w, [{ ...NO_INPUT, yaw: 16384 }, NO_INPUT])
    const q = w.projs[0]
    if (q) expect(q.dx).toBeLessThan(dx0)
  })
})

describe('combat: guard, armour, forms', () => {
  it('guard cuts damage a lot and knockback too', () => {
    const w = duel()
    // B faces A and guards
    w.fighters[1]!.facing = 0
    w.fighters[1]!.facing = Math.PI // toward +z, where A stands
    run(w, 4, NO_INPUT, press(BTN.GUARD))
    for (let t = 0; t < 30; t++) step(w, [press(t < 3 ? BTN.LIGHT : 0), press(BTN.GUARD)])
    const d = w.fighters[1]!.maxHp - w.fighters[1]!.hp
    expect(d).toBeGreaterThan(0)
    expect(d).toBeLessThan(15) // a free jab does about 45
    expect(w.fighters[1]!.pos.z).toBeGreaterThan(-2.2)
  })
  it('guard breaks when the meter runs out', () => {
    const w = duel()
    w.fighters[1]!.facing = Math.PI
    w.fighters[1]!.guardHp = 5.5 // just above the 5 needed to raise the guard (M4 jabs land sooner)
    run(w, 4, NO_INPUT, press(BTN.GUARD))
    let broke = false
    for (let t = 0; t < 30; t++) {
      step(w, [press(t < 3 ? BTN.LIGHT : 0), press(BTN.GUARD)])
      if (w.events.some(e => e.kind === 'guardbreak')) broke = true
    }
    expect(broke).toBe(true)
  })
  it('a form only goes up: not damage, not a knock-out takes it away; each level adds health', () => {
    const w = duel()
    const f = w.fighters[1]!, base = f.maxHp
    setForm(f, 2)
    expect(formOf(f)).toBe(2)
    expect(f.maxHp).toBe(base + 2 * L)
    expect(f.hp).toBe(f.maxHp)
    tap(w, BTN.LIGHT)
    run(w, 30)
    expect(f.hp).toBeLessThan(f.maxHp)
    expect(formOf(f)).toBe(2)
    killFighter(w, f)
    run(w, 400)
    expect(f.act).not.toBe(ACT.DEAD)
    expect(formOf(f)).toBe(2)
    expect(f.maxHp).toBe(base + 2 * L)
  })
  it('each form adds damage', () => {
    const base = (() => {
      const w = duel()
      tap(w, BTN.LIGHT)
      run(w, 30)
      return w.fighters[1]!.maxHp - w.fighters[1]!.hp
    })()
    const w = duel()
    w.fighters[0]!.formHp = 4 * L
    tap(w, BTN.LIGHT)
    run(w, 30)
    const boosted = w.fighters[1]!.maxHp - w.fighters[1]!.hp
    expect(boosted).toBeCloseTo(base * dmgMul(w.fighters[0]!), 1)
    expect(dmgMul(w.fighters[0]!)).toBeGreaterThanOrEqual(1 + C.form_damage_bonus * 4)
  })
  it('armour: Boulder keeps swinging through a light hit that staggers others', () => {
    const w = duel('boulder', 'ember', 1.5)
    // Boulder starts a swing, Ember hits him during its startup
    for (let t = 0; t < 90; t++) step(w, [press(t >= 4 && t < 6 ? BTN.LIGHT : 0), back(t < 2 ? BTN.LIGHT : 0)])
    expect(w.fighters[0]!.hp).toBeLessThan(w.fighters[0]!.maxHp) // Boulder took the hit
    expect(w.fighters[1]!.hp).toBeLessThan(w.fighters[1]!.maxHp) // and his own swing still landed (armour)
  })
})

describe('combat: KO, respawn, ring-out, orbs', () => {
  it('hp 0 is a KO with a kill, then a respawn with full hp', () => {
    const w = duel()
    w.fighters[1]!.hp = 5
    tap(w, BTN.LIGHT)
    run(w, 10)
    expect(w.fighters[1]!.act).toBe(ACT.DEAD)
    expect(w.fighters[0]!.kills).toBe(1)
    expect(w.fighters[1]!.deaths).toBe(1)
    run(w, ticks(C.respawn_time) + 2)
    expect(w.fighters[1]!.act).toBe(ACT.NONE)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
    expect(w.fighters[1]!.invuln).toBeGreaterThan(0)
  })
  it('invulnerable after respawn', () => {
    const w = duel()
    w.fighters[1]!.invuln = 60
    tap(w, BTN.LIGHT)
    run(w, 30)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
  })
  it('ring-out after a hit gives the kill to the last attacker', () => {
    const w = duel()
    w.fighters[1]!.lastHitBy = 0
    w.fighters[1]!.lastHitT = 100
    intoPit(w)
    run(w, 3)
    expect(w.fighters[1]!.act).toBe(ACT.DEAD)
    expect(w.fighters[0]!.kills).toBe(1)
  })
  it('a lone fall gives no kill', () => {
    const w = duel()
    intoPit(w)
    run(w, 3)
    expect(w.fighters[1]!.act).toBe(ACT.DEAD)
    expect(w.fighters[0]!.kills).toBe(0)
  })
  it('orbs appear, can be eaten, give power for the next form, and respawn', () => {
    const w = createWorld({ seed: 3, fighters: [{ hero: 'gale' }] })
    run1(w, ticks(C.orbs.first_spawn) + 2)
    const on = w.orbs.filter(o => o.on)
    expect(on.length).toBe(1)
    const o = on[0]!
    const f = w.fighters[0]!
    f.pos.x = o.x
    f.pos.z = o.z
    f.pos.y = o.y - 1
    run1(w, 2)
    expect(f.power).toBeGreaterThan(30)
    expect(o.on).toBe(false)
  })
})

function run1(w: World, n: number): void {
  for (let i = 0; i < n; i++) step(w, [NO_INPUT])
}

describe('combat: modes and bots', () => {
  it('same seed twice gives the same hash with combat running', () => {
    const go = (): string => {
      const w = createWorld({ seed: 11, fighters: [{ hero: 'ember', bot: 80 }, { hero: 'tide', bot: 80 }, { hero: 'boulder', bot: 80 }, { hero: 'gale', bot: 80 }] })
      for (let i = 0; i < 1800; i++) step(w, w.fighters.map(() => NO_INPUT))
      return snapshotHash(w)
    }
    expect(go()).toBe(go())
  })
  it('bots fight: someone gets a kill within two minutes', () => {
    // one fight can be long: ten seeds gave 0 to 4 kills each, 19 in all before the longer hit stop and 20 after it
    let kills = 0
    for (const seed of [5, 6]) {
      const w = createWorld({ seed, fighters: [{ hero: 'ember', bot: 90 }, { hero: 'boulder', bot: 90 }] })
      for (let i = 0; i < 7200; i++) step(w, [NO_INPUT, NO_INPUT])
      kills += w.fighters[0]!.kills + w.fighters[1]!.kills
    }
    expect(kills).toBeGreaterThan(0)
  })
  it('2v2: teammates never hurt each other', () => {
    const w = createWorld({ seed: 9, fighters: [{ hero: 'ember', bot: 90, team: 0 }, { hero: 'tide', bot: 90, team: 0 }, { hero: 'boulder', bot: 90, team: 1 }, { hero: 'gale', bot: 90, team: 1 }] })
    let friendly = 0
    for (let i = 0; i < 3600; i++) {
      step(w, w.fighters.map(() => NO_INPUT))
      for (const e of w.events) {
        if (e.kind === 'hit') {
          const t = w.fighters[e.f]!
          const a = w.fighters[t.lastHitBy]!
          if (a.team === t.team) friendly++
        }
      }
    }
    expect(friendly).toBe(0)
  })
})

describe('auto-face', () => {
  it('an idle fighter turns toward the nearest enemy, so a front hit reads as a front hit', () => {
    const w = createWorld({ seed: 7, fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', team: 1 }] })
    const a = w.fighters[0]!
    const b = w.fighters[1]!
    for (const [f, x, z] of [[a, 0, 0], [b, 4, 0]] as const) {
      f.pos.x = x
      f.pos.y = 0.2
      f.pos.z = z
    }
    for (let i = 0; i < 60; i++) step(w, [NO_INPUT, NO_INPUT])
    // b is at +x: facing pi/2 turned to the right looks down +x? forward = (-sin f, -cos f), so f = -pi/2
    expect(Math.abs(Math.sin(a.facing) + 1)).toBeLessThan(0.05)
    expect(Math.abs(Math.sin(b.facing) - 1)).toBeLessThan(0.05)
  })
})
