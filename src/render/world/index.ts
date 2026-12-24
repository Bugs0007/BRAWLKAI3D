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
import { Reactor } from './react'

export type WorldCtx = { level: Level; world: World; atmosphere: Atmosphere; tier: Tier }
export type FrameInfo = { dt: number; time: number; camera: THREE.PerspectiveCamera; player: THREE.Vector3; world: World }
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

export function buildWorldView(ctx: WorldCtx): WorldView {
  const ground = buildNature(ctx)
  const solids = buildArchitecture(ctx)
  const far = buildDistance(ctx)
  const parts: Scenery[] = [ground, solids, far]
  if (ctx.level.name === 'sky-temple') parts.push(buildGorge(ctx), buildMarket(ctx), buildForge(ctx), buildCrystal(ctx), buildArena(ctx))
  const group = new THREE.Group()
  group.name = 'world'
  for (const p of parts) group.add(p.group)
  const react = new Reactor(ctx, ground.live)
  group.add(react.group)
  return {
    group, ground, solids,
    update: f => {
      react.update(f)
      parts.forEach(p => p.update(f))
    },
    onEvents: (e, w) => {
      react.onEvents(e, w)
      solids.onEvents?.(e, w)
    },
    terrainChanged: () => parts.forEach(p => p.terrainChanged?.()),
  }
}
