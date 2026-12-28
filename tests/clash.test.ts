// Special moves that meet, supers against supers, and explosions.
import { describe, expect, it } from 'vitest'
import { CLASH } from '../src/sim/combat/clash'
import { ACT } from '../src/sim/fighter'
import { layerOf } from '../src/sim/abilities/forms'
import { BTN, NO_INPUT } from '../src/sim/input'
import type { SimEvent } from '../src/sim/events'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

const pair = (a: string, b: string, gap: number): World => {
  const w = createWorld({ seed: 2, map: 'sky-temple', crit: 0, fighters: [{ hero: a, team: 0 }, { hero: b, team: 1 }] } as never)
  for (let k = 0; k < 90; k++) step(w, [NO_INPUT, NO_INPUT])
  const [f, t] = w.fighters
  f!.pos = { x: 0, y: f!.pos.y, z: 10 }
  t!.pos = { x: 0, y: f!.pos.y, z: 10 - gap }
  for (let k = 0; k < 4; k++) step(w, [NO_INPUT, { ...NO_INPUT, yaw: 32768 }])
  return w
}
const run = (w: World, n: number, a: (k: number) => number, b: (k: number) => number): SimEvent[] => {
  const l: SimEvent[] = []
  for (let k = 0; k < n; k++) {
    step(w, [{ ...NO_INPUT, buttons: a(k) }, { ...NO_INPUT, yaw: 32768, buttons: b(k) }])
    l.push(...w.events.map(e => ({ ...e })))
  }
  return l
}
describe('clash', () => {
  it('two strong shots stand against each other, then everything blows up', () => {
    const w = pair('boulder', 'tide', 20)
    const l = run(w, 200, k => (k < 2 ? BTN.ART1 : 0), k => (k > 4 && k < 7 ? BTN.ART2 : 0))
    const from = l.findIndex(e => e.kind === 'clash' && e.a === 1), to = l.findIndex(e => e.kind === 'clash' && e.a === 3)
    expect(from).toBeGreaterThan(-1)
    expect(to).toBeGreaterThan(from)
    expect(l.filter(e => e.kind === 'boom').length).toBeGreaterThanOrEqual(3)
    expect(w.clashes.length).toBe(0)
  })
  it('super against super: both hold, the one who presses wins, the other one flies', () => {
    const w = pair('ember', 'gale', 14), [f, t] = w.fighters
    for (const q of [f!, t!]) {
      q.formHp = layerOf(q.hero)
      q.mana = 100
      q.ch[2] = 1
      q.chT[2] = q.cd[2] = 0
    }
    const hf = f!.hp + f!.formHp, ht = t!.hp + t!.formHp
    const l = run(w, 260, k => (k < 2 ? BTN.ULT : k > 60 && k % 4 < 2 ? BTN.LIGHT : 0), k => (k > 8 && k < 11 ? BTN.ULT : 0))
    expect(l.some(e => e.kind === 'clash' && e.a === 2)).toBe(true)
    expect(l.some(e => e.kind === 'clash' && e.a === 4)).toBe(true)
    expect(l.filter(e => e.kind === 'boom').length).toBeGreaterThanOrEqual(6)
    expect(t!.hp + t!.formHp).toBeLessThan(ht - 50)
    expect(hf - (f!.hp + f!.formHp)).toBeLessThan(ht - (t!.hp + t!.formHp))
    expect(f!.duel + t!.duel).toBe(0)
    expect(f!.act).not.toBe(ACT.CAST)
  })
  it('small shots do not clash like that', () => {
    expect(CLASH.from).toBeGreaterThan(6)
  })
  it('bots: clashes and grabs happen in a fight, and the same seed gives the same fight', () => {
    const go = (seed: number): [World, Record<string, number>] => {
      const w = createWorld({ seed, map: 'sky-temple', killLimit: 9, crit: 0.2, fighters: [{ hero: 'ember', bot: 90, team: 0, spawn: 0 }, { hero: 'tide', bot: 90, team: 1, spawn: 4 }] } as never)
      const c: Record<string, number> = {}
      for (let k = 0; k < 60 * 90; k++) {
        step(w, [])
        for (const e of w.events) if (e.kind === 'boom' || (e.kind === 'clash' && e.a > 0 && e.a < 3) || (e.kind === 'grab' && e.a === 1) || e.kind === 'throw' || e.kind === 'grabbreak') c[e.kind + (e.kind === 'clash' ? e.a : '')] = (c[e.kind + (e.kind === 'clash' ? e.a : '')] ?? 0) + 1
      }
      return [w, c]
    }
    const [a, c] = go(3), [b] = go(3), [, d] = go(8), [, e] = go(12)
    for (const k of Object.keys(e)) d[k] = (d[k] ?? 0) + e[k]!
    if (process.env.SHOW) process.stderr.write(`@@ ${JSON.stringify(c)} ${JSON.stringify(d)}\n`)
    expect(snapshotHash(a)).toBe(snapshotHash(b))
    expect((c.boom ?? 0) + (d.boom ?? 0)).toBeGreaterThan(20)
    expect((c.grab ?? 0) + (d.grab ?? 0)).toBeGreaterThan(3)
    expect((c.clash1 ?? 0) + (d.clash1 ?? 0) + (c.clash2 ?? 0) + (d.clash2 ?? 0)).toBeGreaterThan(0)
  }, 60000)
})
