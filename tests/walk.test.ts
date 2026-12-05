// Ember's clean walk (look.walk = 'clean'), measured against the raw CMU walk on the same body.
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
const SPEED = 1.4
const DT = 1 / 60

type M = { chest: number; pelvis: number; head: number; armSide: number; armSwing: number; wrist: number; minGap: number; crossed: number; slide: number; hipW: number; sway: number; elbow: number; states: string[] }

function measure(clean: boolean, state: 'walk' | 'run' = 'walk', speed = SPEED): M {
  const ch = buildHero('ember')
  const an = new Animator(ch)
  an.groundAt = () => 0
  ;(an as unknown as { clean: boolean }).clean = clean
  const W = (b: string) => ch.rig.bones[b as 'head'].getWorldQuaternion(new THREE.Quaternion())
  const P = (b: string) => ch.rig.bones[b as 'head'].getWorldPosition(new THREE.Vector3())
  const tilt = (q: THREE.Quaternion) => new THREE.Vector3(0, 1, 0).applyQuaternion(q).angleTo(new THREE.Vector3(0, 1, 0))
  const m: M = { chest: 0, pelvis: 0, head: 0, armSide: 0, armSwing: 0, wrist: 0, minGap: 9, crossed: 0, slide: 0, hipW: 0, sway: 0, elbow: 0, states: [] }
  const seen = new Set<string>()
  const slides: number[] = []
  let prev: { l: THREE.Vector3; r: THREE.Vector3 } | null = null
  for (let n = 0; n < 240; n++) {
    an.step(synthIn(state, n * DT, { speed, speeds: an.machine.speeds }), clips, DT, AIM)
    ch.root.updateMatrixWorld(true)
    if (n < 60) continue
    seen.add(an.state)
    m.chest = Math.max(m.chest, tilt(W('spine_03')))
    for (const b of ['pelvis', 'spine_03']) {
      // side sway (roll) and twist (yaw), not the forward lean
      const q = W(b)
      const u = new THREE.Vector3(0, 1, 0).applyQuaternion(q)
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(q).setY(0).normalize()
      m.sway = Math.max(m.sway, Math.abs(Math.atan2(u.x, u.y)), f.angleTo(new THREE.Vector3(0, 0, -1)))
    }
    m.pelvis = Math.max(m.pelvis, tilt(W('pelvis')))
    const hq = W('head')
    m.head = Math.max(m.head, tilt(hq), new THREE.Vector3(0, 0, -1).applyQuaternion(hq).setY(0).normalize().angleTo(new THREE.Vector3(0, 0, -1)))
    for (const s of ['l', 'r']) {
      const d = P(`lowerarm_${s}`).sub(P(`upperarm_${s}`)).normalize()
      // relative to the chest (a runner's arms lean with the body)
      const dc = d.clone().applyQuaternion(W('spine_03').invert())
      m.armSwing = Math.max(m.armSwing, Math.abs(Math.atan2(-dc.z, -dc.y)))
      m.armSide = Math.max(m.armSide, Math.asin(Math.min(1, Math.abs(dc.x)))) // out of the front-to-back plane
      m.wrist = Math.max(m.wrist, W(`hand_${s}`).angleTo(W(`lowerarm_${s}`)))
      m.elbow = Math.max(m.elbow, d.angleTo(P(`hand_${s}`).sub(P(`lowerarm_${s}`)).normalize()))
    }
    const l = P('foot_l'), r = P('foot_r')
    m.minGap = Math.min(m.minGap, r.x - l.x)
    if (l.x > r.x) m.crossed++
    if (prev) {
      // the planted (lower) foot moves back at the ground speed: slide = its speed error
      const [a, b] = l.y < r.y ? [l, prev.l] : [r, prev.r]
      if (a.y < 0.1) slides.push(Math.abs((a.z - b.z) / DT - speed))
    }
    prev = { l, r }
  }
  m.hipW = P('thigh_r').x - P('thigh_l').x
  m.states = [...seen]
  slides.sort((a, b) => a - b)
  m.slide = slides[Math.floor(slides.length / 2)]! // median: the stance middle, not the heel strike
  return m
}

describe('Ember clean walk (brief step 4)', () => {
  const raw = measure(false)
  const clean = measure(true)
  it('upright torso: pelvis and chest sway at most a third of the clip', () => {
    expect(clean.chest).toBeLessThan(raw.chest * 0.35 + 0.005)
    expect(clean.pelvis).toBeLessThan(raw.pelvis * 0.35 + 0.005)
  })
  it('head level: within 2 degrees', () => {
    expect(deg(clean.head)).toBeLessThan(2)
  })
  it('arms swing front to back, about 15 degrees, wrists straight', () => {
    expect(deg(clean.armSwing)).toBeGreaterThan(10)
    expect(deg(clean.armSwing)).toBeLessThan(16)
    expect(deg(clean.armSide), 'arm out to the side').toBeLessThan(8)
    expect(deg(clean.wrist)).toBeLessThan(0.5)
  })
  it('feet about hip width apart and never crossing', () => {
    expect(clean.crossed).toBe(0)
    expect(clean.minGap).toBeGreaterThan(clean.hipW * 0.85)
    expect(clean.minGap).toBeGreaterThan(raw.minGap)
  })
  it('no foot sliding: the planted foot keeps the ground speed', () => {
    expect(clean.slide / SPEED).toBeLessThan(0.25)
  })
  it('walks in the walk state', () => expect(clean.states).toEqual(['walk']))
  it('report', () => {
    console.log('raw', JSON.stringify(raw, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
    console.log('clean', JSON.stringify(clean, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
  })
})

// sprint: tests/sprint-clean.test.ts (the sprint brief replaced these limits)
for (const [name, speed, want, armMax] of [['run', 5, 'run', 41]] as const) {
  describe(`Ember clean ${name}`, () => {
    const raw = measure(false, 'run', speed)
    const clean = measure(true, 'run', speed)
    it(`is in the ${want} state`, () => expect(clean.states).toEqual([want]))
    it('side sway and twist cut to about a third, head level', () => {
      expect(clean.sway).toBeLessThan(raw.sway * 0.4 + 0.01)
      expect(deg(clean.head)).toBeLessThan(4)
    })
    it('arms pump front to back with bent elbows and straight wrists', () => {
      expect(deg(clean.armSwing)).toBeLessThan(armMax)
      expect(deg(clean.armSide), 'arm out to the side').toBeLessThan(10)
      expect(deg(clean.elbow)).toBeGreaterThan(70)
      expect(deg(clean.wrist)).toBeLessThan(0.5)
    })
    it('feet never cross', () => {
      expect(clean.crossed).toBe(0)
      expect(clean.minGap).toBeGreaterThan(0.12)
    })
    it('report', () => {
      console.log(name, 'raw', JSON.stringify(raw, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
      console.log(name, 'clean', JSON.stringify(clean, (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v)))
    })
  })
}
