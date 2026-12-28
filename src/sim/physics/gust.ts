// The force of a fight on loose things. Every ability moves air: a beam, a shot, a dragon, a storm, the shock when the power leaves
// the hands. This file makes one list of these forces for a tick. The sim moves its debris with it, and the picture moves the ruins
// and the rubble with the same list (render/gusts.ts). Every force has a number (level/force.ts): a heavy part moves only when the
// force is enough for its mass, so a runner moves crumbs, an ability moves stones, and a super throws a whole ruin apart. Pure: it reads the world and the events of this tick.
import type { World } from '../world'
import { formLevel } from '../abilities/forms'

/** a ball of moving air: its push (metres per second) and how much it throws away from the middle */
export type Gust = { x: number; y: number; z: number; r: number; vx: number; vy: number; vz: number; out: number; /** element 0..6 */ elem: number; most: number; /** see FORCE */ force: number }

const BEAM_STEP = 1.7

export function gustsOf(w: World, out: Gust[] = []): Gust[] {
  out.length = 0
  const add = (x: number, y: number, z: number, r: number, vx: number, vy: number, vz: number, away: number, elem = 0, most = 6, force = 2): void => {
    if (out.length < 90) out.push({ x, y, z, r, vx, vy, vz, out: away, elem, most, force })
  }
  for (const e of w.events) {
    const f = w.fighters[e.f]
    switch (e.kind) {
      case 'beam': {
        if (!f) break
        // all along the beam, wider at the far end, where it hits the floor or the wall
        const p = e.p ?? 2.5, k = Math.min(1.7, 0.75 + p * 0.09), el = e.el ?? 1
        for (let s = 1.2; s < e.a; s += BEAM_STEP) add(e.x + f.cdx * s, e.y + f.cdy * s, e.z + f.cdz * s, 1.7 + s * 0.09, f.cdx * 19 * k, f.cdy * 8 + 2.5, f.cdz * 19 * k, 4 * k, el, 10, p * 2)
        // it washes over the floor where it ends
        add(e.x + f.cdx * (e.a + 0.6), e.y + f.cdy * e.a, e.z + f.cdz * (e.a + 0.6), 3.6 * k, f.cdx * 9 * k, 4, f.cdz * 9 * k, 9 * k, el, 24, p * 2.4)
        break
      }
      case 'castgo':
        if (f) add(f.pos.x, f.pos.y + 0.5, f.pos.z, f.cast === 3 || f.cast === 4 ? 5.5 : 2.6, f.cdx * 3, 1, f.cdz * 3, f.cast === 3 || f.cast === 4 ? 9 : 4, 0, f.cast === 3 || f.cast === 4 ? 40 : 10, f.cast === 3 || f.cast === 4 ? 5 : 1.6 + formLevel(f) * 0.4)
        break
      case 'blast':
        if (e.a > 0.8) {
          const p = e.p ?? 3, big = p >= 9
          // a super: everything in reach leaves the place, the small and the large
          add(e.x, e.y, e.z, e.a * (big ? 1.9 : 1.3), 0, 0, 0, big ? 15 + p * 0.55 : 6 + Math.min(8, e.a * 0.8) + p * 0.5, e.el ?? 0, big ? 420 : 60, p * (big ? 1.25 : 1))
        }
        break
      case 'pound':
      case 'crater':
      case 'crash':
        add(e.x, e.y + 0.3, e.z, 3.4, 0, 0, 0, 7, 0, 30, 2.6 + (f ? formLevel(f) * 0.6 : 0.6))
        break
      case 'transform':
        add(e.x, e.y + 0.5, e.z, 9, 0, 3, 0, 9, 0, 120, 5 + (f ? formLevel(f) * 1.5 : 0))
        break
      case 'boom':
        if (e.a > 1) add(e.x, e.y, e.z, e.a * 1.3, 0, 0, 0, 6 + Math.min(9, e.a), e.src ?? 0, 60, 2 + Math.min(8, e.a * 0.9))
        break
      case 'throw':
      case 'splat':
        add(e.x, e.y + 0.5, e.z, 2, 0, 0, 0, 4, 0, 8, 1.2)
        break
    }
  }
  for (const s of w.shots) {
    const v = Math.min(12, s.speed * 0.42)
    add(s.x, s.y, s.z, 1 + Math.min(2.4, s.r * 1.3), s.dx * v, s.dy * v * 0.4 + 0.8, s.dz * v, 3, s.elem, 8, 1.5 + Math.min(7, s.dmg * 0.05))
  }
  for (const p of w.projs) add(p.x, p.y, p.z, 1.1, p.dx * 8, 0.8, p.dz * 8, 2.5, 0, 4, 0.9)
  for (const d of w.dragons) {
    const v = Math.min(14, d.speed * 0.5)
    add(d.x, d.y, d.z, 3.4 + d.lv * 0.5, d.dx * v, d.dy * v * 0.4 + 1.5, d.dz * v, 6 + d.lv, d.elem, 14 + d.lv * 6, 2.5 + d.lv)
  }
  // storms turn what lies in them and carry it up; other zones throw it out in beats
  for (const z of w.zones) {
    if (z.every <= 0) continue
    const storm = z.elem === 4 || z.elem === 6
    if ((w.tick + z.owner * 3) % (storm ? 5 : 12) !== 0) continue
    add(z.x, z.y, z.z, z.r, 0, storm ? 5 : 2, 0, storm ? -5 : 5, z.elem, storm ? 24 : 14, storm ? 3.6 : 2.6)
  }
  // who is fast drags things with him: a dash, a flight close to the floor
  for (const f of w.fighters) {
    const v2 = f.vel.x * f.vel.x + f.vel.y * f.vel.y + f.vel.z * f.vel.z
    if (v2 > 30) add(f.pos.x, f.pos.y + 0.5, f.pos.z, v2 > 250 ? 1.9 : 1.1, f.vel.x * 0.5, 0.6, f.vel.z * 0.5, 2, 0, 4, v2 > 250 ? 0.4 : 0.14)
  }
  return out
}

/** The speed that a loose thing at (x, y, z) gets, or false: it is out of reach. size: 0 light .. 1 heavy. */
export function pushOf(g: Gust, x: number, y: number, z: number, size: number, v: { x: number; y: number; z: number }): boolean {
  const dx = x - g.x, dy = y - g.y, dz = z - g.z, d2 = dx * dx + dy * dy + dz * dz
  if (d2 > g.r * g.r) return false
  const flat = Math.sqrt(dx * dx + dz * dz) || 1, near = 1 - 0.55 * Math.sqrt(d2) / g.r, ease = g.force / (0.12 + 2.4 * size * size)
  if (ease < 0.7) return false // too heavy for this force
  const k = near * Math.min(1.2, 0.35 + 0.35 * Math.sqrt(ease))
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
    if (!d.alive) continue
    const v2 = d.vx * d.vx + d.vy * d.vy + d.vz * d.vz
    for (const g of list) {
      // what flies already: only something much stronger takes it along
      if (v2 > (g.force >= 8 ? 200 : g.force >= 2 ? 30 : 6)) continue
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
