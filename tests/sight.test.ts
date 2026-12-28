import { it, expect } from 'vitest'
import { leavesOf, LEAVES } from '../src/render/sight'
it('leaves', () => {
  const p = { x: 0, y: 0, z: 0, h: 5, r: 2, s: 1, yaw: 0, tip: 0, state: [0,0,0,0], blobs: [{ x: 0, y: 5, z: 0, r: 2 }] }
  const l = leavesOf([p])
  expect(l({ x: 10, y: 5, z: 0 }, { x: -1, y: 0, z: 0 }, 30)).toBeCloseTo(8.04, 1)
  expect(l({ x: 10, y: 1, z: 0 }, { x: -1, y: 0, z: 0 }, 30)).toBe(30)
  expect(l({ x: 0, y: 5, z: 0 }, { x: -1, y: 0, z: 0 }, 30)).toBeLessThan(0.1)
  LEAVES.at = { x: 0, y: 4, z: 0 }
  expect(l({ x: 10, y: 5, z: 0 }, { x: -1, y: 0, z: 0 }, 30)).toBe(30)
  LEAVES.at = null
  p.tip = 1
  expect(l({ x: 10, y: 5, z: 0 }, { x: -1, y: 0, z: 0 }, 30)).toBe(30)
})
