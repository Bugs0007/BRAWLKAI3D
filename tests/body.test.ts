import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { stubCanvas } from './helpers/clips'
import { HERO_IDS } from '../src/data/heroes'
import { buildHero } from '../src/render/char/heroes'
import { BONE_NAMES, BUILDS } from '../src/render/char/rig'

stubCanvas()

type Stats = { meshes: number; tris: number; materials: number; bones: Set<string> }
function stats(root: THREE.Object3D): Stats {
  const out: Stats = { meshes: 0, tris: 0, materials: 0, bones: new Set() }
  const mats = new Set<THREE.Material>()
  root.traverse(o => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    out.meshes++
    mats.add(m.material as THREE.Material)
    const g = m.geometry
    out.tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      // skinned body parts: every vertex has weight 1 on one bone; collect those bones
      const si = g.getAttribute('skinIndex') as THREE.BufferAttribute
      for (let i = 0; i < si.count; i++) out.bones.add(BONE_NAMES[si.getX(i)]!)
    } else {
      let p: THREE.Object3D | null = m.parent
      while (p && !BONE_NAMES.includes(p.name as never)) p = p.parent
      if (p) out.bones.add(p.name)
    }
  })
  out.materials = mats.size
  return out
}

describe('generic body', () => {
  for (const id of HERO_IDS) {
    it(`${id} builds with a neck, a head and a sane budget`, () => {
      const ch = buildHero(id)
      const s = stats(ch.root)
      expect(s.meshes, `${id} draw calls`).toBeLessThanOrEqual(40)
      expect(s.tris).toBeLessThan(12000)
      for (const b of ['head', 'neck_01', 'spine_02', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'upperarm_l', 'thigh_r']) expect(s.bones.has(b), `${id}: mesh on ${b}`).toBe(true)
      // every bone of the rig is still there
      for (const n of BONE_NAMES) expect(ch.rig.bones[n]).toBeDefined()
    })
  }

  it('keeps the three body classes', () => {
    expect(Object.keys(BUILDS).sort()).toEqual(['heavy', 'normal', 'slim'])
    const h = (id: string) => {
      const ch = buildHero(id)
      ch.root.updateMatrixWorld(true)
      return new THREE.Box3().setFromObject(ch.root)
    }
    // slim is narrower than heavy; all stand about 1.5 to 1.9 m tall
    const slim = h('sasuke')
    const heavy = h('boulder')
    expect(heavy.max.x - heavy.min.x).toBeGreaterThan(slim.max.x - slim.min.x)
    for (const b of [slim, heavy, h('ember')]) {
      expect(b.max.y).toBeGreaterThan(1.5)
      expect(b.max.y).toBeLessThan(1.95)
      expect(b.min.y).toBeGreaterThan(-0.05)
    }
  })

  it('hair has vertex colours (root to tip gradient)', () => {
    const ch = buildHero('ember')
    let coloured = 0
    ch.root.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.geometry.getAttribute('color')) coloured++
    })
    expect(coloured).toBeGreaterThan(0)
  })
})
