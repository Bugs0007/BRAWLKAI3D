// The mind of a fighter who is thrown to another island and is afraid. He has no animation: every limb decides for itself, again and
// again, what it does now (row for balance, snatch at the air, beat, pedal, look for the ground, go limp), and the ragdoll
// (ragdoll.ts) only tries to do it with weak muscles against the wind. What he does depends on how he tumbles and how near the
// crash is, so no two flights are the same. The same mind has the voice, the mouth and the eyes, so they tell one story.
// Render only: nothing here changes the fight.
import { nth, take, takes } from '../../audio/voice'

type V3 = [number, number, number]
type ArmAct = 'row' | 'snatch' | 'beat' | 'out' | 'cover' | 'limp'
type LegAct = 'pedal' | 'kick' | 'ground' | 'tuck' | 'limp'
/** One limb. Directions: to its own side, up along the trunk, to the front. */
export type Will = {
  act: ArmAct | LegAct
  readonly upper: V3
  readonly lower: V3
  /** muscle 0..1: 0 = the wind has it */
  force: number
  /** hand: 1 fist, 0 loose, -1 open with spread fingers */
  grip: number
  /** how much of a world direction is in it (snatch, ground), and which */
  world: number
  readonly to: V3
}
type Own = { t: number; dur: number; turn: number; speed: number; size: number; bias: number; strong: number }
/** where he looks: free = where the head is thrown */
export type Glance = 'free' | 'foe' | 'down' | 'hands' | 'crash'
/** what he feels of the flight, once per frame */
export type Sense = {
  /** part of the flight that is over, 0..1, and the seconds that are left */
  k: number
  left: number
  /** how fast the trunk falls over to the front (+) and to his right (+), radians per second */
  pitch: number
  roll: number
  /** the way he flies, unit vector */
  way: { x: number; y: number; z: number }
}
/** the fighters who have a voice of their own */
const VOICES = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra']
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x)

export class Panic {
  t = 0
  /** left leg, right leg, left arm, right arm: the order of the ragdoll */
  readonly limbs: Will[] = [0, 1, 2, 3].map(() => ({ act: 'limp', upper: [0, 0, 0], lower: [0, 0, 0], force: 0, grip: 0, world: 0, to: [0, 1, 0] }))
  private readonly own: Own[] = [0, 1, 2, 3].map(() => ({ t: 0, dur: 0, turn: 0, speed: 0, size: 1, bias: 0, strong: 0 }))
  /** the trunk winds itself: shoulders against the hips, and back and forth */
  twist = 0
  bend = 0
  look: Glance = 'free'
  /** how strongly he wants to look there, 0..1 */
  wish = 0
  /** how loud he shouts now, 0..1: the mouth follows it */
  cry = 0
  /** a shout begins now: the name of the recording. Taken by the one who plays it */
  say: string | null = null
  private lookT = 0
  private shoutT = 0
  private shoutLen = 0
  private quiet = 0
  private shouts = 0
  private last = -1
  private held = 0
  private nextHold: number
  private readonly w1: number
  private readonly w2: number

  constructor(readonly hero: string, private readonly rnd: () => number = Math.random) {
    this.quiet = 0.10 + 0.12 * rnd()
    this.nextHold = 0.75 + 0.7 * rnd()
    this.w1 = rnd() * 6
    this.w2 = rnd() * 6
  }

  private pick<T extends string>(c: [T, number][]): T {
    let r = this.rnd() * c.reduce((s, [, w]) => s + Math.max(0, w), 0)
    for (const [n, w] of c) {
      r -= Math.max(0, w)
      if (r <= 0) return n
    }
    return c[0]![0]
  }

  update(s: Sense, dt: number): void {
    if (dt <= 0) return
    this.t += dt
    // the blow has the body first. Then he wakes up, and it breaks out of him
    const wake = clamp((this.t - 0.08) / 0.16, 0, 1), brace = s.left < 0.42 && s.k > 0.5
    // now and then he is stiff with fear for a moment
    if (this.held > 0) this.held -= dt
    else if (this.t > this.nextHold && !brace) {
      this.held = 0.12 + 0.16 * this.rnd()
      this.nextHold = this.t + 0.9 + 1.1 * this.rnd()
    }
    for (let n = 0; n < 4; n++) {
      const w = this.limbs[n]!, o = this.own[n]!
      o.t += dt
      const last = w.act === 'cover' || w.act === 'tuck'
      if (o.t >= o.dur || (brace && !last && o.t > 0.12 && this.rnd() < dt * 9)) this.choose(n, s, brace)
      const stiff = this.held > 0 ? 0.25 : 1
      o.turn += o.speed * stiff * dt
      if (n < 2) this.leg(w, o)
      else this.arm(w, o)
      w.force = wake * o.strong * (this.held > 0 ? 0.8 : 1)
      // fear in the hands: they shake
      const shake = 0.07 * Math.sin(this.t * (57 + n * 5) + n)
      w.lower[0] += shake
      w.lower[1] += shake * 0.6
    }
    this.twist = wake * (0.42 * Math.sin(this.t * 2.9 + this.w1) + 0.2 * Math.sin(this.t * 4.7 + this.w2))
    this.bend = wake * (0.30 * Math.sin(this.t * 2.3 + this.w2) + 0.14 * Math.sin(this.t * 5.3 + this.w1))
    this.eyes(s, dt, brace)
    this.voice(s, dt)
  }

  private choose(n: number, s: Sense, brace: boolean): void {
    const w = this.limbs[n]!, o = this.own[n]!, r = this.rnd, other = this.limbs[n ^ 1]!
    o.t = 0
    o.size = 0.75 + 0.5 * r()
    o.bias = r() - 0.5
    o.strong = 0.7 + 0.3 * r()
    w.world = 0
    if (n < 2) {
      const a: LegAct = brace ? this.pick([['tuck', 3], ['ground', 2]]) : this.pick([['pedal', other.act === 'pedal' ? 4 : 2.4], ['kick', 1.3], ['ground', 0.9], ['limp', 0.6]])
      w.act = a
      o.dur = a === 'pedal' ? 0.5 + 0.7 * r() : a === 'kick' ? 0.24 + 0.16 * r() : a === 'limp' ? 0.15 + 0.2 * r() : 0.35 + 0.35 * r()
      if (a === 'pedal') {
        // a run in the air: the other leg is half a step away, about
        o.speed = 9 + 5 * r()
        if (other.act === 'pedal') {
          o.turn = this.own[n ^ 1]!.turn + Math.PI + 0.9 * (r() - 0.5)
          o.speed = this.own[n ^ 1]!.speed * (0.9 + 0.2 * r())
        }
      }
      if (a === 'ground') this.world(w, 0, -1, 0, 0.75)
      if (a === 'limp') o.strong *= 0.25
      return
    }
    // he falls over: the arms row against it. The faster he falls, the more
    const fall = Math.hypot(s.pitch, s.roll)
    const a: ArmAct = brace ? this.pick([['cover', 3], ['snatch', 1.2]])
      : this.pick([['row', 1.2 + 0.9 * Math.min(3, fall)], ['snatch', 2.1], ['beat', 1.3], ['out', 0.8], ['limp', 0.4]])
    w.act = a
    o.dur = a === 'row' ? 0.5 + 0.6 * r() : a === 'snatch' ? 0.30 + 0.22 * r() : a === 'beat' ? 0.4 + 0.5 * r() : a === 'cover' ? 1 : a === 'limp' ? 0.14 + 0.16 * r() : 0.25 + 0.3 * r()
    if (a === 'row') {
      const side = n === 2 ? -1 : 1, way = s.pitch + side * s.roll * 0.8
      o.speed = (Math.abs(way) > 0.25 ? Math.sign(way) : r() < 0.5 ? 1 : -1) * (8 + 5 * r())
    } else if (a === 'beat') o.speed = 13 + 7 * r()
    else if (a === 'snatch') {
      // something to hold: above him, back where he came from, or beside him. There is nothing
      const q = r(), v = s.way
      if (q < 0.4) this.world(w, r() - 0.5, 1, r() - 0.5, 0.7)
      else if (q < 0.8) this.world(w, -v.x + 0.7 * (r() - 0.5), -v.y + 0.5 * r(), -v.z + 0.7 * (r() - 0.5), 0.75)
      else this.world(w, r() - 0.5, -0.2, r() - 0.5, 0.5)
    } else if (a === 'limp') o.strong *= 0.25
  }

  private world(w: Will, x: number, y: number, z: number, k: number): void {
    const l = Math.hypot(x, y, z) || 1
    w.to[0] = x / l
    w.to[1] = y / l
    w.to[2] = z / l
    w.world = k
  }

  private arm(w: Will, o: Own): void {
    const u = clamp(o.t / o.dur, 0, 1), c = Math.cos(o.turn), s = Math.sin(o.turn), k = o.size
    switch (w.act) {
      case 'row': {
        // a big circle beside the body, the forearm comes later
        const c2 = Math.cos(o.turn - 0.8), s2 = Math.sin(o.turn - 0.8)
        set(w.upper, 0.50 + 0.3 * o.bias, 0.1 + c * k, 0.55 + 0.75 * s * k)
        set(w.lower, 0.12, 0.15 + c2, 0.6 + 0.7 * s2)
        w.grip = -0.75
        break
      }
      case 'snatch': {
        // out it goes with an open hand, the hand closes on nothing, and it comes back
        const back = clamp((u - 0.62) / 0.38, 0, 1)
        set(w.upper, 0.35 + 0.5 * o.bias, 0.45 - 0.6 * back, 0.85 - 0.2 * back)
        set(w.lower, 0.10 - 0.4 * back, 0.45 + 0.35 * back, 0.9)
        if (back > 0) w.world *= 0.86
        w.grip = u < 0.5 ? -1 : -1 + 1.9 * clamp((u - 0.5) / 0.14, 0, 1)
        break
      }
      case 'beat': // wings that are not there
        set(w.upper, 0.80, 0.25 + 0.75 * s * k, 0.60 + 0.3 * o.bias)
        set(w.lower, 0.25, 0.3 + 0.9 * Math.sin(o.turn - 0.9) * k, 0.7)
        w.grip = -0.6
        break
      case 'out':
        set(w.upper, 0.8, 0.35 + 0.8 * o.bias, 0.5)
        set(w.lower, 0.5, 0.5 + 0.6 * o.bias, 0.6)
        w.grip = -1
        break
      case 'cover':
        set(w.upper, 0.18, 0.30 + 0.2 * o.bias, 0.9)
        set(w.lower, -0.55, 0.75, 0.35)
        w.grip = -0.5
        break
      default:
        set(w.upper, 0.5, 0.1, 0.4)
        set(w.lower, 0.2, 0.2, 0.6)
        w.grip = 0
    }
  }

  private leg(w: Will, o: Own): void {
    const u = clamp(o.t / o.dur, 0, 1), s = Math.sin(o.turn), k = o.size
    switch (w.act) {
      case 'pedal':
        set(w.upper, 0.14 + 0.15 * o.bias, -0.5, 0.60 + 0.72 * s * k)
        // the shin folds when the knee comes up
        set(w.lower, 0.05, -0.85, -0.30 - 0.85 * Math.max(0, Math.cos(o.turn + 0.3)))
        break
      case 'kick': {
        const out = Math.sin(Math.PI * Math.min(1, u * 1.25))
        set(w.upper, 0.25 + 0.3 * o.bias, -0.35, 0.75)
        set(w.lower, 0.15, -0.75 + 0.55 * out, -0.4 + 1.3 * out)
        break
      }
      case 'ground':
        set(w.upper, 0.2, -0.8, 0.45)
        set(w.lower, 0.1, -0.95, 0.05)
        break
      case 'tuck':
        set(w.upper, 0.22, 0.10 + 0.2 * o.bias, 0.95)
        set(w.lower, 0.02, -0.92, -0.10)
        break
      default:
        set(w.upper, 0.2, -0.5, 0.4)
        set(w.lower, 0.1, -0.8, 0.0)
    }
  }

  private eyes(s: Sense, dt: number, brace: boolean): void {
    this.lookT -= dt
    if (brace) {
      this.look = 'crash'
      this.wish += (0.95 - this.wish) * Math.min(1, dt * 7)
      return
    }
    if (this.lookT <= 0) {
      const was = this.look
      do this.look = this.pick<Glance>(this.t < 0.3 ? [['foe', 1]] : [['foe', 1.6], ['down', 1.5], ['hands', 1.1], ['free', 1.6], ['crash', s.k > 0.35 ? 1.2 : 0]])
      while (this.look === was && this.t >= 0.3)
      this.lookT = 0.35 + 0.45 * this.rnd()
    }
    const most = this.look === 'free' ? 0 : this.look === 'crash' ? 0.7 : 0.6
    this.wish += (most - this.wish) * Math.min(1, dt * 6)
  }

  /** One long shout, a gasp, and one more: how many there are comes from the length of the flight. */
  private voice(s: Sense, dt: number): void {
    if (this.shoutLen > 0) {
      this.shoutT += dt
      const u = this.shoutT / this.shoutLen
      this.cry = Math.min(1, this.shoutT / 0.07) * (u < 0.7 ? 1 : Math.max(0, 1 - (u - 0.7) / 0.3))
      if (u >= 1) {
        this.shoutLen = 0
        this.quiet = 0.18 + 0.22 * this.rnd()
      }
      return
    }
    this.cry = 0
    this.quiet -= dt
    if (this.quiet > 0) return
    const v = VOICES.includes(this.hero) ? this.hero : 'ember', short = this.shouts > 0 || s.left < 0.7
    const id = short ? `yelp-${v}` : `scream-${v}`, n = Math.max(1, takes(id))
    let k = Math.floor(this.rnd() * n)
    if (k === this.last && short) k = (k + 1) % n
    this.last = short ? k : -1
    this.say = nth(id, k) || id
    this.shoutLen = take(this.say)?.[2] ?? (short ? 0.5 : 1.4)
    this.shoutT = 0
    this.shouts++
  }
}
/** the grunt of the crash */
export const oof = (hero: string, rnd = Math.random): string => {
  const id = `oof-${VOICES.includes(hero) ? hero : 'ember'}`
  return nth(id, Math.floor(rnd() * Math.max(1, takes(id)))) || id
}
function set(v: V3, x: number, y: number, z: number): void {
  v[0] = x
  v[1] = y
  v[2] = z
}
