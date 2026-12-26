// WATCH with teams: the address, the start places, and a fight of four teams that ends with a winner.
import { expect, it } from 'vitest'
import { PLAYABLE } from '../src/data/heroes'
import { parseTeams, placeTeams, writeTeams } from '../src/data/teams'
import { castList } from '../src/render/entrance'
import { GameMaster } from '../src/render/master'
import { createWorld, step } from '../src/sim/world'

it('reads and writes the teams, and keeps out what is wrong', () => {
  expect(parseTeams('ember,gale.tide', PLAYABLE)).toEqual([['ember', 'gale'], ['tide']])
  expect(writeTeams([['ember', 'gale'], [], ['tide']])).toBe('ember,gale.tide')
  for (const bad of [null, '', 'ember', 'nobody.ember', 'ember,tide']) expect(parseTeams(bad, PLAYABLE)).toBe(null)
  expect(parseTeams('ember,ember,ember,ember,ember.tide.gale.boulder.ember', PLAYABLE)!.map(t => t.length)).toEqual([4, 1, 1, 1])
  expect(parseTeams('ember,ember,ember,ember.tide,tide,tide,tide.gale', PLAYABLE)!.flat().length).toBe(8)
})
it('nobody starts on the place of another one', () => {
  for (const t of ['ember.tide', 'ember,ember,ember,ember.tide,tide,tide,tide', 'ember,gale.tide,tide.boulder.gale,ember', 'ember.tide,gale,boulder']) {
    const p = placeTeams(parseTeams(t, PLAYABLE)!, 8)
    expect(new Set(p.map(q => q.spawn)).size).toBe(p.length)
    expect(p.map(q => q.team)).toEqual([...p.map(q => q.team)].sort())
  }
})
it('four teams fight, the score is the score of the team, one team wins', () => {
  const p = placeTeams(parseTeams('ember,gale.tide,boulder.gale.boulder', PLAYABLE)!, 8)
  const w = createWorld({ seed: 5, map: 'sky-temple', crit: 0.2, killLimit: 2, fighters: p.map(q => ({ ...q, hero: q.hero as 'ember', bot: 90 })) }), m = new GameMaster(), said: string[] = []
  m.onLine = l => said.push(l.text)
  expect(castList(w)).toEqual([0, 2, 4, 5])
  for (let t = 0; t < 60 * 400 && w.winner < 0; t++) {
    step(w, [])
    m.onEvents(w.events, w)
    m.update(1 / 60)
  }
  expect(w.winner).toBeGreaterThanOrEqual(0)
  expect(w.fighters.filter(f => f.team === w.winner).reduce((a, f) => a + f.kills, 0)).toBeGreaterThanOrEqual(2)
  expect(said.at(-1)).toMatch(/WINS/) // a team of one is called by its name
}, 120000)
