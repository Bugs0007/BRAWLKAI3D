// Locomotion must be smooth. Jerk = change of acceleration (m/s^3) of the head, hands and feet, at 60 Hz.
// Before the 2026-12-05 rework (30 fps clips, 2x playback, 2.4x arm swing, crouched IK sprint) the head jerk was
// 13640 at 5 m/s and 4732 at 9 m/s. Limits are about 1.4x the values after the rework.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas } from './helpers/clips'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { synthIn } from '../src/render/char/synth'
import { clipMeta } from '../src/render/char/clipmeta'

stubCanvas()
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const DT = 1 / 60
const PTS = ['head', 'hand_l', 'foot_l', 'pelvis'] as const

function jerk(state: 'idle' | 'walk' | 'run' | 'sprint' | 'flowsprint', hs: number): Record<(typeof PTS)[number], number> {
  const ch = buildHero('ember')
  const an = new Animator(ch)
  const v = new THREE.Vector3()
  const s: number[][] = []
  for (let n = 0; n < 360; n++) {
    an.step(synthIn(state, n * DT, { speed: hs, speeds: an.machine.speeds }), clips, DT, AIM)
    if (n <= 120) continue
    ch.root.updateMatrixWorld(true)
    s.push(PTS.flatMap(b => ch.rig.bones[b].getWorldPosition(v).toArray()))
  }
  const out = {} as Record<(typeof PTS)[number], number>
  PTS.forEach((b, k) => {
    let sum = 0
    for (let i = 3; i < s.length; i++)
      for (let d = 0; d < 3; d++) {
        const p = (j: number): number => s[j]![k * 3 + d]!
        sum += Math.abs(p(i) - 3 * p(i - 1) + 3 * p(i - 2) - p(i - 3)) / DT ** 3
      }
    out[b] = sum / (s.length - 3)
  })
  return out
}

describe('smooth locomotion', () => {
  it('gait clips carry their true mocap speed (a run is not 1 m/s)', () => {
    const m = clipMeta(clips)
    expect(m.walk!.speed).toBeGreaterThan(1.1)
    expect(m.run!.speed).toBeGreaterThan(2.4)
    expect(m.sprint!.speed).toBeGreaterThan(2.4)
    for (const n of ['walk', 'run', 'sprint'] as const) expect(clips[n].fps, `${n} is baked at 60 fps`).toBeGreaterThan(55)
  })
  const cases: [Parameters<typeof jerk>[0], number, number, number][] = [
    // state, speed, head limit, hand limit
    ['idle', 0, 150, 160],
    ['walk', 2, 750, 900],
    ['run', 5, 3100, 3600],
    ['run', 7, 2400, 2700],
    ['sprint', 9, 1500, 2200],
    ['flowsprint', 12.5, 2200, 3100],
  ]
  for (const [st, hs, head, hand] of cases) {
    it(`${st} at ${hs} m/s: head and hands are smooth`, () => {
      const j = jerk(st, hs)
      expect(j.head, 'head jerk').toBeLessThan(head)
      expect(j.hand_l, 'hand jerk').toBeLessThan(hand)
    })
  }
})
