// One impact function for every collision and attack (docs/PHYSICS.md).
// Energy = 1/2 m v_n^2 in joules. The world takes the energy: chunks near the
// point absorb it (and may break). What is left is the caller's business.
import { damageChunks } from './chunks'
import { hitSolids } from '../level/landmarks'
import type { World } from '../world'

export type ImpactResult = {
  energy: number
  absorbed: number // joules the world took
  broke: number // chunks that broke
  held: boolean // true if nothing broke (the surface held)
}

/**
 * point: where it hits. normal: surface normal (points out of the surface).
 * source: fighter id (or -1). Deterministic: depends only on the world state and the arguments.
 */
export function impact(w: World, x: number, y: number, z: number, nx: number, ny: number, nz: number, energy: number, source: number, radiusMul = 1): ImpactResult {
  if (energy <= 0) return { energy: 0, absorbed: 0, broke: 0, held: true }
  const radius = (0.4 + Math.min(0.9, energy / 80000)) * radiusMul
  // the blow goes into the surface: horizontal throw direction = -normal
  const hl = Math.sqrt(nx * nx + nz * nz)
  const dx = hl > 1e-6 ? -nx / hl : 0
  const dz = hl > 1e-6 ? -nz / hl : 0
  // the point sits on the surface; look a little behind it (into the material)
  const r = damageChunks(w, x - nx * 0.05, y - ny * 0.05, z - nz * 0.05, radius, energy, dx, dz, Math.min(8, Math.sqrt(energy / 400)))
  // thrown bodies break the columns and walls of the landmarks too
  const solid = hitSolids(w, x - nx * 0.1, y - ny * 0.1, z - nz * 0.1, 0.5 * radiusMul, energy / 550, 0, Math.max(0.5, Math.min(6, energy / 8000)))
  w.events.push({ kind: 'impact', f: source, x, y, z, a: energy })
  w.phys.shake = Math.max(w.phys.shake, Math.min(1, energy / 25000))
  return { energy, absorbed: r.absorbed + solid * energy * 0.2, broke: r.broke + solid, held: r.broke + solid === 0 }
}
