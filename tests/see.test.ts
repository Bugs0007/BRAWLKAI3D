// See-through props: the last resort, never in a crash.
import { expect, it } from 'vitest'
import { Slots, Window } from '../src/render/see'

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

it('in a match a window opens at once, closes before it goes to another enemy, and stays shut in a crash', () => {
  const s = new Slots(2), no = (): boolean => false
  const go = (sec: number, want: number[], solid: (id: number) => boolean = no): void => {
    for (let t = 0; t < sec; t += 1 / 60) s.update(want, solid, 1 / 60)
  }
  go(0.25, [3, 5])
  expect([...s.id].sort()).toEqual([3, 5])
  expect(s.open).toEqual([1, 1])
  // 7 is nearer now: the window of 5 closes first, the one of 3 stays
  const i5 = s.id.indexOf(5), i3 = s.id.indexOf(3)
  s.update([7, 3], no, 1 / 60)
  expect(s.id[i5]).toBe(5)
  expect(s.open[i3]).toBe(1)
  go(0.5, [7, 3])
  expect(s.id[i5]).toBe(7)
  expect(s.open).toEqual([1, 1])
  go(0.3, [7, 3], id => id === 7)
  expect(s.open[i5]).toBe(0)
  expect(s.open[i3]).toBe(1)
  go(0.5, [])
  expect(s.open).toEqual([0, 0])
})
