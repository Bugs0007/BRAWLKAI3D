// The weight of broken things: they land where the ground is, do not go through each other, pile up and come to rest.
import RAPIER from '@dimforge/rapier3d-simd-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { ROW, Solver } from '../src/render/phys/solver'

beforeAll(async () => {
  await RAPIER.init()
})
const NX = 20, NZ = 30
/** a floor that rises to one corner: 0.1 for each metre of x, 0.2 for each metre of z */
const slope = (x: number, z: number): number => x * 0.05 + z * 0.1
const ground = (s: Solver, h: (x: number, z: number) => number): void => {
  const l = new Float32Array((NX + 1) * (NZ + 1))
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) l[j * (NX + 1) + i] = h(-10 + i, -15 + j)
  s.do({ k: 'ground', ox: -10, oz: -15, cell: 1, nx: NX, nz: NZ, h: l })
}
const box = (s: Solver, id: number, x: number, y: number, z: number, h: [number, number, number], v = [0, 0, 0], mass = 1): void =>
  s.do({ k: 'add', id, p: Float32Array.from(h), at: [x, y, z], q: [0, 0, 0, 1], v, w: [0, 0, 0], mass, small: mass < 0.1 })
const run = (s: Solver, sec: number, seen?: (now: Map<number, number[]>) => void): { at: Map<number, number[]>; hits: number } => {
  const at = new Map<number, number[]>()
  let hits = 0
  for (let t = 0; t < sec * 60; t++) {
    const r = s.step(1 / 60)
    for (let i = 0; i < r.rows.length; i += ROW) at.set(r.rows[i]!, [...r.rows.subarray(i + 1, i + ROW)])
    hits += r.hits.length / 2
    seen?.(at)
  }
  return { at, hits }
}

describe('broken things have weight', () => {
  it('they land on the ground at the right place (rows and columns are not mixed up)', () => {
    const s = new Solver(RAPIER)
    ground(s, slope)
    const spots = [[8, 12], [-8, 12], [8, -12], [-8, -12], [3, 5]] as const
    spots.forEach(([x, z], i) => box(s, i, x, slope(x, z) + 2, z, [0.3, 0.1, 0.3]))
    const { at } = run(s, 4)
    spots.forEach((_, i) => {
      const p = at.get(i)!
      expect(Math.abs(p[1]! - 0.1 - slope(p[0]!, p[2]!))).toBeLessThan(0.12)
      expect(p[13]).toBe(1) // it sleeps
    })
  })
  it('a heap: nothing is inside another part, and it is higher than one part', () => {
    const s = new Solver(RAPIER)
    ground(s, () => 0)
    const n = 60
    for (let i = 0; i < n; i++) box(s, i, ((i * 7) % 5) * 0.4 - 0.8, 1 + i * 0.2, ((i * 3) % 4) * 0.4 - 0.6, [0.35, 0.35, 0.35], [0, -2, 0], 0.7)
    const { at, hits } = run(s, 9)
    const l = [...at.values()]
    let deep = 0
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const a = l[i]!, b = l[j]!
      // two cubes can never be nearer than two half sides
      if (Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) < 0.7 - 0.06) deep++
    }
    expect(deep).toBe(0)
    expect(Math.min(...l.map(p => p[1]!))).toBeGreaterThan(0.25)
    expect(Math.max(...l.map(p => p[1]!))).toBeGreaterThan(0.9)
    expect(l.filter(p => p[13] === 1).length).toBeGreaterThan(n * 0.95)
    expect(hits).toBeGreaterThan(20)
  })
  it('a heavy part does not jump up again', () => {
    const s = new Solver(RAPIER)
    ground(s, () => 0)
    box(s, 1, 0, 6, 0, [1, 0.4, 1], [0, 0, 0], 4)
    let low = 9, up = 0
    run(s, 4, m => {
      const y = m.get(1)![1]!
      low = Math.min(low, y)
      if (low < 0.6) up = Math.max(up, y - low)
    })
    expect(low).toBeGreaterThan(0.3)
    expect(up).toBeLessThan(0.12)
  })
  it('it falls when the box or the part under it goes', () => {
    const s = new Solver(RAPIER)
    ground(s, () => 0)
    s.do({ k: 'box', id: 0, at: [0, 2, 0], half: [2, 0.2, 2], q: [0, 0, 0, 1] })
    box(s, 1, 0, 3, 0, [0.5, 0.2, 0.5])
    box(s, 2, 0, 3.6, 0, [0.4, 0.2, 0.4])
    let { at } = run(s, 3)
    expect(at.get(1)![1]).toBeCloseTo(2.4, 1)
    expect(at.get(2)![1]).toBeCloseTo(2.8, 1)
    s.do({ k: 'del', id: 1 })
    ;({ at } = run(s, 2))
    expect(at.get(2)![1]).toBeCloseTo(2.4, 1)
    s.do({ k: 'box', id: 0, at: null, half: [], q: [] })
    ;({ at } = run(s, 2))
    expect(at.get(2)![1]).toBeCloseTo(0.2, 1)
  })
  it('a box that moves far away does not wake a heap that sleeps, a crater under it does', () => {
    const s = new Solver(RAPIER)
    ground(s, () => 0)
    box(s, 1, 5, 0.3, 5, [0.3, 0.3, 0.3])
    run(s, 4)
    s.do({ k: 'box', id: 3, at: [-6, 1, -6], half: [1, 0.1, 1], q: [0, 0, 0, 1] })
    s.do({ k: 'box', id: 3, at: [-6, 2, -6], half: [1, 0.1, 1], q: [0, 0, 0, 1] })
    expect(run(s, 0.5).at.size).toBe(0)
    ground(s, (x, z) => (Math.hypot(x - 5, z - 5) < 3 ? -1 : 0))
    expect(run(s, 3).at.get(1)![1]).toBeLessThan(-0.5)
  })
  it('a heap makes room for a fighter, and comes to rest again', () => {
    const s = new Solver(RAPIER)
    ground(s, () => 0)
    s.do({ k: 'men', at: [0, 0, 0] })
    const n = 40
    for (let i = 0; i < n; i++) box(s, i, ((i * 7) % 5) * 0.7 - 1.4, 1 + i * 0.2, ((i * 3) % 4) * 0.7 - 1, [0.5, 0.2, 0.35], [0, -2, 0], 0.7)
    // a thin board under his feet stays where it is
    box(s, 99, 0, 0.1, 0, [0.6, 0.1, 0.6])
    const { at } = run(s, 12)
    for (let i = 0; i < n; i++) expect(Math.hypot(at.get(i)![0]!, at.get(i)![2]!)).toBeGreaterThan(0.9)
    expect(Math.hypot(at.get(99)![0]!, at.get(99)![2]!)).toBeLessThan(0.3)
    expect([...at.values()].filter(p => p[13] === 1).length).toBeGreaterThan(n * 0.9)
  })
  it('a throw moves it, and it hits what stands in the way', () => {
    const s = new Solver(RAPIER)
    ground(s, () => 0)
    box(s, 1, -4, 0.4, 0, [0.4, 0.4, 0.4])
    box(s, 2, 0, 0.4, 0, [0.4, 0.4, 0.4])
    run(s, 2)
    s.do({ k: 'vel', id: 1, v: [12, 3, 0], w: [0, 0, 0] })
    let far = 0, near = 9
    run(s, 2, m => {
      const a = m.get(1), b = m.get(2) ?? [0, 0.4, 0]
      if (!a) return
      far = Math.max(far, b[0]!)
      near = Math.min(near, Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!))
    })
    expect(far).toBeGreaterThan(0.05)
    expect(near).toBeGreaterThan(0.7) // it did not go through
  })
})
