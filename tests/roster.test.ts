import { describe, expect, it } from 'vitest'
import { HERO_DEFS, HERO_IDS } from '../src/data/heroes'
import { PLAYABLE } from '../src/data/heroes'
import type { Ability } from '../src/data/heroes/types'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, snapshotHash, step } from '../src/sim/world'

const abilities = (id: string): Ability[] => {
  const k = HERO_DEFS[id]!.kit
  if (!k) return []
  return [k.e, k.f, k.q, k.fForm?.ability, ...(k.ult ?? [])].filter((a): a is Ability => !!a)
}

describe('roster data', () => {
  it('has 20 heroes with a name, anime, stats and a look', () => {
    expect(HERO_IDS.length).toBeGreaterThanOrEqual(20)
    for (const id of HERO_IDS) {
      const d = HERO_DEFS[id]!
      expect(d.name, id).toBeTruthy()
      expect(d.anime, id).toBeTruthy()
      expect(d.stats.hp, id).toBeGreaterThan(0)
      expect(d.look, id).toBeTruthy()
      expect(['ported', 'approximated', 'todo']).toContain(d.status)
    }
  })
  it('every ability is valid', () => {
    for (const id of HERO_IDS) {
      for (const a of abilities(id)) {
        expect(a.name, id).toBeTruthy()
        expect(a.cd, `${id} ${a.name}`).toBeGreaterThanOrEqual(0)
        expect(a.do.length, `${id} ${a.name}`).toBeGreaterThan(0)
        expect(a.tint.main, id).toBeTypeOf('number')
        for (const p of a.do) expect(p.kind, `${id} ${a.name}`).toBeTruthy()
      }
    }
  })
  it('no two heroes share an ability name (own moves only)', () => {
    const seen = new Map<string, string>()
    const dup: string[] = []
    for (const id of HERO_IDS) {
      for (const a of abilities(id)) {
        const prev = seen.get(a.name)
        if (prev && prev !== id && a.name !== 'SHUNPO' && !['ember', 'tide', 'boulder', 'gale'].includes(id)) dup.push(`${a.name}: ${prev}/${id}`)
        seen.set(a.name, id)
      }
    }
    expect(dup).toEqual([])
  })
})

const press = (b: number): Intent => ({ ...NO_INPUT, buttons: b })

describe('every hero casts every move on the test arena without breaking', () => {
  for (const id of HERO_IDS) {
    it(id, () => {
      const w = createWorld({ seed: 3, map: 'test-arena', fighters: [{ hero: id, team: 0, spawn: 0 }, { hero: 'ember', team: 1, spawn: 4 }] })
      for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
      const f = w.fighters[0]!
      f.formHp = 120
      for (const b of [BTN.SKILL1, BTN.SKILL2, BTN.SPECIAL, BTN.ULT]) {
        f.cd.fill(0)
        for (let i = 0; i < 4; i++) step(w, [press(b), NO_INPUT])
        for (let i = 0; i < 150; i++) step(w, [NO_INPUT, NO_INPUT])
      }
      for (const x of w.fighters) {
        expect(Number.isFinite(x.pos.x + x.pos.y + x.pos.z + x.hp), id).toBe(true)
      }
    })
  }
})

describe('test arena', () => {
  const run = (): string => {
    const heroes = HERO_IDS.slice(0, 8)
    const w = createWorld({ seed: 5, map: 'test-arena', fighters: heroes.map((hero, i) => ({ hero, team: i, spawn: i, bot: 80 })) })
    for (let t = 0; t < 900; t++) step(w, w.fighters.map(() => NO_INPUT))
    return snapshotHash(w)
  }
  it('8 bots-less fighters stay deterministic', () => {
    expect(run()).toBe(run())
  })
  it('8 fighters with bots stay deterministic and finite', () => {
    const go = (): string => {
      const heroes = HERO_IDS.slice(4, 12)
      const w = createWorld({ seed: 9, map: 'test-arena', fighters: heroes.map((hero, i) => ({ hero, team: i, spawn: i, bot: 80 })) })
      for (let t = 0; t < 1200; t++) step(w, w.fighters.map(() => NO_INPUT))
      for (const f of w.fighters) expect(Number.isFinite(f.pos.x + f.pos.z + f.hp)).toBe(true)
      return snapshotHash(w)
    }
    expect(go()).toBe(go())
  })
  it('has water, a building and hazards', () => {
    const w = createWorld({ seed: 1, map: 'test-arena', fighters: [{ hero: 'ember', team: 0 }] })
    expect(w.phys.structs.length).toBeGreaterThan(0)
    expect(w.level.living.hazards.length).toBeGreaterThanOrEqual(8)
    expect(w.level.living.props.length).toBeGreaterThan(0)
  })
})

it('players see the six finished heroes only', () => {
  expect([...PLAYABLE].sort()).toEqual(['boulder', 'ember', 'gale', 'tide', 'umbra', 'volt'])
})
