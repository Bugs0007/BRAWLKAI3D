// The wishes of 28 December: hold the left button to grab, Shift makes the flight faster, no fire and no marks on a floor that is not
// there, no stand pose in the air, broken parts are closed bodies, and every ability throws the debris.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { AT, NP, type Params } from '../src/render/char/actor-rig'
import { airCast, castPose, STANCE } from '../src/render/char/actor-poses'
import { solidParts } from '../src/render/world/arch-solid'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { addFire } from '../src/sim/level/living'
import { gustsOf, pushOf } from '../src/sim/physics/gust'
import { createWorld, step, type World } from '../src/sim/world'

const mk = (gap = 1.6, bot = 0): World => {
  const w = createWorld({ seed: 2, map: 'dev-yard', crit: 0, killLimit: 0, fighters: [{ hero: 'ember', team: 0, bot }, { hero: 'tide', team: 1 }] } as never)
  for (let k = 0; k < 90; k++) step(w, [NO_INPUT, NO_INPUT])
  const [f, t] = w.fighters
  f!.pos = { x: 0, y: f!.pos.y, z: 30 }
  t!.pos = { x: 0, y: f!.pos.y, z: 30 - gap }
  f!.facing = 0
  for (let k = 0; k < 6; k++) step(w, [NO_INPUT, NO_INPUT])
  return w
}

describe('hold the left button', () => {
  it('hits first, then grabs, and beats him while the button stays down', () => {
    const w = mk(), seen: string[] = []
    let first = -1, grab = -1
    for (let k = 0; k < 70; k++) {
      step(w, [{ ...NO_INPUT, buttons: BTN.LIGHT }, NO_INPUT])
      for (const e of w.events) {
        seen.push(e.kind)
        if (e.kind === 'hitfx' && first < 0) first = k
        if (e.kind === 'grab' && e.a === 1 && grab < 0) grab = k
      }
    }
    expect(first).toBeGreaterThan(0)
    expect(grab).toBeGreaterThan(first)
    expect(grab).toBeLessThan(40)
    expect(seen.filter(k => k === 'grabhit').length).toBeGreaterThan(0)
  })
  it('short clicks never grab', () => {
    const w = mk()
    for (let k = 0; k < 90; k++) {
      step(w, [{ ...NO_INPUT, buttons: k % 10 < 5 ? BTN.LIGHT : 0 }, NO_INPUT])
      expect(w.fighters[0]!.act).not.toBe(ACT.GRAB)
    }
  })
})

describe('Shift in the flight', () => {
  const fly = (buttons: number, pitch = 0): World => {
    const w = mk(9), f = w.fighters[0]!
    Object.assign(f, { state: 'air', grounded: false, fly: 1, bT: 9999, bFly: true, form: 0 })
    f.pos.y += 25
    const i: Intent = { ...NO_INPUT, mz: 127, buttons, pitch: Math.round(pitch) }
    for (let k = 0; k < 40; k++) {
      step(w, [i, NO_INPUT])
      if (!f.fly) f.fly = 1
    }
    return w
  }
  it('is much faster than the plain flight', () => {
    const a = fly(0).fighters[0]!, b = fly(BTN.SHIFT).fighters[0]!
    const sp = (f: typeof a): number => Math.hypot(f.vel.x, f.vel.z)
    expect(sp(a)).toBeGreaterThan(4)
    expect(sp(b)).toBeGreaterThan(sp(a) * 1.6)
    expect(b.state).toBe('air')
  })
})

describe('nothing stands on air', () => {
  it('fire burns on a floor only', () => {
    const w = mk(), n = w.living.fires.length
    addFire(w, 0, 30, 30, 3)
    expect(w.living.fires.length).toBe(n)
    addFire(w, 0, w.fighters[0]!.pos.y + 0.2, 30, 3)
    expect(w.living.fires.length).toBe(n + 1)
  })
  it.each(['ember', 'tide', 'gale', 'boulder', 'volt', 'umbra'] as const)('%s: no skill keeps the stand in the air', hero => {
    const o: Params = new Float64Array(NP)
    for (let slot = 0; slot < 8; slot++) for (const [phase, t] of [['wind', 0.5], ['wind', 1], ['act', 0.1], ['act', 0.5]] as const) {
      castPose(o, hero, slot, phase, t, STANCE[hero], 1)
      airCast(o, 1, phase === 'wind' ? t : -1, t, 1)
      // both feet belong to the body, not to a floor, and they are not at one height
      expect(Math.min(o[AT.ar]!, o[AT.al]!), `${slot} ${phase}`).toBeGreaterThan(0.7)
      // no deep squat over nothing
      expect(o[AT.p + 1]!, `${slot} ${phase}`).toBeGreaterThan(-0.25)
    }
  })
})

describe('broken parts are bodies', () => {
  const edges = (g: THREE.BufferGeometry): number => {
    const P = g.getAttribute('position'), I = g.getIndex()!, n = new Map<string, number>()
    const at = (i: number): string => [P.getX(i), P.getY(i), P.getZ(i)].map(v => Math.round(v * 20000)).join()
    for (let t = 0; t < I.count; t += 3) for (let k = 0; k < 3; k++) {
      const a = at(I.getX(t + k)), b = at(I.getX(t + ((k + 1) % 3)))
      if (a === b) continue
      const key = a < b ? a + '/' + b : b + '/' + a
      n.set(key, (n.get(key) ?? 0) + 1)
    }
    return [...n.values()].filter(q => q % 2 === 1).length
  }
  const volume = (g: THREE.BufferGeometry): number => {
    const P = g.getAttribute('position'), I = g.getIndex()!, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    let v = 0
    for (let t = 0; t < I.count; t += 3) v += a.fromBufferAttribute(P, I.getX(t)).dot(b.fromBufferAttribute(P, I.getX(t + 1)).cross(c.fromBufferAttribute(P, I.getX(t + 2)))) / 6
    return v
  }
  it('a sheet gets a back and a rim', () => {
    const s = solidParts(new THREE.PlaneGeometry(2, 1.4), 2, () => false)
    expect(edges(s.g)).toBe(0)
    expect(volume(s.g)).toBeGreaterThan(0.05)
  })
  it('an open pipe gets ends', () => {
    const s = solidParts(new THREE.CylinderGeometry(0.3, 0.3, 2, 12, 1, true), 2, () => false)
    expect(edges(s.g)).toBe(0)
    expect(volume(s.g)).toBeGreaterThan(0.35)
  })
  it('a wall and a column that are cut: every piece is closed, and together they are as big as before', () => {
    for (const g of [new THREE.BoxGeometry(6, 4, 0.4), new THREE.CylinderGeometry(0.4, 0.4, 7, 14)]) {
      const s = solidParts(g, 1.7, () => true)
      expect(s.parts).toBeGreaterThan(3)
      expect(edges(s.g)).toBe(0)
      expect(Math.abs(volume(s.g) / volume(g) - 1)).toBeLessThan(0.05)
    }
  })
})

describe('the force of the abilities', () => {
  it('a beam throws what lies in its way, along the beam and up', () => {
    const w = mk(9), f = w.fighters[0]!
    Object.assign(f, { cdx: 0, cdy: 0, cdz: -1 })
    w.events.length = 0
    w.events.push({ kind: 'beam', f: 0, x: 0, y: f.pos.y + 1, z: 30, a: 12 })
    const v = { x: 0, y: 0, z: 0 }, l = gustsOf(w)
    expect(l.some(g => pushOf(g, 0.4, f.pos.y + 0.2, 22, 0.3, v))).toBe(true)
    expect(v.z).toBeLessThan(-2)
    expect(v.y).toBeGreaterThan(1)
    expect(l.some(g => pushOf(g, 9, f.pos.y, 22, 0.3, v))).toBe(false)
  })
})
