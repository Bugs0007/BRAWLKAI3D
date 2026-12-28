// The bodies in a super scene (data/heroes/finales.ts): the one who strikes and the one who takes it. A list of poses on the clock
// of the scene, and real blows (actor-poses.ts) at the ticks where one lands.
import { attackPose, smooth, snap, STANCE, type AttackName, type AttackOut, type HeroId } from '../char/actor-poses'
import { AT, lerpParams, NP, pose, type Key, type Params } from '../char/actor-rig'

const PI = Math.PI
const memo = new Map<string, Params>()
const air: Key = { ar: 1, al: 1 }
const legsDown: Key = { fr: [0.10, 0.02, -0.12], tr: [1.2, -0.1], fl: [-0.10, 0.20, 0.04], tl: [1.05, 0.1] }
/** arms wide to the sides, open hands */
const wideArms = (y: number, z: number): Key => ({ hr: [0.86, y, z], hl: [-0.86, y, z], er: [0.4, -0.9, -0.2], el: [-0.4, -0.9, -0.2], wr: [-0.4, 0.6], wl: [-0.4, 0.6], g: [-1, -1] })

const KEYS = {
  /** he hangs in the air and looks down on the other one */
  float: { ...air, ...legsDown, pr: [0.05, -0.2, 0], s: [-0.10, 0.1, 0], h: [0.18, 0, 0], hr: [0.38, -0.72, 0.12], hl: [-0.40, -0.68, 0.16], er: [0.7, -0.1, -0.8], el: [-0.7, -0.1, -0.8], g: [0.7, 0.7] },
  /** flies up, one arm ahead */
  up: { ...air, pr: [0.10, 0.2, 0], s: [-0.18, 0.2, 0], h: [-0.55, 0, 0], hr: [0.02, 1.0, 0.12], hl: [-0.34, -0.74, -0.36], er: [0.9, 0, 0.2], el: [-0.6, 0, -1], g: [1, 1], fr: [0.08, 0.0, -0.22], tr: [1.25, 0], fl: [-0.10, 0.34, 0.04], tl: [1.1, 0] },
  /** both hands carry the sky */
  carry: { ...air, ...legsDown, pr: [-0.14, 0, 0], s: [-0.34, 0, 0], h: [-0.55, 0, 0], hr: [0.36, 0.94, 0.02], hl: [-0.36, 0.94, 0.02], er: [0.9, 0.2, 0.2], el: [-0.9, 0.2, 0.2], wr: [-0.2, 1.3], wl: [-0.2, 1.3], g: [-1, -1] },
  /** and throws it down */
  hurl: { ...air, pr: [0.72, 0, 0], s: [0.55, 0, 0], h: [-0.25, 0, 0], hr: [0.22, -0.18, 0.98], hl: [-0.22, -0.18, 0.98], er: [1, 0, 0], el: [-1, 0, 0], wr: [-0.4, 1.0], wl: [-0.4, 1.0], g: [-1, -1], fr: [0.12, 0.10, -0.50], tr: [1.3, 0], fl: [-0.12, 0.42, 0.14], tl: [0.9, 0] },
  /** the first blow: the whole body behind one fist */
  rush: { ...air, pr: [0.95, 0.3, 0], s: [0.15, 0.4, 0], h: [-0.75, 0, 0], hr: [0.55, -0.50, -0.62], hl: [-0.05, 0.02, 0.92], er: [0.7, 0, -1], el: [-0.8, -0.5, 0], g: [1, 0.2], fr: [0.10, 0.10, -0.55], tr: [1.3, 0], fl: [-0.12, 0.42, -0.10], tl: [1.2, 0] },
  /** she conducts the sea: one hand high, one low */
  lead: { ...air, ...legsDown, pr: [0, -0.35, 0], s: [-0.12, -0.2, 0.05], h: [0.05, 0.2, 0], hr: [0.40, 0.86, 0.30], hl: [-0.62, -0.30, 0.50], er: [0.7, -0.4, -0.2], el: [-0.5, -0.8, -0.2], wr: [-0.4, 0.9], wl: [-0.9, 0.5], g: [-1, -1] },
  lead2: { ...air, ...legsDown, pr: [0, 0.35, 0], s: [-0.12, 0.25, -0.05], h: [0.05, -0.2, 0], hr: [0.66, -0.22, 0.52], hl: [-0.36, 0.88, 0.30], er: [0.5, -0.8, -0.2], el: [-0.7, -0.4, -0.2], wr: [-0.9, 0.5], wl: [-0.4, 0.9], g: [-1, -1] },
  /** both arms wide: all of it is hers */
  open: { ...air, ...legsDown, ...wideArms(0.30, 0.10), pr: [-0.12, 0, 0], s: [-0.36, 0, 0], h: [-0.20, 0, 0] },
  /** the arm goes out, the fingers are ready */
  snap0: { ...air, ...legsDown, pr: [0.02, -0.75, 0], s: [0, -0.25, 0], h: [0.06, 0.8, 0], hr: [0.16, 0.12, 0.92], hl: [-0.32, -0.74, 0.05], er: [0.8, -0.6, 0], el: [-0.7, 0, -0.8], wr: [1.2, 0.3], wl: [0, 0], g: [0.55, 0.2] },
  snap1: { ...air, ...legsDown, pr: [0.02, -0.75, 0], s: [0, -0.25, 0], h: [0.14, 0.8, 0], hr: [0.24, 0.24, 0.86], hl: [-0.32, -0.74, 0.05], er: [0.8, -0.6, 0], el: [-0.7, 0, -0.8], wr: [1.6, -0.2], wl: [0, 0], g: [1, 0.2] },
  /** a hand of stone goes where his hands go */
  clap0: { ...air, fr: [0.40, 0.04, 0], tr: [0.6, -0.3], fl: [-0.40, 0.10, 0.06], tl: [0.6, 0.3], kr: 0.4, kl: 0.4, pr: [0.05, 0, 0], s: [-0.25, 0, 0], h: [0.05, 0, 0], hr: [0.98, 0.10, 0.12], hl: [-0.98, 0.10, 0.12], er: [0.2, -1, -0.2], el: [-0.2, -1, -0.2], wr: [-1.4, 0.2], wl: [-1.4, 0.2], g: [-1, -1] },
  clap1: { ...air, fr: [0.40, 0.04, 0], tr: [0.6, -0.3], fl: [-0.40, 0.10, 0.06], tl: [0.6, 0.3], kr: 0.4, kl: 0.4, pr: [0.25, 0, 0], s: [0.28, 0, 0], h: [0.05, 0, 0], hr: [0.05, 0.02, 0.92], hl: [-0.05, 0.02, 0.92], er: [1, -0.3, 0], el: [-1, -0.3, 0], wr: [-1.4, 0], wl: [-1.4, 0], g: [-1, -1] },
  /** one fist pulled back over the shoulder: the size of a house hangs on it */
  load: { ...air, fr: [0.30, 0.12, -0.30], tr: [0.9, 0], fl: [-0.26, 0.42, 0.20], tl: [0.7, 0], pr: [0.10, -0.85, 0], s: [-0.20, -0.65, 0], h: [0.35, 0.9, 0], hr: [0.55, 0.55, -0.60], er: [0.9, 0.3, -0.6], wr: [-0.6, 0], hl: [-0.10, -0.15, 0.90], el: [-0.8, -0.6, 0], wl: [-1, 0.8], g: [1, -1] },
  drop: { ...air, pr: [0.95, 0.70, 0], s: [0.45, 0.55, 0], h: [-0.45, -0.4, 0], hr: [0.02, -0.42, 0.96], er: [1, 0, 0.1], wr: [-0.6, 0], hl: [-0.60, 0.10, -0.55], el: [-0.5, 0, -0.9], g: [1, 1], fr: [0.16, 0.20, -0.55], tr: [1.3, 0], fl: [-0.18, 0.55, -0.05], tl: [1.1, 0] },
  /** he stands in the air, two fingers up: a blade of wind */
  still: { ...air, fr: [0.05, 0.0, -0.05], tr: [1.3, 0], fl: [-0.05, 0.04, 0.02], tl: [1.3, 0], pr: [0, -0.75, 0], s: [0.02, -0.15, 0], h: [0.10, 0.8, 0], hr: [-0.06, 0.36, 0.52], er: [0.8, -0.7, 0], wr: [1.4, 0.1], hl: [-0.28, -0.82, -0.12], el: [-0.6, 0, -0.8], wl: [0, 0], g: [0.1, -0.4] },
  /** he has cut already: the hand is far behind, his back is to the enemy */
  cut: { ...air, pr: [0.55, 0.85, 0], s: [0.15, 0.55, 0], h: [-0.30, -0.4, 0], hr: [0.92, -0.05, -0.38], er: [0.5, -0.6, -0.6], wr: [-0.4, 0.2], hl: [-0.40, -0.40, -0.62], el: [-0.5, 0, -0.9], g: [-0.8, -0.4], fr: [0.18, 0.12, -0.58], tr: [1.3, 0], fl: [-0.16, 0.34, 0.26], tl: [0.9, 0] },
  /** he puts the blade away. Seen from behind the enemy is still whole */
  sheathe: { ...air, R: [0, PI, 0], fr: [0.06, 0.0, -0.04], tr: [1.2, 0], fl: [-0.06, 0.08, 0.06], tl: [1.2, 0], pr: [0.10, -0.3, 0], s: [0.12, -0.2, 0], h: [0.42, 0.2, 0], hr: [-0.26, -0.52, 0.34], er: [0.9, -0.2, -0.3], wr: [-0.6, 0], hl: [0.10, -0.62, 0.22], el: [-0.9, -0.1, -0.4], wl: [-0.6, 0], g: [0.3, 0.8] },
  /** both hands over the head: a sword as long as the sky */
  high: { ...air, fr: [0.16, 0.10, -0.34], tr: [1.1, 0], fl: [-0.14, 0.46, 0.10], tl: [0.9, 0], pr: [-0.12, 0, 0], s: [-0.45, 0, 0], h: [0.15, 0, 0], hr: [-0.06, 0.92, -0.30], hl: [0.10, 0.92, -0.26], er: [0.9, 0.2, 0.3], el: [-0.9, 0.2, 0.3], g: [1, 1] },
  /** he is the bolt: head down, one arm ahead */
  bolt: { ...air, R: [2.75, 0, 0], pr: [0.05, 0, 0], s: [-0.05, 0.2, 0], h: [-0.75, 0, 0], hr: [0.02, 1.0, 0.10], hl: [-0.30, -0.85, -0.16], er: [0.9, 0, 0.2], el: [-0.6, 0, -1], g: [1, 1], fr: [0.05, 0, -0.10], tr: [1.35, 0], fl: [-0.05, 0.12, -0.05], tl: [1.35, 0] },
  /** she hangs before the moon like a cross */
  queen: { ...air, fr: [0.04, 0, -0.02], tr: [1.35, 0], fl: [-0.06, 0.24, 0.02], tl: [1.2, 0], ...wideArms(0.16, 0.05), pr: [-0.06, 0, 0], s: [-0.22, 0, 0.04], h: [0.22, 0, 0.10], wr: [0.8, 0.9], wl: [0.8, 0.9], g: [0.3, 0.3] },
  /** the claw comes down */
  rakeA: { ...air, ...legsDown, pr: [0.25, 0.7, 0], s: [0.20, 0.5, 0], h: [0.05, -0.4, 0], hr: [-0.45, -0.45, 0.62], er: [0.9, -0.2, 0], hl: [-0.55, -0.35, -0.40], el: [-0.5, 0, -0.9], g: [0.4, 0.4] },
  rakeB: { ...air, ...legsDown, pr: [0.05, -0.6, 0], s: [-0.18, -0.4, 0], h: [0.10, 0.5, 0], hr: [0.60, 0.72, 0.10], er: [0.7, 0.1, -0.5], hl: [-0.30, 0.05, 0.72], el: [-0.8, -0.6, 0], g: [0.4, 0.4] },
  /** she closes her hand: the eye shuts */
  close: { ...air, fr: [0.04, 0, -0.02], tr: [1.35, 0], fl: [-0.06, 0.24, 0.02], tl: [1.2, 0], pr: [0.04, -0.4, 0], s: [0.05, -0.2, 0], h: [0.22, 0.4, 0.12], hr: [0.10, 0.10, 0.90], er: [0.8, -0.6, 0], wr: [1.4, 0], hl: [-0.60, -0.35, 0.05], el: [-0.6, -0.5, -0.6], g: [1, 0.4] },
  /** on the ground again, deep in the knees */
  landed: { p: [0, -0.54, 0.02], pr: [0.62, 0, 0], s: [0.30, 0, 0], h: [0.05, 0, 0], hr: [0.10, -0.90, 0.32], hl: [-0.60, 0.10, -0.50], er: [1, 0, -0.4], el: [-0.3, -0.2, -1], g: [-0.6, 0.5], fl: [-0.30, 0, 0.26], tl: [0, 0.3], fr: [0.36, 0.06, -0.24], tr: [0.7, -0.5], kl: 0.3, kr: 0.4, R: [0, PI, 0] },
  /** he stands up with his back to it. He does not look */
  away: { R: [0, PI, 0], p: [0, -0.03, 0], pr: [0.02, -0.28, 0], s: [-0.06, 0.12, 0], h: [0.10, 0.16, 0], hr: [0.30, -0.84, 0.10], hl: [-0.30, -0.84, 0.10], er: [0.7, 0, -0.8], el: [-0.7, 0, -0.8], wr: [-0.4, 0], wl: [-0.4, 0], g: [0.9, 0.9], fr: [0.20, 0, -0.08], tr: [0, -0.35], fl: [-0.18, 0, 0.12], tl: [0, 0.15] },
  /** stands and looks at what he did */
  over: { p: [0, -0.06, 0], pr: [0.04, -0.25, 0], s: [-0.04, 0.10, 0], h: [0.20, 0.1, 0], hr: [0.34, -0.82, 0.08], hl: [-0.34, -0.80, 0.12], er: [0.8, 0, -0.7], el: [-0.8, 0, -0.7], g: [1, 1], fr: [0.24, 0, -0.14], tr: [0, -0.45], fl: [-0.22, 0, 0.18], tl: [0, 0.2] },
} satisfies Record<string, Key>

const HURT = {
  fold: { ...air, p: [0, 0.02, -0.18], pr: [0.45, 0, 0], s: [0.60, 0, 0], h: [0.35, 0, 0], hr: [0.12, -0.30, 0.70], hl: [-0.12, -0.30, 0.70], er: [1, 0, 0], el: [-1, 0, 0], g: [-0.4, -0.4], fr: [0.14, 0.18, 0.40], tr: [0.6, 0], fl: [-0.14, 0.26, 0.50], tl: [0.6, 0] },
  arch: { ...air, pr: [-0.62, 0, 0], s: [-0.52, 0, 0], h: [-0.70, 0, 0.1], hr: [0.55, -0.40, -0.60], hl: [-0.60, -0.30, -0.55], er: [0.7, -0.2, -0.7], el: [-0.7, -0.2, -0.7], g: [-0.5, -0.5], fr: [0.18, 0.16, -0.40], tr: [1.2, 0], fl: [-0.20, 0.30, -0.28], tl: [1.2, 0] },
  thrown: { ...air, pr: [-0.95, 0, 0], s: [0.42, 0, 0], h: [0.55, 0, 0], hr: [0.35, 0.10, 0.80], hl: [-0.42, 0.20, 0.75], er: [0.8, -0.4, 0], el: [-0.8, -0.4, 0], g: [-0.3, -0.3], fr: [0.18, 0.40, 0.62], tr: [0.5, 0], fl: [-0.18, 0.28, 0.72], tl: [0.6, 0] },
  /** nothing holds him: head down, arms and legs hang */
  limp: { ...air, pr: [0.22, 0, 0.06], s: [0.42, 0, 0.04], h: [0.62, 0.1, 0.1], hr: [0.18, -0.90, 0.22], hl: [-0.22, -0.90, 0.16], er: [0.6, 0, -1], el: [-0.6, 0, -1], g: [-0.2, -0.2], fr: [0.12, 0.02, -0.06], tr: [1.3, 0], fl: [-0.12, 0.12, 0.08], tl: [1.2, 0] },
  /** caught in the open: arms and legs apart */
  cross: { ...air, pr: [-0.16, 0, 0], s: [-0.36, 0, 0.06], h: [-0.42, 0, 0.14], hr: [0.86, 0.36, -0.08], hl: [-0.84, 0.28, -0.05], er: [0.4, -0.9, -0.3], el: [-0.4, -0.9, -0.3], wr: [-0.2, -0.5], wl: [-0.2, -0.5], g: [-0.3, -0.3], fr: [0.38, 0.08, -0.10], tr: [1.1, 0], fl: [-0.36, 0.16, -0.06], tl: [1.1, 0] },
  /** down out of the sky, head first */
  fall: { ...air, R: [-2.2, 0, 0], pr: [-0.2, 0, 0], s: [-0.25, 0, 0], h: [-0.35, 0, 0], hr: [0.50, 0.66, 0.10], hl: [-0.58, 0.58, -0.02], er: [0.7, -0.3, -0.3], el: [-0.7, -0.3, -0.3], g: [-0.4, -0.4], fr: [0.20, 0.16, 0.10], tr: [1.0, 0], fl: [-0.20, 0.30, -0.14], tl: [1.0, 0] },
} satisfies Record<string, Key>
type A = keyof typeof KEYS
type H = keyof typeof HURT

/** Before the scene: he loads himself, and shoots at his enemy. One way for each hero */
const CHARGE: Key = { p: [0, -0.34, 0], pr: [0.32, 0.25, 0], s: [0.22, 0.30, 0], h: [-0.35, -0.2, 0], hr: [0.44, -0.62, -0.42], hl: [-0.30, -0.42, 0.48], er: [0.5, 0, -1], el: [-0.8, -0.3, -0.3], g: [1, 0.6], fr: [0.34, 0, -0.52], tr: [0.3, -0.35], fl: [-0.24, 0, 0.36], tl: [0, 0.2] }
const dash: Key = { ar: 1, al: 1, pr: [1.0, 0.25, 0], s: [0.05, 0.3, 0], h: [-0.8, 0, 0], fr: [0.10, 0.10, -0.60], tr: [1.35, 0], fl: [-0.12, 0.42, -0.10], tl: [1.2, 0] }
const DASH: Record<HeroId, Key> = {
  ember: { ...dash, hr: [0.50, -0.42, -0.66], er: [0.6, 0, -1], hl: [-0.36, -0.55, -0.45], el: [-0.6, 0, -1], g: [1, 1] },
  tide: { ...dash, hr: [0.20, -0.02, 0.95], er: [1, -0.2, 0], wr: [-0.4, 1.0], hl: [-0.20, -0.02, 0.95], el: [-1, -0.2, 0], wl: [-0.4, 1.0], g: [-1, -1] },
  boulder: { ...dash, pr: [0.8, 0.7, 0], hr: [0.52, -0.30, -0.70], er: [0.7, 0, -1], hl: [0.14, 0.02, 0.70], el: [-0.7, -0.7, 0], g: [1, 1] },
  gale: { ...dash, hr: [0.62, -0.20, -0.72], er: [0.8, 0, -0.6], hl: [-0.62, -0.20, -0.72], el: [-0.8, 0, -0.6], wr: [0, 0], wl: [0, 0], g: [-0.8, -0.8] },
  volt: { ...dash, hr: [0.58, -0.34, -0.66], er: [0.6, 0, -1], hl: [0.0, 0.06, 0.95], el: [-0.8, -0.5, 0], g: [1, 0] },
  umbra: { ...dash, hr: [0.80, 0.30, -0.42], er: [0.6, 0, -0.8], hl: [-0.80, 0.30, -0.42], el: [-0.6, 0, -0.8], g: [0.4, 0.4] },
}
/** wind: 0..1 the load, -1 = he flies (sec: seconds since then), -2 = he missed and comes to a stop */
export function rushPose(o: Params, h: HeroId, wind: number, sec: number, start: Params, clock: number): Params {
  const get = (id: string, k: Key): Params => memo.get(id) ?? (memo.set(id, pose(STANCE[h], k)), memo.get(id)!)
  const load = get(`${h}:load`, CHARGE), fly = get(`${h}:fly`, DASH[h])
  if (wind >= 0) {
    lerpParams(o, start, load, smooth(wind / 0.55))
    // the last moment before he goes: he shakes with power
    o[AT.p]! += 0.012 * wind * Math.sin(clock * 90)
    return o
  }
  if (wind === -1) return lerpParams(o, load, fly, snap(sec / 0.09))
  return lerpParams(o, fly, STANCE[h], smooth(sec / 0.42))
}

/** tick, pose, seconds to get there */
type Cue<N> = readonly [t: number, name: N, sec?: number]
type Score = {
  a: readonly Cue<A>[]
  t: readonly Cue<H>[]
  /** real blows: the tick in which it lands, which one, and with which side */
  blows: readonly (readonly [number, AttackName, 1 | -1])[]
  /** ticks in which the enemy shivers (lightning, ice), and turns head over heels: turns between two ticks */
  shake?: readonly (readonly [number, number, number])[]
  spin?: readonly (readonly [number, number, number])[]
}
const SCORES: Record<HeroId, Score> = {
  ember: {
    a: [[0, 'float'], [16, 'up', 0.12], [60, 'float', 0.2], [138, 'float', 0.2], [150, 'up', 0.25], [176, 'carry', 0.35], [252, 'hurl', 0.1], [286, 'float', 0.5], [301, 'float'], [332, 'landed', 0.06], [350, 'away', 0.45]],
    t: [[0, 'arch', 0.05], [14, 'thrown', 0.12], [58, 'limp', 0.25], [73, 'fold', 0.05], [83, 'arch', 0.05], [93, 'fold', 0.05], [102, 'arch', 0.05], [111, 'fold', 0.05], [119, 'arch', 0.05], [131, 'thrown', 0.06], [152, 'limp', 0.4], [230, 'cross', 0.5], [270, 'fall', 0.2]],
    blows: [[0, 'uppercut', 1], [72, 'cross', 1], [82, 'kickRound', -1], [92, 'elbow', 1], [101, 'kickAxe', 1], [110, 'cross', -1], [118, 'kickFlash', 1], [130, 'haymaker', 1]],
  },
  tide: {
    a: [[0, 'float'], [16, 'over', 0.3], [30, 'lead', 0.35], [104, 'lead2', 0.25], [136, 'lead', 0.25], [170, 'lead2', 0.2], [206, 'open', 0.3], [250, 'snap0', 0.3], [277, 'snap1', 0.04], [301, 'float'], [340, 'over', 0.4], [356, 'away', 0.6]],
    t: [[0, 'fold', 0.05], [20, 'limp', 0.4], [117, 'arch', 0.06], [140, 'limp', 0.3], [149, 'thrown', 0.06], [176, 'limp', 0.25], [185, 'arch', 0.06], [206, 'cross', 0.2], [279, 'arch', 0.05], [292, 'fall', 0.2]],
    blows: [[0, 'doublePalm', 1]],
    shake: [[206, 278, 0.35]],
  },
  boulder: {
    a: [[0, 'float'], [14, 'over', 0.1], [38, 'up', 0.15], [84, 'clap0', 0.25], [122, 'clap1', 0.07], [142, 'clap0', 0.3], [178, 'clap1', 0.5], [196, 'up', 0.2], [226, 'load', 0.3], [256, 'drop', 0.08], [288, 'float', 0.4], [301, 'float'], [330, 'landed', 0.05], [352, 'away', 0.5]],
    t: [[0, 'fold', 0.05], [18, 'thrown', 0.08], [64, 'limp', 0.3], [110, 'cross', 0.2], [126, 'fold', 0.04], [150, 'limp', 0.4], [264, 'fold', 0.04], [276, 'fall', 0.2]],
    blows: [[0, 'slug', 1], [20, 'stomp', 1]],
    shake: [[126, 150, 0.4], [180, 262, 0.2]],
  },
  gale: {
    a: [[0, 'float'], [16, 'up', 0.2], [66, 'still', 0.3], [93, 'cut', 0.03], [146, 'cut'], [156, 'sheathe', 0.35], [236, 'up', 0.15], [258, 'high', 0.2], [274, 'hurl', 0.06], [301, 'float'], [336, 'landed', 0.1], [352, 'away', 0.5]],
    t: [[0, 'arch', 0.05], [14, 'thrown', 0.2], [64, 'limp', 0.3], [96, 'arch', 0.05], [106, 'fold', 0.05], [115, 'arch', 0.05], [123, 'fold', 0.05], [130, 'arch', 0.05], [136, 'fold', 0.05], [142, 'arch', 0.05], [152, 'cross', 0.1], [227, 'arch', 0.04], [244, 'limp', 0.3], [275, 'fall', 0.08]],
    blows: [[0, 'kickRise', 1]],
    shake: [[156, 226, 0.06], [226, 240, 0.6]],
    spin: [[14, 60, 2]],
  },
  volt: {
    a: [[0, 'float'], [22, 'up', 0.05], [30, 'rush', 0.03], [98, 'up', 0.06], [126, 'open', 0.3], [170, 'carry', 0.5], [260, 'bolt', 0.08], [293, 'landed', 0.04], [318, 'over', 0.4]],
    t: [[0, 'fold', 0.05], [12, 'thrown', 0.1], [30, 'arch', 0.03], [40, 'fold', 0.03], [50, 'arch', 0.03], [59, 'fold', 0.03], [68, 'arch', 0.03], [76, 'fold', 0.03], [84, 'arch', 0.03], [91, 'fold', 0.03], [98, 'arch', 0.03], [112, 'cross', 0.2], [270, 'fold', 0.03], [276, 'fall', 0.08]],
    blows: [[0, 'cross', 1]],
    shake: [[112, 270, 0.55]],
    spin: [[12, 98, 5]],
  },
  umbra: {
    a: [[0, 'float'], [18, 'over', 0.2], [45, 'queen'], [84, 'rakeB', 0.2], [95, 'rakeA', 0.05], [106, 'rakeB', 0.12], [117, 'rakeA', 0.05], [128, 'rakeB', 0.14], [141, 'rakeA', 0.05], [164, 'queen', 0.4], [262, 'close', 0.25], [301, 'over'], [350, 'away', 0.6]],
    t: [[0, 'arch', 0.05], [18, 'cross', 0.2], [46, 'limp'], [96, 'arch', 0.05], [118, 'fold', 0.05], [142, 'thrown', 0.05], [164, 'cross', 0.4], [276, 'fold', 0.05], [288, 'fall', 0.2]],
    blows: [[0, 'rake' as AttackName, 1]],
    shake: [[200, 276, 0.25]],
  },
}

const key = (h: HeroId, set: 'a' | 't', n: string): Params => {
  const id = `${h}:${set}:${n}`
  let p = memo.get(id)
  if (!p) memo.set(id, (p = pose(STANCE[h], (set === 'a' ? KEYS : HURT)[n as never] as Key)))
  return p
}
const was = new Float64Array(NP)

/** o: the pose. h: whose body it is. by: the hero whose scene it is. T: tick of the scene. held: he takes it. */
export function scenePose(o: Params, h: HeroId, by: HeroId, T: number, held: boolean, clock: number, out: AttackOut): Params {
  const S = SCORES[by], list = held ? S.t : S.a, set = held ? 't' : 'a'
  out.stretch.fill(1)
  let i = 0
  while (i + 1 < list.length && list[i + 1]![0] <= T) i++
  const c = list[i]!, sec = c[2] ?? 0, k = sec <= 0 ? 1 : (T - c[0]) / 60 / sec
  const to = key(h, set, c[1])
  if (k >= 1 || i === 0) o.set(to)
  else lerpParams(o, key(h, set, list[i - 1]![1]), to, sec < 0.13 ? snap(k) : smooth(k))
  if (!held) {
    // a real blow around its tick
    for (const [at, name, side] of S.blows) {
      const u = (T - at + 7) / 20
      if (u < 0 || u >= 1) continue
      was.set(o)
      attackPose(o, h, name, side, u, 0.35, 0.5, 1 / 20, was, Math.max(0, T - at) / 60, at === 0 ? 0 : 1, out)
      // out of the pose before it, and into the one after it
      const w = Math.min(1, u / 0.12, (1 - u) / 0.25)
      if (w < 1) lerpParams(o, was, o, smooth(w))
      break
    }
    // he breathes and floats
    o[AT.p + 1]! += 0.02 * Math.sin(clock * 2.4)
    o[AT.s]! += 0.02 * Math.sin(clock * 2.4 + 0.6)
    return o
  }
  for (const [a, b, m] of S.shake ?? []) if (T >= a && T < b) {
    o[AT.p]! += 0.03 * m * Math.sin(clock * 83)
    o[AT.s + 2]! += 0.14 * m * Math.sin(clock * 71)
    o[AT.h + 1]! += 0.22 * m * Math.sin(clock * 63)
    o[AT.hr + 1]! += 0.10 * m * Math.sin(clock * 77)
    o[AT.hl + 1]! += 0.10 * m * Math.sin(clock * 69 + 1)
  }
  for (const [a, b, n] of S.spin ?? []) if (T >= a && T < b) o[AT.R]! -= PI * 2 * n * smooth((T - a) / (b - a))
  if (c[1] === 'fall') o[AT.R]! -= (T - c[0]) * 0.05
  return o
}
