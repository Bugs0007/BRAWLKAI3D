// The player and first person cameras of the watch mode: they look at the enemy, turn calmly and stay out of the walls.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { CameraRig } from '../src/render/camera'
import type { FighterViews } from '../src/render/fighters'
import { BUILDS, buildRig } from '../src/render/char/rig'
import { Panic } from '../src/render/char/panic'
import { Ragdoll } from '../src/render/char/ragdoll'
import { Pov, type PovMode } from '../src/render/pov'
import { SKY } from '../src/sim/combat/crit'
import { ACT } from '../src/sim/fighter'
import { NO_INPUT } from '../src/sim/input'
import { raycast, terrainAt } from '../src/sim/physics/geom'
import { createWorld, step } from '../src/sim/world'

describe('watch: through the hands of a player', () => {
  it.each([['play', 0], ['play', 1], ['eyes', 0], ['eyes', 1]] as [PovMode, number][])('%s, fighter %i', (mode, who) => {
    const w = createWorld({ seed: 4, map: 'sky-temple', killLimit: 0, fighters: [{ hero: 'ember', bot: 80, team: 0, spawn: 0 }, { hero: 'gale', bot: 80, team: 1, spawn: 4 }] } as never)
    // the head of a standing body
    const views = { headless: -1, sizeOf: () => 1, chestOf: () => false, lensAt: () => {}, headOf: (i: number, m: THREE.Matrix4) => (m.makeTranslation(w.fighters[i]!.pos.x, w.fighters[i]!.pos.y + 1.45, w.fighters[i]!.pos.z), true) }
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

describe('hit to another island, seen through his own eyes', () => {
  // the real fight, the real ragdoll of the thrown body, the real camera
  it.each([[4, false], [12, false], [21, false], [33, false], [4, true], [12, true], [21, true], [33, true]])('seed %i, afraid %s: the head goes with the body, no jump, the hands come and go, nothing covers the lens', (seed, afraid) => {
    const w = createWorld({ seed, map: 'sky-temple', crit: 1, killLimit: 5, fighters: [{ hero: 'ember', bot: 100, team: 0, spawn: 0 }, { hero: 'gale', bot: 100, team: 1, spawn: 4 }] } as never)
    let id = -1
    for (let t = 0; t < 60 * 120 && id < 0; t++) {
      step(w, [NO_INPUT, NO_INPUT])
      for (const e of w.events) if (e.kind === 'sky' && (e.src ?? -1) >= 0) id = e.f
    }
    expect(id).toBeGreaterThanOrEqual(0)
    const f = w.fighters[id]!, ch = buildRig(BUILDS.normal), rag = new Ragdoll()
    ch.root.position.copy(f.pos as THREE.Vector3)
    ch.root.rotation.y = f.facing
    ch.root.updateMatrixWorld(true)
    const body = () => ({ x: f.pos.x, y: f.pos.y, z: f.pos.z, vx: f.vel.x, vy: f.vel.y, vz: f.vel.z, grounded: f.grounded })
    const ray = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => {
      const t = raycast(w.geo, o, d, max)
      return t < 0 ? max : t
    }
    while (f.hitstop > 0) step(w, [NO_INPUT, NO_INPUT])
    expect(rag.start(n => (ch.bones as Record<string, THREE.Object3D>)[n], body(), 1, 1)).toBe(true)
    const one = new THREE.Vector3(1, 1, 1)
    let r0 = seed * 7919
    const will = afraid ? new Panic('ember', () => ((r0 = (r0 * 16807) % 2147483647) - 1) / 2147483646) : null
    rag.will = will
    const acts = new Set<string>(), arm = new THREE.Vector3(), lastArm = new THREE.Vector3()
    let swing = 0, cry = 0
    const paths = [8, 9, 14, 15].map(() => ({ s: new THREE.Vector3(), q: 0, soft: new THREE.Vector3() }))
    const views = {
      fearOf: () => rag.will, handsOf: (_: number, o: THREE.Vector3) => o.copy(rag.p[8]!).add(rag.p[9]!).multiplyScalar(0.5),
      headless: -1, sizeOf: () => 1, chestOf: (_: number, o: THREE.Vector3) => (o.copy(rag.p[1]!), true),
      lensAt: (_: number, e: THREE.Vector3) => void (rag.lens ??= new THREE.Vector3()).subVectors(e, rag.neck),
      headOf: (_: number, m: THREE.Matrix4) => (m.compose(rag.neck, rag.rot.get('head')!, one), true),
    }
    const rig = new CameraRig(16 / 9), pov = new Pov(rig, views as unknown as FighterViews), c = rig.camera
    const at = (i: number, out: THREE.Vector3): THREE.Vector3 => out.copy(w.fighters[i]!.pos as THREE.Vector3)
    const feet = new THREE.Vector3(), v = new THREE.Vector3(), last = new THREE.Quaternion(), rel = new THREE.Vector3(), lastRel = new THREE.Vector3()
    let n = 0, hands = 0, turn = 0, jump = 0, far = 0, shut = 0, foe = 0, most = 0
    for (let t = 0; t < 400 && f.crit === SKY; t++) {
      step(w, [NO_INPUT, NO_INPUT])
      if (f.crit !== SKY) break
      rag.fight = 1
      const sp = Math.hypot(f.vel.x, f.vel.y, f.vel.z) || 1
      will?.update({ k: f.arc.n / f.arc.t, left: (f.arc.t - f.arc.n) / 60, pitch: rag.fall.pitch, roll: rag.fall.roll, way: { x: f.vel.x / sp, y: f.vel.y / sp, z: f.vel.z / sp } }, 1 / 60)
      will?.limbs.forEach((l, i) => acts.add(i + l.act))
      cry += will?.cry ?? 0
      rag.update(body(), 1 / 60, ray)
      pov.update('eyes', w, id, at(id, feet), 1 / 60, ray, at, (x, z) => terrainAt(w.geo.hf, x, z)?.h ?? -60, 0)
      c.updateMatrixWorld()
      arm.copy(rag.p[9]!).sub(rag.p[5]!)
      if (n > 0) swing += arm.distanceTo(lastArm)
      lastArm.copy(arm)
      ;[[8, 4], [9, 5], [14, 10], [15, 11]].forEach(([e, a], i) => {
        // a slow eye: the shiver of the wind does not count
        const g = paths[i]!
        arm.subVectors(rag.p[e!]!, rag.p[a!]!)
        if (n === 0) g.soft.copy(arm)
        g.soft.lerp(arm, 0.3)
        g.s.add(g.soft)
        g.q += g.soft.lengthSq()
      })
      rel.copy(c.position).sub(feet)
      if (n > 0) {
        const a = last.angleTo(c.quaternion)
        turn += a
        most = Math.max(most, a)
        jump = Math.max(jump, rel.distanceTo(lastRel))
      }
      last.copy(c.quaternion)
      lastRel.copy(rel)
      n++
      far = Math.max(far, c.position.distanceTo(rag.neck))
      const on = (q: THREE.Vector3): boolean => (v.copy(q).project(c), Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1)
      if (on(rag.p[8]!) || on(rag.p[9]!)) hands++
      if (n > 12 && [6, 7, 8, 9, 12, 13, 14, 15].some(k => rag.p[k]!.distanceTo(c.position) < 0.16)) shut++
      if (on(at(1 - id, rel.clone()).setY(w.fighters[1 - id]!.pos.y + 1))) foe++
    }
    if (process.env.SHOW) process.stderr.write(`@ ${seed} ${afraid} acts ${acts.size} swing ${((swing / n) * 60).toFixed(1)}m/s reach ${paths.map(g => Math.sqrt(Math.max(0, g.q / n - g.s.lengthSq() / n / n)).toFixed(2))} cry ${(cry / n).toFixed(2)} n${n} hands ${(hands / n).toFixed(2)} foe ${(foe / n).toFixed(2)} turn ${((turn / n) * 60 * 57.3).toFixed(0)}deg/s most ${(most * 57.3 * 60).toFixed(0)} jump ${jump.toFixed(2)} far ${far.toFixed(2)} shut ${shut}\n`)
    expect(n).toBeGreaterThan(50)
    // the view lives with the body, but it is no washing machine
    expect(((turn / n) * 60 * 180) / Math.PI).toBeGreaterThan(20)
    expect(((turn / n) * 60 * 180) / Math.PI).toBeLessThan(afraid ? 110 : 100)
    expect(most * 60).toBeLessThan(5)
    expect(jump).toBeLessThan(0.32)
    expect(far).toBeLessThan(1.45) // a long throw stretches it for a moment
    expect(shut / n).toBeLessThan(0.1)
    if (afraid) {
      // each limb changes its mind, and the arms really move
      expect(acts.size).toBeGreaterThan(8)
      expect((swing / n) * 60).toBeGreaterThan(2)
      expect(cry / n).toBeGreaterThan(0.3)
    }
  }, 60000)
})
