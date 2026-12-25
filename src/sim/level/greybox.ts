// Grey-box test arena (Phase 1). 96 x 96 m heightfield with a hill and a void
// pit, plus boxes: perimeter walls, a wall-kick corridor, a wall-run wall,
// ramps (15, 30, 45, 55 degrees), steps, vault and ledge-grab blocks, a tower
// and platforms over the void.
import { cos, DEG, sin } from '../dmath'
import { makeObb, type Geo, type Heightfield, type Obb } from '../physics/geom'
import type { V3 } from '../vec'

import type { MaterialId } from '../physics/materials'
import type { Landmarks } from './landmarks'
import { NO_LIVING, type LevelLiving } from './living'
import type { Pad, Rail } from './flowlines'
import type { Nav } from './nav'

/** A destructible structure: boxes of one material each, cut into chunks when the world is created. */
export type StructDef = { name: string; parts: { mat: MaterialId; x: number; y: number; z: number; hx: number; hy: number; hz: number; fixed?: boolean }[] }
export type Level = { name: string; geo: Geo; spawns: V3[]; labels: { text: string; at: V3 }[]; living: LevelLiving; structures?: StructDef[]; /** wind pads and slide rails, see flowlines.ts */ pads?: Pad[]; rails?: Rail[]; /** islands and waypoints for bots */ nav?: Nav; /** power orb places [x, z]; the default is in combat-tuning.json */ orbs?: [number, number][]; /** permanent boxes that can break, see landmarks.ts */ landmarks?: Landmarks; /** set on finished maps: the sky and light preset. The renderer then draws the full scenery (src/render/world). Not used by the sim. */ mood?: 'golden' | 'day' | 'night'; /** this level is a copy, k times larger, of raw (scale.ts) */ k?: number; raw?: Level }

export const PIT = { x0: -6, x1: 6, z0: -40, z1: -24, depth: -40 }

function heightfield(): Heightfield {
  const nx = 96
  const nz = 96
  const ox = -48
  const oz = -48
  const h: number[] = []
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = ox + i
      const z = oz + j
      let y = 0
      // hill: smooth cosine bump, 5 m high, radius 12 m
      const dx = x - 28
      const dz = z - 28
      const d = Math.sqrt(dx * dx + dz * dz)
      if (d < 12) y += 2.5 * (1 + cos((d / 12) * 3.141592653589793))
      // void pit
      if (x > PIT.x0 && x < PIT.x1 && z > PIT.z0 && z < PIT.z1) y = PIT.depth
      h.push(y)
    }
  }
  return { ox, oz, cell: 1, nx, nz, h }
}

export function greybox(): Level {
  const obbs: Obb[] = []
  const labels: Level['labels'] = []
  let id = 0
  const box = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw = 0, pitch = 0) =>
    obbs.push(makeObb(id++, { x: cx, y: cy, z: cz }, { x: hx, y: hy, z: hz }, yaw, pitch))
  const label = (text: string, x: number, y: number, z: number) => labels.push({ text, at: { x, y, z } })

  // perimeter
  box(0, 4, -47.5, 48, 4, 0.5)
  box(0, 4, 47.5, 48, 4, 0.5)
  box(-47.5, 4, 0, 0.5, 4, 48)
  box(47.5, 4, 0, 0.5, 4, 48)

  // wall-kick corridor: two walls 3.5 m apart, 12 m high
  box(-21, 6, 0, 0.5, 6, 10)
  box(-16.5, 6, 0, 0.5, 6, 10)
  label('wall-kick corridor', -18.75, 12.5, 0)

  // wall-run wall
  box(5, 2.5, 20, 15, 2.5, 0.3)
  label('wall run', 5, 5.5, 20)

  // ramps, low end toward +z
  const angles = [15, 30, 45, 55]
  for (let k = 0; k < angles.length; k++) {
    const a = angles[k]! * DEG
    const x = 10 + k * 4.5
    box(x, 4 * sin(a), 0, 1.5, 0.25, 4, 0, a)
    label(`${angles[k]} deg`, x, 8 * sin(a) + 1, -4)
  }

  // steps: 0.2, 0.35, 0.5 m
  const steps = [0.2, 0.35, 0.5]
  for (let k = 0; k < steps.length; k++) {
    box(-32, steps[k]! / 2, 2 + k * 3, 1.5, steps[k]! / 2, 1)
    label(`step ${steps[k]} m`, -32, steps[k]! + 0.6, 2 + k * 3)
  }

  // vault and ledge blocks: 1.0, 1.6, 2.4, 3.2 m
  const tops = [1.0, 1.6, 2.4, 3.2]
  for (let k = 0; k < tops.length; k++) {
    box(-32, tops[k]! / 2, -8 - k * 4, 1.5, tops[k]! / 2, 1.2)
    label(`${tops[k]} m`, -32, tops[k]! + 0.6, -8 - k * 4)
  }

  // tower with ledges, 12 m
  box(30, 1.5, -25, 4, 1.5, 4)
  box(31, 4.5, -26, 3, 1.5, 3)
  box(32, 7.5, -27, 2, 1.5, 2)
  box(32.5, 10.5, -27.5, 1.25, 1.5, 1.25)
  box(25.5, 6, -25, 0.6, 6, 0.6) // column beside it for wall kicks
  label('tower', 30, 13, -25)

  // pillars (east side, out of the spawn lane)
  box(26, 3, 8, 0.75, 3, 0.75)
  box(29, 3, 11, 0.75, 3, 0.75)
  box(32, 3, 8, 0.75, 3, 0.75)

  // platforms over the void pit
  box(0, -0.25, -28.5, 1.25, 0.25, 1.25)
  box(-2, -0.25, -32.5, 1.0, 0.25, 1.0)
  box(1.5, -0.25, -36, 1.0, 0.25, 1.0)
  label('void', 0, 2, -32)

  return {
    name: 'greybox',
    geo: { hf: heightfield(), obbs },
    spawns: [
      { x: 0, y: 0, z: 14 },
      { x: 4, y: 0, z: 14 },
      { x: -4, y: 0, z: 14 },
      { x: 8, y: 0, z: 14 },
      // the other side, for team modes (spawn index 4..7)
      { x: 0, y: 0, z: -14 },
      { x: 4, y: 0, z: -14 },
      { x: -4, y: 0, z: -14 },
      { x: 8, y: 0, z: -14 },
    ],
    labels,
    living: NO_LIVING,
  }
}
