// The clock of a match with friends inside the game loop (render/app.ts). The match itself is made in the page around this frame
// (src/net/room.ts); this part asks for the input, plays the ticks and keeps going while the page is hidden.
import { NO_INPUT, type Intent } from '../sim/input'
import { hashState } from '../sim/hash'
import { DT, type World } from '../sim/world'
import type { Match } from './room'
import type { Frame } from './wire'

/** The room of the page around this frame. */
export function roomMatch(): Match | null {
  try {
    return ((window.parent as unknown as { __bkRoom?: { match: Match | null } }).__bkRoom ?? null)?.match ?? null
  } catch {
    return null
  }
}

/** Small and quick: enough to see that two devices show the same fight. */
export const quickHash = (w: World): string => hashState({ r: w.rng.state, f: w.fighters.map(f => [f.pos.x, f.pos.y, f.pos.z, f.hp, f.power]) })

export class NetPlay {
  /** the fight runs */
  going = false
  /** the picture was behind for a moment: the line is bad */
  dry = 0
  private acc = 0
  private inAcc = 0
  private last = performance.now()
  /** seconds that the smooth clock of the picture has lost against the real one */
  private debt = 0
  /** the worker keeps the time now: the browser gives this page no pictures */
  private shadow = false
  private own: Intent = NO_INPUT
  /** for the tests */
  private readonly log: Record<number, string> = {}

  constructor(readonly m: Match, private readonly w: World, private readonly run: (all: Intent[]) => void) {
    ;(window as unknown as { __bkNet: unknown }).__bkNet = { log: this.log, me: m.seat, play: this }
    if (m.late) this.going = true
    // a page that is hidden or covered draws nothing or once in a second, but the fight of the others goes on: a worker keeps the time
    const beat = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'], { type: 'text/javascript' })))
    beat.onmessage = () => {
      const gap = performance.now() - this.last
      if (!document.hidden && gap < (this.shadow ? 14 : 120)) return
      this.shadow = true
      this.step(Math.min(gap / 1000, 0.5), () => (document.hidden ? NO_INPUT : this.own), () => {})
    }
  }

  private play(f: Frame): void {
    const all: Intent[] = this.w.fighters.map(() => NO_INPUT)
    this.m.seats.forEach((id, h) => {
      all[id] = f.in[h] ?? NO_INPUT
      this.w.fighters[id]!.bot = f.ai & (1 << h) ? this.m.skill : 0
    })
    this.run(all)
    if (this.w.tick % 60 !== 0) return
    const h = quickHash(this.w)
    this.log[this.w.tick] = h
    if (this.w.tick % 180 === 0) this.m.check(this.w.tick, h)
  }

  /** Returns where the picture is between the last two ticks, 0..1. */
  frame(dt: number, sample: () => Intent, used: () => void = () => {}): number {
    const real = Math.min(0.5, (performance.now() - this.last) / 1000)
    // dt is smooth, for the picture. The fight must also be on time, else the match of everybody runs slow: pay the difference back
    // softly. After the worker had the clock only the real time counts
    if (this.shadow) {
      dt = real
      this.debt = 0
      this.shadow = false
    } else {
      dt = Math.min(dt, 0.5)
      this.debt = Math.max(-0.25, Math.min(0.25, this.debt + real - dt))
      const pay = Math.max(-dt * 0.4, Math.min(dt * 0.4, this.debt * 0.12))
      this.debt -= pay
      dt += pay
    }
    return this.step(dt, () => (this.own = sample()), used)
  }

  private step(dt: number, sample: () => Intent, used: () => void): number {
    this.last = performance.now()
    if (!this.going) return 1
    const { host, guest } = this.m
    this.acc += dt * (guest ? guest.pace() : 1)
    if (host) {
      if (this.acc < DT) return this.acc / DT
      const own = sample()
      // a slow device: not more than a tenth of a second at once, else it never catches up
      if (this.acc > 0.1 && !this.shadow) this.acc = 0.1
      for (; this.acc >= DT; this.acc -= DT) this.play(host.tick(own))
      used()
    } else if (guest) {
      this.inAcc += dt
      if (this.inAcc >= DT) {
        const own = sample()
        for (let k = 0; this.inAcc >= DT; this.inAcc -= DT) if (k++ < 6) guest.input(own)
        used()
      }
      // far behind (he came back into the match): play without a picture, as much as this moment allows
      const t0 = performance.now()
      while (guest.late > 0 && performance.now() - t0 < 22) this.play(guest.next()!)
      if (guest.late > 0) return 1
      while (this.acc >= DT) {
        const f = guest.next()
        if (!f) {
          this.acc = DT * 0.98
          this.dry = 1
          return 1
        }
        this.acc -= DT
        this.play(f)
      }
      this.dry = Math.max(0, this.dry - dt)
    }
    return this.acc / DT
  }
}
