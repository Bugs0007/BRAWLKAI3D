// MATCH SETUP: the address, the start places, and a fight with ten fighters.
import { expect, it } from 'vitest'
import { PLAYABLE } from '../src/data/heroes'
import { defaultMatch, parseMatch, placeMatch, problem, remix, SPOTS, watched, writeMatch, type Spot } from '../src/data/match'
import { sideName } from '../src/data/teams'
import { castList } from '../src/render/entrance'
import { formLevel } from '../src/sim/abilities/forms'
import { hashState } from '../src/sim/hash'
import { createWorld, step, type WorldSetup } from '../src/sim/world'

const list = (s: string): Spot[] => parseMatch(s, PLAYABLE)!
const setup = (s: string, seed = 3): WorldSetup => ({ seed, map: 'sky-temple', crit: 0.2, killLimit: 3, fighters: placeMatch(list(s), PLAYABLE, seed).map(q => ({ ...q, hero: q.hero as 'ember' })) })

it('the address holds the whole match, and what is wrong stays out', () => {
  const c = defaultMatch(PLAYABLE, 'gale')
  expect(c.spots.length).toBe(SPOTS)
  expect(problem(c)).toBe(null)
  expect(watched(c)).toBe(false)
  expect(writeMatch({ ...c, spots: list(writeMatch(c)) })).toBe(writeMatch(c))
  for (const bad of [null, '', 'you.ember.0.0', 'you.nobody.0.0-50.nobody.0.0', '50.ember.1.0-50.tide.1.0']) expect(parseMatch(bad, PLAYABLE)).toBe(null)
  // only one player, and numbers inside their limits
  expect(list('you.ember.0.0-you.tide.9.9-x.gale.-3.x').map(s => [s.who, s.team, s.skill, s.form])).toEqual([['you', 0, 50, 0], ['bot', 4, 50, 4], ['bot', 0, 50, 0]])
  expect(list(Array(30).fill('50.any.0.0').join('-')).length).toBe(SPOTS)
  expect(remix(list('50.ember.1.2-90.tide.2.0'), PLAYABLE).map(s => [s.team, s.skill, s.form])).toEqual([[1, 50, 2], [2, 90, 0]])
})
it('the player is the first fighter, teams keep their colour, who is alone has a side of his own', () => {
  const p = placeMatch(list('50.ember.2.0-50.tide.0.0-you.gale.2.0-50.volt.0.0'), PLAYABLE, 1)
  expect(p[0]).toMatchObject({ hero: 'gale', bot: 0, team: 1 })
  expect(new Set(p.map(q => q.team)).size).toBe(3)
  expect(placeMatch(list('50.any.0.0-50.any.0.0-50.any.0.0'), PLAYABLE, 7)).toEqual(placeMatch(list('50.any.0.0-50.any.0.0-50.any.0.0'), PLAYABLE, 7))
  const w = createWorld(setup('50.ember.2.0-50.tide.0.0-you.gale.2.0-50.volt.0.0'))
  expect(sideName(w.fighters, 1)).toBe('BLUE TEAM')
  expect(sideName(w.fighters, w.fighters.find(f => f.hero === 'volt')!.team)).toBe('VOLT')
})
it('nobody starts inside another one, for every number of fighters', () => {
  for (let n = 2; n <= SPOTS; n++) for (const team of [() => 0, (i: number) => 1 + (i % 2), (i: number) => (i ? 2 : 1), (i: number) => 1 + (i % 4)]) {
    const w = createWorld(setup(Array.from({ length: n }, (_, i) => `50.any.${team(i)}.0`).join('-')))
    expect(w.fighters.length).toBe(n)
    for (const a of w.fighters) for (const b of w.fighters) if (a.id < b.id) expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), `${n} fighters: ${a.id} ${b.id}`).toBeGreaterThan(2)
  }
})
it('ten fighters: start forms count, the fight is the same twice, and one side wins', () => {
  const s = setup(Array.from({ length: 10 }, (_, i) => `90.any.${1 + (i % 2)}.${i === 3 ? 2 : 0}`).join('-'))
  const run = (n: number): ReturnType<typeof createWorld> => {
    const w = createWorld(s)
    for (let t = 0; t < n && w.winner < 0; t++) step(w, [])
    return w
  }
  expect(run(0).fighters.filter(f => formLevel(f) === 2).length).toBe(1)
  expect(castList(run(0)).length).toBeLessThanOrEqual(4)
  expect(hashState(run(400))).toBe(hashState(run(400)))
  expect(run(60 * 300).winner).toBeGreaterThanOrEqual(0)
}, 120000)
