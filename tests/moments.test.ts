// The moments that a viewer must see: a fighter is knocked out and dissolves, he comes back, he is thrown to another island. In a
// match (KeyCam), in WATCH (director) and in a replay (script): slow, near, and in the picture. The flight is seen by his own eyes.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { KeyCam } from '../src/render/keycam'
import { FADE, fadePace, FORM, formPace, LifePace } from '../src/render/lifepace'
import { SKY } from '../src/sim/combat/crit'
import { createWorld, step, type WorldSetup } from '../src/sim/world'
import { watch } from './helpers/watch'

const duel = (seed: number, crit = 0.2): WorldSetup => ({ killLimit: 3, crit, seed, map: 'sky-temple', fighters: [{ hero: 'ember', bot: 90, team: 0, spawn: 0 }, { hero: 'boulder', bot: 90, team: 1, spawn: 4 }] })
const v = new THREE.Vector3(), c = new THREE.Vector3()

it('time slows down while the body dissolves and while it forms, and is normal before and after', () => {
  for (const [f, a, b, end] of [[(t: number) => fadePace(t, false), FADE.from + 5, 80, 110], [(t: number) => fadePace(t, true), 100, 140, 180], [formPace, FORM.from, FORM.to, 110]] as const) {
    expect(f(0)).toBe(1)
    expect(f(end)).toBe(1)
    for (let t = a; t <= b; t++) expect(f(t)).toBeLessThan(0.45)
  }
})

describe.each([['WATCH', false], ['REPLAY', true]] as const)('%s', (_n, replay) => {
  it('shows every knock-out and every return, slow and near, and an island flight through his eyes', async () => {
    type M = { kind: string; f: number; n: number; seen: number; slow: number; eyes: number; big: number }
    const all: M[] = [], life = new LifePace(), fly = new Map<number, M>(), now = new Map<number, M>()
    let last = -1
    for (const seed of [9, 14, 6]) {
      last = -1
      now.clear()
      fly.clear()
      life.onEvents([], createWorld(duel(seed)))
      await watch(duel(seed, 0.6), 110, replay, ({ w, cam, eyes, time, at }) => {
        if (w.tick !== last) life.onEvents(w.events, w)
        last = w.tick
        for (const f of w.fighters) {
          if (f.clone) continue
          const l = life.of(w, f), on = l && (l.kind === 'fade' ? (l.last ? l.t > 100 && l.t < 140 : l.t > FADE.from + 6 && l.t < 80) : l.t > FORM.from && l.t < FORM.to)
          let m = now.get(f.id)
          if (!on) now.delete(f.id)
          else {
            if (!m) {
              now.set(f.id, (m = { kind: l.kind + (l.last ? '!' : ''), f: f.id, n: 0, seen: 0, slow: 0, eyes: 0, big: 0 }))
              all.push(m)
            }
            at(f.id, v).y += 1
            const far = v.distanceTo(cam.position)
            v.project(cam)
            m.n++
            m.big += 1.8 / (far * 2 * Math.tan((cam.fov * Math.PI) / 360))
            if (Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1 && 1.8 / (far * 2 * Math.tan((cam.fov * Math.PI) / 360)) > 0.09) m.seen++
            if (time < 0.5) m.slow++
          }
          let g = fly.get(f.id)
          if (f.crit !== SKY || w.winner >= 0) fly.delete(f.id)
          else {
            if (!g) {
              fly.set(f.id, (g = { kind: 'sky', f: f.id, n: 0, seen: 0, slow: 0, eyes: 0, big: 0 }))
              all.push(g)
            }
            g.n++
            // the lens is in his head, not only on its way to it
            if (eyes === f.id && at(f.id, c).setY(c.y + 1.5).distanceTo(cam.position) < 1) g.eyes++
          }
        }
      })
    }
    const say = all.map(m => `${m.kind} ${m.f} n${m.n} seen ${(m.seen / m.n).toFixed(2)} slow ${(m.slow / m.n).toFixed(2)} eyes ${(m.eyes / m.n).toFixed(2)} big ${(m.big / m.n).toFixed(2)}`)
    if (process.env.SAY) process.stderr.write(say.map(q => `@ ${q}\n`).join(''))
    const of = (k: string): M[] => all.filter(m => m.kind.startsWith(k) && m.n > 20)
    const mean = (l: M[], q: 'seen' | 'slow' | 'eyes' | 'big'): number => l.reduce((a, m) => a + m[q] / m.n, 0) / l.length
    expect(of('fade').length).toBeGreaterThan(1)
    expect(of('form').length).toBeGreaterThan(1)
    expect(of('sky').length).toBeGreaterThan(0)
    expect(mean(of('fade'), 'seen'), say.join('\n')).toBeGreaterThan(0.8)
    expect(mean(of('fade'), 'big')).toBeGreaterThan(0.19)
    expect(mean(of('form'), 'seen'), say.join('\n')).toBeGreaterThan(0.6) // an island flight of the other one can take the camera
    expect(mean(of('fade'), 'slow')).toBeGreaterThan(0.8)
    expect(mean(of('form'), 'slow')).toBeGreaterThan(0.8)
    expect(mean(of('sky'), 'eyes'), say.join('\n')).toBeGreaterThan(0.6)
  }, 240000)
})

it('in a match the camera goes to the enemy who dissolves and returns, and comes back to the player', () => {
  const w = createWorld(duel(4)), life = new LifePace(), key = new KeyCam(), cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 800)
  const at = (i: number, o: THREE.Vector3): THREE.Vector3 => o.set(w.fighters[i]!.pos.x, w.fighters[i]!.pos.y, w.fighters[i]!.pos.z)
  let full = 0, back = 0, saw = 0, frames = 0, acc = 0
  for (let k = 0; k < 60 * 130 && w.winner < 0; k++) {
    for (acc += life.pace(w, w.fighters[key.who]); acc >= 1; acc--) {
      step(w, [])
      life.onEvents(w.events, w)
    }
    at(0, v)
    cam.position.set(v.x, v.y + 3, v.z + 6)
    cam.lookAt(v)
    cam.fov = 60
    const was = key.weight
    key.update(w, life, true, at, 1 / 60, cam, () => 1, (_o, _d, m) => m, () => -99)
    cam.updateMatrixWorld()
    if (key.weight === 1) {
      if (was < 1) full++
      frames++
      at(key.who, v).y += 1
      v.project(cam)
      if (Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 && v.z < 1) saw++
    }
    if (was > 0 && key.weight === 0) back++
  }
  expect(full).toBeGreaterThan(1)
  // a knock-out and the way back can be one visit of the camera
  expect(back).toBeGreaterThanOrEqual(Math.floor(full / 2) - 1)
  expect(saw / frames).toBeGreaterThan(0.97)
}, 60000)
