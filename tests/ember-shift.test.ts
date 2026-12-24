// Ember's Shift goes where WASD points, on the ground and in the air.
import { describe, expect, it } from 'vitest'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, step, type World } from '../src/sim/world'

const mk = (): World => {
  const w = createWorld({ seed: 1, map: 'greybox', killLimit: 0, fighters: [{ hero: 'ember', team: 0 }] } as never)
  Object.assign(w.fighters[0]!.pos, { x: 0, y: 0, z: 0 })
  for (let i = 0; i < 20; i++) step(w, [NO_INPUT])
  return w
}
/** move for n ticks with Shift held; yaw 0 looks to -z */
const dash = (w: World, i: Partial<Intent>, n: number): { x: number; y: number; z: number } => {
  const p = { ...w.fighters[0]!.pos }
  for (let k = 0; k < n; k++) step(w, [{ ...NO_INPUT, ...i, buttons: BTN.SHIFT }])
  const q = w.fighters[0]!.pos
  return { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }
}

describe('ember shift follows WASD', () => {
  it.each([
    ['W', { mz: 127 }, 0, -1], ['S', { mz: -127 }, 0, 1], ['A', { mx: -127 }, -1, 0], ['D', { mx: 127 }, 1, 0], ['none', {}, 0, -1],
  ] as const)('%s', (_n, i, x, z) => {
    for (const n of [10, 40]) { // the dash, and the held flight
      const d = dash(mk(), i, n)
      const l = Math.hypot(d.x, d.z)
      expect(l).toBeGreaterThan(4)
      expect((d.x * x + d.z * z) / l).toBeGreaterThan(0.97)
    }
  })
  it('looking up: W climbs, S and A stay level', () => {
    const pitch = 9000
    expect(dash(mk(), { mz: 127, pitch }, 40).y).toBeGreaterThan(3)
    expect(Math.abs(dash(mk(), { mz: -127, pitch }, 40).y)).toBeLessThan(1)
    expect(Math.abs(dash(mk(), { mx: -127, pitch }, 40).y)).toBeLessThan(1)
  })
  it('he can turn the flight from forward to the side', () => {
    const w = mk()
    dash(w, { mz: 127 }, 20)
    const d = dash(w, { mx: 127 }, 30)
    expect(d.x).toBeGreaterThan(Math.abs(d.z))
  })
})
