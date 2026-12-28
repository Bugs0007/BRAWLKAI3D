// Which blows can throw a fighter to another island: strong ones that go forward or up. Never a light one, never one from above.
import { describe, expect, it } from 'vitest'
import { canCarry, fromAbove } from '../src/sim/combat/crit'
import type { Fighter } from '../src/sim/fighter'

const man = (y: number, state = 'idle'): Fighter => ({ pos: { x: 0, y, z: 0 }, state }) as unknown as Fighter

describe('a journey to another island', () => {
  it('a strong blow that goes forward or up can do it', () => {
    expect(canCarry(man(0), man(0), 90, 12, 2, true)).toBe(true)
    expect(canCarry(man(0), man(0.5), 90, 2, 9, true)).toBe(true)
  })
  it('a light blow never does', () => {
    expect(canCarry(man(0), man(0), 20, 12, 8, true)).toBe(false) // little damage
    expect(canCarry(man(0), man(0), 90, 3, 2, true)).toBe(false) // hardly a push
    expect(canCarry(man(0), man(0), 90, 12, 8, false)).toBe(false) // a base punch
  })
  it('a blow from above never does', () => {
    expect(canCarry(man(4), man(0), 90, 12, 4, true)).toBe(false)
    expect(canCarry(man(0), man(0), 90, 12, -4, true)).toBe(false)
    expect(canCarry(man(0, 'pound'), man(0), 90, 12, 4, true)).toBe(false)
    expect(fromAbove(true, () => canCarry(man(0), man(0), 90, 12, 4, true))).toBe(false)
    expect(canCarry(man(0), man(0), 90, 12, 4, true)).toBe(true) // the next blow is free again
  })
})
