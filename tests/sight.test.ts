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
it('loose parts: a slab that lies flat hides only what is behind it', async () => {
  const { Phys } = await import('../src/render/phys')
  const P = new Phys()
  P.on = true
  const no = [0, 0, 0]
  P.add(1, Float32Array.of(3, 0.3, 1), 0, 0.3, 0, [0, 0, 0, 1], no, no, 2, false)
  const x = { x: -1, y: 0, z: 0 }
  expect(P.free({ x: 10, y: 1.6, z: 0 }, x, 20)).toBe(20) // over it
  expect(P.free({ x: 10, y: 0.4, z: 0 }, x, 20)).toBeCloseTo(6.88, 2)
  expect(P.free({ x: 10, y: 0.4, z: 0 }, x, 5)).toBe(5) // too short
  // turned a quarter round y: the long side is z now
  const h = Math.SQRT1_2
  P.add(1, Float32Array.of(3, 0.3, 1), 0, 0.3, 0, [0, h, 0, h], no, no, 2, false)
  expect(P.free({ x: 10, y: 0.4, z: 0 }, x, 20)).toBeCloseTo(8.88, 2)
  LEAVES.at = { x: 0, y: 0.5, z: 0 }
  expect(P.free({ x: 10, y: 0.4, z: 0 }, x, 20)).toBe(20)
  LEAVES.at = null
  P.stop()
})
