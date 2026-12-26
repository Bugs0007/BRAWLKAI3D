import { describe, expect, it } from 'vitest'
import { ACT } from '../src/sim/fighter'
import { NO_INPUT } from '../src/sim/input'
import { inRing, waveOf, type RuleKind } from '../src/sim/rules'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

const H = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra']
const game = (kind: RuleKind, n: number, more: object = {}, bots = true): World =>
  createWorld({ seed: 11, map: 'sky-temple', rule: { kind, ...more }, fighters: Array.from({ length: n }, (_, i) => ({ hero: H[i % 6]!, bot: bots ? 75 : 0, team: kind === 'waves' ? (i === 0 ? 0 : 1) : i, spawn: i })) })
const run = (w: World, sec: number, each: (w: World) => void = () => {}): number => {
  let t = 0
  for (; t < sec * 60 && w.winner < 0; t++) {
    step(w, [NO_INPUT])
    each(w)
  }
  return t / 60
}

describe('match rules', () => {
  it('battle royale: one life, the storm closes, one side is left', () => {
    const w = game('royale', 6)
    const at = w.fighters.map(f => `${Math.round(f.pos.x / 40)},${Math.round(f.pos.z / 40)}`)
    expect(new Set(at).size).toBeGreaterThan(3) // not all on one island
    let r0 = w.rule.ring.r, back = 0
    const out = new Set<number>()
    const s = run(w, 260, () => {
      expect(w.rule.ring.r).toBeLessThanOrEqual(r0 + 1e-6)
      r0 = w.rule.ring.r
      for (const f of w.fighters) if (f.act === ACT.DEAD && f.clone === 0 && f.owner < 0) out.add(f.id)
        else if (out.has(f.id)) back++
    })
    console.log('royale', s.toFixed(0), 's, winner', w.winner, 'out', w.rule.out.join(), 'kills', w.fighters.filter(f => f.owner < 0).map(f => f.kills).join())
    expect(back).toBe(0)
    expect(w.winner).toBeGreaterThanOrEqual(0)
    expect(w.rule.out.length).toBeGreaterThanOrEqual(5)
  }, 60000)
  it('the storm hurts who stands outside', () => {
    const w = game('royale', 2, {}, false)
    w.rule.ring.r = w.rule.ring.or = w.rule.ring.nr = 1
    w.rule.ring.x = w.rule.ring.ox = w.rule.ring.nx = w.fighters[1]!.pos.x
    w.rule.ring.z = w.rule.ring.oz = w.rule.ring.nz = w.fighters[1]!.pos.z
    w.rule.ring.t = 5
    run(w, 3)
    expect(w.fighters[0]!.hp).toBeLessThan(w.fighters[0]!.maxHp * 0.97)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
  })
  it('deathmatch: the clock ends it, the most knock-outs win', () => {
    const w = game('death', 4, { time: 60 })
    const s = run(w, 200)
    const k = w.fighters.filter(f => f.owner < 0).map(f => f.kills)
    console.log('death', s.toFixed(0), k.join())
    expect(s).toBeGreaterThan(59)
    expect(w.fighters[w.winner]!.kills).toBe(Math.max(...k))
    expect(k.filter(n => n === Math.max(...k)).length).toBe(1)
  }, 60000)
  it('king of the hill: points only for a side that stands there alone', () => {
    const w = game('hill', 2, { goal: 5 }, false)
    const g = w.rule.ring, [a, b] = w.fighters
    a!.pos.x = g.x
    a!.pos.z = g.z
    run(w, 1)
    const one = w.rule.score[0]!
    expect(one).toBeGreaterThan(20)
    b!.pos = { ...a!.pos }
    expect(inRing(g, b!.pos.x, b!.pos.z)).toBe(true)
    step(w, [NO_INPUT])
    expect(w.rule.score[0]).toBe(one)
    const m = game('hill', 4)
    const s = run(m, 320)
    console.log('hill', s.toFixed(0), m.rule.score.map(n => Math.round((n ?? 0) / 60)).join())
    expect(m.winner).toBeGreaterThanOrEqual(0)
  }, 60000)
  it('survival: waves come one after the other and get harder', () => {
    const w = game('waves', 6)
    expect(w.fighters.slice(1).every(f => f.act === ACT.DEAD)).toBe(true)
    let most = 0
    const s = run(w, 240, () => (most = Math.max(most, w.fighters.filter(f => f.team === 1 && f.act !== ACT.DEAD).length)))
    console.log('waves', s.toFixed(0), 'wave', w.rule.wave, 'most', most)
    expect(w.rule.wave).toBeGreaterThan(1)
    expect(waveOf(9, 5).count).toBeGreaterThan(waveOf(2, 5).count)
    expect(waveOf(5, 5).boss).toBe(true)
  }, 60000)
  it('the same seed gives the same match', () => {
    const one = (): string => {
      const w = game('royale', 5)
      run(w, 25)
      return snapshotHash(w)
    }
    expect(one()).toBe(one())
  }, 60000)
})
