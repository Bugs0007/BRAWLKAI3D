// Which events the player feels in the pad (or as a short buzz on a phone).
import { ME } from '../me'
import type { SimEvent } from '../sim/events'

export type Rumble = { strong: number; weak: number; ms: number }

/** The strongest feeling of this tick, or null. Fighter 0 is the player. */
export function rumbleOf(events: readonly SimEvent[], me: { x: number; y: number; z: number }): Rumble | null {
  let r: Rumble | null = null
  const add = (strong: number, weak: number, ms: number): void => {
    if (!r) r = { strong: 0, weak: 0, ms: 0 }
    r.strong = Math.min(1, Math.max(r.strong, strong))
    r.weak = Math.min(1, Math.max(r.weak, weak))
    r.ms = Math.max(r.ms, ms)
  }
  for (const e of events) {
    const mine = e.f === ME.id
    const near = Math.max(0, 1 - Math.hypot(e.x - me.x, e.y - me.y, e.z - me.z) / 26)
    const a = Math.min(1, e.a / 14)
    switch (e.kind) {
      case 'hitfx':
        if (mine) add(0.35 + 0.65 * a, 0.5, 130 + 130 * a)
        else if (e.src === ME.id) add(0.45 * a, 0.35 + 0.4 * a, 70 + 60 * a)
        break
      case 'hit':
        if (mine) add(0.3 + 0.5 * a, 0.3, 120)
        break
      case 'block':
        if (mine) add(0.1, 0.45, 80)
        break
      case 'crit':
        if (mine || e.src === ME.id) add(1, 0.9, 420)
        break
      case 'crash':
        if (mine) add(0.9, 0.5, 260)
        break
      case 'guardbreak':
        if (mine) add(0.9, 0.7, 260)
        break
      case 'blast':
        if (e.a >= 2 && near > 0) add(Math.min(1, 0.2 + e.a * 0.12) * near, 0.4 * near, 180)
        break
      case 'demolish':
        if (near > 0) add(near, 0.6 * near, 480)
        break
      case 'collapse':
      case 'crater':
        if (near > 0) add(0.7 * near, 0.3 * near, 220)
        break
      case 'pound':
        if (near > 0) add(0.7 * near, 0.3 * near, 160)
        break
      case 'dragon':
        if (near > 0) add((e.a === 1 ? 0.5 : 0.95) * near, 0.7 * near, e.a === 1 ? 140 : 420)
        break
      case 'transform':
      case 'orb':
        if (mine) add(1, 1, 520)
        break
      case 'ko':
        if (mine || near > 0.6) add(0.9, 0.6, 380)
        break
      default:
        break
    }
  }
  return r
}
