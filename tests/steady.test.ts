// The stabilizer of the film camera and the beat of the pictures.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { Beat } from '../src/render/clock'
import { Steady, Recoil } from '../src/render/steady'
import { watch } from './helpers/watch'

const floor = (): number => -50
it('a fighter who runs, stops dead in a hit and flies away: he stays in the frame, and the lens never jerks', () => {
  const s = new Steady(), cam = new THREE.PerspectiveCamera(45, 16 / 9), him = new THREE.Vector3(0, 1, 0)
  const f = new THREE.Vector3(), was = new THREE.Vector3(), turn = new THREE.Vector3(), last = new THREE.Vector3(), q = new THREE.Vector3()
  let worst = 0, out = 0
  for (let k = 0; k < 360; k++) {
    const v = k < 120 ? 9 : k < 150 ? 0 : k < 210 ? 28 : 0
    him.x += v / 60
    cam.position.set(him.x, 4, 11)
    cam.lookAt(him)
    cam.fov = 45
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    s.apply(cam, him, false, 1 / 60, floor)
    cam.getWorldDirection(f)
    turn.copy(f).sub(was)
    if (k > 2) worst = Math.max(worst, (turn.distanceTo(last) * 180) / Math.PI)
    last.copy(turn)
    was.copy(f)
    q.copy(him).project(cam)
    if (Math.abs(q.x) > 0.95 || Math.abs(q.y) > 0.95) out++
  }
  expect(worst).toBeLessThan(0.9)
  expect(out).toBe(0)
})
it('a shot that jumps to the other side does not whip the picture round in one frame', () => {
  const s = new Steady(), cam = new THREE.PerspectiveCamera(45, 16 / 9), him = new THREE.Vector3(0, 1, 0), f = new THREE.Vector3(), was = new THREE.Vector3()
  let most = 0
  for (let k = 0; k < 180; k++) {
    cam.position.set(k < 60 ? 9 : -9, 3, 2)
    cam.lookAt(him)
    cam.updateMatrixWorld()
    s.apply(cam, him, false, 1 / 60, floor)
    cam.getWorldDirection(f)
    if (k > 0) most = Math.max(most, (f.angleTo(was) * 180) / Math.PI)
    was.copy(f)
  }
  expect(most).toBeLessThan(10)
  expect(f.x).toBeGreaterThan(0.9)
})
it('the beat: uneven reports of an even screen give even steps, and no time is lost', () => {
  const b = new Beat(), e = [0, 1.4, -1.1, 0.6, -0.9, 0.2, 1.2, -1.4]
  let sum = 0, real = 0, spread = 0
  for (let k = 0; k < 600; k++) {
    const ms = 16.667 + e[k % 8]! , dt = b.next(ms) * 1000
    sum += dt
    real += ms
    if (k > 20) spread = Math.max(spread, Math.abs(dt - 16.667))
  }
  expect(spread).toBeLessThan(0.75)
  expect(Math.abs(sum - real)).toBeLessThan(12)
  expect(b.next(120)).toBeCloseTo(0.12, 3) // a stall is a stall
})
it('a whole fight, watched and replayed: no jerk above 5 degrees between two frames', async () => {
  for (const replay of [false, true]) {
    const s = await watch({ seed: 5, map: 'sky-temple', killLimit: 5, crit: 0.2, fighters: [{ hero: 'gale', bot: 90, team: 0, spawn: 0 }, { hero: 'boulder', bot: 90, team: 1, spawn: 4 }] } as never, 60, replay)
    expect(Math.max(...s.jerks.map(j => j.turn))).toBeLessThan(5) // before the stabilizer: 114
    expect(s.good / s.frames).toBeGreaterThan(0.85)
  }
}, 120000)

describe('the weight of a blow', () => {
  const run = (blows: number[]): { peak: number; end: number; turns: number } => {
    const r = new Recoil(), d = new THREE.Vector3(1, 0, 0)
    let peak = 0, turns = 0, sign = 1
    for (let k = 0; k < 90; k++) {
      if (blows.includes(k)) r.add(d, 0.36)
      r.update(1 / 60)
      peak = Math.max(peak, r.x.length())
      if (Math.abs(r.x.x) > 0.01 && Math.sign(r.x.x) !== sign) {
        sign = -sign
        turns++
      }
    }
    return { peak, end: r.x.length(), turns }
  }
  it('is one push the way of the blow, and it comes back', () => {
    const q = run([0])
    expect(q.peak).toBeGreaterThan(0.2)
    expect(q.peak).toBeLessThan(0.4)
    expect(q.end).toBeLessThan(0.005)
    expect(q.turns).toBeLessThan(3) // no shiver
  })
  it('fast blows do not add up to an earthquake', () => {
    expect(run([0, 4, 8, 12, 16, 20]).peak).toBeLessThan(0.6)
  })
})
