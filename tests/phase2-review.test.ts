// Regression tests for the Phase 2 review (Bhagath, 3 Dec 2026).
import { describe, expect, it } from 'vitest'
import type { EventKind } from '../src/sim/events'
import { BTN, NO_INPUT, quantPitch, quantYaw, type Intent } from '../src/sim/input'
import { tk } from '../src/sim/movement/flow'
import type { HeroId } from '../src/sim/movement/tuning'
import { createWorld, step, type World } from '../src/sim/world'

const HEROES: HeroId[] = ['ember', 'tide', 'boulder', 'gale']

function scene(hero: HeroId, x: number, z: number): { w: World; log: EventKind[] } {
  const w = createWorld({ seed: 7, fighters: [{ hero }] })
  const f = w.fighters[0]!
  f.pos = { x, y: 0, z }
  f.vel = { x: 0, y: 0, z: 0 }
  const log: EventKind[] = []
  for (let t = 0; t < 20; t++) step(w, [NO_INPUT])
  return { w, log }
}

function tick(s: { w: World; log: EventKind[] }, i: Partial<Intent>): void {
  step(s.w, [{ ...NO_INPUT, ...i }])
  for (const e of s.w.events) s.log.push(e.kind)
}

const hs = (w: World) => Math.hypot(w.fighters[0]!.vel.x, w.fighters[0]!.vel.z)

describe('aimed Shift', () => {
  it.each(HEROES)('%s: Shift aimed at pitch +0.8 gains height', hero => {
    const s = scene(hero, 0, 12)
    const f = s.w.fighters[0]!
    const pitch = quantPitch(0.8)
    tick(s, { buttons: BTN.SHIFT, pitch })
    let top = f.pos.y
    for (let t = 0; t < 50; t++) {
      tick(s, { pitch })
      top = Math.max(top, f.pos.y)
    }
    expect(top).toBeGreaterThan(1.5)
  })

  it('ember: fire dash aimed down on the ground stays level', () => {
    const s = scene('ember', 0, 12)
    const f = s.w.fighters[0]!
    tick(s, { buttons: BTN.SHIFT, pitch: quantPitch(-0.6) })
    for (let t = 0; t < 10; t++) tick(s, { pitch: quantPitch(-0.6) })
    expect(f.pos.y).toBeGreaterThan(-0.01)
    expect(f.pos.z).toBeLessThan(12 - 10)
  })
})

describe('ice surf over the pit', () => {
  // pit: x -6..6, z -40..-24. x = -4 misses the platforms; x = 1.5 meets one.
  it.each([-4, 0, 1.5, 3])('bridges the pit at x = %s and leaves cleanly', x => {
    const s = scene('tide', x, -14)
    const f = s.w.fighters[0]!
    tick(s, { buttons: BTN.SHIFT, mz: 127 })
    let minY = 0
    let stalled = 0
    for (let t = 0; t < 200; t++) {
      tick(s, { mz: 127 })
      if (f.state === 'icesurf') {
        if (f.pos.z < -24.5 && f.pos.z > -39.5) minY = Math.min(minY, f.pos.y)
        if (f.st > 3 && hs(s.w) < 4) stalled++
      }
    }
    expect(minY).toBeGreaterThan(-0.05) // held at road height over the gap
    expect(stalled).toBeLessThanOrEqual(1) // at most the one tick of the final wall hit; never stuck
    expect(s.log).not.toContain('fall')
    expect(f.state).not.toBe('icesurf')
    expect(f.pos.z).toBeLessThan(-40) // crossed
  })

  it('riding into a wall at an angle rides along it', () => {
    const s = scene('tide', 0, 14)
    const f = s.w.fighters[0]!
    // aim at the wall-run wall (z = 20) at about 45 degrees
    const yaw = quantYaw(Math.PI + Math.PI / 4)
    tick(s, { buttons: BTN.SHIFT, yaw })
    let along = 0
    for (let t = 0; t < 60; t++) {
      tick(s, { yaw })
      if (f.state === 'icesurf' && f.touchWallZ !== 0) along++
    }
    expect(along).toBeGreaterThan(5)
  })
})

describe('Shift feedback', () => {
  it('a Shift press in the last 0.25 s of cooldown fires when the cooldown ends', () => {
    const s = scene('ember', 0, 12)
    const f = s.w.fighters[0]!
    tick(s, { buttons: BTN.SHIFT })
    while (f.shiftCd > tk(0.2)) tick(s, {})
    s.log.length = 0
    tick(s, { buttons: BTN.SHIFT })
    for (let t = 0; t < tk(0.25); t++) tick(s, {})
    expect(s.log).toContain('firedash')
    expect(s.log).not.toContain('shift_denied')
  })

  it('a Shift press early in the cooldown is denied, not buffered', () => {
    const s = scene('ember', 0, 12)
    const f = s.w.fighters[0]!
    tick(s, { buttons: BTN.SHIFT })
    for (let t = 0; t < 20; t++) tick(s, {})
    s.log.length = 0
    tick(s, { buttons: BTN.SHIFT })
    expect(s.log).toContain('shift_denied')
    while (f.shiftCd > 0) tick(s, {})
    for (let t = 0; t < 10; t++) tick(s, {})
    expect(s.log).not.toContain('firedash')
  })

  it.each(['tide', 'boulder', 'gale'] as HeroId[])('%s: Shift does not cancel a running Shift move', hero => {
    const s = scene(hero, 0, 12)
    const f = s.w.fighters[0]!
    tick(s, { buttons: BTN.SHIFT, mz: 127 })
    const state = f.state
    for (let t = 0; t < 4; t++) tick(s, { mz: 127 })
    tick(s, { buttons: BTN.SHIFT, mz: 127 })
    tick(s, { mz: 127 })
    expect(f.state).toBe(state)
    expect(s.log).not.toContain('shift_end')
  })

  it('tide ice surf cooldown is 1.0 s', () => {
    const w = createWorld({ seed: 1, fighters: [{ hero: 'tide' }] })
    expect(w.profiles['tide']!.shift.ice_surf.cooldown).toBe(1)
  })
})

describe('jumps', () => {
  it.each(HEROES)('%s: a 1-tick tap jump reaches at least 1.1 m', hero => {
    const s = scene(hero, 0, 12)
    const f = s.w.fighters[0]!
    tick(s, { buttons: BTN.JUMP })
    let top = 0
    for (let t = 0; t < 60; t++) {
      tick(s, {})
      top = Math.max(top, f.pos.y)
    }
    expect(top).toBeGreaterThanOrEqual(1.1)
  })

  it('boulder: one wall kick from a jump beside a wall reaches at least 4.5 m', () => {
    // wall-run wall face at z = 19.7; stand just in front of it
    const s = scene('boulder', 5, 19.2)
    const f = s.w.fighters[0]!
    const yaw = quantYaw(Math.PI) // look at the wall (+z)
    for (let t = 0; t < 20; t++) tick(s, { buttons: BTN.JUMP, yaw })
    tick(s, { yaw })
    tick(s, { buttons: BTN.JUMP, yaw })
    expect(s.log).toContain('wallkick')
    let top = 0
    for (let t = 0; t < 60; t++) {
      tick(s, { yaw })
      top = Math.max(top, f.pos.y)
    }
    expect(top).toBeGreaterThanOrEqual(4.5)
  })
})
