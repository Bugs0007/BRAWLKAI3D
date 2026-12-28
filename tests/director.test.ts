// The film camera of the watch mode: it sees the fight, moves smoothly between cuts, and never goes under the floor.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Director } from '../src/render/director'
import { inScene } from '../src/sim/combat/finale'
import { ACT } from '../src/sim/fighter'
import { NO_INPUT } from '../src/sim/input'
import { raycast, terrainAt } from '../src/sim/physics/geom'
import { createWorld, step } from '../src/sim/world'

function film(a: string, b: string, seed: number, sec: number) {
  const w = createWorld({ seed, map: 'sky-temple', killLimit: 0, crit: 0.2, fighters: [{ hero: a, bot: 80, team: 0, spawn: 0 }, { hero: b, bot: 80, team: 1, spawn: 4 }] } as never)
  let r = seed * 7919
  const d = new Director(() => (r = (r * 16807) % 2147483647) / 2147483647)
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 500)
  const clear = (o: THREE.Vector3, dir: THREE.Vector3, max: number): number => {
    const t = raycast(w.geo, o, dir, max)
    return t < 0 ? max : t
  }
  const ground = (x: number, z: number): number => terrainAt(w.geo.hf, x, z)?.h ?? -40
  const at = (i: number, out: THREE.Vector3): THREE.Vector3 => out.copy(w.fighters[i]!.pos as THREE.Vector3)
  const s = { n: 0, lead: 0, both: 0, clearLead: 0, jump: 0, under: 0, nan: 0, slow: 0, eyes: 0, looks: 0, dead: 0, kinds: {} as Record<string, number>, miss: {} as Record<string, number>, cuts: 0, sec }
  const last = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3()
  let sceneCuts = 0, scene = 0, all = 0
  let cuts = 0, acc = 0, was = false
  for (let k = 0; k < sec * 60; k++) {
    for (acc += d.time; acc >= 1; acc--) {
      step(w, [NO_INPUT, NO_INPUT])
      d.onEvents(w.events, w)
    }
    d.update(w, at, 1 / 60, cam, clear, ground)
    // the scene of a super has its own camera (render/finale/stage.ts)
    if (w.fighters.some(inScene)) {
      sceneCuts += d.cuts - all
      scene++
      all = d.cuts
      cuts = -1
      continue
    }
    all = d.cuts
    // first person: pov.ts holds the camera
    if (d.pov) {
      s.eyes++
      if (w.fighters[d.who]!.act === ACT.DEAD) s.dead++
      s.looks += was ? 0 : 1
      was = true
      cuts = -1
      continue
    }
    was = false
    s.n++
    const on = (i: number): boolean => {
      v.copy(w.fighters[i]!.pos as THREE.Vector3)
      v.y += 1.1
      v.project(cam)
      return Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1
    }
    const lead = on(d.shot.a), other = on(d.shot.b)
    if (lead || d.shot.kind === 'duel' || (other && d.shot.kind === 'calm')) s.lead++ // the calm camera follows the one who flies
    else s.miss[d.shot.kind + (d.shot.t < 0.3 ? '0' : '')] = (s.miss[d.shot.kind + (d.shot.t < 0.3 ? '0' : '')] ?? 0) + 1
    if (lead && other) s.both++
    q.copy(w.fighters[d.shot.a]!.pos as THREE.Vector3)
    q.y += 1.1
    v.copy(cam.position).sub(q)
    const l = v.length()
    if (clear(q, v.divideScalar(l || 1), l) >= l - 0.4) s.clearLead++
    if (!Number.isFinite(cam.position.x + cam.quaternion.w + cam.fov)) s.nan++
    if (cam.position.y < ground(cam.position.x, cam.position.z)) s.under++
    if (d.cuts === cuts && !d.snap && s.n > 1) // the crew cuts to another place, it does not travel
      s.jump = Math.max(s.jump, cam.position.distanceTo(last))
    cuts = d.cuts
    last.copy(cam.position)
    if (d.time < 0.6) s.slow++
    s.kinds[d.shot.kind] = (s.kinds[d.shot.kind] ?? 0) + 1
  }
  s.cuts = d.cuts - sceneCuts
  s.sec = sec - scene / 60
  return s
}

describe('director', () => {
  it.each([['ember', 'tide', 2], ['gale', 'boulder', 7], ['ember', 'gale', 9]] as const)('%s against %s', (a, b, seed) => {
    const s = film(a, b, seed, 90)
    if (process.env.SHOW) console.log(a, b, JSON.stringify({ lead: s.lead / s.n, both: s.both / s.n, clear: s.clearLead / s.n, jump: s.jump, under: s.under, slow: s.slow / s.n, cutEvery: s.sec / s.cuts, eyes: s.eyes / (s.n + s.eyes), looks: s.looks, kinds: s.kinds, miss: s.miss }))
    // most of the film is the calm camera; looks through their eyes are short and rare
    expect((s.kinds.calm ?? 0) / s.n).toBeGreaterThan(0.45)
    expect(s.eyes / (s.n + s.eyes)).toBeLessThan(0.25)
    if (s.looks) expect(s.eyes / 60 / s.looks).toBeLessThan(6.5)
    expect(s.dead).toBe(0)
    expect(s.nan).toBe(0)
    expect(s.under).toBe(0)
    expect(s.lead / s.n).toBeGreaterThan(0.8) // the raw shot. What the viewer sees: watch.test.ts
    expect(s.both / s.n).toBeGreaterThan(0.5) // big throws take them far apart, and a knocked-out one goes away
    expect(s.clearLead / s.n).toBeGreaterThan(0.85)
    expect(s.jump).toBeLessThan(3) // the raw place, before the stabilizer
    expect(s.sec / s.cuts).toBeGreaterThan(2.4) // every cut counts: the calm pictures and the big moments between them
    expect(Object.keys(s.kinds).length).toBeGreaterThan(3)
  }, 120000)
})

it('the end: the knock-out first, then a turn around the winner', () => {
  const w = createWorld({ seed: 4, map: 'sky-temple', killLimit: 1, fighters: [{ hero: 'ember', bot: 90, team: 0, spawn: 0 }, { hero: 'tide', bot: 90, team: 1, spawn: 4 }] } as never)
  const d = new Director(() => 0.4)
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 500)
  const at = (i: number, out: THREE.Vector3): THREE.Vector3 => out.copy(w.fighters[i]!.pos as THREE.Vector3)
  const seen: string[] = []
  let left = 640
  for (let k = 0; k < 60 * 400 && left > 0; k++) {
    if (w.winner < 0 || left > 490) step(w, [NO_INPUT, NO_INPUT])
    else w.events.length = 0
    d.onEvents(w.events, w)
    d.update(w, at, 1 / 60, cam, (_o, _d, m) => m, () => -40)
    if (w.winner >= 0) {
      left--
      if (seen.at(-1) !== d.shot.kind) seen.push(d.shot.kind)
    }
  }
  expect(seen.slice(-2)).toEqual(['ko', 'winner']) // a transformation may still run in the first moment
  expect(w.fighters[d.shot.a]!.team).toBe(w.winner)
}, 120000)
