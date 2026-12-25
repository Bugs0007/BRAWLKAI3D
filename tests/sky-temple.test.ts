// The main map: shape, budgets, and bot matches that must stay healthy.
import { describe, expect, it } from 'vitest'
import { COLUMNS, HOUSES, ROOFS, roofH, STYLE } from '../src/data/maps/sky-temple'
import * as Y from '../src/data/maps/sky-temple-layout'
import { WORLD_K as K } from '../src/sim/level/scale'
import tuning from '../docs/specs/combat-tuning.json'
import move from '../docs/specs/movement-tuning.json'
import { ACT } from '../src/sim/fighter'
import { NO_INPUT } from '../src/sim/input'
import { capsuleContacts, terrainAt, type Contact } from '../src/sim/physics/geom'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

const { HILL } = Y, VOID_Y = Y.VOID_Y * K
const heightAt = (x: number, z: number): number => Y.heightAt(x / K, z / K) * K
const edgeDist = (x: number, z: number): number => Y.edgeDist(x / K, z / K) * K

const HEROES = ['ember', 'tide', 'gale', 'boulder'] as const
function match(seed: number, n: number): World {
  return createWorld({ seed, map: 'sky-temple', fighters: Array.from({ length: n }, (_, i) => ({ hero: HEROES[i % 4]!, bot: 70, team: i })) })
}
const idle = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, w.fighters.map(() => NO_INPUT))
}

describe('sky temple: layout', () => {
  it('has a look for every permanent solid and stays inside the chunk budget', () => {
    const w = match(1, 2)
    expect(STYLE.length).toBe(w.level.geo.obbs.filter(b => !b.chunk).length)
    expect(w.phys.live).toBeGreaterThan(500)
    expect(w.phys.live).toBeLessThan(1600)
    expect(w.phys.structs.filter(s => s.name.startsWith('house')).length).toBe(HOUSES.length)
  })
  it('spawns are on free, solid ground', () => {
    const w = match(1, 2)
    const out: Contact[] = []
    for (const s of w.level.spawns) {
      expect(edgeDist(s.x, s.z)).toBeGreaterThan(25)
      capsuleContacts(w.geo, s.x, s.y + 0.4, s.y + 1.35, s.z, 0.35, out)
      expect(out.filter(c => c.obb >= 0)).toEqual([])
    }
  })
  it('orb spots are on the island, outside the solids', () => {
    const w = match(1, 2)
    const out: Contact[] = []
    for (const o of w.orbs) {
      expect(edgeDist(o.x, o.z)).toBeGreaterThan(10)
      const g = terrainAt(w.geo.hf, o.x, o.z)!.h
      expect(Math.abs(o.y - g)).toBeLessThan(2)
      capsuleContacts(w.geo, o.x, g + 0.4, g + 1.35, o.z, 0.35, out)
      expect(out.filter(c => c.obb >= 0)).toEqual([])
    }
    expect(w.orbs.length).toBe(w.level.orbs!.length)
    expect(w.orbs.slice(0, 4).map(o => [o.x, o.z])).toEqual(tuning.orbs.spots.map(p => p.map(v => v * K)))
  })
  it('structures stand: nothing falls when nobody touches them', () => {
    const w = createWorld({ seed: 1, map: 'sky-temple', fighters: [{ hero: 'ember' }] })
    const live = w.phys.live
    for (let i = 0; i < w.phys.structs.length; i++) w.phys.checkQueue.push(i)
    idle(w, 60)
    expect(w.phys.groups.length).toBe(0)
    expect(w.phys.live).toBe(live)
  })
  it('a fall over the rim is a ring-out', () => {
    const w = createWorld({ seed: 1, map: 'sky-temple', fighters: [{ hero: 'ember' }] })
    const f = w.fighters[0]!
    expect(heightAt(66 * K, 0)).toBe(VOID_Y)
    f.pos = { x: 66 * K, y: 2, z: 0 }
    let ko = false
    for (let i = 0; i < 300 && !ko; i++) {
      step(w, [NO_INPUT])
      ko = f.act === ACT.DEAD
    }
    expect(ko).toBe(true)
    expect(move.controller.kill_y * K).toBeGreaterThan(VOID_Y)
  })
  it('a fighter can stand on every roof', () => {
    const w = createWorld({ seed: 1, map: 'sky-temple', fighters: [{ hero: 'ember' }] })
    const f = w.fighters[0]!
    for (const r of ROOFS) {
      const t = 0.3
      const z = r.z + r.hz + (r.iz - r.hz) * t
      const y = r.y + roofH(r, t)
      f.pos = { x: r.x * K, y: y * K + 0.6, z: z * K }
      f.vel = { x: 0, y: 0, z: 0 }
      f.state = 'air'
      idle(w, 40)
      expect(f.grounded).toBe(true)
      expect(Math.abs(f.pos.y - (r.y + roofH(r, (r.z + r.hz - f.pos.z / K) / (r.hz - r.iz))) * K)).toBeLessThan(0.15)
    }
  })
  it('the stairs lead up to the temple floor', () => {
    const w = createWorld({ seed: 1, map: 'sky-temple', fighters: [{ hero: 'ember' }] })
    const f = w.fighters[0]!
    f.pos = { x: 0, y: 0.05, z: -16 * K }
    for (let i = 0; i < 390 && f.pos.z > -33 * K; i++) step(w, [{ ...NO_INPUT, mz: 127 }])
    expect(f.pos.z).toBeLessThan(-32 * K)
    expect(f.pos.y).toBeGreaterThan(3.7 * K)
    expect(COLUMNS.length).toBeGreaterThan(20)
    expect(HILL.y).toBeGreaterThan(0)
  })
})

describe('sky temple: bot matches', () => {
  for (const [seed, n] of [[1, 4], [2, 4], [3, 4], [4, 2], [5, 2], [6, 8]] as const) {
    it(`${n} bots, seed ${seed}, 60 s`, () => {
      const w = match(seed, n)
      const last = w.fighters.map(f => ({ ...f.pos }))
      const still = w.fighters.map(() => 0)
      let kos = 0, dmg = 0, worst = 0
      const t0 = performance.now()
      for (let t = 0; t < 3600; t++) {
        step(w, w.fighters.map(() => NO_INPUT))
        for (const e of w.events) {
          if (e.kind === 'ko') kos++
          if (e.kind === 'hit') dmg++
        }
        if (t % 60 !== 59) continue
        w.fighters.forEach((f, i) => {
          expect(Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.vel.x + f.hp)).toBe(true)
          const d = Math.hypot(f.pos.x - last[i]!.x, f.pos.z - last[i]!.z)
          still[i] = d < 0.3 ? still[i]! + 1 : 0
          worst = Math.max(worst, still[i]!)
          last[i] = { ...f.pos }
        })
      }
      const avg = (performance.now() - t0) / 3600
      const falls = w.fighters.reduce((a, f) => a + f.falls, 0)
      // one minute is not always enough for a knock-out now (health times 3.5)
      expect(dmg).toBeGreaterThan(40)
      expect(worst).toBeLessThan(10) // seconds in one place (respawn takes 3)
      expect(falls).toBeLessThanOrEqual(Math.max(2, kos * 0.4))
      expect(avg).toBeLessThan(8)
    }, 60000)
  }
  it('is deterministic', () => {
    const run = (): string => {
      const w = match(7, 4)
      idle(w, 1200)
      return snapshotHash(w)
    }
    expect(run()).toBe(run())
  }, 60000)
})
