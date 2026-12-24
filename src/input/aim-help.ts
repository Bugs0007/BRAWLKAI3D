// Mild aim help for pad and touch: while you attack, the camera turns softly to the nearest
// enemy in front. It only changes the yaw and pitch that go into the Intent. The sim does not know it.
import { BTN } from '../sim/input'

type P = { x: number; y: number; z: number }
export type AimFighter = { id: number; team: number; hp: number; pos: P; owner: number }

/** buttons that start an attack */
export const ATTACKS = BTN.LIGHT | BTN.HEAVY | BTN.SKILL1 | BTN.SKILL2 | BTN.ART1 | BTN.ART2 | BTN.ULT | BTN.SPECIAL

const RANGE = 24
/** half angle of "in front": wide when near, narrow when far */
const NEAR_CONE = 0.95
const FAR_CONE = 0.3
const RATE = 5
const MAX_TURN = 1.7

export const wrap = (a: number): number => {
  a = (a + Math.PI) % (Math.PI * 2)
  return (a < 0 ? a + Math.PI * 2 : a) - Math.PI
}

/** The nearest enemy in front: yaw and pitch error in radians, or null. */
export function aimTarget(yaw: number, pitch: number, me: AimFighter, all: readonly AimFighter[]): { yaw: number; pitch: number; dist: number } | null {
  let best: { yaw: number; pitch: number; dist: number } | null = null
  let score = Infinity
  for (const f of all) {
    if (f.id === me.id || f.team === me.team || f.hp <= 0 || f.owner === me.id) continue
    const dx = f.pos.x - me.pos.x
    const dy = f.pos.y - me.pos.y
    const dz = f.pos.z - me.pos.z
    const d = Math.hypot(dx, dz)
    if (d > RANGE || d < 0.4) continue
    const err = wrap(Math.atan2(-dx, -dz) - yaw)
    const cone = NEAR_CONE + (FAR_CONE - NEAR_CONE) * Math.min(1, d / RANGE)
    if (Math.abs(err) > cone) continue
    // near first, then the one nearer to the crosshair
    const s = d * (1 + 1.5 * Math.abs(err))
    if (s < score) {
      score = s
      best = { yaw: err, pitch: Math.atan2(dy, d) - pitch, dist: d }
    }
  }
  return best
}

/**
 * Camera turn for this frame. look: how much the player turns the camera himself (0..1); his hand wins.
 */
export function aimHelp(yaw: number, pitch: number, look: number, dt: number, me: AimFighter, all: readonly AimFighter[]): { yaw: number; pitch: number } {
  const t = aimTarget(yaw, pitch, me, all)
  const free = 1 - Math.min(1, look * 1.6)
  if (!t || free <= 0) return { yaw: 0, pitch: 0 }
  const k = (1 - Math.exp(-RATE * dt)) * free
  const cap = MAX_TURN * dt * free
  const lim = (v: number): number => Math.max(-cap, Math.min(cap, v))
  // up and down only for enemies clearly above or below, so the view stays level on flat ground
  const p = Math.abs(t.pitch) > 0.35 ? t.pitch - Math.sign(t.pitch) * 0.35 : 0
  return { yaw: Math.abs(t.yaw) < 0.02 ? 0 : lim(t.yaw * k), pitch: lim(p * k * 0.6) }
}
