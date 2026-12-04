// Hitbox view for training: capsules of fighters, shots, melee reach and the
// blasts and beams of this tick. Debug only; reads the sim.
import * as THREE from 'three/webgpu'
import { ACT } from '../sim/fighter'
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'
import { combat as C } from '../sim/combat/tuning'
import { heroDef } from '../data/heroes'
import { currentMove, hitCapsule, moveSec } from '../sim/combat/moves'

export class HitboxView {
  readonly group = new THREE.Group()
  private caps: THREE.LineSegments[] = []
  private spheres: THREE.LineSegments[] = []
  private flashes: { m: THREE.LineSegments; life: number }[] = []
  private capGeo = new THREE.WireframeGeometry(new THREE.CylinderGeometry(C.target_radius, C.target_radius, 1.8, 10, 2))
  private sphGeo = new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 10, 6))
  private mat = new THREE.LineBasicMaterial({ color: 0x45ff7a })
  private pathMat = new THREE.LineBasicMaterial({ color: 0x6aa8ff })
  private shotMat = new THREE.LineBasicMaterial({ color: 0xff4a4a })
  private hitMat = new THREE.LineBasicMaterial({ color: 0xffd23a })
  private queue: SimEvent[] = []
  on = false

  onEvents(events: readonly SimEvent[]): void {
    if (!this.on) return
    for (const e of events) if (e.kind === 'blast' || e.kind === 'beam') this.queue.push(e)
  }

  private sph(k: number, mat: THREE.Material): THREE.LineSegments {
    let s = this.spheres[k]
    if (!s) {
      s = new THREE.LineSegments(this.sphGeo, mat)
      this.group.add(s)
      this.spheres[k] = s
    }
    s.material = mat
    s.visible = true
    return s
  }

  update(world: World, dt: number): void {
    this.group.visible = this.on
    if (!this.on) {
      this.queue.length = 0
      return
    }
    world.fighters.forEach((f, i) => {
      let c = this.caps[i]
      if (!c) {
        c = new THREE.LineSegments(this.capGeo, this.mat)
        this.group.add(c)
        this.caps[i] = c
      }
      c.visible = f.act !== ACT.DEAD
      c.position.set(f.pos.x, f.pos.y + 0.9, f.pos.z)
    })
    let k = 0
    for (const s of world.shots) {
      const m = this.sph(k++, this.shotMat)
      m.position.set(s.x, s.y, s.z)
      m.scale.setScalar(Math.max(0.1, s.r))
    }
    // melee reach in front of a swinging fighter
    for (const f of world.fighters) {
      if (f.act !== ACT.LIGHT) continue
      const hc = heroDef(f.hero).stats
      const reach = 1.9 * hc.reach + C.target_radius
      const m = this.sph(k++, this.hitMat)
      m.position.set(f.pos.x - Math.sin(f.facing) * reach * 0.6, f.pos.y + 1, f.pos.z - Math.cos(f.facing) * reach * 0.6)
      m.scale.setScalar(reach * 0.5)
    }
    // M4 moves: the hit capsules of the running move (yellow while active) and the planned tip paths (blue)
    for (const f of world.fighters) {
      const m = currentMove(f)
      if (!m) continue
      const ts = moveSec(f)
      for (const h of m.hits) {
        const active = ts >= h.t0 && ts < h.t1
        const cp = hitCapsule(f, h, active ? ts : ts < h.t0 ? h.t0 : h.t1)
        const n = active ? 4 : 2
        for (let q = 0; q < n; q++) {
          const u = q / (n - 1)
          const s = this.sph(k++, active ? this.hitMat : this.pathMat)
          s.position.set(cp.a[0] + (cp.b[0] - cp.a[0]) * u, cp.a[1] + (cp.b[1] - cp.a[1]) * u, cp.a[2] + (cp.b[2] - cp.a[2]) * u)
          s.scale.setScalar(active ? cp.r : 0.08)
        }
      }
    }
    for (let j = k; j < this.spheres.length; j++) this.spheres[j]!.visible = false
    for (const e of this.queue) {
      const m = new THREE.LineSegments(this.sphGeo, this.hitMat)
      m.position.set(e.x, e.y, e.z)
      m.scale.setScalar(e.kind === 'blast' ? Math.max(0.3, e.a) : 0.3)
      this.group.add(m)
      this.flashes.push({ m, life: 0.5 })
      if (e.kind === 'beam') {
        const f = world.fighters[e.f]
        if (f) {
          const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(e.x, e.y, e.z), new THREE.Vector3(e.x + f.cdx * e.a, e.y + f.cdy * e.a, e.z + f.cdz * e.a)])
          const l = new THREE.LineSegments(g, this.hitMat)
          this.group.add(l)
          this.flashes.push({ m: l, life: 0.3 })
        }
      }
    }
    this.queue.length = 0
    for (let j = this.flashes.length - 1; j >= 0; j--) {
      const f = this.flashes[j]!
      f.life -= dt
      if (f.life <= 0) {
        this.group.remove(f.m)
        this.flashes.splice(j, 1)
      }
    }
  }
}
