// Every hero moves like EMBER (stand idle, clean walk, run and sprint): for each hero on a MakeHuman body, the
// locomotion states run without NaN, the lowest foot stays on the ground, the head stays up and the feet do not cross.
import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas, useBodiesSync } from './helpers/clips'
import { HERO_IDS } from '../src/data/heroes'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { setBodies } from '../src/render/char/mhbody'
import { BONE_NAMES } from '../src/render/char/rig'
import { synthIn } from '../src/render/char/synth'

stubCanvas()
useBodiesSync()
afterAll(() => setBodies({}))
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const DT = 1 / 60
const CASES: [string, 'idle' | 'walk' | 'run' | 'sprint', number][] = [['idle', 'idle', 0], ['walk', 'walk', 1.4], ['run', 'run', 5], ['sprint', 'sprint', 10]]

describe('every MakeHuman hero uses EMBER locomotion', () => {
  const mhHeroes = HERO_IDS.filter(h => !!buildHero(h).mh)
  it('most heroes stand on a MakeHuman body', () => expect(mhHeroes.length).toBeGreaterThan(HERO_IDS.length / 2))
  for (const h of HERO_IDS) {
    it(`${h}: stand + clean styles on, sane feet and head in idle, walk, run, sprint`, () => {
      const ch = buildHero(h)
      if (!ch.mh) return
      const an = new Animator(ch)
      an.groundAt = () => 0
      const a = an as unknown as { stand: unknown; clean: boolean }
      expect(a.stand, 'stand pose').toBeTruthy()
      expect(a.clean, 'clean locomotion').toBe(true)
      const P = (b: string) => ch.rig.bones[b as 'head'].getWorldPosition(new THREE.Vector3())
      const H = ch.mh.height
      for (const [name, state, speed] of CASES) {
        let low = Infinity, high = -Infinity, headMin = Infinity, crossed = 0, n0 = 0
        for (let n = 0; n < 200; n++) {
          an.step(synthIn(state, n * DT, { speed, speeds: an.machine.speeds }), clips, DT, AIM)
          ch.root.updateMatrixWorld(true)
          if (n < 60) continue
          n0++
          for (const b of BONE_NAMES) expect(Number.isFinite(P(b).y), `${name} ${b} finite`).toBe(true)
          const lf = Math.min(P('foot_l').y, P('foot_r').y)
          low = Math.min(low, lf)
          high = Math.max(high, lf)
          headMin = Math.min(headMin, P('head').y)
          const l = P('foot_l'), r = P('foot_r'), side = Math.sign(ch.rig.rest.foot_l.x - ch.rig.rest.foot_r.x)
          if ((l.x - r.x) * side < -0.01) crossed++
        }
        const ankle = ch.rig.rest.foot_l.y
        expect(low, `${name}: lowest ankle reaches the ground`).toBeLessThan(ankle + 0.06)
        expect(low, `${name}: ankle not under the floor`).toBeGreaterThan(ankle - 0.06)
        if (state === 'idle' || state === 'walk') expect(high, `${name}: one foot stays down`).toBeLessThan(ankle + 0.12)
        expect(headMin / H, `${name}: head stays up`).toBeGreaterThan(state === 'run' || state === 'sprint' ? 0.75 : 0.85)
        expect(crossed / n0, `${name}: feet do not cross`).toBeLessThan(0.05)
      }
    })
  }
})
