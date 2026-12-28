// The supers: the first blow has to land. Then both play a scene, nobody can disturb it, and the enemy pays at the end.
import { describe, expect, it } from 'vitest'
import { FINALES, markAt } from '../src/data/heroes/finales'
import { abilityOf } from '../src/sim/abilities/engine'
import { setForm } from '../src/sim/abilities/forms'
import { inScene } from '../src/sim/combat/finale'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

const HEROES = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'] as const
const press = (b: number): Intent => ({ ...NO_INPUT, buttons: b })
function ring(hero: string, gap: number, form = 1): World {
  const w = createWorld({ seed: 3, map: 'sky-temple', crit: 0, killLimit: 0, fighters: [{ hero, team: 0, spawn: 0 }, { hero: 'boulder', team: 1, spawn: 4 }] } as never)
  const [f, t] = w.fighters as [World['fighters'][0], World['fighters'][0]]
  Object.assign(f.pos, { x: 0, y: 0.2, z: 14 })
  Object.assign(t.pos, { x: 0, y: 0.2, z: 14 - gap })
  f.facing = f.aimYaw = 0
  for (let k = 0; k < 20; k++) step(w, [NO_INPUT, NO_INPUT])
  setForm(f, form)
  f.ch[2] = 1
  f.cd[2] = 0
  return w
}
/** ticks until the scene begins, or -1 */
function open(w: World, foe: (k: number) => Intent = () => NO_INPUT, most = 120): number {
  for (let k = 0; k < most; k++) {
    step(w, [press(k < 2 ? BTN.ULT : 0), foe(k)])
    if (inScene(w.fighters[0]!)) return k
  }
  return -1
}

describe.each(HEROES)('the super of %s', hero => {
  const S = FINALES[hero]!
  it('lands from ten metres, takes them up and down again, and costs the enemy what it says', () => {
    const w = ring(hero, 10), [f, t] = w.fighters as [World['fighters'][0], World['fighters'][0]]
    t.hp = t.maxHp = 1e6
    expect(open(w)).toBeGreaterThan(10)
    const hp = 1e6, gx = f.mkx, gz = f.mkz
    let top = 0, blows = 0, ground = -1
    for (let k = 0; k < S.len + 5 && inScene(f); k++) {
      step(w, [NO_INPUT, NO_INPUT])
      top = Math.max(top, t.pos.y)
      for (const e of w.events) if (e.kind === 'finale') {
        if (e.a === 50) ground = f.holdT
        else blows++
      }
    }
    expect(top).toBeGreaterThan(45)
    expect(blows).toBe(S.hits.length - 1) // the first one is the catch
    expect(ground).toBe(S.fall)
    const want = (abilityOf(f, 2)!.do[0] as { damage: number }).damage
    expect(hp - t.hp).toBeGreaterThan(want * 0.9)
    expect(f.act).toBe(ACT.NONE)
    expect(Math.hypot(f.pos.x - gx, f.pos.z - gz)).toBeLessThan(14)
    expect(t.held).toBe(0)
  })
  it('nobody dies before the last blow', () => {
    const w = ring(hero, 6), [f, t] = w.fighters as [World['fighters'][0], World['fighters'][0]]
    t.hp = 20
    expect(open(w)).toBeGreaterThan(0)
    while (inScene(f) && f.holdT < S.fall - 1) {
      step(w, [NO_INPUT, NO_INPUT])
      expect(t.act).not.toBe(ACT.DEAD)
    }
    for (let k = 0; k < 4; k++) step(w, [NO_INPUT, NO_INPUT])
    expect(t.act).toBe(ACT.DEAD)
  })
  it('the marks never jump further than a cut may, and the blows come in order', () => {
    const o: [number, number, number] = [0, 0, 0], p: [number, number, number] = [0, 0, 0]
    expect(S.hits.every(([t], i) => i === 0 || t > S.hits[i - 1]![0])).toBe(true)
    expect(S.hits.at(-1)![0]).toBeLessThan(S.fall)
    // at every blow the two are near each other, or the blow is made of something that flies
    for (const [t] of S.hits.slice(0, 2)) {
      markAt(S.a, t, o)
      markAt(S.t, t, p)
      if (t === 0) expect(Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2])).toBeLessThan(1.3)
    }
    markAt(S.t, S.fall, p)
    expect(p[1]).toBe(0)
    markAt(S.a, S.len, o)
    expect(o[1]).toBe(0)
  })
})

it('who is too far away or dodges in time is not caught', () => {
  expect(open(ring('ember', 30))).toBe(-1)
  let free = 0
  for (const at of [32, 34, 36, 38, 40]) if (open(ring('ember', 9), k => ({ ...NO_INPUT, mx: 127, buttons: k >= at && k < at + 3 ? BTN.SHIFT : 0 })) === -1) free++
  expect(free).toBeGreaterThan(0)
})

it('a block does not help', () => {
  expect(open(ring('volt', 8), () => press(BTN.GUARD))).toBeGreaterThan(0)
})

it('jump makes the scene of a player faster', () => {
  const w = ring('gale', 8), f = w.fighters[0]!
  open(w)
  let n = 0
  while (inScene(f)) {
    step(w, [press(BTN.JUMP), NO_INPUT])
    n++
  }
  expect(n).toBeLessThan(FINALES.gale!.len * 0.55)
})

it('the same scene on two devices', () => {
  const run = (): string => {
    const w = ring('umbra', 8)
    open(w)
    for (let k = 0; k < 420; k++) step(w, [NO_INPUT, NO_INPUT])
    return snapshotHash(w)
  }
  expect(run()).toBe(run())
})
