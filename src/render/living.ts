// Draws the living level: hazards, props, fire, element objects, moving and
// broken solids, craters and debris. Reads the sim; never writes it. Debris is
// a visual only (the sim keeps no debris bodies).
import * as THREE from 'three/webgpu'
import type { SimEvent } from '../sim/events'
import { cycleState, OBJ } from '../sim/level/living'
import type { World } from '../sim/world'
import { surfaceMat, type ArenaView } from './arena'

type Bit = { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number; max: number }

export class LivingView {
  readonly group = new THREE.Group()
  private hz: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; i: number }[] = []
  private props: THREE.Mesh[] = []
  private fires: THREE.Mesh[] = []
  private extra: THREE.Mesh[] = [] // meshes for obbs created at run time
  private objMeshes = new Map<number, THREE.Mesh>()
  private bits: Bit[] = []
  private queue: SimEvent[] = []
  private bitGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28)
  private fireGeo = new THREE.ConeGeometry(0.6, 1.6, 6)
  private fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a1f })
  private static0: number

  constructor(world: World, private arena: ArenaView) {
    this.static0 = world.geo.obbs.length
    const lv = world.level.living
    lv.hazards.forEach((h, i) => {
      if (h.kind === 'mover' || h.kind === 'cannon') return
      const b = h.box
      const color = h.kind === 'water' ? 0x2a7ac0 : h.kind === 'belt' ? 0x55596a : h.kind === 'lowgrav' ? 0x8f9bff : h.kind === 'laser' ? 0xff3a3a : h.kind === 'fissure' ? 0xffa02a : 0xb02a2a
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: h.kind === 'water' ? 0.6 : h.kind === 'belt' ? 0.9 : 0.0, depthWrite: false })
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2), mat)
      mesh.position.set(b.x, b.y, b.z)
      if (h.kind === 'belt') {
        mesh.scale.y = 0.1
        mesh.position.y = 0.1
      }
      this.group.add(mesh)
      this.hz.push({ mesh, mat, i })
    })
    for (const [g, m] of [[this.fireGeo, this.fireMat], [this.wardGeo, this.zoneMat(OBJ.WARD)], [this.poolGeo, this.zoneMat(OBJ.FROST_POOL)], [this.poolGeo, this.zoneMat(-1)]] as const) {
      const w = new THREE.Mesh(g, m)
      w.position.set(0, -500, 0)
      w.frustumCulled = false
      this.group.add(w)
    }
    // warm-up: the solids a cast can raise (stone, wood, ice) with their shadow pass
    for (const surf of ['stone', 'wood', 'ice']) {
      const w = new THREE.Mesh(this.bitGeo, surfaceMat(surf, this.arena.boxMat))
      w.position.set(0, -500, 0)
      w.castShadow = true
      w.frustumCulled = false
      this.group.add(w)
    }
    // warm-up: each debris material is drawn once far below the arena, so its shader is built before play
    for (const c of [0x7a6248, 0xbfe9ff, 0xb02a1f, 0x8a7a68, 0xa5703c]) {
      const w = new THREE.Mesh(this.bitGeo, this.debrisMat(c))
      w.position.set(0, -500, 0)
      w.frustumCulled = false
      this.group.add(w)
    }
    const pm = [new THREE.MeshStandardMaterial({ color: 0xb02a1f }), new THREE.MeshStandardMaterial({ color: 0xd8c63a }), new THREE.MeshStandardMaterial({ color: 0x9a6a3a })]
    for (const p of world.living.props) {
      const geo = p.kind === 0 ? new THREE.CylinderGeometry(0.45, 0.45, 1.2, 8) : new THREE.BoxGeometry(0.9, 0.9, 0.9)
      const m = new THREE.Mesh(geo, pm[p.kind]!)
      m.castShadow = true
      this.group.add(m)
      this.props.push(m)
    }
  }

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) if (e.kind === 'break' || e.kind === 'crater') this.queue.push(e)
  }

  // one lit material per debris colour, made once (a new material per break was a shader build and a hitch)
  // zone meshes share geometry and one material per kind, all drawn once off screen before play
  private wardGeo = new THREE.SphereGeometry(1, 16, 10)
  private poolGeo = new THREE.CylinderGeometry(1, 1, 0.08, 20)
  private zoneMats = new Map<number, THREE.MeshBasicMaterial>()
  private zoneMat(kind: number): THREE.MeshBasicMaterial {
    const key = kind === OBJ.FROST_POOL || kind === OBJ.WARD ? kind : -1
    let m = this.zoneMats.get(key)
    if (!m) this.zoneMats.set(key, (m = new THREE.MeshBasicMaterial({ color: key === OBJ.FROST_POOL ? 0x8fd6ff : key === OBJ.WARD ? 0xbfe3ee : 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide })))
    return m
  }
  private debrisMats = new Map<number, THREE.MeshStandardMaterial>()
  private debrisMat(color: number): THREE.MeshStandardMaterial {
    let m = this.debrisMats.get(color)
    if (!m) this.debrisMats.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 1 })))
    return m
  }

  private debris(x: number, y: number, z: number, n: number, color: number): void {
    const mat = this.debrisMat(color)
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(this.bitGeo, mat)
      m.position.set(x, y, z)
      m.scale.setScalar(0.5 + Math.random())
      this.group.add(m)
      const a = Math.random() * 6.28
      const sp = 2 + Math.random() * 5
      this.bits.push({ mesh: m, vx: Math.cos(a) * sp, vy: 3 + Math.random() * 5, vz: Math.sin(a) * sp, life: 1.6, max: 1.6 })
    }
  }

  update(world: World, dt: number): void {
    const lv = world.level.living
    for (const e of this.queue) {
      if (e.kind === 'crater') {
        this.rebuildTerrain(world)
        this.debris(e.x, 0.5, e.z, 14, 0x7a6248)
      } else this.debris(e.x, e.y + 0.5, e.z, e.a === 1 ? 10 : 16, e.a === 1 ? 0xbfe9ff : e.a === 2 ? 0xb02a1f : e.a === 3 ? 0x8a7a68 : 0xa5703c)
    }
    this.queue.length = 0
    // hazards: warn and on states
    for (const h of this.hz) {
      const def = lv.hazards[h.i]!
      if (def.kind === 'crusher' || def.kind === 'laser' || def.kind === 'fissure') {
        const st = cycleState(def, world.tick)
        h.mat.opacity = st === 2 ? 0.75 : st === 1 ? 0.25 + 0.15 * Math.sin(world.tick * 0.6) : 0.05
      } else if (def.kind === 'lowgrav') {
        const on = def.on === undefined || def.off === undefined || cycleState({ on: def.on, off: def.off, warn: 0, phase: def.phase ?? 0 }, world.tick) === 2
        h.mat.opacity = on ? 0.18 : 0.0
      }
    }
    // solids: move, hide when gone, create meshes for new ones
    const obbs = world.geo.obbs
    for (let i = 0; i < obbs.length; i++) {
      const b = obbs[i]!
      if (b.chunk) continue
      let mesh: THREE.Mesh | undefined = i < this.static0 ? this.arena.obbMeshes[i] : this.extra[i - this.static0]
      if (!mesh) {
        const g = new THREE.BoxGeometry(b.half.x * 2, b.half.y * 2, b.half.z * 2)
        mesh = new THREE.Mesh(g, surfaceMat(b.surface, this.arena.boxMat))
        mesh.rotation.y = Math.atan2(b.ax.z * -1, b.ax.x)
        mesh.castShadow = true
        this.arena.group.add(mesh)
        this.extra[i - this.static0] = mesh
      }
      mesh.position.set(b.c.x, b.c.y, b.c.z)
      mesh.visible = b.c.y > -500
    }
    // props
    world.living.props.forEach((p, k) => {
      const m = this.props[k]!
      m.visible = p.y > -500 && p.hp > 0
      m.position.set(p.x, p.y + (p.kind === 0 ? 0.6 : 0.45), p.z)
    })
    // fire
    const fs = world.living.fires
    while (this.fires.length < fs.length) {
      const m = new THREE.Mesh(this.fireGeo, this.fireMat)
      this.group.add(m)
      this.fires.push(m)
    }
    this.fires.forEach((m, k) => {
      const f = fs[k]
      m.visible = !!f
      if (f) {
        m.position.set(f.x, f.y + 0.7, f.z)
        const s = 0.8 + 0.3 * Math.sin(world.tick * 0.4 + k)
        m.scale.set(s, 0.8 + 0.5 * Math.sin(world.tick * 0.3 + k * 2), s)
      }
    })
    // zones: frost pool, ward, steam
    const seen = new Set<number>()
    world.living.objs.forEach((o, k) => {
      if (o.kind === OBJ.STONE_WALL || o.kind === OBJ.PILLAR || o.kind === OBJ.ICE_WALL) return
      const key = o.born * 64 + o.owner * 4 + k
      seen.add(key)
      let m = this.objMeshes.get(key)
      if (!m) {
        m = new THREE.Mesh(o.kind === OBJ.WARD ? this.wardGeo : this.poolGeo, this.zoneMat(o.kind))
        m.scale.setScalar(o.kind === OBJ.WARD ? o.r : o.r)
        if (o.kind !== OBJ.WARD) m.scale.y = 1
        this.group.add(m)
        this.objMeshes.set(key, m)
      }
      m.position.set(o.x, o.y + (o.kind === OBJ.WARD ? 0 : 0.05), o.z)
    })
    for (const [k, m] of this.objMeshes) {
      if (!seen.has(k)) {
        this.group.remove(m)
        this.objMeshes.delete(k)
      }
    }
    // debris
    for (let k = this.bits.length - 1; k >= 0; k--) {
      const b = this.bits[k]!
      b.life -= dt
      b.vy -= 18 * dt
      b.mesh.position.x += b.vx * dt
      b.mesh.position.y = Math.max(0.1, b.mesh.position.y + b.vy * dt)
      b.mesh.position.z += b.vz * dt
      b.mesh.rotation.x += dt * 5
      b.mesh.scale.multiplyScalar(b.life < 0.4 ? 0.9 : 1)
      if (b.life <= 0) {
        this.group.remove(b.mesh)
        this.bits.splice(k, 1)
      }
    }
  }

  /** A crater changed the heightfield: rewrite the terrain vertices. */
  private rebuildTerrain(world: World): void {
    const hf = world.geo.hf
    const g = this.arena.terrainGeo
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const w = hf.nx + 1
    for (let j = 0; j <= hf.nz; j++) for (let i = 0; i <= hf.nx; i++) pos.setY(j * w + i, hf.h[j * w + i]!)
    pos.needsUpdate = true
    g.computeVertexNormals()
  }
}
