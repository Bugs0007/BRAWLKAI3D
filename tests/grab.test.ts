// Grabs: catch, blows, the three throws, the air grab, the ways out, and a guard does not help.
import { describe, expect, it } from 'vitest'
import { GRAB, HOLD } from '../src/sim/combat/grab'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import type { SimEvent } from '../src/sim/events'
import { createWorld, step, type World } from '../src/sim/world'

const HEROES = ['ember', 'tide', 'gale', 'boulder', 'volt', 'umbra'] as const
const pair = (a: string, gap = 1.4): World => {
  const w = createWorld({ seed: 2, map: 'dev-yard', crit: 0, fighters: [{ hero: a as never, team: 0 }, { hero: 'tide', team: 1 }] } as never)
  for (let k = 0; k < 90; k++) step(w, [NO_INPUT, NO_INPUT])
  const [f, t] = w.fighters
  f!.pos = { x: 0, y: f!.pos.y, z: 30 }
  t!.pos = { x: 0, y: f!.pos.y, z: 30 - gap }
  f!.facing = 0
  for (let k = 0; k < 6; k++) step(w, [NO_INPUT, NO_INPUT])
  return w
}
const press = (b: number, o: Partial<Intent> = {}): Intent => ({ ...NO_INPUT, buttons: b, ...o })
const run = (w: World, n: number, me: (k: number) => Intent = () => NO_INPUT, him: (k: number) => Intent = () => NO_INPUT): SimEvent[] => {
  const l: SimEvent[] = []
  for (let k = 0; k < n; k++) {
    step(w, [me(k), him(k)])
    l.push(...w.events.map(e => ({ ...e })))
  }
  return l
}
describe('grab', () => {
  it.each(HEROES)('%s: catches, hits him, throws him far', hero => {
    const w = pair(hero), [f, t] = w.fighters
    const hp = t!.hp
    let l = run(w, 20, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT))
    expect(l.some(e => e.kind === 'grab' && e.a === 1)).toBe(true)
    expect(f!.act).toBe(ACT.GRAB)
    expect(t!.held).toBe(1)
    l = run(w, 34, k => press(k % 14 < 3 ? BTN.LIGHT : 0))
    expect(l.filter(e => e.kind === 'grabhit').length).toBeGreaterThanOrEqual(2)
    l = run(w, 60, k => press(k < 2 ? BTN.HEAVY : 0))
    expect(l.some(e => e.kind === 'throw')).toBe(true)
    expect(t!.held + f!.hold).toBe(0)
    let far = 0
    for (let k = 0; k < 80; k++) {
      step(w, [NO_INPUT, NO_INPUT])
      far = Math.max(far, Math.hypot(t!.pos.x - f!.pos.x, t!.pos.z - f!.pos.z))
    }
    expect(far).toBeGreaterThan(9)
    expect(hp - t!.hp).toBeGreaterThan(40)
    expect(Number.isFinite(t!.pos.x + t!.pos.y + t!.pos.z)).toBe(true)
  })
  it('light and heavy together, and heavy after the first hit of a string, are a grab too', () => {
    const w = pair('ember')
    expect(run(w, 20, k => (k < 2 ? press(BTN.LIGHT | BTN.HEAVY) : NO_INPUT)).some(e => e.kind === 'grab' && e.a === 1)).toBe(true)
    const v = pair('gale')
    const l = run(v, 50, k => (k < 2 ? press(BTN.LIGHT) : k > 8 && k < 14 ? press(k % 2 ? BTN.HEAVY : 0) : NO_INPUT))
    expect(l.some(e => e.kind === 'hitfx')).toBe(true)
    expect(l.some(e => e.kind === 'grab' && e.a === 1)).toBe(true)
  })
  it('a block does not help', () => {
    const w = pair('boulder')
    run(w, 10, undefined, () => press(BTN.GUARD))
    expect(w.fighters[1]!.act).toBe(ACT.GUARD)
    expect(run(w, 20, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT), () => press(BTN.GUARD)).some(e => e.kind === 'grab' && e.a === 1)).toBe(true)
  })
  it('back and heavy: over the head. Jump: up, and he flies after him', () => {
    const w = pair('tide'), [f, t] = w.fighters
    run(w, 20, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT))
    const z = f!.pos.z
    const l = run(w, 60, k => press(k < 2 ? BTN.HEAVY : 0, { mz: -127 }))
    expect(l.some(e => e.kind === 'groundbounce')).toBe(true)
    expect(t!.pos.z).toBeGreaterThan(z + 0.8) // behind him
    const v = pair('ember')
    run(v, 20, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT))
    let top = 0
    const m = run(v, 40, k => press(k < 2 ? BTN.JUMP : 0))
    top = Math.max(top, v.fighters[1]!.pos.y - v.fighters[1]!.spawn.y)
    expect(m.some(e => e.kind === 'follow')).toBe(true)
    expect(top).toBeGreaterThan(1.5)
  })
  it('in the air he takes him down into the ground', () => {
    const w = pair('gale'), [f, t] = w.fighters
    f!.pos.y += 5
    t!.pos.y += 5
    f!.grounded = t!.grounded = false
    f!.state = t!.state = 'air'
    const l = run(w, 70, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT))
    expect(l.some(e => e.kind === 'grab' && e.a === 1)).toBe(true)
    expect(l.some(e => e.kind === 'groundbounce')).toBe(true)
  })
  it('a press in the first moment breaks it, presses later make it shorter, and nobody is held for ever', () => {
    const w = pair('ember')
    const l = run(w, 40, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT), k => press(k > 16 && k % 4 < 2 ? BTN.LIGHT : 0))
    expect(l.some(e => e.kind === 'grabbreak')).toBe(true)
    expect(w.fighters[1]!.held).toBe(0)
    const held = (mash: boolean): number => {
      const v = pair('ember')
      run(v, 14, k => (k < 2 ? press(BTN.GRAB) : NO_INPUT))
      let n = 0
      run(v, 200, undefined, k => {
        if (v.fighters[1]!.held) n = k
        return press(mash && k > 20 && k % 4 < 2 ? BTN.JUMP : 0)
      })
      return n
    }
    const calm = held(false), quick = held(true)
    expect(calm).toBeLessThan(110)
    expect(quick).toBeLessThan(calm)
    void HOLD
    void GRAB
  })
})
