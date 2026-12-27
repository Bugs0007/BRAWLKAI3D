// The clock of a match with friends. The host decides what happens in each tick: he takes the newest input of every player, writes it
// into the log and sends the log. The guests play the log. So nobody waits for a slow player: his own fighter reacts a little later,
// and the fight of the others runs on. No browser API here: tests/net.test.ts runs it in node.
import { NO_INPUT, type Intent } from '../sim/input'
import { packFrames, packInputs, readFrames, readInputs, type Frame } from './wire'

type Seat = { queue: Intent[]; next: number; last: Intent; need: number; ai: boolean; /** ticks without news */ quiet: number }

export class HostSync {
  readonly log: Frame[] = []
  private readonly seats: Seat[]

  /** seat 0 is the host. send: to the player of a seat, may get lost */
  constructor(readonly humans: number, private readonly send: (seat: number, b: Uint8Array) => void) {
    this.seats = Array.from({ length: humans }, () => ({ queue: [], next: 0, last: NO_INPUT, need: 0, ai: false, quiet: 0 }))
  }

  recv(seat: number, b: Uint8Array): void {
    const s = this.seats[seat], m = readInputs(b)
    if (!s || !m || seat === 0) return
    s.need = Math.max(s.need, Math.min(m.need, this.log.length))
    s.quiet = 0
    // inputs that got lost for good never come: go on with what is here
    if (m.from > s.next) s.next = m.from
    for (let k = s.next - m.from; k < m.list.length; k++) {
      s.queue.push(m.list[k]!)
      s.next++
    }
  }

  /** A bot plays for him (he left), or he plays again. */
  setAi(seat: number, on: boolean): void {
    const s = this.seats[seat]
    if (!s) return
    s.ai = on
    if (on) {
      s.queue.length = 0
      s.last = NO_INPUT
    }
  }
  /** He comes back with an empty device: he needs the fight from the start. */
  restart(seat: number): void {
    const s = this.seats[seat]
    if (s) Object.assign(s, { queue: [], next: 0, last: NO_INPUT, need: 0, quiet: 0 })
  }
  /** ticks that he has not confirmed */
  behind(seat: number): number {
    return this.log.length - (this.seats[seat]?.need ?? this.log.length)
  }
  quiet(seat: number): number {
    return this.seats[seat]?.quiet ?? 0
  }

  /** The next tick of the match. */
  tick(own: Intent): Frame {
    let ai = 0
    const all = this.seats.map((s, h) => {
      if (s.ai) ai |= 1 << h
      if (h === 0) return own
      s.quiet++
      if (s.ai) return NO_INPUT
      // his inputs wait in line: when the line grows, two become one, and no press gets lost
      while (s.queue.length > 5) {
        const a = s.queue.shift()!, b = s.queue[0]!
        s.queue[0] = { ...b, buttons: a.buttons | b.buttons }
      }
      if (s.queue.length > 0) s.last = s.queue.shift()!
      // no news for half a second: he lets go of the keys
      else if (s.quiet > 30) s.last = { ...NO_INPUT, yaw: s.last.yaw, pitch: s.last.pitch }
      return s.last
    })
    const f: Frame = { in: all, ai }
    this.log.push(f)
    this.flush()
    return f
  }

  /** Send every guest what he has not confirmed. */
  flush(): void {
    this.seats.forEach((s, h) => {
      if (h === 0 || (s.ai && s.quiet > 600)) return
      // far behind: not more than one full packet per tick, the oldest first
      this.send(h, packFrames(this.log, s.need, s.next, this.humans))
    })
  }
}

export class GuestSync {
  /** ticks that wait to be played */
  readonly line: Frame[] = []
  /** the next tick that this device plays */
  at = 0
  private got = 0
  private out: Intent[] = []
  private first = 0
  /** how many ticks shall wait, so that late packets do not stop the picture */
  want = 2
  private calm = 0
  private dry = false
  private seen = false

  constructor(readonly humans: number, private readonly send: (b: Uint8Array) => void) {}

  recv(b: Uint8Array): void {
    const m = readFrames(b, this.humans)
    if (!m) return
    this.seen = true
    if (m.ack > this.first) {
      this.out.splice(0, m.ack - this.first)
      this.first = m.ack
    }
    if (m.from > this.got) return // a piece is missing: it comes again
    for (let k = this.got - m.from; k < m.frames.length; k++) {
      this.line.push(m.frames[k]!)
      this.got++
    }
  }

  /** This device's input, 60 times in a second. */
  input(i: Intent): void {
    this.out.push(i)
    // the host is silent: old inputs are worth nothing
    if (this.out.length > 100) {
      this.out.splice(0, this.out.length - 100)
      this.first += 1
    }
    this.flush()
  }
  flush(): void {
    this.send(packInputs(this.out, this.first, this.got))
  }

  /** How fast the fight shall run now: 1 = normal. */
  pace(): number {
    const over = this.line.length - this.want
    return Math.min(1.5, Math.max(0.92, 1 + over * 0.035))
  }
  /** so many ticks behind that they are played without a picture */
  get late(): number {
    return Math.max(0, this.line.length - 40)
  }

  next(): Frame | null {
    const f = this.line.shift()
    if (!f) {
      // it ran dry: from now on more ticks wait
      if (this.seen && this.at > 0 && !this.dry) this.want = Math.min(10, this.want + 1)
      this.dry = true
      this.calm = 0
      return null
    }
    this.dry = false
    this.at++
    if (++this.calm > 480) {
      this.calm = 0
      this.want = Math.max(1, this.want - 1)
    }
    return f
  }
}
