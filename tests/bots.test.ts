// Two bots alone: the fight travels, it breaks things, and nobody gets lost.
import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../src/sim/input'
import { navIsle } from '../src/sim/level/nav'
import { createWorld, step } from '../src/sim/world'

describe('a duel of bots', () => {
  it('goes to other islands with a critical hit only, comes together again, and takes buildings down', () => {
    let demolish = 0, solid = 0, pads = 0, sky = 0, falls = 0, apart = 0, high = 0
    const isles = new Set<number>()
    for (const [a, b, seed] of [['ember', 'boulder', 5], ['gale', 'tide', 6]] as const) {
      const w = createWorld({ seed, killLimit: 0, crit: 0.2, map: 'sky-temple', fighters: [{ hero: a, bot: 90, team: 0, spawn: 0 }, { hero: b, bot: 90, team: 1, spawn: 4 }] })
      for (let t = 0; t < 7200; t++) {
        step(w, [NO_INPUT, NO_INPUT])
        const [f, g] = w.fighters as [(typeof w.fighters)[0], (typeof w.fighters)[0]]
        isles.add(navIsle(w.level.nav!, f.pos.x, f.pos.z))
        if (Math.hypot(f.pos.x - g.pos.x, f.pos.z - g.pos.z) > 60) apart++
        high = Math.max(high, f.pos.y, g.pos.y)
        for (const e of w.events) {
          if (e.kind === 'demolish') demolish++
          if (e.kind === 'solid') solid++
          if (e.kind === 'pad') pads++
          if (e.kind === 'sky' && e.src! >= 0) sky++
          if (e.kind === 'fall') falls++
        }
      }
    }
    expect(isles.size).toBeGreaterThanOrEqual(2) // since 2026-12-28 only strong blows forward or up send him there
    expect(sky).toBeGreaterThan(0) // rare since 2026-12-25: a flight to another island stops the fight for some seconds
    // a pad is only for the way back to an enemy who is somewhere else
    expect(pads).toBeLessThan(sky + 3)
    expect(falls).toBeLessThan(3)
    expect(solid).toBeGreaterThan(60)
    expect(demolish).toBeGreaterThan(1)
    expect(apart).toBeLessThan(14400 * 0.25)
    expect(high).toBeLessThan(110) // a form that flies does not leave the world
  }, 60000)
})
