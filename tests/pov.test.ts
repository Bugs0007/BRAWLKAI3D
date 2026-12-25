// The player and first person cameras of the watch mode: they look at the enemy, turn calmly and stay out of the walls.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { CameraRig } from '../src/render/camera'
import type { FighterViews } from '../src/render/fighters'
import { Pov, type PovMode } from '../src/render/pov'
import { ACT } from '../src/sim/fighter'
import { NO_INPUT } from '../src/sim/input'
import { raycast, terrainAt } from '../src/sim/physics/geom'
import { createWorld, step } from '../src/sim/world'

describe('watch: through the hands of a player', () => {
  it.each([['play', 0], ['play', 1], ['eyes', 0], ['eyes', 1]] as [PovMode, number][])('%s, fighter %i', (mode, who) => {
    const w = createWorld({ seed: 4, map: 'sky-temple', killLimit: 0, fighters: [{ hero: 'ember', bot: 80, team: 0, spawn: 0 }, { hero: 'gale', bot: 80, team: 1, spawn: 4 }] } as never)
    // the head of a standing body
    const views = { headless: -1, sizeOf: () => 1, headOf: (i: number, m: THREE.Matrix4) => (m.makeTranslation(w.fighters[i]!.pos.x, w.fighters[i]!.pos.y + 1.45, w.fighters[i]!.pos.z), true) }
    const rig = new CameraRig(16 / 9), pov = new Pov(rig, views as unknown as FighterViews)
    const clear = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => {
      const t = raycast(w.geo, o, d, max)
      return t < 0 ? max : t
    }
    const at = (i: number, out: THREE.Vector3): THREE.Vector3 => out.copy(w.fighters[i]!.pos as THREE.Vector3)
    const feet = new THREE.Vector3(), v = new THREE.Vector3(), last = new THREE.Quaternion()
    let seen = 0, near = 0, fast = 0, under = 0, n = 0
    for (let t = 0; t < 60 * 60; t++) {
      step(w, [NO_INPUT, NO_INPUT])
      pov.update(mode, w, who, at(who, feet), 1 / 60, clear, at, (x, z) => terrainAt(w.geo.hf, x, z)?.h ?? -60, 0)
      const c = rig.camera
      c.updateMatrixWorld()
      expect(Number.isFinite(c.position.x + c.quaternion.w + c.fov)).toBe(true)
      if (t > 0 && last.angleTo(c.quaternion) * 60 > 11) fast++
      last.copy(c.quaternion)
      const g = terrainAt(w.geo.hf, c.position.x, c.position.z)
      if (g && c.position.y < g.h && c.position.y > g.h - 1) under++
      const me = w.fighters[who]!, o = w.fighters[1 - who]!
      const d = Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z)
      if (me.act === ACT.DEAD || o.act === ACT.DEAD || d > 28) continue
      n++
      if (d < 1.2) near++
      at(1 - who, v).setY(v.y + 1).project(c)
      if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) seen++
    }
    if (process.env.SHOW) console.log(mode, who, { seen: seen / n, near: near / n, fast, under, n })
    expect(n).toBeGreaterThan(1500)
    expect(seen / n).toBeGreaterThan(0.75)
    expect(fast).toBeLessThan(30)
    expect(under).toBeLessThan(10)
    expect(views.headless).toBe(mode === 'eyes' ? who : -1)
    pov.stop()
    expect(views.headless).toBe(-1)
  }, 60000)
})
