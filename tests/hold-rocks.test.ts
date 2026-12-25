// Hold E or F to grow the skill; Boulder's stones; block key; no air dash.
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { OBJ } from '../src/sim/level/living'
import { createWorld, step, type World } from '../src/sim/world'

const { SKILL1, SKILL2, LIGHT, HEAVY, JUMP, CROUCH, GUARD } = BTN
const mk = (hero: string, gap = 12): World => {
  const w = createWorld({ seed: 1, map: 'greybox', killLimit: 0, fighters: [{ hero, team: 0 }, { hero: 'gale', team: 1 }] } as never)
  Object.assign(w.fighters[0]!.pos, { x: 0, y: 0, z: 14 })
  Object.assign(w.fighters[1]!.pos, { x: 0, y: 0, z: 14 - gap })
  go(w, 20)
  return w
}
const go = (w: World, n: number, i: Partial<Intent> = {}, each: () => void = () => {}): void => {
  for (let k = 0; k < n; k++) {
    step(w, [{ ...NO_INPUT, ...i }, NO_INPUT])
    each()
  }
}

describe('hold to grow', () => {
  it('a held pillar lifts Boulder much higher than a tap, and he stays on top', () => {
    const a = mk('boulder')
    go(a, 2, { buttons: SKILL1 })
    go(a, 100)
    const b = mk('boulder')
    go(b, 95, { buttons: SKILL1 })
    go(b, 10)
    expect(a.fighters[0]!.pos.y).toBeGreaterThan(4)
    expect(b.fighters[0]!.pos.y).toBeGreaterThan(a.fighters[0]!.pos.y * 1.9)
    expect(b.fighters[0]!.grounded).toBe(true)
  })
  it('a held stone wall and ice wall get wider and taller', () => {
    for (const [hero, key, kind] of [['boulder', SKILL2, OBJ.STONE_WALL], ['tide', SKILL1, OBJ.ICE_WALL]] as const) {
      const size = (n: number): number => {
        const w = mk(hero)
        go(w, n, { buttons: key })
        go(w, 30)
        return w.geo.obbs[w.living.objs.find(o => o.kind === kind)!.obb]!.half.x
      }
      expect(size(95), hero).toBeGreaterThan(size(2) * 2)
    }
  })
  it('PROPEL, FROST POOL, WIND GUARD, TORNADO and FIRE RING grow too', () => {
    const p1 = mk('ember', 40), p2 = mk('ember', 40)
    p1.fighters[1]!.pos.x = p2.fighters[1]!.pos.x = 40
    go(p1, 2, { buttons: SKILL1, pitch: 3000 })
    go(p1, 60, { pitch: 3000 })
    go(p2, 62, { buttons: SKILL1, pitch: 3000 })
    expect(14 - p2.fighters[0]!.pos.z).toBeGreaterThan(14 - p1.fighters[0]!.pos.z + 5)
    const pool = mk('tide')
    go(pool, 110, { buttons: SKILL2 })
    expect(pool.living.objs[0]!.grow).toBeGreaterThan(1.8)
    const ward = mk('gale')
    go(ward, 90, { buttons: SKILL1 })
    expect(ward.living.objs[0]!.grow).toBeGreaterThan(1.7)
    const tor = mk('gale')
    let r = 0
    go(tor, 110, { buttons: SKILL2 }, () => (r = Math.max(r, ...tor.zones.map(z => z.r))))
    expect(r).toBeGreaterThan(6)
    const ring = mk('ember', 7.5)
    const hp = ring.fighters[1]!.hp
    go(ring, 85, { buttons: SKILL2 })
    go(ring, 10)
    expect(ring.fighters[1]!.hp).toBeLessThan(hp - 4)
  })
})

describe('Boulder and his stones', () => {
  it('a ground pound lifts stones, the next blow shoots them at the enemy', () => {
    const w = mk('boulder', 10)
    go(w, 18, { buttons: JUMP })
    go(w, 3, { buttons: CROUCH })
    go(w, 60)
    expect(w.rocks.length).toBeGreaterThan(2)
    const hp = w.fighters[1]!.hp
    go(w, 3, { buttons: LIGHT })
    let shots = 0
    go(w, 60, {}, () => (shots = Math.max(shots, w.shots.length)))
    expect(shots).toBeGreaterThan(2)
    expect(w.rocks.length).toBe(0)
    expect(w.fighters[1]!.hp).toBeLessThan(hp)
  })
  it('a heavy blow thumps stones out of the floor', () => {
    const w = mk('boulder', 30)
    go(w, 4, { buttons: HEAVY })
    go(w, 70)
    expect(w.rocks.length).toBeGreaterThan(1)
  })
  it('he punches his wall and it flies at the enemy as stones', () => {
    const w = mk('boulder', 14)
    go(w, 2, { buttons: SKILL2 })
    go(w, 45)
    expect(w.living.objs.length).toBe(1)
    const hp = w.fighters[1]!.hp
    go(w, 24, { mz: 127 })
    let shots = 0
    for (let k = 0; k < 90; k++) go(w, 1, { buttons: k % 6 < 2 ? LIGHT : 0 }, () => (shots = Math.max(shots, w.shots.length)))
    expect(w.living.objs.length).toBe(0)
    expect(shots).toBeGreaterThan(3)
    expect(w.fighters[1]!.hp).toBeLessThan(hp)
  })
  it('the stones follow him, and one of them softens a hit and breaks', () => {
    const w = mk('boulder', 1.6)
    go(w, 4, { buttons: HEAVY })
    go(w, 60)
    w.fighters[1]!.pos.x = 30
    go(w, 60, { mz: 127 })
    const f = w.fighters[0]!
    expect(w.rocks.length).toBeGreaterThan(1)
    for (const r of w.rocks) expect(Math.hypot(r.x - f.pos.x, r.z - f.pos.z)).toBeLessThan(4.5)
    const n = w.rocks.length
    Object.assign(w.fighters[1]!.pos, { x: f.pos.x, y: f.pos.y, z: f.pos.z - 1.4 })
    for (let k = 0; k < 40 && w.rocks.length === n; k++) step(w, [NO_INPUT, { ...NO_INPUT, yaw: 32768, buttons: k % 8 < 2 ? LIGHT : 0 }])
    expect(w.rocks.length).toBe(n - 1)
  })
  it('only Boulder does this', () => {
    const w = mk('ember', 30)
    go(w, 4, { buttons: HEAVY })
    go(w, 60)
    expect(w.rocks.length).toBe(0)
  })
})

it('the block button guards, button 8 (old air dash) does nothing', () => {
  const w = mk('ember')
  go(w, 5, { buttons: GUARD })
  expect(w.fighters[0]!.act).toBe(ACT.GUARD)
  go(w, 5)
  go(w, 14, { buttons: JUMP })
  const z = w.fighters[0]!.pos.z
  go(w, 8, { buttons: 8 })
  expect(Math.abs(w.fighters[0]!.pos.z - z)).toBeLessThan(0.2)
})
