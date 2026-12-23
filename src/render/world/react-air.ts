// The air answers too: a flock that hides in the trees and flies up at big blasts, and a gust that pollen and petals ride.
import * as THREE from 'three/webgpu'
import { abs, attribute, cos, float, mix, type N, sin, smoothstep, uniform, varying, vec3 } from './nature-tsl'
import { clock } from './nature-common'
import type { Plant } from './nature-trees'

/** last big blast: xyz place, w its start on the clock. The pollen shader reads it. */
export const gust = uniform(new THREE.Vector4(0, -500, 0, -99)) as N
export const gustR = uniform(1) as N
export function gustAt(x: number, y: number, z: number, r: number): void {
  gust.value.set(x, y, z, clock.value)
  gustR.value = r
}

const N_BIRDS = 16
/** birds of the island: out of sight until something loud happens. All motion is in the shader. */
export class Flock {
  readonly mesh: THREE.Mesh
  private from = uniform(new THREE.Vector4(0, -500, 0, -99)) as N
  private away = uniform(new THREE.Vector3(1, 0, 0)) as N
  private wait = 0
  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.35, -1, 0, -0.12, 0, 0, -0.35, 0, 0, 0.35, 1, 0, -0.12, 0, 0, 0.55, -0.13, 0, -0.1, 0.13, 0, -0.1, 0, 0, -0.65, 0.13, 0, -0.1, -0.13, 0, -0.1], 3))
    const a = new Float32Array(N_BIRDS * 4)
    for (let i = 0; i < a.length; i++) a[i] = ((i * 0.61803 + (i % 4) * 0.27) % 1)
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4))
    g.instanceCount = N_BIRDS
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
    const A: N = attribute('iA', 'vec4'), p: N = attribute('position', 'vec3')
    const t = clock.sub(this.from.w).sub(A.x.mul(0.7)).max(0)
    const seen = smoothstep(0, 0.15, t).mul(smoothstep(11, 8, t))
    // up and away in a loose spiral
    const an = A.y.mul(6.28).add(t.mul(0.35)), out = t.mul(2.2).add(1)
    const dir = this.away
    const at = this.from.xyz.add(vec3(cos(an).mul(out), t.mul(4.2).sub(t.mul(t).mul(0.13)).add(A.z.mul(2)), sin(an).mul(out))).add(dir.mul(t.mul(t).mul(0.55).add(t.mul(2))))
    const h = vec3(dir.x.add(sin(an).mul(-0.4)), 0, dir.z.add(cos(an).mul(0.4))).normalize(), side = vec3(h.z, 0, h.x.negate())
    const flap = sin(t.mul(A.w.mul(5).add(19)).add(A.x.mul(20))).mul(0.65).add(0.15), s = A.z.mul(0.2).add(0.42).mul(seen)
    m.positionNode = at.add(side.mul(p.x.mul(s))).add(h.mul(p.z.mul(s))).add(vec3(0, abs(p.x).mul(flap).mul(s), 0))
    m.colorNode = mix(vec3(0.95, 0.93, 0.92), vec3(0.16, 0.15, 0.22), varying(smoothstep(0.35, 0.95, abs(p.x))))
    void float
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.name = 'flock'
  }
  scare(x: number, y: number, z: number, plants: Plant[]): void {
    if (this.wait > 0) return
    let best = 34, at: Plant | null = null
    for (const p of plants) {
      if (p.bush || p.state[0] > 0.3) continue
      const d = Math.hypot(p.x - x, p.z - z)
      if (d < best) { best = d; at = p }
    }
    if (!at) return
    this.wait = 9
    this.from.value.set(at.x, at.y + at.h, at.z, clock.value)
    const l = Math.hypot(at.x - x, at.z - z) || 1
    this.away.value.set((at.x - x) / l, 0, (at.z - z) / l)
    void y
  }
  update(dt: number): void {
    this.wait -= dt
  }
}
