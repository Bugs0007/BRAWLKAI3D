import { describe, expect, it } from 'vitest'
import { BTN, NO_INPUT } from '../src/sim/input'
import { HERO_IDS } from '../src/data/heroes'
import { createWorld, step } from '../src/sim/world'

/** One light press at a target `gap` metres away. Returns the damage and the end distance. */
function punch(hero: string, gap: number): { dmg: number; dist: number } {
  const w = createWorld({ seed: 1, map: 'greybox', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }, { hero: 'boulder', bot: 0, team: 1, spawn: 1 }] })
  const [a, b] = w.fighters as [(typeof w.fighters)[0], (typeof w.fighters)[0]]
  for (let k = 0; k < 90; k++) step(w, [NO_INPUT, NO_INPUT])
  b.pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z - gap }
  a.facing = 0
  const hp = b.hp + b.formHp
  let dist = gap
  for (let k = 0; k < 40; k++) {
    step(w, [k === 0 ? { ...NO_INPUT, buttons: BTN.LIGHT } : NO_INPUT, NO_INPUT])
    if (b.hp + b.formHp < hp) {
      dist = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)
      break
    }
  }
  return { dmg: hp - b.hp - b.formHp, dist }
}

describe('attack step fits the distance', () => {
  for (const hero of HERO_IDS.slice(0, 4)) {
    it(`${hero}: the first light hit lands from 1 m, 2 m and 2.8 m, and never inside the target`, () => {
      for (const gap of [1, 2, 2.8]) {
        const r = punch(hero, gap)
        expect(r.dmg, `${gap} m`).toBeGreaterThan(0)
        expect(r.dist, `${gap} m`).toBeGreaterThan(0.6)
      }
    })
  }
})
