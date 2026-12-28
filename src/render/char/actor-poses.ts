// Key poses of the finished heroes and the timing between them: stances, attacks, kicks, casts, air and element poses.
// All poses are numbers for actor-rig.ts. Attacks are written for the right side and mirrored for the left.
import { AT, lerpParams, mirror, NP, pose, type Key, type Params } from './actor-rig'

import { AWAKENS_OF, CASTS_OF, CLAWS, GUARDS, HOLDS_OF, MOVES_OF, OWN_OF, STANCES, WIN_OF } from './poses-more'

export type HeroId = 'ember' | 'tide' | 'gale' | 'boulder' | 'volt' | 'umbra'
const ZERO: Params = new Float64Array(NP)

/** Neutral: arms down, feet under the hips. */
const N = pose(ZERO, {
  hr: [0.16, -0.86, 0.12], hl: [-0.16, -0.86, 0.12], er: [0.5, -0.1, -1], el: [-0.5, -0.1, -1], wr: [-0.2, 0], wl: [-0.2, 0],
  fr: [0.18, 0, 0], fl: [-0.18, 0, 0], tr: [0, -0.2], tl: [0, 0.2],
})

/** Combat idle. Each hero has an own way to stand. The left foot leads. */
export const STANCE: Record<HeroId, Params> = {
  // hot-headed: low, on the toes, fists up
  ember: pose(N, {
    p: [0, -0.13, -0.02], pr: [0.16, -0.62, 0], s: [0.10, 0.10, 0.02], h: [0.10, 0, 0],
    hr: [-0.10, 0.02, 0.40], er: [0.75, -1, -0.1], wr: [-0.7, 0], hl: [0.12, 0.02, 0.62], el: [-0.6, -1, 0.1], wl: [-0.7, 0], g: [1, 1],
    fl: [-0.12, 0, 0.32], tl: [0.12, -0.15], fr: [0.20, 0.03, -0.32], tr: [0.42, -0.85], kl: 0.1, kr: 0.12,
  }),
  // calm water: weight on the back leg, one open hand far out, one at the chest
  tide: pose(N, {
    p: [0.02, -0.12, -0.10], pr: [0.02, -0.55, 0], s: [-0.02, 0.05, 0], h: [0.03, 0, 0.03],
    hr: [-0.12, -0.12, 0.42], er: [0.9, -0.7, -0.2], wr: [-1.5, 0.35], hl: [-0.02, 0.06, 0.80], el: [-0.7, -1, 0], wl: [-0.5, 0.75], g: [-0.7, -0.8],
    fl: [-0.08, 0, 0.36], tl: [0.10, -0.05], fr: [0.14, 0, -0.26], tr: [0, -1.05], kr: 0.15,
  }),
  // light as wind: side on, high on the toes, one hand behind his back
  gale: pose(N, {
    p: [0, -0.07, 0], pr: [0.05, -0.85, 0], s: [0.05, 0.15, -0.03], h: [0.05, 0, -0.04],
    hr: [0.14, -0.62, -0.30], er: [0.9, 0, -0.5], wr: [0.8, 0.2], hl: [-0.06, 0.02, 0.76], el: [-0.5, -1, 0], wl: [-0.2, 0.8], g: [-0.4, -0.7],
    fl: [-0.05, 0.02, 0.28], tl: [0.35, -0.10], fr: [0.10, 0.04, -0.24], tr: [0.5, -0.95], kr: 0.1,
  }),
  // a wall: square, wide, low, fists ready at the hips
  boulder: pose(N, {
    p: [0, -0.17, 0], pr: [0.14, -0.20, 0], s: [0.14, 0.05, 0], h: [0.10, 0, 0],
    hr: [0.26, -0.50, 0.42], er: [1, -0.25, -0.5], wr: [-0.9, 0], hl: [-0.30, -0.36, 0.52], el: [-1, -0.25, -0.4], wl: [-0.9, 0], g: [1, 1],
    fl: [-0.40, 0, 0.14], tl: [0, 0.42], fr: [0.42, 0, -0.14], tr: [0, -0.62], kl: 0.45, kr: 0.45,
  }),
  volt: pose(N, STANCES.volt),
  umbra: pose(N, STANCES.umbra),
}
const GUARD: Record<HeroId, Key> = {
  ember: { p: [0, -0.20, -0.06], pr: [0.12, -0.4, 0], s: [0.22, 0.2, 0], h: [0.18, 0, 0], hr: [-0.32, 0.18, 0.40], hl: [0.32, 0.16, 0.46], er: [0.5, -1, 0.2], el: [-0.5, -1, 0.2], wr: [-0.2, 0], wl: [-0.2, 0], g: [1, 1] },
  tide: { p: [0, -0.18, -0.08], pr: [0.05, -0.2, 0], s: [0.05, 0.1, 0], hr: [-0.12, 0.10, 0.72], hl: [0.12, 0.22, 0.70], er: [0.8, -0.8, 0], el: [-0.8, -0.8, 0], wr: [-0.6, 1.1], wl: [-0.6, 1.1], g: [-1, -1] },
  gale: { p: [0, -0.16, -0.05], pr: [0.05, -0.5, 0], s: [0.10, 0.2, 0], hr: [-0.28, 0.16, 0.56], hl: [0.05, -0.05, 0.74], er: [0.8, -0.8, 0], el: [-0.8, -0.8, 0], wr: [-0.9, 0.9], wl: [-0.3, 1.0], g: [-1, -1] },
  boulder: { p: [0, -0.24, 0], pr: [0.10, 0, 0], s: [0.25, 0, 0], h: [0.25, 0, 0], hr: [-0.40, 0.20, 0.42], hl: [0.40, 0.16, 0.50], er: [0.7, -1, 0.3], el: [-0.7, -1, 0.3], wr: [0.1, 0], wl: [0.1, 0], g: [1, 1] },
  ...GUARDS,
}
export const guardPose = (h: HeroId): Params => cached(`guard:${h}`, () => pose(STANCE[h], GUARD[h]))

const memo = new Map<string, Params>()
function cached(k: string, make: () => Params): Params {
  let p = memo.get(k)
  if (!p) memo.set(k, (p = make()))
  return p
}

// ---- attacks: wind up, strike, follow through ----------------------------------
type Strike = {
  /** first half of a long wind up (over 9 ticks): the body gathers before it coils */
  load?: Key
  wind: Key
  hit: Key
  /** where the blow carries on to; default: a little past the hit */
  after?: Key
  /** full turns of the whole body: pitch, yaw, roll. They end at the hit, or start there with late */
  turns?: [number, number, number]
  late?: boolean
  /** which limbs stretch on the strike frames: arm of the blow, both arms, or the leg */
  smear?: 'arm' | 'arms' | 'leg'
}
/** Deep front lunge: the back foot has just pushed off, its heel is up. */
const lunge: Key = { fl: [-0.12, 0, 0.56], tl: [0, 0.05], fr: [0.20, 0.03, -0.52], tr: [0.75, -0.45] }
/** A wall of a stance. */
const horse: Key = { fl: [-0.46, 0, 0.30], tl: [0, 0.40], fr: [0.46, 0, -0.26], tr: [0.1, -0.60], kl: 0.5, kr: 0.5 }

const ATTACKS = {
  ...(CLAWS as unknown as Record<keyof typeof CLAWS, Strike>),
  // --- fists
  cross: { // Ember: the straight right, all from the back foot
    wind: { p: [0.02, -0.20, -0.14], pr: [0.02, -1.05, -0.06], s: [0.05, -0.45, 0], h: [0.08, 0, 0], hr: [0.10, -0.02, 0.02], er: [0.9, -0.2, -0.9], wr: [-0.6, 0], hl: [0.06, 0.10, 0.62], el: [-0.6, -1, 0], g: [1, 1] },
    hit: { ...lunge, p: [-0.03, -0.27, 0.32], pr: [0.30, 0.55, 0.05], s: [0.12, 0.75, 0.06], h: [0.02, 0, 0.12], hr: [-0.20, 0.04, 1.02], er: [1, -0.1, 0], wr: [-1.45, 0], hl: [-0.10, -0.08, -0.12], el: [-0.7, -0.6, -1], wl: [-0.4, 0], g: [1, 1] },
    after: { ...lunge, p: [-0.03, -0.29, 0.35], pr: [0.34, 0.72, 0.05], s: [0.15, 0.85, 0.08], h: [0.02, 0, 0.12], hr: [-0.30, -0.02, 0.92], er: [1, 0, 0], wr: [-1.45, 0], hl: [-0.10, -0.12, -0.20], el: [-0.7, -0.6, -1], g: [1, 1] },
  },
  body: { // Ember's second punch: slips low and drives up under the guard
    wind: { p: [0.10, -0.38, -0.02], pr: [0.30, -0.75, 0.22], s: [0.15, -0.55, 0.12], h: [-0.10, 0, -0.1], hr: [0.24, -0.34, -0.10], er: [0.8, 0, -1], wr: [0.5, 0], hl: [0.08, 0.12, 0.50], g: [1, 1] },
    hit: { ...lunge, p: [-0.06, -0.22, 0.30], pr: [0.10, 0.60, -0.12], s: [-0.02, 0.85, -0.08], h: [0, 0, 0.1], hr: [-0.30, 0.14, 0.92], er: [0.9, -0.7, 0.1], wr: [-0.2, 0], hl: [-0.08, -0.05, -0.10], el: [-0.7, -0.6, -1], g: [1, 1] },
    after: { ...lunge, p: [-0.08, -0.18, 0.32], pr: [0.02, 0.85, -0.14], s: [-0.08, 1.0, -0.1], hr: [-0.52, 0.30, 0.66], er: [0.9, -0.5, 0.4], wr: [0, 0], hl: [-0.10, -0.10, -0.20], g: [1, 1] },
  },
  haymaker: { // Ember's heavy: a long loaded hook that turns his whole back to you first
    load: { p: [0, -0.10, 0.04], pr: [0.05, -0.30, 0], s: [0, -0.2, 0], hr: [0.20, -0.20, 0.30], hl: [-0.05, 0.10, 0.60], g: [1, 1] },
    wind: { p: [0.06, -0.38, -0.20], pr: [0.10, -1.55, 0.05], s: [0.10, -0.85, 0.10], h: [0.10, 0, 0], hr: [0.35, -0.30, -0.72], er: [0.6, 0.6, -0.6], wr: [-0.8, 0], hl: [0.12, 0.14, 0.72], el: [-0.6, -1, 0], g: [1, 1], fl: [-0.14, 0, 0.42], fr: [0.18, 0, -0.38], tr: [0, -1.1] },
    hit: { ...lunge, p: [-0.05, -0.30, 0.36], pr: [0.26, 0.75, 0.10], s: [0.14, 0.95, 0.18], h: [0.02, 0, 0.12], hr: [-0.30, 0.10, 0.92], er: [1, 0.5, 0.1], wr: [-1.35, 0], hl: [-0.35, -0.30, -0.45], el: [-0.5, 0, -1], g: [1, 1] },
    after: { ...lunge, p: [-0.10, -0.36, 0.38], pr: [0.36, 1.30, 0.14], s: [0.22, 1.15, 0.26], h: [0, 0, 0.1], hr: [-0.88, -0.10, 0.18], er: [0.6, 0.6, 0.8], wr: [-1.2, 0], hl: [-0.45, -0.25, -0.60], el: [-0.4, 0.2, -1], g: [1, 1] },
  },
  flurry: {
    wind: { pr: [0.18, -0.50, 0], s: [0.1, -0.35, 0], hr: [0.08, -0.05, 0.02], hl: [-0.05, 0.06, 1.0], wl: [-1.4, 0], g: [1, 1] },
    hit: { pr: [0.26, 0.50, 0], s: [0.14, 0.50, 0], hr: [-0.06, 0.04, 1.03], wr: [-1.4, 0], hl: [-0.02, -0.04, 0.02], g: [1, 1] },
  },
  uppercut: {
    wind: { p: [0.06, -0.48, 0], pr: [0.48, -0.95, 0.10], s: [0.28, -0.60, 0.05], h: [-0.25, 0, 0], hr: [0.12, -0.80, -0.06], er: [0.6, 0, -1], wr: [0.6, 0], hl: [0.10, 0.08, 0.55], g: [1, 1], fl: [-0.12, 0, 0.34], fr: [0.20, 0, -0.30], tr: [0, -0.9] },
    hit: { p: [-0.02, 0.10, 0.20], pr: [-0.22, 0.55, -0.05], s: [-0.26, 0.80, -0.10], h: [-0.30, 0, 0], hr: [-0.12, 0.92, 0.42], er: [0.4, -0.5, 1], wr: [1.4, 0], hl: [-0.20, -0.55, -0.30], el: [-0.5, 0, -1], g: [1, 1], fl: [-0.12, 0.06, 0.24], tl: [0.9, 0], fr: [0.12, 0.30, 0.06], tr: [0.9, 0], ar: 1 },
    after: { p: [-0.02, 0.14, 0.20], pr: [-0.32, 0.85, -0.05], s: [-0.34, 0.95, -0.1], h: [-0.40, 0, 0], hr: [-0.26, 1.0, 0.10], er: [0.6, 0, 0.8], wr: [1.4, 0], hl: [-0.24, -0.60, -0.36], el: [-0.5, 0, -1], g: [1, 1], fl: [-0.12, 0.08, 0.22], tl: [1.0, 0], fr: [0.12, 0.40, 0.12], tr: [0.9, 0], ar: 1 },
  },
  // --- Tide: open hands, round paths, the after of one lash is the start of the next
  lash: {
    wind: { p: [0.08, -0.20, -0.16], pr: [0, -1.10, 0.05], s: [-0.06, -0.80, -0.14], h: [0.03, 0, 0], hr: [0.70, 0.45, -0.55], er: [0.5, -0.4, -0.8], wr: [-0.9, -0.6], hl: [0.02, -0.02, 0.86], wl: [-0.6, 0.7], g: [-0.5, -0.8], fl: [-0.08, 0, 0.36], fr: [0.18, 0, -0.32], tr: [0, -1.1] },
    hit: { p: [-0.02, -0.27, 0.20], pr: [0.16, 0.40, 0], s: [0.08, 0.80, 0.10], h: [0.03, 0, 0], hr: [-0.06, 0.08, 1.02], er: [0.9, -0.4, 0], wr: [-1.4, 0.5], hl: [-0.62, 0.10, -0.62], el: [-0.4, -0.6, -0.8], wl: [-0.6, -0.5], g: [-0.9, -0.7], fl: [-0.12, 0, 0.56], tl: [0, 0], fr: [0.18, 0.03, -0.46], tr: [0.7, -0.6] },
    after: { p: [-0.06, -0.24, 0.18], pr: [0.10, 0.95, -0.04], s: [0.02, 1.05, 0.06], h: [0.03, 0, 0], hr: [-0.84, 0.30, 0.28], er: [0.6, -0.4, 0.8], wr: [-1.5, -0.5], hl: [-0.60, 0.42, -0.55], el: [-0.4, -0.5, -0.8], g: [-0.8, -0.7], fl: [-0.12, 0, 0.50], fr: [0.18, 0.05, -0.40], tr: [0.8, -0.5] },
    smear: 'arm',
  },
  lashTurn: { // the dash version: she glides in through a full turn
    wind: { p: [0, -0.20, 0], pr: [0.05, -0.40, 0], s: [0, -0.60, 0], hr: [0.80, 0.10, -0.35], hl: [-0.70, 0.10, 0.10], wr: [-0.9, -0.4], wl: [-0.9, 0.4], g: [-0.7, -0.7], ar: 1, al: 1, fr: [0.12, 0.06, -0.10], tr: [0.7, 0], fl: [-0.12, 0.20, 0.10], tl: [0.6, 0] },
    hit: { p: [-0.02, -0.30, 0.24], pr: [0.20, 0.40, 0], s: [0.10, 0.80, 0.10], hr: [-0.06, 0.06, 1.02], er: [0.9, -0.4, 0], wr: [-1.4, 0.5], hl: [-0.66, 0.24, -0.62], el: [-0.4, -0.6, -0.8], g: [-0.9, -0.7], fl: [-0.12, 0, 0.60], fr: [0.18, 0.03, -0.52], tr: [0.7, -0.6] },
    after: { p: [-0.04, -0.28, 0.24], pr: [0.14, 0.95, 0], s: [0.05, 1.05, 0.10], hr: [-0.82, 0.12, 0.35], er: [0.6, -0.4, 0.8], wr: [-1.5, -0.4], hl: [-0.60, 0.40, -0.55], g: [-0.8, -0.7], fl: [-0.12, 0, 0.56], fr: [0.18, 0.05, -0.46], tr: [0.8, -0.5] },
    turns: [0, 1, 0], smear: 'arm',
  },
  wave: { // both hands scoop low behind her, rise in a big circle and pour down in front
    load: { p: [0.02, -0.34, -0.10], pr: [0.20, -0.95, 0], s: [0.15, -0.65, 0], hr: [0.40, -0.70, -0.45], hl: [0.10, -0.60, 0.10], er: [1, 0, -0.3], el: [-1, 0, 0], wr: [-0.8, -0.4], wl: [-0.8, -0.4], g: [-0.7, -0.7], fl: [-0.12, 0, 0.34], fr: [0.18, 0, -0.32], tr: [0, -1.0] },
    wind: { p: [0, 0.06, -0.06], pr: [-0.22, -0.40, 0], s: [-0.40, -0.15, 0], h: [-0.05, 0, 0], hr: [0.22, 0.98, -0.20], hl: [-0.12, 0.98, -0.02], er: [1, 0, -0.2], el: [-1, 0, -0.2], wr: [0, 0.9], wl: [0, 0.9], g: [-0.9, -0.9], fl: [-0.10, 0.30, 0.22], al: 1, tl: [0.8, 0], fr: [0.12, 0.05, -0.10], tr: [0.8, -0.5] },
    hit: { p: [0, -0.36, 0.30], pr: [0.50, 0.05, 0], s: [0.42, 0.05, 0], h: [0.10, 0, 0], hr: [-0.04, -0.22, 0.98], hl: [0.06, -0.26, 0.96], er: [1, -0.2, 0], el: [-1, -0.2, 0], wr: [-1.4, 0.8], wl: [-1.4, 0.8], g: [-1, -1], fl: [-0.16, 0, 0.62], fr: [0.20, 0.03, -0.52], tr: [0.8, -0.5] },
    after: { p: [0, -0.40, 0.28], pr: [0.58, 0.05, 0], s: [0.46, 0.05, 0], h: [0.05, 0, 0], hr: [0.28, -0.60, 0.70], hl: [-0.24, -0.62, 0.68], er: [1, 0, 0], el: [-1, 0, 0], wr: [-1.4, 0.9], wl: [-1.4, 0.9], g: [-1, -1], fl: [-0.16, 0, 0.62], fr: [0.20, 0.03, -0.52], tr: [0.8, -0.5] },
    smear: 'arms',
  },
  geyser: { // hauls the water straight up with both palms
    wind: { p: [0.02, -0.52, 0.04], pr: [0.50, -0.45, 0], s: [0.35, -0.30, 0], h: [-0.20, 0, 0], hr: [0.05, -0.85, 0.35], hl: [0, -0.80, 0.48], er: [1, 0, -0.4], el: [-1, 0, -0.4], wr: [1.3, 0.3], wl: [1.3, 0.3], g: [-0.8, -0.8], fl: [-0.18, 0, 0.32], fr: [0.22, 0.03, -0.28], tr: [0.4, -0.8] },
    hit: { p: [0, 0.10, 0.12], pr: [-0.22, 0.20, 0], s: [-0.34, 0.25, 0], h: [-0.40, 0, 0], hr: [0.00, 0.98, 0.30], hl: [-0.34, 0.70, 0.45], er: [0.9, -0.5, 0.2], el: [-0.9, -0.5, 0.2], wr: [0.8, 0.9], wl: [0.8, 0.9], g: [-1, -1], fl: [-0.08, 0.08, 0.10], tl: [1.0, 0], fr: [0.10, 0.10, -0.16], tr: [1.1, 0] },
    after: { p: [0, 0.12, 0.10], pr: [-0.28, 0.45, 0], s: [-0.36, 0.45, 0], h: [-0.45, 0, 0], hr: [0.24, 0.98, 0.05], hl: [-0.60, 0.66, 0.10], er: [0.9, -0.4, 0], el: [-0.9, -0.4, 0], wr: [0.4, 0.9], wl: [0.4, 0.9], g: [-1, -1], fl: [-0.08, 0.10, 0.10], tl: [1.1, 0], fr: [0.10, 0.12, -0.16], tr: [1.1, 0] },
    smear: 'arms',
  },
  spinArms: { // both arms wide, water runs around her
    load: { p: [0, -0.10, -0.05], pr: [0, 0.35, 0], s: [0, 0.45, 0], hr: [-0.40, 0.05, 0.60], hl: [-0.55, 0, 0.40], wr: [-1.2, 0.4], wl: [-1.2, 0.4], g: [-0.8, -0.8] },
    wind: { p: [0, -0.26, 0], pr: [0.08, -0.60, 0], s: [0.05, -0.70, 0], hr: [0.62, -0.15, -0.55], hl: [0.32, -0.05, 0.45], wr: [-1.2, 0.4], wl: [-1.2, 0.4], g: [-0.8, -0.8], ar: 1, al: 1, fr: [0.12, 0.05, -0.12], tr: [0.7, 0], fl: [-0.12, 0.34, 0.12], tl: [0.8, 0] },
    hit: { ...horse, p: [0, -0.32, 0.04], pr: [0.08, 0.25, 0], s: [-0.05, 0.35, 0], hr: [0.94, 0.16, 0.34], hl: [-0.96, 0.20, -0.10], er: [0.3, -1, -0.3], el: [-0.3, -1, -0.3], wr: [-1.0, 0.7], wl: [-1.0, 0.7], g: [-1, -1] },
    turns: [0, 1, 0], smear: 'arms',
  },
  // --- Gale: palms, kicks, turns in the air
  palm: {
    wind: { p: [0.02, -0.22, -0.14], pr: [0, -1.20, 0], s: [0.02, -0.45, 0], h: [0.05, 0, 0], hr: [0.08, -0.18, -0.04], er: [0.9, 0, -0.9], wr: [-0.4, 0.9], hl: [0, 0.10, 0.80], wl: [-0.3, 0.9], g: [-1, -0.8] },
    hit: { ...lunge, p: [0, -0.32, 0.34], pr: [0.18, 0.55, 0], s: [0.06, 0.75, 0], h: [0.02, 0, 0], hr: [-0.18, 0.08, 1.02], er: [0.8, -0.6, 0], wr: [-0.5, 1.4], hl: [-0.42, 0.18, -0.75], el: [-0.5, 0, -0.8], wl: [0.2, -0.6], g: [-1, -0.6] },
    after: { ...lunge, p: [0, -0.33, 0.37], pr: [0.20, 0.72, 0], s: [0.08, 0.85, 0], hr: [-0.24, 0.12, 0.98], er: [0.8, -0.6, 0], wr: [-0.5, 1.5], hl: [-0.48, 0.28, -0.72], el: [-0.5, 0, -0.8], wl: [0.2, -0.8], g: [-1, -0.6] },
  },
  crane: { // a rising palm on one leg
    wind: { p: [0, -0.34, -0.04], pr: [0.25, -0.70, 0], s: [0.15, -0.45, 0], hr: [0.10, -0.60, 0.10], er: [0.9, 0, -0.9], wr: [-0.2, 0.9], hl: [0, -0.10, 0.70], g: [-1, -0.8] },
    hit: { p: [0, 0.05, 0.20], pr: [-0.06, 0.55, 0], s: [-0.12, 0.65, 0], h: [0, 0, 0], hr: [-0.14, 0.42, 0.92], er: [0.8, -0.7, 0], wr: [-0.5, 1.4], hl: [-0.55, -0.20, -0.62], el: [-0.5, 0, -0.8], wl: [0, -0.7], g: [-1, -0.6], fl: [-0.05, 0.05, 0.14], tl: [0.8, 0.1], ar: 1, fr: [0.10, 0.62, 0.34], tr: [0.7, 0] },
  },
  doublePalm: { // the heavy: a full turn winds it, both palms push the storm
    load: { p: [0, -0.10, 0], pr: [0, -0.50, 0], s: [0, -0.4, 0], hr: [0.62, 0.10, 0.10], hl: [-0.62, 0.10, 0.30], wr: [-1.0, 0.5], wl: [-1.0, 0.5], g: [-0.9, -0.9], ar: 1, al: 1, fr: [0.12, 0.05, -0.12], tr: [0.9, 0], fl: [-0.12, 0.30, 0.14], tl: [0.9, 0] },
    wind: { p: [0.02, -0.34, -0.20], pr: [0.10, -0.85, 0], s: [0.10, -0.55, 0], hr: [0.06, -0.30, -0.12], hl: [0.44, -0.28, -0.02], er: [0.9, 0, -0.8], el: [-0.3, -1, 0.3], wr: [-0.2, 0.8], wl: [-1.8, 0.8], g: [-1, -1], fl: [-0.10, 0, 0.30], fr: [0.18, 0, -0.32], tr: [0, -0.9], ar: 0.6, al: 0.6 },
    hit: { ...lunge, p: [0, -0.34, 0.34], pr: [0.30, 0.10, 0], s: [0.14, 0.12, 0], h: [0.02, 0, 0], hr: [-0.16, 0.06, 1.0], hl: [0.16, 0.06, 1.0], er: [0.9, -0.6, 0], el: [-0.9, -0.6, 0], wr: [-0.3, 1.4], wl: [-0.3, 1.4], g: [-1, -1], ar: 0, al: 0 },
    turns: [0, 1, 0], smear: 'arms',
  },
  pushPalm: { // the same push without the turn (counter)
    wind: { p: [0, -0.26, -0.18], pr: [0.02, -0.95, 0], s: [0.05, -0.50, 0], hr: [0.02, -0.38, -0.08], hl: [0.40, -0.36, 0], er: [0.8, 0, -0.8], el: [-0.4, -1, 0.3], wr: [-0.2, 0.7], wl: [-1.8, 0.7], g: [-1, -1] },
    hit: { ...lunge, p: [0, -0.32, 0.30], pr: [0.28, 0.10, 0], s: [0.14, 0.12, 0], hr: [-0.16, 0.04, 1.0], hl: [0.16, 0.04, 1.0], er: [0.9, -0.6, 0], el: [-0.9, -0.6, 0], wr: [-0.3, 1.4], wl: [-0.3, 1.4], g: [-1, -1] },
    smear: 'arms',
  },
  // --- Boulder: wide, low, two hands
  slug: {
    load: { ...horse, p: [0.04, -0.20, -0.02], pr: [0.12, -0.45, 0], s: [0.05, -0.3, 0], hr: [0.50, -0.45, 0.10], hl: [-0.20, 0, 0.55], g: [1, 1] },
    wind: { ...horse, p: [0.16, -0.36, -0.12], pr: [0.10, -0.95, 0.12], s: [0.05, -0.80, 0.16], h: [0.10, 0, 0], hr: [0.72, 0.05, -0.55], er: [0.5, 0.6, -0.6], wr: [-0.8, 0], hl: [0.05, 0.05, 0.62], el: [-0.8, -0.6, 0], g: [1, 1] },
    hit: { ...horse, p: [-0.10, -0.38, 0.22], pr: [0.24, 0.60, -0.04], s: [0.16, 0.95, 0.10], h: [0.05, 0, 0.05], hr: [-0.26, 0.02, 0.95], er: [1, 0.55, 0.1], wr: [-1.3, 0], hl: [-0.45, -0.30, -0.40], el: [-0.8, 0, -0.8], g: [1, 1] },
    after: { ...horse, p: [-0.16, -0.42, 0.24], pr: [0.30, 1.0, -0.06], s: [0.22, 1.15, 0.16], h: [0.05, 0, 0.05], hr: [-0.86, -0.14, 0.30], er: [0.7, 0.6, 0.6], wr: [-1.2, 0], hl: [-0.55, -0.25, -0.50], el: [-0.8, 0.2, -0.8], g: [1, 1] },
  },
  overhead: { // both fists: heaved up from the ground, then the whole body falls on the blow
    load: { ...horse, p: [0, -0.44, 0.02], pr: [0.55, -0.25, 0], s: [0.35, -0.2, 0], h: [-0.1, 0, 0], hr: [-0.05, -0.85, 0.15], hl: [0.15, -0.85, 0.15], er: [1, 0, -0.2], el: [-1, 0, -0.2], wr: [-0.4, 0], wl: [-0.4, 0], g: [1, 1] },
    wind: { p: [0, 0.08, -0.12], pr: [-0.26, -0.10, 0], s: [-0.48, 0, 0], h: [0.05, 0, 0], hr: [-0.18, 0.92, -0.30], hl: [0.18, 0.92, -0.30], er: [1, 0.3, 0.3], el: [-1, 0.3, 0.3], wr: [-0.4, 0], wl: [-0.4, 0], g: [1, 1], fl: [-0.30, 0.34, 0.26], al: 1, tl: [0.3, 0.2], fr: [0.34, 0.05, -0.16], tr: [0.7, -0.5], kl: 0.4, kr: 0.4 },
    hit: { ...horse, p: [0, -0.52, 0.24], pr: [0.72, 0, 0], s: [0.52, 0, 0], h: [0.10, 0, 0], hr: [-0.18, -0.52, 0.84], hl: [0.18, -0.52, 0.84], er: [1, 0, 0], el: [-1, 0, 0], wr: [-0.6, 0], wl: [-0.6, 0], g: [1, 1], fl: [-0.44, 0, 0.44], fr: [0.44, 0.03, -0.34], tr: [0.6, -0.5] },
    after: { ...horse, p: [0, -0.60, 0.24], pr: [0.84, 0, 0], s: [0.60, 0, 0], h: [-0.05, 0, 0], hr: [-0.18, -0.74, 0.66], hl: [0.18, -0.74, 0.66], er: [1, 0, 0], el: [-1, 0, 0], g: [1, 1], fl: [-0.44, 0, 0.44], fr: [0.44, 0.03, -0.34], tr: [0.6, -0.5] },
    smear: 'arms',
  },
  quarry: { // his uppercut: a fist torn out of the ground with a wide base
    load: { ...horse, p: [0.05, -0.30, 0], pr: [0.30, -0.4, 0], s: [0.2, -0.3, 0], hr: [0.40, -0.60, -0.10], hl: [-0.10, 0, 0.55], g: [1, 1] },
    wind: { ...horse, p: [0.12, -0.62, 0.04], pr: [0.60, -0.70, 0.15], s: [0.40, -0.60, 0.10], h: [-0.35, 0, 0], hr: [0.20, -0.88, 0.05], er: [1, 0, -0.5], wr: [0.6, 0], hl: [0, 0.05, 0.50], g: [1, 1] },
    hit: { ...horse, p: [-0.04, -0.04, 0.16], pr: [-0.20, 0.45, -0.06], s: [-0.30, 0.75, -0.10], h: [-0.35, 0, 0], hr: [-0.12, 0.94, 0.42], er: [0.7, -0.4, 0.7], wr: [1.5, 0], hl: [-0.55, -0.45, -0.30], el: [-0.8, 0, -0.8], g: [1, 1], fl: [-0.32, 0.03, 0.26], tl: [0.4, 0.4], fr: [0.34, 0.06, -0.16], tr: [0.9, -0.4] },
    after: { ...horse, p: [-0.04, 0.02, 0.14], pr: [-0.30, 0.75, -0.06], s: [-0.38, 0.90, -0.10], h: [-0.45, 0, 0], hr: [-0.24, 1.0, 0.10], er: [0.8, 0, 0.6], wr: [1.5, 0], hl: [-0.60, -0.45, -0.35], el: [-0.8, 0, -0.8], g: [1, 1], fl: [-0.32, 0.04, 0.26], tl: [0.5, 0.4], fr: [0.34, 0.08, -0.16], tr: [0.9, -0.4] },
  },
  elbow: { // Ember: steps in and turns, the point of the elbow leads
    wind: { p: [0.05, -0.22, -0.04], pr: [0.05, -1.00, 0.04], s: [0.05, -0.55, 0], h: [0.05, 0, 0], hr: [0.34, 0.12, -0.10], er: [0.8, 0.5, -0.6], wr: [-0.8, 0], hl: [0.04, 0.12, 0.55], el: [-0.6, -1, 0], g: [1, 1] },
    hit: { ...lunge, p: [-0.05, -0.24, 0.40], pr: [0.20, 1.05, 0.06], s: [0.10, 0.95, 0.12], h: [0, 0, 0.1], hr: [-0.46, 0.12, 0.20], er: [0.55, 0.15, 1], wr: [-1.2, 0], hl: [-0.20, -0.10, -0.15], el: [-0.7, -0.4, -1], g: [1, 1] },
    after: { ...lunge, p: [-0.06, -0.26, 0.42], pr: [0.24, 1.35, 0.06], s: [0.12, 1.10, 0.14], hr: [-0.60, 0.08, 0.02], er: [0.35, 0.2, 1], hl: [-0.24, -0.12, -0.24], el: [-0.7, -0.4, -1], g: [1, 1] },
  },
  knee: { // both hands pull him down, the knee comes up
    wind: { p: [0, -0.14, -0.10], pr: [0.22, -0.2, 0], s: [0.12, 0, 0], ar: 1, fr: [0.12, 0.12, -0.42], tr: [0.9, 0], fl: [-0.08, 0, 0.12], hr: [0.12, 0.22, 0.74], hl: [-0.12, 0.22, 0.74], er: [1, -0.4, 0], el: [-1, -0.4, 0], g: [1, 1] },
    hit: { p: [0, 0.06, 0.26], pr: [-0.34, 0.15, 0], s: [0.40, 0, 0], h: [0.15, 0, 0], ar: 1, fr: [0.05, 0.78, 0.26], tr: [1.3, 0], fl: [-0.07, 0.06, 0.02], tl: [0.9, 0.2], hr: [0.16, -0.16, 0.42], hl: [-0.16, -0.16, 0.42], er: [1, 0, -0.6], el: [-1, 0, -0.6], g: [1, 1] },
    smear: 'leg',
  },
  shoulder: {
    wind: { p: [0, -0.30, -0.16], pr: [0.35, -0.70, 0], s: [0.2, -0.45, 0], hr: [0.30, -0.35, -0.15], hl: [-0.1, -0.1, 0.45], g: [1, 1], fl: [-0.24, 0, 0.24], fr: [0.30, 0, -0.34] },
    hit: { p: [0, -0.30, 0.44], pr: [0.62, 0.85, 0.10], s: [0.26, 0.45, 0.20], h: [-0.30, 0, 0], hr: [-0.40, 0.02, 0.22], er: [0.7, -0.4, 0.9], wr: [-1, 0], hl: [-0.34, -0.35, -0.62], el: [-0.5, 0.1, -1], g: [1, 1], fl: [-0.18, 0.05, -0.66], tl: [0.95, 0.2], fr: [0.20, 0, 0.62], tr: [0, -0.1] },
  },
  // --- kicks: the standing foot pivots, the hip opens, the body leans away
  kickRound: {
    wind: { p: [-0.06, -0.12, -0.04], pr: [0.08, -0.85, 0.05], s: [-0.02, -0.40, 0], fl: [-0.08, 0, 0.10], tl: [0.1, 0.5], ar: 1, fr: [0.44, 0.42, -0.30], tr: [0.7, -0.6], kr: 0.9, hr: [0.10, 0.05, 0.40], hl: [0.05, 0.10, 0.50], g: [1, 1] },
    hit: { p: [-0.12, 0.03, 0.14], pr: [-0.10, 1.15, -0.72], s: [0.08, -0.45, 0.16], h: [0.05, 0, 0], fl: [-0.12, 0.05, 0.10], tl: [0.6, 1.7], ar: 0, fr: [0.00, 1.42, 0.96], tr: [0.6, 0.9], kr: 0.6, hr: [0.50, -0.50, -0.45], er: [0.5, 0, -1], hl: [0, 0.12, 0.40], el: [-0.7, -0.8, 0], g: [1, 1] },
    after: { p: [-0.10, 0, 0.12], pr: [-0.02, 1.85, -0.48], s: [0.08, -0.35, 0.14], fl: [-0.12, 0.04, 0.10], tl: [0.5, 2.2], ar: 0.3, fr: [-0.80, 1.05, 0.55], tr: [0.9, 1.6], kr: 0.5, hr: [0.50, -0.40, -0.40], er: [0.5, 0, -1], hl: [0.05, 0.08, 0.40], g: [1, 1] },
    smear: 'leg',
  },
  kickFront: {
    wind: { p: [0, -0.10, -0.08], pr: [0.05, -0.3, 0], s: [0.12, 0, 0], fl: [-0.06, 0, 0.06], ar: 1, fr: [0.12, 0.66, 0.26], tr: [0.2, 0], hr: [0.05, 0, 0.4], hl: [0.05, 0.05, 0.5], g: [1, 1] },
    hit: { p: [0, 0.02, 0.18], pr: [-0.48, 0.35, 0], s: [0.08, 0, 0], h: [0.1, 0, 0], fl: [-0.06, 0.04, 0.06], tl: [0.5, 0.4], fr: [0.02, 1.25, 1.02], tr: [-0.35, 0], hr: [0.40, -0.55, -0.3], hl: [-0.10, 0, 0.4], g: [1, 1] },
    smear: 'leg',
  },
  kickAxe: {
    load: { p: [0, -0.18, 0], pr: [0.10, -0.3, 0], s: [0.15, 0, 0], ar: 1, fr: [0.10, 0.65, 0.20], tr: [0.6, 0], hr: [0.2, -0.2, 0.3], hl: [-0.2, 0, 0.4], g: [1, 1] },
    wind: { p: [0, 0.06, 0.06], pr: [-0.42, 0.10, 0], s: [0.05, 0, 0], h: [0.05, 0, 0], fl: [-0.08, 0.06, 0.04], tl: [0.9, 0.3], ar: 0, fr: [0.03, 1.80, 0.42], tr: [-0.3, 0], hr: [0.58, -0.30, -0.25], hl: [-0.58, -0.15, 0.05], er: [0.3, -0.6, -1], el: [-0.3, -0.6, -1], g: [1, 1] },
    hit: { p: [0, -0.24, 0.30], pr: [0.34, 0.25, 0], s: [0.34, 0.1, 0], h: [0.10, 0, 0], fl: [-0.14, 0.05, -0.14], tl: [0.8, 0.5], fr: [0.05, 0.42, 1.02], tr: [-0.25, 0], hr: [0.66, 0.10, -0.40], hl: [-0.60, 0.15, 0.20], g: [1, 1] },
    after: { p: [0, -0.40, 0.34], pr: [0.50, 0.25, 0], s: [0.38, 0.1, 0], h: [0, 0, 0], fl: [-0.14, 0.05, -0.18], tl: [0.8, 0.5], fr: [0.06, 0, 0.80], tr: [0, 0], hr: [0.66, 0.05, -0.45], hl: [-0.60, 0, 0.20], g: [1, 1] },
    smear: 'leg',
  },
  meteorHeel: { // the slam: a front flip that ends in the heel
    wind: { p: [0, 0.10, 0], pr: [0.30, 0, 0], s: [0.55, 0, 0], h: [0.3, 0, 0], ar: 1, al: 1, fr: [0.10, 0.70, 0.30], tr: [0.6, 0], fl: [-0.12, 0.62, 0.22], tl: [0.7, 0], hr: [0.10, -0.40, 0.40], hl: [-0.10, -0.40, 0.40], g: [1, 1] },
    hit: { p: [0, 0.10, 0.10], pr: [-0.05, 0, 0], s: [0.45, 0, 0], h: [0.35, 0, 0], ar: 1, al: 1, fr: [0.04, 0.42, 0.98], tr: [-0.3, 0], fl: [-0.12, 0.70, 0.02], tl: [0.9, 0], hr: [0.60, 0.45, -0.35], hl: [-0.60, 0.45, -0.35], er: [0.4, 0, -1], el: [-0.4, 0, -1], g: [1, 1] },
    after: { p: [0, 0.05, 0.10], pr: [0.30, 0, 0], s: [0.40, 0, 0], h: [0.4, 0, 0], ar: 1, al: 1, fr: [0.04, -0.02, 0.62], tr: [0, 0], fl: [-0.12, 0.55, -0.10], tl: [0.9, 0], hr: [0.62, 0.55, -0.30], hl: [-0.62, 0.55, -0.30], g: [1, 1] },
    turns: [1, 0, 0], smear: 'leg',
  },
  kickRise: { // straight up, almost a split
    wind: { p: [0, -0.44, 0], pr: [0.45, -0.45, 0], s: [0.25, 0, 0], h: [-0.1, 0, 0], fl: [-0.10, 0, 0.16], ar: 0, fr: [0.16, 0.05, -0.48], tr: [0.9, -0.3], hr: [0.2, -0.4, 0.2], hl: [-0.05, 0, 0.5], g: [1, 1] },
    hit: { p: [0, 0.08, 0.10], pr: [-0.72, 0.30, 0], s: [0.12, 0, 0], h: [0, 0, 0], fl: [-0.06, 0.07, 0.02], tl: [1.0, 0.5], fr: [0.02, 1.84, 0.66], tr: [0.9, 0], hr: [0.60, -0.35, -0.40], hl: [-0.50, -0.30, -0.35], er: [0.3, -0.4, -1], el: [-0.3, -0.4, -1], g: [1, 1] },
    smear: 'leg',
  },
  kickFlash: { // Gale: the rising kick carries him over backwards
    wind: { p: [0, -0.46, 0], pr: [0.40, -0.2, 0], s: [0.30, 0, 0], h: [-0.1, 0, 0], fl: [-0.12, 0, 0.12], fr: [0.14, 0.05, -0.30], tr: [0.9, -0.2], hr: [0.30, -0.70, -0.20], hl: [-0.30, -0.70, -0.20], g: [-0.5, -0.5] },
    hit: { p: [0, 0.26, 0.06], pr: [-0.60, 0, 0], s: [-0.10, 0, 0], h: [0, 0, 0], ar: 0, al: 1, fr: [0.02, 1.70, 0.80], tr: [0.9, 0], fl: [-0.10, 0.10, 0.20], tl: [1.0, 0], hr: [0.40, 0.55, -0.50], hl: [-0.40, 0.55, -0.50], er: [0.4, 0, -1], el: [-0.4, 0, -1], g: [-0.6, -0.6] },
    after: { p: [0, 0.36, 0], pr: [-0.30, 0, 0], s: [0.35, 0, 0], h: [0.2, 0, 0], ar: 1, al: 1, fr: [0.10, 0.60, 0.40], tr: [0.9, 0], fl: [-0.12, 0.60, 0.20], tl: [0.9, 0], hr: [0.40, -0.10, 0.30], hl: [-0.40, -0.10, 0.30], g: [-0.4, -0.4] },
    turns: [-1, 0, 0], late: true, smear: 'leg',
  },
  kickSweep: { // Tide: down on one leg, the other draws a circle on the floor
    wind: { p: [0, -0.46, -0.02], pr: [0.30, -0.40, 0], s: [0.25, -0.35, 0], ar: 1, al: 1, fl: [-0.10, 0.18, 0.12], tl: [0.6, 0], fr: [0.70, 0.12, -0.15], tr: [0.3, -0.3], hr: [0.62, 0.10, -0.35], hl: [-0.55, 0.05, 0.30], g: [-0.8, -0.8] },
    hit: { p: [-0.10, -0.56, 0], pr: [0.34, 0.70, -0.10], s: [0.18, -0.25, 0.10], h: [0, 0, 0], fl: [-0.12, 0, 0.02], tl: [0.6, 1.2], ar: 0, al: 0, fr: [0.08, 0.04, 1.06], tr: [0, 0.6], hr: [0.72, 0.42, -0.45], hl: [-0.62, -0.20, 0.20], er: [0.4, -0.5, -0.8], el: [-0.5, -0.5, -0.6], g: [-0.8, -0.8] },
    after: { p: [-0.10, -0.48, 0], pr: [0.28, 1.50, -0.08], s: [0.12, -0.25, 0.10], fl: [-0.12, 0, 0.02], tl: [0.6, 1.9], fr: [-0.90, 0.04, 0.45], tr: [0, 1.6], hr: [0.76, 0.35, -0.45], hl: [-0.62, 0, 0.10], g: [-0.8, -0.8] },
    turns: [0, 1, 0], smear: 'leg',
  },
  kickSpin: { // Gale: up, one full turn, a straight leg through the target
    wind: { p: [0, 0.10, 0], pr: [0.10, -0.90, 0], s: [0.05, -0.6, 0], ar: 1, al: 1, fr: [0.20, 0.50, 0.05], tr: [0.7, 0], fl: [-0.12, 0.20, -0.10], tl: [0.9, 0], hr: [0.45, 0, -0.35], hl: [-0.10, 0, 0.55], g: [-0.5, -0.5] },
    hit: { p: [0, 0.42, 0.08], pr: [-0.10, 1.00, -0.50], s: [0.02, 0.15, 0.12], h: [0.05, 0, 0], ar: 0, al: 1, fr: [0.00, 1.68, 1.02], tr: [0.4, 0.8], kr: 0.4, fl: [-0.10, 0.52, -0.32], tl: [0.9, 0], hr: [0.78, 0.05, -0.50], hl: [-0.60, 0.15, 0.10], g: [-0.6, -0.6] },
    after: { p: [0, 0.28, 0.08], pr: [-0.02, 1.7, -0.30], s: [0, 0.2, 0.05], ar: 1, al: 1, fr: [0.55, 0.45, 0.20], tr: [0.7, 0.3], fl: [-0.10, 0.25, -0.18], tl: [0.9, 0], hr: [0.70, 0, -0.35], hl: [-0.60, 0.1, 0.10], g: [-0.5, -0.5] },
    turns: [0, 1, 0], smear: 'leg',
  },
  kickHop: { // Gale's quick one: a small hop, the leg whips around behind the body
    wind: { p: [0, 0.02, -0.02], pr: [0.05, -0.55, 0], s: [0, -0.5, 0], ar: 1, al: 1, fr: [0.18, 0.46, 0.10], tr: [0.6, 0], fl: [-0.12, 0.14, -0.08], tl: [0.9, 0], hr: [0.40, 0.10, -0.30], hl: [-0.30, 0.05, 0.40], g: [-0.5, -0.5] },
    hit: { p: [-0.06, 0.18, 0.12], pr: [-0.12, 1.10, -0.60], s: [0.05, -0.30, 0.14], h: [0.05, 0, 0], ar: 0, al: 1, fr: [0.00, 1.48, 1.00], tr: [0.5, 0.8], kr: 0.4, fl: [-0.10, 0.30, -0.12], tl: [1.0, 0], hr: [0.66, -0.15, -0.50], hl: [-0.40, 0.25, 0.25], g: [-0.6, -0.6] },
    after: { p: [-0.04, 0.05, 0.12], pr: [-0.02, 1.7, -0.30], s: [0, -0.2, 0.05], ar: 1, al: 0.4, fr: [0.45, 0.35, 0.30], tr: [0.7, 0.3], fl: [-0.10, 0.05, -0.02], tl: [0.8, 0.8], hr: [0.60, -0.1, -0.35], hl: [-0.50, 0.1, 0.10], g: [-0.5, -0.5] },
    turns: [0, 1, 0], smear: 'leg',
  },
  dive: { // flying side kick: the body is one line from the heel to the shoulder, the other knee is tucked
    wind: { p: [0, 0.10, -0.08], pr: [0.22, 0.35, -0.10], s: [0.20, -0.25, 0], h: [0.05, 0, 0], ar: 1, al: 1, fr: [0.10, 0.72, 0.22], tr: [0.4, 0.3], fl: [-0.12, 0.50, -0.02], tl: [0.9, 0], hr: [0.24, -0.20, 0.36], er: [0.8, -0.6, -0.4], hl: [-0.24, 0.05, 0.46], g: [0.9, 0.9] },
    hit: { p: [0, 0.34, 0.14], pr: [-0.12, 1.15, -0.66], s: [0.05, -0.30, 0.10], h: [0.04, 0, 0], ar: 0, al: 1, fr: [0.02, 1.34, 1.25], tr: [-0.05, 0.9], kr: 0.1, fl: [-0.06, 0.62, 0.06], tl: [0.9, 0.2], hr: [0.26, -0.50, 0.34], er: [0.7, -0.2, -0.8], hl: [-0.38, 0.30, -0.52], el: [-0.6, -0.4, -0.6], g: [0.9, 0.9] },
    after: { p: [0, 0.32, 0.16], pr: [-0.12, 1.22, -0.70], s: [0.05, -0.34, 0.12], h: [0.04, 0, 0], ar: 0, al: 1, fr: [0.02, 1.30, 1.26], tr: [-0.05, 0.9], kr: 0.1, fl: [-0.06, 0.60, 0.02], tl: [0.9, 0.2], hr: [0.28, -0.52, 0.30], er: [0.7, -0.2, -0.8], hl: [-0.42, 0.34, -0.55], el: [-0.6, -0.4, -0.6], g: [0.9, 0.9] },
    smear: 'leg',
  },
  stomp: {
    wind: { p: [0, 0.16, 0], pr: [-0.10, 0, 0], s: [-0.1, 0, 0], ar: 1, al: 1, fr: [0.10, 0.86, 0.32], tr: [0, 0], fl: [-0.12, 0.55, 0.05], tl: [0.8, 0], hr: [0.55, 0.55, 0.10], hl: [-0.55, 0.55, 0.10], er: [0.6, -0.6, -0.6], el: [-0.6, -0.6, -0.6], g: [-1, -1] },
    hit: { p: [0, 0.02, 0.05], pr: [0.10, 0, 0], s: [0.25, 0, 0], h: [0.4, 0, 0], ar: 1, al: 1, fr: [0.04, -0.06, 0.22], tr: [-0.1, 0], fl: [-0.14, 0.66, -0.02], tl: [0.9, 0], hr: [0.62, 0.62, -0.25], hl: [-0.62, 0.62, -0.25], er: [0.6, 0, -1], el: [-0.6, 0, -1], g: [-1, -1] },
    turns: [0, 1, 0], smear: 'leg',
  },
} satisfies Record<string, Strike>
export type AttackName = keyof typeof ATTACKS

export const isKick = (a: AttackName): boolean => (ATTACKS[a] as Strike).smear === 'leg'
export const both = (a: AttackName): boolean => (ATTACKS[a] as Strike).smear === 'arms'

/** Each hero's own way to throw each move of the set. */
export const MOVE_POSES: Record<HeroId, Record<string, AttackName>> = {
  ember: { light0: 'cross', light1: 'body', light2: 'kickRound', light3: 'body', light4: 'elbow', light5: 'kickAxe', heavy: 'haymaker', airLight: 'cross', airLight0: 'cross', airLight1: 'uppercut', airLight2: 'kickRound', airLight3: 'meteorHeel', dashAtk: 'cross', launcher: 'kickRise', slam: 'meteorHeel', counter: 'uppercut' },
  tide: { light0: 'lash', light1: 'lash', light2: 'kickSweep', light3: 'lash', light4: 'lashTurn', light5: 'wave', heavy: 'wave', airLight: 'lash', airLight0: 'lash', airLight1: 'lash', airLight2: 'kickSweep', airLight3: 'wave', dashAtk: 'lashTurn', launcher: 'geyser', slam: 'wave', counter: 'spinArms' },
  gale: { light0: 'palm', light1: 'palm', light2: 'kickHop', light3: 'palm', light4: 'kickRound', light5: 'crane', light6: 'kickSpin', heavy: 'doublePalm', airLight: 'palm', airLight0: 'palm', airLight1: 'crane', airLight2: 'kickHop', airLight3: 'kickSpin', dashAtk: 'dive', launcher: 'kickFlash', slam: 'stomp', counter: 'pushPalm' },
  boulder: { light0: 'slug', light1: 'slug', light2: 'shoulder', light3: 'overhead', heavy: 'overhead', airLight: 'slug', airLight0: 'slug', airLight1: 'slug', airLight2: 'kickFront', airLight3: 'overhead', dashAtk: 'shoulder', launcher: 'quarry', slam: 'overhead', counter: 'slug' },
  ...MOVES_OF,
}

/** The pose set for a move: the hero's own one for the slot, else by the style in the data. */
export function attackFor(hero: HeroId, style: string, limb: string, slot = ''): AttackName {
  const own = MOVE_POSES[hero][slot] ?? (slot.startsWith('airLight') ? MOVE_POSES[hero].airLight : undefined)
  if (own) return own
  const leg = limb === 'rf' || limb === 'lf'
  switch (style) {
    case 'hook':
    case 'slashH':
      return hero === 'tide' ? 'lash' : hero === 'boulder' ? 'slug' : 'haymaker'
    case 'uppercut':
    case 'slashUp':
      return leg ? 'kickRise' : hero === 'boulder' ? 'quarry' : 'uppercut'
    case 'overhead':
      return hero === 'tide' ? 'wave' : 'overhead'
    case 'spin':
      return leg ? 'kickSpin' : 'spinArms'
    case 'dive':
      return leg ? 'dive' : 'shoulder'
    case 'kiBlast':
      return 'pushPalm'
    case 'kickRound':
    case 'kickFront':
    case 'kickAxe':
    case 'kickSweep':
    case 'palm':
    case 'flurry':
    case 'stomp':
      return style
    default:
      return 'cross'
  }
}

const sat = (x: number): number => Math.max(0, Math.min(1, x))
const smooth = (x: number): number => {
  const t = sat(x)
  return t * t * (3 - 2 * t)
}
const snap = (x: number): number => 1 - Math.pow(1 - sat(x), 3)

/** Legs of a standing pose when the hero is in the air: knees up, no foot stuck to the floor. */
function airborne(o: Params, k: number): void {
  if (k <= 0) return
  for (const [a, f, t, x, y, z] of [[AT.ar, AT.fr, AT.tr, 0.14, 0.24, -0.30], [AT.al, AT.fl, AT.tl, -0.14, 0.42, 0.16]] as const) {
    const free = o[f + 1]! > 0.18 ? 0 : k // a kicking foot keeps its target
    if (free === 0) continue
    o[f]! += (x - o[f]!) * free
    o[f + 1]! += (y - o[f + 1]!) * free
    o[f + 2]! += (z - o[f + 2]!) * free
    o[a]! += (1 - o[a]!) * free
    o[t]! += (0.7 - o[t]!) * free
  }
  o[AT.p + 1]! *= 1 - k * 0.8
}

/**
 * A blow in the air has no floor to push from: the body makes its own. The legs scissor against the arms, the whole body coils
 * back and then dives through the blow. c: -1 in the coil .. 1 at the hit, then back to 0.
 */
function airBody(o: Params, k: number, c: number, side: number, kick: boolean, turn: boolean): void {
  if (k <= 0) return
  const back = Math.max(0, -c), out = Math.max(0, c)
  // the leg on the side of the fist: knee high in the coil, long behind him in the blow. The other one the other way round
  const strike: [number, number, number] = [0.15, 0.24 + 0.30 * back - 0.16 * out, -0.18 + 0.36 * back - 0.44 * out]
  const free: [number, number, number] = [-0.14, 0.34 - 0.20 * back + 0.30 * out, -0.02 - 0.34 * back + 0.30 * out]
  const legs = side > 0 ? [[AT.fr, AT.ar, AT.tr, strike, 1], [AT.fl, AT.al, AT.tl, free, 1]] as const : [[AT.fl, AT.al, AT.tl, strike, -1], [AT.fr, AT.ar, AT.tr, free, -1]] as const
  legs.forEach(([f, a, t, p, m], i) => {
    if (kick && i === 0) return // the leg of the blow keeps its own path
    const q = kick ? ([-0.14, 0.44 + 0.22 * out, -0.14 - 0.22 * out + 0.2 * back] as const) : p
    o[f]! += (q[0] * m - o[f]!) * k
    o[f + 1]! += (q[1] - o[f + 1]!) * k
    o[f + 2]! += (q[2] - o[f + 2]!) * k
    o[a]! += (1 - o[a]!) * k
    o[t]! += ((i === 0 ? 1.1 : 0.75) - o[t]!) * k
  })
  o[AT.p + 1]! *= 1 - k * 0.8
  if (turn) return
  // the long axis of the body: back and up, then down through the target
  o[AT.R]! += k * (kick ? -0.10 * out + 0.16 * back : 0.34 * out - 0.24 * back)
  o[AT.R + 1]! += k * side * (kick ? 0.30 * out - 0.45 * back : 0.24 * out - 0.40 * back)
  o[AT.R + 2]! += k * side * (kick ? -0.22 * out : 0.14 * out - 0.10 * back)
}

/**
 * A skill in the air. The poses of the skills are made for the floor: a wide stand, a deep squat, a step ahead. Up there he would look
 * like he stands on a glass plate. So the legs let go of the floor: they fold up while the power gathers, they whip against the arms
 * when it leaves (nothing else can push him up there), and then they hang and swing. The whole body leans and floats with it.
 * load: 0..1 of the wind up, or -1. since: seconds after the power left.
 */
export function airCast(o: Params, k: number, load: number, since: number, clock: number, side = 1): void {
  if (k <= 0.01) return
  const w = load >= 0 ? smooth(load) : 0
  // the whip of the release: fast out, slow home
  const hit = load >= 0 ? 0 : sat(since / 0.07) * Math.exp(-Math.max(0, since - 0.07) * 4.2)
  const q = clock * 2.1, sway = 0.05 * Math.sin(q), kick = 0.05 * Math.sin(q * 1.31 + 1.2)
  // front leg: knee to the chest while he loads, then forward and down. back leg: folded behind him, then long
  const legs = side > 0 ? [[AT.fl, AT.al, AT.tl, -1], [AT.fr, AT.ar, AT.tr, 1]] as const : [[AT.fr, AT.ar, AT.tr, 1], [AT.fl, AT.al, AT.tl, -1]] as const
  legs.forEach(([f, a, t, m], i) => {
    // a key that has the foot in the air already (a flight, a kick, a dive) keeps it
    const free = k * (1 - Math.max(sat(o[a]!), sat((o[f + 1]! - 0.12) / 0.12)))
    if (free <= 0) return
    const x = 0.13 + 0.03 * w, y = i === 0 ? 0.30 + 0.26 * w - 0.14 * hit + kick : 0.20 + 0.16 * w - 0.02 * hit + sway, z = i === 0 ? 0.12 + 0.12 * w + 0.20 * hit + sway * 0.6 : -0.34 - 0.02 * w - 0.22 * hit + kick
    o[f]! += (x * m - o[f]!) * free
    o[f + 1]! += (y - o[f + 1]!) * free
    o[f + 2]! += (z - o[f + 2]!) * free
    o[a]! += (1 - o[a]!) * free
    o[t]! += ((i === 0 ? 0.6 : 1.1) - o[t]!) * free
    o[t + 1]! *= 1 - free * 0.7
  })
  // no squat and no step without a floor. He rises a little while he loads, the shot pushes him back
  const deep = Math.min(0, o[AT.p + 1]!)
  o[AT.p + 1]! += k * (-0.78 * deep + 0.10 * w - 0.05 * hit + 0.045 * Math.sin(q * 0.9))
  o[AT.p + 2]! += k * (-0.45 * o[AT.p + 2]! - 0.10 * hit)
  // a deep bow to the floor becomes a lean of the whole body
  const bow = Math.max(0, o[AT.pr]! - 0.25)
  o[AT.pr]! -= k * bow * 0.6
  if (Math.abs(o[AT.R]!) < 0.4) o[AT.R]! += k * (bow * 0.75 - 0.10 * w + 0.16 * hit + 0.03 * Math.sin(q * 0.7))
  o[AT.R + 2]! += k * 0.05 * Math.sin(q * 0.8 + 0.5)
}

/** Which part of the body a number belongs to: 0 hips and feet, 1 chest and free hand, 2 the limb of the blow (right side). */
const GROUP = new Uint8Array(NP)
for (const [k, n] of [['p', 3], ['pr', 3], ['fr', 3], ['fl', 3], ['tr', 2], ['tl', 2], ['ar', 1], ['al', 1], ['kr', 1], ['kl', 1]] as const) for (let i = 0; i < n; i++) GROUP[AT[k] + i] = 0
for (const [k, n] of [['s', 3], ['h', 3], ['hl', 3], ['el', 3], ['wl', 2], ['R', 3]] as const) for (let i = 0; i < n; i++) GROUP[AT[k] + i] = 1
for (const [k, n] of [['hr', 3], ['er', 3], ['wr', 2], ['g', 2]] as const) for (let i = 0; i < n; i++) GROUP[AT[k] + i] = 2
const groupOf = (i: number, side: number, kick: boolean): number => {
  const g = GROUP[i]!
  const arm = (i >= AT.hr && i < AT.hr + 3) || (i >= AT.er && i < AT.er + 3) || (i >= AT.wr && i < AT.wr + 2)
  const off = (i >= AT.hl && i < AT.hl + 3) || (i >= AT.el && i < AT.el + 3) || (i >= AT.wl && i < AT.wl + 2)
  if (kick) {
    const f = side > 0 ? [AT.fr, AT.ar, AT.tr, AT.kr] : [AT.fl, AT.al, AT.tl, AT.kl]
    if ((i >= f[0]! && i < f[0]! + 3) || i === f[1] || (i >= f[2]! && i < f[2]! + 2) || i === f[3]) return 2
    return g === 2 ? 1 : g
  }
  if (arm) return side > 0 ? 2 : 1
  if (off) return side > 0 ? 1 : 2
  return g
}
const FEET = [AT.fr, AT.fr + 1, AT.fr + 2, AT.fl, AT.fl + 1, AT.fl + 2, AT.tr, AT.tr + 1, AT.tl, AT.tl + 1, AT.ar, AT.al, AT.kr, AT.kl]

/**
 * The body works harder than the arm: hips, chest and weight go further into the coil and further past the hit.
 * The hit pose itself only sinks and steps in more, so the fist still arrives where the sim hits.
 */
const HEFT = { load: 1.15, wind: 1.28, hit: 1, after: 1.2 } as const
const BODY = [AT.p, AT.p + 1, AT.p + 2, AT.pr, AT.pr + 1, AT.pr + 2, AT.s, AT.s + 1, AT.s + 2]
function heft(r: Params, base: Params, which: keyof typeof HEFT): Params {
  const k = HEFT[which]
  if (k !== 1) for (const i of BODY) r[i] = base[i]! + (r[i]! - base[i]!) * k
  else {
    r[AT.p + 1]! -= 0.05
    r[AT.p + 2]! += 0.05
  }
  r[AT.p + 1] = Math.max(-0.56, r[AT.p + 1]!)
  return r
}

/** Key pose of an attack for one side. */
function strikeKey(name: AttackName, which: 'load' | 'wind' | 'hit' | 'after', hero: HeroId, side: number): Params {
  return cached(`${name}:${which}:${side > 0 ? 'r' : 'l'}:${hero}`, () => {
    const s: Strike = ATTACKS[name]
    const base = STANCE[hero]
    const r = pose(base, which === 'after' ? { ...s.hit, ...(s.after ?? over(base, s.hit)) } : s[which] ?? s.wind)
    heft(r, base, which)
    if (side > 0) return r
    const l = mirror(pose(mirror(base), which === 'after' ? { ...s.hit, ...(s.after ?? over(base, s.hit)) } : s[which] ?? s.wind))
    // a left punch keeps the left foot in front: the hero does not swap his stance between two punches
    if (s.smear !== 'leg') for (const i of FEET) l[i] = r[i]!
    return heft(l, base, which)
  })
}

/** What makes a row of blows one motion: how fast the pose moved when this blow began, and the blow that comes after it in the string. */
export type AttackFlow = { v?: Params; next?: { name: AttackName; side: number } }

export type AttackOut = {
  /** stretch of right arm, left arm, right leg, left leg (1 = none) */
  stretch: Float64Array
  /** turn of the whole body about its own long axis, limbs too (radians) */
  drill?: number
}

/**
 * From the contact on. The fist stays on the enemy for the frozen frames, but the body does not stop: the hips and the chest turn on
 * through the blow, the arm gives way and springs back, and in a string he already loads the next blow with that swing. So there is no
 * frame in which he stands like a photo, and the next blow does not have to come out of nothing.
 */
function contactPose(o: Params, u: number, at: number, hold: number, tick: number, since: number, hit: Params, after: Params, wind: Params, base: Params, side: number, kick: boolean, air: number, hero: HeroId, next?: { name: AttackName; side: number }): void {
  // real time since the contact: it runs on in the hit stop
  const T = Math.max(since, (u - at) / tick / 60)
  const to = next ? strikeKey(next.name, 'wind', hero, next.side) : base
  // home, a little too far, and back: a body has mass
  // in a string he waits for the next one with the load half done. The last blow of a string takes longer to run out
  const from = next ? Math.min(0.86, Math.max(hold, at + tick * 11)) 
    : Math.min(hold, at + tick * 5)
  const home = sat((u - from) / Math.max(tick, 1 - from))
  const body = 1 - Math.exp(-T * (next ? 20 : 8)), P = next ? 0.075 : 0.12, push = (T / P) * Math.exp(1 - T / P)
  for (let i = 0; i < NP; i++) {
    const g = groupOf(i, side, kick)
    const thru = g === 2 ? 1 - Math.exp(-T * (next ? 9 : 6)) : body
    let x = hit[i]! + (after[i]! - hit[i]!) * thru
    // the weight goes on through the blow
    if (BODY.includes(i)) x += (hit[i]! - wind[i]!) * (next ? 0.17 : 0.24) * push
    if (next) {
      // the swing back is the load of the next one: the limb first, the chest after it, the hips and the feet last
      const r = g === 2 ? smooth((T - 0.035) / 0.17) * 0.80 : g === 1 ? smooth((T - 0.05) / 0.18) * 0.72 : smooth((T - 0.06) / 0.20) * 0.62
      x += (to[i]! - x) * r
    }
    const q = g === 2 ? sat(home * 1.35) : g === 1 ? sat(home * 1.12) : home
    const k = g === 0 || next ? smooth(q) : 1 - Math.exp(-4.6 * q) * Math.cos(3.6 * q) * (1 - q)
    o[i] = x + (base[i]! - x) * k
  }
  // his weight drops onto the front leg with the blow
  const drop = (T / 0.06) * Math.exp(1 - T / 0.06), shake = Math.exp(-T * 13) * Math.sin(T * 70) * 0.06
  o[AT.p + 1]! -= 0.085 * drop * (1 - air)
  o[AT.h]! += 0.16 * drop
  for (const i of [AT.s, AT.s + 1, AT.s + 2, AT.pr, AT.pr + 1]) o[i]! += (hit[i]! - wind[i]!) * shake
  // a foot that has to go to another place for the next blow leaves the floor
  if (next && air < 0.5) for (const f of [AT.fl, AT.fr]) {
    if (kick && f === (side > 0 ? AT.fr : AT.fl)) continue
    const far = Math.hypot(to[f]! - hit[f]!, to[f + 2]! - hit[f + 2]!)
    o[f + 1]! += Math.min(0.09, far * 0.2) * Math.sin(Math.PI * sat((T - 0.06) / 0.20))
  }
}

/**
 * The pose of an attack at u (0..1 of the move).
 * hu..hu2: the time the blow can hit. The limb is fully out exactly at hu, because hit stop freezes that frame.
 * tick: one sim tick as a part of the move. since: real seconds since the contact, it runs on during hit stop.
 * start: the pose the hero was in, so a chained hit winds up out of the last one.
 * The order of a blow: the body coils, the hips go first while the fist still pulls back, chest next, the limb last and fastest.
 */
export function attackPose(o: Params, hero: HeroId, name: AttackName, side: number, u: number, hu: number, hu2: number, tick: number, start: Params, since: number, air: number, out?: AttackOut, flow?: AttackFlow): Params {
  const s: Strike = ATTACKS[name]
  const wind = strikeKey(name, 'wind', hero, side), hit = strikeKey(name, 'hit', hero, side), after = strikeKey(name, 'after', hero, side)
  const base = STANCE[hero]
  const kick = s.smear === 'leg'
  if (out) out.stretch.fill(1)
  // the sim tests whole ticks: the first tick at or after hu is the contact
  const at = Math.max(2, Math.ceil(hu / tick - 1e-4)) * tick
  if (name === 'flurry') {
    // fists alternate; one is always fully out at the contact
    const d = (u - at) / tick
    const w = 0.5 + 0.5 * Math.cos((d > 1.05 ? d - 1.05 : Math.min(0, d)) * (Math.PI / 3))
    lerpParams(o, wind, hit, smooth(w))
    if (u < tick * 2) lerpParams(o, start, o, smooth(u / (tick * 2)))
    if (u > 0.7) lerpParams(o, o, base, smooth((u - 0.7) / 0.3))
    if (out) out.stretch[side > 0 ? 0 : 1] = 1 + 0.18 * w * (u < 0.7 ? 1 : 0)
    airborne(o, air)
    return o
  }
  const go = at - tick * Math.min(2.2, at / tick / 2) // the strike starts here
  const coil = go * 0.72
  const hold = Math.min(0.88, Math.max(hu2, at + tick * 3) + (1 - hu2) * 0.18)
  if (u < coil) {
    if (s.load && coil > tick * 6) {
      const load = strikeKey(name, 'load', hero, side)
      const m = coil * 0.45
      if (u < m) lerpParams(o, start, load, smooth(u / m))
      else lerpParams(o, load, wind, smooth((u - m) / (coil - m)))
    } else {
      // the coil takes over the speed of the pose before it: no stop and no jump between two blows. A very short one does not go all the way
      const one = flow ? tick : 0, k = (u + one) / (coil + one), sec = (coil + one) / tick / 60, e = k * k * (3 - 2 * k), d = k * (1 - k) * (1 - k) * sec, amp = 0.62 + 0.38 * smooth(sec / 0.13), v = flow?.v
      for (let i = 0; i < NP; i++) o[i] = start[i]! + (base[i]! + (wind[i]! - base[i]!) * amp - start[i]!) * e + (v ? v[i]! * d : 0)
    }
  } else if (u < at - tick * 0.05) {
    // creep: hips turn in, the limb goes back a little more. then the blow
    const c = smooth((u - coil) / Math.max(1e-4, go - coil))
    const k = sat((u - go) / (at - go))
    const hips = 0.30 * c + 0.70 * snap(k * 1.5), chest = 0.06 * c + 0.94 * Math.pow(sat(k * 1.15), 1.3), limb = -0.09 * c + 1.09 * k * k
    const amp = s.load && coil > tick * 6 ? 1 : 0.62 + 0.38 * smooth(coil / tick / 60 / 0.13)
    for (let i = 0; i < NP; i++) {
      const g = groupOf(i, side, kick), from = base[i]! + (wind[i]! - base[i]!) * amp
      o[i] = from + (hit[i]! - from) * (g === 0 ? hips : g === 1 ? chest : limb)
    }
  } else {
    contactPose(o, u, at, hold, tick, since, hit, after, wind, base, side, kick, air, hero, flow?.next)
  }
  // a hand never flies on a straight line: it dips under the shoulder on the way out and comes home low, around the elbow
  if (!kick) {
    const out1 = u >= coil && u < at ? Math.sin(Math.PI * sat((u - coil) / (at - coil))) : 0, home = u >= hold ? Math.sin(Math.PI * sat(((u - hold) / Math.max(tick, 1 - hold)) * 1.35)) : 0
    const load = u < coil ? Math.sin(Math.PI * sat(u / coil)) : 0
    for (const m of s.smear === 'arms' ? [1, -1] : [side]) {
      const j = m > 0 ? AT.hr : AT.hl
      o[j]! += m * (0.10 * out1 + 0.12 * home + 0.10 * load)
      o[j + 1]! += -0.10 * out1 - 0.16 * home - 0.12 * load
    }
  }
  // the feet step, they do not slide: each foot that has to travel leaves the floor on the way
  if (air < 0.5) for (const f of [AT.fl, AT.fr]) {
    if (kick && f === (side > 0 ? AT.fr : AT.fl)) continue
    const far = Math.hypot(hit[f]! - wind[f]!, hit[f + 2]! - wind[f + 2]!), home = Math.hypot(base[f]! - after[f]!, base[f + 2]! - after[f + 2]!)
    if (u >= coil * 0.7 && u < at) o[f + 1]! += Math.min(0.14, far * 0.3) * Math.sin(Math.PI * sat((u - coil * 0.7) / (at - coil * 0.7)))
    else if (u > hold) o[f + 1]! += Math.min(0.10, home * 0.24) * Math.sin(Math.PI * sat((u - hold) / Math.max(tick, 1 - hold)))
  }
  if (s.turns) {
    const k = s.late ? smooth((u - at) / Math.max(0.2, (1 - at) * 0.85)) : smooth(u / at)
    for (let i = 0; i < 3; i++) o[AT.R + i]! += k >= 1 ? 0 : s.turns[i]! * Math.PI * 2 * k * (i === 1 ? side : 1)
  }
  if (out && u >= go) {
    const k = u < at ? 0.24 * sat((u - go) / (at - go)) : 0.22 * Math.exp(-since * 14)
    const v = out.stretch
    if (kick) v[side > 0 ? 2 : 3] = 1 + k
    else if (s.smear === 'arms') v[0] = v[1] = 1 + k * 0.8
    else v[side > 0 ? 0 : 1] = 1 + k
  }
  {
    const c = u < coil ? -smooth(u / coil) : u < at ? -1 + 2 * snap((u - coil) / (at - coil)) : u < hold ? 1 : 1 - smooth((u - hold) / Math.max(tick, 1 - hold))
    airBody(o, air, c, side, kick, s.turns !== undefined)
  }
  return o
}
/** Follow through: the hips and chest go on past the hit. */
function over(b: Params, hit: Key): Key {
  const o: Key = {}
  for (const k of ['p', 'pr', 's'] as const) if (hit[k]) o[k] = hit[k]!.map((v, i) => v + (v - b[AT[k] + i]!) * 0.14) as [number, number, number]
  return o
}

/** Holding the heavy: the hero's own wind up grows with the charge. Letting go: the hit pose at once, then home. */
export function chargePose(o: Params, h: HeroId, charge: number, t: number, clock: number): Params {
  const a = MOVE_POSES[h].heavy as AttackName
  const load = strikeKey(a, 'load', h, 1), wind = strikeKey(a, 'wind', h, 1)
  lerpParams(o, STANCE[h], load, smooth(t / 0.14))
  lerpParams(o, o, wind, smooth(t / 0.45) * (0.75 + 0.25 * charge))
  for (const f of [AT.ar, AT.al]) o[f] = 0
  for (const f of [AT.fr, AT.fl]) o[f + 1] = Math.min(o[f + 1]!, 0.05)
  o[AT.p + 1] = Math.min(o[AT.p + 1]!, -0.10) - 0.10 * charge
  o[AT.p]! += (0.003 + 0.010 * charge) * Math.sin(clock * 68)
  o[AT.s + 1]! += (0.01 + 0.03 * charge) * Math.sin(clock * 57)
  return o
}
export function releasePose(o: Params, h: HeroId, t: number, out: AttackOut): Params {
  const a = MOVE_POSES[h].heavy as AttackName
  const hit = strikeKey(a, 'hit', h, 1), after = strikeKey(a, 'after', h, 1)
  lerpParams(o, hit, after, snap(t / 0.16))
  if (t > 0.22) lerpParams(o, o, STANCE[h], smooth((t - 0.22) / 0.2))
  out.stretch.fill(1)
  out.stretch[0] = 1 + 0.22 * Math.exp(-t * 16)
  if ((ATTACKS[a] as Strike).smear === 'arms') out.stretch[1] = out.stretch[0]!
  return o
}
/** For tests: how far the limb of the blow is out, in limb lengths. */
export const reachOf = (o: Params, side: number, kick: boolean): number => {
  const f = kick ? (side > 0 ? AT.fr : AT.fl) : side > 0 ? AT.hr : AT.hl
  return Math.hypot(o[f]!, o[f + 1]!, o[f + 2]!)
}

// ---- casts --------------------------------------------------------------------------
/** long: how much the raised arms grow, so that the hands clear the big anime head. */
/** Keys on a time line: wind = parts of the wind up (0..1), act = seconds after it. end = pose while it goes on or after the last hit of the cast. */
type Cast = { wind: [number, Key][]; act: [number, Key][]; end?: [number, Key][]; next?: [number, Key][]; turnWind?: number; turnAct?: number; arms?: boolean; long?: number
  /** part of the wind up in which the body turns (0..1); seconds of the turn after it */
  span?: [number, number]; spin?: number
  /** somersaults (+ forward) and turns about the body's own axis, over the same seconds; from: when they start */
  flip?: number; drill?: number; from?: number
  /** a counter stance: act is the waiting guard (this many seconds), end is the answer to a hit */
  wait?: number }
const arms = (r: [number, number, number], l: [number, number, number]): Key => ({ hr: r, hl: l })
const floating: Key = { ar: 1, al: 1, fr: [0.10, 0.02, -0.08], tr: [1.1, 0], fl: [-0.10, 0.40, 0.14], tl: [1.0, 0] }
/** Slots: E, F, R, V (dragon), 1, 2, 3, 4. next: the second pattern of a cast while it runs (a dive). end: the last part, in the recovery. */
export const CASTS: Record<HeroId, Cast[]> = {
  ember: [
    { // PROPEL: both palms fire behind him, the jet throws him forward, chest first
      wind: [[1, { p: [0, -0.34, 0.10], pr: [0.45, 0, 0], s: [0.35, 0, 0], h: [-0.3, 0, 0], ...arms([0.25, -0.30, 0.35], [-0.25, -0.30, 0.35]), er: [1, 0, -0.8], el: [-1, 0, -0.8], wr: [-0.6, 1.0], wl: [-0.6, 1.0], g: [-0.6, -0.6] }]],
      act: [[0.05, { p: [0, 0.05, 0.10], pr: [1.05, 0, 0], s: [0.05, 0, 0], h: [-0.75, 0, 0], ...arms([0.42, -0.72, -0.62], [-0.42, -0.72, -0.62]), er: [1, 0, 0.3], el: [-1, 0, 0.3], wr: [-1.2, 0.8], wl: [-1.2, 0.8], g: [-1, -1], ar: 1, al: 1, fr: [0.10, 0.30, -0.30], fl: [-0.10, 0.12, -0.55], tr: [0.9, 0], tl: [1.1, 0] }],
        [0.28, { p: [0, 0.06, 0.10], pr: [1.22, 0, 0], s: [-0.05, 0, 0], h: [-0.85, 0, 0], ...arms([0.50, -0.70, -0.70], [-0.50, -0.70, -0.70]), er: [1, 0, 0.3], el: [-1, 0, 0.3], wr: [-1.2, 0.8], wl: [-1.2, 0.8], g: [-1, -1], ar: 1, al: 1, fr: [0.12, 0.22, -0.45], fl: [-0.12, 0.15, -0.62], tr: [1.0, 0], tl: [1.1, 0] }]],
      arms: true,
    },
    { // FIRE RING: knee up, stamp, and the burning leg and arms sweep the circle
      wind: [[0.45, { p: [0, -0.10, 0], pr: [0, -0.3, 0], s: [0.1, -0.2, 0], ar: 1, fr: [0.14, 0.75, 0.25], tr: [0.4, 0], ...arms([0.40, 0.30, 0.10], [-0.40, 0.30, 0.20]), g: [1, 1] }],
        [1, { p: [0.05, -0.02, 0], pr: [-0.12, -0.5, 0], s: [-0.1, -0.35, 0], ar: 1, fr: [0.16, 0.95, 0.28], tr: [0.1, 0], ...arms([0.55, 0.60, -0.10], [-0.45, 0.60, 0.10]), g: [1, 1] }]],
      act: [[0.05, { p: [0, -0.48, 0.04], pr: [0.40, 0.10, 0], s: [0.30, 0.1, 0], h: [0.05, 0, 0], fl: [-0.30, 0, -0.10], tl: [0, 0.4], ar: 0, fr: [0.24, 0, 0.34], tr: [0, -0.3], kr: 0.3, kl: 0.3, ...arms([0.45, -0.60, 0.20], [-0.45, -0.60, 0.20]), g: [-1, -1] }],
        [0.30, { p: [0, -0.36, 0], pr: [0.05, 0, 0], s: [-0.18, 0, 0], h: [0, 0, 0], fl: [-0.32, 0, -0.10], tl: [0, 0.4], ar: 0, fr: [0.34, 0, 0.26], tr: [0, -0.4], kr: 0.3, kl: 0.3, ...arms([0.95, 0.05, 0.05], [-0.95, 0.05, 0.05]), er: [0.2, -1, -0.4], el: [-0.2, -1, -0.4], wr: [0.4, 0.9], wl: [0.4, 0.9], g: [-1, -1] }]],
      turnAct: 1, arms: true,
    },
    { // SUN FALL: gathers fire from both sides, lifts it over his head, throws it down
      wind: [[0.18, { p: [0, -0.40, 0], pr: [0.35, 0, 0], s: [0.30, 0, 0], h: [0, 0, 0], ...arms([0.60, -0.62, 0.10], [-0.60, -0.62, 0.10]), er: [0.8, 0, -0.6], el: [-0.8, 0, -0.6], wr: [0.8, 0.4], wl: [0.8, 0.4], g: [-1, -1], fl: [-0.28, 0, 0.10], fr: [0.28, 0, -0.10], tl: [0, 0.3], tr: [0, -0.3] }],
        [0.42, { p: [0, -0.12, 0], pr: [-0.05, 0, 0], s: [-0.20, 0, 0], h: [-0.35, 0, 0], ...arms([0.52, 0.62, 0.15], [-0.52, 0.62, 0.15]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [0.3, 1.0], wl: [0.3, 1.0], g: [-1, -1], fl: [-0.24, 0, 0.10], fr: [0.24, 0, -0.10], tl: [0, 0.3], tr: [0, -0.3] }],
        [1, { p: [0, 0.10, -0.03], pr: [-0.16, 0, 0], s: [-0.42, 0, 0], h: [-0.50, 0, 0], ...arms([0.16, 1.0, 0], [-0.16, 1.0, 0]), er: [1, 0, 0.2], el: [-1, 0, 0.2], wr: [0, 1.3], wl: [0, 1.3], g: [-1, -1], fl: [-0.18, 0.09, 0.08], tl: [1.0, 0.1], fr: [0.18, 0.09, -0.08], tr: [1.0, -0.1] }]],
      act: [[0.07, { ...lunge, p: [0, -0.36, 0.34], pr: [0.55, 0.1, 0], s: [0.48, 0.1, 0], h: [0.05, 0, 0], ...arms([-0.05, -0.14, 1.0], [0.05, -0.14, 1.0]), er: [1, -0.3, 0], el: [-1, -0.3, 0], wr: [-1, 1.3], wl: [-1, 1.3], g: [-1, -1] }],
        [0.35, { ...lunge, p: [0, -0.42, 0.36], pr: [0.62, 0.1, 0], s: [0.55, 0.1, 0], h: [-0.05, 0, 0], ...arms([0.12, -0.42, 0.85], [-0.12, -0.42, 0.85]), er: [1, -0.3, 0], el: [-1, -0.3, 0], wr: [-1, 1.2], wl: [-1, 1.2], g: [-1, -1] }]],
      arms: true, long: 1.3,
    },
    { // INFERNO DRAGON: one low circle with the hand on the floor, then both arms open to the sky like jaws, and bite forward
      wind: [[0.20, { p: [0, -0.50, 0], pr: [0.45, -0.3, 0], s: [0.30, -0.3, 0], ...arms([0.62, -0.72, 0.20], [-0.50, 0.10, -0.35]), wr: [-1, 0.6], g: [-0.8, 0.8], ar: 1, al: 1, fr: [0.28, 0.02, -0.22], tr: [0.5, -0.4], fl: [-0.26, 0.04, 0.26], tl: [0.3, 0.2], kl: 0.3, kr: 0.3 }],
        [0.56, { p: [0, -0.54, 0], pr: [0.48, 0.2, 0], s: [0.30, 0.3, 0], ...arms([0.70, -0.66, 0.35], [-0.60, 0.15, -0.30]), wr: [-1, 0.6], g: [-0.8, 0.8], ar: 1, al: 1, fr: [0.28, 0.02, -0.22], tr: [0.5, -0.4], fl: [-0.26, 0.04, 0.26], tl: [0.3, 0.2], kl: 0.3, kr: 0.3 }],
        [0.66, { ...horse, p: [0, -0.50, 0], pr: [0.40, 0, 0], s: [0.35, 0, 0], h: [0.1, 0, 0], ...arms([0.25, -0.40, 0.05], [-0.25, -0.40, 0.05]), er: [1, 0, -0.8], el: [-1, 0, -0.8], g: [0.6, 0.6], ar: 0, al: 0 }],
        [0.82, { ...horse, p: [0, -0.10, 0], pr: [-0.22, 0, 0], s: [-0.38, 0, 0], h: [-0.50, 0, 0], ...arms([0.10, 0.98, 0.10], [-0.08, 0.62, 0.72]), er: [1, 0, 0.2], el: [-1, -0.4, 0], wr: [-1.2, 0.5], wl: [1.4, 0.6], g: [-0.4, -0.4], ar: 0, al: 0 }],
        [1, { ...horse, p: [0, -0.06, -0.04], pr: [-0.30, 0, 0], s: [-0.46, 0, 0], h: [-0.60, 0, 0], ...arms([0.12, 0.98, -0.18], [-0.10, 0.42, 0.88]), er: [1, 0, 0.2], el: [-1, -0.4, 0], wr: [-1.2, 0.8], wl: [1.4, 0.8], g: [-0.6, -0.6], ar: 0, al: 0 }]],
      act: [[0.06, { ...lunge, p: [0, -0.34, 0.36], pr: [0.42, 0.25, 0], s: [0.30, 0.30, 0], h: [0, 0, 0], ...arms([-0.12, 0.12, 1.0], [0.05, -0.10, 0.96]), er: [1, 0, 0], el: [-1, -0.4, 0], wr: [-1.4, 0.2], wl: [1.4, 0.2], g: [-0.2, -0.2] }],
        [0.40, { ...lunge, p: [0, -0.32, 0.36], pr: [0.30, 0.55, 0], s: [0.12, 0.65, 0], h: [0, 0, 0], ...arms([-0.18, 0.14, 1.02], [-0.45, -0.10, -0.60]), er: [1, -0.2, 0], el: [-0.5, 0, -1], wr: [-1.4, 0.6], g: [-0.9, 1] }]],
      turnWind: 1, span: [0.16, 0.58], arms: true, long: 1.25,
    },
    { // PHOENIX VOLLEY: a fan thrown with a sweep of the whole body
      wind: [[0.72, { p: [0.04, -0.34, -0.12], pr: [0.10, -1.20, 0.05], s: [0.05, -0.80, 0], ...arms([0.55, -0.10, -0.60], [0.45, -0.10, -0.10]), er: [0.8, 0, -0.6], wr: [-1, -0.5], wl: [-1, -0.5], g: [-0.6, -0.6], fl: [-0.12, 0, 0.40], fr: [0.18, 0, -0.34], tr: [0, -1] }],
        [1, { ...lunge, p: [0, -0.32, 0.12], pr: [0.18, -0.10, 0], s: [0.08, -0.25, 0], ...arms([0.62, 0.06, 0.65], [0.20, 0.02, 0.70]), er: [0.8, -0.2, 0], wr: [-1.3, 0.3], wl: [-1, -0.3], g: [-0.9, -0.6] }]],
      act: [[0.05, { ...lunge, p: [-0.02, -0.32, 0.26], pr: [0.20, 0.55, 0], s: [0.08, 0.70, 0], ...arms([-0.20, 0.10, 1.0], [-0.62, 0.10, 0.10]), er: [0.9, -0.2, 0.2], wr: [-1.4, 0.5], g: [-1, -0.6] }],
        [0.18, { ...lunge, p: [-0.04, -0.28, 0.26], pr: [0.10, 1.00, -0.05], s: [0, 1.05, 0.05], ...arms([-0.88, 0.24, 0.25], [-0.55, 0.20, -0.65]), er: [0.6, -0.2, 0.8], wr: [-1.4, -0.4], g: [-0.9, -0.6] }]],
      arms: true,
    },
    { // COMET DIVE: leap, a tuck, then fist first; he lands on one knee and one fist
      wind: [[1, { ...horse, p: [0, -0.58, 0.04], pr: [0.55, 0, 0], s: [0.30, 0, 0], h: [-0.2, 0, 0], ...arms([0.30, -0.60, -0.50], [-0.30, -0.60, -0.50]), g: [1, 1] }]],
      act: [[0.09, { p: [0, 0, 0], pr: [-0.05, 0, 0], s: [-0.18, 0.2, 0], h: [-0.3, 0, 0], ...arms([0.05, 0.98, 0.15], [-0.30, -0.70, -0.20]), er: [0.8, 0, 0.3], g: [1, 1], ar: 1, al: 1, fr: [0.10, 0, -0.12], tr: [1.2, 0], fl: [-0.12, 0.50, 0.24], tl: [0.7, 0] }],
        [0.20, { p: [0, 0, 0], pr: [0.30, 0, 0], s: [0.60, 0, 0], h: [0.3, 0, 0], ...arms([0.10, -0.45, 0.42], [-0.10, -0.45, 0.42]), g: [1, 1], ar: 1, al: 1, fr: [0.10, 0.62, 0.28], tr: [0.7, 0], fl: [-0.10, 0.62, 0.28], tl: [0.7, 0] }],
        [0.42, { p: [0, 0, 0], pr: [0.10, -0.6, 0], s: [-0.10, -0.6, 0], h: [0.35, 0, 0], ...arms([0.35, 0.50, -0.65], [-0.05, -0.15, 0.80]), er: [0.6, 0.4, -0.6], g: [1, 0.3], ar: 1, al: 1, fr: [0.14, 0.45, -0.35], tr: [0.9, 0], fl: [-0.14, 0.62, 0.20], tl: [0.6, 0] }]],
      next: [[0.05, { p: [0, 0, 0], pr: [0.90, 0.45, 0], s: [0.20, 0.65, 0], h: [0.10, 0, 0], ...arms([-0.12, -0.72, 0.72], [-0.45, 0.55, -0.45]), er: [1, 0, 0], el: [-0.6, 0, -0.8], wr: [-1.4, 0], g: [1, 1], ar: 1, al: 1, fr: [0.10, 0.35, -0.72], tr: [1.1, 0], fl: [-0.12, 0.75, -0.10], tl: [0.9, 0] }]],
      end: [[0.035, { ...horse, p: [0, -0.62, 0.12], pr: [0.80, 0.10, 0], s: [0.45, 0.2, 0], h: [0.10, 0, 0], ...arms([-0.02, -0.92, 0.42], [-0.70, 0.35, -0.50]), er: [1, 0, -0.2], el: [-0.3, -0.2, -1], g: [1, 1], fl: [-0.30, 0, 0.34], fr: [0.26, 0.04, -0.42], tr: [0.9, -0.3] }],
        [0.24, { ...horse, p: [0, -0.60, 0.10], pr: [0.70, 0.10, 0], s: [0.38, 0.2, 0], h: [-0.25, 0, 0], ...arms([-0.02, -0.92, 0.42], [-0.70, 0.25, -0.50]), er: [1, 0, -0.2], el: [-0.3, -0.2, -1], g: [1, 1], fl: [-0.30, 0, 0.34], fr: [0.26, 0.04, -0.42], tr: [0.9, -0.3] }]],
      flip: 1, from: 0.12, spin: 0.26,
    },
    { // METEOR RAIN: both hands to the sky, he takes hold of the stars and pulls them down
      wind: [[0.35, { p: [0, -0.42, 0], pr: [0.32, 0, 0], s: [0.28, 0, 0], h: [0, 0, 0], ...arms([0.55, -0.60, 0.15], [-0.55, -0.60, 0.15]), wr: [0.8, 0.4], wl: [0.8, 0.4], g: [-1, -1] }],
        [1, { p: [0, 0.08, -0.04], pr: [-0.18, 0, 0], s: [-0.44, 0, 0], h: [-0.55, 0, 0], ...arms([0.36, 0.95, 0.02], [-0.36, 0.95, 0.02]), er: [1, -0.2, 0.2], el: [-1, -0.2, 0.2], wr: [0, 1.2], wl: [0, 1.2], g: [-1, -1], fl: [-0.18, 0.08, 0.10], tl: [1.0, 0.1], fr: [0.18, 0.08, -0.10], tr: [1.0, -0.2] }]],
      act: [[0.10, { p: [0, -0.10, 0.02], pr: [0.02, 0, 0], s: [-0.16, 0, 0], h: [-0.30, 0, 0], ...arms([0.40, 0.62, 0.42], [-0.40, 0.62, 0.42]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [0.6, 0], wl: [0.6, 0], g: [1, 1], fl: [-0.22, 0.02, 0.20], fr: [0.22, 0.03, -0.22] }],
        [0.70, { ...horse, p: [0, -0.52, 0.06], pr: [0.45, 0, 0], s: [0.34, 0, 0], h: [-0.25, 0, 0], ...arms([0.42, -0.50, 0.52], [-0.42, -0.50, 0.52]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [0.6, 0], wl: [0.6, 0], g: [1, 1] }]],
      arms: true, long: 1.25,
    },
    { // DRAGON BREATH: a deep breath far back, then the head and the chest go forward, the hands shape the flame
      wind: [[0.70, { p: [0, 0.02, -0.16], pr: [-0.22, 0, 0], s: [-0.46, 0, 0], h: [-0.45, 0, 0], ...arms([0.62, -0.15, -0.45], [-0.62, -0.15, -0.45]), er: [0.5, 0, -1], el: [-0.5, 0, -1], g: [1, 1], fl: [-0.14, 0.04, 0.34], tl: [0.5, 0], fr: [0.18, 0.03, -0.30], tr: [0.6, -0.4] }],
        [1, { p: [0, -0.04, -0.10], pr: [-0.16, 0, 0], s: [-0.40, 0, 0], h: [-0.25, 0, 0], ...arms([0.24, 0.18, 0.30], [-0.24, 0.18, 0.30]), er: [1, -0.2, -0.4], el: [-1, -0.2, -0.4], g: [-0.4, -0.4], fl: [-0.14, 0.02, 0.38], fr: [0.18, 0.03, -0.34], tr: [0.6, -0.4] }]],
      act: [[0.06, { ...lunge, p: [0, -0.30, 0.30], pr: [0.42, 0, 0], s: [0.28, 0, 0], h: [-0.50, 0, 0], ...arms([0.16, 0.20, 0.50], [-0.16, 0.20, 0.50]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [-0.8, 0.6], wl: [-0.8, 0.6], g: [-0.6, -0.6] }],
        [1.0, { ...lunge, p: [0, -0.38, 0.36], pr: [0.50, 0.12, 0], s: [0.32, 0.10, 0], h: [-0.60, 0, 0], ...arms([0.30, 0.10, 0.62], [-0.30, 0.10, 0.62]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [-1.0, 0.8], wl: [-1.0, 0.8], g: [-0.9, -0.9] }]],
      arms: true,
    },
  ],
  tide: [
    { // ICE WALL: scoops from the floor and pulls the wall up hand over hand
      wind: [[1, { ...horse, p: [0, -0.54, 0.06], pr: [0.55, 0, 0], s: [0.38, 0, 0], h: [-0.10, 0, 0], ...arms([0.10, -0.80, 0.52], [-0.10, -0.80, 0.52]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [1.3, 0.2], wl: [1.3, 0.2], g: [-0.8, -0.8] }]],
      act: [[0.13, { p: [0, 0.03, 0], pr: [-0.18, 0, 0], s: [-0.34, 0, 0], h: [-0.05, 0, 0], ...arms([0.10, 0.86, 0.50], [-0.10, 0.86, 0.50]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [1.0, 0.8], wl: [1.0, 0.8], g: [-1, -1], fl: [-0.16, 0.05, 0.24], tl: [0.7, 0], fr: [0.18, 0.06, -0.22], tr: [0.8, -0.4] }],
        [0.32, { ...lunge, p: [0, -0.20, 0.12], pr: [0.05, 0, 0], s: [-0.02, 0, 0], ...arms([0.10, 0.22, 0.94], [-0.10, 0.22, 0.94]), er: [1, -0.6, 0], el: [-1, -0.6, 0], wr: [-0.4, 1.4], wl: [-0.4, 1.4], g: [-1, -1] }]],
      arms: true,
    },
    { // FROST POOL: hands circle up, both palms press the cold into the floor
      wind: [[0.4, { p: [0, -0.10, -0.06], pr: [0, -0.4, 0], s: [-0.05, -0.3, 0], ...arms([0.70, 0.20, 0.10], [-0.60, 0.20, 0.30]), wr: [-0.6, 0.6], wl: [-0.6, 0.6], g: [-0.8, -0.8] }],
        [1, { p: [0, 0.06, -0.04], pr: [-0.12, 0, 0], s: [-0.28, 0, 0], h: [0.05, 0, 0], ...arms([0.16, 0.90, 0.10], [-0.16, 0.90, 0.10]), er: [1, 0, 0], el: [-1, 0, 0], wr: [-0.4, 1.1], wl: [-0.4, 1.1], g: [-1, -1], fl: [-0.14, 0.08, 0.16], tl: [0.9, 0], fr: [0.16, 0.08, -0.14], tr: [0.9, -0.3] }]],
      act: [[0.08, { ...horse, p: [0, -0.58, 0.14], pr: [0.62, 0, 0], s: [0.42, 0, 0], h: [0, 0, 0], ...arms([0.06, -0.62, 0.74], [-0.06, -0.62, 0.74]), er: [1, 0.1, 0], el: [-1, 0.1, 0], wr: [-1.5, 1.3], wl: [-1.5, 1.3], g: [-1, -1] }],
        [0.34, { ...horse, p: [0, -0.62, 0.12], pr: [0.66, 0, 0], s: [0.42, 0, 0], h: [-0.10, 0, 0], ...arms([0.46, -0.62, 0.55], [-0.46, -0.62, 0.55]), er: [1, 0.1, 0], el: [-1, 0.1, 0], wr: [-1.5, 1.3], wl: [-1.5, 1.3], g: [-1, -1] }]],
      arms: true, long: 1.2,
    },
    { // KRAKEN: gathers the sea with two wide arms, then drags it in
      wind: [[0.22, { ...horse, p: [0, -0.38, 0], pr: [0.30, 0, 0], s: [0.28, 0, 0], h: [0, 0, 0], ...arms([0.62, -0.60, 0.20], [-0.62, -0.60, 0.20]), wr: [0.9, 0.4], wl: [0.9, 0.4], g: [-0.8, -0.8] }],
        [0.62, { p: [0, -0.06, 0], pr: [-0.06, 0, 0], s: [-0.24, 0, 0], h: [-0.10, 0, 0], ...arms([0.90, 0.30, 0], [-0.90, 0.30, 0]), er: [0.4, -1, -0.3], el: [-0.4, -1, -0.3], wr: [0.2, 0.9], wl: [0.2, 0.9], g: [-1, -1], fl: [-0.18, 0.04, 0.10], tl: [0.5, 0.1], fr: [0.18, 0.04, -0.10], tr: [0.5, -0.2] }],
        [1, { p: [0, 0.12, 0], pr: [-0.16, 0, 0], s: [-0.38, 0, 0], h: [-0.15, 0, 0], ...arms([0.52, 0.86, 0.05], [-0.52, 0.86, 0.05]), er: [0.8, -0.4, -0.3], el: [-0.8, -0.4, -0.3], wr: [-0.2, 1.1], wl: [-0.2, 1.1], g: [-1, -1], fl: [-0.12, 0.12, 0.06], tl: [1.1, 0], fr: [0.12, 0.12, -0.08], tr: [1.1, 0] }]],
      act: [[0.10, { ...lunge, p: [0, -0.28, 0.24], pr: [0.30, 0, 0], s: [0.20, 0, 0], ...arms([0.20, 0.10, 0.98], [-0.20, 0.10, 0.98]), er: [1, -0.2, 0], el: [-1, -0.2, 0], wr: [-1.3, 0.8], wl: [-1.3, 0.8], g: [-1, -1] }],
        [0.42, { ...horse, p: [0, -0.40, -0.16], pr: [-0.10, 0, 0], s: [0.05, 0, 0], h: [0.10, 0, 0], ...arms([0.34, -0.12, 0.18], [-0.34, -0.12, 0.18]), er: [1, -0.1, -0.7], el: [-1, -0.1, -0.7], wr: [0.6, -0.3], wl: [0.6, -0.3], g: [0.7, 0.7] }]],
      arms: true, long: 1.15,
    },
    { // SEA DRAGON: a long spiral of both arms from the floor to the sky, one slow turn, one hand ends high
      wind: [[0.18, { ...horse, p: [0.10, -0.46, 0], pr: [0.20, -0.6, 0.08], s: [0.15, -0.5, 0], ...arms([0.55, -0.62, -0.10], [0.30, -0.55, 0.40]), wr: [-1, 0.5], wl: [-1, 0.5], g: [-0.8, -0.8] }],
        [0.42, { p: [-0.06, -0.34, 0], pr: [0.10, 0.4, -0.05], s: [0.05, 0.5, 0], ...arms([-0.15, -0.20, 0.90], [-0.85, 0.05, 0.10]), wr: [-1.2, 0.5], wl: [-1, 0.6], g: [-0.8, -0.8], ar: 1, al: 1, fr: [0.20, 0.04, -0.20], tr: [0.6, -0.2], fl: [-0.18, 0.12, 0.18], tl: [0.6, 0] }],
        [0.70, { p: [0, -0.10, 0], pr: [0, 0.1, 0.05], s: [-0.10, 0.2, 0.05], h: [-0.1, 0, 0], ...arms([0.75, 0.55, 0.20], [-0.60, -0.40, 0.35]), wr: [-0.6, 0.8], wl: [-1, 0.6], g: [-0.9, -0.9], ar: 1, al: 1, fr: [0.08, 0.05, -0.05], tr: [0.9, 0], fl: [-0.12, 0.36, 0.20], tl: [0.8, 0] }],
        [1, { p: [0, 0.09, 0], pr: [-0.06, -0.35, 0], s: [-0.22, -0.2, 0.08], h: [-0.38, 0, 0], ...arms([0.08, 1.0, 0.02], [-0.40, -0.62, 0.30]), er: [0.9, 0, 0], el: [-1, -0.3, 0], wr: [0, 1.0], wl: [-1.4, 0.9], g: [-1, -1], ar: 0, al: 1, fr: [0.04, 0.09, 0], tr: [1.0, -0.2], fl: [-0.10, 0.55, 0.26], tl: [0.9, 0] }]],
      act: [[0.10, { ...lunge, p: [0, -0.34, 0.30], pr: [0.20, 0.45, 0], s: [0.10, 0.70, 0.05], h: [0, 0, 0], ...arms([-0.10, 0.16, 1.02], [-0.62, 0.30, -0.60]), er: [0.9, -0.3, 0], el: [-0.4, -0.5, -0.8], wr: [-1.4, 0.5], g: [-0.9, -0.8], ar: 0, al: 0 }],
        [0.42, { ...lunge, p: [0, -0.36, 0.32], pr: [0.16, 0.60, 0], s: [0.06, 0.80, 0.05], h: [0, 0, 0], ...arms([-0.16, 0.20, 1.02], [-0.60, 0.45, -0.55]), er: [0.9, -0.3, 0], el: [-0.4, -0.5, -0.8], wr: [-1.4, -0.3], g: [-0.7, -0.8], ar: 0, al: 0 }]],
      turnWind: 1, span: [0.18, 0.92], arms: true, long: 1.2,
    },
    { // ICE LANCES: three palm stabs, right, left, right, one each 0.1 s
      wind: [[0.65, { p: [0, -0.28, -0.08], pr: [0.05, -0.5, 0], s: [0.05, -0.3, 0], ...arms([0.12, -0.12, 0.02], [-0.12, -0.10, 0.10]), er: [1, -0.2, -0.8], el: [-1, -0.2, -0.8], wr: [-0.4, 0.4], wl: [-0.4, 0.4], g: [-0.8, -0.8], fl: [-0.12, 0, 0.42], fr: [0.18, 0, -0.32], tr: [0, -0.8] }],
        [1, { ...lunge, p: [0, -0.30, 0.18], pr: [0.18, 0.40, 0], s: [0.08, 0.55, 0], ...arms([-0.14, 0.06, 1.0], [-0.14, -0.12, 0.02]), er: [1, -0.3, 0], el: [-1, -0.2, -0.8], wr: [-1.4, 0], g: [-0.8, -0.8] }]],
      act: [[0.045, { ...lunge, p: [0, -0.31, 0.20], pr: [0.18, 0.45, 0], s: [0.08, 0.60, 0], ...arms([-0.14, 0.06, 1.04], [-0.14, -0.12, 0]), er: [1, -0.3, 0], el: [-1, -0.2, -0.8], wr: [-1.4, 0], g: [-0.8, -0.8] }],
        [0.10, { ...lunge, p: [0, -0.33, 0.24], pr: [0.18, -0.40, 0], s: [0.08, -0.55, 0], ...arms([0.14, -0.12, 0], [0.14, 0.08, 1.04]), er: [1, -0.2, -0.8], el: [-1, -0.3, 0], wl: [-1.4, 0], g: [-0.8, -0.8] }],
        [0.145, { ...lunge, p: [0, -0.33, 0.24], pr: [0.18, -0.45, 0], s: [0.08, -0.60, 0], ...arms([0.14, -0.12, -0.02], [0.14, 0.08, 1.04]), er: [1, -0.2, -0.8], el: [-1, -0.3, 0], wl: [-1.4, 0], g: [-0.8, -0.8] }],
        [0.20, { ...lunge, p: [0, -0.36, 0.30], pr: [0.22, 0.60, 0], s: [0.10, 0.80, 0], ...arms([-0.20, 0.04, 1.04], [-0.55, 0.05, -0.60]), er: [1, -0.3, 0], el: [-0.5, -0.2, -0.8], wr: [-1.4, 0], g: [-0.8, -0.8] }]],
    },
    { // TIDAL WAVE: pulls from the back hip, then a long deep push
      wind: [[0.50, { p: [0.04, -0.34, -0.20], pr: [0.05, -0.90, 0], s: [0.05, -0.45, 0], ...arms([0.12, -0.30, -0.10], [0.42, -0.25, 0]), er: [0.9, 0, -0.8], el: [-0.4, -1, 0.2], wr: [-0.4, 0.8], wl: [-0.8, 0.8], g: [-0.9, -0.9], fl: [-0.12, 0, 0.36], tl: [-0.25, 0], fr: [0.18, 0, -0.36], tr: [0, -1] }],
        [0.86, { p: [0.04, -0.48, -0.24], pr: [0.10, -1.05, 0], s: [0.12, -0.55, 0], ...arms([0.16, -0.48, -0.22], [0.46, -0.42, -0.10]), er: [0.9, 0, -0.8], el: [-0.4, -1, 0.2], wr: [-0.4, 0.9], wl: [-0.8, 0.9], g: [-1, -1], fl: [-0.12, 0, 0.36], tl: [-0.35, 0], fr: [0.18, 0, -0.36], tr: [0, -1] }],
        [1, { ...lunge, p: [0, -0.42, 0.10], pr: [0.25, -0.2, 0], s: [0.15, -0.1, 0], ...arms([-0.05, -0.25, 0.60], [0.10, -0.25, 0.55]), er: [1, -0.4, -0.2], el: [-1, -0.4, -0.2], wr: [-0.3, 1.2], wl: [-0.3, 1.2], g: [-1, -1] }]],
      act: [[0.05, { ...lunge, p: [0, -0.40, 0.36], pr: [0.34, 0.05, 0], s: [0.18, 0.05, 0], ...arms([-0.12, 0.02, 1.0], [0.12, 0.02, 1.0]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [-0.3, 1.4], wl: [-0.3, 1.4], g: [-1, -1] }],
        [0.32, { ...lunge, p: [0, -0.46, 0.44], pr: [0.44, 0.05, 0], s: [0.22, 0.05, 0], h: [0, 0, 0], ...arms([-0.02, 0.18, 1.0], [0.02, 0.18, 1.0]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [-0.3, 1.5], wl: [-0.3, 1.5], g: [-1, -1], fl: [-0.12, 0, 0.62], fr: [0.20, 0.04, -0.58] }]],
      arms: true,
    },
    { // GEYSERS: from the floor to the sky, three pulls, each one higher
      wind: [[1, { ...horse, p: [0, -0.44, 0.04], pr: [0.36, 0, 0], s: [0.26, 0, 0], h: [-0.05, 0, 0], ...arms([0.22, -0.56, 0.56], [-0.22, -0.56, 0.56]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [1.3, 0.2], wl: [1.3, 0.2], g: [-0.8, -0.8] }]],
      act: [[0.06, { p: [0, -0.10, 0], pr: [-0.14, 0, 0], s: [-0.32, 0, 0], h: [-0.10, 0, 0], ...arms([0.20, 0.55, 0.46], [-0.20, 0.55, 0.46]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [1.0, 0.8], wl: [1.0, 0.8], g: [-1, -1], fl: [-0.18, 0.04, 0.22], tl: [0.6, 0], fr: [0.18, 0.05, -0.22], tr: [0.7, -0.3] }]],
      next: [[0.07, { p: [0, -0.08, 0], pr: [-0.14, 0, 0], s: [-0.32, 0, 0], h: [-0.10, 0, 0], ...arms([0.20, 0.60, 0.46], [-0.20, 0.60, 0.46]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [1.0, 0.8], wl: [1.0, 0.8], g: [-1, -1], fl: [-0.18, 0.04, 0.22], tl: [0.6, 0], fr: [0.18, 0.05, -0.22], tr: [0.7, -0.3] }], [0.23, { ...horse, p: [0, -0.44, 0.04], pr: [0.36, 0, 0], s: [0.26, 0, 0], h: [-0.05, 0, 0], ...arms([0.22, -0.56, 0.56], [-0.22, -0.56, 0.56]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [1.3, 0.2], wl: [1.3, 0.2], g: [-0.8, -0.8] }], [0.33, { p: [0, -0.02, 0], pr: [-0.14, 0, 0], s: [-0.32, 0, 0], h: [-0.10, 0, 0], ...arms([0.26, 0.74, 0.46], [-0.26, 0.74, 0.46]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [1.0, 0.8], wl: [1.0, 0.8], g: [-1, -1], fl: [-0.18, 0.04, 0.22], tl: [0.6, 0], fr: [0.18, 0.05, -0.22], tr: [0.7, -0.3] }], [0.53, { ...horse, p: [0, -0.44, 0.04], pr: [0.36, 0, 0], s: [0.26, 0, 0], h: [-0.05, 0, 0], ...arms([0.22, -0.56, 0.56], [-0.22, -0.56, 0.56]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [1.3, 0.2], wl: [1.3, 0.2], g: [-0.8, -0.8] }], [0.65, { p: [0, 0.08, 0], pr: [-0.14, 0, 0], s: [-0.32, 0, 0], h: [-0.10, 0, 0], ...arms([0.36, 0.96, 0.46], [-0.36, 0.96, 0.46]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [1.0, 0.8], wl: [1.0, 0.8], g: [-1, -1], fl: [-0.18, 0.04, 0.22], tl: [0.6, 0], fr: [0.18, 0.05, -0.22], tr: [0.7, -0.3] }]],
      arms: true, long: 1.15,
    },
    { // WATER CUTTER: the jet comes out of two fingers, the other hand holds the arm
      wind: [[0.65, { p: [0.04, -0.30, -0.14], pr: [0.06, -0.80, 0], s: [0.06, -0.45, 0], ...arms([0.20, -0.05, -0.30], [0.30, 0.02, 0.35]), er: [0.8, 0, -0.8], el: [-0.5, -0.8, 0.2], wr: [-0.3, 0.4], g: [-0.8, -0.8], fl: [-0.12, 0, 0.40], fr: [0.18, 0, -0.34] }],
        [1, { ...lunge, p: [0, -0.30, 0.10], pr: [0.14, 0.10, 0], s: [0.06, 0.20, 0], ...arms([-0.02, 0.06, 0.70], [0.05, 0.02, 0.45]), er: [1, -0.3, 0], el: [-0.8, -0.6, 0], wr: [-1.2, 0], g: [-0.7, 0.4] }]],
      act: [[0.05, { ...lunge, p: [0, -0.32, 0.26], pr: [0.18, 0.40, 0], s: [0.06, 0.55, 0], h: [0, 0, 0], ...arms([-0.12, 0.10, 1.04], [-0.05, 0.02, 0.62]), er: [1, -0.3, 0], el: [-0.8, -0.6, 0], wr: [-1.4, 0], g: [-0.7, 0.6] }],
        [0.90, { ...lunge, p: [0, -0.36, 0.20], pr: [0.10, 0.52, 0], s: [-0.02, 0.62, 0], h: [0, 0, 0], ...arms([-0.12, 0.14, 1.04], [-0.05, 0.05, 0.62]), er: [1, -0.3, 0], el: [-0.8, -0.6, 0], wr: [-1.4, 0], g: [-0.7, 0.6] }]],
    },
  ],
  gale: [
    { // AIR CANNON: he presses the air between his palms, then both palms fire it
      wind: [[1, { p: [0.04, -0.32, -0.14], pr: [0.10, -0.75, 0], s: [0.06, -0.50, 0], ...arms([0.28, -0.12, -0.12], [0.42, 0.06, 0.12]), er: [0.8, 0, -0.8], el: [-0.4, -0.9, 0.2], wr: [-0.4, 0.8], wl: [-0.4, 0.8], g: [-0.9, -0.9], fl: [-0.12, 0, 0.38], fr: [0.20, 0.03, -0.34], tr: [0.5, -0.6] }]],
      act: [[0.04, { ...lunge, p: [0, -0.30, 0.32], pr: [0.26, 0.05, 0], s: [0.10, 0.05, 0], h: [0, 0, 0], ...arms([-0.08, 0.08, 1.02], [0.08, 0.08, 1.02]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [-0.3, 1.4], wl: [-0.3, 1.4], g: [-1, -1] }],
        [0.22, { ...lunge, p: [0, -0.24, 0.06], pr: [-0.06, 0, 0], s: [-0.20, 0, 0], h: [0, 0, 0], ...arms([0.20, 0.35, 0.85], [-0.20, 0.35, 0.85]), er: [1, -0.5, 0], el: [-1, -0.5, 0], wr: [-0.2, 1.3], wl: [-0.2, 1.3], g: [-1, -1] }]],
      arms: true,
    },
    { // TORNADO: a low full turn winds it, one long arm throws it up
      wind: [[0.35, { p: [0, -0.36, 0], pr: [0.20, -0.5, 0], s: [0.1, -0.6, 0], ...arms([0.80, -0.30, -0.20], [-0.30, -0.20, 0.55]), g: [-0.9, -0.9], ar: 1, al: 1, fr: [0.20, 0.03, -0.20], tr: [0.5, 0], fl: [-0.20, 0.10, 0.20], tl: [0.6, 0] }],
        [1, { p: [0.04, -0.40, -0.08], pr: [0.20, -0.9, 0], s: [0.15, -0.7, 0], ...arms([0.60, -0.55, -0.35], [0.20, -0.30, 0.45]), wr: [-0.8, 0.4], g: [-0.9, -0.9], fl: [-0.14, 0, 0.30], fr: [0.20, 0.03, -0.32], tr: [0.4, -0.8] }]],
      act: [[0.09, { p: [0, 0.05, 0.16], pr: [-0.12, 0.45, 0], s: [-0.20, 0.55, 0], h: [-0.10, 0, 0], ...arms([-0.02, 0.62, 0.80], [-0.68, 0.10, -0.48]), er: [0.8, -0.6, 0.1], wr: [-0.2, 1.2], wl: [0, -0.6], g: [-1, -0.8], fl: [-0.12, 0.05, 0.38], tl: [0.6, 0], fr: [0.16, 0.10, -0.40], tr: [1.0, -0.3] }],
        [0.34, { p: [0, 0.08, 0.14], pr: [-0.16, 0.70, 0], s: [-0.26, 0.70, 0], h: [-0.15, 0, 0], ...arms([-0.10, 0.92, 0.42], [-0.70, 0.20, -0.45]), er: [0.8, -0.4, 0.2], wr: [0.2, 1.2], wl: [0, -0.6], g: [-1, -0.8], fl: [-0.12, 0.06, 0.36], tl: [0.7, 0], fr: [0.16, 0.12, -0.38], tr: [1.0, -0.3] }]],
      turnWind: 1,
    },
    { // TORNADO FIELD: curls up small, then opens while the storm lifts him
      wind: [[0.20, { p: [0, -0.46, 0], pr: [0.40, 0, 0], s: [0.45, 0, 0], h: [0.3, 0, 0], ...arms([-0.30, -0.25, 0.36], [0.30, -0.22, 0.40]), g: [-0.6, -0.6] }],
        [0.60, { ...floating, p: [0, 0.22, 0], pr: [0.10, 0, 0], s: [0.05, 0, 0], h: [0.05, 0, 0], ...arms([0.55, 0.05, 0.40], [-0.55, 0.05, 0.40]), er: [0.6, -1, -0.2], el: [-0.6, -1, -0.2], wr: [0.2, 0.8], wl: [0.2, 0.8], g: [-0.9, -0.9] }],
        [1, { ...floating, p: [0, 0.48, 0], pr: [-0.12, 0, 0], s: [-0.26, 0, 0], h: [-0.20, 0, 0], ...arms([0.80, 0.50, 0], [-0.80, 0.50, 0]), er: [0.3, -1, -0.3], el: [-0.3, -1, -0.3], wr: [0, 1.0], wl: [0, 1.0], g: [-1, -1] }]],
      act: [[0.08, { ...floating, p: [0, 0.60, 0], pr: [-0.24, 0, 0], s: [-0.40, 0, 0], h: [-0.30, 0, 0], ...arms([0.95, 0.25, -0.20], [-0.95, 0.25, -0.20]), er: [0.2, -1, -0.3], el: [-0.2, -1, -0.3], wr: [-0.6, 1.2], wl: [-0.6, 1.2], g: [-1, -1], fr: [0.16, 0, -0.12], fl: [-0.16, 0.12, -0.06] }],
        [0.40, { ...floating, p: [0, 0.50, 0], pr: [-0.12, 0, 0], s: [-0.26, 0, 0], h: [-0.10, 0, 0], ...arms([0.88, 0.40, 0.02], [-0.88, 0.40, 0.02]), er: [0.2, -1, -0.3], el: [-0.2, -1, -0.3], wr: [-0.4, 1.0], wl: [-0.4, 1.0], g: [-1, -1] }]],
      arms: true,
    },
    { // STORM DRAGON: rises on his toes in a slow spin with arms like wings, then points
      wind: [[0.20, { p: [0, -0.44, 0], pr: [0.35, 0, 0], s: [0.40, 0, 0], h: [0.2, 0, 0], ...arms([-0.35, -0.35, 0.30], [0.35, -0.30, 0.34]), g: [-0.5, -0.5], ar: 1, al: 1, fr: [0.12, 0.03, -0.12], tr: [0.6, 0], fl: [-0.12, 0.05, 0.12], tl: [0.6, 0] }],
        [0.55, { p: [0, 0.04, 0], pr: [0, 0, 0], s: [-0.15, 0, 0], h: [-0.1, 0, 0], ...arms([0.92, -0.05, 0], [-0.92, -0.05, 0]), er: [0.2, -1, -0.3], el: [-0.2, -1, -0.3], wr: [-1, 0.4], wl: [-1, 0.4], g: [-1, -1], ar: 1, al: 1, fr: [0.05, 0.06, -0.02], tr: [1.1, 0], fl: [-0.10, 0.36, 0.14], tl: [1.0, 0] }],
        [1, { p: [0, 0.24, 0], pr: [-0.08, 0, 0], s: [-0.30, 0, 0], h: [-0.25, 0, 0], ...arms([0.85, 0.48, -0.12], [-0.85, 0.48, -0.12]), er: [0.2, -1, -0.3], el: [-0.2, -1, -0.3], wr: [-1, 0.2], wl: [-1, 0.2], g: [-1, -1], ar: 1, al: 1, fr: [0.05, 0.02, -0.04], tr: [1.2, 0], fl: [-0.10, 0.46, 0.14], tl: [1.0, 0] }]],
      act: [[0.07, { p: [0, 0.02, 0.18], pr: [0.22, 0.45, 0], s: [0.05, 0.60, 0], h: [0, 0, 0], ...arms([-0.12, 0.10, 1.04], [-0.72, 0.35, -0.55]), er: [0.9, -0.2, 0], el: [-0.4, -0.5, -0.8], wr: [-1.4, 0], wl: [-1, -0.2], g: [-0.2, -0.9], ar: 1, al: 0, fl: [-0.05, 0.06, 0.28], tl: [0.9, 0], fr: [0.10, 0.50, -0.55], tr: [1.2, 0] }],
        [0.42, { p: [0, 0, 0.18], pr: [0.26, 0.50, 0], s: [0.05, 0.65, 0], h: [0, 0, 0], ...arms([-0.14, 0.14, 1.04], [-0.72, 0.45, -0.50]), er: [0.9, -0.2, 0], el: [-0.4, -0.5, -0.8], wr: [-1.4, 0], wl: [-1, -0.2], g: [-0.2, -0.9], ar: 1, al: 0, fl: [-0.05, 0.05, 0.28], tl: [0.8, 0], fr: [0.12, 0.42, -0.60], tr: [1.2, 0] }]],
      turnWind: 1, span: [0.18, 0.94], arms: true,
    },
    { // WIND BLADES: crossed arms slash open
      wind: [[0.70, { p: [0, -0.32, -0.08], pr: [0.22, 0, 0], s: [0.32, 0, 0], h: [-0.1, 0, 0], ...arms([-0.55, 0.12, 0.30], [0.55, -0.02, 0.38]), er: [0.8, 0.2, 0.4], el: [-0.8, 0.2, 0.4], wr: [-0.8, 0], wl: [-0.8, 0], g: [-0.8, -0.8] }],
        [1, { ...lunge, p: [0, -0.28, 0.10], pr: [0.15, 0, 0], s: [0.10, 0, 0], ...arms([-0.10, 0.12, 0.90], [0.10, 0, 0.92]), er: [0.9, 0, 0], el: [-0.9, 0, 0], wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }]],
      act: [[0.045, { ...lunge, p: [0, -0.24, 0.24], pr: [0.05, 0, 0], s: [-0.22, 0, 0], h: [0.05, 0, 0], ...arms([0.80, 0.42, 0.45], [-0.80, -0.30, 0.50]), er: [0.5, -0.5, -0.3], el: [-0.5, 0.3, -0.5], wr: [-1.2, -0.3], wl: [-1.2, -0.3], g: [-1, -1] }],
        [0.18, { ...lunge, p: [0, -0.22, 0.24], pr: [0, 0, 0], s: [-0.34, 0, 0], h: [0.05, 0, 0], ...arms([0.88, 0.45, -0.20], [-0.88, -0.35, -0.10]), er: [0.5, -0.5, -0.3], el: [-0.5, 0.3, -0.5], wr: [-1.2, -0.3], wl: [-1.2, -0.3], g: [-1, -1] }]],
      arms: true,
    },
    { // SKY PIERCER: flat in the air, arms ahead, the whole body turns like a drill
      wind: [[1, { p: [0, -0.46, -0.06], pr: [0.50, -0.4, 0], s: [0.30, -0.4, 0], h: [-0.2, 0, 0], ...arms([0.10, -0.40, -0.10], [0.10, -0.35, 0.10]), g: [-0.5, -0.5], fl: [-0.12, 0, 0.24], fr: [0.16, 0.05, -0.38], tr: [0.9, -0.3] }]],
      act: [[0.05, { p: [0, 0.10, 0], R: [1.42, 0, 0], pr: [0, 0, 0], s: [-0.05, 0, 0], h: [-0.60, 0, 0], ...arms([-0.12, 1.0, 0.05], [0.12, 1.0, 0.05]), er: [1, 0, 0], el: [-1, 0, 0], wr: [0, -0.1], wl: [0, -0.1], g: [-0.7, -0.7], ar: 1, al: 1, fr: [0.06, -0.02, -0.04], tr: [1.3, 0], fl: [-0.06, -0.02, 0.02], tl: [1.3, 0] }],
        [0.28, { p: [0, 0.12, 0], R: [1.36, 0, 0], pr: [0, 0, 0], s: [-0.08, 0, 0], h: [-0.60, 0, 0], ...arms([-0.12, 1.0, 0.05], [0.12, 1.0, 0.05]), er: [1, 0, 0], el: [-1, 0, 0], wr: [0, -0.1], wl: [0, -0.1], g: [-0.7, -0.7], ar: 1, al: 1, fr: [0.06, -0.02, -0.04], tr: [1.3, 0], fl: [-0.06, -0.02, 0.02], tl: [1.3, 0] }]],
      end: [[0.10, { p: [0, -0.34, 0.10], R: [0, 0, 0], pr: [0.25, 0.3, 0], s: [0.05, 0.3, 0], ...arms([-0.05, 0.55, 0.78], [-0.75, 0.10, -0.40]), wr: [-0.6, 0.6], g: [-0.8, -0.8], fl: [-0.18, 0.03, 0.44], tl: [0.4, 0.1], fr: [0.18, 0.04, -0.40], tr: [0.8, -0.3] }]],
      drill: 2, spin: 0.29, arms: true, long: 1.12,
    },
    { // HUNDRED CUTS: a crouch, he is gone, and then hands like blades, left and right, faster than the eye
      wind: [[1, { ...lunge, p: [0, -0.50, -0.04], pr: [0.50, -0.50, 0], s: [0.30, -0.50, 0], h: [-0.35, 0, 0], ...arms([0.35, -0.35, -0.62], [-0.30, -0.20, 0.45]), er: [0.7, 0, -0.8], wr: [-1, 0], wl: [-1, 0], g: [-0.8, -0.8] }]],
      act: [[0.05, { ...lunge, p: [0, -0.28, 0.18], pr: [0.12, 0.40, 0], s: [0.05, 0.50, 0], h: [0, 0, 0], ...arms([-0.30, 0.25, 0.85], [-0.60, -0.10, -0.35]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }]],
      next: [[0.04, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, 0.60, 0], s: [0.05, 0.75, 0], h: [0, 0, 0], ...arms([-0.55, 0.30, 0.75], [-0.70, -0.20, -0.40]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.13, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, -0.60, 0], s: [0.05, -0.75, 0], h: [0, 0, 0], ...arms([0.75, -0.25, -0.30], [0.55, 0.35, 0.75]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.22, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, 0.60, 0], s: [0.05, 0.75, 0], h: [0, 0, 0], ...arms([-0.55, 0.30, 0.75], [-0.70, -0.20, -0.40]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.31, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, -0.60, 0], s: [0.05, -0.75, 0], h: [0, 0, 0], ...arms([0.75, -0.25, -0.30], [0.55, 0.35, 0.75]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.4, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, 0.60, 0], s: [0.05, 0.75, 0], h: [0, 0, 0], ...arms([-0.55, 0.30, 0.75], [-0.70, -0.20, -0.40]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.49, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, -0.60, 0], s: [0.05, -0.75, 0], h: [0, 0, 0], ...arms([0.75, -0.25, -0.30], [0.55, 0.35, 0.75]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.58, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, 0.60, 0], s: [0.05, 0.75, 0], h: [0, 0, 0], ...arms([-0.55, 0.30, 0.75], [-0.70, -0.20, -0.40]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.7, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, -0.60, 0], s: [0.05, -0.75, 0], h: [0, 0, 0], ...arms([0.75, -0.25, -0.30], [0.55, 0.35, 0.75]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.8, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, 0.60, 0], s: [0.05, 0.75, 0], h: [0, 0, 0], ...arms([-0.55, 0.30, 0.75], [-0.70, -0.20, -0.40]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }],
        [0.9, { ...lunge, p: [0, -0.26, 0.20], pr: [0.10, -0.60, 0], s: [0.05, -0.75, 0], h: [0, 0, 0], ...arms([0.75, -0.25, -0.30], [0.55, 0.35, 0.75]), wr: [-1.2, 0], wl: [-1.2, 0], g: [-0.9, -0.9] }]],
      end: [[0.06, { ...lunge, p: [0, -0.24, 0.30], pr: [0.05, 0, 0], s: [-0.25, 0, 0], h: [0.05, 0, 0], ...arms([0.85, 0.40, 0.15], [-0.85, 0.40, 0.15]), er: [0.5, -0.5, -0.3], el: [-0.5, -0.5, -0.3], wr: [-1.2, -0.3], wl: [-1.2, -0.3], g: [-1, -1] }]],
    },
    { // SKY DROP: one arm throws the wind up, he goes after it, turns over at the top and comes down heel first
      wind: [[1, { ...horse, p: [0.04, -0.52, 0], pr: [0.42, -0.50, 0], s: [0.24, -0.40, 0], h: [-0.2, 0, 0], ...arms([0.45, -0.72, 0.10], [-0.30, -0.10, 0.50]), wr: [1.0, 0.4], g: [-0.9, -0.8] }]],
      act: [[0.07, { p: [0, 0.08, 0], pr: [-0.14, 0.40, 0], s: [-0.30, 0.45, 0], h: [-0.40, 0, 0], ...arms([-0.05, 0.98, 0.25], [-0.60, -0.35, -0.30]), er: [0.8, -0.4, 0.2], wr: [0.2, 1.2], g: [-1, -0.8], ar: 1, al: 1, fr: [0.10, 0, -0.14], tr: [1.2, 0], fl: [-0.12, 0.42, 0.24], tl: [0.7, 0] }]],
      next: [[0.07, { p: [0, 0.08, 0], pr: [-0.14, 0.40, 0], s: [-0.30, 0.45, 0], h: [-0.40, 0, 0], ...arms([-0.05, 0.98, 0.25], [-0.60, -0.35, -0.30]), er: [0.8, -0.4, 0.2], wr: [0.2, 1.2], g: [-1, -0.8], ar: 1, al: 1, fr: [0.10, 0, -0.14], tr: [1.2, 0], fl: [-0.12, 0.42, 0.24], tl: [0.7, 0] }],
        [0.30, { p: [0, 0, 0], pr: [0.30, 0, 0], s: [0.55, 0, 0], h: [0.3, 0, 0], ...arms([0.35, -0.35, 0.30], [-0.35, -0.35, 0.30]), g: [-0.8, -0.8], ar: 1, al: 1, fr: [0.10, 0.60, 0.26], tr: [0.7, 0], fl: [-0.10, 0.60, 0.26], tl: [0.7, 0] }],
        [0.52, { p: [0, 0, 0], pr: [-0.30, 0.20, 0], s: [0.10, 0.10, 0], h: [0.35, 0, 0], ...arms([0.80, 0.35, -0.25], [-0.80, 0.35, -0.25]), g: [-0.9, -0.9], ar: 1, al: 1, fr: [0.06, -0.10, 0.34], tr: [-0.2, 0], fl: [-0.12, 0.50, 0.20], tl: [0.9, 0] }]],
      end: [[0.04, { ...horse, p: [0, -0.60, 0.06], pr: [0.55, 0, 0], s: [0.35, 0, 0], h: [-0.10, 0, 0], ...arms([0.80, -0.10, -0.20], [-0.80, -0.10, -0.20]), wr: [-1, 0.8], wl: [-1, 0.8], g: [-1, -1] }]],
      flip: 1, from: 0.16, spin: 0.30,
    },
  ],
  boulder: [
    { // STONE PILLAR: knee up, stomp, then lifts the ground with both arms
      wind: [[0.5, { p: [-0.10, -0.12, -0.04], pr: [-0.10, 0, -0.12], s: [-0.1, 0, -0.05], fl: [-0.30, 0, 0], tl: [0, 0.3], ar: 1, fr: [0.34, 0.78, 0.30], tr: [0, -0.2], kr: 0.5, ...arms([0.55, 0.10, 0.10], [-0.55, 0.10, 0.10]), g: [1, 1] }],
        [1, { ...horse, p: [0, -0.62, 0.10], pr: [0.62, 0, 0], s: [0.42, 0, 0], h: [-0.15, 0, 0], ...arms([0.08, -0.88, 0.42], [-0.08, -0.88, 0.42]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [1.3, 0.2], wl: [1.3, 0.2], g: [-0.3, -0.3], fr: [0.44, 0, 0.22], fl: [-0.42, 0, -0.10] }]],
      act: [[0.10, { ...horse, p: [0, -0.08, 0], pr: [-0.22, 0, 0], s: [-0.36, 0, 0], h: [-0.15, 0, 0], ...arms([0.20, 0.80, 0.52], [-0.20, 0.80, 0.52]), er: [1, -0.4, 0.2], el: [-1, -0.4, 0.2], wr: [1.6, 0.3], wl: [1.6, 0.3], g: [0.5, 0.5], fr: [0.44, 0, 0.22], fl: [-0.42, 0, -0.10] }]],
      arms: true,
    },
    { // WALL OF STONE: both hands slam the ground, then heave
      wind: [[0.40, { p: [0, 0.06, -0.06], pr: [-0.18, 0, 0], s: [-0.38, 0, 0], ...arms([0.20, 0.90, 0], [-0.20, 0.90, 0]), er: [1, 0.2, 0], el: [-1, 0.2, 0], g: [-0.6, -0.6], fl: [-0.34, 0.05, 0.10], tl: [0.6, 0.3], fr: [0.34, 0.05, -0.10], tr: [0.6, -0.3] }],
        [0.72, { ...horse, p: [0, -0.68, 0.16], pr: [0.85, 0, 0], s: [0.50, 0, 0], h: [-0.25, 0, 0], ...arms([0.12, -0.84, 0.50], [-0.12, -0.84, 0.50]), er: [1, 0, 0], el: [-1, 0, 0], wr: [-1.4, 1.2], wl: [-1.4, 1.2], g: [-1, -1] }],
        [1, { ...horse, p: [0, -0.66, 0.10], pr: [0.80, 0, 0], s: [0.45, 0, 0], h: [-0.20, 0, 0], ...arms([0.20, -0.86, 0.44], [-0.20, -0.86, 0.44]), er: [1, 0, -0.2], el: [-1, 0, -0.2], wr: [1.4, 0.1], wl: [1.4, 0.1], g: [0.6, 0.6] }]],
      act: [[0.12, { ...horse, p: [0, -0.14, -0.06], pr: [-0.20, 0, 0], s: [-0.36, 0, 0], h: [0, 0, 0], ...arms([0.42, 0.55, 0.62], [-0.42, 0.55, 0.62]), er: [1, -0.6, 0], el: [-1, -0.6, 0], wr: [1.5, 0.6], wl: [1.5, 0.6], g: [0.7, 0.7] }],
        [0.36, { ...horse, p: [0, -0.24, 0.06], pr: [0.05, 0, 0], s: [-0.10, 0, 0], ...arms([0.30, 0.10, 0.90], [-0.30, 0.10, 0.90]), er: [1, -0.6, 0], el: [-1, -0.6, 0], wr: [0.2, 1.0], wl: [0.2, 1.0], g: [-0.4, -0.4] }]],
      arms: true,
    },
    { // METEOR SLAM: gathers, leaps with the fists over his head, comes down like a mountain
      wind: [[0.35, { ...horse, p: [0, -0.40, 0], pr: [0.35, 0, 0], s: [0.25, 0, 0], ...arms([0.45, -0.60, 0.10], [-0.45, -0.60, 0.10]), g: [1, 1] }],
        [1, { ...horse, p: [0, -0.66, 0.04], pr: [0.62, 0, 0], s: [0.45, 0, 0], h: [-0.20, 0, 0], ...arms([0.34, -0.55, -0.58], [-0.34, -0.55, -0.58]), er: [0.5, 0.4, -1], el: [-0.5, 0.4, -1], g: [1, 1] }]],
      act: [[0.12, { p: [0, 0, 0], pr: [0.05, 0, 0], s: [-0.20, 0, 0], h: [-0.20, 0, 0], ...arms([0.10, 0.95, 0.20], [-0.10, 0.95, 0.20]), er: [1, 0, 0.2], el: [-1, 0, 0.2], g: [1, 1], ar: 1, al: 1, fr: [0.16, 0.05, -0.20], tr: [1.1, 0], fl: [-0.18, 0.45, 0.20], tl: [0.8, 0] }],
        [0.45, { p: [0, 0, 0], pr: [-0.35, 0, 0], s: [-0.52, 0, 0], h: [0.20, 0, 0], ...arms([-0.18, 0.92, -0.34], [0.18, 0.92, -0.34]), er: [1, 0.3, 0.2], el: [-1, 0.3, 0.2], g: [1, 1], ar: 1, al: 1, fr: [0.20, 0.55, -0.35], tr: [0.9, 0], fl: [-0.20, 0.60, -0.28], tl: [0.9, 0] }]],
      end: [[0.05, { ...horse, p: [0, -0.68, 0.14], pr: [0.85, 0, 0], s: [0.60, 0, 0], h: [-0.10, 0, 0], ...arms([-0.12, -0.80, 0.56], [0.12, -0.80, 0.56]), er: [1, 0, 0], el: [-1, 0, 0], g: [1, 1] }]],
      arms: true,
    },
    { // STONE DRAGON: both fists break the ground, then he tears the dragon out of it with an open chest
      wind: [[0.22, { p: [0, 0.05, -0.06], pr: [-0.18, 0, 0], s: [-0.42, 0, 0], h: [-0.1, 0, 0], ...arms([0.05, 0.95, -0.15], [-0.05, 0.95, -0.15]), er: [1, 0.2, 0.2], el: [-1, 0.2, 0.2], g: [1, 1], fl: [-0.40, 0.04, 0.14], tl: [0.5, 0.3], fr: [0.40, 0.04, -0.10], tr: [0.5, -0.4], kl: 0.4, kr: 0.4 }],
        [0.32, { ...horse, p: [0, -0.70, 0.14], pr: [0.88, 0, 0], s: [0.55, 0, 0], h: [-0.10, 0, 0], ...arms([0.16, -0.86, 0.46], [-0.16, -0.86, 0.46]), er: [1, 0, 0], el: [-1, 0, 0], wr: [-0.6, 0], wl: [-0.6, 0], g: [1, 1] }],
        [0.60, { ...horse, p: [0, -0.72, 0.10], pr: [0.80, 0, 0], s: [0.50, 0, 0], h: [-0.30, 0, 0], ...arms([0.24, -0.88, 0.36], [-0.24, -0.88, 0.36]), er: [1, 0, -0.3], el: [-1, 0, -0.3], wr: [1.4, 0], wl: [1.4, 0], g: [1, 1] }],
        [0.84, { ...horse, p: [0, -0.18, -0.04], pr: [-0.15, 0, 0], s: [-0.35, 0, 0], h: [-0.40, 0, 0], ...arms([0.55, 0.45, 0.45], [-0.55, 0.45, 0.45]), er: [1, -0.6, 0], el: [-1, -0.6, 0], wr: [1.6, 0], wl: [1.6, 0], g: [1, 1] }],
        [1, { ...horse, p: [0, -0.12, -0.06], pr: [-0.24, 0, 0], s: [-0.52, 0, 0], h: [-0.50, 0, 0], ...arms([0.78, 0.52, -0.10], [-0.78, 0.52, -0.10]), er: [0.8, -0.9, 0], el: [-0.8, -0.9, 0], wr: [1.6, 0], wl: [1.6, 0], g: [1, 1] }]],
      act: [[0.08, { ...horse, p: [-0.04, -0.40, 0.28], pr: [0.30, 0.55, 0], s: [0.15, 0.75, 0.05], h: [0, 0, 0], ...arms([-0.18, 0.08, 1.02], [-0.60, -0.30, -0.45]), er: [1, 0, 0], el: [-0.8, 0, -0.8], wr: [-1.4, 0], g: [1, 1] }],
        [0.42, { ...horse, p: [-0.04, -0.42, 0.28], pr: [0.30, 0.60, 0], s: [0.15, 0.80, 0.05], h: [0, 0, 0], ...arms([-0.18, 0.10, 1.02], [-0.60, -0.30, -0.45]), er: [1, 0, 0], el: [-0.8, 0, -0.8], wr: [-1.4, 0.8], g: [-0.8, 1] }]],
      arms: true, long: 1.12,
    },
    { // BOULDER TOSS: rips a rock out, swings it over his head, steps and throws
      wind: [[0.38, { ...horse, p: [0, -0.68, 0.10], pr: [0.80, 0, 0], s: [0.45, 0, 0], h: [-0.15, 0, 0], ...arms([0.26, -0.86, 0.42], [-0.26, -0.86, 0.42]), er: [1, 0, -0.2], el: [-1, 0, -0.2], wr: [1.0, 0.2], wl: [1.0, 0.2], g: [-0.5, -0.5] }],
        [0.80, { p: [0, 0.02, -0.12], pr: [-0.24, 0, 0], s: [-0.46, 0, 0], h: [0.10, 0, 0], ...arms([0.22, 0.95, -0.22], [-0.22, 0.95, -0.22]), er: [1, 0.2, 0.2], el: [-1, 0.2, 0.2], wr: [0, 1.2], wl: [0, 1.2], g: [-0.7, -0.7], al: 1, fl: [-0.24, 0.32, 0.30], tl: [0.2, 0.1], fr: [0.32, 0.03, -0.20], tr: [0.5, -0.5], kr: 0.4 }],
        [1, { p: [0, -0.14, 0.12], pr: [0.10, 0, 0], s: [-0.10, 0, 0], h: [0.05, 0, 0], ...arms([0.18, 0.75, 0.60], [-0.18, 0.75, 0.60]), er: [1, 0, 0.2], el: [-1, 0, 0.2], wr: [-0.3, 1.0], wl: [-0.3, 1.0], g: [-0.7, -0.7], al: 0, fl: [-0.30, 0, 0.52], tl: [0, 0.1], fr: [0.32, 0.04, -0.36], tr: [0.8, -0.4] }]],
      act: [[0.045, { ...horse, p: [0, -0.38, 0.34], pr: [0.46, 0, 0], s: [0.36, 0, 0], h: [0, 0, 0], ...arms([0.08, 0.10, 1.0], [-0.08, 0.10, 1.0]), er: [1, 0, 0], el: [-1, 0, 0], wr: [-1.2, 0.3], wl: [-1.2, 0.3], g: [-1, -1], fl: [-0.30, 0, 0.60], fr: [0.34, 0.03, -0.50], tr: [0.8, -0.4] }],
        [0.24, { ...horse, p: [0, -0.46, 0.36], pr: [0.60, 0, 0], s: [0.44, 0, 0], h: [-0.1, 0, 0], ...arms([0.12, -0.35, 0.92], [-0.12, -0.35, 0.92]), er: [1, 0, 0], el: [-1, 0, 0], wr: [-1.2, -0.3], wl: [-1.2, -0.3], g: [-0.6, -0.6], fl: [-0.30, 0, 0.60], fr: [0.34, 0.03, -0.50], tr: [0.8, -0.4] }]],
      arms: true, long: 1.15,
    },
    { // FAULT LINE: stomp, then a fist that tears the ground open towards the enemy
      wind: [[0.34, { p: [-0.12, -0.10, -0.04], pr: [-0.08, -0.3, -0.12], s: [-0.1, -0.2, -0.05], fl: [-0.30, 0, 0], tl: [0, 0.3], ar: 1, fr: [0.34, 0.86, 0.34], tr: [0, -0.2], kr: 0.5, ...arms([0.55, 0.30, -0.20], [-0.50, 0.20, 0.30]), g: [1, 1] }],
        [0.56, { ...horse, p: [0.10, -0.60, 0.08], pr: [0.55, -0.55, 0.10], s: [0.35, -0.55, 0], h: [-0.2, 0, 0], ...arms([0.34, -0.86, -0.20], [-0.05, 0.05, 0.55]), er: [1, 0, -0.6], wr: [0.6, 0], g: [1, 1], ar: 0, fl: [-0.40, 0, -0.16], fr: [0.40, 0, 0.36], tr: [0, -0.2] }],
        [1, { ...horse, p: [0.04, -0.58, 0.14], pr: [0.55, -0.15, 0.05], s: [0.35, -0.15, 0], h: [-0.25, 0, 0], ...arms([0.12, -0.90, 0.40], [-0.20, 0, 0.45]), er: [1, 0, -0.4], wr: [0.8, 0], g: [1, 1], ar: 0, fl: [-0.40, 0, -0.16], fr: [0.40, 0, 0.36], tr: [0, -0.2] }]],
      act: [[0.055, { ...horse, p: [-0.02, -0.20, 0.26], pr: [0, 0.35, 0], s: [-0.18, 0.55, 0], h: [-0.05, 0, 0], ...arms([-0.10, 0.62, 0.82], [-0.60, -0.40, -0.35]), er: [0.8, -0.5, 0.4], el: [-0.8, 0, -0.8], wr: [1.4, 0], g: [1, 1], fl: [-0.40, 0.04, -0.20], tl: [0.6, 0.3], fr: [0.40, 0, 0.38], tr: [0, -0.2] }],
        [0.28, { ...horse, p: [-0.02, -0.14, 0.24], pr: [-0.10, 0.50, 0], s: [-0.28, 0.70, 0], h: [-0.10, 0, 0], ...arms([-0.12, 0.88, 0.50], [-0.60, -0.45, -0.35]), er: [0.8, -0.4, 0.5], el: [-0.8, 0, -0.8], wr: [1.4, 0], g: [1, 1], fl: [-0.40, 0.05, -0.20], tl: [0.6, 0.3], fr: [0.40, 0, 0.38], tr: [0, -0.2] }]],
      arms: false,
    },
    { // TITAN FISTS: he winds up the whole back, and every punch has a fist of stone in front of it
      wind: [[0.60, { ...horse, p: [0.08, -0.46, -0.10], pr: [0.20, -0.85, 0.05], s: [0.10, -0.70, 0], ...arms([0.55, -0.10, -0.60], [-0.10, 0.05, 0.62]), er: [0.8, 0, -0.8], g: [1, 1] }],
        [1, { ...horse, p: [0.04, -0.42, 0.04], pr: [0.24, -0.40, 0], s: [0.12, -0.45, 0], ...arms([0.40, -0.05, -0.15], [-0.10, 0.02, 0.72]), er: [0.9, 0, -0.6], g: [1, 1] }]],
      act: [[0.05, { ...horse, p: [-0.04, -0.38, 0.28], pr: [0.30, 0.55, 0], s: [0.15, 0.75, 0], h: [0, 0, 0], ...arms([-0.14, 0.08, 1.04], [-0.45, -0.25, -0.30]), wr: [-1.2, 0], wl: [-1.2, 0], g: [1, 1] }],
        [0.31, { ...horse, p: [0.04, -0.38, 0.28], pr: [0.30, -0.55, 0], s: [0.15, -0.75, 0], h: [0, 0, 0], ...arms([0.45, -0.25, -0.30], [0.14, 0.08, 1.04]), wr: [-1.2, 0], wl: [-1.2, 0], g: [1, 1] }],
        [0.46, { ...horse, p: [-0.04, -0.38, 0.28], pr: [0.30, 0.55, 0], s: [0.15, 0.75, 0], h: [0, 0, 0], ...arms([-0.14, 0.08, 1.04], [-0.45, -0.25, -0.30]), wr: [-1.2, 0], wl: [-1.2, 0], g: [1, 1] }],
        [0.66, { ...horse, p: [0.04, -0.38, 0.28], pr: [0.30, -0.55, 0], s: [0.15, -0.75, 0], h: [0, 0, 0], ...arms([0.45, -0.25, -0.30], [0.14, 0.08, 1.04]), wr: [-1.2, 0], wl: [-1.2, 0], g: [1, 1] }]],
    },
    { // STONE TOMB: the hands close like two walls, then both fists bring the rock down
      wind: [[0.55, { ...horse, p: [0, -0.40, 0], pr: [0.20, 0, 0], s: [0.05, 0, 0], h: [0, 0, 0], ...arms([0.95, -0.05, 0.35], [-0.95, -0.05, 0.35]), er: [0.5, -1, -0.2], el: [-0.5, -1, -0.2], wr: [0.6, 0.8], wl: [0.6, 0.8], g: [-0.8, -0.8] }],
        [0.78, { ...horse, p: [0, -0.34, 0.06], pr: [0.16, 0, 0], s: [0.05, 0, 0], h: [0, 0, 0], ...arms([0.06, 0.05, 0.80], [-0.06, 0.05, 0.80]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [0, 0.2], wl: [0, 0.2], g: [-0.6, -0.6] }],
        [1, { ...horse, p: [0, -0.06, -0.06], pr: [-0.20, 0, 0], s: [-0.44, 0, 0], h: [-0.20, 0, 0], ...arms([0.08, 0.98, -0.10], [-0.08, 0.98, -0.10]), er: [1, 0.2, 0.2], el: [-1, 0.2, 0.2], g: [1, 1] }]],
      act: [[0.08, { ...horse, p: [0, -0.50, 0.12], pr: [0.62, 0, 0], s: [0.42, 0, 0], h: [-0.10, 0, 0], ...arms([0.08, -0.55, 0.74], [-0.08, -0.55, 0.74]), er: [1, 0, 0], el: [-1, 0, 0], g: [1, 1] }],
        [0.40, { ...horse, p: [0, -0.66, 0.12], pr: [0.80, 0, 0], s: [0.50, 0, 0], h: [-0.25, 0, 0], ...arms([0.14, -0.86, 0.48], [-0.14, -0.86, 0.48]), er: [1, 0, 0], el: [-1, 0, 0], g: [1, 1] }]],
      arms: true, long: 1.15,
    },
  ],
  ...CASTS_OF,
}
const castKey = (h: HeroId, slot: number, part: 'wind' | 'act' | 'next' | 'end', i: number): Params => cached(`cast:${h}:${slot}:${part}:${i}`, () => pose(STANCE[h], CASTS[h][slot]![part]![i]![1]))

/**
 * A pose on a cast's time line. phase: wind (t = 0..1), act (seconds since the power left), next (seconds in the second pattern),
 * end (seconds since the recovery began). actT: seconds since the power left, for turns that run across the phases.
 */
export function castPose(o: Params, h: HeroId, slotIn: number, phase: 'wind' | 'act' | 'next' | 'end', t: number, start: Params, clock: number, out?: AttackOut, actT = t): Params {
  const slot = Math.max(0, Math.min(CASTS[h].length - 1, slotIn))
  const c = CASTS[h][slot]!
  const part = phase === 'wind' || c[phase] ? phase : 'act'
  if (part !== phase) t = actT
  const list = c[part]!
  let i = 0
  while (i < list.length && t > list[i]![0]) i++
  // the first key of a part starts from the end of the part before it
  const before = part === 'act' ? 'wind' : part === 'end' && c.next ? 'next' : 'act'
  const a = i > 0 ? castKey(h, slot, part, i - 1) : part === 'wind' ? start : castKey(h, slot, before, c[before]!.length - 1)
  if (i >= list.length) o.set(castKey(h, slot, part, list.length - 1))
  else {
    const t0 = i === 0 ? 0 : list[i - 1]![0]
    const k = (t - t0) / (list[i]![0] - t0)
    lerpParams(o, a, castKey(h, slot, part, i), part === 'wind' ? smooth(k) : i === 0 ? snap(k) : smooth(k))
  }
  if (part === 'wind') {
    // power builds: slow rise, a tremble that grows
    o[AT.p]! += 0.012 * t * t * Math.sin(clock * 71)
    o[AT.hr + 1]! += 0.020 * t * t * Math.sin(clock * 63)
    o[AT.hl + 1]! += 0.020 * t * t * Math.sin(clock * 67 + 1)
    o[AT.s + 2]! += 0.020 * t * Math.sin(clock * 5)
    if (out) out.stretch[0] = out.stretch[1] = 1 + ((c.long ?? 1) - 1) * smooth((t - 0.2) / 0.5)
    if (c.turnWind) {
      const [s0, s1] = c.span ?? [0, 1]
      const k = smooth((t - s0) / (s1 - s0))
      o[AT.R + 1]! += k >= 1 ? 0 : c.turnWind * Math.PI * 2 * k
    }
  } else {
    const k = smooth((actT - (c.from ?? 0)) / (c.spin ?? 0.34))
    if (k < 1) {
      if (c.turnAct) o[AT.R + 1]! += c.turnAct * Math.PI * 2 * k
      if (c.flip) o[AT.R]! += c.flip * Math.PI * 2 * k
      if (c.drill && out) out.drill = c.drill * Math.PI * 2 * k
    }
    // the held pose stays alive
    o[AT.p + 1]! += 0.018 * Math.sin(clock * 4.5)
    o[AT.hr + 1]! += 0.02 * Math.sin(clock * 9)
    o[AT.hl + 1]! += 0.02 * Math.sin(clock * 8 + 1)
    if (out && c.arms && i === 0) {
      const k = Math.sin(Math.PI * sat(t / list[0]![0]))
      out.stretch[0] = out.stretch[1] = Math.max(1 + 0.18 * k, part === 'act' ? 1 + ((c.long ?? 1) - 1) * (1 - sat(t / list[0]![0])) : 1)
    }
  }
  return o
}
// ---- holding E or F: the thing grows, the hero carries it ----------------------------------
/** From the first to the second key while the object grows. circle: the hands draw circles of this size. */
type Hold = { from: Key; to: Key; circle?: number; both?: boolean; fly?: boolean }
const HOLDS: Record<HeroId, [Hold, Hold]> = {
  ember: [
    { fly: true, from: { pr: [1.28, 0, 0], s: [-0.10, 0, 0], h: [-0.85, 0, 0] }, to: { pr: [1.34, 0, 0], s: [-0.14, 0, 0], h: [-0.90, 0, 0], ...arms([0.30, -0.86, -0.50], [-0.30, -0.86, -0.50]), fr: [0.06, 0.04, -0.42], tr: [1.3, 0], fl: [-0.07, 0.00, -0.50], tl: [1.3, 0] } },
    { // pulls the ring of fire apart and up with bare force
      from: { ...horse, p: [0, -0.44, 0], pr: [0.28, 0, 0], s: [0.22, 0, 0], h: [0, 0, 0], ...arms([0.62, -0.62, 0.34], [-0.62, -0.62, 0.34]), er: [0.8, 0, -0.7], el: [-0.8, 0, -0.7], wr: [1.4, 0.5], wl: [1.4, 0.5], g: [-0.4, -0.4], ar: 0, al: 0 },
      to: { ...horse, p: [0, -0.20, 0], pr: [-0.14, 0, 0], s: [-0.36, 0, 0], h: [-0.30, 0, 0], ...arms([0.80, 0.55, 0.12], [-0.80, 0.55, 0.12]), er: [0.6, -1, -0.2], el: [-0.6, -1, -0.2], wr: [1.2, 0.7], wl: [1.2, 0.7], g: [-0.6, -0.6], ar: 0, al: 0 } },
  ],
  tide: [
    { // lifts the wall like a heavy curtain of water, up on her toes at the end
      from: { ...lunge, p: [0, -0.40, 0.08], pr: [0.26, 0, 0], s: [0.18, 0, 0], h: [0, 0, 0], ...arms([0.22, -0.46, 0.76], [-0.22, -0.46, 0.76]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [1.4, 0.7], wl: [1.4, 0.7], g: [-0.9, -0.9] },
      to: { p: [0, 0.04, 0.06], pr: [-0.16, 0, 0], s: [-0.36, 0, 0], h: [-0.28, 0, 0], ...arms([0.34, 0.90, 0.30], [-0.34, 0.90, 0.30]), er: [1, -0.4, 0], el: [-1, -0.4, 0], wr: [0.7, 1.1], wl: [0.7, 1.1], g: [-1, -1], fl: [-0.12, 0.07, 0.28], tl: [0.9, 0], fr: [0.14, 0.09, -0.24], tr: [1.05, -0.3] } },
    { // presses the cold down, the hands slide apart over the ice
      circle: 0.05, from: { ...horse, p: [0, -0.50, 0.10], pr: [0.52, 0, 0], s: [0.34, 0, 0], h: [0, 0, 0], ...arms([0.12, -0.56, 0.74], [-0.12, -0.56, 0.74]), er: [1, 0.1, 0], el: [-1, 0.1, 0], wr: [-1.5, 1.2], wl: [-1.5, 1.2], g: [-1, -1] },
      to: { p: [0, -0.66, 0.12], pr: [0.62, 0, 0], s: [0.30, 0, 0], h: [-0.14, 0, 0], ...arms([0.80, -0.50, 0.34], [-0.80, -0.50, 0.34]), er: [0.8, 0.4, -0.2], el: [-0.8, 0.4, -0.2], wr: [-1.4, 1.3], wl: [-1.4, 1.3], g: [-1, -1], fl: [-0.20, 0, 0.44], tl: [0, 0.15], fr: [0.18, 0.06, -0.46], tr: [1.0, -0.2], kl: 0.2, kr: 0.2 } },
  ],
  gale: [
    { // both hands wind the shell bigger and bigger around him
      circle: 0.26, both: true, from: { p: [0, -0.18, 0], pr: [0.06, 0, 0], s: [0, 0, 0], ...arms([0.44, 0.05, 0.52], [-0.44, 0.05, 0.52]), er: [0.7, -0.9, -0.2], el: [-0.7, -0.9, -0.2], wr: [-0.6, 0.9], wl: [-0.6, 0.9], g: [-0.9, -0.9] },
      to: { p: [0, 0.03, 0], pr: [-0.08, 0, 0], s: [-0.24, 0, 0], h: [-0.10, 0, 0], ...arms([0.76, 0.24, 0.16], [-0.76, 0.24, 0.16]), er: [0.5, -1, -0.2], el: [-0.5, -1, -0.2], wr: [-0.6, 1.1], wl: [-0.6, 1.1], g: [-1, -1], fl: [-0.12, 0.09, 0.14], tl: [1.05, 0], fr: [0.12, 0.10, -0.14], tr: [1.1, 0] } },
    { // one long arm stirs the storm over his head, the hips go against it
      circle: 0.30, from: { p: [0, -0.24, 0.02], pr: [0.10, 0.1, 0], s: [-0.05, 0.1, 0], h: [-0.10, 0, 0], ...arms([0.10, 0.60, 0.55], [-0.60, -0.20, -0.35]), er: [1, -0.4, 0], el: [-0.6, -0.4, -0.8], wr: [0, 0.9], wl: [-0.6, 0.4], g: [-1, -0.8], fl: [-0.16, 0, 0.36], fr: [0.18, 0.04, -0.34], tr: [0.8, -0.5] },
      to: { p: [0, 0.02, 0.02], pr: [-0.10, 0.1, 0], s: [-0.30, 0.1, 0], h: [-0.40, 0, 0], ...arms([0.12, 0.96, 0.12], [-0.72, 0.05, -0.30]), er: [1, -0.2, 0.2], el: [-0.5, -0.7, -0.6], wr: [0, 1.2], wl: [-0.8, 0.6], g: [-1, -1], fl: [-0.14, 0.07, 0.24], tl: [0.95, 0], fr: [0.16, 0.09, -0.24], tr: [1.05, -0.3] } },
  ],
  boulder: [
    { // the mountain comes up because he lifts it: from a deep squat to over his head
      from: { ...horse, p: [0, -0.56, 0.02], pr: [0.42, 0, 0], s: [0.24, 0, 0], h: [-0.25, 0, 0], ...arms([0.44, -0.54, 0.46], [-0.44, -0.54, 0.46]), er: [1, -0.1, -0.5], el: [-1, -0.1, -0.5], wr: [1.7, 0.6], wl: [1.7, 0.6], g: [-0.2, -0.2] },
      to: { ...horse, p: [0, -0.16, 0], pr: [-0.12, 0, 0], s: [-0.34, 0, 0], h: [-0.40, 0, 0], ...arms([0.46, 0.80, 0.14], [-0.46, 0.80, 0.14]), er: [1, -0.3, 0.1], el: [-1, -0.3, 0.1], wr: [0.6, 1.2], wl: [0.6, 1.2], g: [-0.6, -0.6] } },
    { // drags the wall wider: arms out under the load, chest against it
      from: { ...horse, p: [0, -0.46, 0], pr: [0.26, 0, 0], s: [0.10, 0, 0], h: [0, 0, 0], ...arms([0.36, -0.30, 0.62], [-0.36, -0.30, 0.62]), er: [1, -0.3, -0.3], el: [-1, -0.3, -0.3], wr: [1.6, 0.4], wl: [1.6, 0.4], g: [0.7, 0.7] },
      to: { ...horse, p: [0, -0.38, -0.10], pr: [-0.12, 0, 0], s: [-0.30, 0, 0], h: [-0.08, 0, 0], ...arms([0.82, 0.14, 0.32], [-0.82, 0.14, 0.32]), er: [0.7, -1, -0.3], el: [-0.7, -1, -0.3], wr: [1.6, 0.2], wl: [1.6, 0.2], g: [1, 1] } },
  ],
  ...HOLDS_OF,
}
export const HOLD_FROM = 0.16
/** E or F is held: t = seconds since the power left. Mixes the carrying pose into o. True when the hero holds something. */
export function holdPose(o: Params, h: HeroId, slot: number, t: number, clock: number, out?: AttackOut): boolean {
  if (slot > 1 || t <= HOLD_FROM) return false
  const H = HOLDS[h][slot as 0 | 1]
  const n = CASTS[h][slot]!.act.length - 1
  const a = cached(`hold:${h}:${slot}:0`, () => pose(castKey(h, slot, 'act', n), H.from)), b = cached(`hold:${h}:${slot}:1`, () => pose(castKey(h, slot, 'act', n), H.to))
  const go = t - HOLD_FROM
  // the load comes up in three pulls, not in one smooth line
  const x = sat(go / 0.95)
  const k = sat(x + 0.045 * Math.sin(x * Math.PI * 6))
  lerpParams(held, a, b, H.fly ? smooth(x) : k)
  lerpParams(o, o, held, smooth(go / 0.16))
  if (H.circle) {
    const c = H.circle * (0.5 + 0.7 * x) * smooth(go / 0.2), w = go * (9 + 6 * x)
    o[AT.hr]! += c * Math.cos(w)
    o[AT.hr + (H.both ? 1 : 2)]! += c * Math.sin(w)
    if (H.both) {
      o[AT.hl]! -= c * Math.cos(w)
      o[AT.hl + 1]! += c * Math.sin(w)
    } else {
      o[AT.p]! -= c * 0.22 * Math.cos(w)
      o[AT.pr + 2]! -= c * 0.3 * Math.cos(w)
      o[AT.s + 2]! += c * 0.5 * Math.cos(w)
    }
  }
  if (H.fly) {
    // the jet shakes and rolls him
    o[AT.R + 2]! += 0.16 * Math.sin(go * 5) * x
    o[AT.p + 1]! += 0.03 * Math.sin(clock * 9)
    o[AT.fl + 1]! += 0.03 * Math.sin(clock * 31)
    o[AT.fr + 1]! += 0.03 * Math.sin(clock * 29)
  } else {
    // strain: the tremble grows with the load
    const m = 0.006 + 0.012 * x
    o[AT.p]! += m * Math.sin(clock * 66)
    o[AT.hr + 1]! += 1.6 * m * Math.sin(clock * 59)
    o[AT.hl + 1]! += 1.6 * m * Math.sin(clock * 63 + 1)
    o[AT.h + 2]! += m * Math.sin(clock * 52)
  }
  if (out) out.stretch[0] = out.stretch[1] = 1 + 0.10 * x
  return true
}
const held: Params = new Float64Array(NP)

// ---- the transformation (cast slot 9, AWAKEN) -------------------------------------------------
/** Seconds of the wind up in the sim (src/sim/abilities/engine.ts AWAKEN). */
export const AWAKEN = { slot: 9, wind: 0.95 } as const
/** in: he shrinks and shakes (0..1 of the wind up). out: the burst (seconds after it): open, then the pose he keeps. lift: he leaves the ground. */
type Awaken = { in: [number, Key][]; out: [number, Key][]; turn?: number; shake: number }
const AWAKENS: Record<HeroId, Awaken> = {
  ember: { // the fire eats him from the inside, then he tears it open
    shake: 1, in: [
      [0.16, { p: [0, -0.24, 0], pr: [0.10, 0, 0], s: [0.05, 0, 0], h: [0.15, 0, 0], ...arms([0.46, -0.52, 0.34], [-0.46, -0.52, 0.34]), er: [1, -0.1, -0.7], el: [-1, -0.1, -0.7], wr: [0.9, 0], wl: [0.9, 0], g: [1, 1], fl: [-0.28, 0, 0.08], tl: [0, 0.35], fr: [0.28, 0, -0.08], tr: [0, -0.45], kl: 0.35, kr: 0.35 }],
      [0.80, { p: [0, -0.40, 0], pr: [0.40, 0, 0], s: [0.46, 0, 0], h: [0.45, 0, 0], ...arms([0.10, -0.40, 0.44], [-0.10, -0.40, 0.44]), er: [1, -0.2, -0.4], el: [-1, -0.2, -0.4], wr: [0.6, 0], wl: [0.6, 0], g: [1, 1], fl: [-0.30, 0, 0.08], tl: [0, 0.35], fr: [0.30, 0, -0.08], tr: [0, -0.45], kl: 0.4, kr: 0.4 }],
      [1, { p: [0, -0.52, 0.02], pr: [0.52, 0, 0], s: [0.60, 0, 0], h: [0.60, 0, 0], ...arms([-0.22, -0.34, 0.36], [0.22, -0.30, 0.42]), er: [1, -0.3, -0.2], el: [-1, -0.3, -0.2], wr: [0.4, 0], wl: [0.4, 0], g: [1, 1], fl: [-0.30, 0, 0.08], tl: [0, 0.35], fr: [0.30, 0, -0.08], tr: [0, -0.45], kl: 0.4, kr: 0.4 }]],
    out: [
      [0.05, { p: [0, -0.02, 0.06], pr: [-0.30, 0, 0], s: [-0.58, 0, 0], h: [-0.60, 0, 0], ...arms([0.74, -0.36, -0.42], [-0.74, -0.36, -0.42]), er: [0.8, 0.2, -1], el: [-0.8, 0.2, -1], wr: [-0.8, 0], wl: [-0.8, 0], g: [1, 1], fl: [-0.34, 0.03, 0.10], tl: [0.4, 0.35], fr: [0.34, 0.03, -0.10], tr: [0.4, -0.45], kl: 0.2, kr: 0.2 }],
      [0.30, { p: [0, -0.16, 0.02], pr: [-0.16, 0, 0], s: [-0.44, 0, 0], h: [-0.42, 0, 0], ...arms([0.66, -0.50, -0.20], [-0.66, -0.50, -0.20]), er: [0.9, 0, -0.9], el: [-0.9, 0, -0.9], wr: [-0.8, 0], wl: [-0.8, 0], g: [1, 1], fl: [-0.34, 0, 0.10], tl: [0, 0.35], fr: [0.34, 0, -0.10], tr: [0, -0.45], kl: 0.35, kr: 0.35 }]],
  },
  tide: { // the sea gathers at her heart, a slow turn, then she opens like a fountain
    shake: 0.5, turn: 1, in: [
      [0.20, { p: [0, -0.20, 0], pr: [0.08, -0.3, 0], s: [0.06, -0.3, 0], h: [0.12, 0, 0], ...arms([0.80, -0.20, 0.10], [-0.80, -0.20, 0.20]), er: [0.4, -1, -0.2], el: [-0.4, -1, -0.2], wr: [0.8, 0.5], wl: [0.8, 0.5], g: [-0.8, -0.8], fl: [-0.12, 0, 0.18], fr: [0.14, 0.02, -0.16], tr: [0.4, -0.5] }],
      [0.72, { p: [0, -0.34, 0], pr: [0.20, 0, 0], s: [0.36, 0, 0], h: [0.50, 0, 0], ...arms([-0.20, -0.16, 0.36], [0.20, -0.10, 0.40]), er: [1, -0.4, -0.2], el: [-1, -0.4, -0.2], wr: [0.2, 0.2], wl: [0.2, 0.2], g: [0.8, 0.8], ar: 1, al: 1, fr: [0.04, 0.05, -0.08], tr: [0.9, 0], fl: [-0.06, 0.10, 0.08], tl: [0.9, 0] }],
      [1, { p: [0, -0.46, 0], pr: [0.34, 0, 0], s: [0.50, 0, 0], h: [0.60, 0, 0], ...arms([-0.30, -0.16, 0.30], [0.30, -0.10, 0.34]), er: [1, -0.4, -0.2], el: [-1, -0.4, -0.2], wr: [0.2, 0.2], wl: [0.2, 0.2], g: [1, 1], ar: 0, al: 0, fl: [-0.08, 0, 0.12], tl: [0.2, 0], fr: [0.10, 0.04, -0.14], tr: [0.8, -0.2] }]],
    out: [
      [0.06, { p: [0, 0.16, 0.02], pr: [-0.22, 0, 0], s: [-0.52, 0, 0], h: [-0.60, 0, 0], ...arms([0.60, 0.80, -0.16], [-0.60, 0.80, -0.16]), er: [0.6, -0.8, -0.3], el: [-0.6, -0.8, -0.3], wr: [-0.2, 1.0], wl: [-0.2, 1.0], g: [-1, -1], fl: [-0.06, 0.13, 0.06], tl: [1.15, 0], fr: [0.06, 0.15, -0.08], tr: [1.2, 0] }],
      [0.34, { p: [0, 0.10, 0], pr: [-0.12, 0, 0], s: [-0.38, 0, 0], h: [-0.36, 0, 0], ...arms([0.90, 0.24, -0.16], [-0.90, 0.24, -0.16]), er: [0.3, -1, -0.3], el: [-0.3, -1, -0.3], wr: [-0.6, 0.8], wl: [-0.6, 0.8], g: [-1, -1], fl: [-0.06, 0.11, 0.06], tl: [1.05, 0], fr: [0.06, 0.12, -0.08], tr: [1.1, 0] }]],
  },
  gale: { // the storm picks him up as a ball and spins him, then he is the storm
    shake: 0.7, turn: 2, in: [
      [0.18, { p: [0, -0.34, 0], pr: [0.30, -0.3, 0], s: [0.30, -0.2, 0], h: [0.3, 0, 0], ...arms([0.10, -0.40, 0.42], [-0.10, -0.36, 0.46]), g: [0.8, 0.8], ar: 0.6, al: 0.6, fr: [0.12, 0.03, -0.12], tr: [0.6, 0], fl: [-0.12, 0.05, 0.12], tl: [0.6, 0] }],
      [0.78, { p: [0, 0.34, 0], pr: [0.36, 0, 0], s: [0.62, 0, 0], h: [0.55, 0, 0], ...arms([-0.26, -0.40, 0.34], [0.26, -0.36, 0.38]), er: [1, -0.2, -0.2], el: [-1, -0.2, -0.2], g: [1, 1], ar: 1, al: 1, fr: [0.08, 0.50, 0.22], tr: [0.9, 0], fl: [-0.08, 0.56, 0.28], tl: [0.9, 0] }],
      [1, { p: [0, 0.46, 0], pr: [0.44, 0, 0], s: [0.70, 0, 0], h: [0.65, 0, 0], ...arms([-0.30, -0.44, 0.30], [0.30, -0.40, 0.34]), er: [1, -0.2, -0.2], el: [-1, -0.2, -0.2], g: [1, 1], ar: 1, al: 1, fr: [0.08, 0.58, 0.26], tr: [0.9, 0], fl: [-0.08, 0.62, 0.32], tl: [0.9, 0] }]],
    out: [
      [0.05, { p: [0, 0.62, 0], pr: [-0.30, 0, 0], s: [-0.56, 0, 0], h: [-0.50, 0, 0], ...arms([0.86, 0.46, -0.30], [-0.86, 0.46, -0.30]), er: [0.3, -0.9, -0.4], el: [-0.3, -0.9, -0.4], wr: [-0.6, 0.9], wl: [-0.6, 0.9], g: [-1, -1], ar: 1, al: 1, fr: [0.24, 0.02, -0.22], tr: [1.3, 0], fl: [-0.24, 0.10, -0.12], tl: [1.3, 0] }],
      [0.34, { p: [0, 0.42, 0], pr: [-0.18, 0, 0], s: [-0.42, 0, 0], h: [-0.30, 0, 0], ...arms([0.92, 0.20, -0.24], [-0.92, 0.20, -0.24]), er: [0.3, -0.9, -0.4], el: [-0.3, -0.9, -0.4], wr: [-0.8, 0.7], wl: [-0.8, 0.7], g: [-1, -1], ar: 1, al: 1, fr: [0.12, 0.00, -0.14], tr: [1.3, 0], fl: [-0.12, 0.22, -0.02], tl: [1.2, 0] }]],
  },
  boulder: { // both fists in the ground, the mountain goes into him, he stands up as its king
    shake: 1.2, in: [
      [0.14, { ...horse, p: [0, 0.02, -0.04], pr: [-0.14, 0, 0], s: [-0.34, 0, 0], h: [-0.1, 0, 0], ...arms([0.40, 0.76, 0.10], [-0.40, 0.76, 0.10]), er: [1, -0.2, 0], el: [-1, -0.2, 0], g: [1, 1] }],
      [0.24, { ...horse, p: [0, -0.70, 0.10], pr: [0.80, 0, 0], s: [0.50, 0, 0], h: [0.10, 0, 0], ...arms([0.20, -0.88, 0.40], [-0.20, -0.88, 0.40]), er: [1, 0, -0.2], el: [-1, 0, -0.2], g: [1, 1] }],
      [0.86, { ...horse, p: [0, -0.66, 0.08], pr: [0.74, 0, 0], s: [0.46, 0, 0], h: [0.30, 0, 0], ...arms([0.24, -0.88, 0.34], [-0.24, -0.88, 0.34]), er: [1, 0, -0.4], el: [-1, 0, -0.4], g: [1, 1] }],
      [1, { ...horse, p: [0, -0.74, 0.06], pr: [0.84, 0, 0], s: [0.56, 0, 0], h: [0.40, 0, 0], ...arms([0.30, -0.80, 0.10], [-0.30, -0.80, 0.10]), er: [1, 0, -0.6], el: [-1, 0, -0.6], g: [1, 1] }]],
    out: [
      [0.06, { ...horse, p: [0, 0.00, 0], pr: [-0.26, 0, 0], s: [-0.54, 0, 0], h: [-0.55, 0, 0], ...arms([0.70, 0.62, 0.02], [-0.70, 0.62, 0.02]), er: [1, -0.6, 0], el: [-1, -0.6, 0], wr: [1.6, 0], wl: [1.6, 0], g: [1, 1], fl: [-0.46, 0.02, 0.10], tl: [0.2, 0.4], fr: [0.46, 0.02, -0.10], tr: [0.2, -0.5] }],
      [0.32, { ...horse, p: [0, -0.24, 0], pr: [-0.10, 0, 0], s: [-0.40, 0, 0], h: [-0.38, 0, 0], ...arms([0.62, 0.10, 0.20], [-0.62, 0.10, 0.20]), er: [1, -0.7, -0.1], el: [-1, -0.7, -0.1], wr: [1.6, 0], wl: [1.6, 0], g: [1, 1], fl: [-0.46, 0, 0.10], tl: [0, 0.4], fr: [0.46, 0, -0.10], tr: [0, -0.5] }]],
  },
  ...AWAKENS_OF,
}
/** wind: 0..1 of the wind up, or -1 after the burst. burst: seconds since the burst. */
export function awakenPose(o: Params, h: HeroId, wind: number, burst: number, start: Params, clock: number, out?: AttackOut): Params {
  const A = AWAKENS[h]
  const inside = wind >= 0
  const list = inside ? A.in : A.out, t = inside ? wind : burst
  const key = (part: 'in' | 'out', i: number): Params => cached(`awaken:${h}:${part}:${i}`, () => pose(STANCE[h], A[part][i]![1]))
  let i = 0
  while (i < list.length && t > list[i]![0]) i++
  const last = list.length - 1
  if (i > last) o.set(key(inside ? 'in' : 'out', last))
  else {
    const a = i > 0 ? key(inside ? 'in' : 'out', i - 1) : inside ? start : key('in', A.in.length - 1)
    const t0 = i === 0 ? 0 : list[i - 1]![0], k = (t - t0) / (list[i]![0] - t0)
    lerpParams(o, a, key(inside ? 'in' : 'out', i), !inside && i === 0 ? snap(k) : smooth(k))
  }
  if (inside) {
    // the power beats in him: harder and faster until it breaks out
    const m = A.shake * (0.004 + 0.020 * wind * wind)
    const beat = Math.max(0, Math.sin(wind * wind * 26)) * 0.05 * wind
    o[AT.p]! += m * Math.sin(clock * 73)
    o[AT.p + 1]! += beat * 0.7
    o[AT.s]! -= beat * 1.6
    o[AT.s + 2]! += 1.4 * m * Math.sin(clock * 61)
    o[AT.h + 1]! += 1.6 * m * Math.sin(clock * 57)
    o[AT.hr]! += 1.3 * m * Math.sin(clock * 67)
    o[AT.hl]! += 1.3 * m * Math.sin(clock * 71 + 1)
    if (A.turn) {
      const k = smooth((wind - 0.12) / 0.88)
      if (k < 1) o[AT.R + 1]! += A.turn * Math.PI * 2 * k * k
    }
  } else {
    const m = 0.016 * Math.exp(-burst * 4)
    o[AT.p]! += m * Math.sin(clock * 73)
    o[AT.s + 2]! += m * Math.sin(clock * 61)
    if (out) out.stretch[0] = out.stretch[1] = 1 + 0.24 * Math.exp(-burst * 11)
  }
  return o
}
/** A counter stance that ended before its time was hit: the hero answers. */
export const answered = (h: HeroId, slot: number, actT: number): boolean => {
  const w = CASTS[h][slot]?.wait
  return w === undefined || actT < w - 0.02
}

// ---- movement and reactions --------------------------------------------------------------
const free: Key = { ar: 1, al: 1 }
export const MOVES = {
  /** going up: one knee high, arms thrown */
  rise: { ...free, p: [0, 0, 0], pr: [0.18, 0, 0], s: [-0.12, 0.15, 0], h: [-0.10, 0, 0], hr: [0.42, 0.40, 0.15], hl: [-0.48, -0.42, -0.32], er: [0.5, -0.6, -0.6], el: [-0.5, -0.2, -1], g: [0.6, 0.6], fr: [0.14, 0.02, -0.26], tr: [1.0, 0], fl: [-0.14, 0.46, 0.30], tl: [0.5, 0] },
  /** at the top: legs tucked, arms out */
  peak: { ...free, pr: [0.08, 0, 0], s: [0.05, 0.05, 0], hr: [0.60, 0.05, -0.10], hl: [-0.60, 0.10, 0.05], er: [0.4, -0.7, -0.7], el: [-0.4, -0.7, -0.7], g: [0.2, 0.2], fr: [0.16, 0.34, -0.22], tr: [0.9, 0], fl: [-0.16, 0.42, 0.18], tl: [0.6, 0] },
  /** falling: arms up from the wind, legs reach for the ground */
  fall: { ...free, pr: [0.10, 0, 0], s: [0.12, 0, 0], h: [0.22, 0, 0], hr: [0.62, 0.46, -0.05], hl: [-0.66, 0.36, 0.05], er: [0.6, -0.6, -0.6], el: [-0.6, -0.6, -0.6], g: [-0.3, -0.3], fr: [0.18, 0.10, -0.14], tr: [0.6, -0.1], fl: [-0.18, 0.24, 0.20], tl: [0.4, 0.1] },
  /** a ball for flips */
  tuck: { ...free, pr: [0.35, 0, 0], s: [0.65, 0, 0], h: [0.45, 0, 0], hr: [0.06, -0.52, 0.42], hl: [-0.06, -0.52, 0.42], er: [1, 0, -0.3], el: [-1, 0, -0.3], g: [0.8, 0.8], fr: [0.12, 0.60, 0.26], tr: [0.7, 0], fl: [-0.12, 0.64, 0.30], tl: [0.7, 0] },
  /** deep landing: one hand on the ground */
  land: { p: [0, -0.52, 0.02], pr: [0.62, 0, 0], s: [0.32, 0, 0], h: [0.10, 0, 0], hr: [0.10, -0.90, 0.32], hl: [-0.60, 0.10, -0.50], er: [1, 0, -0.4], el: [-0.3, -0.2, -1], g: [-0.6, 0.5], fl: [-0.30, 0, 0.26], tl: [0, 0.3], fr: [0.36, 0.06, -0.24], tr: [0.7, -0.5], kl: 0.3, kr: 0.4 },
  dash: { ...free, pr: [0.10, 0, 0], s: [0.06, 0, 0], h: [0, 0, 0], hr: [0.26, -0.84, -0.28], hl: [-0.26, -0.84, -0.28], er: [0.6, 0, -1], el: [-0.6, 0, -1], g: [0.3, 0.3], fr: [0.10, 0.10, -0.10], tr: [1.1, 0], fl: [-0.10, 0.38, 0.20], tl: [0.9, 0] },
  /** wind before a ground pound, then straight down */
  poundUp: { ...free, pr: [0.2, 0, 0], s: [0.4, 0, 0], h: [0.3, 0, 0], hr: [-0.10, 0.80, 0.10], hl: [0.10, 0.80, 0.10], er: [1, 0, 0], el: [-1, 0, 0], g: [1, 1], fr: [0.14, 0.60, 0.10], fl: [-0.14, 0.62, 0.14], tr: [0.8, 0], tl: [0.8, 0] },
  poundDown: { ...free, pr: [0.15, 0, 0], s: [0.10, 0, 0], h: [0.4, 0, 0], hr: [0.10, -0.92, 0.22], hl: [-0.55, 0.75, -0.20], er: [1, 0, -0.3], el: [-0.8, 0, -0.5], g: [1, 1], fr: [0.14, 0.12, -0.10], tr: [0.9, 0], fl: [-0.16, 0.48, 0.30], tl: [0.2, 0] },
  pounded: { p: [0, -0.55, 0.08], pr: [0.75, 0, 0], s: [0.42, 0.2, 0], h: [-0.10, 0, 0], hr: [0, -0.92, 0.38], hl: [-0.70, 0.25, -0.50], er: [1, 0, -0.2], el: [-0.3, -0.2, -1], g: [1, 1], fl: [-0.30, 0, 0.30], tl: [0, 0.3], fr: [0.36, 0.06, -0.30], tr: [0.8, -0.5], kl: 0.3, kr: 0.4 },
  slide: { p: [0, -0.62, -0.16], pr: [-0.62, 0.25, 0.10], s: [0.32, 0.1, 0], h: [0.10, 0, 0], hr: [0.40, -0.72, -0.40], er: [0.4, 0, -1], hl: [-0.42, 0.10, 0.30], g: [-0.5, 0.3], fl: [-0.08, 0.02, 0.78], tl: [-0.5, 0], fr: [0.16, 0.04, 0.18], tr: [0.5, -0.5], kr: 0.6 },
  /** surfing sideways, arms out for balance */
  surf: { p: [0, -0.26, 0], pr: [0.10, -1.15, 0.05], s: [0.14, 0.30, 0], h: [0.05, 0, 0], hr: [0.40, 0.15, -0.62], hl: [-0.20, 0.10, 0.80], er: [0.6, -0.6, -0.5], el: [-0.6, -0.7, 0.1], wr: [-1.0, 0.4], wl: [-1.0, 0.5], g: [-0.8, -0.8], fl: [-0.06, 0, 0.40], tl: [0, -0.9], fr: [0.08, 0, -0.40], tr: [0, -1.5], kl: 0.1, kr: 0.2 },
  /** on the riding rock: low, one arm forward like a rider */
  ride: { p: [0, -0.36, 0.02], pr: [0.32, -0.55, 0], s: [0.18, 0.2, 0], h: [0.10, 0, 0], hr: [0.45, -0.30, -0.40], hl: [-0.12, 0.0, 0.84], er: [0.7, -0.3, -1], el: [-0.6, -0.7, 0], g: [1, 1], fl: [-0.18, 0, 0.44], tl: [0, -0.2], fr: [0.30, 0, -0.38], tr: [0, -0.9], kl: 0.25, kr: 0.35 },
  /** legs crossed on a ball of air */
  ball: { ...free, p: [0, 0.10, 0], pr: [0.06, 0, 0], s: [-0.05, 0, 0], hr: [0.62, -0.10, 0.30], hl: [-0.62, -0.10, 0.30], er: [0.4, -1, -0.4], el: [-0.4, -1, -0.4], wr: [-1.0, 0.8], wl: [-1.0, 0.8], g: [-0.9, -0.9], fr: [-0.10, 0.52, 0.32], tr: [0.6, 0.6], kr: 1.6, fl: [0.10, 0.44, 0.34], tl: [0.6, -0.6], kl: 1.6 },
  cling: { ...free, p: [0, -0.10, 0.06], pr: [-0.10, 0, 0], s: [0.1, 0, 0], h: [-0.25, 0, 0], hr: [0.10, 0.72, 0.36], hl: [-0.16, 0.42, 0.52], er: [1, -0.6, 0], el: [-1, -0.6, 0], wr: [-0.6, 0.8], wl: [-0.6, 0.8], g: [-0.3, -0.3], fr: [0.16, 0.44, 0.24], tr: [0.6, 0], fl: [-0.16, 0.16, 0.20], tl: [0.7, 0] },
  hang: { ...free, p: [0, -0.05, 0], pr: [0.02, 0, 0], s: [0, 0, 0], h: [-0.40, 0, 0], hr: [0.06, 0.96, 0.24], hl: [-0.06, 0.96, 0.24], er: [1, 0, 0.2], el: [-1, 0, 0.2], wr: [-0.4, 0.2], wl: [-0.4, 0.2], g: [0.5, 0.5], fr: [0.10, 0.08, 0.10], tr: [0.8, 0], fl: [-0.12, 0.32, 0.20], tl: [0.6, 0] },
  /** thrown back by a hard hit */
  thrown: { ...free, pr: [-0.95, 0, 0], s: [0.42, 0, 0], h: [0.60, 0, 0], hr: [0.35, 0.10, 0.75], hl: [-0.42, 0.20, 0.70], er: [0.8, -0.4, 0], el: [-0.8, -0.4, 0], g: [-0.3, -0.3], fr: [0.18, 0.40, 0.62], tr: [0.5, 0], fl: [-0.18, 0.28, 0.72], tl: [0.6, 0] },
  hitFront: { p: [0, -0.10, -0.16], pr: [-0.22, 0.10, 0.05], s: [-0.42, 0.15, 0], h: [-0.45, 0.1, 0.1], hr: [0.40, -0.35, 0.35], hl: [-0.45, -0.25, 0.40], er: [0.8, -0.4, -0.6], el: [-0.8, -0.4, -0.6], g: [0, 0], fl: [-0.14, 0, 0.26], fr: [0.18, 0.04, -0.46], tr: [0.6, -0.5] },
  hitLow: { p: [0, -0.24, -0.16], pr: [0.42, 0, 0], s: [0.55, 0, 0], h: [0.35, 0, 0], hr: [-0.10, -0.45, 0.42], hl: [0.10, -0.42, 0.45], er: [1, 0, -0.3], el: [-1, 0, -0.3], g: [0.3, 0.3], fl: [-0.16, 0, 0.26], fr: [0.20, 0.05, -0.40], tr: [0.6, -0.5] },
  hitSide: { p: [-0.12, -0.14, -0.04], pr: [0.05, 0.35, -0.22], s: [0.05, 0.60, -0.38], h: [0.05, 0.50, -0.30], hr: [0.20, -0.45, 0.35], hl: [-0.55, -0.20, 0.20], er: [0.8, -0.4, -0.5], el: [-0.6, -0.6, -0.5], g: [0, 0], fl: [-0.32, 0, 0.12], fr: [0.16, 0.05, -0.16], tr: [0.5, -0.3] },
  hitBack: { p: [0, -0.12, 0.18], pr: [0.10, 0, 0], s: [-0.45, 0, 0], h: [-0.35, 0, 0], hr: [0.55, 0.10, -0.35], hl: [-0.55, 0.15, -0.30], er: [0.5, -0.4, -0.8], el: [-0.5, -0.4, -0.8], g: [-0.3, -0.3], fl: [-0.14, 0, 0.44], fr: [0.16, 0.06, -0.20], tr: [0.7, -0.3] },
  broken: { p: [0, -0.06, -0.20], pr: [-0.30, 0, 0], s: [-0.40, 0, 0], h: [-0.20, 0, 0], hr: [0.75, 0.45, 0.05], hl: [-0.75, 0.40, 0.05], er: [0.4, -0.7, -0.6], el: [-0.4, -0.7, -0.6], g: [-0.6, -0.6], fl: [-0.16, 0.02, 0.24], fr: [0.18, 0.05, -0.40], tr: [0.6, -0.5] },
  charge: { p: [0, -0.24, -0.08], pr: [0.12, -0.75, 0], s: [0.08, -0.35, 0], hr: [0.16, -0.22, -0.14], hl: [0, 0.08, 0.72], er: [0.7, -0.2, -1], g: [1, -0.5], fl: [-0.16, 0, 0.40], fr: [0.24, 0, -0.36], tr: [0, -0.9], kr: 0.2 },
  /** flying up after an enemy that he threw: one arm leads, the body is one line */
  follow: { ...free, pr: [0.16, 0.30, 0], s: [-0.16, 0.25, 0], h: [-0.55, 0, 0], hr: [0.02, 1.0, 0.16], hl: [-0.34, -0.72, -0.40], er: [0.9, 0, 0.2], el: [-0.6, 0, -1], g: [1, 1], fr: [0.08, 0.00, -0.22], tr: [1.25, 0], fl: [-0.10, 0.36, 0.04], tl: [1.1, 0] },
  /** standing in the air: chest up, one knee a little higher, toes down */
  hover: { ...free, pr: [0.04, -0.12, 0], s: [-0.08, 0.08, 0], h: [0.06, 0, 0], hr: [0.40, -0.70, 0.12], hl: [-0.42, -0.66, 0.16], er: [0.7, -0.1, -0.8], el: [-0.7, -0.1, -0.8], wr: [-0.6, 0.3], wl: [-0.6, 0.3], g: [-0.3, -0.3], fr: [0.10, 0.02, -0.10], tr: [1.2, -0.1], fl: [-0.10, 0.22, 0.06], tl: [1.05, 0.1] },
  /** flying ahead: the body lies on the air */
  fly: { ...free, pr: [0.05, 0, 0], s: [-0.16, 0, 0], h: [0, 0, 0], hr: [0.30, -0.86, -0.16], hl: [-0.30, -0.86, -0.16], er: [0.7, 0, -0.8], el: [-0.7, 0, -0.8], g: [0.4, 0.4], fr: [0.08, 0.02, -0.14], tr: [1.3, 0], fl: [-0.10, 0.16, -0.12], tl: [1.25, 0] },
} satisfies Record<string, Key>
export type MoveName = keyof typeof MOVES

/** What a hero does in an own way. On top of MOVES. */
const OWN: Record<HeroId, Partial<Record<MoveName, Key>>> = {
  ember: { // fists, one knee up like a flying knee, everything tight
    rise: { pr: [0.10, 0.2, 0], s: [-0.16, 0.25, 0], hr: [0.20, 0.52, 0.42], hl: [-0.36, -0.52, -0.42], er: [0.7, -0.6, 0], g: [1, 1], fl: [-0.13, 0.60, 0.40], tl: [0.55, 0], fr: [0.10, 0.02, -0.34], tr: [1.15, 0] },
    peak: { pr: [0.14, 0, 0], s: [0.16, 0.1, 0], hr: [0.40, -0.16, 0.30], hl: [-0.44, -0.10, 0.36], er: [0.8, -0.5, -0.7], el: [-0.8, -0.5, -0.7], g: [1, 1], fr: [0.15, 0.34, -0.30], fl: [-0.15, 0.56, 0.24] },
    fall: { hr: [0.72, 0.22, -0.16], hl: [-0.72, 0.14, 0.02], er: [0.4, -0.8, -0.6], el: [-0.4, -0.8, -0.6], g: [0.8, 0.8], h: [0.25, 0, 0] },
    land: { g: [1, 1], hr: [0.06, -0.92, 0.36], hl: [-0.62, 0.20, -0.52] },
    hover: { hr: [0.34, -0.66, 0.20], hl: [-0.34, -0.62, 0.26], g: [1, 1], fl: [-0.12, 0.34, 0.14] },
  },
  tide: { // long arms, straight legs, a dancer in the air
    rise: { pr: [0.02, 0.15, 0], s: [-0.24, 0.2, 0.04], h: [-0.05, 0, 0], hr: [0.30, 0.86, 0.10], hl: [-0.72, -0.10, -0.16], er: [0.6, -0.5, -0.3], el: [-0.5, -0.8, -0.3], wr: [-0.4, 0.7], wl: [-0.9, 0.6], g: [-0.8, -0.8], fr: [0.06, -0.02, -0.30], tr: [1.3, 0], fl: [-0.08, 0.46, 0.24], tl: [1.1, 0] },
    peak: { pr: [0.02, 0.1, 0], s: [-0.12, 0.1, 0], hr: [0.76, 0.30, -0.02], hl: [-0.80, 0.18, 0.12], er: [0.4, -0.9, -0.3], el: [-0.4, -0.9, -0.3], wr: [-0.8, 0.6], wl: [-0.8, 0.6], g: [-0.8, -0.8], fr: [0.08, 0.12, -0.34], tr: [1.25, 0], fl: [-0.10, 0.44, 0.10], tl: [1.1, 0] },
    fall: { pr: [0.04, 0, 0], s: [-0.06, 0, 0], h: [0.28, 0, 0], hr: [0.62, 0.66, -0.06], hl: [-0.70, 0.52, 0.02], er: [0.5, -0.7, -0.3], el: [-0.5, -0.7, -0.3], wr: [-0.4, 0.8], wl: [-0.4, 0.8], g: [-0.8, -0.8], fr: [0.07, 0.02, -0.12], tr: [1.1, 0], fl: [-0.09, 0.26, 0.10], tl: [1.0, 0] },
    land: { p: [0, -0.46, -0.02], pr: [0.34, 0.2, 0], s: [0.12, 0.2, 0], hr: [0.50, -0.70, 0.24], hl: [-0.66, 0.16, -0.40], wr: [-1, 0.8], wl: [-1, 0.5], g: [-0.8, -0.8], fl: [-0.12, 0, 0.36], tl: [0, 0], fr: [0.16, 0.06, -0.36], tr: [0.9, -0.3], kl: 0.05, kr: 0.1 },
    dash: { hr: [0.40, -0.80, -0.34], hl: [-0.40, -0.80, -0.34], wr: [-0.6, 0.5], wl: [-0.6, 0.5], g: [-0.7, -0.7], fl: [-0.08, 0.14, 0.02], tl: [1.25, 0] },
    hover: { pr: [0, -0.2, 0], s: [-0.12, 0.15, 0.03], hr: [0.56, -0.44, 0.24], hl: [-0.60, -0.30, 0.26], er: [0.5, -0.8, -0.4], el: [-0.5, -0.8, -0.4], wr: [-1.1, 0.5], wl: [-1.1, 0.6], g: [-0.7, -0.7], fr: [0.03, -0.02, -0.04], tr: [1.35, 0], fl: [-0.05, 0.12, 0.02], tl: [1.3, 0] },
    fly: { hr: [0.44, -0.80, -0.20], hl: [-0.44, -0.80, -0.20], wr: [-0.7, 0.4], wl: [-0.7, 0.4], g: [-0.7, -0.7], fl: [-0.05, 0.06, -0.08] },
    follow: { hl: [-0.62, -0.55, -0.30], g: [-0.8, -0.8], wr: [0, 0.4] },
  },
  gale: { // the air carries him: open, crooked, relaxed
    rise: { pr: [0.12, -0.3, -0.06], s: [-0.10, 0.3, 0], hr: [0.62, -0.20, -0.56], hl: [-0.62, -0.10, -0.40], er: [0.5, 0, -0.9], el: [-0.5, 0, -0.9], g: [-0.5, -0.5], fr: [0.08, 0.02, -0.32], tr: [1.3, 0], fl: [-0.10, 0.62, 0.16], tl: [1.1, 0] },
    peak: { pr: [0.02, -0.35, -0.10], s: [-0.06, 0.3, 0.08], h: [0.04, 0, 0.08], hr: [0.72, -0.10, -0.26], hl: [-0.76, 0.16, 0.16], er: [0.3, -0.8, -0.6], el: [-0.3, -0.8, -0.5], wr: [-0.7, 0.4], wl: [-0.7, 0.6], g: [-0.6, -0.6], fr: [0.08, 0.10, -0.12], tr: [1.25, 0], fl: [-0.12, 0.58, 0.12], tl: [1.1, 0.2], kl: 0.5 },
    fall: { pr: [0.14, -0.2, 0], hr: [0.68, 0.50, -0.30], hl: [-0.74, 0.40, -0.16], er: [0.4, -0.6, -0.7], el: [-0.4, -0.6, -0.7], g: [-0.6, -0.6], fr: [0.10, 0.02, -0.10], tr: [1.15, 0], fl: [-0.12, 0.44, 0.12], tl: [1.0, 0] },
    land: { p: [0, -0.50, 0], pr: [0.52, -0.3, 0], hr: [0.05, -0.88, 0.40], hl: [-0.50, 0.55, -0.55], g: [-0.6, -0.6], fl: [-0.10, 0.03, 0.26], tl: [0.4, 0], fr: [0.20, 0.08, -0.42], tr: [1.0, -0.4], kl: 0.2, kr: 0.3 },
    dash: { hr: [0.36, -0.78, -0.44], hl: [-0.36, -0.78, -0.44], g: [-0.4, -0.4] },
    slide: { pr: [-0.50, 0.7, 0.15], hr: [0.50, -0.62, -0.50], hl: [-0.60, 0.40, -0.10], g: [-0.6, -0.5] },
    hover: { p: [0, 0, 0], pr: [-0.12, -0.35, -0.08], s: [0.05, 0.25, 0.06], h: [0.10, 0, 0.06], hr: [0.24, -0.40, 0.36], hl: [-0.24, -0.30, 0.42], er: [1, -0.3, -0.4], el: [-1, -0.3, -0.4], wr: [0, 0.2], wl: [0, 0.2], g: [0, 0], fr: [0.06, 0.02, 0.10], tr: [1.15, 0], fl: [-0.02, 0.30, 0.30], tl: [1.0, -0.3], kl: 0.5 },
    fly: { pr: [0.05, 0.12, 0.05], hr: [0.50, -0.76, -0.28], hl: [-0.24, -0.86, -0.30], g: [-0.3, -0.3], fl: [-0.08, 0.30, -0.06] },
    follow: { hr: [0.36, -0.62, -0.46], hl: [-0.36, -0.62, -0.46], g: [-0.5, -0.5] },
  },
  boulder: { // a rock that somebody threw: knees wide, fists heavy
    rise: { pr: [0.22, 0, 0], s: [0.05, 0, 0], hr: [0.62, -0.10, 0.30], hl: [-0.62, -0.16, 0.24], er: [0.9, -0.4, -0.6], el: [-0.9, -0.4, -0.6], g: [1, 1], fr: [0.30, 0.30, -0.10], tr: [0.7, -0.4], fl: [-0.30, 0.46, 0.20], tl: [0.4, 0.4], kr: 0.6, kl: 0.6 },
    peak: { pr: [0.10, 0, 0], s: [-0.10, 0, 0], hr: [0.62, 0.46, 0.05], hl: [-0.62, 0.46, 0.05], er: [1, -0.3, -0.2], el: [-1, -0.3, -0.2], g: [1, 1], fr: [0.30, 0.44, 0.02], tr: [0.4, -0.4], fl: [-0.30, 0.48, 0.10], tl: [0.4, 0.4], kr: 0.7, kl: 0.7 },
    fall: { pr: [0.20, 0, 0], s: [0.14, 0, 0], h: [0.18, 0, 0], hr: [0.78, 0.22, 0], hl: [-0.78, 0.22, 0], er: [0.6, -0.8, -0.4], el: [-0.6, -0.8, -0.4], g: [0.8, 0.8], fr: [0.34, 0.20, -0.04], tr: [0.1, -0.5], fl: [-0.34, 0.24, 0.10], tl: [0.1, 0.5], kr: 0.6, kl: 0.6 },
    land: { p: [0, -0.60, 0.04], pr: [0.60, 0, 0], s: [0.34, 0, 0], hr: [0.30, -0.88, 0.34], hl: [-0.30, -0.88, 0.34], er: [1, 0, -0.3], el: [-1, 0, -0.3], g: [1, 1], fl: [-0.44, 0, 0.12], tl: [0, 0.5], fr: [0.44, 0, -0.08], tr: [0, -0.6], kl: 0.6, kr: 0.6 },
    dash: { pr: [0.15, 0, 0], hr: [0.46, -0.62, 0.10], hl: [-0.46, -0.62, 0.10], er: [1, 0, -0.6], el: [-1, 0, -0.6], g: [1, 1], fr: [0.20, 0.24, -0.10], fl: [-0.20, 0.40, 0.16] },
    hover: { hr: [0.52, -0.52, 0.26], hl: [-0.52, -0.52, 0.26], er: [1, -0.2, -0.5], el: [-1, -0.2, -0.5], g: [1, 1], fr: [0.26, 0.14, -0.04], tr: [0.7, -0.3], fl: [-0.26, 0.20, 0.06], tl: [0.7, 0.3], kr: 0.4, kl: 0.4 },
    fly: { hr: [-0.05, 0.96, 0.18], er: [1, 0, 0.2], wr: [-1.2, 0], hl: [-0.50, -0.62, 0.10], g: [1, 1], fr: [0.14, 0.02, -0.14], fl: [-0.16, 0.24, -0.02] },
    follow: { hl: [-0.55, -0.45, -0.20], fr: [0.18, 0.10, -0.16], fl: [-0.22, 0.42, 0.10] },
  },
  ...OWN_OF,
}

export const movePose = (h: HeroId, m: MoveName, side = 1): Params => cached(`${m}:${h}:${side > 0 ? 1 : -1}`, () => {
  const p = pose(STANCE[h], { ...MOVES[m], ...OWN[h][m] })
  return side > 0 ? p : mirror(p)
})
/** Winning: each hero ends a match in an own way. t = seconds. */
const WIN: Record<HeroId, [Key, Key]> = {
  ember: [{ p: [0, -0.2, 0], pr: [0.2, 0, 0], s: [0.3, 0, 0], hr: [-0.05, -0.2, 0.3], g: [1, 1] }, { p: [0, 0, 0.04], pr: [-0.05, -0.15, 0], s: [-0.18, -0.1, 0], h: [-0.18, 0, 0.1], hr: [0.12, 1.0, 0.05], er: [0.9, 0, 0], wr: [1.2, 0], hl: [-0.38, -0.55, 0.05], el: [-1, 0, -0.3], g: [1, 1], fl: [-0.24, 0, 0.12], tl: [0, 0.25], fr: [0.24, 0, -0.08], tr: [0, -0.4] }],
  tide: [{ p: [0, -0.1, 0], pr: [0, -0.4, 0], hr: [0.3, 0.5, 0.3], hl: [-0.5, 0.1, 0.4], g: [-0.8, -0.8] }, { p: [0.03, -0.01, 0], pr: [0, 0.10, 0.04], s: [0, -0.1, -0.04], h: [0.06, 0, -0.08], hr: [-0.42, -0.20, 0.34], er: [0.9, -0.6, -0.2], wr: [-1.6, 0.2], hl: [0.42, -0.24, 0.40], el: [-0.9, -0.6, -0.1], wl: [-1.6, 0.2], g: [0, 0], fl: [-0.10, 0, 0.14], tl: [0, 0.35], fr: [0.12, 0, -0.04], tr: [0, -0.3] }],
  gale: [{ p: [0, -0.3, 0], pr: [0.2, 0, 0], s: [0.3, 0, 0], g: [0, 0] }, { p: [-0.03, 0, 0], pr: [0, -0.35, -0.04], s: [-0.08, 0.1, 0.05], h: [-0.05, 0, 0.12], hr: [0.05, 0.30, 0.30], er: [1, 0.1, -0.2], wr: [0.8, 0.3], hl: [-0.10, 0.12, 0.88], el: [-0.6, -0.8, 0], wl: [0.4, 0.2], g: [-0.2, 1], fl: [-0.16, 0, 0.10], tl: [0, 0.2], fr: [0.10, 0.05, 0.02], tr: [0.7, -0.4], kr: 0.3 }],
  boulder: [{ p: [0, -0.2, 0], pr: [0.1, 0, 0], s: [0.2, 0, 0], hr: [0.2, -0.4, 0.4], hl: [-0.2, -0.4, 0.4], g: [1, 1] }, { p: [0, -0.06, 0], pr: [-0.05, 0, 0], s: [-0.20, 0, 0], h: [-0.10, 0, 0], hr: [0.42, 0.40, 0.18], er: [1, -0.15, 0], wr: [1.6, 0], hl: [-0.42, 0.40, 0.18], el: [-1, -0.15, 0], wl: [1.6, 0], g: [1, 1], fl: [-0.40, 0, 0.04], tl: [0, 0.45], fr: [0.40, 0, -0.04], tr: [0, -0.45], kl: 0.4, kr: 0.4 }],
  ...WIN_OF,
}
export function victoryPose(o: Params, h: HeroId, t: number): Params {
  const a = cached(`win0:${h}`, () => pose(STANCE[h], WIN[h][0])), b = cached(`win1:${h}`, () => pose(STANCE[h], WIN[h][1]))
  if (t < 0.35) return lerpParams(o, STANCE[h], a, smooth(t / 0.35))
  lerpParams(o, a, b, snap((t - 0.35) / 0.4))
  o[AT.p + 1]! += 0.012 * Math.sin(t * 2.6)
  o[AT.s]! += 0.03 * Math.sin(t * 2.6)
  return o
}

/** Life in the idle stance. Small, slow, different per hero. */
export function idlePose(o: Params, h: HeroId, t: number): Params {
  o.set(STANCE[h])
  const br = Math.sin(t * (h === 'boulder' ? 1.7 : 2.3))
  if (h === 'ember') {
    // bounces on his toes like a boxer
    const b = Math.abs(Math.sin(t * 4.2))
    o[AT.p + 1]! += 0.055 * b - 0.02
    o[AT.fl + 1]! += 0.035 * Math.max(0, b - 0.45)
    o[AT.fr + 1]! += 0.035 * Math.max(0, b - 0.45)
    o[AT.p]! += 0.03 * Math.sin(t * 2.1)
    o[AT.pr + 1]! += 0.07 * Math.sin(t * 2.1)
    o[AT.hl + 1]! += 0.05 * Math.sin(t * 4.2 + 0.6)
    o[AT.hr + 1]! += 0.04 * Math.sin(t * 4.2 + 1.4)
    o[AT.hl + 2]! += 0.05 * Math.sin(t * 2.1)
  } else if (h === 'tide') {
    // her hands draw slow circles
    const w = t * 1.35
    o[AT.hl]! += 0.09 * Math.sin(w)
    o[AT.hl + 1]! += 0.09 * Math.cos(w)
    o[AT.hr]! += 0.08 * Math.sin(w + 2.2)
    o[AT.hr + 1]! += 0.08 * Math.cos(w + 2.2)
    o[AT.wl + 1]! += 0.25 * Math.sin(w + 0.8)
    o[AT.p]! += 0.045 * Math.sin(w * 0.5)
    o[AT.p + 1]! += 0.014 * br
    o[AT.pr + 1]! += 0.06 * Math.sin(w * 0.5)
  } else if (h === 'gale') {
    // sways as if a breeze holds him
    o[AT.p + 1]! += 0.03 * Math.sin(t * 1.9)
    o[AT.p]! += 0.04 * Math.sin(t * 1.15)
    o[AT.pr + 2]! += 0.04 * Math.sin(t * 1.15)
    o[AT.hl]! += 0.05 * Math.sin(t * 1.5)
    o[AT.hl + 1]! += 0.06 * Math.sin(t * 1.9 + 0.7)
    o[AT.h + 2]! += 0.05 * Math.sin(t * 1.15 + 1)
    for (const f of [AT.fl, AT.fr]) o[f + 1]! += 0.012 + 0.012 * Math.sin(t * 1.9)
  } else if (h === 'volt') {
    // never still: quick small hops, the low hand shakes the current out
    const b = Math.abs(Math.sin(t * 5.2)), z = Math.max(0, Math.sin(t * 1.7)) ** 6
    o[AT.p + 1]! += 0.045 * b - 0.015
    o[AT.fl + 1]! += 0.03 * Math.max(0, b - 0.5)
    o[AT.fr + 1]! += 0.03 * Math.max(0, b - 0.5)
    o[AT.pr + 1]! += 0.05 * Math.sin(t * 2.6)
    o[AT.hr]! += 0.018 * z * Math.sin(t * 47)
    o[AT.hr + 1]! += 0.03 * Math.sin(t * 5.2 + 1) + 0.018 * z * Math.sin(t * 53)
    o[AT.hl + 1]! += 0.04 * Math.sin(t * 2.6 + 0.7)
    o[AT.h + 2]! += 0.05 * Math.sin(t * 2.6)
  } else if (h === 'umbra') {
    // slow as smoke; the fingers of the front hand open and close
    o[AT.p + 1]! += 0.016 * Math.sin(t * 1.3)
    o[AT.p]! += 0.02 * Math.sin(t * 0.8)
    o[AT.hl + 1]! += 0.05 * Math.sin(t * 1.3 + 0.8)
    o[AT.hl]! += 0.03 * Math.sin(t * 0.9)
    o[AT.g + 1]! += 0.25 * Math.sin(t * 1.6)
    o[AT.hr + 1]! += 0.03 * Math.sin(t * 1.1)
    o[AT.h + 2]! += 0.05 * Math.sin(t * 0.7)
  } else {
    // heavy breath, the shoulders rise, sometimes he rolls them
    o[AT.p + 1]! += 0.018 * br
    o[AT.s]! += -0.05 * br
    o[AT.hr + 1]! += 0.04 * br
    o[AT.hl + 1]! += 0.04 * br
    const roll = Math.max(0, Math.sin(t * 0.6)) ** 8
    o[AT.s + 1]! += 0.16 * roll * Math.sin(t * 5)
    o[AT.h + 2]! += 0.14 * roll * Math.sin(t * 5)
  }
  o[AT.s]! += 0.02 * br
  o[AT.h]! -= 0.02 * br
  // in a fight nobody stands like a statue
  const st = STANCE[h]
  for (let i = 0; i < AT.fr; i++) o[i] = st[i]! + (o[i]! - st[i]!) * 1.45
  return o
}
export { airborne, smooth, snap }
