// Ice surf road: one thick strip of ice per rider, with a raised rim and crystals on both sides.
// It pops up under the feet and breaks into shards at the end of its life.
import * as THREE from 'three/webgpu'
import type { World } from '../../sim/world'
import type { Hub } from './hub'
import { iceNodes } from './solids'
import { tsl, type Nd } from './gpu'
import type { Vfx } from '../vfx'

const { attribute, float, min } = tsl

const MAX = 170
/** cross-section, left to right: x and y in metres (y = 0 is the feet) */
const PROFILE: [number, number][] = [[-0.4, -0.42], [-0.86, -0.13], [-0.78, 0.13], [-0.56, 0.035], [0.56, 0.035], [0.78, 0.13], [0.86, -0.13], [0.4, -0.42]]
const BANDS = PROFILE.length - 1
const VS = BANDS * 2

const hash = (n: number): number => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

export class IceRoad {
  readonly mesh: THREE.Mesh
  private pos = new Float32Array(MAX * VS * 3)
  private band = new Float32Array(MAX * VS * 2)
  private geo = new THREE.BufferGeometry()
  private idx: THREE.BufferAttribute
  private broken = new Set<number>()

  constructor(private h: Hub, private vfx: Vfx) {
    for (let i = 0; i < MAX * VS; i++) this.pos[i * 3 + 1] = -500
    for (let s = 0; s < MAX; s++) for (let b = 0; b < BANDS; b++) for (let v = 0; v < 2; v++) {
      const w = Math.hypot(PROFILE[b + 1]![0] - PROFILE[b]![0], PROFILE[b + 1]![1] - PROFILE[b]![1])
      this.band[(s * VS + b * 2 + v) * 2] = v * w
      this.band[(s * VS + b * 2 + v) * 2 + 1] = w
    }
    const p = new THREE.BufferAttribute(this.pos, 3)
    p.setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('position', p)
    this.geo.setAttribute('band', new THREE.BufferAttribute(this.band, 2))
    // flat shading finds the real normal; this one only keeps the shader input complete
    const n = new Float32Array(MAX * VS * 3)
    for (let i = 0; i < MAX * VS; i++) n[i * 3 + 1] = 1
    this.geo.setAttribute('normal', new THREE.BufferAttribute(n, 3))
    this.idx = new THREE.BufferAttribute(new Uint16Array(MAX * BANDS * 6), 1)
    this.idx.setUsage(THREE.DynamicDrawUsage)
    this.geo.setIndex(this.idx)
    this.geo.setDrawRange(0, 6)
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.16, flatShading: true, transparent: true, depthWrite: true, side: THREE.DoubleSide })
    const b = attribute('band', 'vec2') as Nd
    const nodes = iceNodes(min(b.x, b.y.sub(b.x)).add(float(0.012)))
    m.colorNode = nodes.color as never
    m.emissiveNode = nodes.emissive as never
    m.opacityNode = nodes.opacity as never
    this.mesh = new THREE.Mesh(this.geo, m)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = true
  }

  update(world: World): void {
    const h = this.h
    let n = 0, q = 0
    const last = new Map<number, { s: number; x: number; y: number; z: number }>()
    const ix = this.idx.array as Uint16Array
    const put = (owner: number, x: number, y: number, z: number, yaw: number, pitch: number, grow: number, key: number, first: boolean): void => {
      if (n >= MAX) return
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
      const wob = 0.92 + hash(key) * 0.24, wob2 = 0.92 + hash(key + 7) * 0.24
      const s = n++
      for (let b = 0; b < BANDS; b++) for (let v = 0; v < 2; v++) {
        const [px, py0] = PROFILE[b + v]!
        const lx = px * grow * (px < 0 ? wob : wob2)
        const ly = (py0 < 0.05 ? py0 * grow : py0 * (0.6 + hash(key + b) * 0.8) * grow) - (1 - grow) * 0.12
        // right = (cos yaw, 0, -sin yaw), up tilts with the climb
        const i = (s * VS + b * 2 + v) * 3
        this.pos[i] = x + lx * cy + ly * sp * sy
        this.pos[i + 1] = y + ly * cp
        this.pos[i + 2] = z - lx * sy + ly * sp * cy
      }
      const l = last.get(owner)
      if (l && !first && Math.hypot(l.x - x, l.y - y, l.z - z) < 1.3) {
        for (let b = 0; b < BANDS; b++) {
          const a = l.s * VS + b * 2, c = s * VS + b * 2
          ix[q++] = a
          ix[q++] = a + 1
          ix[q++] = c
          ix[q++] = c
          ix[q++] = a + 1
          ix[q++] = c + 1
        }
      }
      last.set(owner, { s, x, y, z })
    }
    let k = -1
    for (const r of world.roads) {
      k++
      if (r.kind !== 0) continue
      const hero = world.fighters[r.owner]?.hero ?? 'tide'
      const life = world.profiles[hero]!.shift.ice_surf.road_life * 60
      const age = world.tick - r.born
      const key = r.born * 8 + r.owner
      if (life - age < 6 + hash(key) * 10) {
        if (!this.broken.has(key)) {
          this.broken.add(key)
          this.vfx.shards(r.x, r.y - 0.1, r.z, 3, 2.2, 0.3, h.groundAt(r.x, r.z, r.y))
          if (k % 3 === 0) this.vfx.steam(r.x, r.y, r.z, 0.3)
        }
        last.delete(r.owner)
        continue
      }
      const u = Math.min(1, age / 9)
      const grow = u < 1 ? 1 + 1.9 * (u - 1) ** 3 + 0.9 * (u - 1) ** 2 : 1
      put(r.owner, r.x, r.y, r.z, r.yaw, r.pitch, Math.max(0.1, grow), key, false)
      // crystals on the rim, one side after the other
      const e = hash(key + 3)
      const sd = (r.born >> 1) % 2 ? 1 : -1
      const cy = Math.cos(r.yaw), sy = Math.sin(r.yaw)
      const s1 = (0.3 + e * 0.42) * grow
      const ox = sd * 0.74
      h.solid[e > 0.5 ? 'crystal0' : 'crystal1'].along(r.x + ox * cy, r.y - 0.14, r.z - ox * sy, sd * (0.5 + e * 0.5) * cy + sy * 0.35, 0.85, -sd * (0.5 + e * 0.5) * sy + cy * 0.35, e * 6, s1 * 1.25, s1, s1 * 1.25, 1, 1, 1)
      if (e > 0.45) h.solid.crystal0.along(r.x - ox * 0.98 * cy, r.y - 0.14, r.z + ox * 0.98 * sy, -sd * 0.8 * cy, 0.7, sd * 0.8 * sy, e * 9, s1 * 0.8, s1 * 0.62, s1 * 0.8, 1, 1, 1)
    }
    // the front of the road is always under the rider
    for (const f of world.fighters) if (f.state === 'icesurf') {
      const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
      put(f.id, f.pos.x, f.rideY, f.pos.z, f.facing, 0, 0.92, world.tick * 0 + 5, false)
      put(f.id, f.pos.x + fx * 0.7, f.rideY - 0.02, f.pos.z + fz * 0.7, f.facing, 0, 0.55, 9, false)
    }
    if (this.broken.size > 400) this.broken.clear()
    this.mesh.visible = q > 0
    if (q === 0) return
    this.geo.setDrawRange(0, q)
    this.idx.needsUpdate = true
    this.geo.getAttribute('position').needsUpdate = true
  }
}
