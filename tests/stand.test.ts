// Ember's code-built standing pose (look.idle = 'stand'): arms at rest, feet at hip width, no clipping.
import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas, useBodiesSync } from './helpers/clips'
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
const deg = (r: number) => (r * 180) / Math.PI

function standing() {
  const ch = buildHero('ember')
  const an = new Animator(ch)
  an.groundAt = () => 0
  for (let n = 0; n < 40; n++) an.step(synthIn('idle', n / 60), clips, 1 / 60, AIM)
  ch.root.updateMatrixWorld(true)
  const P = (b: (typeof BONE_NAMES)[number]) => ch.rig.bones[b].getWorldPosition(new THREE.Vector3())
  return { ch, an, P }
}

/** CPU skinning of the MakeHuman body in the current pose: positions and normals. */
function skin(ch: ReturnType<typeof buildHero>) {
  const mh = ch.mh!
  const M = BONE_NAMES.map(n => ch.rig.bones[n].matrixWorld.clone().multiply(new THREE.Matrix4().makeTranslation(-mh.rest[n].x, -mh.rest[n].y, -mh.rest[n].z)))
  const nv = mh.pos.length / 3
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3)
  const p = new THREE.Vector3(), n = new THREE.Vector3(), acc = new THREE.Vector3(), accN = new THREE.Vector3(), t = new THREE.Vector3()
  const m3 = new THREE.Matrix3()
  for (let i = 0; i < nv; i++) {
    p.fromArray(mh.pos, i * 3)
    n.fromArray(mh.nrm, i * 3)
    acc.set(0, 0, 0)
    accN.set(0, 0, 0)
    for (let k = 0; k < 4; k++) {
      const w = mh.weights[i * 4 + k]!
      if (!w) continue
      const m = M[mh.joints[i * 4 + k]!]!
      acc.addScaledVector(t.copy(p).applyMatrix4(m), w)
      accN.addScaledVector(t.copy(n).applyMatrix3(m3.setFromMatrix4(m)), w)
    }
    acc.toArray(pos, i * 3)
    accN.normalize().toArray(nrm, i * 3)
  }
  return { pos, nrm }
}

describe('Ember standing pose (brief: arms at rest)', () => {
  it('uses the code-built pose, not the CMU clip', () => {
    const { an } = standing()
    expect(an.state).toBe('idle')
  })
  it('upper arms 5 to 8 degrees out, elbows a little bent, wrists straight, both sides the same', () => {
    const { P } = standing()
    for (const s of ['l', 'r'] as const) {
      const sh = P(`upperarm_${s}`), el = P(`lowerarm_${s}`), wr = P(`hand_${s}`)
      const up = el.clone().sub(sh)
      const out = deg(Math.atan2(Math.abs(up.x), -up.y))
      expect(out, `${s} arm out`).toBeGreaterThan(5)
      expect(out, `${s} arm out`).toBeLessThan(8)
      // elbow away from the torso side (x), hand lower than the elbow
      expect(Math.abs(el.x)).toBeGreaterThan(Math.abs(sh.x))
      const bend = deg(up.angleTo(wr.clone().sub(el)))
      expect(bend, `${s} elbow bend`).toBeGreaterThan(8)
      expect(bend, `${s} elbow bend`).toBeLessThan(25)
    }
    expect(P('hand_l').x).toBeCloseTo(-P('hand_r').x, 4)
    expect(P('hand_l').y).toBeCloseTo(P('hand_r').y, 4)
  })
  it('feet flat at hip width, on the floor, toes a little out', () => {
    const { P, ch } = standing()
    const hipW = Math.abs(P('thigh_l').x - P('thigh_r').x)
    const footW = Math.abs(P('foot_l').x - P('foot_r').x)
    expect(footW).toBeGreaterThan(hipW * 0.95)
    expect(footW).toBeLessThan(hipW * 1.4)
    expect(P('foot_l').y).toBeCloseTo(ch.mh!.rest.foot_l.y, 2)
    expect(P('ball_l').y).toBeLessThan(0.03)
    expect(P('ball_l').z).toBeLessThan(P('foot_l').z) // toes forward (-z)
    expect(P('ball_l').x).toBeLessThan(P('foot_l').x) // left toes turned out (-x)
  })
  it('no arm vertex inside the torso or the thighs', () => {
    const { ch } = standing()
    const mh = ch.mh!
    const { pos, nrm } = skin(ch)
    const armB = ['upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r'].map(n => BONE_NAMES.indexOf(n as never))
    const bodyB = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'thigh_l', 'thigh_r'].map(n => BONE_NAMES.indexOf(n as never))
    const wOn = (i: number, bs: number[]) => { let w = 0; for (let k = 0; k < 4; k++) if (bs.includes(mh.joints[i * 4 + k]!)) w += mh.weights[i * 4 + k]!; return w }
    const arm: number[] = [], body: number[] = []
    for (let i = 0; i < pos.length / 3; i++) {
      if (wOn(i, armB) > 0.9 && pos[i * 3 + 1]! < 1.3) arm.push(i) // arm below the armpit
      else if (wOn(i, bodyB) > 0.9) body.push(i)
    }
    let inside = 0
    const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3()
    for (const i of arm) {
      a.fromArray(pos, i * 3)
      let best = 9, bj = -1
      for (const j of body) {
        const d = a.distanceToSquared(b.fromArray(pos, j * 3))
        if (d < best) (best = d), (bj = j)
      }
      if (bj < 0 || best > 0.03 * 0.03) continue
      // behind the nearest body surface point = inside the body
      if (a.clone().sub(b.fromArray(pos, bj * 3)).dot(n.fromArray(nrm, bj * 3)) < -0.002) inside++
    }
    expect(arm.length).toBeGreaterThan(500)
    expect(inside, 'arm vertices inside the body').toBe(0)
  })
})

describe('shoulders stay down in walk and run (CMU clavicle shrug damped)', () => {
  for (const [s, sp] of [['walk', 1.4], ['run', 5]] as const) {
    it(s, () => {
      const ch = buildHero('ember')
      const an = new Animator(ch)
      an.groundAt = () => 0
      const restUp = Math.atan2(ch.mh!.rest.upperarm_l.y - ch.mh!.rest.clavicle_l.y, Math.abs(ch.mh!.rest.upperarm_l.x - ch.mh!.rest.clavicle_l.x))
      let up = -9
      for (let n = 0; n < 90; n++) {
        an.step(synthIn(s, n / 60, { speed: sp, speeds: an.machine.speeds }), clips, 1 / 60, AIM)
        if (n < 30) continue
        ch.root.updateMatrixWorld(true)
        for (const k of ['l', 'r'] as const) {
          const d = ch.rig.bones[`upperarm_${k}`].getWorldPosition(new THREE.Vector3()).sub(ch.rig.bones[`clavicle_${k}`].getWorldPosition(new THREE.Vector3()))
          d.applyQuaternion(ch.rig.bones.spine_03.getWorldQuaternion(new THREE.Quaternion()).invert())
          up = Math.max(up, Math.atan2(d.y, Math.abs(d.x)))
        }
      }
      expect(an.state).toBe(s)
      expect(deg(up - restUp), 'shoulder lift above rest (deg)').toBeLessThan(8)
    })
  }
})
