// Buildings have weight, wood burns to ash, and the fighters use the world.
import { describe, expect, it } from 'vitest'
import { createWorld, step as tick } from '../src/sim/world'
import { hitSolids } from '../src/sim/level/landmarks'
import { hurtWorld } from '../src/sim/level/living'
import { meleeForce } from '../src/sim/level/force'
import { setForm } from '../src/sim/abilities/forms'
import { drawNature } from '../src/sim/abilities/nature'
import { hashState } from '../src/sim/hash'

const make = (hero = 'ember', seed = 3) => createWorld({ map: 'sky-temple', seed, fighters: [{ hero, team: 0 }, { hero: 'boulder', team: 1 }] } as never)
type W = ReturnType<typeof make>
const part = (w: W, wood: boolean, hp = 0): number => w.level.landmarks!.solids.findIndex((s, i) => s !== null && (s.wood === true) === wood && s.support && s.mark >= 0 && s.hp >= hp && w.geo.obbs[i]!.c.y > -500)
const step = (w: W, n: number): string[] => {
  const seen: string[] = []
  for (let k = 0; k < n; k++) {
    tick(w, w.fighters.map(() => ({ buttons: 0, mx: 0, mz: 0, yaw: 0, pitch: 0 })))
    for (const e of w.events) if (e.kind === 'ignite' || e.kind === 'solid' || e.kind === 'quench') seen.push(`${e.kind} ${e.a} ${e.p ?? ''}`)
  }
  return seen
}

describe('weight', () => {
  it('a light punch in base form never brings a wall down, the last form does', () => {
    const w = make(), f = w.fighters[0]!, i = part(w, true, 26), c = w.geo.obbs[i]!.c
    const b = meleeForce(f, false)
    for (let k = 0; k < 60; k++) hitSolids(w, c.x, c.y, c.z, 0.8, 6 * b.k, 0, b.force)
    expect(w.living.solid.hp[i]).toBeGreaterThan(5)
    setForm(f, 4)
    const z = meleeForce(f, false)
    expect(z.force).toBeGreaterThan(b.force * 4)
    for (let k = 0; k < 8; k++) hitSolids(w, c.x, c.y, c.z, 0.8, 6 * z.k, 0, z.force)
    expect(w.living.solid.hp[i]).toBe(0)
  })
  it('fire takes a wooden part slowly, water puts it out, stone does not burn', () => {
    const w = make(), i = part(w, true, 26), c = { ...w.geo.obbs[i]!.c }, s = part(w, false, 20), q = { ...w.geo.obbs[s]!.c }
    hurtWorld(w, c.x, c.y, c.z, 0.5, 1, 1)
    hurtWorld(w, q.x, q.y, q.z, 0.3, 1, 1)
    expect(w.living.solid.burn[i]).toBeGreaterThan(0)
    expect(w.living.solid.burn[s]).toBe(0)
    step(w, 240)
    expect(w.living.solid.hp[i]).toBeGreaterThan(0)
    const seen = step(w, 700)
    expect(seen).toContain(`solid ${i} 0`)
    const j = w.level.landmarks!.solids.findIndex((d, n) => d?.wood === true && w.living.solid.hp[n]! > 0 && w.living.solid.burn[n] === 0 && d.hp >= 26), e = w.geo.obbs[j]!.c
    hurtWorld(w, e.x, e.y, e.z, 0.3, 1, 1)
    hurtWorld(w, e.x, e.y, e.z, 0.3, 1, 2)
    expect(w.living.solid.burn[j]).toBe(0)
  })
  it('Boulder takes the rubble and hits harder, and the floor is clean', () => {
    const w = make('boulder'), f = w.fighters[0]!
    drawNature(w, f)
    expect(f.nat).toBe(0)
    w.living.rubble.push(f.pos.x + 2, f.pos.z, 5, f.pos.x - 3, f.pos.z + 1, 4)
    drawNature(w, f)
    expect(f.nat).toBeGreaterThan(0.6)
    expect(w.living.rubble.length).toBeLessThan(6)
  })
  it('nobody hangs in a gap of a cliff for ever', () => {
    const w = make(), f = w.fighters[0]!
    Object.assign(f.pos, { x: 22.87, y: 6.04, z: 147.14 })
    f.state = 'air'
    f.grounded = false
    let top = -99
    for (let k = 0; k < 300; k++) {
      step(w, 1)
      top = Math.max(top, f.pos.y)
    }
    expect(top).toBeGreaterThan(8)
  })
  it('the same seed gives the same fire', () => {
    const run = (): string => {
      const w = make(), i = part(w, true, 26), c = w.geo.obbs[i]!.c
      hurtWorld(w, c.x, c.y, c.z, 0.5, 1, 1)
      step(w, 500)
      return hashState(w.living)
    }
    expect(run()).toBe(run())
  })
})
