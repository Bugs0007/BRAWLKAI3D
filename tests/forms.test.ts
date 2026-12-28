// Power bar, transformation (T), and the four forms of each Elementalist.
import { describe, expect, it } from 'vitest'
import { abilityOf, S_POWER, SLOT_KEYS } from '../src/sim/abilities/engine'
import { dmgMul, formDef, formLevel, layerOf, speedMul } from '../src/sim/abilities/forms'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, step, type World } from '../src/sim/world'

const HEROES = ['ember', 'tide', 'gale', 'boulder', 'volt', 'umbra'] as const
const mk = (hero: string, gap = 3): World => {
  const w = createWorld({ seed: 1, map: 'greybox', killLimit: 0, fighters: [{ hero, team: 0 }, { hero: 'gale', team: 1 }] } as never)
  Object.assign(w.fighters[0]!.pos, { x: 0, y: 0, z: 14 })
  Object.assign(w.fighters[1]!.pos, { x: 0, y: 0, z: 14 - gap })
  go(w, 95) // past the spawn protection
  return w
}
const go = (w: World, n: number, i: Partial<Intent> = {}, each: () => void = () => {}): void => {
  for (let k = 0; k < n; k++) {
    step(w, [{ ...NO_INPUT, ...i }, NO_INPUT])
    each()
  }
}

describe('power', () => {
  it('blows fill the bar for both fighters, T does nothing before it is full', () => {
    const w = mk('ember', 1.4)
    const p = w.fighters.map(f => f.power)
    for (let k = 0; k < 10; k++) go(w, 6, { buttons: k % 2 ? BTN.LIGHT : 0 })
    expect(w.fighters[0]!.power).toBeGreaterThan(p[0]! + 5)
    expect(w.fighters[1]!.power).toBeGreaterThan(p[1]! + 3)
    go(w, 40)
    let denied = false
    go(w, 3, { buttons: BTN.POWER }, () => (denied ||= w.events.some(e => e.kind === 'denied')))
    expect(denied).toBe(true)
    expect(formLevel(w.fighters[0]!)).toBe(0)
  })
  it('T with a full bar: one form up, a shock wave, nothing can hurt him while he changes', () => {
    for (const h of HEROES) {
      const w = mk(h, 4)
      const f = w.fighters[0]!
      f.power = 100
      go(w, 2, { buttons: BTN.POWER })
      expect(f.act, h).toBe(ACT.CAST)
      expect(f.cast).toBe(S_POWER + 1)
      expect(f.invuln).toBeGreaterThan(0)
      const hp = w.fighters[1]!.hp
      go(w, 80)
      expect(formLevel(f), h).toBe(1)
      expect(f.power).toBeLessThan(10)
      expect(w.fighters[1]!.hp).toBeLessThan(hp)
    }
  })
  it('each level is stronger than the shared bonus that it replaces, and up to level 4', () => {
    for (const h of HEROES) {
      const f = mk(h).fighters[0]!
      const s0 = speedMul(f)
      let last = 1
      for (let l = 1; l <= 4; l++) {
        f.formHp = l * layerOf(h)
        expect(formDef(f)?.name, h).toBeTruthy()
        expect(dmgMul(f), `${h} ${l}`).toBeGreaterThanOrEqual(1 + 0.12 * l)
        expect(dmgMul(f)).toBeGreaterThan(last)
        expect(speedMul(f)).toBeGreaterThanOrEqual(s0)
        last = dmgMul(f)
      }
    }
  })
  it('the super is stronger with every form, and every super and changed skill hits a near enemy', () => {
    const report: string[] = []
    for (const h of HEROES) for (const lv of [1, 2, 3, 4]) for (const slot of [2, 4, 5]) {
      const w = mk(h, 6)
      const [f, t] = w.fighters
      f!.formHp = lv * layerOf(h)
      t!.hp = t!.maxHp = 1000
      f!.ch[slot] = 1
      const name = `${h} form ${lv}: ${abilityOf(f!, slot)!.name}`
      go(w, 3, { buttons: SLOT_KEYS[slot]! })
      go(w, 330)
      report.push(`${name}: ${(1000 - t!.hp).toFixed(0)}`)
      expect.soft(1000 - t!.hp, name).toBeGreaterThan(slot === 2 ? 25 : 3)
      expect(f!.act === ACT.CAST, name).toBe(false)
    }
    if (process.env.SHOW) console.log(report.join('\n'))
    for (const h of HEROES) {
      const dmg = [1, 2, 3, 4].map(l => {
        const p = abilityOf({ hero: h, cast: 0, formHp: l * layerOf(h) } as never, 2)!.do[0]!
        return p.kind === 'finale' ? p.damage : 0
      })
      expect(dmg[0], h).toBeGreaterThan(400)
      for (let k = 1; k < 4; k++) expect(dmg[k], h).toBeGreaterThan(dmg[k - 1]!)
    }
  })
  it('a form that breaks during its super does not change the super', () => {
    const w = mk('ember', 8)
    const f = w.fighters[0]!
    f.formHp = 120
    f.ch[2] = 1
    go(w, 3, { buttons: BTN.ULT })
    const n = abilityOf(f, 2)!.name
    f.formHp = 10
    go(w, 5)
    expect(f.cast).toBe(3)
    expect(abilityOf(f, 2)!.name).toBe(n)
  })
})
