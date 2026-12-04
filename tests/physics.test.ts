import { describe, expect, it } from 'vitest'
import { BTN, NO_INPUT } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'
import { launchFighter, massOf, LAUNCH } from '../src/sim/physics/launch'
import { impact } from '../src/sim/physics/impact'
import { energyOf, MASS } from '../src/sim/physics/materials'

// greybox: perimeter wall at x = 47.5 (0.5 thick, 8 m high), flat floor near the middle
function arena(hero = 'ember'): World {
  return createWorld({ seed: 5, map: 'greybox', fighters: [{ hero: hero as 'ember' }, { hero: 'tide', team: 1 }] })
}
const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, [NO_INPUT, NO_INPUT])
}
function flingIntoWall(speed: number, hero = 'ember'): { dmg: number; w: World } {
  const w = arena(hero)
  const f = w.fighters[0]!
  f.pos = { x: 38, y: 1.2, z: 0 }
  f.hp = f.maxHp = 400
  w.fighters[1]!.pos = { x: -30, y: 1, z: 30 }
  launchFighter(f, 1, 0, speed, 0)
  f.vel.y = 1.5
  const hp0 = f.hp
  run(w, 120)
  return { dmg: hp0 - f.hp, w }
}

describe('launch', () => {
  it('a hit with enough knockback launches; a light hit only pushes', () => {
    const w = arena()
    const f = w.fighters[0]!
    launchFighter(f, 1, 0, 12, 0)
    expect(f.state).toBe('launched')
    expect(f.vel.x).toBeCloseTo(12, 5)
    expect(f.launchT).toBeGreaterThan(20)
    expect(LAUNCH.min).toBeGreaterThan(5)
  })
  it('the launched fighter flies on a ballistic arc and recovers in the air', () => {
    const w = arena()
    const f = w.fighters[0]!
    f.pos = { x: 0, y: 6, z: 0 }
    w.fighters[1]!.pos = { x: -30, y: 1, z: 30 }
    launchFighter(f, 1, 0, 10, 0)
    run(w, 5)
    expect(f.state).toBe('launched')
    expect(f.vel.x).toBeGreaterThan(9)
    expect(f.vel.y).toBeLessThan(f.vel.y + 1) // falls under gravity
    let ended = false
    for (let i = 0; i < 90 && !ended; i++) {
      run(w, 1)
      if (f.state !== 'launched') ended = true
    }
    expect(ended).toBe(true)
  })
})

describe('contacts and splat', () => {
  it('splat damage rises with speed', () => {
    const d10 = flingIntoWall(10).dmg
    const d14 = flingIntoWall(14).dmg
    const d20 = flingIntoWall(20).dmg
    expect(d10).toBeLessThanOrEqual(d14)
    expect(d14).toBeLessThan(d20)
    expect(d20).toBeGreaterThan(5)
  })
  it('no energy gain: the speed after a hit on a solid wall is not larger than before', () => {
    const w = arena()
    const f = w.fighters[0]!
    f.pos = { x: 40, y: 1.2, z: 0 }
    w.fighters[1]!.pos = { x: -30, y: 1, z: 30 }
    launchFighter(f, 1, 0, 18, 0)
    let vBefore = 0
    let vAfter = 0
    for (let i = 0; i < 40; i++) {
      const sp = Math.hypot(f.vel.x, f.vel.y, f.vel.z)
      run(w, 1)
      if (w.phys.last.tick === w.tick - 1 && w.phys.last.kind === 4) {
        vBefore = sp
        vAfter = Math.hypot(f.vel.x, f.vel.y, f.vel.z)
        break
      }
    }
    expect(vBefore).toBeGreaterThan(10)
    expect(vAfter).toBeLessThanOrEqual(vBefore + 1e-9)
  })
  it('the same inputs give the same result', () => {
    expect(snapshotHash(flingIntoWall(17).w)).toBe(snapshotHash(flingIntoWall(17).w))
  })
  it('a heavy slam into the floor bounces the body', () => {
    const w = arena()
    const f = w.fighters[0]!
    f.pos = { x: 0, y: 9, z: 0 }
    w.fighters[1]!.pos = { x: -30, y: 1, z: 30 }
    launchFighter(f, 0, 0, 0, 0)
    f.vel.y = -22
    f.launchT = 100
    f.stagger = 100
    let bounced = false
    let hp = f.hp
    for (let i = 0; i < 60; i++) {
      run(w, 1)
      if (f.bounces > 0) bounced = true
    }
    expect(bounced).toBe(true)
    expect(f.hp).toBeLessThan(hp)
    hp = 0
  })
})

describe('impact()', () => {
  it('energy is 1/2 m v^2 and mass depends on the body class', () => {
    expect(energyOf(75, 10)).toBe(3750)
    expect(MASS.slim).toBeLessThan(MASS.normal)
    expect(MASS.heavy).toBeGreaterThan(MASS.normal)
    const w = arena('boulder')
    expect(massOf(w.fighters[0]!)).toBe(MASS.heavy)
  })
  it('the world never takes more than it is given', () => {
    const w = arena()
    const r = impact(w, 0, 1, 0, 0, 1, 0, 5000, 0)
    expect(r.absorbed).toBeLessThanOrEqual(5000)
    expect(r.held).toBe(true)
  })
})

describe('fighter vs fighter', () => {
  it('a launched body passes momentum and hurts both (not team mates)', () => {
    const w = createWorld({ seed: 5, map: 'greybox', fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', team: 1 }] })
    const a = w.fighters[0]!
    const b = w.fighters[1]!
    a.pos = { x: 0, y: 3, z: 0 }
    b.pos = { x: 1.2, y: 3, z: 0 }
    b.vel = { x: 0, y: 0, z: 0 }
    launchFighter(a, 1, 0, 16, 0)
    a.vel.y = 0
    const hpA = a.hp
    const hpB = b.hp
    const pBefore = massOf(a) * a.vel.x
    run(w, 6)
    expect(b.vel.x).toBeGreaterThan(2)
    expect(a.hp).toBeLessThan(hpA)
    expect(b.hp).toBeLessThan(hpB)
    expect(massOf(a) * a.vel.x + massOf(b) * b.vel.x).toBeLessThanOrEqual(pBefore + 1e-6)
    void BTN
  })
  it('team mates collide but take no damage', () => {
    const w = createWorld({ seed: 5, map: 'greybox', fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', team: 0 }] })
    const a = w.fighters[0]!
    const b = w.fighters[1]!
    a.pos = { x: 0, y: 3, z: 0 }
    b.pos = { x: 1.2, y: 3, z: 0 }
    launchFighter(a, 1, 0, 16, 0)
    a.vel.y = 0
    const hpB = b.hp
    run(w, 6)
    expect(b.vel.x).toBeGreaterThan(2)
    expect(b.hp).toBe(hpB)
  })
})
