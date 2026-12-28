// What the player asked for: a click brings him to the enemy and hits, no endless combos, room to breathe, a key that brings him up.
import { inScene } from '../src/sim/combat/finale'
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/sim/fighter'
import { HERO_IDS } from '../src/data/heroes'
import { BREATH } from '../src/sim/combat/breath'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, step, type World } from '../src/sim/world'

const duel = (hero: string, foe = 'boulder', botB = 0): World => {
  const w = createWorld({ crit: 0, seed: 3, map: 'greybox', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }, { hero: foe, bot: botB, team: 1, spawn: 1 }] })
  for (let k = 0; k < 90; k++) step(w, [NO_INPUT, NO_INPUT])
  return w
}
const put = (w: World, x: number, z: number): void => {
  const [a, b] = w.fighters
  b!.pos = { x: a!.pos.x + x, y: a!.pos.y, z: a!.pos.z + z }
  a!.facing = a!.aimYaw = 0
}
const run = (w: World, buttons: number, n: number, each?: () => void): void => {
  for (let k = 0; k < n; k++) {
    step(w, [k < 4 ? { ...NO_INPUT, buttons } : NO_INPUT, NO_INPUT])
    each?.()
  }
}

describe('a click finds the enemy', () => {
  for (const hero of HERO_IDS.slice(0, 6)) {
    it(`${hero}: one left click from 7 m, and one from the side, runs to him and hits`, () => {
      for (const [x, z] of [[0, -7], [3, -5.5], [-3, 1.5]] as const) {
        const w = duel(hero)
        put(w, x, z)
        const b = w.fighters[1]!, hp = b.hp
        run(w, BTN.LIGHT, 50)
        expect(b.hp, `${x} ${z}`).toBeLessThan(hp)
      }
    })
    it(`${hero}: one right click from 5 m hits hard`, () => {
      const w = duel(hero)
      put(w, 0, -5)
      const b = w.fighters[1]!, hp = b.hp
      run(w, BTN.HEAVY, 70)
      expect(b.hp).toBeLessThan(hp)
    })
  }
  it('he stops in front of the enemy and never goes through him, at any distance', () => {
    const bad: string[] = []
    for (const hero of HERO_IDS.slice(0, 6)) for (const [name, b] of [['left', BTN.LIGHT], ['right', BTN.HEAVY]] as const) for (let gap = 1; gap <= 9; gap++) for (const clicks of [1, 3]) {
      const w = duel(hero)
      put(w, 0, -gap)
      const [a, t] = w.fighters as [(typeof w.fighters)[0], (typeof w.fighters)[0]]
      const hp = t.hp
      let worst = 9
      for (let k = 0; k < 110; k++) {
        step(w, [k % 24 < 4 && k < 24 * clicks ? { ...NO_INPUT, buttons: b } : NO_INPUT, NO_INPUT])
        if (a.act === ACT.ATTACK || a.act === ACT.NONE) worst = Math.min(worst, a.pos.z - t.pos.z)
      }
      if (worst < 0.2 || t.hp >= hp) bad.push(`${hero} ${name} x${clicks} ${gap} m: ${worst.toFixed(1)}${t.hp >= hp ? ' NO HIT' : ''}`)
    }
    expect(bad).toEqual([])
  })
  it('he does not run to somebody who is far away or high above', () => {
    const w = duel('ember')
    put(w, 0, -16)
    const z = w.fighters[0]!.pos.z
    run(w, BTN.LIGHT, 40)
    expect(Math.abs(w.fighters[0]!.pos.z - z)).toBeLessThan(5)
  })
})

describe('room to breathe', () => {
  it('after a beating nobody can hit him for a second, and his own blow ends that', () => {
    const w = duel('ember')
    put(w, 0, -2)
    const a = w.fighters[0]!
    a.lastHitBy = 1
    w.fighters[1]!.bot = 1 // a bot that does nothing hurts
    w.fighters[1]!.act = ACT.DEAD
    w.fighters[1]!.respawnT = 9999
    for (let k = 0; k < 40; k++) {
      a.act = ACT.STAGGER
      a.stagger = 5
      step(w, [NO_INPUT, NO_INPUT])
    }
    let safe = 0
    for (let k = 0; k < 120; k++) {
      step(w, [NO_INPUT, NO_INPUT])
      if (a.brT > 0) safe++
    }
    expect(safe).toBeGreaterThanOrEqual(BREATH.man.safe - 2)
  })
  it('SPACE brings him up from a critical hit at once, no key leaves him down', () => {
    const down = (b: number): number => {
      const w = createWorld({ crit: 1, seed: 3, map: 'greybox', fighters: [{ hero: 'ember', bot: 0, team: 0, spawn: 0 }, { hero: 'boulder', bot: 0, team: 1, spawn: 1 }] })
      for (let k = 0; k < 90; k++) step(w, [NO_INPUT, NO_INPUT])
      put(w, 0, -1.5)
      const t = w.fighters[1]!
      let n = 0
      for (let k = 0; k < 500; k++) {
        step(w, [k < 30 && k % 6 < 2 ? { ...NO_INPUT, buttons: BTN.HEAVY } : NO_INPUT, { ...NO_INPUT, buttons: k % 8 < 3 ? b : 0 }])
        if (t.crit > 0) n++
      }
      return n
    }
    const lies = down(0), up = down(BTN.JUMP)
    expect(lies).toBeGreaterThan(60)
    expect(up).toBeGreaterThan(0)
    expect(up).toBeLessThan(lies * 0.6)
  })
  it('a master bot cannot keep a player in his hands: the longest time without control is short', () => {
    for (const foe of ['volt', 'gale', 'umbra', 'ember']) {
      const w = duel('ember', foe, 100)
      put(w, 0, -4)
      const a = w.fighters[0]!
      let run = 0, worst = 0
      const idle: Intent = NO_INPUT
      for (let k = 0; k < 60 * 40; k++) {
        a.hp = a.maxHp
        step(w, [idle, NO_INPUT])
        // a super that landed is a scene: it has its fixed length
        run = !inScene(a) && (a.act === ACT.STAGGER || a.held > 0) ? run + 1 : 0
        worst = Math.max(worst, run)
      }
      expect(worst, foe).toBeLessThan(180) // he does not even struggle in the grab
    }
  })
})
