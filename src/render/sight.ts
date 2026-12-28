// The ray of the cameras: how far the lens can look before a wall or the ground stands in the way. Only boxes that the ray can
// touch are really tested, so a camera may ask hundreds of times when it looks for a good place.
import { raycast } from '../sim/physics/geom'
import type { World } from '../sim/world'

type P = { x: number; y: number; z: number }
export type Ray = (o: P, d: P, max: number) => number

/** thin: also posts stand in the way (the film camera: a post before the lens spoils the picture) */
export function sightOf(world: World, thin = false): Ray {
  const near = { hf: world.geo.hf, obbs: [] as typeof world.geo.obbs }
  return (o, d, max) => {
    const list = near.obbs
    list.length = 0
    near.hf = world.geo.hf
    // pillars and walls from skills come and go: the camera does not jump because of them
    const skill = world.living.objs
    for (const b of world.geo.obbs) {
      const h = b.half, x = b.c.x - o.x, y = b.c.y - o.y, z = b.c.z - o.z, r = h.x + h.y + h.z
      const t = Math.max(0, Math.min(max, x * d.x + y * d.y + z * d.z)), ex = x - d.x * t, ey = y - d.y * t, ez = z - d.z * t
      if (ex * ex + ey * ey + ez * ez > r * r) continue
      // nothing thinner than a post: thin things must not make the view jump
      if (!thin && (h.x < 0.3 ? 1 : 0) + (h.y < 0.3 ? 1 : 0) + (h.z < 0.3 ? 1 : 0) > 1) continue
      if (skill.length > 0 && skill.some(q => q.obb >= 0 && world.geo.obbs[q.obb] === b)) continue
      list.push(b)
    }
    const t = raycast(near, o, d, max)
    return t < 0 ? max : t
  }
}

/** The one who is looked at: leaves that he stands in do not count (they are thin there, see.ts). */
export const LEAVES: { at: P | null } = { at: null }
type Leafy = { x: number; y: number; z: number; h: number; r: number; s: number; yaw: number; tip: number; state: readonly number[]; blobs: readonly { x: number; y: number; z: number; r: number }[] }
/** How far a ray goes before it meets the leaves of a tree or a bush. */
export function leavesOf(plants: readonly Leafy[]): Ray {
  const list = plants.map(p => {
    const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
    const b = p.blobs.map(q => ({ x: p.x + (q.x * c + q.z * s) * p.s, y: p.y + q.y * p.s, z: p.z + (q.z * c - q.x * s) * p.s, r: q.r * p.s * 0.98 }))
    // one ball round all of them
    const y = p.y + p.h, r = Math.max(...b.map(q => Math.hypot(q.x - p.x, q.y - y, q.z - p.z) + q.r))
    return { p, b, x: p.x, y, z: p.z, r }
  })
  return (o, d, max) => {
    let best = max
    const at = LEAVES.at
    for (const t of list) {
      const x = t.x - o.x, y = t.y - o.y, z = t.z - o.z, k = Math.max(0, Math.min(best, x * d.x + y * d.y + z * d.z)), ex = x - d.x * k, ey = y - d.y * k, ez = z - d.z * k
      if (ex * ex + ey * ey + ez * ez > t.r * t.r || t.p.tip > 0.2 || t.p.state[0]! > 0.6) continue
      for (const b of t.b) {
        const bx = b.x - o.x, by = b.y - o.y, bz = b.z - o.z, m = bx * d.x + by * d.y + bz * d.z, q = bx * bx + by * by + bz * bz - m * m
        if (q > b.r * b.r) continue
        const w = Math.sqrt(b.r * b.r - q)
        if (m + w < 0 || m - w > best) continue
        if (at && Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z) < b.r + 0.4) continue
        // it begins in the leaves: there is nothing to see from here
        best = Math.max(0.02, m - w)
      }
    }
    return best
  }
}
