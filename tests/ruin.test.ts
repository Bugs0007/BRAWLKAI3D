// A house that breaks: large parts that move as one, come to rest on the floor, and can be thrown and lifted again.
import { describe, expect, it } from 'vitest'
import { BT, G, Ruin, type Piece } from '../src/render/world/ruin'

/** a hall of 8 x 5 x 6 metres out of small pieces */
function house(): Piece[] {
  const l: Piece[] = [{ x: 0, y: 0, z: 0, r: 0, box: -1, hx: 0, hy: 0, hz: 0, flat: false, layer: 0, c: [1, 1, 1] }]
  for (let x = -4; x <= 4; x += 0.5) for (let y = 0.25; y < 5; y += 0.5) for (let z = -3; z <= 3; z += 0.5) {
    if (y < 4 && Math.abs(x) < 3.9 && Math.abs(z) < 2.9) continue
    l.push({ x, y, z, r: 0.25, box: 1, hx: 0.25, hy: 0.25, hz: 0.25, flat: y > 4, layer: 0, c: [1, 1, 1] })
  }
  return l
}
const make = (): { r: Ruin; p: Piece[]; log: { smoke: number; thump: number } } => {
  const p = house(), log = { smoke: 0, thump: 0 }
  return { p, log, r: new Ruin(p, 1024, 72, { floor: () => 0, smoke: () => void log.smoke++, rubble: () => {}, thump: () => void log.thump++ }) }
}
const base = { x: 0, y: 0, z: 0, dx: 1, dz: 0, w: 0.45, top: 5 }
/** where the shader draws piece id now */
function at(r: Ruin, p: Piece): [number, number, number] | null {
  const id = r.owner[(p as Piece & { id: number }).id]!
  if (id < 0) return null
  if (id === 0) return [p.x, p.y, p.z]
  const d = r.table, i = id * BT * 4, q = [d[i + 16]!, d[i + 17]!, d[i + 18]!, d[i + 19]!] as const
  const cr = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]
  const v = [p.x, p.y, p.z], c1 = cr(q, v), c2 = cr(q, c1.map((x, k) => x + v[k]! * q[3]))
  const f = v.map((x, k) => x + 2 * c2[k]! + d[i + 20 + k]! - d[i + k]!)
  const t = Math.min(Math.max(0, r.now - d[i + 3]!), d[i + 7]!), a = d[i + 11]! * t, s = [d[i + 8]!, d[i + 9]!, d[i + 10]!]
  const w = cr(s, f), dot = s[0]! * f[0]! + s[1]! * f[1]! + s[2]! * f[2]!
  return [0, 1, 2].map(k => d[i + k]! + d[i + 4 + k]! * t - (k === 1 ? (G / 2) * d[i + 12]! * t * t : 0) + f[k]! * Math.cos(a) + w[k]! * Math.sin(a) + s[k]! * dot * (1 - Math.cos(a))) as [number, number, number]
}

describe('a house comes down', () => {
  it('in large parts, without a jump, and everything ends on the floor', () => {
    const { r, p, log } = make()
    p.forEach((q, id) => ((q as Piece & { id: number }).id = id))
    r.collapse(p.map((_, i) => i).slice(1), 4, 1, 0, base)
    expect(r.count.bodies).toBeGreaterThan(8)
    expect(r.count.bodies).toBeLessThan(p.length / 6) // not a cloud of bits
    let last = p.slice(1).map(q => at(r, q)), jump = 0
    for (let t = 0; t < 60 * 8; t++) {
      r.update(1 / 60)
      const now = p.slice(1).map(q => at(r, q))
      now.forEach((q, i) => {
        const o = last[i]
        if (q && o) jump = Math.max(jump, Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]))
      })
      last = now
    }
    expect(jump).toBeLessThan(0.75) // 45 m/s would be a jump
    expect(r.count.moving).toBe(0)
    expect(r.count.lying).toBeGreaterThan(8)
    const left = last.filter(q => q !== null)
    expect(left.length).toBeGreaterThan(p.length * 0.6) // the ruin stays
    for (const q of left) {
      expect(q[1]).toBeGreaterThan(-1.2)
      expect(q[1]).toBeLessThan(2.6)
      expect(Math.abs(q[0]) + Math.abs(q[2])).toBeLessThan(26)
    }
    expect(log.thump).toBeGreaterThan(5)
  })
  it('a blast throws the parts that lie there, a transformation lifts them, and they lie again', () => {
    const { r, p } = make()
    r.collapse(p.map((_, i) => i).slice(1), 4, 1, 0, base)
    for (let t = 0; t < 480; t++) r.update(1 / 60)
    const n = r.count.lying
    expect(r.stir(0, 0.5, 0, 4, 0, 0, 0, 5, 40)).toBeGreaterThan(3)
    expect(r.count.moving).toBeGreaterThan(3)
    for (let t = 0; t < 480; t++) r.update(1 / 60)
    expect(r.count.moving).toBe(0)
    r.lift(0, 0, 0, 9)
    expect(r.count.moving).toBeGreaterThan(5)
    for (let t = 0; t < 480; t++) r.update(1 / 60)
    expect(r.count.moving).toBe(0)
    expect(r.count.lying).toBeGreaterThan(n * 0.5)
    r.clear()
    expect(p.slice(1).every((_, i) => r.stands(i + 1))).toBe(true)
  })
})
