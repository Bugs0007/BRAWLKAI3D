// Scenery of a finished map. Three modules, one job each. Each reads the level and the sim, never writes.
//   nature.ts        ground surface, grass, flowers, trees, rocks, water
//   architecture.ts  buildings, walls, court, props, lanterns: the look of every solid the players can touch
//   distance.ts      what players see but never reach: floating islands, cliffs, clouds, waterfalls, birds
import * as THREE from 'three/webgpu'
import type { Level } from '../../sim/level/greybox'
import type { World } from '../../sim/world'
import type { Atmosphere } from '../atmosphere'
import type { Tier } from '../quality'
import { buildArchitecture } from './architecture'
import { buildDistance } from './distance'
import { buildNature } from './nature'
import { buildArena } from './isle-arena'
import { buildCrystal } from './isle-crystal'
import { buildForge } from './isle-forge'
import { buildGorge } from './isle-gorge'
import { buildMarket } from './isle-market'
import type { SimEvent } from '../../sim/events'
import { Breaks } from './isle-kit'
import { Reactor } from './react'
import { rawEvents, rawWorld } from './raw-view'
import { gustsOf, type Gust } from '../../sim/physics/gust'
import { chunkView } from '../chunks'
import { Boom } from './arch-boom'
import { pencilAll } from './pencil'

/** level and world: in map units (raw-view.ts). live: the real one, k times larger */
export type WorldCtx = { level: Level; world: World; live: World; atmosphere: Atmosphere; tier: Tier }
export type FrameInfo = { dt: number; time: number; camera: { position: THREE.Vector3 }; player: THREE.Vector3; world: World }
export type Scenery = {
  group: THREE.Group
  update(f: FrameInfo): void
  /** craters: the heightfield changed */
  terrainChanged?(): void
}
/** nature draws the ground, so it also gives the mesh the camera collides with. architecture gives its solids. */
export type Ground = Scenery & { terrain: THREE.Mesh; live: import('./react').LiveNature }
export type Solids = Scenery & {
  /** one entry per level.geo.obbs index; undefined for chunk boxes. Moved and hidden by LivingView. */
  obbMeshes: (THREE.Object3D | undefined)[]
  collidables: THREE.Object3D[]
  /** every tick: walls and roofs that broke */
  onEvents?(events: readonly SimEvent[], world: World): void
}

export type WorldView = { group: THREE.Group; ground: Ground; solids: Solids; update(f: FrameInfo): void; terrainChanged(): void; /** every tick: what happened, so the island can react */ onEvents(events: readonly SimEvent[], world: World): void }

export function buildWorldView(o: Omit<WorldCtx, 'live' | 'level'>): WorldView {
  const live = o.world, k = live.level.k ?? 1
  const ctx: WorldCtx = { ...o, live, level: live.level.raw ?? live.level, world: rawWorld(live) }
  Breaks.begin()
  let solid: World['living']['solid'] | null = null
  const gusts: Gust[] = []
  const ground = buildNature(ctx)
  const solids = buildArchitecture(ctx)
  const far = buildDistance(ctx)
  const parts: Scenery[] = [ground, solids, far]
  if (ctx.level.name === 'sky-temple') parts.push(buildGorge(ctx), buildMarket(ctx), buildForge(ctx), buildCrystal(ctx), buildArena(ctx))
  const group = new THREE.Group()
  group.name = 'world'
  group.scale.setScalar(k)
  for (const p of parts) group.add(p.group)
  pencilAll(group)
  const react = new Reactor(ctx, ground.live), eye = new THREE.Vector3(), me = new THREE.Vector3()
  group.add(react.group)
  return {
    group, ground, solids,
    update: q => {
      const f: FrameInfo = { ...q, camera: { position: eye.copy(q.camera.position).divideScalar(k) }, player: me.copy(q.player).divideScalar(k), world: rawWorld(q.world) }
      react.update(f)
      parts.forEach(p => p.update(f))
    },
    onEvents: (events, real) => {
      const e = rawEvents(events, k), w = rawWorld(real)
      react.onEvents(e, w)
      solids.onEvents?.(e, w)
      gustsOf(real, gusts)
      Boom.current?.gusts(gusts, k)
      chunkView()?.push(gusts)
      for (const q of events) if (q.kind === 'draw' && q.el === 3) {
        const f = real.fighters[q.f]
        if (f) chunkView()?.gather(q.x, q.y, q.z, 5, f.pos.x, f.pos.y + 1, f.pos.z)
      }
      if (solid !== real.living.solid) {
        solid = real.living.solid
        for (const b of Breaks.all) b.reset()
      }
      for (const q of e) {
        const r = q.kind === 'blast' ? q.a * 0.9 : q.kind === 'crater' || q.kind === 'pound' ? Math.max(1.4, q.a * 0.8) : q.kind === 'through' || q.kind === 'splat' ? 1.2 : 0
        if (r > 0.9) for (const b of Breaks.all) b.blast(q.x, q.y, q.z, r)
      }
    },
    terrainChanged: () => {
      if (k !== 1) live.geo.hf.h.forEach((v, i) => void (ctx.level.geo.hf.h[i] = v / k))
      parts.forEach(p => p.terrainChanged?.())
    },
  }
}
