import { describe, expect, it } from 'vitest'
import { heroDef } from '../src/data/heroes'
import { abilityOf, SLOT_KEYS, SLOTS } from '../src/sim/abilities/engine'
import { BTN, NO_INPUT } from '../src/sim/input'
import { createWorld, snapshotHash, step, type World } from '../src/sim/world'

const FOUR = ['ember', 'tide', 'boulder', 'gale']
const setup = (hero: string, gap = 3): World => {
  const w = createWorld({ seed: 3, map: 'greybox', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }, { hero: 'boulder', bot: 0, team: 1, spawn: 1 }] })
  for (let k = 0; k < 60; k++) step(w, [NO_INPUT, NO_INPUT])
  const [a, b] = [w.fighters[0]!, w.fighters[1]!]
  b.pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z - gap }
  a.facing = 0
  b.facing = Math.PI
  w.free = true
  return w
}
const use = (w: World, slot: number, ticks: number, foe: (t: number) => number = () => 0): void => {
  for (let k = 0; k < ticks; k++) step(w, [{ ...NO_INPUT, buttons: k > 1 && k < 4 ? SLOT_KEYS[slot]! : 0 }, { ...NO_INPUT, yaw: 32768, buttons: foe(k) }])
}
const life = (w: World, i: number): number => w.fighters[i]!.hp

describe('attack and dragon skills', () => {
  it('each of the four heroes has eight skills', () => {
    for (const h of FOUR) {
      const w = setup(h)
      for (let s = 0; s < SLOTS; s++) expect(abilityOf(w.fighters[0]!, s), `${h} ${s}`).toBeDefined()
      expect(heroDef(h).kit!.q!.do[0]!.kind).toBe('dragon')
    }
  })
  for (const h of FOUR) {
    it(`${h}: the four attack skills and the dragon hurt an enemy`, () => {
      for (const [slot, gap, t] of [[4, 6, 150], [5, h === 'gale' ? 4 : 5, 150], [6, 6, 200], [7, 6, 200], [3, 9, 1200]] as const) {
        const w = setup(h, gap)
        const before = life(w, 1) + w.fighters[1]!.deaths * 1000
        use(w, slot, t)
        expect(before - life(w, 1) + w.fighters[1]!.deaths * 1000, `${h} slot ${slot}`).toBeGreaterThan(2)
        expect(w.fighters.every(f => Number.isFinite(f.pos.x + f.pos.y + f.pos.z))).toBe(true)
      }
    })
    it(`${h}: the dragon goes away and the run is the same every time`, () => {
      const run = (): string => {
        const w = setup(h, 9)
        use(w, 3, 70)
        expect(w.dragons.length).toBe(1)
        w.free = false
        use(w, 7, 1000)
        expect(w.dragons.length).toBe(0)
        return snapshotHash(w)
      }
      expect(run()).toBe(run())
    })
  }
  it('keys 1 to 4: every attack finds an enemy beside the aim, who walks away to the side', () => {
    for (const h of ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra']) for (const slot of [4, 5, 6, 7]) for (const gap of [4, 11]) {
      const w = setup(h, gap)
      const hp = life(w, 1)
      // he looks 25 degrees past the enemy
      for (let k = 0; k < 240; k++) step(w, [{ ...NO_INPUT, yaw: 65536 - 4500, buttons: k > 1 && k < 4 ? SLOT_KEYS[slot]! : 0 }, { ...NO_INPUT, yaw: 32768, mx: 100 }])
      const id = `${h} ${abilityOf(w.fighters[0]!, slot)!.name} from ${gap} m`
      // the four edges of the test island are near: who falls off was hit too. SKY PIERCER, CHAIN RUSH and DEVOUR are short
      if (gap < 10 || !['SKY PIERCER', 'CHAIN RUSH', 'DEVOUR'].includes(abilityOf(w.fighters[0]!, slot)!.name)) expect(hp - life(w, 1) + w.fighters[1]!.deaths * 1000, id).toBeGreaterThan(30)
    }
  }, 30000)
  it('COMET DIVE goes as high as the enemy and bursts on him in the air', () => {
    const top = (dy: number): [number, number] => {
      const w = setup('ember', 8), [a, b] = w.fighters
      const y0 = a!.pos.y, hp = b!.hp
      let t = 0
      for (let k = 0; k < 140; k++) {
        if (dy > 0 && b!.hp === hp) {
          b!.pos.y = y0 + dy
          b!.vel.y = 0
          b!.grounded = false
        }
        step(w, [{ ...NO_INPUT, buttons: k > 1 && k < 4 ? SLOT_KEYS[5]! : 0 }, NO_INPUT])
        t = Math.max(t, a!.pos.y - y0)
      }
      return [t, hp - b!.hp]
    }
    const [low, d0] = top(0), [high, d1] = top(12)
    expect(d0).toBeGreaterThan(50)
    expect(d1).toBeGreaterThan(50)
    expect(low).toBeGreaterThan(5)
    expect(high).toBeGreaterThan(low + 6)
  })
  it('a Shift move in the last moment shakes a shot off', () => {
    const run = (dodge: boolean): number => {
      const w = setup('volt', 14), b = w.fighters[1]!
      const hp = b.hp
      for (let k = 0; k < 120; k++) {
        const near = w.shots.some(s => Math.hypot(s.x - b.pos.x, s.z - b.pos.z) < 6)
        step(w, [{ ...NO_INPUT, buttons: k > 1 && k < 4 ? SLOT_KEYS[4]! : 0 }, { ...NO_INPUT, yaw: 32768, mx: dodge ? 127 : 0, buttons: dodge && near ? BTN.SHIFT : 0 }])
      }
      return hp - b.hp
    }
    expect(run(false)).toBeGreaterThan(50)
    expect(run(true)).toBeLessThan(run(false))
  })
})
