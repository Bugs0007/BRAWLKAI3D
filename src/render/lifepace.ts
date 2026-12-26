// Two moments of a fight belong to one fighter alone: he is knocked out and his body turns into his element, and he comes back out
// of it. Both run in slow motion and both get the picture, in a match, in WATCH and in replays. Everything here counts in ticks of
// the fight, so that the body, the camera and the film script agree on when it happens. Render only.
import { REBIRTH } from '../sim/combat/rebirth'
import type { SimEvent } from '../sim/events'
import { ACT, type Fighter } from '../sim/fighter'
import type { World } from '../sim/world'

/** ticks after the knock-out in which the body dissolves (fighters.ts spirit()). The body that ends the match lies there longer. */
export const FADE = { from: 43, to: 100, lastFrom: 90, lastTo: 180 } as const
/** ticks after `gather`: the body closes. Then he dives */
export const FORM = { from: 30, to: REBIRTH.form } as const

const smooth = (k: number): number => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k))
/** 1 outside, `to` between a and b, soft on both sides. */
const dip = (t: number, a: number, b: number, to: number, into: number, out: number): number =>
  1 + (to - 1) * (t < a ? smooth((t - a + into) / into) : t > b ? 1 - smooth((t - b) / out) : 1)

/** Speed of the fight `t` ticks after a knock-out. */
export const fadePace = (t: number, last: boolean): number => (last ? dip(t, 98, 142, 0.34, 10, 24) : dip(t, FADE.from + 4, 82, 0.27, 9, 16))
/** Speed of the fight `t` ticks after his element begins to come together: slow while the body closes and while he falls out of it. */
export const formPace = (t: number): number => dip(t, FORM.from, FORM.to + 5, 0.36, 14, 16)

export type Life = { id: number; kind: 'fade' | 'form'; /** ticks since it began */ t: number; last: boolean }

export class LifePace {
  private readonly out = new Map<number, number>()
  private readonly back = new Map<number, number>()

  onEvents(events: readonly SimEvent[], w: World): void {
    for (const e of events) {
      if ((w.fighters[e.f]?.clone ?? 1) !== 0) continue
      if (e.kind === 'ko') {
        // out of the world: there is no body to look at
        if (e.a === 1) this.out.delete(e.f)
        else this.out.set(e.f, w.tick)
        this.back.delete(e.f)
      } else if (e.kind === 'gather') {
        this.out.delete(e.f)
        this.back.set(e.f, w.tick)
      }
    }
  }

  /** What happens to this fighter now. part: 0..1, how far between two ticks. */
  of(w: World, f: Fighter, part = 0): Life | null {
    const last = w.winner >= 0
    const a = this.out.get(f.id)
    if (a !== undefined && f.act === ACT.DEAD && f.born === 0) {
      const t = w.tick - a + part
      return t < (last ? FADE.lastTo : FADE.to) + 4 ? { id: f.id, kind: 'fade', t, last } : null
    }
    const b = this.back.get(f.id)
    if (b !== undefined) {
      const t = w.tick - b + part
      if (t < FORM.to + 40) return { id: f.id, kind: 'form', t, last }
    }
    return null
  }

  /** How fast the fight runs for the moment of this fighter. */
  pace(w: World, f: Fighter | undefined): number {
    const l = f && this.of(w, f)
    return !l ? 1 : l.kind === 'fade' ? fadePace(l.t, l.last) : formPace(l.t)
  }
}
