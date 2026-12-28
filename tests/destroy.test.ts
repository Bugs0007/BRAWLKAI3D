// Buildings of the main map can be blown up.
import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../src/sim/input'
import { hurtWorld } from '../src/sim/level/living'
import { WORLD_K } from '../src/sim/level/scale'
import { createWorld, resetYard, snapshotHash, step, type World } from '../src/sim/world'

const mk = (): World => createWorld({ seed: 1, map: 'sky-temple', killLimit: 0, fighters: [{ hero: 'ember', team: 0 }, { hero: 'gale', team: 1 }] } as never)
const run = (w: World, n: number): string[] => {
  const out: string[] = []
  for (let i = 0; i < n; i++) {
    step(w, w.fighters.map(() => NO_INPUT))
    for (const e of w.events) if (e.kind === 'demolish') out.push(w.level.landmarks!.marks[e.a]!.name)
  }
  return out
}
const K = WORLD_K
/** hits as strong as one good skill */
const bomb = (w: World, x: number, y: number, z: number, n: number, r = 4, d = 20): string[] => {
  const out: string[] = []
  for (let k = 0; k < n; k++) {
    hurtWorld(w, x, y, z, r, d, 1)
    out.push(...run(w, 3))
  }
  return [...out, ...run(w, 60)]
}

describe('landmarks', () => {
  it('every permanent box has an entry, and the big buildings can all break', () => {
    const w = mk()
    const lm = w.level.landmarks!
    expect(lm.solids.length).toBe(w.level.geo.obbs.filter(b => !b.chunk).length)
    for (const n of ['hall', 'hall top', 'bell tower', 'drum tower', 'pagoda 1', 'pagoda 2', 'pagoda 3', 'gallery west', 'gallery east', 'bridge']) {
      const m = lm.marks.findIndex(q => q.name === n)
      expect(lm.solids.filter(s => s?.mark === m).length, n).toBeGreaterThan(0)
      expect(lm.solids.some(s => s?.mark === m && s.support), n).toBe(true)
    }
  })
  it('a few skills bring a gallery down, one light hit does not', () => {
    const w = mk()
    hurtWorld(w, 18.7 * K, 2 * K, -9.1 * K, 0.7, 8, 0)
    expect(run(w, 60)).toEqual([])
    expect(bomb(w, 19.5 * K, 2 * K, -10.6 * K, 5)).toContain('gallery east')
    const top = w.geo.obbs.filter(b => !b.chunk && b.c.y > 3.9 * K && b.c.y < 8 * K && Math.abs(b.c.x - 20.4 * K) < 3 * K && Math.abs(b.c.z + 10.6 * K) < 5 * K)
    expect(top.length).toBe(0)
  })
  it('the pagoda falls from the bottom up, and the hall takes its upper storey with it', () => {
    const w = mk()
    const { x, z } = { x: 34, z: -20 }
    void x; void z
    const lm = w.level.landmarks!
    const c = (name: string): { x: number; y: number; z: number } => {
      const i = lm.solids.findIndex(s => s?.support && s.mark >= 0 && lm.marks[s.mark]!.name === name)
      return w.geo.obbs[i]!.c
    }
    const p = { ...c('pagoda 1') }
    const got = bomb(w, p.x, p.y, p.z, 12, 9, 25)
    expect(got).toEqual(expect.arrayContaining(['pagoda 1', 'pagoda 2', 'pagoda 3']))
    const hall = [...bomb(w, -9 * K, 7 * K, -36.5 * K, 10, 8, 30), ...bomb(w, 9 * K, 7 * K, -36.5 * K, 10, 8, 30)]
    expect(hall).toEqual(expect.arrayContaining(['hall', 'hall top']))
  })
  it('a village house comes down after a few strong skills', () => {
    const w = mk()
    const s = w.phys.structs.find(q => q.name === 'house 0')!
    const n0 = s.chunks.length
    bomb(w, -11.5 * K, 1.6 * K, 30.2 * K, 5, 5.5, 20)
    run(w, 660) // wood burns 8 s until it is ash
    expect(s.chunks.length).toBeLessThan(n0 * 0.35)
  })
  it('a reset builds everything again, and two runs give the same result', () => {
    const w = mk()
    bomb(w, 19.5 * K, 2 * K, -10.6 * K, 5)
    resetYard(w)
    expect(w.geo.obbs.filter(b => !b.chunk).every(b => b.c.y > -500)).toBe(true)
    expect(w.living.solid.down.every(d => !d)).toBe(true)
    const a = mk(), b = mk()
    bomb(a, 19.5 * K, 2 * K, -10.6 * K, 5)
    bomb(b, 19.5 * K, 2 * K, -10.6 * K, 5)
    expect(snapshotHash(a)).toBe(snapshotHash(b))
  })
})
