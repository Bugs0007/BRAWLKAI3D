// See-through props: the last resort, never in a crash.
import { expect, it } from 'vitest'
import { Window } from '../src/render/see'

const run = (w: Window, sec: number, loud: boolean, hidden: boolean): number => {
  for (let t = 0; t < sec; t += 1 / 60) w.update(0, loud, hidden, 1 / 60)
  return w.open
}
it('a wall stays solid while somebody flies through it and for a second after the crash', () => {
  const w = new Window()
  expect(run(w, 3, true, true)).toBe(0)
  expect(run(w, 0.95, false, true)).toBe(0)
  expect(run(w, 1.4, false, true)).toBeGreaterThan(0.9) // he lies behind it, and nothing moves: now we may look through
  expect(run(w, 0.2, true, true)).toBe(0) // the next blow: solid again
})
it('a short moment behind a post opens nothing, and an open window closes when he is free', () => {
  const w = new Window()
  run(w, 2, false, false)
  expect(run(w, 0.5, false, true)).toBe(0)
  run(w, 1, false, false)
  expect(run(w, 1.5, false, true)).toBe(1)
  expect(run(w, 1.6, false, false)).toBe(0)
})
