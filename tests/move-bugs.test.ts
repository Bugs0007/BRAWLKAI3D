// Movement bugs that must not come back (2026-12-23).
import { describe, expect, it } from 'vitest'
import { BTN, NO_INPUT, quantYaw, type Intent } from '../src/sim/input'
import { makeObb } from '../src/sim/physics/geom'
import { createWorld, step, type World } from '../src/sim/world'

const run = (w: World, n: number, i: Partial<Intent>, each: () => void = () => {}): void => {
  for (let k = 0; k < n; k++) {
    step(w, [{ ...NO_INPUT, ...i }])
    each()
  }
}
const start = (x: number, y: number, z: number, map = 'greybox', hero = 'ember'): World => {
  const w = createWorld({ seed: 1, map, fighters: [{ hero }] } as never)
  Object.assign(w.fighters[0]!.pos, { x, y, z })
  run(w, 10, {})
  return w
}

describe('movement bugs', () => {
  it('a ledge climb is a motion, not a teleport', () => {
    const w = start(-28.8, 0, -16) // beside the 2.4 m block
    const f = w.fighters[0]!
    expect(Math.abs(f.pos.x + 28.8)).toBeLessThan(0.1)
    let last = { ...f.pos }, worst = 0, ledge = false
    const watch = (): void => {
      worst = Math.max(worst, Math.hypot(f.pos.x - last.x, f.pos.y - last.y, f.pos.z - last.z))
      last = { ...f.pos }
      if (f.state === 'ledge') ledge = true
    }
    const west = { mz: 127, yaw: quantYaw(Math.PI / 2) }
    run(w, 14, { buttons: BTN.JUMP }, watch)
    run(w, 90, west, watch)
    expect(ledge).toBe(true)
    expect(worst).toBeLessThan(0.45)
  })
  it('stairs do not make the fighter faster', () => {
    // up the tiled steps of a village house roof or any steps: compare the way with the speed
    const w = createWorld({ seed: 1, map: 'greybox', fighters: [{ hero: 'ember' }] } as never)
    const geo = w.geo
    for (let k = 0; k < 12; k++) geo.obbs.push(makeObb(9000 + k, { x: 0, y: 0.15 * (k + 1), z: 2 - k * 0.5 }, { x: 2, y: 0.15 * (k + 1), z: 4 }))
    const f = w.fighters[0]!
    Object.assign(f.pos, { x: 0, y: 0, z: 12 })
    run(w, 30, { mz: 127 })
    const z0 = f.pos.z
    let way = 0, y = f.pos.y
    run(w, 55, { mz: 127 }, () => (way += Math.hypot(f.vel.x, f.vel.z) / 60))
    expect(f.pos.y).toBeGreaterThan(y + 2)
    expect(z0 - f.pos.z).toBeLessThan(way + 0.5)
  })
  it('running along a low stone edge keeps the feet on the ground', () => {
    const w = createWorld({ seed: 1, map: 'greybox', fighters: [{ hero: 'boulder' }] } as never)
    w.geo.obbs.push(makeObb(9000, { x: -1, y: 0.1, z: 0 }, { x: 0.5, y: 0.1, z: 20 }), makeObb(9001, { x: -1.2, y: 2, z: 0 }, { x: 0.62, y: 2, z: 20 }))
    const f = w.fighters[0]!
    Object.assign(f.pos, { x: -0.1, y: 0, z: 12 })
    run(w, 10, {})
    let air = 0
    run(w, 60, { mz: 127, mx: -30 }, () => { if (f.state === 'air') air++ })
    expect(air).toBe(0)
  })
  it('a full turn out of a sprint is quick', () => {
    const w = start(0, 0, 14)
    const f = w.fighters[0]!
    run(w, 60, { mz: 127 })
    expect(-f.vel.z).toBeGreaterThan(11)
    let side = 0
    const x = f.pos.x
    run(w, 14, { mz: -127 }, () => (side = Math.max(side, Math.abs(f.pos.x - x))))
    expect(f.vel.z).toBeGreaterThan(6)
    expect(side).toBeLessThan(0.3)
  })
  it('air control turns the jump toward the keys', () => {
    const w = start(0, 0, 14)
    const f = w.fighters[0]!
    run(w, 25, { mz: 127 })
    run(w, 3, { mz: 127, buttons: BTN.JUMP })
    run(w, 24, { mx: 127, buttons: BTN.JUMP })
    expect(f.vel.x).toBeGreaterThan(6)
    expect(Math.abs(f.vel.z)).toBeLessThan(2)
  })
})
