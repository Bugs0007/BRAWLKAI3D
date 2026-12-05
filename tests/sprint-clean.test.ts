// Ember's clean IK sprint (look.walk = 'clean', look.sprint off): the first sprint brief, measured.
// The mocap sprint (look.sprint = 'mocap', Ember's default now) is in tests/sprint-mocap.test.ts.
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
const deg = (r: number) => (r * 180) / Math.PI
const SPEED = 10
const DT = 1 / 120

function run(clean: boolean) {
  const ch = buildHero('ember')
  const an = new Animator(ch)
  an.groundAt = () => 0
  ;(an as unknown as { clean: boolean }).clean = clean
  ;(an as unknown as { mocapSprint: boolean }).mocapSprint = false // the IK sprint gait (kept for comparison)
  const P = (b: string) => ch.rig.bones[b as 'head'].getWorldPosition(new THREE.Vector3())
  const W = (b: string) => ch.rig.bones[b as 'head'].getWorldQuaternion(new THREE.Quaternion())
  const yawOf = (q: THREE.Quaternion) => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q); return Math.atan2(-f.x, -f.z) }
  const leanOf = (q: THREE.Quaternion) => { const u = new THREE.Vector3(0, 1, 0).applyQuaternion(q); return Math.atan2(-u.z, u.y) }
  const r = { lean: [] as number[], hipYaw: [] as number[], chestYaw: [] as number[], head: 0, elbow: [] as number[], handY: [] as number[], handX: 0, wrist: 0, crossed: 0, gap: 9,
    strikeAhead: [] as number[], strikeKnee: [] as number[], heelHip: 9, kneeFwd: 0, pelvisY: [] as number[], flight: 0, frames: 0, chinY: 0, hipY: 0, fist: 0, states: new Set<string>() }
  let prevDown = { l: false, r: false }
  for (let n = 0; n < 480; n++) {
    an.step(synthIn('run', n * DT, { speed: SPEED, speeds: an.machine.speeds }), clips, DT, AIM)
    ch.root.updateMatrixWorld(true)
    if (n < 240) continue
    r.states.add(an.state)
    r.frames++
    const chest = W('spine_03')
    r.lean.push(leanOf(chest))
    r.hipYaw.push(yawOf(W('pelvis')))
    r.chestYaw.push(yawOf(chest))
    const hq = W('head')
    r.head = Math.max(r.head, Math.abs(leanOf(hq)), Math.abs(yawOf(hq)))
    const ci = chest.clone().invert()
    const sh = P('spine_03')
    for (const s of ['l', 'r']) {
      const u = P(`lowerarm_${s}`).sub(P(`upperarm_${s}`)), f = P(`hand_${s}`).sub(P(`lowerarm_${s}`))
      r.elbow.push(Math.PI - u.angleTo(f))
      r.handY.push(P(`hand_${s}`).y)
      const x = P(`hand_${s}`).sub(sh).applyQuaternion(ci).x
      if ((s === 'l' && x > 0) || (s === 'r' && x < 0)) r.crossed++
      r.handX = Math.max(r.handX, s === 'l' ? x : -x)
      r.wrist = Math.max(r.wrist, W(`hand_${s}`).angleTo(W(`lowerarm_${s}`)))
    }
    r.chinY = ch.mh!.face.chinY + (P('head').y - ch.mh!.rest.head.y)
    r.hipY = P('pelvis').y
    r.pelvisY.push(P('pelvis').y)
    const fl = P('foot_l'), fr = P('foot_r')
    r.gap = Math.min(r.gap, fr.x - fl.x)
    const fh = ch.mh!.rest.foot_l.y
    const down = { l: P('ball_l').y < 0.03 && fl.y < fh + 0.12, r: P('ball_r').y < 0.03 && fr.y < fh + 0.12 }
    if (!down.l && !down.r) r.flight++
    for (const s of ['l', 'r'] as const) {
      if (down[s] && !prevDown[s]) {
        // foot strike: how far ahead of the hip, and the knee angle
        r.strikeAhead.push(P(`thigh_${s}`).z - P(`foot_${s}`).z)
        const h = P(`thigh_${s}`), k = P(`calf_${s}`), a = P(`foot_${s}`)
        r.strikeKnee.push(deg(h.clone().sub(k).angleTo(a.clone().sub(k))))
      }
      if (!down[s]) {
        r.heelHip = Math.min(r.heelHip, P(`foot_${s}`).distanceTo(P('pelvis').add(new THREE.Vector3(0, -0.12, 0.1))))
        r.kneeFwd = Math.max(r.kneeFwd, P(`thigh_${s}`).z - P(`calf_${s}`).z)
      }
    }
    prevDown = down
    r.fist = Math.max(r.fist, ch.root.getObjectsByProperty('isSkinnedMesh', true).reduce((m, o) => Math.max(m, (o as THREE.Mesh).morphTargetInfluences?.[0] ?? 0), 0))
  }
  return r
}
const span = (a: number[]) => Math.max(...a) - Math.min(...a)
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
const corr = (a: number[], b: number[]) => { const ma = mean(a), mb = mean(b); let s = 0, sa = 0, sb = 0; a.forEach((x, i) => { s += (x - ma) * (b[i]! - mb); sa += (x - ma) ** 2; sb += (b[i]! - mb) ** 2 }); return s / Math.sqrt(sa * sb) }

describe('Ember clean sprint (sprint brief)', () => {
  const c = run(true)
  const raw = run(false)
  it('is the sprint state, fists closed', () => {
    expect([...c.states]).toEqual(['sprint'])
    expect(c.fist).toBeGreaterThan(0.95)
    expect(raw.fist).toBe(0)
  })
  it('torso: forward lean 12 to 16 deg, hips turn about 8, chest counter-turns about 10, head level', () => {
    expect(deg(mean(c.lean))).toBeGreaterThan(12)
    expect(deg(mean(c.lean))).toBeLessThan(16)
    expect(deg(span(c.hipYaw) / 2)).toBeCloseTo(8, 0)
    expect(deg(span(c.chestYaw) / 2)).toBeCloseTo(10, 0)
    expect(corr(c.hipYaw, c.chestYaw)).toBeLessThan(-0.9) // opposite ways
    expect(deg(c.head)).toBeLessThan(2)
  })
  it('arms: elbows near 90, opening on the backswing; hands from the hip to about the chin; no crossing the centre; wrists nearly straight', () => {
    expect(deg(Math.min(...c.elbow))).toBeGreaterThan(72)
    expect(deg(Math.max(...c.elbow))).toBeLessThan(115)
    expect(Math.abs(Math.max(...c.handY) - c.chinY)).toBeLessThan(0.06)
    expect(Math.abs(Math.min(...c.handY) - c.hipY)).toBeLessThan(0.06)
    expect(c.crossed).toBe(0)
    expect(deg(c.wrist)).toBeLessThan(8)
  })
  it('legs: forefoot lands a little ahead of the hip with the knee bent; heel folds up; knee drives forward', () => {
    expect(mean(c.strikeAhead)).toBeGreaterThan(0.08)
    expect(mean(c.strikeAhead)).toBeLessThan(0.3)
    expect(mean(c.strikeKnee)).toBeLessThan(165)
    expect(c.heelHip).toBeLessThan(0.25)
    expect(c.kneeFwd).toBeGreaterThan(0.3)
  })
  it('timing: vertical bounce and flight phases; feet never cross', () => {
    expect(span(c.pelvisY)).toBeGreaterThan(0.02)
    expect(c.flight).toBeGreaterThan(0.2)
    expect(c.gap).toBeGreaterThan(0.12)
  })
  it('report', () => {
    const rep = (r: typeof c) => ({ states: [...r.states], lean: deg(mean(r.lean)), hipYaw: deg(span(r.hipYaw) / 2), chestYaw: deg(span(r.chestYaw) / 2), yawCorr: corr(r.hipYaw, r.chestYaw), head: deg(r.head),
      elbowMin: deg(Math.min(...r.elbow)), elbowMax: deg(Math.max(...r.elbow)), handTop: Math.max(...r.handY) - r.chinY, handLow: Math.min(...r.handY) - r.hipY, handX: r.handX, crossed: r.crossed, wrist: deg(r.wrist), gap: r.gap,
      strikeAhead: mean(r.strikeAhead), strikeKnee: mean(r.strikeKnee), heelHip: r.heelHip, kneeFwd: r.kneeFwd, bounce: span(r.pelvisY), flight: r.flight / r.frames, fist: r.fist })
    console.log('clean', JSON.stringify(rep(c), (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
    console.log('raw  ', JSON.stringify(rep(raw), (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
  })
})
