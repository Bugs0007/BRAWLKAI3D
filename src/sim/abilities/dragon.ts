// Element dragons (key V): a spirit dragon rises and stays with its owner. It circles him and does what he does:
//   he hits    -> it darts out, bites the enemy and comes back
//   he guards  -> it curls around him: his guard has no open side, and whoever touches the coil is thrown off
//   he casts   -> it lifts its head over his shoulder and breathes its element
// It grows with the form of its owner (Dragon.lv 0..4), see GROW:
//   base   a young, slim dragon            form 1  larger, with horns; its breath is wider
//   form 2 wings; three streams of breath, a bite explodes          form 3  a roar when it has risen throws the enemies back
//   last   the old king: a breath ends in a great ball, and its death sets a ring of explosions
// At the end it dives into the enemy and explodes. Two enemy dragons serve for a while, then they fight each other.
// Pure and deterministic. The renderer draws the body along `trail`.
import { chain, flare } from '../combat/boom'
import { cos, sin } from '../dmath'
import type { Fighter } from '../fighter'
import { ACT } from '../fighter'
import { outcome } from './outcome'
import { addFire, hurtWorld } from '../level/living'
import { terrainAt } from '../physics/geom'
import { THROW, throwFar } from '../physics/throw'
import type { World } from '../world'
import { ticks } from '../combat/tuning'
import { alive } from '../combat/combat'
import { fromAbove } from '../combat/crit'

/** Points of the body kept behind the head (x, y, z each), newest first, one every 2 ticks. */
export const DRAGON_POINTS = 40
export const DRAGON_RISE = 34 // ticks of the coil around the owner
export const DRAGON_DIVE = 36 // last ticks: a fast dive

/**
 * Two enemy dragons fight around their masters, near the ground, while the masters go on. Three rounds: they circle and stare
 * (circle), rush at each other and bite (lunge), wind around each other (coil). Then both draw back, and the last charge ends in a
 * blast that throws every fighter near it away.
 */
export const DUEL = { serve: 150, near: 17, rounds: 3, circle: 44, lunge: 20, coil: 24, back: 30, ring: 6.4, charge: 60, blast: 1.45, wide: 1.35, shove: 17 } as const
const ROUND = DUEL.circle + DUEL.lunge + DUEL.coil
/** ticks of the fight until the last charge begins, and the latest end */
export const DUEL_WIND = ROUND * DUEL.rounds + DUEL.back
const DUEL_MAX = DUEL_WIND + DUEL.charge

/** What it does now. STRIKE and more: it flies free. */
export const DM = { ORBIT: 0, GUARD: 1, BREATH: 2, STRIKE: 3, BACK: 4, DIVE: 5, DUEL: 6 } as const
/** It stays this much longer than the old hunting dragon, seconds. */
export const DRAGON_STAY = 9
/** bite: share of the bite damage. He bites with every blow now, so one call still does about twice as much as the old one. */
export const STRIKE = { ticks: 42, speed: 28, reach: 20, bite: 0.6 } as const
/** power: damage of one whole breath, in bites. */
export const BREATH = { start: 9, ticks: 52, power: 2 } as const

/** by level: size of the body, bite and blast, seconds more */
export const GROW = { size: 0.13, bite: 0.1, blast: 0.08, boom: 0.07, stay: 0.5, fan: 2, burst: 2, roar: 3, king: 4 } as const

export type Dragon = {
  id: number
  lv: number // form of the owner when he called it, 0..4
  owner: number
  elem: number // engine ELEM: 1 fire 2 water 3 earth 4 air
  tint: number
  x: number
  y: number
  z: number
  dx: number
  dy: number
  dz: number
  t: number // ticks alive
  life: number
  speed: number
  r: number // bite radius
  dmg: number // one bite
  tail: number // one touch of the body
  kb: number
  up: number
  stun: number
  burn: number
  slow: number
  explode: number // radius of the last blast
  boom: number // damage of the last blast
  crater: number
  mode: number // DM
  mt: number // ticks in this mode
  bit: number // tick of the bite in this strike, 0 = not yet
  hold: number // a defence skill keeps the coil this long
  ang: number // where the head is on the ring
  clash: number // tick of the last bite into the other dragon
  duel: number // ticks of the fight with an enemy dragon, 0 = none
  hitT: number[] // per fighter id: tick of the next possible hit
  trail: number[]
}

type Blast = (w: World, a: Fighter, x: number, y: number, z: number, r: number, dmg: number, kb: number, up: number, stun: number, burn: number, elem: number, dig: number) => void
type Hurt = (w: World, a: Fighter, t: Fighter, dmg: number, kx: number, kz: number, kb: number, up: number, stun: number) => void

function target(w: World, o: Fighter, d: Dragon): Fighter | null {
  let best: Fighter | null = null
  let bs = 1e9
  const ax = -sin(o.aimYaw), az = -cos(o.aimYaw)
  for (const t of w.fighters) {
    if (t === o || t.team === o.team || !alive(t) || t.clone > 0) continue
    const dx = t.pos.x - d.x, dz = t.pos.z - d.z
    const dist = Math.sqrt(dx * dx + dz * dz)
    if (dist > 34) continue
    // the owner's aim chooses between enemies
    const ox = t.pos.x - o.pos.x, oz = t.pos.z - o.pos.z
    const ol = Math.sqrt(ox * ox + oz * oz) || 1
    const s = dist - 14 * ((ox * ax + oz * az) / ol)
    if (s < bs) {
      bs = s
      best = t
    }
  }
  return best
}

const gap = (a: Dragon, b: Dragon): number => Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y) + (a.z - b.z) * (a.z - b.z))

/** The nearest dragon of another team, also when it still rises. */
function rivalOf(w: World, d: Dragon): Dragon | null {
  let best: Dragon | null = null
  let bd = 60
  const team = w.fighters[d.owner]!.team
  for (const q of w.dragons) {
    if (q === d || w.fighters[q.owner]!.team === team) continue
    const g = gap(d, q)
    if (g < bd) {
      bd = g
      best = q
    }
  }
  return best
}

/** Dragons that wound around each other long enough and touch: both explode, harder than alone. */
function crash(w: World, blast: Blast): void {
  for (let i = 0; i < w.dragons.length; i++) for (let j = i + 1; j < w.dragons.length; j++) {
    const a = w.dragons[i]!, b = w.dragons[j]!
    if (a.duel < DUEL_WIND || b.duel < DUEL_WIND || w.fighters[a.owner]!.team === w.fighters[b.owner]!.team) continue
    if (gap(a, b) > a.r + b.r && Math.max(a.duel, b.duel) < DUEL_MAX) continue
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2
    outcome(w, w.fighters[a.owner]!, a.elem, b.elem, x, y, z, 9, true)
    w.dragons.splice(j, 1)
    w.dragons.splice(i, 1)
    for (const d of [a, b]) {
      blast(w, w.fighters[d.owner]!, x, y, z, d.explode * DUEL.wide, d.boom * DUEL.blast, d.kb * 2.2, d.up + 4, d.stun + 0.3, d.burn, d.elem, d.crater * 1.3)
      w.events.push({ kind: 'dragon', f: d.owner, x, y, z, a: 4 })
    }
    flare(w, a.owner, x, y, z, 9, a.elem)
    flare(w, b.owner, x, y + 1.5, z, 7, b.elem)
    chain(w, w.fighters[a.owner]!, x, y, z, 9, a.elem, 6)
    chain(w, w.fighters[b.owner]!, x, y, z, 7, b.elem, 5)
    shove(w, x, z)
    return
  }
}

/** The end of the dragons throws the fighters away from the place, the masters too. The throw itself does not hurt. */
function shove(w: World, x: number, z: number): void {
  for (const t of w.fighters) {
    if (!alive(t) || t.crit > 0 || t.born > 0) continue
    let dx = t.pos.x - x, dz = t.pos.z - z
    const l = Math.sqrt(dx * dx + dz * dz)
    if (l > DUEL.shove) continue
    if (l < 0.4) {
      dx = cos(t.id * 2.4)
      dz = sin(t.id * 2.4)
    } else {
      dx /= l
      dz /= l
    }
    const k = 1 - 0.5 * (l / DUEL.shove)
    t.act = ACT.NONE
    t.actT = 0
    throwFar(w, t, dx, dz, { ...THROW.heavy, speed: THROW.heavy.speed * k, up: 8 * k })
    t.lastHitT = Math.max(t.lastHitT, 0)
  }
}

/** The middle of the fight: between the masters if they are near each other, else between the dragons. */
function middle(w: World, d: Dragon, q: Dragon): [number, number, number] {
  const a = w.fighters[d.owner]!, b = w.fighters[q.owner]!
  const x = a.pos.x - b.pos.x, z = a.pos.z - b.pos.z
  const on = alive(a) && alive(b) && x * x + z * z < 24 * 24
  const cx = on ? (a.pos.x + b.pos.x) / 2 : (d.x + q.x) / 2, cz = on ? (a.pos.z + b.pos.z) / 2 : (d.z + q.z) / 2
  const g = terrainAt(w.geo.hf, cx, cz)
  return [cx, g && g.h > -20 ? Math.max(g.h, on ? Math.min(a.pos.y, b.pos.y) : g.h) : (a.pos.y + b.pos.y) / 2, cz]
}

/** Where the dragon goes in the fight with the other one, and how fast. */
function wrestle(w: World, d: Dragon, q: Dragon): [number, number, number, number] {
  const [cx, cy, cz] = middle(w, d, q), first = d.id < q.id, s = first ? 1 : -1
  const t = d.duel, n = Math.floor(t / ROUND), u = t % ROUND, way = n % 2 ? -1 : 1
  // both read the same angle from the clock, so they stay face to face
  const a = t * 0.05 * way + (first ? 0 : 3.14159) + n * 0.9
  if (t >= DUEL_WIND) return [q.x, Math.max(cy + 1.7, (d.y + q.y) / 2 - 0.4), q.z, 32]
  if (t >= ROUND * DUEL.rounds) return [cx + cos(a) * 12, cy + 4.2, cz + sin(a) * 12, 24]
  if (u < DUEL.circle) return [cx + cos(a + 0.35 * way) * DUEL.ring, cy + 2.5 + 1.1 * sin(t * 0.08 + s * 1.3), cz + sin(a + 0.35 * way) * DUEL.ring, 21]
  if (u < DUEL.circle + DUEL.lunge) return [q.x, (d.y + q.y) / 2 + (cy + 2.3 - (d.y + q.y) / 2) * 0.4, q.z, 30]
  // wind around each other, close to the ground
  const mx = (d.x + q.x) / 2, mz = (d.z + q.z) / 2, rx = d.x - mx, rz = d.z - mz, l = Math.sqrt(rx * rx + rz * rz) || 1, pull = (2.1 - l) * 1.6
  return [d.x - (rz / l) * 4 * way + (rx / l) * pull, cy + 2.4 + s * 0.9 * sin(u * 0.2), d.z + (rx / l) * 4 * way + (rz / l) * pull, 19]
}

/** What the owner did this tick, for his dragon. */
function orders(w: World, d: Dragon, o: Fighter): void {
  const free = d.mode === DM.ORBIT || d.mode === DM.BACK || d.mode === DM.GUARD || (d.mode === DM.STRIKE && d.bit > 0)
  if (o.act === ACT.GUARD || (d.mode === DM.GUARD && d.hold > 0)) {
    if (d.mode !== DM.GUARD && d.mode !== DM.BREATH) go(d, DM.GUARD)
  } else if (d.mode === DM.GUARD) go(d, DM.ORBIT)
  for (const e of w.events) {
    if (e.f !== o.id) continue
    if (e.kind === 'swing' && free) go(d, DM.STRIKE)
    else if (e.kind === 'cast') {
      if (e.a === 6 || e.a === 7) {
        go(d, DM.GUARD)
        d.hold = 60
      } else if (e.a !== 3 && e.a !== 8 && d.mode !== DM.BREATH) go(d, DM.BREATH)
    }
  }
  if (d.hold > 0) d.hold -= 1
}
function go(d: Dragon, m: number): void {
  d.mode = m
  d.mt = 0
  d.bit = 0
}

const P = { x: 0, y: 0, z: 0 }
/** Where point i of the body wants to be while the dragon stays with its owner. */
function pose(d: Dragon, o: Fighter, i: number): void {
  const fx = -sin(o.aimYaw), fz = -cos(o.aimYaw)
  if (d.mode === DM.GUARD) {
    // a coil from the feet to over the head
    const a = d.ang - i * 0.29
    P.x = o.pos.x + cos(a) * 1.08
    P.z = o.pos.z + sin(a) * 1.08
    P.y = o.pos.y + 2.45 - i * 0.058
    return
  }
  // a leaning ring: low behind him and high in front, so the player sees the fight through it
  const a = d.ang - i * 0.135, r = 2.25 + i * 0.012
  const c = cos(a), q = sin(a)
  P.x = o.pos.x + c * r
  P.z = o.pos.z + q * r
  P.y = o.pos.y + 1.5 + 1.15 * (c * fx + q * fz) + 0.16 * sin(d.t * 0.1 + i * 0.4)
  if (d.mode === DM.BREATH && i < 12) {
    // the neck goes up over his shoulder
    const u = i / 12, k = u * u * (3 - 2 * u)
    const hx = o.pos.x + fx * (0.9 - i * 0.22) - fz * 1.05, hz = o.pos.z + fz * (0.9 - i * 0.22) + fx * 1.05, hy = o.pos.y + 2.55 + i * 0.03
    P.x = hx + (P.x - hx) * k
    P.y = hy + (P.y - hy) * k
    P.z = hz + (P.z - hz) * k
  }
}

/** The whole body moves to its pose: soft, the tail later than the head. */
function hover(d: Dragon, o: Fighter, gy: number): void {
  d.ang += d.mode === DM.GUARD ? 0.05 : d.mode === DM.BREATH ? 0.012 : 0.062
  const n = DRAGON_POINTS
  const T = d.trail
  // a body that is too short grows at the tail
  if (T.length < n * 3 && T.length >= 3) T.push(T[T.length - 3]!, T[T.length - 2]!, T[T.length - 1]!)
  const floor = gy + 0.35
  for (let i = 0; i <= T.length / 3; i++) {
    pose(d, o, i)
    if (P.y < floor) P.y = floor
    const k = i * 3 - 3
    const x = i === 0 ? d.x : T[k]!, y = i === 0 ? d.y : T[k + 1]!, z = i === 0 ? d.z : T[k + 2]!
    let ex = P.x - x, ey = P.y - y, ez = P.z - z
    const l = Math.sqrt(ex * ex + ey * ey + ez * ez)
    let s = 0.34 - 0.2 * (i / n)
    if (l > 30) s = 1 // he jumped to another place
    else if (l * s > 0.62) s = 0.62 / l
    ex *= s
    ey *= s
    ez *= s
    if (i === 0) {
      d.x += ex
      d.y += ey
      d.z += ez
    } else {
      T[k] = x + ex
      T[k + 1] = y + ey
      T[k + 2] = z + ez
    }
  }
}

/** Fire, water, rocks or wind out of the mouth: small shots of its element. */
function breathe(w: World, d: Dragon, o: Fighter, foe: Fighter | null): void {
  let tx = o.pos.x - sin(o.aimYaw) * 14, ty = o.pos.y + 1 + sin(o.aimPitch) * 14, tz = o.pos.z - cos(o.aimYaw) * 14
  if (foe) {
    tx = foe.pos.x
    ty = foe.pos.y + 0.9
    tz = foe.pos.z
  }
  const ex = tx - d.x, ey = ty - d.y, ez = tz - d.z
  const l = Math.sqrt(ex * ex + ey * ey + ez * ez) || 1
  d.dx += (ex / l - d.dx) * 0.3
  d.dy += (ey / l - d.dy) * 0.3
  d.dz += (ez / l - d.dz) * 0.3
  const m = Math.sqrt(d.dx * d.dx + d.dy * d.dy + d.dz * d.dz) || 1
  d.dx /= m
  d.dy /= m
  d.dz /= m
  const every = d.elem === 3 ? 14 : d.elem === 4 ? 9 : 7
  const king = d.lv >= GROW.king && d.mt === BREATH.ticks
  if (!king && (d.mt < BREATH.start || (d.mt - BREATH.start) % every !== 0)) return
  const n = d.lv >= GROW.fan && !king ? 3 : 1
  for (let q = 0; q < n; q++) {
  const side = sin(d.mt * 1.7) * 0.05 + (n > 1 ? (q - 1) * 0.17 : 0)
  w.shots.push({
    id: w.nextShot++, owner: o.id, x: d.x + d.dx * 1.1, y: d.y + d.dy * 1.1, z: d.z + d.dz * 1.1,
    dx: d.dx - d.dz * side, dy: d.dy, dz: d.dz + d.dx * side,
    speed: d.elem === 4 ? 27 : 22, born: w.tick, life: 60,
    dmg: king ? d.dmg * 1.1 : (d.dmg * BREATH.power * every) / (BREATH.ticks - BREATH.start) / (n > 1 ? 2.2 : 1),
    r: (d.elem === 3 ? 0.62 : d.elem === 4 ? 0.8 : 0.55) * (1 + d.lv * 0.09) * (king ? 1.9 : 1), kb: king ? 9 : d.elem === 4 ? 4 : 1.5, up: king ? 4 : 0.8, pierce: 0, explode: king ? 4 : 0, stun: king ? 0.35 : 0.14,
    burn: d.burn * 0.6, grav: 0, homing: 0.8, cal: 6, shape: d.elem === 3 ? 11 : d.elem === 4 ? 13 : 0, tint: d.tint, hit: [], elem: d.elem, crater: 0, ground: false, slow: d.slow * 0.5, hold: 0, wall: -1,
  })
  }
}

export function stepDragons(w: World, blast: Blast, hurt: Hurt): void {
  let k = 0
  while (k < w.dragons.length) {
    const d = w.dragons[k]!
    const o = w.fighters[d.owner]!
    d.t += 1
    d.mt += 1
    const foe = target(w, o, d)
    let rival = rivalOf(w, d)
    // two enemy dragons serve their owners first, then they go for each other
    if (rival && d.duel === 0 && rival.duel === 0 && (d.t < DRAGON_RISE + DUEL.serve || rival.t < DRAGON_RISE + DUEL.serve)) rival = null
    if (!rival) d.duel = 0
    const ground = terrainAt(w.geo.hf, d.x, d.z)
    const gy = ground && ground.h > -20 ? ground.h : o.pos.y - 1
    if (o.act === ACT.DEAD) d.life = Math.min(d.life, d.t + DRAGON_DIVE)
    if (d.t < DRAGON_RISE && o.act !== ACT.DEAD) {
      // coil up around the owner
      const a = d.t * 0.2 + o.facing
      const r = 1.5 + d.t * 0.03
      const nx = o.pos.x + cos(a) * r, ny = o.pos.y + 0.4 + d.t * 0.075, nz = o.pos.z + sin(a) * r
      const l = Math.sqrt((nx - d.x) * (nx - d.x) + (ny - d.y) * (ny - d.y) + (nz - d.z) * (nz - d.z)) || 1
      d.dx = (nx - d.x) / l
      d.dy = (ny - d.y) / l
      d.dz = (nz - d.z) / l
      d.x = nx
      d.y = ny
      d.z = nz
      d.ang = a
      d.mode = DM.ORBIT
      if (d.lv >= GROW.roar && d.t === DRAGON_RISE - 1) {
        // it is there: the roar throws back who stands near
        blast(w, o, o.pos.x, o.pos.y + 1, o.pos.z, 6 + d.lv * 0.6, d.dmg * 0.3, 13, 4, 0.35, 0, d.elem, 0)
        w.events.push({ kind: 'dragon', f: o.id, x: d.x, y: d.y, z: d.z, a: 6 })
      }
    } else {
      // a dragon with a rival does not run out of time before they meet
      if (rival) d.life = Math.max(d.life, d.t + DRAGON_DIVE + 1)
      const dive = d.life - d.t < DRAGON_DIVE
      if (rival) d.mode = DM.DUEL
      else if (dive) d.mode = DM.DIVE
      else {
        if (d.mode === DM.DUEL) go(d, DM.BACK)
        orders(w, d, o)
      }
      if (d.mode === DM.BREATH && d.mt > BREATH.ticks) go(d, DM.ORBIT)
      if (d.mode === DM.STRIKE && (d.mt > STRIKE.ticks || (d.bit > 0 && d.mt - d.bit > 9))) go(d, DM.BACK)
      if (d.mode === DM.ORBIT || d.mode === DM.GUARD || d.mode === DM.BREATH) {
        hover(d, o, gy)
        if (d.mode === DM.BREATH) breathe(w, d, o, foe)
        else if (d.trail.length >= 3) {
          const ex = d.x - d.trail[0]!, ey = d.y - d.trail[1]!, ez = d.z - d.trail[2]!
          const l = Math.sqrt(ex * ex + ey * ey + ez * ez)
          if (l > 0.05) {
            d.dx = ex / l
            d.dy = ey / l
            d.dz = ez / l
          }
        }
        if (d.mode === DM.GUARD) bites(w, d, o, hurt, false)
      } else fly(w, d, o, foe, rival, dive, gy, hurt)
    }
    if (d.t % 2 === 0 && (d.t < DRAGON_RISE || d.mode >= DM.STRIKE)) {
      d.trail.unshift(d.x, d.y, d.z)
      if (d.trail.length > DRAGON_POINTS * 3) d.trail.length = DRAGON_POINTS * 3
    }
    if (d.t >= d.life) {
      fromAbove(d.dy < -0.2, () => blast(w, o, d.x, d.y, d.z, d.explode, d.boom, d.kb * 1.6, d.up + 3, d.stun + 0.2, d.burn, d.elem, d.crater))
      w.events.push({ kind: 'dragon', f: o.id, x: d.x, y: d.y, z: d.z, a: 2 })
      // the head blows up, then the body, from the neck to the tail
      flare(w, o.id, d.x, d.y, d.z, 6.5 * (1 + d.lv * GROW.blast), d.elem)
      if (d.lv >= GROW.king) for (let q = 0; q < 6; q++) w.booms.push({ at: w.tick + 12 + q * 3, owner: o.id, x: d.x + cos(q * 1.0472) * 5.5, y: gy + 0.8, z: d.z + sin(q * 1.0472) * 5.5, r: 3.2, dmg: 4, elem: d.elem })
      for (let q = 1; q <= 6; q++) {
        const i = q * 9
        if (i + 2 < d.trail.length) w.booms.push({ at: w.tick + 3 + q * 4, owner: o.id, x: d.trail[i]!, y: d.trail[i + 1]!, z: d.trail[i + 2]!, r: 3 - q * 0.2, dmg: 4, elem: d.elem })
      }
      w.dragons.splice(k, 1)
    } else k++
  }
  crash(w, blast)
}

/** Free flight: to the enemy, to the other dragon, back to the owner. */
function fly(w: World, d: Dragon, o: Fighter, foe: Fighter | null, rival: Dragon | null, dive: boolean, gy: number, hurt: Hurt): void {
  const close = rival !== null && rival.t >= DRAGON_RISE && (d.duel > 0 || gap(d, rival) < DUEL.near)
  if (close) {
    if (d.duel === 0 && rival!.duel === 0) w.events.push({ kind: 'dragon', f: o.id, x: d.x, y: d.y, z: d.z, a: 3, src: rival!.owner })
    d.duel += 1
    // the two mouths meet: one bite for each round
    const u = d.duel % ROUND
    if (d.id < rival!.id && d.duel < DUEL_WIND && u > DUEL.circle && u < DUEL.circle + DUEL.lunge + 8 && w.tick - d.clash > 40 && gap(d, rival!) < 3.4) {
      d.clash = w.tick
      const x = (d.x + rival!.x) / 2, y = (d.y + rival!.y) / 2, z = (d.z + rival!.z) / 2
      hurtWorld(w, x, y, z, 3.4, 40, d.elem, false, 6)
      w.events.push({ kind: 'dragon', f: o.id, x, y, z, a: 5, src: rival!.owner })
    }
  }
  const strike = d.mode === DM.STRIKE, back = d.mode === DM.BACK
  let sp = d.speed
  let tx: number, ty: number, tz: number
  if (rival) {
    tx = rival.x
    ty = rival.y
    tz = rival.z
    if (close) [tx, ty, tz, sp] = wrestle(w, d, rival)
  } else if (back) {
    pose(d, o, 0)
    tx = P.x
    ty = P.y
    tz = P.z
  } else if (strike && d.bit > 0) {
    // through him and up
    tx = d.x + d.dx * 6
    ty = d.y + 3.2
    tz = d.z + d.dz * 6
  } else if (foe && (dive || (foe.pos.x - o.pos.x) * (foe.pos.x - o.pos.x) + (foe.pos.z - o.pos.z) * (foe.pos.z - o.pos.z) < STRIKE.reach * STRIKE.reach)) {
    tx = foe.pos.x
    ty = foe.pos.y + (dive ? 0.4 : 1)
    tz = foe.pos.z
  } else {
    const reach = dive ? 18 : 8
    tx = o.pos.x - sin(o.aimYaw) * reach
    tz = o.pos.z - cos(o.aimYaw) * reach
    ty = o.pos.y + (dive ? 0.5 : 1.4) + sin(o.aimPitch) * reach
  }
  let wx = tx - d.x, wy = ty - d.y, wz = tz - d.z
  const l = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1
  if (back && (l < 1.6 || d.mt > 50)) {
    go(d, DM.ORBIT)
    return
  }
  if (strike && !foe && l < 1.2) d.bit = d.bit || d.mt
  wx /= l
  wy /= l
  wz /= l
  // it swims through the air: weave to the side and up and down, less when it is about to bite
  const weave = close ? 0 : dive || strike || back || l < 4 ? 0.12 : 0.55
  const s1 = sin(d.t * 0.13) * weave, s2 = cos(d.t * 0.09) * weave * 0.6
  const hx = -d.dz, hz = d.dx
  wx += hx * s1
  wz += hz * s1
  wy += s2
  const turn = close ? 0.24 : strike ? 0.3 : back ? 0.22 : dive ? 0.16 : 0.085
  d.dx += (wx - d.dx) * turn
  d.dy += (wy - d.dy) * turn
  d.dz += (wz - d.dz) * turn
  const m = Math.sqrt(d.dx * d.dx + d.dy * d.dy + d.dz * d.dz) || 1
  d.dx /= m
  d.dy /= m
  d.dz /= m
  if (strike) sp = Math.max(sp * 1.7, STRIKE.speed)
  else if (back) sp = Math.max(sp * 1.5, Math.min(30, 8 + l * 3))
  else if (dive) sp *= 1.35
  const st = sp / 60
  d.x += d.dx * st
  d.y += d.dy * st
  d.z += d.dz * st
  const low = gy + (d.elem === 3 ? 0.5 : 0.9)
  if (d.y < low) {
    d.y = low
    if (d.dy < 0) d.dy *= -0.35
  }
  if (back) return
  // the world feels it
  if (d.t % 5 === 0) hurtWorld(w, d.x, d.y, d.z, d.r + 0.6, 22 * (1 + d.lv * 0.25), d.elem, false, 2.5 + d.lv)
  if (d.burn > 0 && d.t % 14 === 0 && d.y - gy < 2.4) addFire(w, d.x, gy, d.z, 3)
  // while they fight each other they do not bite the fighters: those have their own fight below
  if (!close) bites(w, d, o, hurt, true)
}

/** Bites of the head and touches of the body. */
function bites(w: World, d: Dragon, o: Fighter, hurt: Hurt, head: boolean): void {
  const strike = d.mode === DM.STRIKE
  for (const t of w.fighters) {
    if (t === o || t.team === o.team || !alive(t) || t.invuln > 0) continue
    if ((d.hitT[t.id] ?? 0) > d.t) continue
    const near = (x: number, y: number, z: number, r: number): boolean => {
      const ex = t.pos.x - x, ey = t.pos.y + 0.9 - y, ez = t.pos.z - z
      return ex * ex + ey * ey + ez * ez < (r + 0.5) * (r + 0.5)
    }
    let dmg = 0
    if (head && near(d.x, d.y, d.z, d.r)) dmg = d.dmg
    else for (let i = head ? 9 : 0; i < d.trail.length; i += 9) if (near(d.trail[i]!, d.trail[i + 1]!, d.trail[i + 2]!, head ? 0.75 : 0.45)) {
      dmg = d.tail
      break
    }
    if (dmg <= 0) continue
    const bite = dmg === d.dmg
    while (d.hitT.length <= t.id) d.hitT.push(0)
    d.hitT[t.id] = d.t + (bite ? (strike ? 20 : 26) : 34)
    let kx = d.dx, kz = d.dz
    if (!head) {
      // the coil throws him off
      kx = t.pos.x - o.pos.x
      kz = t.pos.z - o.pos.z
      const l = Math.sqrt(kx * kx + kz * kz) || 1
      kx /= l
      kz /= l
    }
    // a bite in a combo helps the combo: it does not push him out of reach
    hurt(w, o, t, bite && strike ? dmg * STRIKE.bite : dmg, kx, kz, !head ? 6 : bite && !strike ? d.kb : 2, bite && !strike ? d.up : 1.5, d.stun)
    if (d.burn > 0) t.burnT = Math.max(t.burnT, ticks(d.burn))
    if (d.slow > 0) t.slowT = Math.max(t.slowT, ticks(d.slow))
    if (strike && bite && d.bit === 0) {
      d.bit = d.mt
      if (d.lv >= GROW.burst) flare(w, o.id, t.pos.x, t.pos.y + 0.9, t.pos.z, 1.2 + d.lv * 0.3, d.elem)
    }
    w.events.push({ kind: 'dragon', f: o.id, x: t.pos.x, y: t.pos.y + 0.9, z: t.pos.z, a: 1 })
  }
}

/** Is this fighter inside the coil of his dragon? Then his guard has no open side. */
export const coiled = (w: World, f: Fighter): boolean => w.dragons.some(d => d.owner === f.id && d.mode === DM.GUARD && d.mt > 5)

export function callDragon(w: World, f: Fighter, d: Omit<Dragon, 'id' | 'owner' | 'x' | 'y' | 'z' | 'dx' | 'dy' | 'dz' | 't' | 'mode' | 'mt' | 'bit' | 'hold' | 'ang' | 'clash' | 'duel' | 'hitT' | 'trail'>): void {
  // one dragon per fighter
  for (let i = w.dragons.length - 1; i >= 0; i--) if (w.dragons[i]!.owner === f.id) w.dragons.splice(i, 1)
  const x = f.pos.x + cos(f.facing) * 1.5, z = f.pos.z + sin(f.facing) * 1.5
  w.dragons.push({ ...d, id: w.nextShot++, owner: f.id, x, y: f.pos.y + 0.3, z, dx: 0, dy: 1, dz: 0, t: 0, mode: 0, mt: 0, bit: 0, hold: 0, ang: 0, clash: -99, duel: 0, hitT: [], trail: [] })
  w.events.push({ kind: 'dragon', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: 0 })
}
