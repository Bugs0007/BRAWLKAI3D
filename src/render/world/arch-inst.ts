// Instanced pieces that move or break: chunks, debris, chips, props. One material for all of them; one interleaved
// buffer per geometry (WebGPU allows 8 vertex buffers). Pools are made at load and never grow.
import * as THREE from 'three/webgpu'
import { abs, attribute, cross, Fn, mix, normalLocal, normalize, positionLocal, sin, smoothstep, step, time, varying, vec2, vec3, vec4 } from 'three/tsl'
import { Batch } from './arch-kit'
import { surface } from './arch-tex'

const STRIDE = 19 // pos 3, half 3 + bevel 1, quat 4, colour 3 + uv mode 1, layer, damage, burn, seed
type V = THREE.Node<'vec3'>
type F = THREE.Node<'float'>

/** uv mode: grain along world x, y or z; OWN = the uv of the geometry. */
export const UVM = { X: 0, Y: 1, Z: 2, OWN: 3 } as const

let shared: THREE.MeshStandardNodeMaterial | null = null
function material(): THREE.MeshStandardNodeMaterial {
  if (shared) return shared
  const m = (shared = new THREE.MeshStandardNodeMaterial())
  const iPos = attribute<'vec3'>('iPos', 'vec3')
  const iHalf = attribute<'vec4'>('iHalf', 'vec4')
  const iQuat = attribute<'vec4'>('iQuat', 'vec4')
  const iCol = attribute<'vec4'>('iCol', 'vec4')
  const iInfo = attribute<'vec4'>('iInfo', 'vec4')
  const lb = attribute<'vec4'>('lb', 'vec4')
  const rot = (v: V): V => v.add(cross(iQuat.xyz, cross(iQuat.xyz, v).add(v.mul(iQuat.w))).mul(2)) as unknown as V
  const local = attribute<'vec3'>('position', 'vec3').mul(iHalf.xyz).sub(lb.yzw.mul(iHalf.w)) as unknown as V
  m.positionNode = Fn(() => {
    const n = attribute<'vec3'>('normal', 'vec3').div(iHalf.xyz)
    normalLocal.assign(rot(normalize(n) as unknown as V))
    positionLocal.assign(rot(local).add(iPos))
    return positionLocal
  })()
  // texture coordinates: world space for boxes, so the pattern runs on from chunk to chunk
  const w = iPos.add(local)
  const n = abs(attribute<'vec3'>('normal', 'vec3'))
  const fx = step(0.6, n.x), fy = step(0.6, n.y), fz = step(0.6, n.z)
  const uvX = vec2(w.z, w.y).mul(fx).add(vec2(w.z, w.x).mul(fy)).add(vec2(w.y, w.x).mul(fz))
  const uvY = vec2(w.z, w.y).mul(fx).add(vec2(w.x, w.z).mul(fy)).add(vec2(w.x, w.y).mul(fz))
  const uvZ = vec2(w.y, w.z).mul(fx).add(vec2(w.x, w.z).mul(fy)).add(vec2(w.x, w.y).mul(fz))
  const mode = iCol.w
  const box = mix(mix(uvX, uvY, step(0.5, mode)), uvZ, step(1.5, mode)).mul(0.5)
  const uvn = varying(mix(box, attribute<'vec2'>('uv', 'vec2'), step(2.5, mode)))
  const own = attribute<'vec3'>('color', 'vec3')
  const ground = smoothstep(-0.15, 1.1, w.y).mul(0.42).add(0.58)
  surface(m, {
    uv: uvn as never,
    layer: varying(iInfo.x.add(lb.x)) as never,
    color: varying(own.mul(iCol.rgb).mul(ground)) as never,
    damage: varying(iInfo.y) as never,
    burn: varying(iInfo.z) as never,
    seed: varying(iInfo.w) as never,
    glowPulse: sin(time.mul(7).add(varying(iInfo.w).mul(40))).mul(0.25).add(0.9) as unknown as F as never,
  })
  void vec3
  void vec4
  return m
}

export const Q0 = new THREE.Quaternion()

export class InstBatch {
  readonly mesh: THREE.Mesh
  private buf: THREE.InstancedInterleavedBuffer
  private a: Float32Array
  private geo: THREE.InstancedBufferGeometry
  n = 0
  constructor(src: THREE.BufferGeometry, readonly cap: number, name: string, shadow = true) {
    const g = (this.geo = new THREE.InstancedBufferGeometry())
    for (const k of ['position', 'normal', 'uv', 'color']) g.setAttribute(k, src.getAttribute(k))
    let lb = src.getAttribute('lb')
    if (!lb) {
      const lay = src.getAttribute('lay')
      const d = new Float32Array(lay.count * 4)
      for (let i = 0; i < lay.count; i++) d[i * 4] = lay.getX(i)
      lb = new THREE.BufferAttribute(d, 4)
    }
    g.setAttribute('lb', lb)
    g.setIndex(src.getIndex())
    this.a = new Float32Array(cap * STRIDE)
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, STRIDE, 1)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    const at = (n: string, size: number, off: number): void => void g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, size, off))
    at('iPos', 3, 0)
    at('iHalf', 4, 3)
    at('iQuat', 4, 7)
    at('iCol', 4, 11)
    at('iInfo', 4, 15)
    this.mesh = new THREE.Mesh(g, material())
    this.mesh.frustumCulled = false
    this.mesh.castShadow = shadow
    this.mesh.receiveShadow = true
    this.mesh.name = name
    // warm-up: one copy far below the map, so buffers and shaders exist before play
    this.add(0, -500, 0, 1, 1, 1, 0, Q0, 1, 1, 1, UVM.OWN, 0)
    this.end()
  }
  begin(): void {
    this.n = 0
  }
  add(x: number, y: number, z: number, hx: number, hy: number, hz: number, bevel: number, q: THREE.Quaternion, r: number, g: number, b: number, mode: number, layer: number, damage = 0, burn = 0, seed = 0): void {
    if (this.n >= this.cap) return
    const a = this.a
    let o = this.n++ * STRIDE
    a[o++] = x; a[o++] = y; a[o++] = z
    a[o++] = hx; a[o++] = hy; a[o++] = hz; a[o++] = bevel
    a[o++] = q.x; a[o++] = q.y; a[o++] = q.z; a[o++] = q.w
    a[o++] = r; a[o++] = g; a[o++] = b; a[o++] = mode
    a[o++] = layer; a[o++] = damage; a[o++] = burn; a[o] = seed
  }
  end(): void {
    this.geo.instanceCount = this.n
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, this.n * STRIDE)
    this.buf.needsUpdate = true
  }
}

/** Unit box (-1..1) whose bevel keeps its size in metres when the instance is stretched. */
export function bevelBox(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], lb: number[] = [], col: number[] = [], idx: number[] = []
  for (let a = 0; a < 3; a++) {
    const p = (a + 1) % 3, q = (a + 2) % 3
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
      const v = [0, 0, 0], n = [0, 0, 0], d = [0, 0, 0]
      v[a] = n[a] = s
      v[p] = d[p] = k === 0 || k === 3 ? -1 : 1
      v[q] = d[q] = k < 2 ? -1 : 1
      pos.push(...v)
      nor.push(...n)
      uv.push(v[p]! * 0.5, v[q]! * 0.5)
      lb.push(0, ...d)
      col.push(1, 1, 1)
    }
  }
  const tri = (a: number, b: number, c: number): void => {
    // face outward: compare with the summed normals
    const P = (i: number, k: number): number => pos[i * 3 + k]! * (1 - 0.05 * Math.abs(lb[i * 4 + 1 + k]!))
    const ux = P(b, 0) - P(a, 0), uy = P(b, 1) - P(a, 1), uz = P(b, 2) - P(a, 2), vx = P(c, 0) - P(a, 0), vy = P(c, 1) - P(a, 1), vz = P(c, 2) - P(a, 2)
    const N = (k: number): number => nor[a * 3 + k]! + nor[b * 3 + k]! + nor[c * 3 + k]!
    if ((uy * vz - uz * vy) * N(0) + (uz * vx - ux * vz) * N(1) + (ux * vy - uy * vx) * N(2) < 0) idx.push(a, c, b)
    else idx.push(a, b, c)
  }
  const I = (a: number, s: number, k: number): number => a * 8 + (s > 0 ? 4 : 0) + k
  const quad = (a: number, b: number, c: number, d: number): void => {
    tri(a, b, c)
    tri(a, c, d)
  }
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) quad(I(a, s, 0), I(a, s, 1), I(a, s, 2), I(a, s, 3))
  const ck = (sp: number, sq: number): number => (sp < 0 ? (sq < 0 ? 0 : 3) : sq < 0 ? 1 : 2)
  const vert = (a: number, g: number[]): number => I(a, g[a]!, ck(g[(a + 1) % 3]!, g[(a + 2) % 3]!))
  for (let e = 0; e < 3; e++) for (const sp of [-1, 1]) for (const sq of [-1, 1]) {
    const lo = [0, 0, 0], hi = [0, 0, 0]
    lo[e] = -1
    hi[e] = 1
    lo[(e + 1) % 3] = hi[(e + 1) % 3] = sp
    lo[(e + 2) % 3] = hi[(e + 2) % 3] = sq
    quad(vert((e + 1) % 3, lo), vert((e + 2) % 3, lo), vert((e + 2) % 3, hi), vert((e + 1) % 3, hi))
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(vert(0, [x, y, z]), vert(1, [x, y, z]), vert(2, [x, y, z]))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('lb', new THREE.Float32BufferAttribute(lb, 4))
  g.setIndex(idx)
  return g
}

/** Build a small geometry with the mesh kit (colours and layers are baked in). */
export function kit(f: (b: Batch) => void): THREE.BufferGeometry {
  const b = new Batch()
  f(b)
  return b.geometry()
}
