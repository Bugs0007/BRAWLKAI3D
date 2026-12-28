// Big throws, the knocked-out body, the ragdoll and the fight of two dragons.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { ACT } from '../src/sim/fighter'
import { BTN, NO_INPUT } from '../src/sim/input'
import { deal } from '../src/sim/combat/combat'
import { callDragon } from '../src/sim/abilities/dragon'
import { createWorld, step, type World } from '../src/sim/world'
import { raycast } from '../src/sim/physics/geom'
import { buildRig, BUILDS } from '../src/render/char/rig'
import { Ragdoll } from '../src/render/char/ragdoll'

const duel = (killLimit = 1): World => {
  const w = createWorld({ seed: 3, map: 'sky-temple', killLimit, fighters: [{ hero: 'ember', team: 0, spawn: 0 }, { hero: 'gale', team: 1, spawn: 4 }] })
  for (let i = 0; i < 40; i++) step(w, [NO_INPUT, NO_INPUT])
  const [a, b] = w.fighters as [World['fighters'][0], World['fighters'][0]]
  b.pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z - 1.4 }
  a.facing = 0
  b.invuln = 0
  return w
}
const run = (w: World, n: number, each?: () => void): void => {
  for (let i = 0; i < n; i++) {
    step(w, [NO_INPUT, NO_INPUT])
    each?.()
  }
}

describe('knock-out', () => {
  it('the last hit throws the body far, he stays down, nobody comes back after the match', () => {
    const w = duel()
    const [a, b] = w.fighters as [World['fighters'][0], World['fighters'][0]]
    b.hp = 1
    const from = { ...b.pos }
    deal(w, a, b, 10, 0, -1, 4, 1, 10, 3, false)
    expect(b.act).toBe(ACT.DEAD)
    expect(w.winner).toBe(0)
    let far = 0
    run(w, 400, () => (far = Math.max(far, Math.hypot(b.pos.x - from.x, b.pos.z - from.z))))
    expect(far).toBeGreaterThan(10)
    expect(b.act).toBe(ACT.DEAD)
    if (b.corpse) expect(Math.hypot(b.vel.x, b.vel.z)).toBeLessThan(0.5)
  })
  it('in a running match he comes back healthy after 3 s', () => {
    const w = duel(3)
    const [a, b] = w.fighters as [World['fighters'][0], World['fighters'][0]]
    b.hp = 1
    deal(w, a, b, 10, 0, -1, 4, 1, 10, 3, false)
    run(w, 200)
    expect(b.act).not.toBe(ACT.DEAD)
    expect(b.corpse).toBe(0)
    expect(b.hp).toBe(b.maxHp)
    expect(b.state).not.toBe('launched')
  })
})

it('a melee heavy throws the enemy more than 8 m', () => {
  const w = duel(0)
  const b = w.fighters[1]!
  const from = { ...b.pos }
  let far = 0, thrown = false
  for (let i = 0; i < 150; i++) {
    step(w, [{ ...NO_INPUT, buttons: i < 3 ? BTN.HEAVY : 0 }, NO_INPUT])
    thrown ||= w.events.some(e => e.kind === 'throw')
    far = Math.max(far, Math.hypot(b.pos.x - from.x, b.pos.z - from.z))
  }
  expect(thrown).toBe(true)
  expect(far).toBeGreaterThan(8)
})

describe('dragons', () => {
  const D = { lv: 0, elem: 1, tint: 0xff0000, life: 300, speed: 17, r: 1.5, dmg: 9, tail: 3, kb: 5, up: 4, stun: 0.3, burn: 0, slow: 0, explode: 6, boom: 22, crater: 0 }
  it('two enemy dragons meet, wind around each other and explode together', () => {
    const w = duel(0)
    w.fighters[1]!.pos.z -= 14
    callDragon(w, w.fighters[0]!, D)
    run(w, 50)
    callDragon(w, w.fighters[1]!, { ...D, elem: 4 })
    const seen: number[] = []
    let t = 0
    run(w, 700, () => {
      t++
      for (const e of w.events) if (e.kind === 'dragon' && e.a >= 2 && e.a !== 5) seen.push(e.a, t)
    })
    expect(seen.filter((_, i) => i % 2 === 0)).toEqual([3, 4, 4])
    expect(seen[3]).toBe(seen[5])
    expect(seen[3]! - seen[1]!).toBeGreaterThan(50)
    expect(w.dragons.length).toBe(0)
  })
  it('dragons of one team do not fight', () => {
    const w = createWorld({ seed: 3, map: 'sky-temple', fighters: [{ hero: 'ember', team: 0, spawn: 0 }, { hero: 'gale', team: 0, spawn: 1 }] })
    run(w, 30)
    callDragon(w, w.fighters[0]!, D)
    callDragon(w, w.fighters[1]!, D)
    run(w, 320, () => expect(w.events.some(e => e.kind === 'dragon' && e.a > 2)).toBe(false))
    expect(w.dragons.length).toBe(0)
  })
})

it('ragdoll: bones keep their length, nothing falls through the floor, it comes to rest', () => {
  const w = duel()
  const [a, b] = w.fighters as [World['fighters'][0], World['fighters'][0]]
  const ch = { rig: buildRig(BUILDS.normal) }
  ch.rig.root.position.copy(b.pos as THREE.Vector3)
  ch.rig.root.updateMatrixWorld(true)
  b.hp = 1
  deal(w, a, b, 10, 0, -1, 4, 1, 10, 3, false)
  const rag = new Ragdoll()
  const body = () => ({ x: b.pos.x, y: b.pos.y, z: b.pos.z, vx: b.vel.x, vy: b.vel.y, vz: b.vel.z, grounded: b.grounded })
  expect(rag.start(n => (ch.rig.bones as Record<string, THREE.Object3D>)[n], body(), 1)).toBe(true)
  const ray = (o: THREE.Vector3, d: THREE.Vector3, m: number): number => {
    const t = raycast(w.geo, o, d, m)
    return t < 0 ? m : t
  }
  const len = (i: number, j: number): number => rag.p[i]!.distanceTo(rag.p[j]!)
  const thigh = len(10, 12), arm = len(4, 6)
  let worst = 0, under = 0, away = 0, move = 0
  const last = rag.p.map(q => q.clone())
  for (let i = 0; i < 420; i++) {
    step(w, [NO_INPUT, NO_INPUT])
    rag.update(body(), b.hitstop > 0 ? 0 : 1 / 60, ray)
    worst = Math.max(worst, Math.abs(len(10, 12) - thigh), Math.abs(len(4, 6) - arm))
    away = Math.max(away, Math.hypot(rag.pelvis.x - b.pos.x, rag.pelvis.z - b.pos.z))
    if (b.grounded) for (const q of rag.p) under = Math.max(under, b.pos.y - 0.6 - q.y)
    if (i > 400) rag.p.forEach((q, k) => (move = Math.max(move, q.distanceTo(last[k]!))))
    rag.p.forEach((q, k) => last[k]!.copy(q))
  }
  if (process.env.SHOW) console.log({ worst, under, away, move, y: rag.p.map(q => +(q.y - b.pos.y).toFixed(2)) })
  for (const q of rag.rot.values()) expect(Number.isFinite(q.x + q.w)).toBe(true)
  expect(worst).toBeLessThan(0.09)
  expect(under).toBeLessThanOrEqual(0)
  expect(away).toBeLessThan(1.8)
  expect(move).toBeLessThan(0.02)
  expect(rag.pelvis.y - b.pos.y).toBeLessThan(0.45) // he lies
})

describe('a fighter who is hit looks at the attacker', () => {
  it.each([[4, 1], [6.5, 1.5], [12, 4]])('knockback %s', (kb, up) => {
    const w = duel(0)
    const [a, b] = w.fighters as [World['fighters'][0], World['fighters'][0]]
    b.facing = 0 // his back to the attacker
    deal(w, a, b, 5, 0, -1, kb, up, 30, 3, false)
    let n = 0
    run(w, 40, () => {
      if (b.act !== ACT.STAGGER) return
      n++
      const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z
      expect((-Math.sin(b.facing) * dx - Math.cos(b.facing) * dz) / Math.hypot(dx, dz)).toBeGreaterThan(0.9)
    })
    expect(n).toBeGreaterThan(12)
  })
})
