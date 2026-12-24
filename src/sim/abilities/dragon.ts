// Element dragons (key V): a spirit dragon rises around its owner, hunts the enemy, bites, and dives at the end.
// It flies through walls, breaks what can break, and follows the owner's aim when no enemy is near.
// Pure and deterministic. The renderer draws the body along `trail`.
import { cos, sin } from '../dmath'
import type { Fighter } from '../fighter'
import { ACT } from '../fighter'
import { addFire, hurtWorld } from '../level/living'
import { terrainAt } from '../physics/geom'
import type { World } from '../world'
import { ticks } from '../combat/tuning'
import { alive } from '../combat/combat'

/** Points of the body kept behind the head (x, y, z each), newest first, one every 2 ticks. */
export const DRAGON_POINTS = 40
export const DRAGON_RISE = 34 // ticks of the coil around the owner
export const DRAGON_DIVE = 36 // last ticks: a fast dive

/** Two enemy dragons hunt each other: they meet, wind around each other and climb, then crash head on. */
export const DUEL = { near: 7.5, wind: 58, max: 130, r: 3, climb: 0.42, blast: 1.45, wide: 1.35 } as const

export type Dragon = {
  id: number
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
    if (a.duel < DUEL.wind || b.duel < DUEL.wind || w.fighters[a.owner]!.team === w.fighters[b.owner]!.team) continue
    if (gap(a, b) > a.r + b.r && Math.max(a.duel, b.duel) < DUEL.max) continue
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2
    w.dragons.splice(j, 1)
    w.dragons.splice(i, 1)
    for (const d of [a, b]) {
      blast(w, w.fighters[d.owner]!, x, y, z, d.explode * DUEL.wide, d.boom * DUEL.blast, d.kb * 2.2, d.up + 4, d.stun + 0.3, d.burn, d.elem, d.crater * 1.3)
      w.events.push({ kind: 'dragon', f: d.owner, x, y, z, a: 4 })
    }
    return
  }
}

export function stepDragons(w: World, blast: Blast, hurt: Hurt): void {
  let k = 0
  while (k < w.dragons.length) {
    const d = w.dragons[k]!
    const o = w.fighters[d.owner]!
    d.t += 1
    const foe = target(w, o, d)
    const rival = rivalOf(w, d)
    if (!rival) d.duel = 0
    const ground = terrainAt(w.geo.hf, d.x, d.z)
    const gy = ground && ground.h > -20 ? ground.h : o.pos.y
    let sp = d.speed
    if (d.t < DRAGON_RISE && o.act !== ACT.DEAD) {
      // coil up around the owner
      const a = d.t * 0.2 + o.facing
      const r = 1.5 + d.t * 0.03
      const nx = o.pos.x + cos(a) * r, ny = o.pos.y + 0.4 + d.t * 0.13, nz = o.pos.z + sin(a) * r
      const l = Math.sqrt((nx - d.x) * (nx - d.x) + (ny - d.y) * (ny - d.y) + (nz - d.z) * (nz - d.z)) || 1
      d.dx = (nx - d.x) / l
      d.dy = (ny - d.y) / l
      d.dz = (nz - d.z) / l
      d.x = nx
      d.y = ny
      d.z = nz
    } else {
      const close = rival !== null && rival.t >= DRAGON_RISE && (d.duel > 0 || gap(d, rival) < DUEL.near)
      if (close) {
        if (d.duel === 0 && rival!.duel === 0) w.events.push({ kind: 'dragon', f: o.id, x: d.x, y: d.y, z: d.z, a: 3, src: rival!.owner })
        d.duel += 1
      }
      // a dragon with a rival does not run out of time before they meet
      if (rival) d.life = Math.max(d.life, d.t + DRAGON_DIVE + 1)
      const dive = d.life - d.t < DRAGON_DIVE
      let tx: number, ty: number, tz: number
      if (rival) {
        tx = rival.x
        ty = rival.y
        tz = rival.z
        if (close && d.duel < DUEL.wind) {
          // wind around the middle, higher and higher
          const cx = (d.x + rival.x) / 2, cz = (d.z + rival.z) / 2
          const rx = d.x - cx, rz = d.z - cz
          const rl = Math.sqrt(rx * rx + rz * rz) || 1
          const pull = (DUEL.r - rl) * 0.7
          tx = d.x + (-rz / rl) * 4 + (rx / rl) * pull * 2
          tz = d.z + (rx / rl) * 4 + (rz / rl) * pull * 2
          ty = d.y + 4 * DUEL.climb + (rival.y - d.y) * 0.8
        }
      } else if (foe) {
        tx = foe.pos.x
        ty = foe.pos.y + (dive ? 0.4 : 1.1)
        tz = foe.pos.z
      } else {
        const reach = 18
        tx = o.pos.x - sin(o.aimYaw) * reach
        tz = o.pos.z - cos(o.aimYaw) * reach
        ty = o.pos.y + 2 + sin(o.aimPitch) * reach
      }
      let wx = tx - d.x, wy = ty - d.y, wz = tz - d.z
      const l = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1
      wx /= l
      wy /= l
      wz /= l
      // it swims through the air: weave to the side and up and down, less when it is about to bite
      const weave = close ? 0 : dive || l < 4 ? 0.12 : 0.55
      const s1 = sin(d.t * 0.13) * weave, s2 = cos(d.t * 0.09) * weave * 0.6
      const hx = -d.dz, hz = d.dx
      wx += hx * s1
      wz += hz * s1
      wy += s2
      const turn = close ? 0.24 : dive ? 0.16 : 0.085
      d.dx += (wx - d.dx) * turn
      d.dy += (wy - d.dy) * turn
      d.dz += (wz - d.dz) * turn
      const m = Math.sqrt(d.dx * d.dx + d.dy * d.dy + d.dz * d.dz) || 1
      d.dx /= m
      d.dy /= m
      d.dz /= m
      if (dive || (close && d.duel >= DUEL.wind)) sp *= 1.35
      const st = sp / 60
      d.x += d.dx * st
      d.y += d.dy * st
      d.z += d.dz * st
      const low = gy + (d.elem === 3 ? 0.5 : 0.9)
      if (d.y < low) {
        d.y = low
        if (d.dy < 0) d.dy *= -0.35
      }
      // the world feels it
      if (d.t % 5 === 0) hurtWorld(w, d.x, d.y, d.z, d.r + 0.6, 22, d.elem)
      if (d.burn > 0 && d.t % 14 === 0 && d.y - gy < 2.4) addFire(w, d.x, gy, d.z, 3)
      // bites and touches
      for (const t of w.fighters) {
        if (t === o || t.team === o.team || !alive(t) || t.invuln > 0) continue
        if ((d.hitT[t.id] ?? 0) > d.t) continue
        const near = (x: number, y: number, z: number, r: number): boolean => {
          const ex = t.pos.x - x, ey = t.pos.y + 0.9 - y, ez = t.pos.z - z
          return ex * ex + ey * ey + ez * ez < (r + 0.5) * (r + 0.5)
        }
        let dmg = 0
        if (near(d.x, d.y, d.z, d.r)) dmg = d.dmg
        else for (let i = 9; i < d.trail.length; i += 9) if (near(d.trail[i]!, d.trail[i + 1]!, d.trail[i + 2]!, 0.75)) {
          dmg = d.tail
          break
        }
        if (dmg <= 0) continue
        while (d.hitT.length <= t.id) d.hitT.push(0)
        d.hitT[t.id] = d.t + (dmg === d.dmg ? 26 : 34)
        hurt(w, o, t, dmg, d.dx, d.dz, dmg === d.dmg ? d.kb : 3, dmg === d.dmg ? d.up : 1.5, d.stun)
        if (d.burn > 0) t.burnT = Math.max(t.burnT, ticks(d.burn))
        if (d.slow > 0) t.slowT = Math.max(t.slowT, ticks(d.slow))
        w.events.push({ kind: 'dragon', f: o.id, x: t.pos.x, y: t.pos.y + 0.9, z: t.pos.z, a: 1 })
      }
    }
    if (d.t % 2 === 0) {
      d.trail.unshift(d.x, d.y, d.z)
      if (d.trail.length > DRAGON_POINTS * 3) d.trail.length = DRAGON_POINTS * 3
    }
    if (d.t >= d.life) {
      blast(w, o, d.x, d.y, d.z, d.explode, d.boom, d.kb * 1.6, d.up + 3, d.stun + 0.2, d.burn, d.elem, d.crater)
      w.events.push({ kind: 'dragon', f: o.id, x: d.x, y: d.y, z: d.z, a: 2 })
      w.dragons.splice(k, 1)
    } else k++
  }
  crash(w, blast)
}

export function callDragon(w: World, f: Fighter, d: Omit<Dragon, 'id' | 'owner' | 'x' | 'y' | 'z' | 'dx' | 'dy' | 'dz' | 't' | 'duel' | 'hitT' | 'trail'>): void {
  // one dragon per fighter
  for (let i = w.dragons.length - 1; i >= 0; i--) if (w.dragons[i]!.owner === f.id) w.dragons.splice(i, 1)
  const x = f.pos.x + cos(f.facing) * 1.5, z = f.pos.z + sin(f.facing) * 1.5
  w.dragons.push({ ...d, id: w.nextShot++, owner: f.id, x, y: f.pos.y + 0.3, z, dx: 0, dy: 1, dz: 0, t: 0, duel: 0, hitT: [], trail: [] })
  w.events.push({ kind: 'dragon', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: 0 })
}
