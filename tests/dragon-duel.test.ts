// Two enemy dragons: they fight around their masters near the ground, bite in every round, and the last blast throws the masters away.
import { expect, it } from 'vitest'
import { callDragon, DUEL_WIND } from '../src/sim/abilities/dragon'
import { NO_INPUT } from '../src/sim/input'
import { createWorld, step } from '../src/sim/world'

it('around the fighters, low, three bites, and a blast that throws both away', () => {
  const w = createWorld({ seed: 2, map: 'sky-temple', killLimit: 0, fighters: [{ hero: 'ember', team: 0, spawn: 0 }, { hero: 'tide', team: 1, spawn: 4 }] }), [a, b] = w.fighters
  for (let t = 0; t < 40; t++) step(w, [NO_INPUT, NO_INPUT])
  Object.assign(b!.pos, { x: a!.pos.x + 5, y: a!.pos.y + 0.2, z: a!.pos.z })
  const D = { lv: 0, elem: 1, tint: 0xff0000, life: 700, speed: 17, r: 1.5, dmg: 9, tail: 3, kb: 5, up: 4, stun: 0.3, burn: 0, slow: 0, explode: 6, boom: 22, crater: 0 }
  callDragon(w, a!, D)
  callDragon(w, b!, { ...D, elem: 2 })
  let from = 0, end = 0, high = 0, far = 0, bites = 0, thrown = 0, hp = 0
  for (let t = 0; t < 900 && !end; t++) {
    step(w, [NO_INPUT, NO_INPUT])
    for (const e of w.events) {
      if (e.kind !== 'dragon') continue
      if (e.a === 3) {
        from = t
        hp = a!.hp
      }
      if (e.a === 5) bites++
      if (e.a === 4) end = t
    }
    if (from && !end) {
      // the fighters lose nothing to the dragons while those fight
      expect(a!.hp).toBe(hp)
      const g = Math.min(a!.pos.y, b!.pos.y), mx = (a!.pos.x + b!.pos.x) / 2, mz = (a!.pos.z + b!.pos.z) / 2
      if (t > from + 40) for (const d of w.dragons) {
        high = Math.max(high, d.y - g)
        far = Math.max(far, Math.hypot(d.x - mx, d.z - mz))
      }
    }
  }
  expect(from).toBeGreaterThan(0)
  expect(end - from).toBeGreaterThan(DUEL_WIND)
  expect(end - from).toBeLessThan(DUEL_WIND + 70)
  expect(bites).toBe(3)
  if (process.env.SHOW) process.stderr.write(`@@ ${end - from} high ${high} far ${far} bites ${bites}\n`)
  expect(high).toBeLessThan(7)
  expect(far).toBeLessThan(16)
  for (const f of w.fighters) thrown += f.state === 'launched' && Math.hypot(f.vel.x, f.vel.z) > 12 ? 1 : 0
  expect(thrown).toBe(2)
  expect(w.dragons.length).toBe(0)
})
