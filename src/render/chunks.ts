// Draws the chunk physics (src/sim/physics): one InstancedMesh per material for the
// chunks, one for the debris bodies. Reads the sim only. A damaged chunk is drawn darker
// (cracks), a burning one glows. Dust puffs and camera shake are visual only.
import * as THREE from 'three/webgpu'
import { LIMITS } from '../sim/physics/phys'
import { MATERIAL_IDS } from '../sim/physics/materials'
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'

const COLORS = [0x8a8f99, 0xa04a3a, 0xa5703c, 0x9fd8ff, 0xbfe9ff, 0x6f7782, 0x6b4f35, 0xb8b8b0]
const DUST = [0xb0b0b0, 0xc08070, 0xb5905a, 0xd8f0ff, 0xdff3ff, 0xffd35a, 0x8a6a4a, 0xc8c8c0]

type Puff = { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }

export class ChunkView {
  readonly group = new THREE.Group()
  private inst: THREE.InstancedMesh[] = []
  private debris: THREE.InstancedMesh
  private puffs: Puff[] = []
  private puffGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22)
  private puffMats = COLORS.map((_, i) => new THREE.MeshBasicMaterial({ color: DUST[i], transparent: true, opacity: 0.7, depthWrite: false }))
  private queue: SimEvent[] = []
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private e = new THREE.Euler()
  private v = new THREE.Vector3()
  private s = new THREE.Vector3()
  private c = new THREE.Color()
  /** camera shake amount 0..1 (read by the app) */
  shake = 0

  constructor() {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    MATERIAL_IDS.forEach((id, i) => {
      const glass = id === 'glass'
      const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: id === 'metal' ? 0.4 : 0.9, metalness: id === 'metal' ? 0.7 : 0, transparent: glass || id === 'ice', opacity: glass ? 0.4 : id === 'ice' ? 0.8 : 1 })
      const mesh = new THREE.InstancedMesh(geo, mat, LIMITS.chunks)
      mesh.count = 0
      mesh.castShadow = !glass
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LIMITS.chunks * 3), 3)
      this.c.setHex(COLORS[i]!)
      this.group.add(mesh)
      this.inst.push(mesh)
    })
    this.debris = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), LIMITS.debris)
    this.debris.count = 0
    this.debris.castShadow = true
    this.debris.frustumCulled = false
    this.debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LIMITS.debris * 3), 3)
    this.group.add(this.debris)
    // warm-up: draw one of each far below the arena so the shaders exist before play
    this.m.makeTranslation(0, -500, 0)
    for (const mesh of [...this.inst, this.debris]) {
      mesh.count = 1
      mesh.setMatrixAt(0, this.m)
      mesh.setColorAt(0, this.c)
    }
  }

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) if (e.kind === 'shatter' || e.kind === 'collapse' || e.kind === 'impact' || e.kind === 'splat' || e.kind === 'groundbounce' || e.kind === 'bodyhit') this.queue.push(e)
  }

  private puff(x: number, y: number, z: number, n: number, mat: number, speed: number): void {
    for (let k = 0; k < n && this.puffs.length < 160; k++) {
      const m = new THREE.Mesh(this.puffGeo, this.puffMats[mat] ?? this.puffMats[0]!)
      m.position.set(x, y, z)
      m.scale.setScalar(0.6 + Math.random() * 1.2)
      this.group.add(m)
      const a = Math.random() * 6.283
      const sp = speed * (0.4 + Math.random() * 0.6)
      this.puffs.push({ mesh: m, vx: Math.cos(a) * sp, vy: 0.8 + Math.random() * 2.2, vz: Math.sin(a) * sp, life: 0.9 })
    }
  }

  update(world: World, dt: number): void {
    const p = world.phys
    for (const e of this.queue) {
      if (e.kind === 'shatter') this.puff(e.x, e.y, e.z, 2, e.a | 0, 1.5)
      else if (e.kind === 'collapse') this.puff(e.x, e.y + 0.5, e.z, Math.min(40, 10 + e.a), 7, 5)
      else if (e.kind === 'impact' && e.a > 4000) this.puff(e.x, e.y, e.z, 3, 7, 2)
      else if (e.kind === 'splat' || e.kind === 'groundbounce' || e.kind === 'bodyhit') this.puff(e.x, e.y, e.z, 4, 7, 3)
    }
    this.queue.length = 0
    this.shake = p.shake
    // chunks
    const n = new Array<number>(this.inst.length).fill(0)
    const cols = this.inst.map(m => m.instanceColor!.array as Float32Array)
    for (let i = 0; i < p.chunks.length; i++) {
      const c = p.chunks[i]!
      if (!c.alive) continue
      const mi = c.mat
      const k = n[mi]!++
      this.v.set(c.x, c.y, c.z)
      this.s.set(c.hx * 2, c.hy * 2, c.hz * 2)
      this.m.compose(this.v, this.q.identity(), this.s)
      this.inst[mi]!.setMatrixAt(k, this.m)
      const dmg = 1 - Math.max(0, c.hp / c.maxHp)
      const burn = c.burn > 0 ? Math.min(1, c.burn / 192) : 0
      this.c.setHex(COLORS[mi]!)
      this.c.multiplyScalar(1 - 0.5 * dmg - 0.4 * burn)
      if (burn > 0) this.c.r += 0.25 * burn
      cols[mi]![k * 3] = this.c.r
      cols[mi]![k * 3 + 1] = this.c.g
      cols[mi]![k * 3 + 2] = this.c.b
    }
    this.inst.forEach((mesh, i) => {
      mesh.count = n[i]!
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    })
    // debris bodies
    let nd = 0
    const dc = this.debris.instanceColor!.array as Float32Array
    for (const d of p.debris) {
      if (!d.alive) continue
      this.v.set(d.x, d.y, d.z)
      this.s.setScalar(d.r * 2)
      this.e.set(d.x * 2.3 + d.vy * 0.1, d.z * 1.7, d.y * 2.9)
      this.q.setFromEuler(this.e)
      this.m.compose(this.v, this.q, this.s)
      this.debris.setMatrixAt(nd, this.m)
      this.c.setHex(COLORS[d.mat] ?? 0x888888).multiplyScalar(0.8)
      dc[nd * 3] = this.c.r
      dc[nd * 3 + 1] = this.c.g
      dc[nd * 3 + 2] = this.c.b
      nd++
    }
    this.debris.count = nd
    this.debris.instanceMatrix.needsUpdate = true
    this.debris.instanceColor!.needsUpdate = true
    // dust puffs
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const b = this.puffs[k]!
      b.life -= dt
      b.vy -= 2 * dt
      b.mesh.position.x += b.vx * dt
      b.mesh.position.y += b.vy * dt
      b.mesh.position.z += b.vz * dt
      b.mesh.scale.multiplyScalar(1 + dt * 1.5)
      if (b.life <= 0) {
        this.group.remove(b.mesh)
        this.puffs.splice(k, 1)
      }
    }
  }
}
