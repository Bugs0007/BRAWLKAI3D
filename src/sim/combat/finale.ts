// A super that landed: both fighters play a scene (data/heroes/finales.ts). Nobody else can touch them. The one who strikes holds the
// other one like in a grab (f.hold, t.held), only the places come from the scene. At the end the enemy falls out of the sky and the
// last blow breaks the ground. Pure and deterministic.
import { FINALES, markAt } from '../../data/heroes/finales'
import { blastAt } from '../abilities/engine'
import { ACT, type Fighter } from '../fighter'
import { atan2, cos, sin } from '../dmath'
import { BTN } from '../input'
import { nearObbs, terrainAt } from '../physics/geom'
import { hangUp } from '../physics/launch'
import { THROW, throwFar } from '../physics/throw'
import type { World } from '../world'
import { chain, flare } from './boom'
import { hurtBy } from './combat'
import { letGo } from './grab'

/** f.holdM while a scene runs */
export const SCENE = 9
/** he can press jump to see it faster, from this tick */
export const HURRY = { from: 60, step: 3 } as const
const o: [number, number, number] = [0, 0, 0]

export const inScene = (f: Fighter): boolean => f.holdM === SCENE && (f.act === ACT.GRAB || f.held > 0)

/** Can this one be caught? Who dodges, is in another scene or flies between the islands cannot. A block does not help. */
export const catchable = (f: Fighter, t: Fighter): boolean =>
  t !== f && t.team !== f.team && t.act !== ACT.DEAD && t.clone === 0 && t.invuln <= 0 && t.held === 0 && t.crit !== 4 && t.arc.n === 0 && t.duel === 0 && !(t.act === ACT.GRAB && t.holdM === SCENE)

const say = (w: World, f: Fighter, t: Fighter, a: number): void => {
  w.events.push({ kind: 'finale', f: f.id, x: t.pos.x, y: t.pos.y + 1, z: t.pos.z, a, src: t.id })
}

/** The first blow lands. damage: health points of the whole scene. */
export function beginFinale(w: World, f: Fighter, t: Fighter, damage: number): void {
  if (t.hold > 0) letGo(w, t)
  const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z, l = Math.sqrt(dx * dx + dz * dz)
  if (l > 0.05) f.facing = atan2(-dx / l, -dz / l)
  // the scene stands on the floor under him; over the void it stands where they are
  const g = terrainAt(w.geo.hf, t.pos.x, t.pos.z)
  f.mkx = t.pos.x
  f.mky = g && g.h > -20 && t.pos.y - g.h < 30 ? Math.max(g.h, Math.min(t.pos.y, g.h + 9)) : t.pos.y
  f.mkz = t.pos.z
  f.cast = 0
  f.castI = -1
  f.act = ACT.GRAB
  f.actT = 0
  f.holdM = SCENE
  f.holdT = 0
  f.holdN = 0
  f.holdA = f.facing
  f.sceneD = damage
  f.hold = t.id + 1
  f.follow = f.hang = f.kbT = f.launchT = f.charge = f.downT = f.crit = f.smash = 0
  t.held = f.id + 1
  t.holdM = SCENE
  t.holdT = t.holdN = 0
  t.holdA = 0
  t.act = ACT.STAGGER
  t.actT = 0
  t.stagger = 10
  t.cast = 0
  t.castI = -1
  t.follow = t.hang = t.kbT = t.launchT = t.charge = t.downT = t.crit = 0
  t.bufL = t.bufH = t.bufJ = 0
  t.smash = 0
  t.lastHitBy = f.id
  t.lastHitT = 600
  // shots and storms of the two do not go on beside the scene
  for (let k = w.shots.length - 1; k >= 0; k--) if (w.shots[k]!.owner === f.id || w.shots[k]!.owner === t.id) w.shots.splice(k, 1)
  for (let k = w.zones.length - 1; k >= 0; k--) if (w.zones[k]!.owner === f.id || w.zones[k]!.owner === t.id) w.zones.splice(k, 1)
  say(w, f, t, 0)
  share(w, f, t, 0, 1)
  put(w, f, t)
}

/** The blows of the ticks from a to b (without b). Nobody dies before the last one. */
function share(w: World, f: Fighter, t: Fighter, a: number, b: number): void {
  const S = FINALES[f.hero]!
  S.hits.forEach(([at, part], i) => {
    if (at < a || at >= b) return
    hurtBy(w, f, t, Math.min(f.sceneD * part, Math.max(0, t.hp - 1)))
    t.reactT = 0
    t.reactDir = 0
    t.reactH = 1
    if (at > 0) say(w, f, t, i)
  })
}

/** The share of the way out to his last place that ends on open ground, 0..1. */
function room(w: World, f: Fighter, m: readonly [number, number, number, number, ...unknown[]]): number {
  const fx = -sin(f.holdA), fz = -cos(f.holdA)
  for (const k of [1, 0.8, 0.6, 0.42]) {
    const x = f.mkx + (fx * m[1] - fz * m[3]) * k, z = f.mkz + (fz * m[1] + fx * m[3]) * k, g = terrainAt(w.geo.hf, x, z)
    if (!g || Math.abs(g.h - f.mky) > 5) continue
    let free = true
    for (const i of nearObbs(w.geo, x, z)) {
      const b = w.geo.obbs[i]!
      if (b.max.y > g.h + 0.4 && b.min.y < g.h + 1.9 && x > b.min.x - 0.5 && x < b.max.x + 0.5 && z > b.min.z - 0.5 && z < b.max.z + 0.5) {
        free = false
        break
      }
    }
    if (free) return k
  }
  return 0.42
}

/** Both go to their places. */
function put(w: World, f: Fighter, t: Fighter | null): void {
  const S = FINALES[f.hero]!, fx = -sin(f.holdA), fz = -cos(f.holdA)
  const set = (q: Fighter): void => {
    q.pos.x = f.mkx + fx * o[0] - fz * o[2]
    q.pos.y = f.mky + o[1]
    q.pos.z = f.mkz + fz * o[0] + fx * o[2]
    q.vel.x = q.vel.y = q.vel.z = 0
    q.grounded = o[1] < 0.05
    q.state = q.grounded ? 'ground' : 'air'
    q.airTopY = q.pos.y
    q.landLag = 0
  }
  markAt(S.a, f.holdT, o)
  if (f.holdT > 300) {
    // he comes down beside the crater: where there is ground, and no house
    const k = room(w, f, S.a[S.a.length - 1]!)
    o[0] *= k
    o[2] *= k
    const g = terrainAt(w.geo.hf, f.mkx + fx * o[0] - fz * o[2], f.mkz + fz * o[0] + fx * o[2])
    if (g && Math.abs(g.h - f.mky) < 9) o[1] += (g.h - f.mky) * Math.max(0, 1 - o[1] / 14)
  }
  set(f)
  if (!t) return
  markAt(S.t, f.holdT, o)
  set(t)
  const dx = t.pos.x - f.pos.x, dz = t.pos.z - f.pos.z
  if (dx * dx + dz * dz > 0.3) f.facing = atan2(-dx, -dz)
  t.facing = f.facing + Math.PI
  t.holdT = f.holdT
}

/** One tick of the one who strikes. */
export function finaleTick(w: World, f: Fighter, pressed: number, held: number): void {
  const S = FINALES[f.hero]!, t = f.hold > 0 ? w.fighters[f.hold - 1]! : null, was = f.holdT
  void pressed
  f.actT += 1
  f.holdT += f.bot === 0 && (held & BTN.JUMP) !== 0 && was >= HURRY.from ? HURRY.step : 1
  f.invuln = Math.max(f.invuln, 3)
  hangUp(f, 3)
  if (t) {
    if (t.held !== f.id + 1 || t.act === ACT.DEAD) {
      stop(f)
      return
    }
    t.invuln = Math.max(t.invuln, 3)
    t.stagger = 10
    t.act = ACT.STAGGER
    if (f.holdT < S.fall) share(w, f, t, was, f.holdT)
    else land(w, f, t)
  }
  if (f.holdT >= S.len) stop(f)
}

/** The enemy meets the ground. */
function land(w: World, f: Fighter, t: Fighter): void {
  const S = FINALES[f.hero]!, fx = -sin(f.holdA), fz = -cos(f.holdA)
  share(w, f, t, 0, 0)
  put(w, f, t)
  t.held = 0
  t.noHold = 60
  t.invuln = 0
  f.hold = 0
  let left = 1
  for (const [, p] of S.hits) left -= p
  const x = f.mkx, y = f.mky + 0.6, z = f.mkz
  // everything around: the ground, the houses, and others who stand too near
  blastAt(w, f, x, y, z, S.r, 34, 17, 8, 0.7, true, S.elem === 1 ? 3 : 0, 0, [t.id], S.elem, S.dig)
  flare(w, f.id, x, y, z, Math.min(11, S.r), S.elem)
  chain(w, f, x, y, z, Math.min(11, S.r), S.elem, 8)
  hurtBy(w, f, t, f.sceneD * left)
  say(w, f, t, 50)
  if (t.act === ACT.DEAD) return
  t.pos.y = f.mky + 0.4
  throwFar(w, t, fx, fz, { ...THROW.heavy, up: 7 })
  t.act = ACT.STAGGER
  t.stagger = Math.max(t.stagger, t.launchT)
  // room to breathe: nobody hits him again before he stands
  t.invuln = Math.max(t.invuln, t.launchT + 30)
}

function stop(f: Fighter): void {
  const t = f.hold
  f.hold = 0
  f.act = ACT.NONE
  f.actT = 0
  f.holdM = 0
  f.holdT = 0
  f.sceneD = 0
  f.invuln = Math.max(f.invuln, 20)
  void t
}

/** After all fighters moved: both stand where the scene wants them. True: this fighter is in a scene. */
export function keepScene(w: World, f: Fighter): boolean {
  if (f.act !== ACT.GRAB || f.holdM !== SCENE) return false
  put(w, f, f.hold > 0 ? w.fighters[f.hold - 1]! : null)
  return true
}
