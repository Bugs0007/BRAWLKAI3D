// What stays when two elements meet, wet fighters, and the storm that lifts what lies on the floor
import { describe, expect, it } from 'vitest'
import { soak } from '../src/sim/abilities/elements'
import { OUT, outcome, pairOf } from '../src/sim/abilities/outcome'
import { NO_INPUT } from '../src/sim/input'
import { OBJ } from '../src/sim/level/living'
import { spawnDebris } from '../src/sim/physics/chunks'
import { createWorld, step, type World } from '../src/sim/world'

const mk = (): World => {
  const w = createWorld({ seed: 3, map: 'sky-temple', fighters: [{ hero: 'gale', team: 0, spawn: 0 }, { hero: 'boulder', team: 1, spawn: 4 }] } as never)
  for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
  for (const f of w.fighters) f.invuln = 0
  return w
}
const run = (w: World, n: number): void => { for (let i = 0; i < n; i++) step(w, [NO_INPUT, NO_INPUT]) }
const steam = (w: World): number => w.living.objs.filter(o => o.kind === OBJ.STEAM).length

describe('two attacks meet', () => {
  it('every pair says what it is, and leaves something behind', () => {
    for (let a = 1; a <= 6; a++) for (let b = a; b <= 6; b++) {
      const w = mk(), f = w.fighters[0]!
      const t = w.fighters[1]!
      t.pos = { x: 1, y: t.pos.y, z: 9 }
      const was = JSON.stringify(t)
      w.events.length = 0
      const before = [w.living.objs.length, w.zones.length, w.booms.length, w.living.fires.length, w.phys.debris.filter(d => d.alive).length]
      outcome(w, f, b, a, 0, 2, 9, 3, true)
      const said = w.events.find(e => e.kind === 'mix' && e.a >= OUT)!
      expect(pairOf(said.a)).toEqual([a, b])
      const after = [w.living.objs.length, w.zones.length, w.booms.length, w.living.fires.length, w.phys.debris.filter(d => d.alive).length]
      expect(after.some((n, i) => n > before[i]!) || JSON.stringify(t) !== was, `${a}+${b}`).toBe(true)
      run(w, 200)
    }
  })
  it('fire and water make steam, and it puts burning fighters out', () => {
    const w = mk(), t = w.fighters[1]!
    t.pos = { x: 1, y: t.pos.y, z: 9 }
    t.burnT = 100
    outcome(w, w.fighters[0]!, 1, 2, 0, t.pos.y + 1, 9, 3, false)
    expect(steam(w)).toBe(1)
    expect(t.burnT).toBe(0)
  })
  it('water and lightning make steam that carries the current', () => {
    const w = mk()
    outcome(w, w.fighters[0]!, 5, 2, 0, 1, 9, 3, false)
    expect(steam(w)).toBe(1)
    expect(w.zones.some(z => z.elem === 5)).toBe(true)
  })
})

describe('wet and burning', () => {
  it('water wets, fire dries, lightning shocks a wet fighter', () => {
    const w = mk(), [a, t] = w.fighters as [World['fighters'][0], World['fighters'][0]]
    soak(w, a, t, 2)
    expect(t.wetT).toBeGreaterThan(0)
    t.stagger = 0
    soak(w, a, t, 5)
    expect(t.wetT).toBe(0)
    expect(t.stagger).toBeGreaterThan(0)
    t.burnT = 90
    soak(w, a, t, 2)
    expect(t.burnT).toBe(0)
  })
})

describe('a storm over rubble', () => {
  const storm = (stones: number): { up: number; hurt: number } => {
    const w = mk(), t = w.fighters[1]!, f = w.fighters[0]!
    f.pos = { x: -12, y: f.pos.y, z: 9 }
    t.pos = { x: 0, y: 0, z: 9 }
    run(w, 5)
    // nothing else that is loose
    w.living.props.length = 0
    w.living.rubble.length = 0
    const y = t.pos.y
    for (let i = 0; i < stones; i++) spawnDebris(w, Math.cos(i) * 2, y + 0.4, 9 + Math.sin(i) * 2, 0, 0.2, 0, 0, 0)
    run(w, 30)
    const hp = t.hp
    w.zones.push({ fin: 0, owner: 0, x: 0, y: y + 1, z: 9, r: 4, dmg: 5, kb: 1, up: 1, stun: 0.1, t: 8, left: 6, every: 15, pull: 4, burn: 0, fall: false, shape: 0, tint: 0, hit: [], solo: false, elem: 4, crater: 0, took: 0 } as never)
    let up = 0
    for (let i = 0; i < 80; i++) {
      step(w, [NO_INPUT, NO_INPUT])
      for (const d of w.phys.debris) if (d.alive && d.y > y + 1.6) up = Math.max(up, d.y - y)
    }
    return { up, hurt: hp - t.hp }
  }
  it('lifts the stones, and hurts more with them', () => {
    const clean = storm(0), full = storm(16)
    expect(full.up).toBeGreaterThan(2)
    expect(full.hurt).toBeGreaterThan(clean.hurt * 1.2)
  })
})
