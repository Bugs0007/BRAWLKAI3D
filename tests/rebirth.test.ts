// The way back into the fight: the element comes together in the air, then a dive that lands beside the enemy.
import { describe, expect, it } from 'vitest'
import { ticks, combat as C } from '../src/sim/combat/tuning'
import { killFighter } from '../src/sim/combat/combat'
import { REBIRTH } from '../src/sim/combat/rebirth'
import { ACT } from '../src/sim/fighter'
import { createWorld, step, type World } from '../src/sim/world'

const make = (kill = 5): World => createWorld({ seed: 3, map: 'sky-temple', killLimit: kill, fighters: [{ hero: 'ember', bot: 0, team: 0, spawn: 0 }, { hero: 'tide', bot: 0, team: 1, spawn: 4 }] })

describe('rebirth', () => {
  it('forms high up, dives, lands beside the enemy and does not hurt him', () => {
    const w = make(), [a, b] = w.fighters
    for (let t = 0; t < 60; t++) step(w, [])
    const hp = a!.hp
    killFighter(w, b!)
    const seen: string[] = []
    let up = 0, wait = 0
    for (let t = 0; t < ticks(C.respawn_time) + 200; t++) {
      step(w, [])
      for (const e of w.events) if (e.f === 1 && ['gather', 'respawn', 'pound'].includes(e.kind)) {
        seen.push(e.kind)
        if (e.kind === 'gather') up = b!.pos.y - a!.pos.y
        if (e.kind === 'respawn') wait = t
      }
      if (b!.born === 1) expect(b!.act).toBe(ACT.DEAD)
    }
    expect(seen).toEqual(['gather', 'respawn', 'pound'])
    expect(up).toBeGreaterThan(REBIRTH.high - 5)
    expect(wait).toBeLessThanOrEqual(ticks(C.respawn_time) + 1)
    const d = Math.hypot(a!.pos.x - b!.pos.x, a!.pos.z - b!.pos.z)
    expect(d).toBeGreaterThan(3)
    expect(d).toBeLessThan(12)
    expect(b!.grounded).toBe(true)
    expect(b!.born).toBe(0)
    expect(a!.hp).toBe(hp)
    expect(b!.hp).toBe(b!.maxHp)
  })
  it('training: he comes back to his own place', () => {
    const w = make(0), b = w.fighters[1]!
    for (let t = 0; t < 30; t++) step(w, [])
    killFighter(w, b)
    b.respawnT = 20
    for (let t = 0; t < 120; t++) step(w, [])
    expect(b.act).toBe(ACT.NONE)
    expect(Math.hypot(b.pos.x - b.spawn.x, b.pos.z - b.spawn.z)).toBeLessThan(3)
  })
})
