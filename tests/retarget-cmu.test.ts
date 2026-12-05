// Retargeting check: the CMU run on its own skeleton (raw forward kinematics) against the baked clip played
// raw on Ember (sample + applyPose only: no IK, speed warping, layers or limits). Needs the mocap cache
// (node tools/anim/fetch-mocap.mjs); skipped without it.
import { existsSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
// @ts-expect-error js tool
import { fk, parseAmc, parseAsf } from '../tools/anim/cmu.mjs'
// @ts-expect-error js tool
import { bestCycle, track } from '../tools/anim/survey.mjs'
import { loadClipsSync, stubCanvas, useBodiesSync } from './helpers/clips'
import { applyPose, Pose, sample } from '../src/render/char/anim'
import { buildHero } from '../src/render/char/heroes'
import { setBodies } from '../src/render/char/mhbody'

stubCanvas()
useBodiesSync()
afterAll(() => setBodies({}))
const clips = loadClipsSync()
const deg = (r: number) => (r * 180) / Math.PI
type J = { hip: THREE.Vector3; knee: THREE.Vector3; ankle: THREE.Vector3; toe: THREE.Vector3 }
type F = { l: J; r: J; hipY: number; leg: number }
const flex = (j: J) => 180 - deg(j.hip.clone().sub(j.knee).angleTo(j.ankle.clone().sub(j.knee)))

function source(trial: string): F[] {
  const skel = parseAsf(`tools/mocap/${trial.split('_')[0]}.asf`)
  const motion = parseAmc(`tools/mocap/${trial}.amc`)
  const c = bestCycle(track(skel, motion), 120)
  const out: F[] = []
  for (let i = c.a; i < c.b; i++) {
    const p = fk(skel, motion[i])
    const j = (s: 'l' | 'r'): J => ({ hip: p.get(`${s}femur`).start, knee: p.get(`${s}femur`).end, ankle: p.get(`${s}tibia`).end, toe: p.get(`${s}toes`).start })
    const leg = p.get('lfemur').start.distanceTo(p.get('lfemur').end) + p.get('ltibia').start.distanceTo(p.get('ltibia').end)
    out.push({ l: j('l'), r: j('r'), hipY: p.get('lfemur').start.y, leg })
  }
  return out
}
function ember(clipName: 'sprint' | 'run'): F[] {
  const ch = buildHero('ember')
  const clip = clips[clipName]!
  const pose = new Pose()
  const P = (b: string) => ch.rig.bones[b as 'head'].getWorldPosition(new THREE.Vector3())
  const out: F[] = []
  for (let i = 0; i < clip.frames.length; i++) {
    sample(clip, i / clip.fps, pose)
    applyPose(ch.rig, pose)
    ch.root.updateMatrixWorld(true)
    const j = (s: string): J => ({ hip: P(`thigh_${s}`), knee: P(`calf_${s}`), ankle: P(`foot_${s}`), toe: P(`ball_${s}`) })
    out.push({ l: j('l'), r: j('r'), hipY: P('thigh_l').y, leg: ch.rig.legLen })
  }
  return out
}
/** Support leg of each stance: knee bend at landing and toe-off, thigh angle behind the hip at toe-off (+ = behind). */
function stances(fr: F[]) {
  const g = Math.min(...fr.flatMap(f => [f.l.toe.y, f.r.toe.y]))
  const res: { land: number; off: number; thigh: number }[] = []
  for (const s of ['l', 'r'] as const) {
    const c = fr.map(f => f[s].toe.y - g < 0.025)
    const n = fr.length
    for (let i = 0; i < n; i++) {
      if (!c[i] || c[(i - 1 + n) % n]) continue
      let e = i
      while (c[(e + 1) % n] && e - i < n) e++
      const off = fr[e % n]![s]
      const th = off.knee.clone().sub(off.hip)
      res.push({ land: flex(fr[i]![s]), off: flex(off), thigh: deg(Math.atan2(th.z, -th.y)) })
    }
  }
  const lowKnee = Math.min(...fr.flatMap(f => [f.l.knee.y, f.r.knee.y])) - g
  const hips = fr.map(f => (f.hipY - g) / f.leg)
  return { res, lowKnee: lowKnee / fr[0]!.leg, hipMin: Math.min(...hips), hipMax: Math.max(...hips) }
}

const have = existsSync('tools/mocap/09_09.amc') && existsSync('tools/mocap/35_22.amc')
describe.skipIf(!have)('retargeting keeps the source motion (CMU runs on Ember, no extras)', () => {
  for (const [trial, clipName] of [['09_09', 'sprint'], ['35_22', 'run']] as const) {
    const S = source(trial), E = ember(clipName)
    it(`${trial} -> ${clipName}: knee angles follow the source`, () => {
      const errs: number[] = []
      for (let k = 0; k < 40; k++) {
        const a = S[Math.floor((k / 40) * S.length)]!, b = E[Math.floor((k / 40) * E.length)]!
        errs.push(Math.abs(flex(a.l) - flex(b.l)), Math.abs(flex(a.r) - flex(b.r)))
      }
      errs.sort((x, y) => x - y)
      expect(errs[Math.floor(errs.length * 0.5)], 'median knee error (deg)').toBeLessThan(4)
      expect(errs[Math.floor(errs.length * 0.9)], '90th percentile knee error (deg)').toBeLessThan(10) // the loop crossfade
    })
    it(`${trial} -> ${clipName}: support leg (knee 15-50 at landing, toe-off as the source), hips high, no kneel, flight`, () => {
      const st = stances(E)
      console.log(trial, 'source', JSON.stringify(stances(S), (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)))
      console.log(trial, 'ember ', JSON.stringify(st, (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)))
      expect(st.res.length).toBeGreaterThanOrEqual(2)
      const ss = stances(S)
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
      for (const r of st.res) {
        expect(r.land, 'knee bend at landing').toBeGreaterThan(15)
        expect(r.land, 'knee bend at landing').toBeLessThan(50)
      }
      // toe-off: these CMU runs are 3.5 m/s jogs; the source itself pushes off with the knee 26-42 deg bent and the
      // thigh 0-6 deg behind, so Ember is held to the source here, not to a sprint's nearly straight leg
      expect(Math.abs(mean(st.res.map(r => r.off)) - mean(ss.res.map(r => r.off))), 'toe-off knee vs source').toBeLessThan(8)
      expect(Math.abs(mean(st.res.map(r => r.thigh)) - mean(ss.res.map(r => r.thigh))), 'toe-off thigh vs source').toBeLessThan(8)
      expect(st.lowKnee, 'lowest knee over the ground / leg length').toBeGreaterThan(0.4)
      expect(st.hipMin, 'hip joint over the ground / leg length').toBeGreaterThan(0.95)
      expect(st.hipMax - st.hipMin, 'vertical bounce with flight (x leg)').toBeGreaterThan(0.05)
      console.log(trial, 'source', JSON.stringify(stances(S), (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)))
      console.log(trial, 'ember ', JSON.stringify(st, (_, v) => (typeof v === 'number' ? +v.toFixed(2) : v)))
    })
  }
})
