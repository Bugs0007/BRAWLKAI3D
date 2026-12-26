// The four elements meet: rules of src/sim/abilities/elements.ts
import { describe, expect, it } from 'vitest'
import { MIX } from '../src/sim/abilities/elements'
import { SHAPES, type Shot } from '../src/sim/abilities/engine'
import { NO_INPUT } from '../src/sim/input'
import { addFire, OBJ, spawnObject } from '../src/sim/level/living'
import { createWorld, step, type World } from '../src/sim/world'

const mk = (a = 'tide', b = 'boulder'): World => {
  const w = createWorld({ seed: 3, map: 'sky-temple', fighters: [{ hero: a, team: 0, spawn: 0 }, { hero: b, team: 1, spawn: 4 }] } as never)
  for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
  w.fighters[0]!.pos = { x: -6, y: 0, z: 9 }
  w.fighters[1]!.pos = { x: 9, y: 0, z: 9 }
  for (const f of w.fighters) f.invuln = 0
  return w
}
const shot = (w: World, owner: number, elem: number, x: number, dx: number, o: Partial<Shot> = {}): Shot => {
  const s: Shot = { id: w.nextShot++, owner, x, y: 0.6, z: 9, dx, dy: 0, dz: 0, speed: 15, born: w.tick, life: 120, dmg: 20, r: 1.2, kb: 8, up: 4, pierce: 0, explode: 0, stun: 0.3, burn: elem === 1 ? 2 : 0, grav: 0, homing: 0, cal: 11, shape: SHAPES.indexOf('orb'), tint: 0, hit: [], elem, crater: 0, ground: false, slow: 0, hold: 0, wall: -1, ...o }
  w.shots.push(s)
  return s
}
const run = (w: World, n: number, each?: () => void): number[] => {
  const seen: number[] = []
  for (let i = 0; i < n; i++) {
    step(w, [NO_INPUT, NO_INPUT])
    for (const e of w.events) if (e.kind === 'mix') seen.push(e.a)
    each?.()
  }
  return seen
}

describe('wave against the stone wall', () => {
  const wall = (w: World, hp: number): void => spawnObject(w, 1, OBJ.STONE_WALL, 3, 0, 9, Math.PI / 2, 3, 1.4, 0.4, hp, 10)
  it('stands, presses, breaks a normal wall, and never reaches the one behind it', () => {
    const w = mk()
    wall(w, 60)
    const s = shot(w, 0, 2, -3, 1, { ground: true, shape: SHAPES.indexOf('wave'), pierce: 8, r: 1.7, dmg: 43 })
    const hp = w.fighters[1]!.hp
    let held = 0
    const seen = run(w, 100, () => { if (s.hold > 0) held++ })
    expect(seen).toEqual([MIX.PRESS, MIX.BURST])
    expect(held).toBeGreaterThan(30)
    expect(w.living.objs.some(o => o.kind === OBJ.STONE_WALL)).toBe(false)
    expect(w.fighters[1]!.hp).toBe(hp)
    expect(w.shots.length).toBe(0)
  })
  it('a big wall holds, but it is hurt', () => {
    const w = mk()
    wall(w, 140)
    shot(w, 0, 2, -3, 1, { ground: true, shape: SHAPES.indexOf('wave'), pierce: 8, r: 1.7, dmg: 43 })
    expect(run(w, 100)).toEqual([MIX.PRESS, MIX.HELD])
    const o = w.living.objs.find(q => q.kind === OBJ.STONE_WALL)!
    expect(o.hp).toBeGreaterThan(20)
    expect(o.hp).toBeLessThan(90)
  })
  it('the own wall does not stop the wave', () => {
    const w = mk()
    spawnObject(w, 0, OBJ.STONE_WALL, 3, 0, 9, Math.PI / 2, 3, 1.4, 0.4, 60, 10)
    shot(w, 0, 2, -3, 1, { ground: true, pierce: 8 })
    expect(run(w, 60).includes(MIX.PRESS)).toBe(false)
  })
})

describe('shots meet', () => {
  const weak = { dmg: 6 } // strong ones clash (tests/clash.test.ts)
  it('equal fire and water are both gone, steam stays', () => {
    const w = mk('ember', 'tide')
    shot(w, 0, 1, -3, 1, weak)
    shot(w, 1, 2, 3, -1, weak)
    expect(run(w, 30)).toContain(MIX.STEAM)
    expect(w.shots.length).toBe(0)
    expect(w.living.objs.some(o => o.kind === OBJ.STEAM)).toBe(true)
  })
  it('a much stronger wave goes on, but weaker', () => {
    const w = mk('ember', 'tide')
    shot(w, 0, 1, -3, 1, { dmg: 6 })
    const b = shot(w, 1, 2, 3, -1, { dmg: 30 })
    run(w, 22)
    expect(w.shots).toEqual([b])
    expect(b.dmg).toBeLessThan(30)
  })
  it('wind feeds fire', () => {
    const w = mk('ember', 'gale')
    const a = shot(w, 0, 1, -3, 1, weak)
    shot(w, 1, 4, 3, -1, weak)
    expect(run(w, 20)).toContain(MIX.FED)
    expect(w.shots).toEqual([a])
    expect(a.dmg).toBeGreaterThan(6)
  })
  it('strong wind blows the wave back to its maker', () => {
    const w = mk('tide', 'gale')
    const a = shot(w, 0, 2, -3, 1, weak)
    shot(w, 1, 4, 3, -1, weak)
    expect(run(w, 20)).toContain(MIX.SPRAY)
    expect(a.owner).toBe(1)
    expect(a.dx).toBeLessThan(0)
  })
  it('fire makes the rock glow, water makes mud of it', () => {
    let w = mk('ember', 'boulder')
    shot(w, 0, 1, -3, 1, weak)
    const r = shot(w, 1, 3, 3, -1, weak)
    expect(run(w, 20)).toContain(MIX.MOLTEN)
    expect(r.burn).toBeGreaterThan(0)
    w = mk('tide', 'boulder')
    shot(w, 0, 2, -3, 1, weak)
    shot(w, 1, 3, 3, -1, weak)
    expect(run(w, 20)).toContain(MIX.MUD)
    expect(w.living.objs.some(o => o.kind === OBJ.MUD)).toBe(true)
  })
})

it('a tornado over a fire becomes a whirl of fire; water in it makes steam', () => {
  const w = mk('gale', 'ember')
  for (let i = 0; i < 4; i++) addFire(w, i * 0.5, 0, 9, 5)
  w.zones.push({ took: 0, fin: 0, owner: 0, x: 0, y: 1, z: 9, r: 3.5, dmg: 2, kb: 2, up: 5, stun: 0.3, t: 5, left: 8, every: 18, pull: 5, burn: 0, fall: false, shape: 0, tint: 0, hit: [], solo: false, elem: 4, crater: 0 })
  expect(run(w, 5)).toContain(MIX.FIREWHIRL)
  expect(w.zones[0]!.burn).toBeGreaterThan(0)
  shot(w, 1, 2, 0, 1, { dmg: 8 })
  expect(run(w, 3)).toContain(MIX.STEAM)
})
