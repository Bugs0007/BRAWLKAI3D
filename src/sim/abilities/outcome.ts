// Two strong attacks of different elements met and blew up (combat/clash.ts, abilities/dragon.ts). This is what stays behind.
//   fire + water      : a big cloud of steam, fires go out          water + lightning : steam, and the water carries the current
//   fire + earth      : lava rain, the ground burns                 water + shadow    : ink: a dark mist that slows
//   fire + air        : a whirl of fire                             earth + air       : a sandstorm, stones fly in it
//   fire + lightning  : plasma: more and wider explosions           earth + lightning : the rock bursts into charged splinters
//   fire + shadow     : cold fire: burns and slows                  earth + shadow    : stones hang in the air and are drawn in
//   water + earth     : a pool of mud                               air + lightning   : a thunderstorm on the spot
//   water + air       : ice rain                                    air + shadow      : a black wind that pulls
//   lightning + shadow: a flash that swallows the light             the same twice    : simply more of it
// The storms that stay belong to the winner, are weak, and end soon. Pure and deterministic. Picture: render/fx/outcomefx.ts.
import { ACT, type Fighter } from '../fighter'
import { chain } from '../combat/boom'
import { cos, sin, TWO_PI } from '../dmath'
import { addFire, OBJ, spawnObject } from '../level/living'
import { spawnDebris } from '../physics/chunks'
import { terrainAt } from '../physics/geom'
import { next } from '../rng'
import type { World } from '../world'
import type { Zone } from './engine'

export const FIRE = 1, WATER = 2, EARTH = 3, AIR = 4, BOLT = 5, DARK = 6
/** Event 'mix': a = OUT + first * 7 + second (first < second), src = size: 0 small, 1 strong, 2 two supers or two dragons */
export const OUT = 100
export const pairOf = (a: number): [number, number] | null => (a < OUT ? null : [Math.floor((a - OUT) / 7), (a - OUT) % 7])

export function sayOutcome(w: World, owner: number, ea: number, eb: number, x: number, y: number, z: number, size: number): void {
  if (ea < 1 || eb < 1) return
  w.events.push({ kind: 'mix', f: owner, x, y, z, a: OUT + Math.min(ea, eb) * 7 + Math.max(ea, eb), src: size })
}

/** win: the one who owns what stays (the winner of the push, else the first one). */
export function outcome(w: World, win: Fighter, ea: number, eb: number, x: number, y: number, z: number, r: number, big: boolean): void {
  if (ea < 1 || eb < 1) return
  sayOutcome(w, win.id, ea, eb, x, y, z, big ? 2 : 1)
  if (ea === eb) {
    chain(w, win, x, y, z, r, ea, big ? 4 : 2)
    return
  }
  const p = Math.min(ea, eb), q = Math.max(ea, eb), k = big ? 1.5 : 1
  const g = terrainAt(w.geo.hf, x, z), low = g !== null && g.h > -20 && y - g.h < 9 * k, gy = low ? g.h : y - 1
  const is = (a: number, b: number): boolean => p === a && q === b
  const near = (f: Fighter, d: number): boolean => f.act !== ACT.DEAD && (f.pos.x - x) * (f.pos.x - x) + (f.pos.z - z) * (f.pos.z - z) < d * d && Math.abs(f.pos.y + 0.9 - y) < d
  const all = (d: number, fn: (f: Fighter) => void): void => {
    for (const f of w.fighters) if (near(f, d)) fn(f)
  }
  const storm = (elem: number, o: Partial<Zone>): void => {
    w.zones.push({ fin: 0, owner: win.id, x, y: low ? gy + 1 : y, z, r: 4 * k, dmg: 2, kb: 2, up: 2, stun: 0.25, t: 8, left: Math.round(4 * k), every: 18, pull: 4, burn: 0, fall: false, shape: 0, tint: 0, hit: [], solo: false, elem, crater: 0, took: 0, ...o })
  }
  const stones = (n: number, sp: number): void => {
    for (let i = 0; i < n; i++) {
      const a = next(w.rng) * TWO_PI, v = sp * (0.5 + next(w.rng) * 0.7)
      spawnDebris(w, x + cos(a) * 0.6, Math.max(y, gy + 0.6), z + sin(a) * 0.6, 0, 0.12 + next(w.rng) * 0.16, cos(a) * v, 3 + next(w.rng) * 6, sin(a) * v)
    }
  }
  if (is(FIRE, WATER) || is(WATER, BOLT) || is(WATER, DARK)) {
    spawnObject(w, win.id, OBJ.STEAM, x, gy, z, 0, 4.2 * k, 1, 1, 1, 2.6)
    if (p === FIRE) all(6 * k, f => (f.burnT = 0))
    else if (q === BOLT) {
      all(6 * k, f => (f.wetT = 240))
      storm(BOLT, { dmg: 2.4, stun: 0.4, pull: 1.5 })
    } else all(6 * k, f => (f.slowT = Math.max(f.slowT, 110)))
  } else if (is(FIRE, EARTH)) {
    if (low) for (let i = 0; i < 5 * k; i++) {
      const a = next(w.rng) * TWO_PI, d = (1 + next(w.rng) * 4) * k
      addFire(w, x + cos(a) * d, gy + 0.1, z + sin(a) * d, 4)
    }
    stones(5, 9)
  } else if (is(FIRE, AIR)) storm(AIR, { took: FIRE, burn: 1.5, up: 5, r: 3.6 * k })
  else if (is(FIRE, BOLT)) {
    chain(w, win, x, y, z, r * 1.25, BOLT, big ? 6 : 3)
    all(r, f => (f.burnT = Math.max(f.burnT, 90)))
  } else if (is(FIRE, DARK)) all(r, f => {
    f.burnT = Math.max(f.burnT, 120)
    f.slowT = Math.max(f.slowT, 80)
  })
  else if (is(WATER, EARTH)) {
    if (low) spawnObject(w, win.id, OBJ.MUD, x, gy, z, 0, 4 * k, 1, 1, 1, 6)
    else all(r, f => (f.slowT = Math.max(f.slowT, 80)))
  } else if (is(WATER, AIR)) all(6.5 * k, f => {
    f.wetT = 240
    f.slowT = Math.max(f.slowT, 80)
  })
  else if (is(EARTH, AIR)) {
    stones(10, 7)
    storm(AIR, { deb: 1, r: 4 * k, up: 4 })
  } else if (is(EARTH, BOLT)) stones(12, 14)
  else if (is(EARTH, DARK)) {
    stones(8, 4)
    storm(DARK, { pull: 7, r: 4.4 * k })
  } else if (is(AIR, BOLT)) storm(BOLT, { r: 5 * k, left: Math.round(5 * k), pull: 2 })
  else if (is(AIR, DARK)) storm(DARK, { pull: 8, r: 4.6 * k })
  else chain(w, win, x, y, z, r, DARK, big ? 6 : 3)
}
