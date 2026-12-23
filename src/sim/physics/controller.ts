// Kinematic capsule controller. The move is cut into substeps no longer than
// 0.4 x radius (so a thin wall cannot be skipped), and after each substep the
// capsule is pushed out of every contact (collide and slide):
// - walkable ground (normal.y >= slopeCos) is resolved straight up, so a
//   fighter standing on a slope does not creep down it;
// - walls and steep ground push out along the normal and clip the velocity;
// - a wall contact low enough tries a step-up first.
// After the move, a grounded fighter that walked off a small drop is snapped
// down to the ground (ground snap). Probes find walls and ledges for wall
// kicks, wall runs and ledge grabs.
import { capsuleContacts, type Contact, type Geo } from './geom'
import type { V3 } from '../vec'

export type CtrlParams = {
  radius: number
  height: number
  stepUp: number
  slopeCos: number
  snap: number
}

export type MoveResult = {
  grounded: boolean
  gnx: number
  gny: number
  gnz: number
  /** normal of the last wall touched this move, if any */
  wall: { x: number; y: number; z: number } | null
  ceiling: boolean
  stepped: boolean
  snapped: boolean
  /** how far step-ups pushed the capsule forward beyond its speed (m): the caller takes it back later */
  ahead: number
  /** height gained by step-ups, minus flat steps down (m): the view smooths it */
  rise: number
  /** the hardest contact of this move: speed along its normal before the clip (m/s), and where */
  hit: Hit | null
}
export type Hit = { nx: number; ny: number; nz: number; speed: number; obb: number; px: number; py: number; pz: number }

const scratch: Contact[] = []

/** Remember the contact with the largest closing speed (before the velocity is clipped). */
function noteHit(res: MoveResult, vel: V3, c: Contact): void {
  const sp = -(vel.x * c.nx + vel.y * c.ny + vel.z * c.nz)
  if (sp > 0 && (!res.hit || sp > res.hit.speed)) res.hit = { nx: c.nx, ny: c.ny, nz: c.nz, speed: sp, obb: c.obb, px: c.px, py: c.py, pz: c.pz }
}

function contactsAt(geo: Geo, pos: V3, p: CtrlParams, out: Contact[] = scratch): Contact[] {
  return capsuleContacts(geo, pos.x, pos.y + p.radius, pos.y + p.height - p.radius, pos.z, p.radius, out)
}

function deepest(cs: Contact[]): Contact | null {
  let best: Contact | null = null
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]!
    if (!best || c.depth > best.depth) best = c
  }
  return best
}

/** True if the capsule at pos overlaps anything by more than eps. */
export function overlaps(geo: Geo, pos: V3, p: CtrlParams, eps = 1e-4): boolean {
  const cs = contactsAt(geo, pos, p)
  for (let i = 0; i < cs.length; i++) if (cs[i]!.depth > eps) return true
  return false
}

/**
 * Look for walkable ground below pos within maxDist. Returns the feet height
 * standing on it and its normal, or null. Stops at a non-walkable hit.
 */
export function groundProbe(geo: Geo, pos: V3, p: CtrlParams, maxDist: number): { y: number; nx: number; ny: number; nz: number } | null {
  const stepLen = p.radius * 0.25
  const steps = Math.max(1, Math.ceil(maxDist / stepLen))
  const t: V3 = { x: pos.x, y: pos.y, z: pos.z }
  for (let k = 0; k <= steps; k++) {
    t.y = pos.y - (maxDist * k) / steps
    const cs = contactsAt(geo, t, p)
    let walk: Contact | null = null
    let blocked = false
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i]!
      if (c.depth <= 1e-6) continue
      if (c.ny >= p.slopeCos) {
        if (!walk || c.depth > walk.depth) walk = c
      } else if (c.ny > 0.15 || c.depth > 0.04) blocked = true // a wall that only touches the side does not hide the floor
    }
    if (walk) {
      // settle on it: resolve straight up, twice for a stable rest
      let y = t.y
      for (let it = 0; it < 3; it++) {
        const cs2 = contactsAt(geo, { x: t.x, y, z: t.z }, p)
        const d = deepest(cs2)
        if (!d || d.depth <= 1e-7 || d.ny < p.slopeCos) break
        y += d.depth / d.ny
      }
      return { y, nx: walk.nx, ny: walk.ny, nz: walk.nz }
    }
    if (blocked) return null
  }
  return null
}

/**
 * Step up: raise by stepUp, move a little into the obstacle (so the bottom
 * sphere is over its edge), then settle down onto it. (hx, hz) is the
 * horizontal direction into the obstacle.
 */
function tryStep(geo: Geo, pos: V3, p: CtrlParams, baseY: number, hx: number, hz: number): boolean {
  const fwd = p.radius * 0.6
  const up: V3 = { x: pos.x, y: pos.y + p.stepUp, z: pos.z }
  if (overlaps(geo, up, p)) return false
  up.x += hx * fwd
  up.z += hz * fwd
  if (overlaps(geo, up, p)) return false
  const g = groundProbe(geo, up, p, p.stepUp + 0.02)
  if (!g) return false
  if (g.y - baseY > p.stepUp + 1e-6 || g.y - baseY < 0.01) return false
  pos.x = up.x
  pos.y = g.y
  pos.z = up.z
  return true
}

/**
 * Move a capsule by vel * dt. pos and vel are changed in place: pos is the
 * feet point, vel is clipped by what was hit.
 */
export function moveCapsule(
  geo: Geo,
  pos: V3,
  vel: V3,
  dt: number,
  p: CtrlParams,
  wasGrounded: boolean,
  allowSnap: boolean,
): MoveResult {
  const res: MoveResult = { grounded: false, gnx: 0, gny: 1, gnz: 0, wall: null, ceiling: false, stepped: false, snapped: false, ahead: 0, rise: 0, hit: null }
  const dx = vel.x * dt, dy = vel.y * dt, dz = vel.z * dt
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
  const n = Math.min(24, Math.max(1, Math.ceil(dist / (p.radius * 0.4))))
  for (let s = 0; s < n; s++) {
    // the remaining substeps follow the (clipped) velocity
    const baseY = pos.y
    pos.x += (vel.x * dt) / n
    pos.y += (vel.y * dt) / n
    pos.z += (vel.z * dt) / n
    const canStep = wasGrounded || res.grounded
    for (let it = 0; it < 5; it++) {
      const c = deepest(contactsAt(geo, pos, p))
      if (!c || c.depth <= 1e-7) break
      if (c.ny >= p.slopeCos) {
        pos.y += Math.min(c.depth / c.ny, c.depth * 4)
        res.grounded = true
        res.gnx = c.nx
        res.gny = c.ny
        res.gnz = c.nz
        noteHit(res, vel, c)
        if (vel.y < 0) vel.y = 0
        continue
      }
      if (canStep && c.ny > -0.3 && c.py - baseY <= p.stepUp + 1e-6 && vel.y <= 0.01) {
        const hl = Math.sqrt(c.nx * c.nx + c.nz * c.nz)
        const y0 = pos.y
        if (hl > 1e-6 && tryStep(geo, pos, p, baseY, -c.nx / hl, -c.nz / hl)) {
          res.ahead += p.radius * 0.6
          res.rise += pos.y - y0
          res.stepped = true
          res.grounded = true
          continue
        }
      }
      if (allowSnap && canStep && c.ny > 0 && c.ny < p.slopeCos && vel.y <= 0.01) {
        // on foot against a curb or a steep foot of a wall: it stops him sideways, it does not lift him off the floor
        const hl = Math.sqrt(c.nx * c.nx + c.nz * c.nz)
        if (hl > 0.3) {
          noteHit(res, vel, c)
          const nx = c.nx / hl, nz = c.nz / hl
          const push = Math.min(c.depth / hl, c.depth * 3)
          pos.x += nx * push
          pos.z += nz * push
          const vh = vel.x * nx + vel.z * nz
          if (vh < 0) {
            vel.x -= nx * vh
            vel.z -= nz * vh
          }
          res.wall = { x: c.nx, y: c.ny, z: c.nz }
          continue
        }
      }
      pos.x += c.nx * c.depth
      pos.y += c.ny * c.depth
      pos.z += c.nz * c.depth
      const vd = vel.x * c.nx + vel.y * c.ny + vel.z * c.nz
      noteHit(res, vel, c)
      if (vd < 0) {
        vel.x -= c.nx * vd
        vel.y -= c.ny * vd
        vel.z -= c.nz * vd
      }
      if (c.ny < -0.5) res.ceiling = true
      else res.wall = { x: c.nx, y: c.ny, z: c.nz }
    }
  }
  if (!res.grounded && wasGrounded && allowSnap && vel.y <= 0) {
    const g = groundProbe(geo, pos, p, p.snap)
    if (g) {
      if (g.ny > 0.99 && pos.y - g.y > 0.06) res.rise -= pos.y - g.y
      pos.y = g.y
      vel.y = 0
      res.grounded = true
      res.snapped = true
      res.gnx = g.nx
      res.gny = g.ny
      res.gnz = g.nz
    }
  }
  if (!res.grounded && vel.y <= 0) {
    // resting contact without penetration: look 2 cm down
    const g = groundProbe(geo, pos, p, 0.02)
    if (g && pos.y - g.y < 0.021) {
      res.grounded = true
      res.gnx = g.nx
      res.gny = g.ny
      res.gnz = g.nz
    }
  }
  return res
}

const DIRS8: [number, number][] = [
  [1, 0],
  [0.7071067811865476, 0.7071067811865476],
  [0, 1],
  [-0.7071067811865476, 0.7071067811865476],
  [-1, 0],
  [-0.7071067811865476, -0.7071067811865476],
  [0, -1],
  [0.7071067811865476, -0.7071067811865476],
]

/**
 * Nearest wall within dist of the capsule's chest region. Returns its
 * horizontal-ish normal (|ny| < 0.5) or null.
 */
export function wallProbe(geo: Geo, pos: V3, p: CtrlParams, dist: number): { x: number; y: number; z: number } | null {
  let best: Contact | null = null
  const lo = pos.y + p.height * 0.35
  const hi = pos.y + p.height - p.radius
  const cs: Contact[] = []
  for (let k = 0; k < 8; k++) {
    const d = DIRS8[k]!
    capsuleContacts(geo, pos.x + d[0] * dist, lo, hi, pos.z + d[1] * dist, p.radius, cs)
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i]!
      if (c.obb < 0 && c.ny > 0.5) continue
      if (Math.abs(c.ny) >= 0.5) continue
      if (!best || c.depth > best.depth) best = c
    }
  }
  if (!best) return null
  const l = Math.sqrt(best.nx * best.nx + best.nz * best.nz)
  return { x: best.nx / l, y: 0, z: best.nz / l }
}

/**
 * Ledge in front (fx, fz unit, horizontal): a wall at chest height, free space
 * above it, and walkable ground on top within reach. Returns the top height
 * and the point on it, or null.
 */
export function ledgeProbe(
  geo: Geo,
  pos: V3,
  p: CtrlParams,
  fx: number,
  fz: number,
  maxRise: number,
): { top: number; x: number; z: number } | null {
  const r = p.radius
  const reach = r + 0.3
  const cs: Contact[] = []
  // wall in front at knee to chest height
  capsuleContacts(geo, pos.x + fx * reach, pos.y + 0.3, pos.y + p.height * 0.7, pos.z + fz * reach, r * 0.6, cs)
  let wall = false
  for (let i = 0; i < cs.length; i++) if (cs[i]!.depth > 1e-4 && Math.abs(cs[i]!.ny) < 0.6) wall = true
  if (!wall) return null
  // a small capsule above the top must be free, then probe down for the top
  const ball: CtrlParams = { radius: r * 0.8, height: r * 1.6, stepUp: 0, slopeCos: p.slopeCos, snap: 0 }
  const start: V3 = { x: pos.x + fx * (r + 0.35), y: pos.y + maxRise + 0.05, z: pos.z + fz * (r + 0.35) }
  if (overlaps(geo, start, ball)) return null
  const g = groundProbe(geo, start, ball, maxRise - 0.25)
  if (!g) return null
  // room to stand on top
  const stand: V3 = { x: start.x, y: g.y + 0.02, z: start.z }
  if (overlaps(geo, stand, p)) return null
  return { top: g.y, x: start.x, z: start.z }
}
