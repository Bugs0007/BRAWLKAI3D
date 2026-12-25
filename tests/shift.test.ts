// Shift moves: only Ember, Tide, Boulder and Gale have element moves. Every anime hero has its own move,
// at least as good as the element move it replaced (speed, range, cooldown).
import { describe, expect, it } from 'vitest'
import { HERO_DEFS } from '../src/data/heroes'
import { BTN, type Intent } from '../src/sim/input'
import { HERO_IDS } from '../src/sim/movement/tuning'
import { baseTuning } from '../src/sim/movement/tuning'
import { createWorld, step, type World } from '../src/sim/world'
import { shiftName } from '../src/render/hud'

const ELEMENT_HEROES = ['ember', 'tide', 'boulder', 'gale']
/** lightning and shadow step instead of riding their element */
const STEP_HEROES = ['volt', 'umbra']
const ANIME = HERO_IDS.filter(h => !ELEMENT_HEROES.includes(h) && !STEP_HEROES.includes(h))
// element each anime hero had before 2026-12-04, for the "at least as good" checks
const OLD: Record<string, 'fire' | 'earth' | 'water' | 'air'> = {
  ash: 'fire', asta: 'earth', byakuya: 'air', goku: 'air', ichigo: 'air', jiren: 'earth', law: 'air', luffy: 'earth', naruto: 'air', rukia: 'water', sanji: 'fire', sasuke: 'air', vegeta: 'air', yami: 'earth', yuno: 'air', zoro: 'air',
}
const OLD_CD = (e: string): number => (e === 'fire' ? 1.2 : e === 'earth' ? 2 : e === 'water' ? 1 : 1.8)
const mk = (buttons = 0, mz = 0, pitch = 0): Intent => ({ buttons, mx: 0, mz, yaw: 0, pitch })

function scene(hero: string, foe?: string): World {
  const w = createWorld({ seed: 1, fighters: foe ? [{ hero }, { hero: foe, team: 1 }] : [{ hero }] })
  const f = w.fighters[0]!
  f.pos = { x: -40, y: 0.5, z: 40 }
  f.state = 'air'
  const idle = (): Intent[] => w.fighters.map(() => mk())
  for (let i = 0; i < 40; i++) step(w, idle())
  return w
}

describe('shift data', () => {
  it('element heroes keep element moves, anime heroes do not', () => {
    for (const id of HERO_IDS) {
      const k = HERO_DEFS[id]!.shift.kind
      expect(k === 'element', id).toBe(ELEMENT_HEROES.includes(id))
    }
    expect(ANIME.length).toBe(16)
  })
  it.each(ANIME)('%s: own move name and a cooldown not above the old element move', id => {
    const d = HERO_DEFS[id]!.shift
    expect(d.kind).not.toBe('element')
    if (d.kind === 'element') return
    expect(d.name.length).toBeGreaterThan(3)
    expect(d.cooldown).toBeLessThanOrEqual(OLD_CD(OLD[id]!))
    expect(shiftName(id)).toBe(d.name)
  })
})

describe('anime Shift moves', () => {
  it('no anime hero ever enters airball, icesurf, earthride or firedash', () => {
    for (const id of ANIME) {
      const w = scene(id)
      const seen = new Set<string>()
      for (let t = 0; t < 600; t++) {
        const buttons = (t % 40 === 0 ? BTN.SHIFT : 0) | (t % 53 < 6 ? BTN.JUMP : 0)
        step(w, [{ buttons, mx: 0, mz: 127, yaw: (t * 300) & 0xffff, pitch: ((t * 37) % 8000) - 4000 }])
        seen.add(w.fighters[0]!.state)
      }
      for (const s of ['airball', 'icesurf', 'earthride', 'firedash']) expect(seen.has(s), `${id} ${s}`).toBe(false)
    }
  })

  it.each(ANIME)('%s: Shift starts its own move and is at least as fast and far as the old one', id => {
    const d = HERO_DEFS[id]!.shift
    if (d.kind === 'element') return
    const w = scene(id)
    const f = w.fighters[0]!
    const want = d.kind === 'dash' ? 'rush' : d.kind === 'blink' ? 'blinkstep' : 'skyflight'
    const x0 = f.pos.x
    const z0 = f.pos.z
    step(w, [mk(BTN.SHIFT, 0, 0)])
    expect(f.state).toBe(want)
    let far = 0
    let top = 0
    for (let t = 0; t < 200; t++) {
      step(w, [mk(0, 0, 0)])
      far = Math.max(far, Math.hypot(f.pos.x - x0, f.pos.z - z0))
      top = Math.max(top, Math.hypot(f.vel.x, f.vel.z))
      if (f.state !== want) break
    }
    if (d.kind === 'blink') expect(far).toBeGreaterThan(11.5 - 0.5) // fire dash 11.5 m
    if (d.kind === 'dash') expect(top).toBeGreaterThanOrEqual(16) // earth ride 16 m/s
    if (d.kind === 'flight') expect(top).toBeGreaterThan(12) // air ball launch 12 m/s
    expect(f.shiftCd).toBeLessThanOrEqual(Math.round(OLD_CD(OLD[id]!) * 60))
  })

  it('flight is a toggle: Shift again ends it and the cooldown then starts', () => {
    const w = scene('sanji')
    const f = w.fighters[0]!
    step(w, [mk(BTN.SHIFT)])
    for (let t = 0; t < 20; t++) step(w, [mk(0, 0, 3000)])
    expect(f.state).toBe('skyflight')
    expect(f.vel.y).toBeGreaterThan(2)
    step(w, [mk(BTN.SHIFT)])
    expect(f.state).not.toBe('skyflight')
    expect(f.shiftCd).toBeGreaterThan(0)
  })

  it('flight ends by itself at the time limit', () => {
    const w = scene('goku')
    const f = w.fighters[0]!
    step(w, [mk(BTN.SHIFT)])
    for (let t = 0; t < 200; t++) step(w, [mk(0)])
    expect(f.state).not.toBe('skyflight')
  })

  it('rush hits a foe in the way once', () => {
    const w = scene('zoro', 'ichigo')
    const f = w.fighters[0]!
    const foe = w.fighters[1]!
    foe.pos = { x: f.pos.x, y: f.pos.y, z: f.pos.z - 6 }
    foe.vel = { x: 0, y: 0, z: 0 }
    const hp0 = foe.hp
    step(w, [mk(BTN.SHIFT), mk()])
    let hits = 0
    for (let t = 0; t < 60; t++) {
      step(w, [mk(), mk()])
      hits += w.events.filter(e => e.kind === 'rush_hit').length
    }
    expect(hits).toBe(1)
    expect(foe.hp).toBeLessThan(hp0)
  })

  it('tuning keeps the element Shift numbers', () => {
    expect(baseTuning().shift.fire_dash.length).toBe(11.5)
  })
})
