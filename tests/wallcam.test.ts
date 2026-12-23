import { describe, expect, it } from 'vitest'
import { wallYaw } from '../src/render/wallcam'

// a wall in front of a player who looks along -z: normal +z
const wall = { wnx: 0, wny: 0, wnz: 1, wfx: 0, wfy: 1, wfz: 0 }
const dir = (y: number): [number, number] => [Math.round(-Math.sin(y) * 100) / 100, Math.round(Math.cos(y) * 100) / 100] // [x axis, up]

describe('steady wall camera', () => {
  it('looking at the wall climbs', () => expect(dir(wallYaw(wall, 0, 0, 0))).toEqual([0, 1]))
  it('looking along the wall runs along it, the same way as the view', () => {
    // yaw -90 looks to +x; the wall X axis = up x n = +x
    expect(dir(wallYaw(wall, -Math.PI / 2, 0, 0))[0]).toBe(1)
    expect(dir(wallYaw(wall, Math.PI / 2, 0, 0))[0]).toBe(-1)
  })
  it('looking down while running along goes down, looking away keeps the last direction', () => {
    expect(dir(wallYaw(wall, -Math.PI / 2, -0.9, 0))[1]).toBeLessThan(-0.2)
    expect(wallYaw(wall, Math.PI, 0, 0.7)).toBe(0.7)
  })
})
