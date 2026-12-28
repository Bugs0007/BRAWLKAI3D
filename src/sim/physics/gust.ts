// The force of a fight on loose things. Every ability moves air: a beam, a shot, a dragon, a storm, the shock when the power leaves
// the hands. This file makes one list of these forces for a tick. The sim moves its debris with it, and the picture moves the ruins
// and the rubble with the same list (render/gusts.ts). Pure: it reads the world and the events of this tick.
import type { World } from '../world'

/** a ball of moving air: its push (metres per second) and how much it throws away from the middle */
export type Gust = { x: number; y: number; z: number; r: number; vx: number; vy: number; vz: number; out: number; /** element 0..6 */ elem: number; most: number }

const BEAM_STEP = 1.7

export function gustsOf(w: World, out: Gust[] = []): Gust[] {
  out.length = 0
  const add = (x: number, y: number, z: number, r: number, vx: number, vy: number, vz: number, away: number, elem = 0, most = 6): void => {
    if (out.length < 90) out.push({ x, y, z, r, vx, vy, vz, out: away, elem, most })
  }
  for (const e of w.events) {
    const f = w.fighters[e.f]
    switch (e.kind) {
      case 'beam': {
        if (!f) break
        // all along the beam, wider at the far end, where it hits the floor or the wall
        for (let s = 1.2; s < e.a; s += BEAM_STEP) add(e.x + f.cdx * s, e.y + f.cdy * s, e.z + f.cdz * s, 1.5 + s * 0.06, f.cdx * 13, f.cdy * 6 + 1.5, f.cdz * 13, 3, 1, 4)
        add(e.x + f.cdx * e.a, e.y + f.cdy * e.a, e.z + f.cdz * e.a, 2.6, f.cdx * 5, 2, f.cdz * 5, 6, 1, 8)
        break
      }
      case 'castgo':
        if (f) add(f.pos.x, f.pos.y + 0.5, f.pos.z, f.cast === 3 || f.cast === 4 ? 4.5 : 2.4, f.cdx * 3, 1, f.cdz * 3, f.cast === 3 || f.cast === 4 ? 7 : 4, 0, 10)
        break
      case 'blast':
        if (e.a > 0.8) add(e.x, e.y, e.z, e.a * 1.15, 0, 0, 0, 5 + Math.min(7, e.a * 0.8), 0, 40)
        break
      case 'pound':
      case 'crater':
      case 'crash':
        add(e.x, e.y + 0.3, e.z, 3.4, 0, 0, 0, 6, 0, 24)
        break
      case 'transform':
        add(e.x, e.y + 0.5, e.z, 8, 0, 3, 0, 4, 0, 40)
        break
      case 'throw':
      case 'splat':
        add(e.x, e.y + 0.5, e.z, 2, 0, 0, 0, 4, 0, 8)
        break
    }
  }
  for (const s of w.shots) {
    const v = Math.min(12, s.speed * 0.42)
    add(s.x, s.y, s.z, 1 + Math.min(2.4, s.r * 1.3), s.dx * v, s.dy * v * 0.4 + 0.8, s.dz * v, 3, s.elem, 5)
  }
  for (const p of w.projs) add(p.x, p.y, p.z, 1.1, p.dx * 8, 0.8, p.dz * 8, 2.5, 0, 4)
  for (const d of w.dragons) {
    const v = Math.min(14, d.speed * 0.5)
    add(d.x, d.y, d.z, 3.6, d.dx * v, d.dy * v * 0.4 + 1.5, d.dz * v, 6, d.elem, 14)
  }
  // storms turn what lies in them and carry it up; other zones throw it out in beats
  for (const z of w.zones) {
    if (z.every <= 0) continue
    const storm = z.elem === 4 || z.elem === 6
    if ((w.tick + z.owner * 3) % (storm ? 5 : 12) !== 0) continue
    add(z.x, z.y, z.z, z.r, 0, storm ? 5 : 2, 0, storm ? -5 : 5, z.elem, 14)
  }
  // who is fast drags things with him: a dash, a flight close to the floor
  for (const f of w.fighters) {
    const v2 = f.vel.x * f.vel.x + f.vel.y * f.vel.y + f.vel.z * f.vel.z
    if (v2 > 30) add(f.pos.x, f.pos.y + 0.5, f.pos.z, v2 > 250 ? 1.9 : 1.1, f.vel.x * 0.5, 0.6, f.vel.z * 0.5, 2, 0, 4)
  }
  return out
}

/** The speed that a loose thing at (x, y, z) gets, or false: it is out of reach. size: 0 light .. 1 heavy. */
export function pushOf(g: Gust, x: number, y: number, z: number, size: number, v: { x: number; y: number; z: number }): boolean {
  const dx = x - g.x, dy = y - g.y, dz = z - g.z, d2 = dx * dx + dy * dy + dz * dz
  if (d2 > g.r * g.r) return false
  const flat = Math.sqrt(dx * dx + dz * dz) || 1, near = 1 - 0.55 * Math.sqrt(d2) / g.r, k = near * (1.15 - 0.6 * size)
  const swirl = g.out < 0 ? 6 * k : 0
  v.x = (g.vx + (dx / flat) * g.out) * k - (dz / flat) * swirl
  v.y = g.vy * k + (2.2 + Math.abs(g.out) * 0.55) * k
  v.z = (g.vz + (dz / flat) * g.out) * k + (dx / flat) * swirl
  return true
}

const list: Gust[] = []
const V = { x: 0, y: 0, z: 0 }
/** The debris of the sim. It is thrown for the eye: for a second it does not hurt (cd), so no ability gets a second hit out of it. */
export function stepGusts(w: World): void {
  const ds = w.phys.debris
  if (ds.length === 0) return
  gustsOf(w, list)
  if (list.length === 0) return
  for (const d of ds) {
    if (!d.alive || d.vx * d.vx + d.vy * d.vy + d.vz * d.vz > 9) continue
    for (const g of list) {
      if (!pushOf(g, d.x, d.y, d.z, Math.min(1, d.r * 2), V)) continue
      d.vx = V.x
      d.vy = V.y
      d.vz = V.z
      d.sleep = 0
      d.cd = 70
      break
    }
  }
}
