import { describe, expect, it } from 'vitest'
import { take, takes } from '../src/audio/voice'
import { oof, Panic } from '../src/render/char/panic'

const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
/** a flight of `sec` seconds */
function fly(hero: string, seed: number, sec = 2.4) {
  const p = new Panic(hero, rng(seed)), acts: string[] = [], said: string[] = [], hand: number[] = []
  for (let n = 0; n < sec * 60; n++) {
    p.update({ k: n / 60 / sec, left: sec - n / 60, pitch: Math.sin(n / 20), roll: Math.cos(n / 31), way: { x: 1, y: 0.2, z: 0 } }, 1 / 60)
    if (p.say) said.push(p.say)
    p.say = null
    acts.push(p.limbs.map(l => l.act).join())
    hand.push(p.limbs[3]!.upper[1])
  }
  return { p, acts, said, hand }
}

describe('afraid in the air', () => {
  it('no two flights are the same: the limbs decide for themselves', () => {
    const a = fly('ember', 11), b = fly('ember', 12)
    expect(new Set(a.acts).size).toBeGreaterThan(8)
    expect(a.acts.filter((x, i) => x === b.acts[i]).length).toBeLessThan(a.acts.length * 0.3)
  })
  it('one long scream first, then short ones; near the crash he covers himself', () => {
    for (let s = 1; s < 12; s++) {
      const { said, p } = fly('gale', s * 31)
      expect(said[0]).toMatch(/^scream-gale/)
      expect(said.length).toBeGreaterThan(1)
      for (const x of said.slice(1)) expect(x).toMatch(/^yelp-gale/)
      expect(p.look).toBe('crash')
      expect(p.limbs.every(l => ['tuck', 'ground', 'cover', 'snatch'].includes(l.act))).toBe(true)
    }
  })
  it('all numbers stay sane', () => {
    const { p, hand } = fly('volt', 5, 6)
    expect(hand.every(Number.isFinite)).toBe(true)
    for (const l of p.limbs) expect(l.force >= 0 && l.force <= 1 && l.grip >= -1 && l.grip <= 1).toBe(true)
  })
  it('every fighter has his own recordings, and a new fighter borrows one', () => {
    for (const h of ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra']) for (const k of ['scream', 'yelp', 'oof']) expect(takes(`${k}-${h}`), `${k}-${h}`).toBe(3)
    expect(take(fly('somebody', 3).said[0]!)).toBeDefined()
    expect(take(oof('somebody'))).toBeDefined()
  })
})
