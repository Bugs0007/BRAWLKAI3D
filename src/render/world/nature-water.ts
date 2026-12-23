// Pond, stream and falls. Depth comes from the live ground texture, so a crater under water gets deeper too.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, dot, float, max, mix, normalize, positionLocal, positionWorld, pow, reflect, smoothstep, step, transformNormalToView, vec2, vec3 } from './nature-tsl'
import { edgeDist, heightAt, POND, streamDist, WATER_Y } from '../../data/maps/sky-temple-layout'
import type { Atmosphere } from '../atmosphere'
import { marks } from './react-field'
import { bedDist, clock, type GroundMap, type N, nz, sstep } from './nature-common'

const pondK = (x: number, z: number): number => Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz)
const northX = (z: number): number => -31 + 3.2 * Math.sin(z * 0.16)
const westZ = (x: number): number => 9 + 2.2 * Math.sin(x * 0.22)

/** water level: flat in the pond, and it follows the bed in the shallow stream */
export function waterY(x: number, z: number): number {
  const p = sstep(1.05, 1.5, pondK(x, z))
  if (p === 0) return WATER_Y
  let s = 0
  const north = x > -38 || z < -4
  for (let k = -2; k <= 2; k++) s += north ? heightAt(northX(z + k * 1.6), z + k * 1.6) : heightAt(x + k * 1.6 < -53 ? -53 : x + k * 1.6, westZ(x + k * 1.6))
  s /= 5
  return WATER_Y + (Math.max(WATER_Y - 0.1, s + 0.13) - WATER_Y) * p
}

/** Ripples that live on the vertices of the water mesh: a small wave simulation. It sleeps when the water is calm. */
export class Waves {
  private h: Float32Array
  private v: Float32Array
  private near: Int32Array
  private live = 0
  readonly attr: THREE.BufferAttribute
  constructor(private pos: number[], ids: Map<number, number>, key: (i: number, j: number) => number, cells: [number, number][]) {
    const n = pos.length / 3
    this.h = new Float32Array(n)
    this.v = new Float32Array(n)
    this.near = new Int32Array(n * 4)
    cells.forEach(([i, j], q) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b], k) => { this.near[q * 4 + k] = ids.get(key(i + a!, j + b!)) ?? q }))
    this.attr = new THREE.BufferAttribute(new Float32Array(n * 3), 3)
    this.attr.setUsage(THREE.DynamicDrawUsage)
  }
  /** push the surface down (amp < 0) or up inside r. False where there is no water. */
  poke(x: number, z: number, r: number, amp: number): boolean {
    const p = this.pos, r2 = r * r
    let hit = false
    for (let q = 0; q < this.h.length; q++) {
      const dx = p[q * 3]! - x, dz = p[q * 3 + 2]! - z, d = (dx * dx + dz * dz) / r2
      if (d >= 1) continue
      this.v[q]! += amp * (1 - d) * (1 - d) * 9
      hit = true
    }
    if (hit) this.live = 260
    return hit
  }
  update(dt: number): void {
    if (this.live <= 0 || dt <= 0) return
    const { h, v, near } = this, n = h.length, a = this.attr.array as Float32Array
    const steps = Math.min(3, Math.max(1, Math.round(dt * 60))), s = Math.min(dt / steps, 1 / 45)
    let e = 0
    for (let k = 0; k < steps; k++) {
      const damp = Math.exp(-0.85 * s)
      for (let q = 0; q < n; q++) {
        const o = q * 4, m = (h[near[o]!]! + h[near[o + 1]!]! + h[near[o + 2]!]! + h[near[o + 3]!]!) * 0.25
        v[q] = (v[q]! + ((m - h[q]!) * 130 - h[q]! * 1.5) * s) * damp
      }
      for (let q = 0; q < n; q++) h[q] = Math.max(-0.35, Math.min(0.5, h[q]! + v[q]! * s))
    }
    for (let q = 0; q < n; q++) {
      const o = q * 4, y = h[q]!
      if (Math.abs(y) + Math.abs(v[q]!) > e) e = Math.abs(y) + Math.abs(v[q]!)
      a[q * 3] = y
      a[q * 3 + 1] = h[near[o]!]! - h[near[o + 1]!]!
      a[q * 3 + 2] = h[near[o + 2]!]! - h[near[o + 3]!]!
    }
    this.live = e < 0.004 ? 0 : this.live
    if (this.live === 0) { h.fill(0); v.fill(0); a.fill(0) }
    this.attr.needsUpdate = true
  }
}

export function buildWater(map: GroundMap, atm: Atmosphere): { mesh: THREE.Mesh; waves: Waves } {
  const pos: number[] = [], uv: number[] = [], flow: number[] = [], bank: number[] = [], index: number[] = []
  const S = 0.5, ids = new Map<number, number>(), cells: [number, number][] = []
  const key = (i: number, j: number): number => (i + 200) * 1000 + j + 200
  const vert = (i: number, j: number): number => {
    const k = key(i, j), got = ids.get(k)
    if (got !== undefined) return got
    const x = i * S, z = j * S, id = pos.length / 3
    ids.set(k, id)
    cells.push([i, j])
    pos.push(x, waterY(x, z), z)
    const north = x > -38 || z < -4
    // metres along the current and across it
    if (north) uv.push(z, x - northX(z))
    else uv.push(x, z - westZ(x))
    flow.push(sstep(1.0, 1.5, pondK(x, z)))
    bank.push(bedDist(x, z))
    return id
  }
  for (let i = -112; i < -48; i++) for (let j = -104; j < 34; j++) {
    const x = (i + 0.5) * S, z = (j + 0.5) * S
    if (edgeDist(x, z) < -0.35 || bedDist(x, z) > 1.1) continue
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1)
    index.push(a, c, b, d, b, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('flow', new THREE.Float32BufferAttribute(flow, 1))
  g.setAttribute('bank', new THREE.Float32BufferAttribute(bank, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  const waves = new Waves(pos, ids, key, cells)
  g.setAttribute('wv', waves.attr)
  void streamDist

  const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false })
  const w: N = positionWorld, xz = w.xz, t = clock, fl: N = attribute('flow', 'float'), uvn: N = attribute('uv', 'vec2')
  const wv: N = attribute('wv', 'vec3')
  m.positionNode = (positionLocal as N).add(vec3(0, wv.x, 0))
  // near frost the surface turns to plates of ice
  const mk = marks(xz)
  const ground = map.node(xz).x
  const depth = max(w.y.sub(ground), 0)
  // calm water: two layers that slide over each other. current: long streaks that run
  const a1 = nz(xz.mul(0.043).add(vec2(t.mul(0.008), t.mul(0.005)))), a2 = nz(xz.mul(0.061).sub(vec2(t.mul(0.006), t.mul(-0.009))))
  const sUv = vec2(uvn.x.mul(0.028).add(t.mul(0.055)), uvn.y.mul(0.1)), s1 = nz(sUv), s2 = nz(vec2(uvn.x.mul(0.05).add(t.mul(0.075)), uvn.y.mul(0.16).add(0.4)))
  const calm = a1.g.add(a2.g).mul(0.5), run = s1.g.add(s2.g).mul(0.5)
  const h = mix(calm, run, fl)
  let c: N = mix(vec3(0.12, 0.42, 0.42), vec3(0.018, 0.17, 0.26), smoothstep(0.08, 0.85, depth))
  c = c.mul(mix(float(0.82), float(1.2), h))
  // light net on the bed
  const net = smoothstep(0.05, 0.0, a1.b.sub(a2.b).abs().add(0.015)).mul(smoothstep(0.02, 0.2, depth))
  c = c.add(vec3(0.22, 0.42, 0.36).mul(net).mul(0.35))
  const V = normalize(cameraPosition.sub(w))
  const plate = nz(xz.mul(0.075).add(0.2)), fine = nz(xz.mul(0.33))
  const ice = smoothstep(0.1, 0.24, mk.y.add(plate.g.sub(0.5).mul(0.3))).mul(step(0.02, mk.y))
  const n = normalize(vec3(wv.y.mul(-1.6), 0, wv.z.mul(-1.6)).mul(ice.oneMinus()).add(vec3(a1.r.sub(a2.r).mul(0.32).add(s1.g.sub(0.5).mul(fl).mul(0.25)), 1, a1.g.sub(a2.g).mul(0.3).add(s2.g.sub(0.5).mul(fl).mul(0.25)))).mul(vec3(ice.mul(-0.85).add(1), 1, ice.mul(-0.85).add(1))))
  const fres = pow(float(1).sub(max(dot(V, n), 0)), 3).mul(0.75).add(0.04)
  c = mix(c, vec3(0.36, 0.52, 0.66), fres)
  // foam: a line at the shore, a second that moves in, streaks in the current
  const ragged = depth.add(h.sub(0.5).mul(0.2)).add(a2.g.sub(0.5).mul(0.08))
  const line = smoothstep(0.1, 0.055, ragged)
  const wave = depth.mul(4.4).add(t.mul(0.16)).add(calm.mul(0.9)).fract()
  const ripple = smoothstep(0.88, 0.94, wave).mul(smoothstep(1, 0.97, wave)).mul(smoothstep(0.5, 0.12, depth)).mul(fl.oneMinus())
  const streak = smoothstep(0.6, 0.72, run).mul(fl).mul(0.55)
  const fall = smoothstep(3.2, 0.2, positionWorld.xz.length().mul(-1).add(55)).mul(smoothstep(0.35, 0.6, run)).mul(fl)
  const crest = smoothstep(0.05, 0.2, wv.yz.length().add(calm.sub(0.5).mul(0.08))).mul(0.75)
  const foam = max(max(max(line, ripple.mul(0.7)), max(streak, fall)), crest).clamp(0, 1).mul(ice.oneMinus())
  c = mix(c, vec3(0.75, 0.86, 0.9), foam)
  const crack = max(smoothstep(0.022, 0.005, plate.g.sub(0.5).abs()), smoothstep(0.02, 0.004, nz(xz.mul(0.028).add(0.6)).g.sub(0.5).abs()))
  const snow = smoothstep(0.45, 0.7, plate.r.add(fine.g.sub(0.5).mul(0.35)))
  c = mix(c, mix(mix(vec3(0.16, 0.42, 0.6), vec3(0.66, 0.86, 0.95), snow.mul(0.8).add(fres.mul(0.4)).min(1)), vec3(0.95, 1, 1.02), crack.mul(0.85)), ice.mul(0.95))
  m.colorNode = c
  const R = reflect(V.negate(), n)
  const gl = pow(max(dot(R, atm.sunDir), 0), 180)
  const tw = nz(xz.mul(0.3).add(vec2(t.mul(0.03), t.mul(-0.021))))
  m.emissiveNode = vec3(1, 0.86, 0.62).mul(gl.mul(2.4).add(pow(max(dot(R, atm.sunDir), 0), 14).mul(step(0.79, tw.g)).mul(1.6)))
  m.normalNode = transformNormalToView(n)
  const alpha = smoothstep(0.0, 0.07, depth).mul(smoothstep(1.0, 0.55, attribute('bank', 'float') as N))
  m.opacityNode = alpha.mul(max(mix(float(0.66), float(0.95), smoothstep(0.1, 0.7, depth)), foam).max(ice.mul(0.97)))
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  mesh.name = 'water'
  mesh.renderOrder = 1
  return { mesh, waves }
}

let fallMat: THREE.Material | null = null
/** falling water: uv.x across 0..1, uv.y metres down, attribute fade 0..1 */
export function fallMaterial(): THREE.Material {
  if (fallMat) return fallMat
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
  const u: N = attribute('uv', 'vec2'), fade: N = attribute('fade', 'float'), wd: N = attribute('wide', 'float')
  const t = clock
  const a = nz(vec2(u.x.mul(wd).mul(0.09), u.y.mul(0.011).sub(t.mul(0.16)))), b = nz(vec2(u.x.mul(wd).mul(0.21).add(0.3), u.y.mul(0.024).sub(t.mul(0.27))))
  const s = a.g.mul(0.6).add(b.r.mul(0.4))
  const edge = smoothstep(0, 0.16, u.x.add(s.sub(0.5).mul(0.12))).mul(smoothstep(1, 0.84, u.x.add(s.sub(0.5).mul(0.12))))
  m.colorNode = mix(mix(vec3(0.24, 0.5, 0.68), vec3(0.55, 0.76, 0.86), smoothstep(0.32, 0.55, s)), vec3(1.05, 1.08, 1.08), smoothstep(0.52, 0.66, s))
  m.opacityNode = edge.mul(fade).mul(mix(float(0.55), float(0.96), smoothstep(0.3, 0.6, s)))
  return (fallMat = m)
}
/** curtain from a point: dir = horizontal way out, width and drop in metres */
export function fallGeometry(list: { x: number; y: number; z: number; dx: number; dz: number; w: number; drop: number; out: number }[]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], fade: number[] = [], wide: number[] = [], index: number[] = []
  for (const f of list) {
    const base = pos.length / 3, NX = 6, NY = 14
    for (let j = 0; j <= NY; j++) {
      const t = j / NY, y = f.drop * t * t, o = f.out * (1 - (1 - Math.min(1, t * 2.2)) ** 2) + f.out * 0.3 * t, w = f.w * (1 + t * 0.55)
      for (let i = 0; i <= NX; i++) {
        const s = i / NX - 0.5, bow = (1 - 4 * s * s) * f.w * 0.12
        pos.push(f.x + f.dx * (o + bow) - f.dz * s * w, f.y - y, f.z + f.dz * (o + bow) + f.dx * s * w)
        uv.push(i / NX, y + t * 4)
        fade.push(1 - sstep(0.55, 1, t))
        wide.push(f.w)
      }
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const a = base + j * (NX + 1) + i, c = a + NX + 1
      index.push(a, c, a + 1, c + 1, a + 1, c)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('fade', new THREE.Float32BufferAttribute(fade, 1))
  g.setAttribute('wide', new THREE.Float32BufferAttribute(wide, 1))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
