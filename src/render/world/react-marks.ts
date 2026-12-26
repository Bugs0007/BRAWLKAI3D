// Hit marks on buildings that the sim does not break: soot, frost, wet patches, cracks and chips.
// One instanced quad per mark, drawn by one shader. The pool is fixed; the oldest mark goes first.
import * as THREE from 'three/webgpu'
import { abs, attribute, cross, float, max, mix, type N, smoothstep, step, transformNormalToView, varying, vec2, vec3 } from './nature-tsl'
import { clock, nz } from './nature-common'

const CAP = 72
export const MARK = { SOOT: 0, FROST: 1, WET: 2, CRACK: 3 } as const
const LIFE = [30, 8, 9, 40]

export class HitMarks {
  readonly mesh: THREE.Mesh
  private a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private n = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private t = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4)
  private next = 0
  constructor() {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (let i = 0; i < CAP; i++) { this.a.setXYZW(i, 0, -500, 0, 1); this.n.setXYZW(i, 0, 1, 0, 0); this.t.setXYZW(i, 1, 0, 0, -999) }
    g.setAttribute('mA', this.a); g.setAttribute('mN', this.n); g.setAttribute('mT', this.t)
    for (const b of [this.a, this.n, this.t]) b.setUsage(THREE.DynamicDrawUsage)
    g.instanceCount = CAP
    const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    const A: N = attribute('mA', 'vec4'), M: N = attribute('mN', 'vec4'), T: N = attribute('mT', 'vec4'), p: N = attribute('position', 'vec3')
    const side = cross(M.xyz, T.xyz)
    m.positionNode = A.xyz.add(T.xyz.mul(p.x.mul(A.w))).add(side.mul(p.y.mul(A.w))).add(M.xyz.mul(0.03))
    m.normalNode = transformNormalToView(varying(M.xyz))
    const q: N = varying(p.xy), kind: N = varying(M.w), size: N = varying(A.w), age: N = varying(clock.sub(T.w)), seed: N = varying(T.w.mul(0.37))
    const uv = q.mul(size).mul(0.16).add(vec2(seed, seed.mul(1.7)))
    const n = nz(uv), n2 = nz(uv.mul(3.1))
    const r = q.length().add(n.r.sub(0.5).mul(0.75)).add(n2.g.sub(0.5).mul(0.25))
    const body = smoothstep(0.78, 0.3, r)
    const is = (k: number): N => step(abs(kind.sub(k)), 0.5)
    const life = is(0).mul(LIFE[0]!).add(is(1).mul(LIFE[1]!)).add(is(2).mul(LIFE[2]!)).add(is(3).mul(LIFE[3]!))
    const fade = smoothstep(life, life.mul(0.7), age)
    // cracks run out from the middle, chips open at the hit
    const line = max(smoothstep(0.022, 0.004, abs(n.g.sub(0.5))), smoothstep(0.03, 0.006, abs(n2.r.sub(0.5))).mul(smoothstep(0.55, 0.15, r)))
    const hole = smoothstep(0.24, 0.17, r.add(n2.r.sub(0.5).mul(0.35))), rim = smoothstep(0.34, 0.24, r).mul(hole.oneMinus())
    const cK = max(line.mul(smoothstep(0.8, 0.45, r)), max(hole, rim.mul(0.7)))
    const cC = mix(mix(vec3(0.025, 0.018, 0.018), vec3(0.5, 0.42, 0.34), rim), vec3(0.16, 0.12, 0.1).mul(n2.g.add(0.5)), hole)
    const feather = smoothstep(0.03, 0.0, abs(n2.g.sub(0.5))).mul(0.5).add(n.r.mul(0.5))
    m.colorNode = vec3(0.018, 0.013, 0.014).mul(is(0)).add(mix(vec3(0.4, 0.64, 0.84), vec3(0.95, 1, 1.02), feather).mul(is(1))).add(vec3(0.03, 0.045, 0.06).mul(is(2))).add(cC.mul(is(3)))
    m.opacityNode = body.mul(0.9).mul(is(0)).add(body.mul(0.82).mul(is(1))).add(smoothstep(0.72, 0.6, r).mul(0.5).mul(is(2))).add(cK.mul(is(3))).mul(fade)
    const hot = smoothstep(2.6, 0, age).mul(is(0))
    m.emissiveNode = vec3(3, 0.7, 0.08).mul(hot).mul(smoothstep(0.05, 0.0, abs(n.g.sub(0.5))).add(smoothstep(0.3, 0, r).mul(0.7))).add(vec3(0.06, 0.12, 0.17).mul(is(1)))
    void float
    this.mesh = new THREE.Mesh(g, m)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.renderOrder = 1
    this.mesh.name = 'hit marks'
  }
  /** n: unit normal of the face, t: a unit vector in the face */
  /** the box each mark sits on, and where that box was */
  private on: { b: { c: { x: number; y: number; z: number }; max: { y: number } }; x: number; y: number; z: number }[] = []
  private look = 0
  /** Every frame a few: a mark goes with its wall, it does not stay in the air. */
  check(): void {
    for (let n = 0; n < 6; n++) {
      const i = (this.look = (this.look + 1) % CAP), q = this.on[i]
      if (!q || (Math.abs(q.b.c.x - q.x) < 0.02 && Math.abs(q.b.c.y - q.y) < 0.02 && Math.abs(q.b.c.z - q.z) < 0.02)) continue
      delete this.on[i]
      this.a.setXYZW(i, 0, -500, 0, 0)
      this.a.addUpdateRange(i * 4, 4)
      this.a.needsUpdate = true
    }
  }
  add(kind: number, x: number, y: number, z: number, nx: number, ny: number, nz_: number, tx: number, ty: number, tz: number, r: number, b?: { c: { x: number; y: number; z: number }; max: { y: number } }): void {
    const i = this.next
    if (b) this.on[i] = { b, x: b.c.x, y: b.c.y, z: b.c.z }
    else delete this.on[i]
    this.next = (this.next + 1) % CAP
    this.a.setXYZW(i, x, y, z, r); this.n.setXYZW(i, nx, ny, nz_, kind); this.t.setXYZW(i, tx, ty, tz, clock.value)
    for (const b of [this.a, this.n, this.t]) { b.addUpdateRange(i * 4, 4); b.needsUpdate = true }
  }
}
