// Draws the living level: hazards, props, moving and broken solids, craters.
// Fire, raised rock and ice, pools and wards are in fx/livingfx.ts. Reads the sim; never writes it.
import * as THREE from 'three/webgpu'
import type { SimEvent } from '../sim/events'
import { cycleState } from '../sim/level/living'
import type { World } from '../sim/world'
import type { ArenaView } from './arena'
import { hub, type Hub } from './fx/hub'
import { LivingFx } from './fx/livingfx'
import { Vfx } from './vfx'
import { PropView } from './world/arch-props'

export class LivingView {
  readonly group = new THREE.Group()
  private hz: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; i: number }[] = []
  private props: PropView
  // the effect hub belongs to FighterViews, which is made first and opens each frame
  private hub: Hub = hub()
  private vfx = new Vfx(this.hub)
  private fx = new LivingFx(this.hub, this.vfx)
  private queue: SimEvent[] = []
  private static0: number

  constructor(world: World, private arena: ArenaView) {
    this.static0 = world.geo.obbs.length
    const lv = world.level.living
    lv.hazards.forEach((h, i) => {
      if (h.kind === 'mover' || h.kind === 'cannon' || h.kind === 'lava') return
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
    this.props = new PropView(world)
    this.group.add(this.props.group)
  }

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) if (e.kind === 'break' || e.kind === 'crater' || e.kind === 'draw') this.queue.push(e)
  }

  update(world: World, dt: number, _camQ?: THREE.Quaternion): void {
    const lv = world.level.living
    for (const e of this.queue) {
      if (e.kind === 'crater') this.rebuildTerrain(world)
      this.fx.event(e, world)
    }
    this.queue.length = 0
    this.fx.update(world, dt)
    this.vfx.update(dt)
    this.hub.end(dt) // all effects of this frame are in: draw them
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
    // solids: move, hide when gone. Solids raised in play (rock, ice) are drawn by fx/livingfx.ts.
    const obbs = world.geo.obbs, k = world.level.k ?? 1
    for (let i = 0; i < this.static0; i++) {
      const b = obbs[i]!
      if (b.chunk) continue
      const mesh = this.arena.obbMeshes[i]
      if (!mesh) continue
      mesh.position.set(b.c.x / k, b.c.y / k, b.c.z / k)
      mesh.visible = b.c.y > -500
    }
    // props
    this.props.update(world, dt)
  }

  /** A crater changed the heightfield: rewrite the terrain vertices. */
  private rebuildTerrain(world: World): void {
    if (this.arena.onTerrain) return this.arena.onTerrain()
    const hf = world.geo.hf
    const g = this.arena.terrainGeo
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    const w = hf.nx + 1
    for (let j = 0; j <= hf.nz; j++) for (let i = 0; i <= hf.nx; i++) pos.setY(j * w + i, hf.h[j * w + i]!)
    pos.needsUpdate = true
    g.computeVertexNormals()
  }
}
