import { describe, expect, it } from 'vitest'
import { cos, DEG, sin } from '../src/sim/dmath'
import { makeObb, raycast, terrainAt, type Geo, type Heightfield } from '../src/sim/physics/geom'
import { groundProbe, ledgeProbe, moveCapsule, wallProbe, type CtrlParams } from '../src/sim/physics/controller'
import type { V3 } from '../src/sim/vec'

const P: CtrlParams = { radius: 0.35, height: 1.7, stepUp: 0.35, slopeCos: cos(50 * DEG), snap: 0.3 }
const DT = 1 / 60

function flat(size = 40, fn?: (x: number, z: number) => number): Heightfield {
  const h: number[] = []
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) h.push(fn ? fn(i - size / 2, j - size / 2) : 0)
  return { ox: -size / 2, oz: -size / 2, cell: 1, nx: size, nz: size, h }
}

function run(geo: Geo, pos: V3, vel: V3, ticks: number, gravity = 28) {
  let grounded = true
  let res = moveCapsule(geo, pos, vel, DT, P, grounded, true)
  for (let t = 0; t < ticks; t++) {
    vel.y -= gravity * DT
    res = moveCapsule(geo, pos, vel, DT, P, grounded, true)
    grounded = res.grounded
  }
  return res
}

describe('heightfield', () => {
  it('height and normal on a plane and a slope', () => {
    const hf = flat(10, x => x * 0.5)
    const s = terrainAt(hf, 1.3, 0.2)!
    expect(s.h).toBeCloseTo(0.65, 12)
    expect(s.nx).toBeCloseTo(-0.5 / Math.sqrt(1.25), 12)
    expect(terrainAt(hf, 50, 0)).toBeNull()
  })
})

describe('capsule controller', () => {
  it('stands still on flat ground and stays grounded', () => {
    const geo: Geo = { hf: flat(), obbs: [] }
    const pos = { x: 0, y: 0, z: 0 }
    const vel = { x: 0, y: 0, z: 0 }
    const res = run(geo, pos, vel, 120)
    expect(res.grounded).toBe(true)
    expect(Math.abs(pos.y)).toBeLessThan(0.01)
  })

  it('falls and lands on a box top', () => {
    const geo: Geo = { hf: flat(), obbs: [makeObb(0, { x: 0, y: 1, z: 0 }, { x: 2, y: 1, z: 2 })] }
    const pos = { x: 0, y: 5, z: 0 }
    const vel = { x: 0, y: 0, z: 0 }
    const res = run(geo, pos, vel, 120)
    expect(res.grounded).toBe(true)
    expect(pos.y).toBeCloseTo(2, 2)
  })

  it('slides along a wall instead of stopping', () => {
    const geo: Geo = { hf: flat(), obbs: [makeObb(0, { x: 0, y: 2, z: -2 }, { x: 10, y: 2, z: 0.5 })] }
    const pos = { x: 0, y: 0, z: 0 }
    // run diagonally into the wall (toward -z and +x)
    for (let t = 0; t < 60; t++) {
      const vel = { x: 6, y: -1, z: -6 }
      moveCapsule(geo, pos, vel, DT, P, true, true)
    }
    expect(pos.z).toBeGreaterThan(-1.5 + 0.34) // stopped by the wall face at z = -1.5
    expect(pos.x).toBeGreaterThan(5) // kept moving along it
  })

  it('does not tunnel through a 0.2 m wall at 40 m/s', () => {
    const geo: Geo = { hf: flat(), obbs: [makeObb(0, { x: 3, y: 2, z: 0 }, { x: 0.1, y: 2, z: 5 })] }
    const pos = { x: 0, y: 0, z: 0 }
    for (let t = 0; t < 30; t++) moveCapsule(geo, pos, { x: 40, y: 0, z: 0 }, DT, P, true, true)
    expect(pos.x).toBeLessThan(2.9)
  })

  it('steps up 0.3 m but not 0.5 m', () => {
    for (const [h, up] of [
      [0.3, true],
      [0.5, false],
    ] as const) {
      const geo: Geo = { hf: flat(), obbs: [makeObb(0, { x: 3, y: h / 2, z: 0 }, { x: 1, y: h / 2, z: 2 })] }
      const pos = { x: 0, y: 0, z: 0 }
      for (let t = 0; t < 30; t++) {
        const vel = { x: 5, y: -0.5, z: 0 }
        moveCapsule(geo, pos, vel, DT, P, true, true)
      }
      if (up) expect(pos.y).toBeCloseTo(h, 2)
      else expect(pos.y).toBeLessThan(0.01)
    }
  })

  it('walks up a 30 degree slope and slides down a 60 degree one', () => {
    const mk = (deg: number) => flat(40, x => (x > 0 ? x * Math.tan(deg * DEG) : 0))
    const geo30: Geo = { hf: mk(30), obbs: [] }
    const p30 = { x: -1, y: 0, z: 0 }
    let g = true
    for (let t = 0; t < 90; t++) {
      const vel = { x: 6, y: -0.5, z: 0 }
      g = moveCapsule(geo30, p30, vel, DT, P, g, true).grounded
    }
    expect(p30.y).toBeGreaterThan(3)

    const geo60: Geo = { hf: mk(60), obbs: [] }
    const p60 = { x: 3, y: 3 * Math.tan(60 * DEG), z: 0 }
    const v60 = { x: 0, y: 0, z: 0 }
    run(geo60, p60, v60, 120)
    expect(p60.y).toBeLessThan(1)
  })

  it('ground snap follows a small drop; a big drop falls', () => {
    const geo: Geo = { hf: flat(40, x => (x > 1 ? -0.25 : 0) + (x > 6 ? -3 : 0)), obbs: [] }
    const pos = { x: 0, y: 0, z: 0 }
    let res = moveCapsule(geo, pos, { x: 0, y: 0, z: 0 }, DT, P, true, true)
    for (let t = 0; t < 40; t++) res = moveCapsule(geo, pos, { x: 4, y: -0.1, z: 0 }, DT, P, res.grounded, true)
    expect(res.grounded).toBe(true)
    expect(pos.y).toBeCloseTo(-0.25, 2)
    // past the 3 m cliff at x = 6: no snap, the capsule is in the air
    const vel = { x: 4, y: 0, z: 0 }
    for (let t = 0; t < 60 && pos.x < 7.2; t++) {
      vel.x = 4
      res = moveCapsule(geo, pos, vel, DT, P, res.grounded, true)
    }
    expect(res.grounded).toBe(false)
  })

  it('wall probe finds a wall beside, ledge probe finds a 1.6 m ledge', () => {
    const geo: Geo = { hf: flat(), obbs: [makeObb(0, { x: 1, y: 0.8, z: 0 }, { x: 0.5, y: 0.8, z: 3 })] }
    const pos = { x: 0.1, y: 0, z: 0 }
    const w = wallProbe(geo, pos, P, 0.3)!
    expect(w.x).toBeCloseTo(-1, 6)
    const l = ledgeProbe(geo, pos, P, 1, 0, 2.3)!
    expect(l.top).toBeCloseTo(1.6, 2)
    expect(ledgeProbe(geo, pos, P, -1, 0, 2.3)).toBeNull()
  })

  it('a rotated ramp is walkable; ground probe and raycast hit it', () => {
    const a = 20 * DEG
    const ramp = makeObb(0, { x: 0, y: 4 * sin(a), z: 0 }, { x: 1.5, y: 0.25, z: 4 }, 0, a)
    const geo: Geo = { hf: flat(), obbs: [ramp] }
    const g = groundProbe(geo, { x: 0, y: 4, z: 0 }, P, 4)!
    expect(g).not.toBeNull()
    expect(g.ny).toBeCloseTo(cos(a), 6)
    const d = raycast(geo, { x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 0 }, 20)
    expect(d).toBeGreaterThan(8)
    expect(d).toBeLessThan(10)
  })
})
