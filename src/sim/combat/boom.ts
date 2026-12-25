// Explosions. A strong special move does not just end: it blows up, and smaller blasts follow around it.
// boom() is the first one, w.booms the ones that wait. Pure and deterministic.
import type { Fighter } from '../fighter'
import { cos, sin, TWO_PI } from '../dmath'
import { next } from '../rng'
import { terrainAt } from '../physics/geom'
import type { World } from '../world'

/** An explosion that waits. */
export type Later = { at: number; owner: number; x: number; y: number; z: number; r: number; dmg: number; elem: number }
export type BlastFn = (w: World, a: Fighter, x: number, y: number, z: number, r: number, dmg: number, kb: number, up: number, stun: number, burn: number, elem: number, dig: number) => void

export const BOOM = {
  first: 7, // ticks to the first follow-up
  every: 5, // ticks between them
  small: 0.42, // size of a follow-up
  dmg: 4, // each. They are for the show, and for the houses
} as const

/** Only the picture, the sound and the shake: the blast itself was there already. elem goes in src. */
export function flare(w: World, owner: number, x: number, y: number, z: number, r: number, elem: number): void {
  w.events.push({ kind: 'boom', f: owner, x, y, z, a: r, src: elem })
}

/** n more explosions around a place, one after the other, from the middle outwards. */
export function chain(w: World, a: Fighter, x: number, y: number, z: number, r: number, elem: number, n: number): void {
  const a0 = next(w.rng) * TWO_PI
  for (let k = 0; k < n; k++) {
    const q = a0 + k * 2.4, d = r * (0.35 + (0.75 * (k + 1)) / n)
    const px = x + cos(q) * d, pz = z + sin(q) * d, g = terrainAt(w.geo.hf, px, pz)
    // on the ground when the ground is near, else in the air around it
    const near = g && y - g.h < r * 1.2 && y - g.h > -3
    w.booms.push({ at: w.tick + BOOM.first + k * BOOM.every, owner: a.id, x: px, y: near ? g.h + 0.7 : y + (next(w.rng) - 0.5) * r, z: pz, r: Math.max(1.8, r * BOOM.small * (0.8 + 0.4 * next(w.rng))), dmg: BOOM.dmg, elem })
  }
  if (w.booms.length > 40) w.booms.splice(0, w.booms.length - 40)
}

export function stepBooms(w: World, blast: BlastFn): void {
  let k = 0
  while (k < w.booms.length) {
    const b = w.booms[k]!
    if (w.tick < b.at) {
      k++
      continue
    }
    w.booms.splice(k, 1)
    const o = w.fighters[b.owner]
    if (!o) continue
    blast(w, o, b.x, b.y, b.z, b.r, b.dmg, 4, 3, 0.2, 0, b.elem, 0.25)
    flare(w, b.owner, b.x, b.y, b.z, b.r, b.elem)
  }
}
