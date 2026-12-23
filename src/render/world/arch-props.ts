// Barrels, crates and fireworks crates: three instanced shapes that roll and tumble with the sim bodies.
import * as THREE from 'three/webgpu'
import { PROP_R } from '../../sim/level/living'
import type { World } from '../../sim/world'
import { InstBatch, Q0, UVM } from './arch-inst'
import { barrel, crate, fireworks } from './arch-pieces'

const UP = new THREE.Vector3(0, 1, 0)

export class PropView {
  readonly group = new THREE.Group()
  private kinds: InstBatch[]
  private rot: { q: THREE.Quaternion; rest: THREE.Quaternion }[] = []
  private q = new THREE.Quaternion()
  private ax = new THREE.Vector3()
  private up = new THREE.Vector3()

  constructor(world: World) {
    const n = world.living.props.length + 2
    this.kinds = [new InstBatch(barrel(), n, 'barrels'), new InstBatch(fireworks(), n, 'fireworks'), new InstBatch(crate(), n, 'crates')]
    for (const k of this.kinds) this.group.add(k.mesh)
  }

  update(world: World, dt: number): void {
    for (const k of this.kinds) k.begin()
    const ps = world.living.props
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!
      let r = this.rot[i]
      if (!r) {
        const rest = new THREE.Quaternion().setFromAxisAngle(UP, p.kind === 0 ? i * 1.9 : ((i * 37) % 11) * 0.05 - 0.25)
        r = this.rot[i] = { q: rest.clone(), rest }
      }
      if (p.y < -500 || p.hp <= 0) {
        r.q.copy(r.rest)
        continue
      }
      const R = PROP_R[p.kind]!
      const h = Math.hypot(p.vx, p.vz)
      if (h > 0.6 || Math.abs(p.vy) > 1.5) {
        // roll along the direction of travel
        this.ax.set(p.vz, 0, -p.vx)
        if (h < 0.1) this.ax.set(1, 0, 0)
        r.q.premultiply(this.q.setFromAxisAngle(this.ax.normalize(), (Math.max(h, 1) / R) * dt * 0.8))
      } else {
        // come to rest on the nearest side (a barrel stands up again)
        this.up.set(0, 1, 0).applyQuaternion(r.q)
        this.q.setFromUnitVectors(this.up, UP)
        this.q.slerp(Q0, Math.exp(-7 * dt))
        r.q.premultiply(this.q)
      }
      // the sim body is a sphere with its lowest point at p.y; the shape turns about the sphere centre
      const half = p.kind === 0 ? 0.57 : 0.45
      const s = p.kind === 1 && p.fuse > 0 ? 1 + 0.07 * Math.sin(p.fuse * 1.3) : 1
      this.up.set(0, -half * s, 0).applyQuaternion(r.q)
      const lift = p.y + Math.max(R, half * Math.abs(this.up.y / (half * s)) + (p.kind === 0 ? 0.42 : 0.45) * (1 - Math.abs(this.up.y / (half * s))))
      const hurt = Math.max(0, 1 - p.hp / (p.kind === 0 ? 30 : p.kind === 1 ? 20 : 40))
      const hot = p.fuse > 0 ? 1.6 : 1
      this.kinds[p.kind]!.add(p.x + this.up.x, lift + this.up.y, p.z + this.up.z, s, s, s, 0, r.q, hot, hot, hot, UVM.OWN, 0, hurt, p.fuse > 0 && p.kind !== 2 ? 0.35 : 0, i * 0.37)
    }
    for (const k of this.kinds) k.end()
  }
}
