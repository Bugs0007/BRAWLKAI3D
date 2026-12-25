// Every solid thing on the islands breaks, also the stairs of the shrine. And the way up stays open when they are gone.
import { describe, expect, it } from 'vitest'
import { NO_INPUT } from '../src/sim/input'
import { hurtWorld } from '../src/sim/level/living'
import { createWorld, step, type World } from '../src/sim/world'

const mk = (): World => createWorld({ seed: 1, map: 'sky-temple', fighters: [{ hero: 'ember' }] } as never)

describe('everything breaks', () => {
  it('no solid of the map is without health', () => {
    const w = mk(), lm = w.level.landmarks!
    // the rest of the boxes are the chunks of the small houses: they had health before
    expect(w.phys.chunks.length).toBe(w.geo.obbs.length - lm.solids.length)
    expect(w.phys.chunks.every(c => c.hp > 0 && c.hp < 1e6)).toBe(true)
    expect(lm.solids.filter(s => s === null).length).toBe(0)
    expect(w.living.solid.hp.every(h => h > 0)).toBe(true)
  })

  it('the great stairs: blows take them down part by part, and he can still walk up on the earth under them', () => {
    const w = mk(), st = w.living.solid, z0 = -31, z1 = -39
    const parts = w.level.landmarks!.solids.map((s, i) => ({ s, b: w.geo.obbs[i]!, i })).filter(q => q.s?.mark === -1 && Math.abs(q.b.c.x) < 7 && q.b.c.z < z0 && q.b.c.z > z1 && q.b.c.y < 5)
    expect(parts.length).toBeGreaterThan(6)
    hurtWorld(w, 3, 1.5, -34, 1.2, 60, 0)
    const after = parts.filter(q => st.hp[q.i]! <= 0).length
    expect(after).toBeGreaterThan(0)
    expect(after).toBeLessThan(parts.length)
    for (let k = 0; k < 12; k++) for (let x = -6; x <= 6; x += 2) for (let z = -32; z >= -38; z -= 2) hurtWorld(w, x, 2, z, 2, 60, 0)
    for (let t = 0; t < 40; t++) step(w, [NO_INPUT])
    const f = w.fighters[0]!
    Object.assign(f.pos, { x: 0, y: 1, z: -28 })
    f.vel.x = f.vel.y = f.vel.z = 0
    let top = -9
    for (let t = 0; t < 200; t++) {
      step(w, [{ ...NO_INPUT, mz: 127, yaw: 0, buttons: t % 50 < 3 && t > 60 ? 1 : 0 }])
      top = Math.max(top, f.pos.y)
    }
    expect(top).toBeGreaterThan(3.5)
  })

  it('nothing hangs in the air: the columns of the hall go with the floor under them', () => {
    const w = mk(), lm = w.level.landmarks!, st = w.living.solid
    const j = lm.on!.findIndex((q, i) => q.length > 0 && lm.solids[i]!.mark >= 0)
    expect(j).toBeGreaterThanOrEqual(0)
    for (const i of lm.on![j]!) {
      const b = w.geo.obbs[i]!, x = b.c.x, y = b.c.y, z = b.c.z
      for (let k = 0; k < 20 && st.hp[i]! > 0; k++) hurtWorld(w, x, y, z, 0.3, 40, 0)
    }
    expect(st.hp[j]).toBe(0)
  })
})
