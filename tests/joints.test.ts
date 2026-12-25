// No knee, elbow, hip or shoulder goes where a body cannot go: in real fights with the real models, and in the ragdoll.
import * as THREE from 'three/webgpu'
import { describe, expect, it } from 'vitest'
import { BI, Bones, NB, qAngles, type Body } from '../src/render/char/actor-rig'
import { LIMIT, limitJoints, readJoint } from '../src/render/char/limits'
import { Ragdoll } from '../src/render/char/ragdoll'
import { createWorld, step } from '../src/sim/world'
import { makeActor } from './helpers/actors'

type Inside = { bones: THREE.Object3D[]; body: Body; source: string }
const inside = (a: unknown): Inside => a as Inside
const E = 0.03
function check(body: Body, b: Bones, label: string): void {
  for (let k = 0; k < 4; k++) {
    const j = readJoint(body, b, k), L = k < 2 ? LIMIT.elbow : LIMIT.knee, id = `${label} limb ${k}`
    expect(j.bend, `${id} bend`).toBeGreaterThan(-E)
    expect(j.bend, `${id} bend`).toBeLessThan(L.max + E)
    expect(Math.abs(j.side), `${id} side`).toBeLessThan(0.12)
    if (j.bend > 0.4) {
      expect(j.roll, `${id} roll`).toBeGreaterThan(L.roll[0] - 0.05)
      expect(j.roll, `${id} roll`).toBeLessThan(L.roll[1] + 0.05)
    }
  }
}
function read(a: Inside, b: Bones): Bones {
  for (let k = 0; k < NB; k++) a.bones[k]!.quaternion.toArray(b.q as unknown as number[], k * 4)
  return b
}

describe('joints', () => {
  it.each([['ember', 'tide'], ['gale', 'boulder']] as const)('%s against %s: every frame of a fight', async (a, b) => {
    const w = createWorld({ seed: 5, map: 'sky-temple', crit: 0.2, fighters: [{ hero: a, bot: 90, team: 0, spawn: 0 }, { hero: b, bot: 90, team: 1, spawn: 4 }] })
    const acts = [await makeActor(a), await makeActor(b)], buf = new Bones()
    for (let t = 0; t < 60 * 40; t++) {
      step(w, [])
      acts.forEach(({ actor, root }, i) => {
        const f = w.fighters[i]!
        root.position.set(f.pos.x, f.pos.y, f.pos.z)
        root.rotation.y = f.facing
        root.updateMatrixWorld()
        actor.update(f, null, 1 / 60)
        check(inside(actor).body, read(inside(actor), buf), `${f.hero} tick ${t} ${inside(actor).source}`)
      })
    }
  }, 60000)

  it('a limb bent to the wrong side comes out straight, a good one is not touched', async () => {
    const { actor } = await makeActor('ember')
    const body = inside(actor).body
    const wrong = new Bones()
    qAngles(wrong.q, BI['calf_r']! * 4, -1.2, 0, 0) // the shin forward: against the knee
    const before = readJoint(body, wrong, 2)
    expect(Math.abs(before.bend)).toBeGreaterThan(1)
    limitJoints(body, wrong)
    expect(readJoint(body, wrong, 2).bend).toBeLessThan(0.5)
    const good = new Bones()
    qAngles(good.q, BI['calf_r']! * 4, 1.2, 0, 0)
    const keep = Float64Array.from(good.q)
    limitJoints(body, good)
    for (let k = 0; k < NB * 4; k++) expect(good.q[k]!).toBeCloseTo(keep[k]!, 3)
  })

  it.each([0, 1])('the ragdoll keeps them too, thrown in all directions (trail %i)', async chance => {
    Ragdoll.chance = chance
    const { actor, root } = await makeActor('gale')
    const w = createWorld({ seed: 1, map: 'greybox', fighters: [{ hero: 'gale' }] }), f = w.fighters[0]!
    const buf = new Bones(), ray = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => (d.y < -0.01 ? Math.min(max, Math.max(0, o.y / -d.y)) : max)
    let far = 0, n = 0
    for (let dir = 0; dir < 6; dir++) {
      const b = { x: 0, y: 1, z: 0, vx: Math.cos(dir) * 24, vy: 8, vz: Math.sin(dir) * 24, grounded: false }
      f.facing = dir * 1.7
      root.rotation.y = f.facing
      root.position.set(0, 1, 0)
      root.updateMatrixWorld()
      const rag = (actor.rag = new Ragdoll())
      for (let t = 0; t < 20; t++) actor.update(f, null, 1 / 60)
      expect(rag.start(actor.bone, b, 1)).toBe(true)
      for (let t = 0; t < 200; t++) {
        b.vy -= 25 / 60
        b.x += b.vx / 60
        b.y += b.vy / 60
        b.z += b.vz / 60
        if (b.y <= 0) {
          b.y = 0
          b.vy = Math.max(0, -b.vy * 0.3)
          b.vx *= 0.94
          b.vz *= 0.94
          b.grounded = b.vy < 1
        }
        root.position.set(b.x, b.y, b.z)
        root.updateMatrixWorld()
        rag.update(b, 1 / 60, ray)
        actor.update(f, null, 1 / 60)
        check(inside(actor).body, read(inside(actor), buf), `throw ${dir} tick ${t}`)
        // the drawn limbs are where the ragdoll has them: the limits do not have to correct much
        for (const [name, k, root0, r] of [['foot_l', 14, 'thigh_l', 10], ['foot_r', 15, 'thigh_r', 11], ['hand_l', 8, 'upperarm_l', 4], ['hand_r', 9, 'upperarm_r', 5]] as const) {
          n++
          const drawn = actor.bone(name)!.getWorldPosition(new THREE.Vector3()).sub(actor.bone(root0)!.getWorldPosition(new THREE.Vector3()))
          if (drawn.distanceTo(new THREE.Vector3().subVectors(rag.p[k]!, rag.p[r]!)) > 0.25) far++
        }
      }
      rag.stop()
    }
    expect(far / n).toBeLessThan(0.18) // a joint needs time to follow a blow
  }, 60000)

  it('a fast flight: hips and back lead, head, arms and legs stream behind, then he rolls', async () => {
    Ragdoll.chance = 1
    const { actor, root } = await makeActor('ember')
    const w = createWorld({ seed: 1, map: 'greybox', fighters: [{ hero: 'ember' }] }), f = w.fighters[0]!
    f.facing = 0 // he looks to -z
    root.updateMatrixWorld()
    const rag = (actor.rag = new Ragdoll()), b = { x: 0, y: 6, z: 0, vx: 0, vy: 4, vz: 30, grounded: false }
    for (let t = 0; t < 20; t++) actor.update(f, null, 1 / 60)
    root.position.set(0, 6, 0)
    root.updateMatrixWorld()
    expect(rag.start(actor.bone, b, 1)).toBe(true)
    let behind = 0, n = 0
    const fly = (sec: number, see: boolean): void => {
      for (let t = 0; t < sec * 60; t++) {
        b.vy -= 12 / 60
        b.x += b.vx / 60; b.y += b.vy / 60; b.z += b.vz / 60
        root.position.set(b.x, b.y, b.z)
        root.updateMatrixWorld()
        rag.update(b, 1 / 60, (_o, _d, m) => m)
        actor.update(f, null, 1 / 60)
        if (!see) continue
        n++
        const mid = rag.p[1]!.clone().lerp(rag.p[0]!, 0.5)
        const lag = [3, 8, 9, 14, 15].map(i => mid.z - rag.p[i]!.z)
        if (process.env.SHOW && t % 6 === 0) console.log(t, rag.trail.toFixed(2), lag.map(q => q.toFixed(2)).join(' '))
        if (lag.filter(q => q > (0.2)).length >= 4) behind++
      }
    }
    fly(0.25, false)
    fly(0.7, true)
    expect(behind / n).toBeGreaterThan(0.8)
    b.vz = 5
    fly(0.3, false)
    expect(rag.trail).toBeLessThan(0.3)
    Ragdoll.chance = 0.6
  }, 60000)
})
