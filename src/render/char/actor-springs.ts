// Swinging hair and cloth: chains of bones with a small Verlet solver. The points live in the world, so running,
// turning and landing move them by themselves. Legs, chest and head push them out, so cloth does not cut the body.
import * as THREE from 'three/webgpu'
import { BI, type Body } from './actor-rig'

/** What tools/make-heroes.py writes on the bones (extras.spring). */
type Cfg = { chain: string; i: number; tail?: [number, number, number]; stiff?: number; drag?: number; grav?: number; limit?: number; wind?: number; hit?: number }

type Link = {
  bone: THREE.Object3D
  parent: number // link index, or -1
  parentBone: number // body bone index when parent is -1
  off: THREE.Vector3 // from the parent joint
  dir: THREE.Vector3 // rest direction to the tail (unit)
  len: number
  stiff: number
  keep: number
  grav: number
  cos: number
  sin: number
  wind: number
  follow: number
  hit: number
  phase: number
  cur: THREE.Vector3 // tail, world
  old: THREE.Vector3
  joint: THREE.Vector3 // model space, this frame
  rot: THREE.Quaternion // model space
}

const STEP = 1 / 90
const a = new THREE.Vector3()
const b = new THREE.Vector3()
const c = new THREE.Vector3()
const g = new THREE.Vector3()
const w = new THREE.Vector3()
const ax = new THREE.Vector3()
const inv = new THREE.Matrix4()
const pq = new THREE.Quaternion()
const dq = new THREE.Quaternion()

type Cap = { from: number; to: number; r: number; kind: number }

export class Springs {
  readonly links: Link[] = []
  private caps: Cap[]
  private last = new THREE.Matrix4()
  private started = false
  private left = 0
  private time = 0
  /** wind of the own speed 0.35 (stands) .. 1 (runs): cloth hangs when nothing moves */
  private air = 0.35
  private readonly capA: THREE.Vector3[]
  private readonly capB: THREE.Vector3[]

  constructor(scene: THREE.Object3D, body: Body, legR: number) {
    const index = new Map<THREE.Object3D, number>()
    scene.traverse(o => {
      const s = o.userData['spring'] as Cfg | undefined
      if (!s) return
      const next = o.children.find(k => k.userData['spring'])
      const t = next ? next.position.clone() : new THREE.Vector3(...(s.tail ?? [0, -0.1, 0]))
      const len = Math.max(0.01, t.length())
      const limit = s.limit ?? 1
      const pi = o.parent ? index.get(o.parent) ?? -1 : -1
      this.links.push({
        bone: o, parent: pi, parentBone: pi < 0 ? BI[o.parent?.name ?? 'pelvis'] ?? 0 : -1, off: o.position.clone(), dir: t.divideScalar(len), len,
        // softer towards the end of a chain, so it whips
        stiff: (s.stiff ?? 0.2) * 900 * (s.i === 0 ? 1 : 0.62 ** s.i), keep: Math.pow(1 - (s.drag ?? 0.25), 60 * STEP), grav: 9.8 * (s.grav ?? 0.5),
        cos: Math.cos(limit), sin: Math.sin(limit), wind: s.wind ?? 0.25, follow: s.chain.startsWith('h_') ? 0.72 : s.hit === 1 ? 0.62 : s.hit === 2 ? 0.45 : 0.25,
        hit: s.hit ?? 0, phase: s.i * 0.9 + s.chain.length * 1.7 + s.chain.charCodeAt(s.chain.length - 1), cur: new THREE.Vector3(), old: new THREE.Vector3(), joint: new THREE.Vector3(), rot: new THREE.Quaternion(),
      })
      index.set(o, this.links.length - 1)
    })
    this.caps = [
      { from: BI['thigh_l']!, to: BI['calf_l']!, r: legR, kind: 1 }, { from: BI['calf_l']!, to: BI['foot_l']!, r: legR * 0.9, kind: 1 },
      { from: BI['thigh_r']!, to: BI['calf_r']!, r: legR, kind: 1 }, { from: BI['calf_r']!, to: BI['foot_r']!, r: legR * 0.9, kind: 1 },
      { from: BI['spine_01']!, to: BI['neck_01']!, r: 0.105, kind: 2 },
    ]
    this.capA = this.caps.map(() => new THREE.Vector3())
    this.capB = this.caps.map(() => new THREE.Vector3())
  }

  reset(): void {
    this.started = false
  }

  /** body: this frame's pose. world: model to world. */
  update(body: Body, world: THREE.Matrix4, dt: number): void {
    inv.copy(world).invert()
    const P = body.pos, R = body.rot
    const place = (l: Link): void => {
      if (l.parent < 0) {
        const k = l.parentBone
        pq.set(R[k * 4]!, R[k * 4 + 1]!, R[k * 4 + 2]!, R[k * 4 + 3]!)
        l.joint.copy(l.off).applyQuaternion(pq)
        l.joint.x += P[k * 3]!
        l.joint.y += P[k * 3 + 1]!
        l.joint.z += P[k * 3 + 2]!
      } else {
        const p = this.links[l.parent]!
        pq.copy(p.rot)
        l.joint.copy(l.off).applyQuaternion(pq).add(p.joint)
      }
    }
    // a respawn or a blink: start again from rest, no whip across the map
    a.setFromMatrixPosition(world)
    b.setFromMatrixPosition(this.last)
    const jump = !this.started || a.distanceToSquared(b) > 9
    if (jump) {
      for (const l of this.links) {
        place(l)
        l.rot.copy(pq)
        l.cur.copy(l.dir).applyQuaternion(pq).multiplyScalar(l.len).add(l.joint).applyMatrix4(world)
        l.old.copy(l.cur)
      }
      this.started = true
      this.left = 0
    } else {
      // cloth goes along with part of the hero's move, the air takes the rest
      a.sub(b)
      for (const l of this.links) {
        l.cur.addScaledVector(a, l.follow)
        l.old.addScaledVector(a, l.follow)
      }
    }
    const speed = jump || dt <= 0 ? 0 : a.length() / dt
    this.air += (0.35 + 0.65 * Math.min(1, speed / 7) - this.air) * (1 - Math.exp(-dt * 5))
    this.last.copy(world)
    for (let k = 0; k < this.caps.length; k++) {
      const cp = this.caps[k]!
      this.capA[k]!.fromArray(P as unknown as number[], cp.from * 3)
      this.capB[k]!.fromArray(P as unknown as number[], cp.to * 3)
    }
    this.left = Math.min(this.left + dt, STEP * 5)
    let steps = Math.floor(this.left / STEP)
    this.left -= steps * STEP
    this.time += dt
    const gust = 0.6 + 0.4 * Math.sin(this.time * 0.9) * Math.sin(this.time * 0.37 + 1)
    // one pass per step over all links; the last pass (or the only one) also writes the bones
    const passes = Math.max(1, steps)
    for (let s = 0; s < passes; s++) {
      const move = steps > 0
      for (const l of this.links) {
        place(l) // sets pq = parent rotation
        c.copy(l.dir).applyQuaternion(pq) // rest direction, model
        if (move) {
          a.copy(l.cur)
          b.copy(l.cur).sub(l.old).multiplyScalar(l.keep)
          l.old.copy(l.cur)
          // towards the rest place
          g.copy(c).multiplyScalar(l.len).add(l.joint).applyMatrix4(world).sub(a).multiplyScalar(l.stiff)
          // light cloth falls when the air is still
          g.y -= l.grav * (l.wind > 0.8 ? 2.4 - 1.4 * this.air : 1)
          const f = l.wind * 6 * gust * this.air
          g.x += f * (0.8 + 0.5 * Math.sin(this.time * 3.1 + l.phase))
          g.y += f * 0.35 * Math.sin(this.time * 4.3 + l.phase * 1.3)
          g.z += f * (0.35 + 0.5 * Math.sin(this.time * 2.3 + l.phase * 0.7))
          l.cur.add(b).addScaledVector(g, STEP * STEP)
        }
        w.copy(l.cur).applyMatrix4(inv).sub(l.joint) // model space from here
        if (l.hit) this.push(l)
        const len = w.length() || 1
        w.divideScalar(len)
        // no more than `limit` from rest
        const k = w.dot(c)
        if (k < l.cos) {
          ax.copy(w).addScaledVector(c, -k)
          const m = ax.length() || 1
          w.copy(c).multiplyScalar(l.cos).addScaledVector(ax, l.sin / m)
        }
        l.rot.copy(dq.setFromUnitVectors(c, w)).multiply(pq)
        if (move) l.cur.copy(w).multiplyScalar(l.len).add(l.joint).applyMatrix4(world)
        if (s === passes - 1) l.bone.quaternion.copy(pq.invert()).multiply(l.rot)
      }
      if (steps > 0) steps -= 1
    }
  }

  /** Keep the tail (w, from the joint) out of the legs or the back. */
  private push(l: Link): void {
    for (let k = 0; k < this.caps.length; k++) {
      const cp = this.caps[k]!
      if (cp.kind !== l.hit) continue
      const A = this.capA[k]!
      ax.copy(this.capB[k]!).sub(A)
      a.copy(w).add(l.joint).sub(A)
      const t = Math.max(0, Math.min(1, a.dot(ax) / (ax.lengthSq() || 1)))
      a.addScaledVector(ax, -t)
      const d = a.length()
      if (d < cp.r && d > 1e-4) w.addScaledVector(a, (cp.r - d) / d)
    }
  }
}
