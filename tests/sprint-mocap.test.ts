// Ember's mocap sprint (look.sprint = 'mocap'): the CMU run clip in place of the IK gait.
import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas, useBodiesSync } from './helpers/clips'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { setBodies } from '../src/render/char/mhbody'
import { synthIn } from '../src/render/char/synth'

stubCanvas()
useBodiesSync()
afterAll(() => setBodies({}))
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const DT = 1 / 120

function run(speed: number) {
  const ch = buildHero('ember')
  const an = new Animator(ch)
  an.groundAt = () => 0
  ;(an as unknown as { mocapSprint: boolean }).mocapSprint = true // the candidate (?sprint=mocap in the browser)
  const P = (b: string) => ch.rig.bones[b as 'head'].getWorldPosition(new THREE.Vector3())
  const fh = ch.mh!.rest.foot_l.y
  const r = { states: new Set<string>(), strikes: 0, frames: 0, slide: [] as number[], pelvisZ: [] as number[], pelvisY: [] as number[], flight: 0, gap: 9, fist: 0, stretch: 0, mocap: an.mocapSprint }
  const prev: Record<string, THREE.Vector3 | null> = { l: null, r: null }
  const was: Record<string, boolean> = { l: false, r: false }
  for (let n = 0; n < 600; n++) {
    an.step(synthIn('run', n * DT, { speed, speeds: an.machine.speeds }), clips, DT, AIM)
    ch.root.updateMatrixWorld(true)
    if (n < 240) continue
    r.frames++
    r.states.add(an.state)
    r.pelvisZ.push(P('pelvis').z)
    r.pelvisY.push(P('pelvis').y)
    const down: Record<string, boolean> = {}
    for (const s of ['l', 'r']) {
      const a = P(`foot_${s}`), b = P(`ball_${s}`)
      down[s] = b.y < 0.035 && a.y < fh + 0.07
      if (down[s] && !was[s]) r.strikes++
      // slide: a foot in contact moves back at the ground speed (its speed error, m/s)
      if (down[s] && was[s] && prev[s]) r.slide.push(Math.abs((a.z - prev[s]!.z) / DT - speed))
      prev[s] = a
      was[s] = down[s]!
      const len = P(`thigh_${s}`).distanceTo(P(`calf_${s}`)) + P(`calf_${s}`).distanceTo(a)
      r.stretch = Math.max(r.stretch, P(`thigh_${s}`).distanceTo(a) / len)
    }
    if (!down.l && !down.r) r.flight++
    r.gap = Math.min(r.gap, P('foot_r').x - P('foot_l').x)
    r.fist = Math.max(r.fist, ...ch.root.getObjectsByProperty('isSkinnedMesh', true).map(o => (o as THREE.Mesh).morphTargetInfluences?.[0] ?? 0))
  }
  return r
}
const span = (a: number[]) => Math.max(...a) - Math.min(...a)
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!

describe('Ember mocap sprint', () => {
  for (const speed of [10, 12.5]) {
    const r = run(speed)
    it(`${speed} m/s`, () => {
      const cadence = (r.strikes / (r.frames * DT)) * 60
      console.log(speed, JSON.stringify({ states: [...r.states], cadence, slideMedian: median(r.slide), slideMax: Math.max(...r.slide), pelvisZ: span(r.pelvisZ), bounce: span(r.pelvisY), flight: r.flight / r.frames, gap: r.gap, fist: r.fist, stretch: r.stretch }, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
      expect([...r.states]).toEqual(['sprint'])
      expect(cadence).toBeGreaterThan(250) // real sprint cadence (the clip's own is 166/min)
      expect(cadence).toBeLessThan(340)
      expect(median(r.slide) / speed, 'contact slide').toBeLessThan(0.05)
      expect(span(r.pelvisZ), 'no forward root motion').toBeLessThan(0.001)
      expect(r.flight / r.frames, 'flight phases').toBeGreaterThan(0.2)
      expect(r.gap, 'feet never cross').toBeGreaterThan(0.05)
      expect(r.fist).toBeGreaterThan(0.95)
    })
  }
})
