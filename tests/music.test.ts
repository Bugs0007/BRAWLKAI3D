// The made instruments and heavy hits: finite, loud enough, in tune.
import { describe, expect, it } from 'vitest'
import { makeHeavy, type Heavy } from '../src/audio/heavy'
import { makeInst, ROOT, type Inst } from '../src/audio/score'

const SR = 32000
/** How far a sound is from the note it should be, in cents. octave: 1 = ROOT, 2 = one octave up, 0.25 = two octaves down */
function cents(d: Float32Array, octave: number): number {
  const p = SR / (ROOT * octave), from = Math.floor(SR * 0.12), n = Math.min(d.length - from - Math.ceil(p * 1.1) - 2, Math.floor(SR * 0.35))
  let best = -1, at = p
  for (let lag = p * 0.94; lag < p * 1.06; lag += 0.1) {
    const m = Math.floor(lag), u = lag - m
    let s = 0
    for (let i = from; i < from + n; i += 2) s += d[i]! * (d[i + m]! * (1 - u) + d[i + m + 1]! * u)
    if (s > best) {
      best = s
      at = lag
    }
  }
  return Math.abs(1200 * Math.log2(p / at))
}

describe('sound made from maths', () => {
  it.each([['spicc', 1], ['brass', 1], ['choir', 1], ['koto', 1], ['flute', 2], ['braam', 0.25]] as [Inst, number][])('%s is in tune', (k, octave) => {
    expect(cents(makeInst(k, SR), octave)).toBeLessThan(18)
  })
  it('all instruments and hits are finite, loud and end in silence', () => {
    const all = [...(['taiko', 'tom', 'rim', 'spicc', 'brass', 'braam', 'choir', 'koto', 'flute', 'cymbal', 'riser'] as Inst[]).map(k => makeInst(k, SR)), ...(['thump', 'slam', 'boom', 'stone', 'wood', 'roar', 'gust', 'splash', 'flame', 'dragon'] as Heavy[]).map(k => makeHeavy(k, SR, 1))]
    for (const d of all) {
      let top = 0
      let bad = 0
      for (const x of d) {
        if (!Number.isFinite(x)) bad++
        top = Math.max(top, Math.abs(x))
      }
      expect(bad).toBe(0)
      expect(top).toBeGreaterThan(0.9)
      expect(top).toBeLessThanOrEqual(1)
      expect(Math.abs(d[d.length - 1]!)).toBeLessThan(0.02)
    }
  })
})
