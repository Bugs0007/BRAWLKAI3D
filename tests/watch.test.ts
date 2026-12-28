// What a viewer of WATCH and of a replay really sees (tests/helpers/watch.ts runs the whole camera): a fighter in the picture, not
// a wall, the sky or the ground.
import { expect, it } from 'vitest'
import { report, watch } from './helpers/watch'

it.each([['WATCH', false, 'ember', 'boulder', 7], ['REPLAY', true, 'tide', 'ember', 21]] as const)('%s: somebody is always in the picture', async (_n, replay, a, b, seed) => {
  const s = await watch({ killLimit: 3, crit: 0.2, seed, map: 'sky-temple', fighters: [{ hero: a, bot: 90, team: 0, spawn: 0 }, { hero: b, bot: 90, team: 1, spawn: 4 }] }, 90, replay)
  if (process.env.SAY) process.stderr.write(report('x', s) + JSON.stringify(s.whys) + JSON.stringify(s.blind) + '\n')
  expect(s.good / s.frames).toBeGreaterThan(0.88)
  expect(s.blind.reduce((q, x) => q + x.sec, 0) / s.sec).toBeLessThan(0.07)
  expect(Math.max(0, ...s.blind.map(x => x.sec))).toBeLessThan(1.6)
}, 120000)
