// The way back into the fight. A knocked-out fighter is not suddenly there again: near the end of the waiting time his element
// comes together high in the air (nobody can touch him, he cannot do anything), then he dives down beside his enemy.
import { ACT, type Fighter } from '../fighter'
import { atan2, cos, sin } from '../dmath'
import { open, type Spot } from './crit'
import type { World } from '../world'

export const REBIRTH = {
  /** ticks in which the element comes together. They are the last ticks of the waiting time, so nobody waits longer than before */
  form: 66,
  /** metres above the place, and behind it */
  high: 19, back: 11,
  /** he comes down this far from the enemy: a landing that you see, not a hit that you cannot escape */
  beside: 5.2,
  speed: 46,
} as const

/** He begins to form. home: where he returns to when there is no enemy to dive at (training, lessons). */
export function gather(w: World, f: Fighter, home: Spot): void {
  let foe: Fighter | null = null, near = 1e9
  // training and lessons: back to his own place
  if (w.killLimit > 0) for (const o of w.fighters) {
    if (o === f || o.team === f.team || o.clone > 0 || o.act === ACT.DEAD) continue
    const dx = o.pos.x - f.pos.x, dz = o.pos.z - f.pos.z, d = dx * dx + dz * dz
    if (d < near) {
      near = d
      foe = o
    }
  }
  let at: Spot | null = null
  if (foe) {
    // in front of the enemy first, so that he sees it, then around him, then a little farther
    const a0 = atan2(-sin(foe.facing), -cos(foe.facing))
    for (let k = 0; k < 16 && !at; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * ((k + 1) >> 1) * 0.7854, r = REBIRTH.beside + (k >= 8 ? 4 : 0)
      const p = open(w, foe.pos.x + sin(a) * r, foe.pos.z + cos(a) * r)
      if (p && p.y - foe.pos.y < 4 && foe.pos.y - p.y < 14) at = p
    }
  }
  const to = at ?? home
  // he comes from behind his landing place, seen from the enemy: both are in one picture
  let bx = foe && at ? to.x - foe.pos.x : -sin(f.facing), bz = foe && at ? to.z - foe.pos.z : -cos(f.facing)
  const l = Math.sqrt(bx * bx + bz * bz) || 1
  bx /= l
  bz /= l
  const back = at ? REBIRTH.back : 2
  f.pos.x = to.x + bx * back
  f.pos.y = to.y + REBIRTH.high
  f.pos.z = to.z + bz * back
  f.vel.x = f.vel.y = f.vel.z = 0
  f.facing = atan2(bx, bz)
  f.mkx = to.x
  f.mky = to.y
  f.mkz = to.z
  f.born = 1
  f.corpse = 0
  w.events.push({ kind: 'gather', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: f.respawnT })
}

/** He is whole: down he goes. (flow.ts land() makes the landing smash.) */
export function plunge(f: Fighter): void {
  const x = f.mkx - f.pos.x, y = f.mky - f.pos.y, z = f.mkz - f.pos.z, l = Math.sqrt(x * x + y * y + z * z) || 1
  f.state = 'pound'
  f.st = 6 // two ticks of wind
  f.modeX = x / l
  f.modeY = y / l
  f.modeZ = z / l
  f.vel.x = f.vel.y = f.vel.z = 0
  f.gravMul = 1
  f.born = 2
}
