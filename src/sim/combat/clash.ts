// Special moves that meet. Two strong attacks of enemies find each other in the air, stand against each other, push, and grow, until
// everything blows up. Two supers do the same between the two fighters: both hold, the presses of the attack buttons push, and the
// one who loses gets the blast. Small shots only burst, as before (abilities/elements.ts meet()).
// Pure and deterministic. Picture: render/fx/clashfx.ts.
import { ACT, type Fighter } from '../fighter'
import { BTN, type Intent } from '../input'
import { next } from '../rng'
import type { World } from '../world'
import type { Shot } from '../abilities/engine'
import { outcome } from '../abilities/outcome'
import { chain, flare, type BlastFn } from './boom'
import { throwFar, THROW } from '../physics/throw'
import { hurtWorld } from '../level/living'

export type Clash = {
  id: number
  a: number // fighters
  b: number
  ea: number // elements
  eb: number
  fa: number // force of each side
  fb: number
  x0: number // where they met
  y0: number
  z0: number
  x: number
  y: number
  z: number
  dx: number // from a to b
  dy: number
  dz: number
  k: number // who pushes: 1 = a has won, -1 = b
  t: number
  n: number // ticks
  big: boolean // two supers
}
export const CLASH = {
  from: 14, // a shot with this force can stand against another one
  odds: 3.6, // a shot that is so much stronger just goes through
  see: 17, // metres: strong shots that fly at each other turn to each other
  turn: 0.16,
  ticks: 40,
  big: 84,
  press: 0.055, // what one press pushes
  slide: 3.2, // metres that the middle can move (two supers: more)
  range: 34, // two supers
} as const

export const force = (s: Shot): number => s.dmg * (1 + Math.min(4, s.pierce) * 0.06) + s.explode * 3
const sq = (v: number): number => v * v
const strong = (s: Shot): boolean => s.hold <= 0 && force(s) >= CLASH.from

/** Strong enemy shots that come at each other: they turn, so they really meet. */
export function attract(w: World): void {
  for (let i = 0; i < w.shots.length; i++) for (let j = i + 1; j < w.shots.length; j++) {
    const A = w.shots[i]!, B = w.shots[j]!
    if (w.fighters[A.owner]?.team === w.fighters[B.owner]?.team || !strong(A) || !strong(B)) continue
    const x = B.x - A.x, y = B.y - A.y, z = B.z - A.z, l = Math.sqrt(x * x + y * y + z * z)
    if (l > CLASH.see || l < 0.5) continue
    if ((x * A.dx + y * A.dy + z * A.dz) / l < 0.7 || -(x * B.dx + y * B.dy + z * B.dz) / l < 0.7) continue
    for (const [s, q] of [[A, 1], [B, -1]] as const) {
      s.dx += ((x / l) * q - s.dx) * CLASH.turn
      s.dy += s.ground ? 0 : ((y / l) * q - s.dy) * CLASH.turn
      s.dz += ((z / l) * q - s.dz) * CLASH.turn
      const m = Math.sqrt(s.dx * s.dx + s.dy * s.dy + s.dz * s.dz) || 1
      s.dx /= m
      s.dy /= m
      s.dz /= m
    }
  }
}

/** Two shots touch. True: they stand against each other now, both shots are gone (the caller takes them out). */
export function lock(w: World, A: Shot, B: Shot): boolean {
  if (!strong(A) || !strong(B) || (A.ground && B.ground)) return false
  const fa = force(A), fb = force(B)
  if (fa > fb * CLASH.odds || fb > fa * CLASH.odds) return false
  const x = (A.x + B.x) / 2, y = Math.max(A.y, B.y) + 0.3, z = (A.z + B.z) / 2
  // a volley: the next pair goes into the clash that is there
  const near = w.clashes.find(c => sq(c.x - x) + sq(c.y - y) + sq(c.z - z) < 16 && ((c.a === A.owner && c.b === B.owner) || (c.a === B.owner && c.b === A.owner)))
  if (near) {
    const same = near.a === A.owner
    near.fa += same ? fa : fb
    near.fb += same ? fb : fa
    near.n = Math.min(near.n + 6, CLASH.big)
    return true
  }
  let dx = A.dx - B.dx, dy = A.dy - B.dy, dz = A.dz - B.dz
  const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
  dx /= l
  dy /= l
  dz /= l
  start(w, A.owner, B.owner, A.elem, B.elem, fa, fb, x, y, z, dx, dy, dz, false)
  return true
}

function start(w: World, a: number, b: number, ea: number, eb: number, fa: number, fb: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, big: boolean): void {
  w.clashes.push({ id: w.nextShot++, a, b, ea, eb, fa, fb, x0: x, y0: y, z0: z, x, y, z, dx, dy, dz, k: 0, t: 0, n: big ? CLASH.big : CLASH.ticks, big })
  w.events.push({ kind: 'clash', f: a, x, y, z, a: big ? 2 : 1, src: b })
}

/** A super leaves the hands while the enemy winds up his own, or just let it go: super against super. */
export function superClash(w: World, f: Fighter, elemOf: (q: Fighter) => number, aims: (q: Fighter) => boolean): boolean {
  if (f.clone > 0 || w.clashes.some(c => c.big && (c.a === f.id || c.b === f.id))) return false
  for (const t of w.fighters) {
    if (t.team === f.team || t.clone > 0 || t.act !== ACT.CAST || t.cast !== 3 || t.duel > 0) continue
    if (t.castI > 0 || (t.castI === 0 && t.castP > 6)) continue
    if (t.castI === 0 && !aims(t)) continue
    const dx = t.pos.x - f.pos.x, dy = t.pos.y - f.pos.y, dz = t.pos.z - f.pos.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (l > CLASH.range || l < 3) continue
    f.duel = t.duel = 1
    t.castI = 0
    start(w, f.id, t.id, elemOf(f), elemOf(t), 90, 90, f.pos.x + dx / 2, f.pos.y + dy / 2 + 1.7, f.pos.z + dz / 2, dx / l, dy / l, dz / l, true)
    return true
  }
  return false
}

const ANY = BTN.LIGHT | BTN.HEAVY | BTN.ULT | BTN.SKILL1 | BTN.SKILL2 | BTN.ART1 | BTN.ART2 | BTN.GRAB
/** Presses of the two while their attacks stand against each other. Every fighter, once per tick, before his move. */
export function pushClash(w: World, f: Fighter, i: Intent): void {
  if (w.clashes.length === 0) return
  const pressed = i.buttons & ~f.prevButtons & ANY
  for (const c of w.clashes) {
    const s = c.a === f.id ? 1 : c.b === f.id ? -1 : 0
    if (s === 0) continue
    if (f.bot > 0 ? next(w.rng) < 0.05 + f.bot * 0.0012 : pressed !== 0) c.k += s * CLASH.press
  }
}

export function stepClashes(w: World, blast: BlastFn): void {
  let k = 0
  while (k < w.clashes.length) {
    const c = w.clashes[k]!
    const A = w.fighters[c.a], B = w.fighters[c.b]
    if (!A || !B) {
      w.clashes.splice(k, 1)
      continue
    }
    c.t += 1
    c.k += ((c.fa - c.fb) / (c.fa + c.fb)) * 0.022 + (next(w.rng) - 0.5) * 0.02
    if (c.big && A.act === ACT.DEAD) c.k = -1.1
    if (c.big && B.act === ACT.DEAD) c.k = 1.1
    const room = c.big ? Math.max(1, Math.sqrt(sq(A.pos.x - B.pos.x) + sq(A.pos.y - B.pos.y) + sq(A.pos.z - B.pos.z)) / 2 - 2) : CLASH.slide
    const at = Math.max(-1, Math.min(1, c.k)) * room, u = 0.12
    c.x += (c.x0 + c.dx * at - c.x) * u
    c.y += (c.y0 + c.dy * at - c.y) * u
    c.z += (c.z0 + c.dz * at - c.z) * u
    // it eats every other shot of the two that comes near
    for (let i = w.shots.length - 1; i >= 0; i--) {
      const s = w.shots[i]!
      if ((s.owner !== c.a && s.owner !== c.b) || sq(s.x - c.x) + sq(s.y - c.y) + sq(s.z - c.z) > 7) continue
      if (s.owner === c.a) c.fa += force(s)
      else c.fb += force(s)
      w.shots.splice(i, 1)
      c.n = Math.min(CLASH.big + 20, c.n + 5)
    }
    if (c.t % 8 === 0) hurtWorld(w, c.x, c.y, c.z, 1.5 + (c.big ? 2 : 0.8), 10, 0)
    if (c.t < c.n && Math.abs(c.k) < 1) {
      k++
      continue
    }
    w.clashes.splice(k, 1)
    over(w, c, A, B, blast)
  }
}

function over(w: World, c: Clash, A: Fighter, B: Fighter, blast: BlastFn): void {
  const sum = c.fa + c.fb
  const r = Math.max(4.2, Math.min(c.big ? 12 : 8.5, 3.4 + sum * 0.045)), dmg = Math.max(10, Math.min(c.big ? 62 : 34, sum * 0.3))
  // clear winner: only the other one pays, and the blast goes over to him
  const won = c.k > 0.42 ? 1 : c.k < -0.42 ? -1 : 0
  let x = c.x, y = c.y, z = c.z
  if (won !== 0) {
    const L = won > 0 ? B : A, lx = L.pos.x - x, ly = L.pos.y + 0.9 - y, lz = L.pos.z - z, l = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1, go = Math.min(c.big ? 30 : 5, Math.max(0, l - 1.2))
    if (L.act !== ACT.DEAD) {
      x += (lx / l) * go
      y += (ly / l) * go
      z += (lz / l) * go
    }
  }
  const dig = c.big ? 1.8 : 0.8
  // their supers do not cover them any more
  if (c.big) for (const q of [A, B]) if (q.duel > 0) q.invuln = 0
  if (won >= 0) blast(w, A, x, y, z, r, dmg * (won > 0 ? 1.3 : 0.8), 17, 7, 0.6, 0, c.ea, dig)
  if (won <= 0) blast(w, B, x, y, z, r, dmg * (won < 0 ? 1.3 : 0.8), 17, 7, 0.6, 0, c.eb, dig)
  flare(w, won < 0 ? c.b : c.a, x, y, z, r, won < 0 ? c.eb : c.ea)
  chain(w, won < 0 ? B : A, x, y, z, r, won < 0 ? c.ea : c.eb, c.big ? 7 : 3)
  w.events.push({ kind: 'clash', f: c.a, x, y, z, a: c.big ? 4 : 3, src: c.b })
  // fire and water leave steam, wind and lightning a storm ...
  outcome(w, won < 0 ? B : A, c.ea, c.eb, x, y, z, r, c.big)
  if (!c.big) return
  for (const [q, s] of [[A, -1], [B, 1]] as const) {
    if (q.duel > 0) {
      q.duel = 0
      if (q.act === ACT.CAST) {
        q.cast = 0
        q.castI = -1
        q.act = ACT.NONE
        q.actT = 0
      }
    }
    // the winner keeps his feet
    if (q.act === ACT.DEAD || q.crit > 0 || q.held > 0 || (won !== 0 && (won > 0) === (q === A))) continue
    throwFar(w, q, c.dx * s, c.dz * s, THROW.heavy)
    q.act = ACT.STAGGER
    q.stagger = Math.max(q.stagger, q.launchT)
  }
}
