// Shared parts of the effect systems: one uniform clock, instanced buffers, noise lookups.
import * as THREE from 'three/webgpu'
import * as TSL from 'three/tsl'
import { noiseTex } from './noise'

// TSL node types change with every swizzle and operator. The effect shaders use one loose type.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Nd = any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const tsl = TSL as unknown as Record<string, any>
const { attribute, cameraPosition, cameraWorldMatrix, normalize, positionLocal, texture, vec2, vec4 } = tsl
const { uniform } = TSL

/** Effect time in seconds. It follows the view clock, so slow motion and captures work. */
export const uTime = uniform(0)
/** Watch mode: metres from the camera to the fight. Flames nearer than that are drawn as a thin screen, so they do not hide it. 0 = off. */
export const uFocus = uniform(0)
/** True where a pixel of a near flame is left out. before: 0..1, it burns between the lens and a fighter (see.ts, veil) */
export const thin = (world: Nd, before: Nd = tsl.float(0)): Nd => {
  const { dot, float, fract, screenCoordinate, smoothstep } = tsl
  const d = fract(fract(dot(screenCoordinate.xy.floor(), vec2(0.06711056, 0.00583715))).mul(52.9829189))
  const f = float(uFocus)
  // 1 near the camera, 0 from the fight on; the 0.001 keeps it off when uFocus is 0
  const near = float(1).sub(smoothstep(f.mul(0.86), f.add(0.001), toCamLen(world)))
  return d.lessThan(near.mul(0.76).max(before.mul(0.92)).mul(f.greaterThan(0.01).select(1, 0)))
}
/** Unit vector to the sun, for the lit clouds. */
export const uSun = uniform(new THREE.Vector3(-0.6, 0.6, 0.52).normalize())

/** Noise value (rgba) at a point of the tiling texture. */
export const nz = (uv: Nd): Nd => texture(noiseTex(), uv)
/** Same, for vertex shaders. */
export const nzv = (uv: Nd): Nd => texture(noiseTex(), uv).level(0)
export const at4 = (name: string): Nd => attribute(name, 'vec4')

/** One buffer of vec4 attributes per instance. Fill with slot(), then call end() once a frame. */
export class Inst {
  readonly mesh: THREE.Mesh
  readonly a: Float32Array
  readonly stride: number
  n = 0
  private buf: THREE.InstancedInterleavedBuffer
  private geo = new THREE.InstancedBufferGeometry()

  constructor(base: THREE.BufferGeometry, names: string[], readonly cap: number, mat: THREE.Material, order = 2) {
    this.stride = names.length * 4
    this.a = new Float32Array(cap * this.stride)
    this.buf = new THREE.InstancedInterleavedBuffer(this.a, this.stride, 1)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    this.geo.index = base.index
    for (const k of ['position', 'normal', 'uv', 'edge', 'bk']) {
      const at = base.getAttribute(k)
      if (at) this.geo.setAttribute(k, at)
    }
    names.forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    // one instance far below the world until the first frame: the shader and buffers are ready before play
    this.a[1] = -500
    this.geo.instanceCount = 1
    this.mesh = new THREE.Mesh(this.geo, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = order
  }

  begin(): void {
    this.n = 0
  }

  /** Offset of a free instance in `a`, or -1 when full. */
  slot(): number {
    return this.n >= this.cap ? -1 : this.n++ * this.stride
  }

  end(): void {
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.geo.instanceCount = this.n
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, this.n * this.stride)
    this.buf.needsUpdate = true
  }
}

/** Colour is already multiplied by alpha: 'add' effects write alpha 0, solid ones write alpha 1. One draw does both. */
export function premul(m: THREE.NodeMaterial): void {
  m.transparent = true
  m.depthWrite = false
  m.blending = THREE.CustomBlending
  m.blendSrc = THREE.OneFactor
  m.blendDst = THREE.OneMinusSrcAlphaFactor
  m.blendSrcAlpha = THREE.ZeroFactor
  m.blendDstAlpha = THREE.OneFactor
  m.fog = false
}

export const camRight = (): Nd => (cameraWorldMatrix as Nd).mul(vec4(1, 0, 0, 0)).xyz
export const camUp = (): Nd => (cameraWorldMatrix as Nd).mul(vec4(0, 1, 0, 0)).xyz
export const toCam = (p: Nd): Nd => normalize((cameraPosition as Nd).sub(p))
/** Distance to the camera: big things shrink or fade when they are too close. */
export const toCamLen = (p: Nd): Nd => (cameraPosition as Nd).sub(p).length()
/** Noise coordinates on a unit direction, without a seam. */
export const dirUv = (d: Nd): Nd => vec2(d.x.add(d.z.mul(0.73)), d.y.add(d.z.mul(0.41)))
export const local = positionLocal as Nd
