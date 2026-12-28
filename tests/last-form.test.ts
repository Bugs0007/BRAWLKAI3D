// After the last form nothing more comes: the key does nothing, and the power stays for breaking free.
import { expect, it } from 'vitest'
import { canTransform, formLevel, maxForms, setForm } from '../src/sim/abilities/forms'
import { BTN, NO_INPUT } from '../src/sim/input'
import { createWorld, step } from '../src/sim/world'

it.each(['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'])('%s: T works up to the last form, and not after it', hero => {
  const w = createWorld({ seed: 1, map: 'greybox', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }] })
  const f = w.fighters[0]!
  const press = (): void => {
    f.power = 100
    for (let k = 0; k < 200; k++) step(w, [{ ...NO_INPUT, buttons: k > 5 && k < 9 ? BTN.POWER : 0 }])
  }
  setForm(f, maxForms(hero) - 1)
  f.power = 100
  expect(canTransform(f)).toBe(true)
  press()
  expect(formLevel(f)).toBe(maxForms(hero))
  press()
  expect(formLevel(f)).toBe(maxForms(hero))
  expect(f.power).toBe(100)
  expect(canTransform(f)).toBe(false)
})
