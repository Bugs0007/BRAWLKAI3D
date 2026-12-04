import { describe, expect, it } from 'vitest'
import { GOLDEN_SETUP, GOLDEN_TICKS, goldenIntent, goldenPre } from '../src/sim/script'
import { createWorld, snapshotHash, step, type WorldSetup } from '../src/sim/world'
import golden from './golden.json'

export function runScript(setup: WorldSetup, ticks: number): string {
  const w = createWorld(setup)
  for (let t = 0; t < ticks; t++) {
    goldenPre(w)
    step(w, w.fighters.map(f => goldenIntent(t, f.id)))
  }
  return snapshotHash(w)
}

describe('determinism', () => {
  it('same seed and inputs twice give the same snapshot hash', () => {
    expect(runScript(GOLDEN_SETUP, GOLDEN_TICKS)).toBe(runScript(GOLDEN_SETUP, GOLDEN_TICKS))
  })

  it('a different seed gives a different hash (the bot uses the RNG)', () => {
    expect(runScript({ ...GOLDEN_SETUP, seed: 7 }, GOLDEN_TICKS)).not.toBe(runScript(GOLDEN_SETUP, GOLDEN_TICKS))
  })

  it('golden: the fixed 600-tick script gives the stored hash', () => {
    // If this fails after an intended change to movement, numbers or the
    // script, update tests/golden.json on purpose and say so in PROGRESS.md.
    expect(runScript(GOLDEN_SETUP, GOLDEN_TICKS)).toBe(golden.hash)
  })
})
