// The course of every fighter: SHOW ME must work. One press from the distance of the lesson hits a partner who stands still, and a
// combo of the course can be done in one go.
import { describe, expect, it } from 'vitest'
import { COURSE, heroLessons } from '../src/render/lessons'
import { demoKeys, type Ctx, type Lesson } from '../src/render/tutorial'
import { NO_INPUT, quantYaw } from '../src/sim/input'
import { createWorld, step } from '../src/sim/world'
import { HERO_IDS, type HeroId } from '../src/sim/movement/tuning'

/** plays the demonstration of a lesson like Tutorial.player does, and lets the lesson count */
export function demo(hero: HeroId, l: Lesson, times: number): number {
  const w = createWorld({ crit: 0, killLimit: 0, seed: 1, map: 'sky-temple', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }, { hero: hero === 'tide' ? 'boulder' : 'tide', bot: 0, team: 1, spawn: 4 }] })
  const [me, foe] = w.fighters as [(typeof w.fighters)[0], (typeof w.fighters)[0]]
  const n: Record<string, number> = {}
  const c = (): Ctx => ({ w, me, foe, n, events: w.events, yaw: 0, locked: true })
  for (let i = 0; i < 90; i++) step(w, [NO_INPUT, NO_INPUT])
  let best = 0
  for (let r = 0; r < times; r++) {
    l.start!(c())
    for (let t = 0; t < (l.steps ? 560 : 230); t++) {
      const yaw = Math.atan2(me.pos.x - foe.pos.x, me.pos.z - foe.pos.z)
      step(w, [{ ...NO_INPUT, yaw: quantYaw(yaw), buttons: demoKeys(l, t, n) }, { ...NO_INPUT, yaw: quantYaw(yaw + Math.PI) }])
      foe.hp = foe.maxHp
      l.each!(c())
      best = Math.max(best, l.done(c()))
    }
  }
  return best
}

describe('the course of a fighter', () => {
  for (const h of HERO_IDS.filter(q => COURSE[q])) {
    it(h, () => {
      const bad: string[] = []
      for (const l of heroLessons(h)) if (l.demo) {
        const got = demo(h, l, l.steps ? 1 : 2)
        if (got < 1) bad.push(`${l.name} ${got.toFixed(2)}`)
      }
      expect(bad).toEqual([])
    })
  }
})
