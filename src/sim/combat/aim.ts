// Aim assist for every attack. An attack looks for the enemy that the fighter means: the one nearest to the middle of his view,
// near ones first. The attack keeps this enemy until it is over: the body turns to him, a leap goes as high and as far as he is,
// a shot bends to him. Who is hunted can still get away: a Shift move, a roll or a break-free makes a shot lose him (shaken).
import { ACT, type Fighter } from '../fighter'
import { atan2, cos, sin } from '../dmath'
import { SHIFT_STATES } from '../movement/flow'
import type { World } from '../world'

export const AIM = {
  /** half angle in which he looks for an enemy, radians. Near him it is wider */
  cone: 0.95,
  nearCone: 1.9,
  near: 6,
  /** a shot bends to its enemy at least this much (homing 1 = 4 / s) */
  bend: 0.95,
  /** a shot nearer than this to an enemy who gets out of the way loses him */
  shake: 4.5,
  /** a burst around the caster: he slides to his enemy during the build-up, from this far away (plus the radius) */
  step: 8,
  stepSpeed: 17,
  /** a strike in a straight line may fly this much longer to reach him */
  longer: 1.8,
  /** storms walk after their enemy, m/s */
  walk: 4.2,
  /** the range of a leap */
  leap: 46,
} as const

/** The enemy that an attack in this direction means, or null. */
export function meant(w: World, f: Fighter, yaw: number, range: number, cone: number = AIM.cone, nearCone: number = AIM.nearCone, near: number = AIM.near, /** metres up or down */ tall = 1e9): Fighter | null {
  const fx = -sin(yaw), fz = -cos(yaw)
  let best: Fighter | null = null, score = 1e9
  for (const t of w.fighters) {
    if (t === f || t.team === f.team || t.act === ACT.DEAD || t.id === f.owner) continue
    const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, d = Math.sqrt(dx * dx + dz * dz)
    if (d > range || Math.abs(t.pos.y - f.pos.y) > tall) continue
    const c = d < 0.4 ? 1 : (dx * fx + dz * fz) / d
    if (c < cos(d < near ? Math.max(cone, nearCone) : cone)) continue
    // 1 in the middle of the view, more to the sides
    const s = (d + Math.abs(t.pos.y - f.pos.y) * 0.4 + 1) * (1 + 1.9 * (1 - c)) * (t.invuln > 30 ? 1.5 : 1)
    if (s < score) {
      score = s
      best = t
    }
  }
  return best
}

/** The enemy of the running skill. He stays the same as long as he stands and is not much too far away. */
export function markOf(w: World, f: Fighter, range: number): Fighter | null {
  const m = f.aimV > 0 ? w.fighters[f.aimV - 1] : undefined
  if (m && m.act !== ACT.DEAD && m.team !== f.team) {
    const dx = m.pos.x - f.pos.x, dz = m.pos.z - f.pos.z
    if (dx * dx + dz * dz <= range * range * 1.45) return m
  }
  const t = meant(w, f, f.aimYaw, range)
  f.aimV = t ? t.id + 1 : 0
  return t
}

/** He gets out of the way just now. */
export const shaken = (t: Fighter): boolean => t.state === 'roll' || SHIFT_STATES[t.state] === true

/** Turn the body of the caster to his enemy. */
export function faceMark(f: Fighter, t: Fighter): void {
  const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z
  if (dx * dx + dz * dz > 0.16) f.facing = atan2(-dx, -dz)
}
