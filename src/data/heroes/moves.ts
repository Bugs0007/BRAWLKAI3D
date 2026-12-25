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
  /** the air string: step 0.. n-1, each with another limb. Without it airLight repeats */
  air?: Move[]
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
  if (kind === 'airLight' && ms.air) return ms.air[Math.min(idx, ms.air.length - 1)]!
  return kind === 'light' ? ms.light[Math.min(idx, ms.light.length - 1)]! : ms[kind]
}

/**
 * Extra seconds of build-up for each kind of blow. The strike itself stays fast. The blows inside a string flow into each other, so
 * they need almost none: the end of one is the build-up of the next. The last one and the heavy ones are the ones to read.
 */
const BUILD = { light: 0.02, finish: 0.075, heavy: 0.12, airLight: 0.028, dashAtk: 0.02, launcher: 0.06, slam: 0.07, counter: 0.03 } as const
/** The build-up that the damage was made for (slower strings, before 2026-12-25). A faster blow does not hit weaker. */
const WEIGH: Record<keyof typeof BUILD, number> = { light: 0.065, finish: 0.11, heavy: 0.15, airLight: 0.06, dashAtk: 0.03, launcher: 0.09, slam: 0.09, counter: 0.03 }

/**
 * The rhythm of a set. A blow that comes out in 4 frames cannot be read, so every blow gets a build-up that the eye can follow,
 * then the same fast strike. The damage grows with the time, so the damage per second stays the same.
 */
export function paced(ms: MoveSet, k = 1): MoveSet {
  const go = (m: Move, kind: keyof typeof BUILD): Move => {
    const d = BUILD[kind] * k, was = m.dur + WEIGH[kind] * k + 0.03
    const dur = m.dur + d + 0.03
    return {
      ...m, dur,
      hits: m.hits.map(h => ({ ...h, t0: h.t0 + d, t1: h.t1 + d, damage: Math.round(((h.damage * was) / m.dur) * 10) / 10, stun: h.stun === undefined ? undefined : h.stun + d })),
      cancels: m.cancels?.map(c => ({ ...c, from: c.from + d, to: c.to + d + 0.03 })),
      armor: m.armor === undefined ? undefined : m.armor + d,
      chain: m.chain === undefined ? undefined : m.chain + 0.06,
    }
  }
  const n = ms.light.length
  return {
    light: ms.light.map((m, i) => go(m, i === n - 1 ? 'finish' : 'light')),
    heavy: go(ms.heavy, 'heavy'),
    airLight: go(ms.airLight, 'airLight'),
    air: ms.air?.map((m, i, l) => go(m, i === l.length - 1 ? 'finish' : 'airLight')),
    dashAtk: go(ms.dashAtk, 'dashAtk'),
    launcher: go(ms.launcher, 'launcher'),
    slam: go(ms.slam, 'slam'),
    counter: go(ms.counter, 'counter'),
  }
}

/** Four steps for the air, made from the air blow of the hero: same reach and power, other limb and look. */
export const airString = (m: Move, steps: { name: string; style: AtkStyle; limb: Hit['limb']; low?: boolean }[]): Move[] =>
  steps.map(q => ({ ...m, name: q.name, style: q.style, hits: m.hits.map(h => ({ ...h, limb: q.limb, ...(q.low ? { base: [0.1, 0.9, 0] as Vec3 } : {}) })) }))
