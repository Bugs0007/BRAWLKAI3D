import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas } from './helpers/clips'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { synthIn } from '../src/render/char/synth'
import type { AnimState } from '../src/render/char/machine'

stubCanvas()
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const DT = 1 / 60
const wp = (ch: ReturnType<typeof buildHero>, bone: string): THREE.Vector3 => ch.rig.bones[bone as 'head'].getWorldPosition(new THREE.Vector3())

describe('slope foot IK', () => {
  for (const state of ['idle', 'walk'] as const) {
    it(`${state}: both feet stay on a 0.35 slope`, () => {
      const ch = buildHero('ember')
      const an = new Animator(ch)
      const slope = (_x: number, z: number): number => Math.max(0, -z * 0.35)
      an.groundAt = slope
      const speed = state === 'walk' ? 1.4 : 0
      for (let n = 0; n < 120; n++) {
        an.step(synthIn(state === 'walk' ? 'run' : 'idle', n * DT, { speed: speed || undefined, speeds: an.machine.speeds }), clips, DT, AIM)
        ch.root.updateMatrixWorld(true)
      }
      for (const b of ['foot_l', 'foot_r']) {
        const p = wp(ch, b)
        const g = slope(p.x, p.z)
        // a planted foot is at the ground (ankle height ~0.08); a swing foot may be above it, never below
        expect(p.y - g, `${b} above ground`).toBeGreaterThan(0.0)
        expect(p.y - g, `${b} not floating`).toBeLessThan(0.45)
      }
    })
  }
})

describe('wall poses', () => {
  for (const s of ['wall_run_up', 'wall_run', 'wall_cling'] as AnimState[]) {
    it(`${s}: hands stay clear of the face`, () => {
      const ch = buildHero('ember')
      const an = new Animator(ch)
      an.setForce(s)
      for (let n = 0; n < 40; n++) {
        an.step(synthIn(s, n * DT, { speeds: an.machine.speeds }), clips, DT, AIM)
        ch.root.updateMatrixWorld(true)
        const head = wp(ch, 'head')
        for (const h of ['hand_l', 'hand_r']) {
          const d = wp(ch, h).distanceTo(head)
          expect(d, `${h} to head at frame ${n}`).toBeGreaterThan(0.2)
        }
      }
    })
  }
})
