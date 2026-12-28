// Room to breathe. A fighter who could do nothing for a while gets a safe moment when he is free again: nobody can hit him, whatever
// comes. He can use it to run, to block, or to hit back: the first blow that he lands ends it. So there is no endless chain of
// combos, throws, skills and shots, from one enemy or from many.
// A bot gets a much shorter moment: the player shall not hit the air.
import { ACT, type Fighter } from '../fighter'
import type { World } from '../world'

export const BREATH = {
  /** ticks without control that earn the moment, how many free ticks come first, and how long it is */
  man: { from: 20, free: 1, safe: 66, long: 90 },
  /** a player against a player: a whole combo is allowed, then comes the moment */
  duel: { from: 60, free: 4, safe: 48, long: 66 },
  bot: { from: 60, free: 5, safe: 16, long: 24 },
  /** so many ticks in the hands of the enemy make it the long one */
  much: 100,
  /** what is left of it after his first blow */
  cut: 10,
  /** a player whom a bot has in his hands breaks free by himself after so many ticks of stun (all others: BREAK.max) */
  most: 84,
  /** the same with grabs and hit stop counted */
  all: 110,
  /** a player who was blown away by a critical hit: no other one for so long */
  critRest: 720,
  /** ticks of the flight after which a key brings him back on his feet */
  recover: 20,
} as const

export const helpless = (f: Fighter): boolean => f.act === ACT.STAGGER || f.state === 'launched' || f.downT > 0 || f.held > 0 || f.crit > 0

/** Every tick, for every fighter, before anything else. */
export function breathe(w: World, f: Fighter): void {
  if (f.brT > 0) f.brT -= 1
  if (f.act === ACT.DEAD) {
    f.hlpT = f.hlpF = f.brT = 0
    return
  }
  if (helpless(f)) {
    f.hlpT += 1
    f.hlpF = 0
    return
  }
  if (f.hlpT === 0) return
  const q = f.bot > 0 ? BREATH.bot : (w.fighters[f.lastHitBy]?.bot ?? 0) > 0 ? BREATH.man : BREATH.duel
  f.hlpF += 1
  if (f.hlpF >= q.free && f.hlpT >= q.from) {
    const n = f.hlpT >= BREATH.much ? q.long : q.safe
    f.invuln = Math.max(f.invuln, n)
    f.brT = f.invuln
    f.hlpT = f.hlpF = 0
    // what still burns on him goes out
    if (f.bot === 0) f.burnT = 0
    w.events.push({ kind: 'breath', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: n })
  } else if (f.hlpF > 14) f.hlpT = f.hlpF = 0
}

/** His blow lands: from now on he can be hit again. */
export function spend(f: Fighter): void {
  if (f.brT <= 0) return
  f.brT = 0
  f.invuln = Math.min(f.invuln, BREATH.cut)
}
