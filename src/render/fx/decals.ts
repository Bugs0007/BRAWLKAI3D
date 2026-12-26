// Marks on the ground that follow its shape and fade: scorch, cracks, frost, wet, dust, rune.
// Every mark is a small grid laid on the heightfield, so it never floats or cuts through a slope.
import * as THREE from 'three/webgpu'
import { at4, uTime, type Nd, tsl } from './gpu'
import { decalAtlas } from './noise'
import type { RGB } from './palette'

const { Discard, Fn, float, If, saturate, smoothstep, texture, transformNormalToView, vec2, vec3, vec4 } = tsl

const G = 10
const V = (G + 1) * (G + 1)
const STRIDE = 16

export type DecalSpec = {
  tile: number
  r: number
  life: number
  color: RGB
  alpha?: number
  glow?: RGB
  /** seconds the glow stays */
  glowLife?: number
  rot?: number
  /** seconds to grow in */
  grow?: number
}

function material(): THREE.MeshLambertNodeMaterial {
  const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
  const P = at4('dP'), U = at4('dU'), C = at4('dC'), E = at4('dE')
  m.positionNode = P.xyz as never
  m.normalNode = transformNormalToView(vec3(0, 1, 0)) as never
  const age = uTime.sub(U.z) as Nd
  const q = U.xy
  const col = P.w.mod(3).floor(), row = P.w.div(3).floor()
  const tex = Fn(() => texture(decalAtlas(), vec2(q.x.add(col).div(3), q.y.add(row).div(2))))() as Nd
  const c = q.sub(0.5).length().mul(2)
  const grown = smoothstep(c.sub(0.12), c, age.div(0.14).add(0.1))
  const life = U.w.abs()
  const fade = saturate(life.sub(age).div(life.mul(0.35)))
  const glow = saturate(float(1).sub(age.div(E.w.max(0.01))))
  m.colorNode = Fn(() => {
    const a = saturate(tex.r.mul(C.w).add(tex.g.mul(glow).mul(E.w.greaterThan(0).select(1, 0)))).mul(fade).mul(grown)
    If(a.lessThan(0.01), () => {
      Discard()
    })
    return vec4(C.xyz, a)
  })() as never
  m.emissiveNode = E.xyz.mul(tex.g).mul(glow.mul(glow)).mul(grown) as never
  return m
}

export class Decals {
  readonly mesh: THREE.Mesh
  private arr: Float32Array
  private buf: THREE.InterleavedBuffer
  private next = 0
  /** ground height at a point, near a given height; null = nothing there */
  ground: (x: number, z: number, y: number) => number | null = (_x, _z, y) => y

  /** the real floor (terrain or box) under a point */
  floor: (x: number, z: number, y: number) => number | null = (_x, _z, y) => y

  constructor(readonly cap: number) {
    this.arr = new Float32Array(cap * V * STRIDE)
    this.buf = new THREE.InterleavedBuffer(this.arr, STRIDE)
    const geo = new THREE.BufferGeometry()
    ;['dP', 'dU', 'dC', 'dE'].forEach((n, i) => geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    geo.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0))
    const nor = new Float32Array(cap * V * 3)
    for (let i = 0; i < cap * V; i++) nor[i * 3 + 1] = 1
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
    const idx: number[] = []
    for (let s = 0; s < cap; s++) for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const a = s * V + j * (G + 1) + i
      idx.push(a, a + G + 1, a + 1, a + 1, a + G + 1, a + G + 2)
    }
    geo.setIndex(idx)
    for (let i = 0; i < cap * V; i++) this.arr[i * STRIDE + 1] = -500
    this.mesh = new THREE.Mesh(geo, material())
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.renderOrder = 1
  }

  add(x: number, y: number, z: number, o: DecalSpec): void {
    const base = this.floor(x, z, y)
    if (base === null) return // in the air: no mark
    y = base
    const s = this.next
    this.next = (this.next + 1) % this.cap
    const rot = o.rot ?? Math.random() * 6.283
    const c = Math.cos(rot), n = Math.sin(rot)
    const d = this.arr
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) {
      const k = (s * V + j * (G + 1) + i) * STRIDE
      const u = i / G, v = j / G
      const lx = (u - 0.5) * 2 * o.r, lz = (v - 0.5) * 2 * o.r
      const px = x + lx * c - lz * n, pz = z + lx * n + lz * c
      d[k] = px
      const g = this.ground(px, pz, y)
      const on = g === null ? 0 : 1 // over an edge the mark fades out
      d[k + 1] = (g ?? y) + 0.025 + (s % 8) * 0.0015
      d[k + 2] = pz
      d[k + 3] = o.tile + 0.01
      d[k + 4] = u
      d[k + 5] = v
      d[k + 6] = uTime.value
      d[k + 7] = o.life
      d[k + 8] = o.color[0]
      d[k + 9] = o.color[1]
      d[k + 10] = o.color[2]
      d[k + 11] = (o.alpha ?? 1) * on
      d[k + 12] = (o.glow?.[0] ?? 0) * on
      d[k + 13] = (o.glow?.[1] ?? 0) * on
      d[k + 14] = (o.glow?.[2] ?? 0) * on
      d[k + 15] = o.glow ? (o.glowLife ?? 1) : 0
    }
    this.buf.addUpdateRange(s * V * STRIDE, V * STRIDE)
    this.buf.needsUpdate = true
  }

  private turn = 0
  /** Once per frame: look at a few marks. What they lie on may be gone: a roof that fell, a wall that broke. A mark never stays in the air. */
  check(n = 4): void {
    const d = this.arr, now = uTime.value
    for (let q = 0; q < this.cap && n > 0; q++) {
      const s = (this.turn = (this.turn + 1) % this.cap), k0 = s * V * STRIDE
      if (now - d[k0 + 6]! > Math.abs(d[k0 + 7]!) || d[k0 + 1]! < -400) continue
      n--
      this.fit(s)
    }
  }
  /** Lay one mark on what is there now. */
  private fit(s: number, x = 0, z = 0, r = 1e9): void {
    const d = this.arr
    let moved = false, held = 0, all = 0
    for (let v = 0; v < V; v++) {
      const k = (s * V + v) * STRIDE
      if (d[k + 11]! === 0 && d[k + 12]! === 0 && d[k + 13]! === 0 && d[k + 14]! === 0) continue
      const px = d[k]!, pz = d[k + 2]!
      all++
      if (Math.abs(px - x) > r || Math.abs(pz - z) > r) {
        held++
        continue
      }
      const g = this.ground(px, pz, d[k + 1]!)
      if (g === null || g < d[k + 1]! - 0.75) {
        // the floor under it is gone
        d[k + 11] = d[k + 12] = d[k + 13] = d[k + 14] = 0
        moved = true
        continue
      }
      held++
      const y = g + 0.025 + (s % 8) * 0.0015
      if (y >= d[k + 1]! - 0.03) continue
      d[k + 1] = y
      moved = true
    }
    // only a rest of it is left: away with it
    if (all > 0 && held < V * 0.22 && moved) for (let v = 0; v < V; v++) {
      const k = (s * V + v) * STRIDE
      d[k + 11] = d[k + 12] = d[k + 13] = d[k + 14] = 0
    }
    if (moved) {
      this.buf.addUpdateRange(s * V * STRIDE, V * STRIDE)
      this.buf.needsUpdate = true
    }
  }

  /** The ground was dug: marks near it go down with it. */
  drop(x: number, z: number, r: number): void {
    const d = this.arr
    for (let s = 0; s < this.cap; s++) if (uTime.value - d[s * V * STRIDE + 6]! <= Math.abs(d[s * V * STRIDE + 7]!)) this.fit(s, x, z, r)
  }
}
