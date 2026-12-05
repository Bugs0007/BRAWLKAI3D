import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadClipsSync, stubCanvas } from './helpers/clips'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { clipMeta } from '../src/render/char/clipmeta'
import { ANIM_STATES, ACTN, type AnimState } from '../src/render/char/machine'
import { DEFS } from '../src/render/char/poses'
import { BONE_NAMES } from '../src/render/char/rig'
import { synthIn } from '../src/render/char/synth'
import * as THREE from 'three/webgpu'

stubCanvas()
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const DT = 1 / 60

describe('animation states', () => {
  it('every state has a definition and a baked clip (or a procedural pose)', () => {
    for (const s of ANIM_STATES) {
      const d = DEFS[s]
      expect(d, s).toBeDefined()
      expect(d.note.length, s).toBeGreaterThan(5)
      if (d.clip) {
        const have = !!clips[d.clip] || (d.alt && !!clips[d.alt])
        expect(have, `${s} -> ${d.clip}`).toBe(true)
      } else expect(d.layers, s).toBeDefined()
      // no state may play the bare idle pose: it needs a clip of its own or layers
      if (s !== 'idle' && d.clip === 'idle') expect(d.layers, `${s} plays idle with no layers`).toBeDefined()
    }
  })
  it('every ability kind has its own pose layers', () => {
    const kinds = ['projectile', 'beam', 'blast', 'dash', 'blink', 'buff', 'summon', 'transform', 'stretch', 'object', 'flurry', 'strikes']
    const sig = new Set<string>()
    for (const k of kinds) {
      for (const s of ['cast_wind', 'cast', 'cast_recover'] as const) {
        const an = new Animator(buildHero('ember'))
        an.setForce(s)
        const i = synthIn(s, 0.2, { kind: k })
        for (let n = 0; n < 12; n++) an.step(i, clips, DT, AIM)
        const idle = new Animator(buildHero('ember'))
        for (let n = 0; n < 12; n++) idle.step(synthIn('idle'), clips, DT, AIM)
        let d = 0
        for (let b = 0; b < BONE_NAMES.length * 4; b++) d += Math.abs(an.lastPose.q[b]! - idle.lastPose.q[b]!)
        expect(d, `${s} ${k} must differ from idle`).toBeGreaterThan(0.05)
        if (s === 'cast') sig.add(Array.from(an.lastPose.q.slice(0, 88)).map(x => x.toFixed(2)).join())
      }
    }
    expect(sig.size, 'kinds look different from each other').toBeGreaterThanOrEqual(10)
  })
})

const LIMIT = 0.5 // metres a bone may move in one 1/60 s frame (30 m/s: faster than a kick; was 0.45 before the arms grew 10% in M6)
const bonePos = (ch: ReturnType<typeof buildHero>): Float32Array => {
  const out = new Float32Array(BONE_NAMES.length * 3)
  const v = new THREE.Vector3()
  BONE_NAMES.forEach((n, i) => {
    ch.rig.bones[n].getWorldPosition(v)
    out.set([v.x, v.y, v.z], i * 3)
  })
  return out
}
const moved = (a: Float32Array, b: Float32Array, i: number): number => Math.hypot(a[i * 3]! - b[i * 3]!, a[i * 3 + 1]! - b[i * 3 + 1]!, a[i * 3 + 2]! - b[i * 3 + 2]!)

describe('blends do not pop', () => {
  it('no bone moves more than the limit in one frame, from any state to any state', () => {
    const worst: { from: string; to: string; a: number; bone: string }[] = []
    const states = ANIM_STATES.filter(s => s !== 'victory')
    for (const from of states) {
      for (const to of states) {
        if (from === to) continue
        const ch = buildHero('ember')
        const an = new Animator(ch)
        an.setForce(from)
        for (let n = 0; n < 20; n++) an.step(synthIn(from, n * DT, { speeds: an.machine.speeds }), clips, DT, AIM)
        let prev = bonePos(ch)
        an.setForce(to)
        let max = 0
        let bone = ''
        for (let n = 0; n < 20; n++) {
          an.step(synthIn(to, n * DT, { speeds: an.machine.speeds }), clips, DT, AIM)
          const cur = bonePos(ch)
          for (let b = 1; b < BONE_NAMES.length; b++) {
            const a = moved(prev, cur, b)
            if (a > max) {
              max = a
              bone = BONE_NAMES[b]!
            }
          }
          prev = cur
        }
        worst.push({ from, to, a: max, bone })
      }
    }
    worst.sort((x, y) => y.a - x.a)
    const bad = worst.filter(w => w.a > LIMIT)
    writeFileSync(join(tmpdir(), 'pops.json'), JSON.stringify(worst.slice(0, 60)))
    expect(bad.length, JSON.stringify(bad.slice(0, 8))).toBe(0)
  }, 180000)
})

describe('feet do not slide', () => {
  const v = new THREE.Vector3()
  for (const hs of [0.9, 1.4, 2.5, 4, 5.5, 7.5, 10, 13]) {
    it(`planted foot matches ground speed ${hs} m/s`, () => {
      const ch = buildHero('ember')
      const an = new Animator(ch)
      const err: number[] = []
      const signed: number[] = []
      // net slide per stance segment: how far the planted foot moves against the ground speed
      let seg: { z0: number; n: number; foot: 'l' | 'r' } | null = null
      let lastZ = 0
      const dt = hs >= 7 ? DT / 2 : DT
      // planted: ankle near its flat height. From 7 m/s the sprint gait strikes on the forefoot (ankle up 3% of the leg).
      const band = 0.078 + (hs >= 7 ? 0.03 * ch.rig.legLen : 0)
      const close = (): void => {
        if (seg && seg.n >= 3) {
          err.push(Math.abs((lastZ - seg.z0) / (seg.n * dt) - hs) / hs)
          signed.push((lastZ - seg.z0) / (seg.n * dt) / hs)
        }
        seg = null
      }
      // sprint contact lasts about 0.05 s: step at 120 Hz there (dt above), so a stance has enough frames to measure
      const steps = Math.round((300 * DT) / dt)
      const skip = Math.round((90 * DT) / dt)
      for (let n = 0; n < steps; n++) {
        an.step(synthIn('run', n * dt, { speed: hs, speeds: an.machine.speeds }), clips, dt, AIM)
        ch.root.updateMatrixWorld(true)
        const l = ch.rig.bones.foot_l.getWorldPosition(v.set(0, 0, 0)).clone()
        const r = ch.rig.bones.foot_r.getWorldPosition(v.set(0, 0, 0)).clone()
        const foot: 'l' | 'r' = l.y <= r.y ? 'l' : 'r'
        const p = foot === 'l' ? l : r
        if (n < skip) continue
        if (p.y < band && seg && seg.foot === foot) {
          seg.n++
          lastZ = p.z
        } else {
          close()
          if (p.y < band) {
            seg = { z0: p.z, n: 0, foot }
            lastZ = p.z
          }
        }
      }
      close()
      expect(err.length, 'stance segments found').toBeGreaterThan(5)
      const mean = err.reduce((a, b) => a + b, 0) / err.length
      // run and sprint range: close match. Above it the cadence and stride caps hold, so some slide is allowed.
      expect(mean, `mean slide error at ${hs} m/s (foot speed / ground speed = ${(signed.reduce((a, b) => a + b, 0) / Math.max(1, signed.length)).toFixed(2)})`).toBeLessThan(hs <= 8 ? 0.9 : 1.0)
    })
  }
})

describe('clip meta', () => {
  it('measures a natural speed for the cycles', () => {
    const m = clipMeta(clips)
    expect(m['walk']!.speed).toBeGreaterThan(0.4)
    expect(m['run']!.speed).toBeGreaterThan(m['walk']!.speed)
    expect(m['sprint']!.speed).toBeGreaterThan(m['run']!.speed * 0.8)
  })
  it('the state machine picks every locomotion state by speed', () => {
    const an = new Animator(buildHero('ember'))
    const seen = new Set<AnimState>()
    for (const hs of [0, 1, 3, 5, 10, 14]) {
      for (let n = 0; n < 30; n++) an.step(synthIn('run', 0, { speed: hs }), clips, DT, AIM)
      seen.add(an.state)
    }
    expect([...seen]).toEqual(expect.arrayContaining(['idle', 'walk', 'run', 'flowsprint']))
    void ACTN
  })
})
