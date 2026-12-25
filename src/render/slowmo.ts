// Slow motion in a match. Big moments ask for it; small ones have to wait, so that the fight does not feel sticky.
// It is only the speed at which the sim ticks run: the sim itself does not know about it. Render only.
import type { SimEvent } from '../sim/events'
import type { World } from '../sim/world'

type Ask = { to: number; sec: number; /** seconds that must have passed since the last slow motion */ gap: number }

export class SlowMo {
  /** speed of the match now, 0..1 */
  pace = 1
  /** 0..1: how deep the slow motion is; for the picture and the sound */
  deep = 0
  private t = 0
  private to = 1
  private since = 99
  /** set when a new slow motion begins: its length. The app reads and clears it. */
  began = 0

  ask(a: Ask): void {
    if (this.t <= 0 && this.since < a.gap) return
    if (this.t > 0 && a.to > this.to) return
    if (this.t <= 0) this.began = a.sec
    this.to = a.to
    this.t = Math.max(this.t, a.sec)
  }

  /** me: the fighter of the player. */
  onEvents(events: readonly SimEvent[], w: World, me: number): void {
    const p = w.fighters[me]
    if (!p) return
    for (const e of events) {
      const mine = e.f === me || e.src === me
      const near = Math.hypot(e.x - p.pos.x, e.y - p.pos.y, e.z - p.pos.z)
      switch (e.kind) {
        case 'ko':
          this.ask(mine ? { to: 0.16, sec: 1.15, gap: 0 } : { to: 0.4, sec: near < 14 ? 0.35 : 0, gap: 3 })
          break
        case 'crit':
          if (mine) this.ask({ to: 0.14, sec: 0.6, gap: 0.8 })
          break
        case 'smash':
          if (mine) this.ask({ to: 0.2, sec: 0.42, gap: 1.5 })
          break
        case 'through':
          if (mine || near < 12) this.ask({ to: 0.24, sec: 0.34, gap: 1.2 })
          break
        case 'throw':
          if (mine && e.a > 22) this.ask({ to: 0.32, sec: 0.2, gap: 3 })
          break
        case 'hitfx':
          // a super that lands
          if (mine && e.a > 45) this.ask({ to: 0.18, sec: 0.5, gap: 1 })
          else if (mine && e.a > 26) this.ask({ to: 0.3, sec: 0.24, gap: 3.5 })
          break
        case 'clash':
          if ((e.a === 1 || e.a === 2) && mine) this.ask({ to: 0.32, sec: 0.3, gap: 1 })
          else if (e.a > 2 && (mine || near < 25)) this.ask({ to: e.a === 4 ? 0.14 : 0.24, sec: e.a === 4 ? 0.9 : 0.4, gap: 0 })
          break
        case 'grab':
          if (e.a === 1 && mine) this.ask({ to: 0.3, sec: 0.16, gap: 2 })
          break
        case 'boom':
          if (e.a > 6.5 && near < 24) this.ask({ to: 0.3, sec: 0.28, gap: 4 })
          break
        case 'dragon':
          if (e.a === 4 && near < 45) this.ask({ to: 0.16, sec: 0.8, gap: 0 })
          else if (e.a === 0 && e.f === me) this.ask({ to: 0.35, sec: 0.5, gap: 2 })
          else if (e.a === 2 && near < 12) this.ask({ to: 0.32, sec: 0.25, gap: 2.5 })
          break
        case 'warded':
          if (e.a === 4 && mine) this.ask({ to: 0.2, sec: 0.45, gap: 0.8 })
          break
        case 'slip':
          if (e.f === me) this.ask({ to: 0.22, sec: 0.32, gap: 0.5 })
          break
        case 'pound':
          if (e.f === me && e.a > 3.8) this.ask({ to: 0.25, sec: 0.22, gap: 1.2 })
          break
        case 'demolish':
          if (near < 22) this.ask({ to: 0.35, sec: 0.5, gap: 6 })
          break
        default:
          break
      }
    }
    // the moment before a landing smash hits somebody
    if (p.state === 'pound' && p.st === 2 && w.fighters.some(o => o.team !== p.team && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 16)) this.ask({ to: 0.3, sec: 0.26, gap: 1.5 })
  }

  /** dt: real seconds. */
  update(dt: number): number {
    this.since = this.t > 0 ? 0 : this.since + dt
    this.t = Math.max(0, this.t - dt)
    const on = this.t > 0
    // fast in, soft out
    this.pace += ((on ? this.to : 1) - this.pace) * (1 - Math.exp(-dt / (on ? 0.025 : 0.13)))
    if (!on && this.pace > 0.985) this.pace = 1
    this.deep += ((on ? 1 - this.to : 0) - this.deep) * (1 - Math.exp(-dt / (on ? 0.06 : 0.2)))
    return this.pace
  }
}
