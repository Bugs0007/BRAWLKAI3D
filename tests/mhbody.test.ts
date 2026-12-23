// MakeHuman bodies (public/bodies, tools/export-bodies.py): data checks, and every hero builds on them cleanly.
import { readFileSync } from 'node:fs'
import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas, useBodiesSync } from './helpers/clips'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { limbSurface, pantsOffset, setBodies } from '../src/render/char/mhbody'
import { fitHair, HEAD } from '../src/render/char/body'
import { BONE_NAMES } from '../src/render/char/rig'
import { synthIn } from '../src/render/char/synth'
import { HERO_IDS } from '../src/sim/movement/tuning'

stubCanvas()
useBodiesSync()
afterAll(() => setBodies({}))
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }
const manifest = JSON.parse(readFileSync('public/bodies/bodies.json', 'utf8'))

describe('MakeHuman body data', () => {
  it('has all five bodies, exactly symmetric, with the game bone order', () => {
    expect(manifest.bones).toEqual([...BONE_NAMES])
    expect(Object.keys(manifest.bodies).sort()).toEqual(['female_normal', 'female_slim', 'male_heavy', 'male_normal', 'male_slim'])
    for (const b of Object.values(manifest.bodies) as { symmetryError: number; height: number }[]) {
      expect(b.symmetryError).toBe(0)
      expect(b.height).toBeGreaterThan(1.5)
      expect(b.height).toBeLessThan(2)
    }
  })
  it('skeleton is an A-pose (arms 45 deg down, straight) and left and right mirror each other', () => {
    for (const b of Object.values(manifest.bodies) as { bones: Record<string, number[]> }[]) {
      for (const n of BONE_NAMES) {
        if (!n.endsWith('_l')) continue
        const l = b.bones[n]!, r = b.bones[n.slice(0, -2) + '_r']!
        expect(l[0]!, n).toBeCloseTo(-r[0]!, 4)
        expect(l[1]!, n).toBeCloseTo(r[1]!, 4)
        expect(l[2]!, n).toBeCloseTo(r[2]!, 4)
      }
      // arms straight, 45 degrees below horizontal (export ARM_REST): shoulder, elbow and wrist on one line
      const [sx, sy, sz] = b.bones.upperarm_l!, [ex, ey, ez] = b.bones.lowerarm_l!, [wx, wy, wz] = b.bones.hand_l!
      expect((Math.atan2(sy! - ey!, sx! - ex!) * 180) / Math.PI).toBeCloseTo(45, 0)
      expect((Math.atan2(ey! - wy!, ex! - wx!) * 180) / Math.PI).toBeCloseTo(45, 0)
      expect(ez!).toBeCloseTo(sz!, 3)
      expect(wz!).toBeCloseTo(sz!, 3)
      expect(wx!).toBeLessThan(ex!) // left is -x
    }
  })
})

describe('MakeHuman body proportions (arms hanging down)', () => {
  it.each(Object.keys(manifest.bodies))('%s: elbow at the waist, wrist at the hip, knee halfway, shoulder width', name => {
    const b = manifest.bodies[name] as { height: number; bones: Record<string, [number, number, number]>; headBox: [number[], number[]] }
    const v = (n: string) => new THREE.Vector3(...b.bones[n]!)
    const H = b.height
    const sh = v('upperarm_l'), el = v('lowerarm_l'), wr = v('hand_l')
    const elbow = sh.y - sh.distanceTo(el)
    const wrist = elbow - el.distanceTo(wr)
    expect(elbow / H, 'elbow').toBeCloseTo(0.63, 1)
    expect(Math.abs(elbow / H - 0.63)).toBeLessThan(0.01)
    expect(Math.abs(wrist / H - 0.485)).toBeLessThan(0.01)
    expect(Math.abs(v('calf_l').y - v('thigh_l').y / 2), 'knee from the hip-sole midpoint (m)').toBeLessThan(0.025)
    // feet on the floor: ankle joint 5 to 9 cm up, ball of the foot near the floor (limb targets once lifted the feet 7.5 cm)
    expect(v('foot_l').y).toBeGreaterThan(0.05)
    expect(v('foot_l').y).toBeLessThan(0.09)
    expect(v('ball_l').y).toBeLessThan(0.03)
    // shoulder joints apart, in head widths: men 2 to 2.6, women a little narrower (1.85 to 2.4), as in real anatomy
    const headW = b.headBox[1][0]! - b.headBox[0][0]!
    const sw = (2 * Math.abs(sh.x)) / headW
    const [lo, hi] = name.startsWith('female') ? [1.85, 2.4] : [2, 2.6]
    expect(sw).toBeGreaterThan(lo)
    expect(sw).toBeLessThan(hi)
  })
})

describe('heroes on MakeHuman bodies', () => {
  it.each([...HERO_IDS])('%s: body loaded, skin weights sum to 1, no NaN', id => {
    const ch = buildHero(id)
    expect(ch.mh, 'MakeHuman body').toBeTruthy()
    let skinned = 0
    ch.root.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.geometry) return
      const p = m.geometry.getAttribute('position')
      for (let i = 0; i < p.count * 3; i++) expect(Number.isNaN((p.array as Float32Array)[i])).toBe(false)
      const w = m.geometry.getAttribute('skinWeight')
      if (!w) return
      skinned++
      for (let i = 0; i < w.count; i += 97) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 3)
    })
    expect(skinned).toBeGreaterThan(0)
  })
  it('Tide and Rukia use the female body, the others the male body', () => {
    expect(buildHero('tide').mh!.name).toBe('female_slim')
    expect(buildHero('rukia').mh!.name).toBe('female_slim')
    expect(buildHero('boulder').mh!.name).toBe('male_heavy')
    expect(buildHero('ember').mh!.name).toMatch(/^male_/)
  })
  it('knees bend forward and feet stay on the ground at run and sprint speed', () => {
    const v = new THREE.Vector3(), a = new THREE.Vector3(), k = new THREE.Vector3()
    for (const hs of [5, 9]) {
      const ch = buildHero('ember')
      const an = new Animator(ch)
      let minY = 9, minKnee = 9
      for (let n = 0; n < 240; n++) {
        an.step(synthIn('run', n / 60, { speed: hs, speeds: an.machine.speeds }), clips, 1 / 60, AIM)
        ch.root.updateMatrixWorld(true)
        if (n < 60) continue
        for (const s of ['l', 'r'] as const) {
          ch.rig.bones[`thigh_${s}`].getWorldPosition(v)
          ch.rig.bones[`foot_${s}`].getWorldPosition(a)
          ch.rig.bones[`calf_${s}`].getWorldPosition(k)
          // knee in front of the hip-ankle line (the body faces -z)
          const t = Math.max(0, Math.min(1, (k.y - v.y) / (a.y - v.y)))
          minKnee = Math.min(minKnee, -(k.z - (v.z + (a.z - v.z) * t)))
          minY = Math.min(minY, a.y)
        }
      }
      expect(minKnee, `knee forward at ${hs} m/s`).toBeGreaterThan(-0.02)
      expect(minY, `ankle above ground at ${hs} m/s`).toBeGreaterThan(0.02)
    }
  })
})

describe('face, hair and decorations (character brief step 4)', () => {
  /** Hair is the only vertex-coloured toon mesh (the eyes are unlit). */
  const hairVerts = (ch: ReturnType<typeof buildHero>): THREE.Vector3[] => {
    const out: THREE.Vector3[] = []
    ch.root.updateMatrixWorld(true)
    ch.root.traverse(o => {
      const m = o as THREE.Mesh
      const mat = m.material as THREE.Material & { isMeshBasicNodeMaterial?: boolean }
      if (!m.isMesh || mat.side === THREE.BackSide || mat.isMeshBasicNodeMaterial || !m.geometry.getAttribute('color')) return
      const p = m.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i++) out.push(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)))
    })
    return out
  }
  it.each([...HERO_IDS])('%s: no hair in front of the eyes', id => {
    const ch = buildHero(id)
    const mh = ch.mh!, r = mh.eyes.radius
    const over = hairVerts(ch).filter(v => [mh.eyes.l, mh.eyes.r].some(e => Math.abs(v.x - e.x) < r * 1.3 && Math.abs(v.y - e.y) < r * 1.1 && v.z < mh.face.eyeZ + 0.004))
    expect(over.length).toBe(0)
  })
  it('hair stays inside a hat: nothing above the crown top, nothing outside the crown', () => {
    const top = 0.2, fit = { hat: { bottom: 0.1, top, cx: 0, cz: 0, radius: () => 0.1 } }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.3, 0, 0.2, 0.15, 0, 0, 0.05, 0.3], 3))
    fitHair(g, fit)
    const p = g.getAttribute('position')
    expect(p.getY(0)).toBeLessThan(top)
    expect(Math.hypot(p.getX(1), p.getZ(1))).toBeLessThan(0.1)
    expect(p.getZ(2)).toBeCloseTo(0.3) // below the hat: unchanged
  })
  it('the front hairline leaves the forehead clear, the sides keep their hair', () => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0.05, -HEAD.rz, HEAD.rx, 0.05, -0.2 * HEAD.rz], 3))
    fitHair(g, { hairline: 0.15 })
    const p = g.getAttribute('position')
    expect(p.getY(0)).toBeGreaterThan(0.13) // front lock lifted to the hairline
    expect(p.getY(1)).toBeCloseTo(0.05) // temple unchanged
  })
  it('Ember arm marks sit on the skin (not floating), wrist and ankle bands fit the limb', () => {
    // attach() bakes the offset into the geometry: measure the geometry, in world space
    const ch = buildHero('ember', 'classic') // the arm marks are on the classic look only
    const mh = ch.mh!
    ch.root.updateMatrixWorld(true)
    let marks = 0, bands = 0
    const v = new THREE.Vector3()
    for (const b of ['upperarm_l', 'lowerarm_l', 'calf_l'] as const) {
      for (const o of ch.rig.bones[b].children) {
        const m = o as THREE.Mesh
        const mat = m.material as THREE.MeshToonNodeMaterial
        if (!m.isMesh || mat.side === THREE.BackSide) continue
        const glow = mat.color?.getHex() === ch.look.glow // the glowing marks use the look's glow colour
        const p = m.geometry.getAttribute('position')
        if (glow) {
          m.geometry.computeBoundingBox()
          const c = m.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld)
          const s = limbSurface(mh, b, c, false)!
          marks++
          expect(Math.abs(c.distanceTo(s.axis) - s.r), `${b} mark off the skin`).toBeLessThan(0.006)
        } else {
          // a band: every vertex just outside the skin ring
          m.geometry.computeBoundingBox()
          const c = m.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(m.matrixWorld)
          const s = limbSurface(mh, b, c, true)!
          // radial distance only (one mesh can hold several bands along the limb)
          const child = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', calf_l: 'foot_l' }[b] as 'lowerarm_l' | 'hand_l' | 'foot_l'
          const ax = mh.rest[child].clone().sub(mh.rest[b]).normalize()
          let rMax = 0
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).sub(s.axis)
            rMax = Math.max(rMax, v.addScaledVector(ax, -v.dot(ax)).length())
          }
          bands++
          // arm cuffs hug the skin (slim, brief step 2); leg bands sit just outside the trousers
          const cloth = b === 'calf_l' ? pantsOffset(mh, ch.look!.pantsBaggy ?? 1.25, s.axis.y) : 0
          expect(rMax - s.r - cloth, `${b} band gap`).toBeGreaterThan(0)
          expect(rMax - s.r - cloth, `${b} band gap`).toBeLessThan(b === 'calf_l' ? 0.012 : 0.008)
        }
      }
    }
    expect(marks).toBeGreaterThanOrEqual(2)
    expect(bands).toBeGreaterThanOrEqual(2)
  })
})
