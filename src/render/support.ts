// What carries a loose thing? The highest surface under a point: terrain or the top of a box. Render only.
import { nearObbs, terrainAt } from '../sim/physics/geom'
import type { World } from '../sim/world'

/** Height of the floor under (x, y, z), or -99. Tops up to `up` above y count too. */
export function floorBelow(w: World, x: number, y: number, z: number, up = 0.35): number {
  const g = w.geo, t = terrainAt(g.hf, x, z)
  let best = t && t.h > -40 && t.h <= y + 1.2 ? t.h : -99
  for (const i of nearObbs(g, x, z)) {
    const b = g.obbs[i]!, top = b.max.y
    if (top > y + up || top <= best || x < b.min.x || x > b.max.x || z < b.min.z || z > b.max.z) continue
    const dx = x - b.c.x, dz = z - b.c.z
    if (Math.abs(dx * b.ax.x + dz * b.ax.z) > b.half.x + 0.02 || Math.abs(dx * b.az.x + dz * b.az.z) > b.half.z + 0.02) continue
    best = top
  }
  return best
}
