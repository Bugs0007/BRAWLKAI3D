// Headless movement tests: measured numbers per hero, checked against the tuning.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import type { Fighter } from '../src/sim/fighter'
import { BTN, type Intent } from '../src/sim/input'
import type { EventKind, SimEvent } from '../src/sim/events'
import { HERO_IDS, type HeroId } from '../src/sim/movement/tuning'
import { createWorld, step, type World } from '../src/sim/world'
import { heroDef } from '../src/data/heroes'

const HEROES: HeroId[] = HERO_IDS
const FWD = { mx: 0, mz: 127 }
const mk = (buttons = 0, mx = 0, mz = 0, yaw = 0, pitch = 0): Intent => ({ buttons, mx, mz, yaw, pitch })

type Sc = { w: World; f: Fighter; log: SimEvent[] }
/** Open lane: x = -40, z from 44 down to -44 (nothing there). Heightfield is flat. */
function scene(hero: HeroId, x = -40, z = 40): Sc {
  const w = createWorld({ seed: 1, fighters: [{ hero }] })
  const f = w.fighters[0]!
  f.pos.x = x
  f.pos.y = 0.5
  f.pos.z = z
  f.state = 'air'
  const sc = { w, f, log: [] as SimEvent[] }
  for (let i = 0; i < 40; i++) tick(sc, mk())
  sc.log.length = 0
  return sc
}
function tick(sc: Sc, i: Intent): void {
  step(sc.w, [i])
  for (const e of sc.w.events) sc.log.push(e)
}
const has = (sc: Sc, k: EventKind) => sc.log.some(e => e.kind === k)
const hspd = (f: Fighter) => Math.hypot(f.vel.x, f.vel.z)
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)

function noNaN(f: Fighter): void {
  const bad: string[] = []
  const walk = (o: unknown, p: string) => {
    if (typeof o === 'number') {
      if (!Number.isFinite(o)) bad.push(p)
    } else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, `${p}.${k}`)
  }
  walk(f, 'f')
  expect(bad).toEqual([])
}

/** Jump from standing; optional double jump after `djAt` ticks. Returns apex height above the floor. */
function jumpApex(hero: HeroId, holdTicks: number, djAt = -1): { apex: number; sc: Sc } {
  const sc = scene(hero)
  const y0 = sc.f.pos.y
  let apex = 0
  for (let t = 0; t < 120; t++) {
    let b = 0
    if (t < holdTicks) b |= BTN.JUMP
    if (djAt >= 0 && t >= djAt) b |= BTN.JUMP // released since holdTicks < djAt, so this is a fresh press
    tick(sc, mk(b))
    apex = Math.max(apex, sc.f.pos.y - y0)
    noNaN(sc.f)
  }
  return { apex, sc }
}

function forwardSpeed(hero: HeroId, ticks: number): number {
  const sc = scene(hero)
  for (let t = 0; t < ticks; t++) tick(sc, mk(0, FWD.mx, FWD.mz))
  noNaN(sc.f)
  return hspd(sc.f)
}

/** Sprint 1.5 s, then run `fn` per tick until landed again. Returns takeoff and landing positions. */
function sprintJump(hero: HeroId, jumpFn: (t: number, sc: Sc) => number, mx = FWD.mx, mz = FWD.mz, sprintTicks = 90) {
  const sc = scene(hero)
  for (let t = 0; t < sprintTicks; t++) tick(sc, mk(0, mx, mz))
  sc.log.length = 0
  const from = { x: sc.f.pos.x, z: sc.f.pos.z }
  let left = false
  for (let t = 0; t < 150; t++) {
    tick(sc, mk(jumpFn(t, sc), mx, mz))
    if (!sc.f.grounded) left = true
    else if (left) break
  }
  noNaN(sc.f)
  return { sc, from, to: { x: sc.f.pos.x, z: sc.f.pos.z } }
}

const R: Record<string, Record<string, number | string>> = {}
const rec = (h: string, k: string, v: number | string) => ((R[h] ??= {})[k] = v)

describe.each(HEROES)('movement: %s', hero => {
  const prof = createWorld({ seed: 1, fighters: [{ hero }] }).profiles[hero]!
  const g = prof.gravity
  const base = prof.base

  it('full jump apex matches v^2/2g (5%), tap jump is lower', () => {
    const full = jumpApex(hero, 40).apex
    const tap = jumpApex(hero, 1).apex
    const expected = (base.jump_vel * base.jump_vel) / (2 * g)
    rec(hero, 'jump', +full.toFixed(2))
    rec(hero, 'jumpExpected', +expected.toFixed(2))
    rec(hero, 'tap', +tap.toFixed(2))
    expect(Math.abs(full - expected) / expected).toBeLessThan(0.05)
    expect(tap).toBeGreaterThanOrEqual(1.1) // minimum jump height (Bhagath, Phase 2 review)
    expect(tap).toBeLessThan(full * 0.75)
  })

  it('double jump goes higher than a single jump', () => {
    const single = jumpApex(hero, 40).apex
    // hold 21 ticks (apex of the first jump), release one tick, press again
    const dbl = jumpApex(hero, 21, 22)
    rec(hero, 'double', +dbl.apex.toFixed(2))
    expect(dbl.apex).toBeGreaterThan(single + 0.5)
  })

  it('run speed after 0.4 s, sprint speed after 1.5 s', () => {
    const r = forwardSpeed(hero, 24)
    const s = forwardSpeed(hero, 90)
    rec(hero, 'run', +r.toFixed(2))
    rec(hero, 'sprint', +s.toFixed(2))
    const k = heroDef(hero).stats.speed ?? 1 // hero speed stat (2D speed)
    expect(r).toBeGreaterThan(base.run_speed * k * 0.95)
    expect(r).toBeLessThan(base.run_speed * k * 1.05)
    expect(s).toBeGreaterThan(base.sprint_speed * k * 0.97)
    expect(s).toBeLessThan(base.sprint_speed * k * 1.03)
  })

  it('sprint jump + double jump crosses at least 8 m', () => {
    const { from, to, sc } = sprintJump(hero, t => (t === 0 ? BTN.JUMP : t >= 14 ? BTN.JUMP : 0))
    const d = dist(from, to)
    rec(hero, 'gap', +d.toFixed(1))
    expect(has(sc, 'jump2')).toBe(true)
    expect(d).toBeGreaterThanOrEqual(8)
  })

  it('crosses 60 m of open floor in under 7 s', () => {
    const sc = scene(hero, -40, 44)
    const z0 = sc.f.pos.z
    let t = 0
    while (z0 - sc.f.pos.z < 60 && t < 60 * 20) {
      tick(sc, mk(0, FWD.mx, FWD.mz))
      t++
    }
    const secs = t / 60
    rec(hero, 't60', +secs.toFixed(2))
    noNaN(sc.f)
    expect(z0 - sc.f.pos.z).toBeGreaterThanOrEqual(60)
    expect(secs).toBeLessThan(7)
  })

  it('is deterministic: same scenario twice gives the same bits', () => {
    const run = () => {
      const sc = scene(hero)
      for (let t = 0; t < 200; t++) tick(sc, mk(t % 50 < 3 ? BTN.JUMP : 0, t % 7 < 4 ? 127 : -60, 127, (t * 311) & 0xffff))
      return [sc.f.pos.x, sc.f.pos.y, sc.f.pos.z, sc.f.vel.x, sc.f.vel.y, sc.f.vel.z].map(v => {
        const b = new DataView(new ArrayBuffer(8))
        b.setFloat64(0, v)
        return b.getBigUint64(0).toString(16)
      })
    }
    expect(run()).toEqual(run())
  })
})

describe('ember fire dash', () => {
  it('covers 11.5 m +- 0.3 on flat ground', () => {
    const sc = scene('ember')
    tick(sc, mk(0, 0, 0)) // idle
    sc.log.length = 0
    let start: SimEvent | undefined
    let end: SimEvent | undefined
    for (let t = 0; t < 60 && !end; t++) {
      tick(sc, mk(t === 0 ? BTN.SHIFT : 0, 0, 0, 0, 0))
      start ??= sc.log.find(e => e.kind === 'firedash')
      end = sc.log.find(e => e.kind === 'firedash_end')
    }
    expect(start).toBeDefined()
    expect(end).toBeDefined()
    // the start event is emitted after the first tick of the dash moved nothing yet (position before move)
    const d = dist(start!, end!)
    rec('ember', 'firedash', +d.toFixed(2))
    noNaN(sc.f)
    expect(Math.abs(d - 11.5)).toBeLessThanOrEqual(0.3)
  })
})

describe('boulder earth leap', () => {
  it('sprint then jump fires a leap and flies more than 12 m', () => {
    const { sc, from, to } = sprintJump('boulder', t => (t === 0 ? BTN.JUMP : BTN.JUMP))
    const d = dist(from, to)
    rec('boulder', 'leap', +d.toFixed(1))
    expect(has(sc, 'leap')).toBe(true)
    expect(d).toBeGreaterThan(12)
  })
})

describe('gale air side flip', () => {
  it('sideways jump fires a sideflip and moves mostly sideways', () => {
    const sc = scene('gale')
    const from = { x: sc.f.pos.x, z: sc.f.pos.z }
    let left = false
    for (let t = 0; t < 120; t++) {
      tick(sc, mk(t === 0 ? BTN.JUMP : 0, 127, 0))
      if (!sc.f.grounded) left = true
      else if (left) break
    }
    const dx = Math.abs(sc.f.pos.x - from.x)
    const dz = Math.abs(sc.f.pos.z - from.z)
    rec('gale', 'sideflip', +Math.hypot(dx, dz).toFixed(1))
    noNaN(sc.f)
    expect(has(sc, 'sideflip')).toBe(true)
    expect(dx).toBeGreaterThan(dz * 3)
  })
})

describe('walls', () => {
  // wall-run wall at z = 20 (x -10..20); approach from z > 20 so the wall is ahead (-z)
  it.each(HEROES)('%s wall run: angled approach and jump fires wallrun', hero => {
    const sc = scene(hero, 17, 31)
    // yaw 1/6 turn: forward = (-0.87, -0.5), 60 deg off the wall normal
    const yaw = 65536 / 6
    let ran = false
    for (let t = 0; t < 200 && !ran; t++) {
      // jump when 2.2 m from the wall
      const nearWall = sc.f.pos.z < 20.3 + 2.2
      tick(sc, mk(nearWall ? BTN.JUMP : 0, 0, 127, yaw))
      ran = has(sc, 'wallrun')
    }
    noNaN(sc.f)
    expect(ran).toBe(true)
  })

  it('wall walk: running into a tall wall stands the fighter on it; forward climbs; the wall normal is the new up', () => {
    const sc = scene('ember', 5, 34)
    let onWall = false
    let maxY = 0
    for (let t = 0; t < 150; t++) {
      tick(sc, mk(0, 0, 127, 0)) // yaw 0: look down -z, into the wall at z = 20
      if (sc.f.state === 'wallrun') onWall = true
      maxY = Math.max(maxY, sc.f.pos.y)
    }
    noNaN(sc.f)
    expect(onWall).toBe(true)
    expect(maxY).toBeGreaterThan(3)
    expect(Math.abs(sc.f.wnz)).toBeGreaterThan(0.9)
  })

  it('wall walk: an attack press steps off the wall', () => {
    const sc = scene('ember', 5, 34)
    for (let t = 0; t < 150 && sc.f.state !== 'wallrun'; t++) tick(sc, mk(0, 0, 127, 0))
    expect(sc.f.state).toBe('wallrun')
    tick(sc, mk(BTN.LIGHT, 0, 127, 0))
    expect(sc.f.state).not.toBe('wallrun')
  })

  it.each(HEROES)('%s wall kick in the corridor fires wallkick', hero => {
    // corridor inner faces at x = -20.5 and -17; centre -18.75
    const sc = scene(hero, -18.75, 8)
    let kicked = false
    let y = 0
    let kickY = 0
    for (let t = 0; t < 240 && (!kicked || t < 240); t++) {
      if (kicked && t > 120 + 60) break
      // jump, then drift right and tap jump every 3rd tick (press edges)
      const press = t === 0 || (t > 6 && t % 3 === 0)
      tick(sc, mk(press ? BTN.JUMP : 0, 127, 0))
      y = Math.max(y, sc.f.pos.y)
      if (!kicked && has(sc, 'wallkick')) {
        kicked = true
        kickY = sc.f.pos.y
        y = kickY
        sc.log.length = 0
      }
    }
    rec(hero, 'kickY', +y.toFixed(2))
    // the kick launches upward (wall_kick_up), so the peak after it is clearly above the kick point
    expect(y - kickY).toBeGreaterThan(1.5)
    noNaN(sc.f)
    expect(kicked).toBe(true)
  })
})

afterAll(() => {
  const cols: [string, string][] = [
    ['jump', 'jump apex m'],
    ['jumpExpected', 'v2/2g'],
    ['tap', 'tap apex'],
    ['double', 'double apex'],
    ['run', 'run m/s'],
    ['sprint', 'sprint m/s'],
    ['firedash', 'fire dash m'],
    ['leap', 'leap m'],
    ['sideflip', 'sideflip m'],
    ['gap', 'sprint+dj gap m'],
    ['t60', '60 m time s'],
    ['kickY', 'kick max y'],
  ]
  const lines = ['# Movement numbers (measured by tests/movement.test.ts)', '', `| hero | ${cols.map(c => c[1]).join(' | ')} |`, `|${'---|'.repeat(cols.length + 1)}`]
  for (const h of HEROES) lines.push(`| ${h} | ${cols.map(c => R[h]?.[c[0]] ?? '-').join(' | ')} |`)
  const dir = join(__dirname, '..', 'test-results')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'movement-numbers.md'), lines.join('\n') + '\n')
  console.log(lines.join('\n'))
})
