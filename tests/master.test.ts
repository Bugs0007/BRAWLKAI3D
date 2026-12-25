// The game master: what he says, when, and what he keeps to himself.
import { describe, expect, it } from 'vitest'
import { BEAT, enterPose } from '../src/render/char/enter'
import { AT, NP } from '../src/render/char/actor-rig'
import { castList } from '../src/render/entrance'
import { GameMaster, onScreen, type Line } from '../src/render/master'
import { killFighter } from '../src/sim/combat/combat'
import type { SimEvent } from '../src/sim/events'
import { createWorld, step, type World } from '../src/sim/world'

const duel = (o: object = {}): World => createWorld({ seed: 2, map: 'sky-temple', killLimit: 2, crit: 0.2, fighters: [{ hero: 'ember', bot: 90, team: 0, spawn: 0 }, { hero: 'tide', bot: 90, team: 1, spawn: 4 }], ...o })
const ev = (kind: SimEvent['kind'], f: number, a = 0, src?: number): SimEvent => ({ kind, f, x: 0, y: 0, z: 0, a, ...(src === undefined ? {} : { src }) })
const heard = (m: GameMaster): Line[] => {
  const l: Line[] = []
  m.onLine = q => l.push(q)
  return l
}

describe('game master', () => {
  it('knock-out with the score, match point, comeback, danger', () => {
    const w = duel(), m = new GameMaster(), l = heard(m), [a, b] = w.fighters
    b!.hp = b!.maxHp * 0.2
    m.onEvents([], w)
    expect(l[0]!.text).toBe('TIDE IS IN DANGER')
    m.onEvents([], w)
    expect(l.length).toBe(1) // once, not every tick
    b!.lastHitBy = 0
    a!.kills = 1
    m.update(1)
    m.onEvents([ev('ko', 1)], w)
    expect(l[1]!.text).toBe('TIDE IS DOWN')
    expect(l[1]!.sub).toBe('EMBER  1 : 0  TIDE')
    for (let k = 0; k < 40; k++) m.update(0.1)
    expect(l[2]!.text).toBe('MATCH POINT: EMBER')
    for (let k = 0; k < 40; k++) m.update(0.1)
    m.onEvents([ev('victory', 0)], w)
    expect(m.now!.text).toBe('EMBER WINS THE FIGHT')
  })

  it('talks to the player as YOU, and is silent while the film runs through hidden ticks', () => {
    const w = duel(), m = new GameMaster(0), l = heard(m)
    w.fighters[0]!.hp = 10
    m.onEvents([ev('demolish', -1, 0)], w, true)
    expect(l.length).toBe(0)
    m.onEvents([ev('sky', 0, 0, 1)], w)
    expect(l[0]!.text).toBe('YOU LEAVE THE ISLAND')
  })

  it('says nothing about small things, and rests between two lines that are not a matter of life and death', () => {
    const w = duel(), m = new GameMaster(), l = heard(m)
    m.onEvents([ev('crit', 1, 40, 0), ev('through', 1), ev('cast', 0, 2), ev('dragon', 0, 4)], w)
    for (let k = 0; k < 20; k++) m.onEvents([ev('hitfx', 1, 5, 0)], w)
    expect(l.length).toBe(0)
    m.onEvents([ev('sky', 1, 0, 0)], w)
    for (let k = 0; k < 50; k++) m.update(0.1)
    m.onEvents([ev('dragon', 0, 3)], w)
    expect(l.length).toBe(1) // too soon
    for (let k = 0; k < 80; k++) m.update(0.1)
    m.onEvents([ev('dragon', 0, 3)], w)
    expect(l.length).toBe(2)
    w.fighters[0]!.hp = 5
    for (let k = 0; k < 30; k++) m.update(0.1)
    m.onEvents([], w)
    expect(l[2]!.text).toBe('EMBER IS IN DANGER') // serious: at once
    expect(l.some(onScreen)).toBe(false) // he says it, but no text covers the fight
    w.fighters[1]!.lastHitBy = 0
    m.update(1)
    m.onEvents([ev('ko', 1)], w)
    expect(onScreen(m.now!)).toBe(true)
  })

  it('down, back, transformed: a big title every time', () => {
    const w = duel(), m = new GameMaster(), l = heard(m)
    w.fighters[1]!.formHp = 200
    for (const k of ['ko', 'gather', 'transform'] as const) {
      m.onEvents([ev(k, 1)], w)
      for (let q = 0; q < 40; q++) m.update(0.1)
    }
    const big = l.filter(q => onScreen(q) && !q.text.startsWith('MATCH'))
    expect(big.map(q => q.sting)).toEqual(['down', 'back', 'form'])
    expect(big[2]!.sub).toBe('TIDE TRANSFORMS')
  })

  it('a whole bot fight: he speaks, but most of the time he is silent', () => {
    const w = duel({ killLimit: 5 }), m = new GameMaster(), l = heard(m)
    let on = 0
    const n = 60 * 90
    for (let t = 0; t < n; t++) {
      step(w, [])
      m.onEvents(w.events, w)
      m.update(1 / 60)
      if (m.now) on++
    }
    expect(l.length).toBeGreaterThan(3)
    expect(l.length).toBeLessThan(20)
    expect(on / n).toBeLessThan(0.35)
    expect(l.every(q => q.text === q.text.toUpperCase() && (q.clip.length > 2 || q.sting !== undefined))).toBe(true)
    void killFighter
  }, 30000)
})

describe('entrance', () => {
  it('every hero with a model has a play of his own that ends in his stance, without a jump', () => {
    for (const h of ['ember', 'tide', 'gale', 'boulder'] as const) {
      expect(BEAT[h]).toBeGreaterThan(0.5)
      const o = new Float64Array(NP), last = new Float64Array(NP)
      for (let t = 0; t < 2.6; t += 1 / 60) {
        expect(enterPose(o, h, t)).toBe(true)
        if (t > 0) for (let k = 0; k < NP; k++) if (k < AT.R || k > AT.R + 2) expect(Math.abs(o[k]! - last[k]!), `${h} ${t.toFixed(2)} ${k}`).toBeLessThan(0.75)
        last.set(o)
      }
    }
  })
  it('the enemy first, the player last', () => {
    expect(castList(duel({ fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', bot: 50, team: 1 }] }))).toEqual([1, 0])
    expect(castList(duel())).toEqual([0, 1])
    expect(castList(duel({ fighters: [{ hero: 'ember', team: 0 }, { hero: 'tide', bot: 50, team: 0 }, { hero: 'gale', bot: 50, team: 1 }, { hero: 'boulder', bot: 50, team: 1 }] }))).toEqual([2, 3, 0])
  })
})
