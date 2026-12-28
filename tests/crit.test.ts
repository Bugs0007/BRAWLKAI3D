// Critical hits: the chance, the flight that nobody can stop, the crash, the get-up.
import { describe, expect, it } from 'vitest'
import { RISE_T } from '../src/render/char/rise'
import { canBreak, canSlip } from '../src/sim/combat/breakout'
import { deal } from '../src/sim/combat/combat'
import { CRIT, FLY, LIE, RISE, SKY } from '../src/sim/combat/crit'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT } from '../src/sim/input'
import { navIsle } from '../src/sim/level/nav'
import { createWorld, step, type World } from '../src/sim/world'

const world = (crit: number, seed = 1): World => createWorld({ seed, map: 'greybox', crit, fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', team: 1 }] })
const settle = (w: World): void => {
  for (let t = 0; t < 40; t++) step(w, [NO_INPUT, NO_INPUT])
}
const blow = (w: World, dmg = 30): void => deal(w, w.fighters[0]!, w.fighters[1]!, dmg, 0, -1, 4, 2, 20, 5, true)

describe('critical hits', () => {
  it('one in five', () => {
    const w = world(CRIT.chance)
    settle(w)
    const t = w.fighters[1]!
    let n = 0
    for (let k = 0; k < 3000; k++) {
      t.hp = 1e6
      t.crit = 0
      t.critW = 0
      t.invuln = 0
      blow(w)
      if (t.crit > 0) n++
    }
    expect(n / 3000).toBeGreaterThan(0.17)
    expect(n / 3000).toBeLessThan(0.23)
  })

  it('never without the rule, never from a spark, one chance for a flurry', () => {
    for (const [chance, dmg] of [[0, 40], [1, 2]] as const) {
      const w = world(chance)
      settle(w)
      blow(w, dmg)
      expect(w.fighters[1]!.crit).toBe(0)
    }
  })

  it('he flies, crashes, lies, gets up; no attack key helps him on the way and no blow hits him', () => {
    const w = world(1)
    settle(w)
    const t = w.fighters[1]!, from = { ...t.pos }
    t.mana = t.power = 100
    blow(w)
    expect(t.crit).toBe(FLY)
    expect(w.events.some(e => e.kind === 'crit' && e.f === 1 && e.src === 0)).toBe(true)
    const seen: number[] = []
    const mash = [BTN.LIGHT, BTN.SKILL1, BTN.POWER, BTN.WARD1]
    let crash = 0, hp = t.hp, n = 0
    while (t.crit > 0 && n++ < 600) {
      expect(canBreak(t) || canSlip(t)).toBe(false)
      expect(t.act).toBe(ACT.STAGGER)
      if (seen[seen.length - 1] !== t.crit) seen.push(t.crit)
      step(w, [NO_INPUT, { ...NO_INPUT, mx: 127, buttons: mash[n % mash.length]! }])
      crash += w.events.filter(e => e.kind === 'crash').length
      hp = t.hp
      if (n % 25 === 0 && t.crit > 0 && t.invuln <= 0) throw new Error('he can be hit')
    }
    expect(seen).toEqual([FLY, LIE, RISE])
    expect(crash).toBe(1)
    expect(n).toBeGreaterThan(CRIT.lie + CRIT.rise + 40)
    expect(Math.hypot(t.pos.x - from.x, t.pos.z - from.z)).toBeGreaterThan(9)
    expect(hp).toBeGreaterThan(0)
    // he fights again
    expect(t.act).not.toBe(ACT.STAGGER)
    let acts = false
    for (let k = 0; k < 40 && !acts; k++) {
      step(w, [NO_INPUT, { ...NO_INPUT, buttons: k % 8 === 0 ? BTN.LIGHT : 0 }])
      acts = t.act === ACT.ATTACK || t.act === ACT.LIGHT || t.act === ACT.CAST
    }
    expect(acts).toBe(true)
  })

  it('the picture gets up as long as the sim', () => expect(Math.abs(RISE_T * 60 - CRIT.rise)).toBeLessThan(2))

  it('bots: nobody stays in the flight for ever', () => {
    const w = createWorld({ seed: 9, map: 'sky-temple', crit: 0.6, fighters: [{ hero: 'gale', bot: 90, team: 0, spawn: 0 }, { hero: 'boulder', bot: 90, team: 1, spawn: 4 }] })
    const run = [0, 0]
    let most = 0
    for (let t = 0; t < 60 * 60; t++) {
      step(w, [])
      for (const i of [0, 1]) most = Math.max(most, (run[i] = w.fighters[i]!.crit > 0 ? run[i]! + 1 : 0))
    }
    expect(most).toBeGreaterThan(100)
    expect(most).toBeLessThan(CRIT.most + 2 * CRIT.lie + CRIT.rise + 60)
  }, 60000)
})

describe('over the void to another island', () => {
  const isles = (): World => createWorld({ seed: 3, map: 'sky-temple', crit: 1, fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', team: 1 }] })
  /** A blow until it sends him over the void. */
  const send = (guard: boolean): { w: World; from: number; ticks: number; high: number } => {
    const w = isles(), [a, t] = w.fighters as [typeof w.fighters[0], typeof w.fighters[0]], n = w.level.nav!
    settle(w)
    for (let k = 0; k < 60 && t!.crit !== SKY; k++) {
      Object.assign(a!.pos, { x: 0, y: 1.2, z: 14 })
      Object.assign(t!.pos, { x: 0, y: 1.2, z: 12.4 })
      t!.crit = t!.critW = 0
      t!.hp = 1e6
      // a skill with power behind it: a light blow never carries him there
      deal(w, a!, t!, 90, 0, -1, 12, 5, 20, 5, true)
    }
    t!.hp = t!.maxHp
    expect(t!.crit).toBe(SKY)
    const from = navIsle(n, t!.pos.x, t!.pos.z), y0 = t!.pos.y
    let high = 0, ticks = 0
    while (t!.crit > 0 && ticks++ < 700) {
      step(w, [{ ...NO_INPUT, buttons: guard && ticks === 20 ? BTN.GUARD : 0 }, NO_INPUT])
      high = Math.max(high, t!.pos.y - y0)
    }
    return { w, from, ticks, high }
  }

  it('he flies on a high arc, crashes on the other island, and the one who struck leaps after him', () => {
    const { w, from, ticks, high } = send(false)
    const n = w.level.nav!, [a, t] = w.fighters
    expect(high).toBeGreaterThan(15)
    expect(ticks).toBeLessThan(500)
    const there = navIsle(n, t!.pos.x, t!.pos.z)
    expect(there).not.toBe(from)
    expect(t!.falls + a!.falls).toBe(0)
    expect(t!.grounded).toBe(true)
    expect(navIsle(n, a!.pos.x, a!.pos.z)).toBe(there)
    expect(Math.hypot(a!.pos.x - t!.pos.x, a!.pos.z - t!.pos.z)).toBeLessThan(26)
  })

  it('block before the leap: he stays', () => {
    const { w, from } = send(true)
    expect(navIsle(w.level.nav!, w.fighters[0]!.pos.x, w.fighters[0]!.pos.z)).toBe(from)
  })

  it('two bots do not travel for nothing: without critical hits they stay on their island', () => {
    const w = createWorld({ seed: 11, map: 'sky-temple', crit: 0, fighters: [{ hero: 'ember', bot: 90, team: 0, spawn: 0 }, { hero: 'tide', bot: 90, team: 1, spawn: 4 }] })
    let pads = 0
    for (let t = 0; t < 60 * 70; t++) {
      step(w, [])
      pads += w.events.filter(e => e.kind === 'pad').length
    }
    expect(pads).toBeLessThan(2)
  }, 60000)
})
