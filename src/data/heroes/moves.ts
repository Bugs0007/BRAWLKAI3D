// Basic move data (M4). Every hero has its own MoveSet in its data file.
// A move is a timeline: hit keyframes sweep a capsule along a hand, foot or
// weapon path in FIGHTER SPACE (x right, y up from the feet, z forward, metres).
// The sim sweeps the capsule every tick; the render plays the matching animation.
// Pure data and pure helpers: no three.js, no browser API.

/** The kinds of basic move. `light` is a string of steps. */
export type MoveKind = 'light' | 'heavy' | 'airLight' | 'dashAtk' | 'launcher' | 'slam' | 'counter'

/** Pose style the render plays. One style, many looks: the limb and the path decide. */
export type AtkStyle =
  | 'jab' // straight punch (limb arm)
  | 'hook' // arc punch
  | 'uppercut'
  | 'overhead' // two hand chop / smash
  | 'kickFront'
  | 'kickRound'
  | 'kickAxe' // heel drop
  | 'kickSweep' // low spin kick
  | 'slashH' // horizontal sword arc
  | 'slashV' // vertical sword chop
  | 'slashUp' // rising slash
  | 'thrust' // forward stab
  | 'spin' // full body turn
  | 'palm' // open hand ki strike
  | 'kiBlast' // both hands push
  | 'stomp' // down slam
  | 'flurry' // quick alternating punches
  | 'dive' // flying strike

export const ATK_STYLES: AtkStyle[] = ['jab', 'hook', 'uppercut', 'overhead', 'kickFront', 'kickRound', 'kickAxe', 'kickSweep', 'slashH', 'slashV', 'slashUp', 'thrust', 'spin', 'palm', 'kiBlast', 'stomp', 'flurry', 'dive']

export type Vec3 = [number, number, number]

/** One hit keyframe: a capsule from `base` to the moving `tip`, active from t0 to t1. */
export type Hit = {
  /** seconds from move start */
  t0: number
  t1: number
  /** tip position at t0 and at t1 (fighter space) */
  from: Vec3
  to: Vec3
  /** base of the capsule (shoulder or hip); default [0, 1.2, 0.1] */
  base?: Vec3
  /** capsule radius (m) */
  r: number
  damage: number
  /** launch speed in m/s along the push direction (the old knockback meaning) */
  kb: number
  /** extra upward speed (m/s) */
  up?: number
  /** hit stop in seconds (both fighters freeze) */
  stop?: number
  /** stagger seconds when the hit does not launch */
  stun?: number
  /** pierces armour like the old third hit */
  heavy?: boolean
  /** spike: push down hard (slam); the victim is thrown into the ground */
  down?: boolean
  /** push direction: 'away' (default, from the attacker), 'fwd' (along attacker facing), 'up' */
  dir?: 'away' | 'fwd' | 'up'
  /** rise: a launcher sets this; the victim goes up and juggle starts */
  limb?: 'rh' | 'lh' | 'rf' | 'lf' | 'weapon' | 'body'
}

/** A cancel window: from `from` to `to` seconds, the move may cancel into `into`. */
export type Cancel = {
  from: number
  to: number
  /** needs the move to have connected (default true) */
  onHit?: boolean
  into: MoveKind[]
}

export type Move = {
  name: string
  kind: MoveKind
  style: AtkStyle
  /** total seconds, hit start to full recovery */
  dur: number
  hits: Hit[]
  /** forward speed (m/s) held for `lungeT` seconds from the start */
  lunge?: number
  lungeT?: number
  /** movement scale while the move runs (0 = rooted); default 0.3 */
  move?: number
  /** cancel windows */
  cancels?: Cancel[]
  /** in the air: held up (gravity scale) while the move runs; default 1 */
  grav?: number
  /** start window where the fighter cannot be hit by other fighters (seconds), for counters */
  armor?: number
  /** the moves a string step may follow: (light steps only) seconds to press again; default 0.45 */
  chain?: number
}

export type MoveSet = {
  /** the light string, step 0.. n-1 */
  light: Move[]
  heavy: Move
  airLight: Move
  dashAtk: Move
  launcher: Move
  slam: Move
  counter: Move
}

export const MOVE_KINDS: MoveKind[] = ['light', 'heavy', 'airLight', 'dashAtk', 'launcher', 'slam', 'counter']

const BASE: Vec3 = [0, 1.2, 0.1]
export const baseOf = (h: Hit): Vec3 => h.base ?? BASE

/** Seconds to ticks. */
export const tk = (s: number): number => Math.round(s * 60)

// --- builders: short ways to write moves ----------------------------------------
type HitArgs = Partial<Hit> & { t0: number; t1: number; from: Vec3; to: Vec3; damage: number; kb: number }
/** A hit with defaults: radius 0.4, hit stop 0.06, stun 0.3. */
export const hit = (a: HitArgs): Hit => ({ r: 0.4, stop: 0.06, stun: 0.3, ...a })

type MoveArgs = Partial<Move> & { name: string; style: AtkStyle; dur: number; hits: Hit[] }
export const mv = (kind: MoveKind, a: MoveArgs): Move => ({ kind, ...a })

// --- frame data (computed from the timeline; used by the training panel and docs) ---
export type FrameData = { startup: number; active: number; recovery: number; damage: number; launch: number; total: number }

export function frameData(m: Move): FrameData {
  let t0 = Infinity
  let t1 = 0
  let dmg = 0
  let kb = 0
  for (const h of m.hits) {
    t0 = Math.min(t0, h.t0)
    t1 = Math.max(t1, h.t1)
    dmg += h.damage
    kb = Math.max(kb, h.kb)
  }
  if (!isFinite(t0)) t0 = 0
  const total = tk(m.dur)
  const startup = tk(t0)
  const active = Math.max(1, tk(t1) - startup)
  return { startup, active, recovery: Math.max(0, total - startup - active), damage: dmg, launch: kb, total }
}

/** All moves of a set with their slot names, for tables and tests. */
export function listMoves(ms: MoveSet): { slot: string; move: Move }[] {
  const out: { slot: string; move: Move }[] = ms.light.map((m, i) => ({ slot: `light${i + 1}`, move: m }))
  out.push({ slot: 'heavy', move: ms.heavy }, { slot: 'airLight', move: ms.airLight }, { slot: 'dashAtk', move: ms.dashAtk }, { slot: 'launcher', move: ms.launcher }, { slot: 'slam', move: ms.slam }, { slot: 'counter', move: ms.counter })
  return out
}

/** The move for a kind and index. */
export function moveOf(ms: MoveSet, kind: MoveKind, idx: number): Move {
  return kind === 'light' ? ms.light[Math.min(idx, ms.light.length - 1)]! : ms[kind]
}
