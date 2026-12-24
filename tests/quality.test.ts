// The automatic picture quality: loading never counts, slow play steps down, smooth play goes up again.
import { describe, expect, it } from 'vitest'
import { AutoQuality, type Step } from '../src/render/quality'

/** Feed frames of `ms` for `sec` seconds. Returns the steps it asked for. */
function play(q: AutoQuality, ms: number | (() => number), sec: number): Step[] {
  const got: Step[] = []
  for (let t = 0; t < sec * 1000;) {
    const d = typeof ms === 'number' ? ms : ms()
    const s = q.sample(d)
    if (s) got.push(s)
    t += d
  }
  return got
}

describe('automatic quality', () => {
  it('the slow seconds of loading do not count', () => {
    const q = new AutoQuality('high')
    expect(play(q, 90, 7)).toEqual([])
    expect(q.sample(1800)).toBe(null) // one long stall
    expect(play(q, 16.7, 60)).toEqual([])
  })
  it('short dips do not count, slow play goes down: scale first, then the tier', () => {
    const q = new AutoQuality('high')
    play(q, 16.7, 9)
    expect(play(q, 30, 2)).toEqual([])
    expect(play(q, 16.7, 5)).toEqual([])
    expect(play(q, 30, 6)).toEqual([{ tier: 'high', scale: 0.82 }])
    // the smaller picture helps, but not enough
    expect(play(q, 25, 9)).toEqual([{ tier: 'medium', scale: 1 }])
    expect(play(q, 16.7, 20)).toEqual([])
  })
  it('when a smaller picture does not help, it does not make the picture smaller again', () => {
    const q = new AutoQuality('high')
    play(q, 16.7, 9)
    expect(play(q, 33, 60)).toEqual([{ tier: 'high', scale: 0.82 }, { tier: 'medium', scale: 1 }, { tier: 'low', scale: 1 }])
  })
  it('after a long smooth time the scale goes up one time; when it is slow again, it stays down', () => {
    const q = new AutoQuality('medium')
    play(q, 16.7, 9)
    expect(play(q, 28, 6)).toEqual([{ tier: 'medium', scale: 0.8 }])
    expect(play(q, 16.7, 40)).toEqual([{ tier: 'medium', scale: 1 }])
    expect(play(q, 28, 9)).toEqual([{ tier: 'medium', scale: 0.8 }])
    expect(play(q, 16.7, 120)).toEqual([])
  })
})
