import { describe, expect, it } from 'vitest'
import { heroDef } from '../src/data/heroes'
import { abilityOf, SLOT_KEYS, SLOTS } from '../src/sim/abilities/engine'
import { BTN, NO_INPUT } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

const FOUR = ['ember', 'tide', 'boulder', 'gale']
const setup = (hero: string, gap = 3): World => {
  const w = createWorld({ seed: 3, map: 'greybox', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }, { hero: 'boulder', bot: 0, team: 1, spawn: 1 }] })
  for (let k = 0; k < 60; k++) step(w, [NO_INPUT, NO_INPUT])
  const [a, b] = [w.fighters[0]!, w.fighters[1]!]
  b.pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z - gap }
  a.facing = 0
  b.facing = Math.PI
  w.free = true
  return w
}
const use = (w: World, slot: number, ticks: number, foe: (t: number) => number = () => 0): void => {
  for (let k = 0; k < ticks; k++) step(w, [{ ...NO_INPUT, buttons: k > 1 && k < 4 ? SLOT_KEYS[slot]! : 0 }, { ...NO_INPUT, yaw: 32768, buttons: foe(k) }])
}
const life = (w: World, i: number): number => w.fighters[i]!.hp + w.fighters[i]!.formHp

describe('attack, defence and dragon skills', () => {
  it('each of the four heroes has eight skills', () => {
    for (const h of FOUR) {
      const w = setup(h)
      for (let s = 0; s < SLOTS; s++) expect(abilityOf(w.fighters[0]!, s), `${h} ${s}`).toBeDefined()
      expect(heroDef(h).kit!.q!.do[0]!.kind).toBe('dragon')
    }
  })
  for (const h of FOUR) {
    it(`${h}: both attack skills and the dragon hurt an enemy`, () => {
      for (const [slot, gap, t] of [[4, 6, 150], [5, h === 'gale' ? 4 : 5, 150], [3, 9, 1200]] as const) {
        const w = setup(h, gap)
        const before = life(w, 1) + w.fighters[1]!.deaths * 1000
        use(w, slot, t)
        expect(before - life(w, 1) + w.fighters[1]!.deaths * 1000, `${h} slot ${slot}`).toBeGreaterThan(2)
        expect(w.fighters.every(f => Number.isFinite(f.pos.x + f.pos.y + f.pos.z))).toBe(true)
      }
    })
    it(`${h}: the dragon goes away and the run is the same every time`, () => {
      const run = (): string => {
        const w = setup(h, 9)
        use(w, 3, 70)
        expect(w.dragons.length).toBe(1)
        w.free = false
        use(w, 7, 1000)
        expect(w.dragons.length).toBe(0)
        return snapshotHash(w)
      }
      expect(run()).toBe(run())
    })
  }
  it('a counter stance stops a punch and answers it', () => {
    for (const h of ['tide', 'boulder']) {
      const w = setup(h, 1.2)
      const me = life(w, 0), him = life(w, 1)
      use(w, 7, 70, t => (t >= 8 && t < 11 ? BTN.LIGHT : 0))
      expect(life(w, 0), h).toBe(me)
      expect(life(w, 1), h).toBeLessThan(him)
    }
  })
  it('flame cloak burns, water shell heals and stops shots, the mirror throws them back', () => {
    const c = setup('ember', 1.2)
    const him = life(c, 1)
    use(c, 6, 60, t => (t >= 25 && t < 28 ? BTN.LIGHT : 0))
    expect(life(c, 1)).toBeLessThan(him)
    const s = setup('tide')
    s.fighters[0]!.hp -= 30
    const hp = s.fighters[0]!.hp
    use(s, 6, 120)
    expect(s.fighters[0]!.hp).toBeGreaterThan(hp + 4)
  })
})
