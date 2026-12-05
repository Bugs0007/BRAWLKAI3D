// EMBER's default look is the classic (data) look; the street brawler is a selectable outfit (lab, ?outfit=brawler).
import { afterAll, describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { loadClipsSync, stubCanvas, useBodiesSync } from './helpers/clips'
import { Animator } from '../src/render/char/animator'
import { buildHero } from '../src/render/char/heroes'
import { setBodies } from '../src/render/char/mhbody'
import { outfitOf } from '../src/render/char/outfits'
import { synthIn } from '../src/render/char/synth'

stubCanvas()
useBodiesSync()
afterAll(() => setBodies({}))
const clips = loadClipsSync()
const AIM = { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 }

describe('EMBER street brawler look', () => {
  it('the default is the classic look; the brawler is an outfit you pick', () => {
    expect(outfitOf(buildHero('ember').root), 'default is not an outfit').toBeUndefined()
    expect(outfitOf(buildHero('ember', 'classic').root)).toBeUndefined()
    const b = buildHero('ember', 'brawler')
    expect(outfitOf(b.root), 'brawler is an outfit').toBeTruthy()
    expect(b.springs.length, 'no classic tails on the outfit').toBe(0)
  })
  it('other heroes keep their own look', () => expect(outfitOf(buildHero('tide').root)).toBeUndefined())
  it('the hand wraps carry the fist morph (they close with the hand)', () => {
    const d = buildHero('ember', 'brawler')
    let morphed = 0
    d.root.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.geometry.morphAttributes.position?.length) morphed++
    })
    expect(morphed, 'skin, wraps and their outlines').toBeGreaterThanOrEqual(3)
  })
  it('walks and sprints with the cloth ticking, no NaN', () => {
    const d = buildHero('ember', 'brawler')
    const an = new Animator(d)
    an.groundAt = () => 0
    for (const [st, sp] of [['walk', 1.4], ['sprint', 10]] as const)
      for (let n = 0; n < 120; n++) an.step(synthIn(st, n / 60, { speed: sp, speeds: an.machine.speeds }), clips, 1 / 60, AIM)
    d.root.updateMatrixWorld(true)
    d.root.traverse(o => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const p = m.geometry.getAttribute('position')
      for (let i = 0; i < p.count; i += 7) expect(Number.isFinite(p.getY(i))).toBe(true)
    })
  })
})
