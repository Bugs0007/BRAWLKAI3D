// Fast sprint: a planted foot must stay still on the ground. Average slide below 0.3 m/s at 8, 10, 11.8 and 12.5 m/s,
// for the slim, normal and heavy body types. Slide = speed of the planted foot against the ground.
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { HERO_DEFS } from '../src/data/heroes'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { synthIn } from '../src/render/char/synth'
import { loadClipsSync, stubCanvas } from './helpers/clips'

stubCanvas()
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const DT = 1 / 60
const BUILD_HERO: Record<string, string> = {}
for (const [id, d] of Object.entries(HERO_DEFS)) BUILD_HERO[d.look.build] ??= id

function slide(hero: string, hs: number): { mean: number; planted: number; maxLeg: number } {
  const ch = buildHero(hero)
  const an = new Animator(ch)
  const fh = ch.rig.build.foot
  const v = new THREE.Vector3()
  const last: Record<string, THREE.Vector3 | null> = { l: null, r: null }
  const errs: number[] = []
  let planted = 0
  // 12 s: a sprinter's foot is flat on the ground only about 0.04 s per step, so sample long enough
  for (let n = 0; n < 840; n++) {
    an.step(synthIn('run', n * DT, { speed: hs, speeds: an.machine.speeds }), clips, DT, AIM)
    ch.root.updateMatrixWorld(true)
    for (const s of ['l', 'r'] as const) {
      const p = ch.rig.bones[`foot_${s}`].getWorldPosition(v.set(0, 0, 0)).clone()
      const q = last[s]
      // on the ground: ankle at most at the forefoot-strike height (3% of the leg) above its flat height
      const band = (fh + 0.03 * ch.rig.legLen) * ch.root.scale.y + 0.012
      if (n > 120 && q && p.y < band && q.y < band) {
        // the root stands still and the ground moves back at hs: a planted foot moves back at hs in the root frame
        errs.push(Math.abs((p.z - q.z) / DT - hs))
        planted++
      }
      last[s] = p
    }
  }
  const mean = errs.reduce((a, b) => a + b, 0) / Math.max(1, errs.length)
  return { mean, planted, maxLeg: 0 }
}

describe('fast sprint foot slide', () => {
  for (const build of ['slim', 'normal', 'heavy']) {
    for (const hs of [8, 10, 11.8, 12.5]) {
      it(`${build} body at ${hs} m/s: planted foot slides less than 0.3 m/s`, () => {
        const hero = BUILD_HERO[build]
        expect(hero, `a hero with build ${build}`).toBeDefined()
        const r = slide(hero!, hs)
        expect(r.planted, 'planted frames found').toBeGreaterThan(40)
        expect(r.mean, `${build} ${hs} m/s mean slide`).toBeLessThan(0.3)
      })
    }
  }
})
