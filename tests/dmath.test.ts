// dmath must be accurate (vs the engine's Math, which may differ by an ulp)
// and must give fixed bits (golden values below were produced once in Node and
// are re-checked in every browser engine by e2e/golden.spec.ts).
import { describe, expect, it } from 'vitest'
import * as D from '../src/sim/dmath'

describe('dmath accuracy', () => {
  it('sin and cos', () => {
    let worst = 0
    for (let i = -2000; i <= 2000; i++) {
      const x = i * 0.0173
      worst = Math.max(worst, Math.abs(D.sin(x) - Math.sin(x)), Math.abs(D.cos(x) - Math.cos(x)))
    }
    expect(worst).toBeLessThan(1e-11)
  })

  it('atan and atan2', () => {
    let worst = 0
    for (let i = -400; i <= 400; i++) {
      for (let j = -40; j <= 40; j++) {
        const y = i * 0.0731
        const x = j * 0.913
        worst = Math.max(worst, Math.abs(D.atan2(y, x) - Math.atan2(y, x)))
      }
      worst = Math.max(worst, Math.abs(D.atan(i * 0.11) - Math.atan(i * 0.11)))
    }
    expect(worst).toBeLessThan(1e-14)
  })

  it('exp', () => {
    let worst = 0
    for (let i = -500; i <= 500; i++) {
      const x = i * 0.1
      worst = Math.max(worst, Math.abs(D.exp(x) - Math.exp(x)) / Math.exp(x))
    }
    expect(worst).toBeLessThan(1e-14)
    expect(D.exp(1000)).toBe(Infinity)
    expect(D.exp(-1000)).toBe(0)
  })

  it('angle helpers', () => {
    expect(Math.abs(D.wrapAngle(3 * D.PI))).toBeCloseTo(D.PI, 12)
    expect(D.wrapAngle(7.5)).toBeCloseTo(7.5 - 2 * D.PI, 12)
    expect(D.turnToward(0, 1, 0.25)).toBe(0.25)
    expect(D.angleDiff(3, -3)).toBeCloseTo(2 * D.PI - 6, 12)
  })
})

export function dmathFingerprint(): string {
  const parts: number[] = []
  for (let i = 0; i < 64; i++) {
    const x = (i - 32) * 0.37
    parts.push(D.sin(x), D.cos(x), D.atan2(x, 1.3 - i * 0.05), D.exp(x * 0.5))
  }
  const f = new Float64Array(parts)
  const u = new Uint32Array(f.buffer)
  let h = 0x811c9dc5
  for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i]!, 0x01000193) >>> 0
  return h.toString(16)
}

describe('dmath bits', () => {
  it('fingerprint is stable', () => {
    expect(dmathFingerprint()).toMatchSnapshot()
  })
})
