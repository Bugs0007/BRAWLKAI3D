// Flow: air launch combo, air hold, skills out of any motion, Shift stamina, forward PROPEL, rising pillar.
import { describe, expect, it } from 'vitest'
import { ACT, type Fighter } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { createWorld, step, type World } from '../src/sim/world'

const { LIGHT, HEAVY, SHIFT, JUMP, SKILL1, SPECIAL, ART1 } = BTN
function duel(hero: string, gap = 1.6): { w: World; f: Fighter; t: Fighter; go: (n: number, i?: Partial<Intent>, each?: () => void) => void } {
  const w = createWorld({ seed: 1, map: 'greybox', killLimit: 0, fighters: [{ hero, team: 0 }, { hero: 'gale', team: 1 }] } as never)
  const f = w.fighters[0]!, t = w.fighters[1]!
  Object.assign(f.pos, { x: 0, y: 0, z: 14 })
  Object.assign(t.pos, { x: 0, y: 0, z: 14 - gap })
  const go = (n: number, i: Partial<Intent> = {}, each: () => void = () => {}): void => {
    for (let k = 0; k < n; k++) {
      step(w, [{ ...NO_INPUT, ...i }, NO_INPUT])
      each()
    }
  }
  go(20)
  return { w, f, t, go }
}
/** Tap a button every few ticks until `done` is true. */
const mash = (d: ReturnType<typeof duel>, b: number, max: number, done: () => boolean): boolean => {
  for (let k = 0; k < max && !done(); k++) d.go(1, { buttons: k % 5 < 2 ? b : 0 })
  return done()
}

describe('air launch combo', () => {
  it.each(['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'])('%s: light hits, heavy launches, he follows, the air string holds both up, the slam ends it', hero => {
    const d = duel(hero)
    const { f, t } = d
    const need = 2 // after one hit the heavy key grabs
    expect(mash(d, LIGHT, 160, () => f.strN >= need)).toBe(true)
    let followed = false
    expect(mash(d, HEAVY, 120, () => (followed ||= f.follow > 0))).toBe(true)
    d.go(hero === 'boulder' ? 24 : 48) // his slow blows leave less time before the other one may break free
    const hp = t.hp
    expect(f.grounded).toBe(false)
    expect(t.grounded).toBe(false)
    expect(Math.abs(f.pos.y - t.pos.y)).toBeLessThan(1)
    expect(Math.min(f.pos.y, t.pos.y)).toBeGreaterThan(1.8)
    const y = f.pos.y
    let low = 99, far = 0
    const j0 = t.juggle
    mash(d, LIGHT, 190, () => {
      low = Math.min(low, f.pos.y)
      far = Math.max(far, Math.hypot(f.pos.x - t.pos.x, f.pos.z - t.pos.z))
      return t.juggle >= j0 + 2
    })
    expect(t.juggle).toBeGreaterThanOrEqual(j0 + 2)
    expect(low).toBeGreaterThan(y - 0.8)
    expect(far).toBeLessThan(2.4)
    expect(t.hp).toBeLessThan(hp)
    expect(mash(d, HEAVY, 130, () => t.vel.y < -12)).toBe(true)
    d.go(90)
    expect(t.hp).toBeGreaterThan(0) // one combo is not a kill
    expect(t.grounded).toBe(true)
    expect(f.grounded).toBe(true)
  })
  it('holding back stays on the ground after a launcher', () => {
    const d = duel('ember')
    mash(d, LIGHT, 160, () => d.f.strN >= 2)
    let follow = false, top = 0
    for (let k = 0; k < 90; k++) d.go(1, { buttons: k % 5 < 2 ? HEAVY : 0, mz: -127 }, () => ((follow ||= d.f.follow > 0), (top = Math.max(top, d.t.pos.y))))
    expect(top).toBeGreaterThan(1)
    expect(follow).toBe(false)
  })
})

describe('air casts', () => {
  it.each(['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra'])('%s: the dragon call holds him in the air until the dragon is out', hero => {
    const d = duel(hero, 14)
    const { w, f } = d
    f.ch[3] = 1
    f.cd[3] = 0
    d.go(3, { buttons: JUMP })
    d.go(16, { buttons: JUMP })
    d.go(2, { buttons: SPECIAL })
    expect(f.act).toBe(ACT.CAST)
    const y = f.pos.y
    let out = -1
    for (let k = 0; k < 70; k++) {
      d.go(1)
      expect(Math.abs(f.pos.y - y)).toBeLessThan(0.9)
      if (w.dragons.length && out < 0) out = k
    }
    expect(out).toBeGreaterThan(30)
  })
  it('nobody floats for ever with air attacks', () => {
    const d = duel('gale', 20)
    d.go(20, { buttons: JUMP })
    let air = 0
    for (let k = 0; k < 900; k++) d.go(1, { buttons: k % 5 < 2 ? LIGHT : 0 }, () => (air = d.f.grounded ? air : air + 1))
    expect(d.f.grounded).toBe(true)
    expect(air).toBeLessThan(420)
  })
})

describe('flow', () => {
  it('a skill follows a hit at once', () => {
    const d = duel('ember')
    mash(d, LIGHT, 80, () => d.f.strN >= 1)
    d.go(2, { buttons: ART1 })
    d.go(12)
    expect(d.f.act).toBe(ACT.CAST)
  })
  it('a skill leaves a Shift move at once', () => {
    const d = duel('tide', 20)
    d.go(20, { buttons: SHIFT, mz: 127 })
    expect(d.f.state).toBe('icesurf')
    d.go(2, { buttons: SHIFT | ART1, mz: 127 })
    expect(d.f.act).toBe(ACT.CAST)
  })
  it('PROPEL goes forward, away from the camera, and up when he aims up', () => {
    const d = duel('ember', 30)
    const z = d.f.pos.z
    d.go(2, { buttons: SKILL1 })
    d.go(30)
    expect(d.f.pos.z).toBeLessThan(z - 4)
    const e = duel('ember', 30)
    e.t.pos.x = 40
    e.go(2, { buttons: SKILL1, pitch: 7000 })
    let top = 0
    e.go(30, { pitch: 7000 }, () => (top = Math.max(top, e.f.pos.y)))
    expect(top).toBeGreaterThan(2.5)
  })
  it('STONE PILLAR lifts Boulder and he stands on top', () => {
    const d = duel('boulder', 10)
    d.go(2, { buttons: SKILL1 })
    let last = d.f.pos.y, jump = 0
    d.go(60, {}, () => {
      jump = Math.max(jump, Math.abs(d.f.pos.y - last))
      last = d.f.pos.y
    })
    expect(d.f.pos.y).toBeGreaterThan(4)
    expect(d.f.grounded).toBe(true)
    expect(jump).toBeLessThan(0.9)
  })
})

describe('Shift stamina', () => {
  it.each([['ember', 'firedash', 2.5], ['tide', 'icesurf', 3], ['boulder', 'earthride', 2.5], ['gale', 'airball', 3]] as const)('%s: held Shift lasts until the bar is empty, then it fills again', (hero, state, secs) => {
    const d = duel(hero, 20)
    const { f } = d
    d.t.pos.x = 30
    let n = 0
    // turn all the time, so no wall ends the move
    for (let k = 0; k < 420; k++) {
      d.go(1, { buttons: SHIFT, mz: 127, yaw: (k * 420) & 0xffff, pitch: 1500 }, () => { if (f.state === state) n++ })
      if (f.stam <= 0) break
    }
    expect(f.stam).toBeLessThanOrEqual(0)
    expect(n / 60).toBeGreaterThan(secs)
    d.go(1, {})
    d.go(5, {})
    expect(f.state).not.toBe(state)
    d.go(260)
    expect(f.stam).toBe(100)
  })
  it('letting go ends a held move, a tap still gives the full fire dash', () => {
    const d = duel('ember', 30)
    const z = d.f.pos.z
    d.go(1, { buttons: SHIFT })
    d.go(20)
    expect(z - d.f.pos.z).toBeGreaterThan(11)
    const e = duel('tide', 30)
    e.go(40, { buttons: SHIFT, mz: 127 })
    e.go(3, { mz: 127 })
    expect(e.f.state).not.toBe('icesurf')
  })
})
