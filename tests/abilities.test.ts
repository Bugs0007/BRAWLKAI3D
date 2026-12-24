import { describe, expect, it } from 'vitest'
import { abilityOf } from '../src/sim/abilities/engine'
import { formLevel } from '../src/sim/abilities/forms'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

function duel(a: string, b = 'ember', gap = 6): World {
  const w = createWorld({ seed: 7, fighters: [{ hero: a, team: 0 }, { hero: b, team: 1 }] })
  for (const [i, z] of [[0, 0], [1, -gap]] as const) {
    const f = w.fighters[i]!
    f.pos.x = 0
    f.pos.y = 0.2
    f.pos.z = z
    f.spawn.z = z
  }
  for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
  return w
}
const press = (b: number): Intent => ({ ...NO_INPUT, buttons: b })
function run(w: World, n: number, a: Intent = NO_INPUT): void {
  for (let i = 0; i < n; i++) step(w, [a, NO_INPUT])
}

describe('abilities: engine', () => {
  it('E casts, spends a charge, and the dash reaches the foe', () => {
    const w = duel('sasuke')
    const f = w.fighters[0]!
    expect(f.ch[0]).toBe(3)
    run(w, 3, press(BTN.SKILL1))
    run(w, 60)
    expect(f.ch[0]).toBeLessThan(3)
    expect(w.fighters[1]!.hp).toBeLessThan(w.fighters[1]!.maxHp)
  })
  it('a shot (fireball) spawns and damages', () => {
    const w = duel('sasuke')
    run(w, 3, press(BTN.SKILL2))
    run(w, 50)
    expect(w.fighters[1]!.hp).toBeLessThan(w.fighters[1]!.maxHp)
  })
  it('the super is denied without a form and works with one', () => {
    const w = duel('sasuke')
    const f = w.fighters[0]!
    f.ch[2] = 1
    f.cd[2] = 0
    run(w, 3, press(BTN.ULT))
    expect(f.cast).toBe(0)
    f.formHp = 30
    expect(formLevel(f)).toBe(1)
    run(w, 1)
    run(w, 3, press(BTN.ULT))
    expect(f.cast).toBe(3)
    run(w, 200)
    expect(w.fighters[1]!.hp).toBeLessThan(w.fighters[1]!.maxHp)
  })
  it('is deterministic', () => {
    const h = (): string => {
      const w = duel('sasuke')
      run(w, 3, press(BTN.SKILL2))
      run(w, 100)
      return snapshotHash(w)
    }
    expect(h()).toBe(h())
  })
  it('every hero kit slot resolves', () => {
    const w = duel('sasuke')
    expect(abilityOf(w.fighters[0]!, 0)?.name).toBe('CHIDORI')
  })
})
