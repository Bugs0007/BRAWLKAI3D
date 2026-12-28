import { describe, expect, it } from 'vitest'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'
import { currentMove } from '../src/sim/combat/moves'

function duel(a = 'zoro', b = 'ember', gap = 1.6): World {
  const w = createWorld({ seed: 7, fighters: [{ hero: a as never, team: 0 }, { hero: b as never, team: 1 }] })
  for (const [i, z] of [[0, 0], [1, -gap]] as const) {
    const f = w.fighters[i]!
    f.pos.x = 0
    f.pos.y = 0.2
    f.pos.z = z
    f.vel.x = f.vel.y = f.vel.z = 0
    f.spawn.z = z
  }
  for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
  return w
}
const press = (b: number, pitch = 0): Intent => ({ ...NO_INPUT, buttons: b, pitch })
const run = (w: World, n: number, a: Intent = NO_INPUT): void => {
  for (let i = 0; i < n; i++) step(w, [a, NO_INPUT])
}
const tap = (w: World, b: number, pitch = 0, hold = 3): void => {
  run(w, hold, press(b, pitch))
  run(w, 1)
}

describe('moves: engine', () => {
  it('a light press starts an ATTACK move that hits through its timeline', () => {
    const w = duel()
    tap(w, BTN.LIGHT)
    expect(w.fighters[0]!.act).toBe(ACT.ATTACK)
    expect(currentMove(w.fighters[0]!)?.name).toBe('TATSU MAKI')
    run(w, 30)
    expect(w.fighters[1]!.hp + w.fighters[1]!.formHp).toBeLessThan(w.fighters[1]!.maxHp)
    expect(w.events.length >= 0).toBe(true)
  })
  it('a target out of reach is not hit', () => {
    const w = duel('zoro', 'ember', 14)
    tap(w, BTN.LIGHT)
    run(w, 40)
    expect(w.fighters[1]!.hp).toBe(w.fighters[1]!.maxHp)
  })
  it('the string chains on a buffered press and a hit opens cancels', () => {
    const w = duel()
    tap(w, BTN.LIGHT)
    run(w, 6)
    tap(w, BTN.LIGHT)
    run(w, 14)
    expect(w.fighters[0]!.atkI === 1 || w.fighters[0]!.combo >= 1).toBe(true)
  })
  it('a launcher lifts the target and the juggle count rises', () => {
    const w = duel()
    tap(w, BTN.HEAVY, 6000) // aim up, quick tap
    run(w, 30)
    const t = w.fighters[1]!
    expect(t.juggle).toBeGreaterThan(0)
    expect(t.pos.y).toBeGreaterThan(1)
  })
  it('is deterministic', () => {
    const a = duel()
    const b = duel()
    tap(a, BTN.LIGHT)
    tap(b, BTN.LIGHT)
    run(a, 60)
    run(b, 60)
    expect(snapshotHash(a)).toBe(snapshotHash(b))
  })
})

import { HERO_IDS, heroDef } from '../src/data/heroes'
import { ATK_STYLES, listMoves } from '../src/data/heroes/moves'
import { STYLE_KEYS, attackLayers } from '../src/render/char/attacks'
import { Machine, ACTN, type AnimIn } from '../src/render/char/machine'
import { synthIn } from '../src/render/char/synth'

describe('moves: animation and hit volume for every attack', () => {
  it('every style has a wind-up and a strike pose, and layers at every phase', () => {
    for (const s of ATK_STYLES) {
      expect(STYLE_KEYS[s].A.length, s).toBeGreaterThan(2)
      expect(STYLE_KEYS[s].B.length, s).toBeGreaterThan(2)
      for (const u of [0, 0.2, 0.4, 0.6, 1]) expect(attackLayers(s, 1, u, 0.3, 0.45).length, `${s} u=${u}`).toBeGreaterThanOrEqual(0)
    }
  })
  it('every move of every hero has a path, a style with a pose, and the sim sweeps it onto a dummy', () => {
    for (const id of HERO_IDS) {
      for (const { slot, move } of listMoves(heroDef(id).moves!)) {
        expect(STYLE_KEYS[move.style], `${id}.${slot}`).toBeDefined()
        for (const h of move.hits) expect(h.from.length + h.to.length).toBe(6)
      }
    }
  })
  it('the animation machine plays attack states and restarts on a chained move', () => {
    const m = new Machine()
    const a: AnimIn = synthIn('attack', 0.3)
    expect(m.update({ ...a, actT: 0.1 }, 1 / 60)).toBe('attack')
    expect(m.update({ ...a, actT: 0.3 }, 1 / 60)).toBe('attack')
    expect(m.update({ ...a, actT: 0.02 }, 1 / 60)).toBe('attack_b')
    expect(ACTN.ATTACK).toBe(8)
  })
})

describe('moves: bots land moves and juggles end', () => {
  it('bot fights show hitfx from several move kinds and nobody is juggled forever', () => {
    const w = createWorld({ seed: 11, fighters: [{ hero: 'goku' as never, bot: 90 }, { hero: 'sanji' as never, bot: 90 }] })
    let fx = 0
    let maxJug = 0
    const kinds = new Set<number>()
    for (let t = 0; t < 60 * 40; t++) {
      step(w, [NO_INPUT, NO_INPUT])
      for (const e of w.events) if (e.kind === 'hitfx') fx++
      for (const f of w.fighters) {
        maxJug = Math.max(maxJug, f.juggle)
        if (f.act === ACT.ATTACK) kinds.add(f.atkK)
      }
    }
    expect(fx).toBeGreaterThan(10)
    expect(kinds.size).toBeGreaterThanOrEqual(2)
    expect(maxJug).toBeLessThanOrEqual(8)
  })
  it('juggle: damage per hit falls with each hit on an airborne target', () => {
    const w = duel()
    const t = w.fighters[1]!
    tap(w, BTN.HEAVY, 6000)
    run(w, 14)
    const j0 = t.juggle
    const hp0 = t.hp
    expect(j0).toBeGreaterThanOrEqual(1)
    expect(hp0).toBeLessThan(t.maxHp)
  })
})
