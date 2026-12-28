import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { kitOf, type FormState, type Live } from '../src/render/char/form-look'

const HEROES = ['ember', 'gale', 'tide', 'boulder', 'volt', 'umbra']
const state = (over: Partial<FormState>): FormState => ({ dt: 1 / 60, t: 1.3, level: 3, air: 0, fly: 0, run: 0, hit: 0, guard: 0, wind: 0, vy: 0, open: 0, beat: 0, beatV: 0, flat: 0, tilt: 0, ...over })
const at = (move: ((o: Live, s: FormState) => void) | undefined, s: FormState): Live => {
  const o: Live = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) }
  move?.(o, s)
  return o
}

describe('the parts of the power-up forms', () => {
  it.each(HEROES)('%s: fits into the slots and stays cheap', h => {
    const k = kitOf(h)!
    expect(k.pieces.length).toBeLessThanOrEqual(240)
    for (const l of [1, 2, 3, 4]) {
      const [a, b] = k.count(l)
      expect(a, `level ${l}`).toBeGreaterThan(100)
      expect(a + b, `level ${l}`).toBeLessThan(36000)
    }
  })
  it.each(['ember', 'gale', 'tide', 'volt', 'umbra'])('%s: the wings open wide, hang down when folded, and left is the mirror of right', h => {
    const all = kitOf(h)!.pieces.filter(p => p.from <= 3 && p.to >= 3 && Math.abs(p.at[2] - 0.105) < 1e-6 && Math.abs(p.at[0]) > 0.05 && p.move)
    expect(all.length).toBeGreaterThan(20)
    expect(all.length % 2).toBe(0)
    const n = all.length / 2
    for (const s of [state({}), state({ open: 1, fly: 1 }), state({ open: 1, fly: 1, beat: 1, beatV: 1 }), state({ open: 1, fly: 1, beat: -1, beatV: -1 })]) {
      for (let i = 0; i < n; i++) {
        const r = at(all[i]!.move, s), l = at(all[i + n]!.move, s)
        for (const x of [...r.p.toArray(), ...r.q.toArray()]) expect(Number.isFinite(x)).toBe(true)
        expect(l.p.x).toBeCloseTo(-r.p.x, 6)
        expect(l.p.y).toBeCloseTo(r.p.y, 6)
        expect(l.p.z).toBeCloseTo(r.p.z, 6)
        const a = new THREE.Vector3(1, 0, 0).applyQuaternion(r.q), b = new THREE.Vector3(-1, 0, 0).applyQuaternion(l.q)
        expect(b.x).toBeCloseTo(-a.x, 6)
        expect(b.y).toBeCloseTo(a.y, 6)
      }
    }
    // the first long feather: up and out when open, down when folded (pieces 0, 1, 2 are the arm)
    const tip = (s: FormState): THREE.Vector3 => { const o = at(all[3]!.move, s); return new THREE.Vector3(1.2, 0, 0).applyQuaternion(o.q).add(o.p) }
    expect(tip(state({ open: 1, fly: 1 })).x).toBeGreaterThan(1.2)
    expect(tip(state({ open: 1, fly: 1 })).y).toBeGreaterThan(0.6)
    expect(tip(state({})).x).toBeLessThan(0.75)
    expect(tip(state({})).y).toBeLessThan(-0.4)
  })
})
