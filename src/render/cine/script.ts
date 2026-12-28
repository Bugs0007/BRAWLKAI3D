// The script of the film. It reads the whole tape first and then decides: which moments matter, from where each one is seen, where
// time slows down (before the impact, because the script knows that it comes) and which idle seconds are cut out.
// Pure data in, pure data out: no three.js, no clock, no chance. The same fight always gives the same film.
import { FINALES } from '../../data/heroes/finales'
import { FILMS } from '../finale/shots'
import { ACT } from '../../sim/fighter'
import { fadePace, formPace, FADE, FORM } from '../lifepace'
import type { Tape, TapeEvent } from './tape'

export type CutKind =
  | 'calm' // most of the film: the crew of framer.ts: near, wide, from below, with cuts
  | 'open' | 'side' | 'low' | 'orbit' | 'shoulder' | 'play' | 'eyes' | 'crane' // while they fight
  | 'launch' | 'chase' | 'catch' | 'inside' | 'land' // one is thrown
  | 'power' | 'hero' | 'over' // transformation, big attack
  | 'ruin' | 'dive' | 'back' | 'wide' | 'ride' | 'ko' | 'winner'
export type Cut = {
  /** first and last tick */
  t0: number
  t1: number
  kind: CutKind
  /** the fighter it is about, and the other one */
  who: number
  foe: number
  side: 1 | -1
  /** a place that matters: where he breaks through, where the house falls */
  at?: [number, number, number]
  /** tick of the impact */
  hit?: number
  /** eyes: thrown to another island, nothing may take this picture away */
  flight?: boolean
}
export type Moment = { t0: number; t1: number; t: number; ti: number; kind: 'flight' | 'power' | 'super' | 'cast' | 'ruin' | 'dive' | 'back' | 'ride' | 'dodge' | 'clash' | 'grab'; who: number; foe: number; score: number; at: [number, number, number]; through: boolean; ko: boolean; last: boolean; /** he flies to another island */ sky?: boolean; /** the tick at which the other one leaps after him */ leap?: number }
export type Script = {
  cuts: Cut[]
  /** speed of the fight at every tick: 1 = normal */
  speed: Float32Array
  /** ticks that nobody has to see: [from, to) */
  skips: [number, number][]
  /** ticks: the film begins and ends here */
  from: number
  to: number
  /** length of the film in seconds, about */
  seconds: number
  moments: Moment[]
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x)

export function findMoments(tp: Tape): Moment[] {
  const out: Moment[] = []
  const n = tp.n, m = tp.heroes.length
  const base = (f: number): boolean => f >= 0 && f < m
  const other = (f: number): number => (f === 0 ? 1 : 0)
  const at = (e: TapeEvent): [number, number, number] => [e.x, e.y, e.z]
  const p = (i: number, t: number, k: number): number => tp.pos[i]![clamp(t, 0, n - 1) * 3 + k]!
  const kos = tp.ev.filter(e => e.kind === 'ko' && base(e.f))
  const lastKo = tp.win >= 0 ? kos[kos.length - 1] : undefined
  const add = (q: Partial<Moment> & Pick<Moment, 't0' | 't1' | 't' | 'kind' | 'who' | 'score'>): void => {
    out.push({ ti: q.t, foe: other(q.who), at: [0, 0, 0], through: false, ko: false, last: false, ...q, t0: Math.max(0, q.t0), t1: Math.min(n - 1, q.t1) })
  }
  // --- someone is thrown: from the blow to the wall, through it, and to the place where he stops
  const thrown = tp.ev.filter(e => (e.kind === 'smash' || e.kind === 'crit' || e.kind === 'throw' || e.kind === 'ko') && base(e.f))
  let done = -1
  for (const e of thrown) {
    if (e.t < done) continue
    const v = e.f
    // over the void to another island: the crash there is the point of the shot
    const sky = tp.ev.some(q => q.kind === 'sky' && q.f === v && (q.src ?? -1) >= 0 && Math.abs(q.t - e.t) < 4)
    let ti = -1, wall = false, house = false, at0: [number, number, number] = at(e)
    for (const q of tp.ev) {
      if (q.t <= e.t + 2 || q.t > e.t + (sky ? 340 : 110)) continue
      const near = Math.hypot(q.x - p(v, q.t, 0), q.y - p(v, q.t, 1), q.z - p(v, q.t, 2)) < 5
      if ((q.kind === 'through' || q.kind === 'splat') && q.f === v && (ti < 0 || (q.kind === 'through' && !wall))) {
        ti = q.t
        wall = q.kind === 'through'
        at0 = at(q)
      }
      if (sky && q.kind === 'crash' && q.f === v && !(ti > e.t + 90)) {
        ti = q.t
        at0 = at(q)
      }
      if (q.kind === 'demolish' && (near || ti >= 0) && Math.hypot(q.x - at0[0], q.z - at0[2]) < 26) house = true
    }
    // where he comes to rest
    let rest = Math.max(e.t + 20, ti)
    while (rest < n - 1 && rest < e.t + (sky ? 380 : 170) && tp.air[v]![rest]) rest++
    const ko = kos.find(k => k.f === v && Math.abs(k.t - e.t) < 40)
    const far = Math.hypot(p(v, rest, 0) - p(v, e.t, 0), p(v, rest, 2) - p(v, e.t, 2))
    if (far < 5 && !ko && ti < 0) continue
    const score = 4 + (e.kind === 'smash' ? 2 : e.kind === 'crit' ? 2.5 : 0) + (sky ? 6 : 0) + (ti >= 0 ? 2 : 0) + (wall ? 3 : 0) + (house ? 3 : 0) + (ko ? 5 : 0) + Math.min(2, far / 20) + (ko && ko === lastKo ? 10 : 0)
    add({ t0: e.t - 26, t1: Math.max(rest, ti + 40, ko ? ko.t + (ko === lastKo ? 140 : 72) : 0) + (ko ? 40 : 16), t: e.t, ti, kind: 'flight', who: v, foe: base(e.src) ? e.src : other(v), score, at: at0, through: wall, ko: !!ko, last: !!ko && ko === lastKo, sky, leap: sky ? tp.ev.find(q => q.kind === 'sky' && (q.src ?? -1) < 0 && q.f !== v && q.t > e.t && q.t < e.t + 90)?.t ?? -1 : -1 })
    done = e.t + 40
  }
  for (const e of tp.ev) {
    if (!base(e.f)) continue
    // the first time a form wakes it is a big moment, later a smaller one
    if (e.kind === 'transform') add({ t0: e.t - 56, t1: e.t + 62, t: e.t, kind: 'power', who: e.f, score: out.some(q => q.kind === 'power' && q.who === e.f) ? 13 : 15, at: at(e) })
    else if (e.kind === 'finale' && e.a === 0) {
      // a super that landed: a scene with its own camera (render/finale). The film shows all of it
      const len = FINALES[tp.heroes[e.f]!]?.len ?? 400
      const out = kos.find(k => k.f === e.src && k.t > e.t && k.t < e.t + len)?.t, to = out ? out - 30 : e.t + len
      add({ t0: e.t - 50, t1: to + (out ? 0 : 30), t: e.t, ti: to - 12, kind: 'super', who: e.f, foe: base(e.src) ? e.src : other(e.f), score: 18, at: at(e) })
    } else if (e.kind === 'cast' && e.a === 2 && tp.ev.some(q => q.kind === 'finale' && q.f === e.f && q.a === 0 && q.t > e.t && q.t < e.t + 80)) continue
    else if (e.kind === 'cast' && (e.a === 2 || e.a === 3)) add({ t0: e.t - 4, t1: e.t + 150, t: e.t + 55, kind: 'super', who: e.f, score: 9, at: at(e) })
    else if (e.kind === 'cast' && (e.a < 2 || e.a === 4 || e.a === 5)) {
      const hit = tp.ev.find(q => q.kind === 'hitfx' && q.src === e.f && q.t > e.t + 18 && q.t < e.t + 95 && q.a > 14)
      add({ t0: e.t - 3, t1: hit ? hit.t + 16 : e.t + 62, t: hit ? hit.t : e.t + 40, kind: 'cast', who: e.f, score: hit ? 4.5 + Math.min(2, hit.a / 40) : 2.4, at: at(e) })
    } else if (e.kind === 'gather') {
      // his way back into the fight: his element comes together in the sky, and he dives
      const down = tp.ev.find(q => q.kind === 'pound' && q.f === e.f && q.t > e.t && q.t < e.t + 160)
      if (down) add({ t0: e.t + 6, t1: down.t + 40, t: down.t, ti: down.t, kind: 'back', who: e.f, score: 12.5, at: at(down) })
    } else if (e.kind === 'pound' && e.a > 4 && !tp.ev.some(q => q.kind === 'gather' && q.f === e.f && q.t < e.t && q.t > e.t - 160)) add({ t0: e.t - 34, t1: e.t + 30, t: e.t, kind: 'dive', who: e.f, score: 5.5, at: at(e) })
    else if (e.kind === 'clash' && (e.a === 1 || e.a === 2)) {
      // two attacks stand against each other until everything blows up
      const end = tp.ev.find(q => q.kind === 'clash' && q.a === e.a + 2 && q.t > e.t && q.t < e.t + 140)?.t ?? e.t + 50
      add({ t0: e.t - (e.a === 2 ? 40 : 14), t1: end + 55, t: end, ti: e.t, kind: 'clash', who: e.f, score: e.a === 2 ? 14 : 9.5, at: at(e) })
    } else if (e.kind === 'grab' && e.a === 1 && (e.src ?? -1) >= 0) {
      const go = tp.ev.find(q => q.kind === 'heave' && q.f === e.f && q.t > e.t && q.t < e.t + 130)?.t ?? e.t + 40
      add({ t0: e.t - 12, t1: go + 48, t: e.t, kind: 'grab', who: e.src!, score: 5.6, at: at(e) })
    } else if (e.kind === 'pad') add({ t0: e.t - 8, t1: e.t + 96, t: e.t, kind: 'ride', who: e.f, score: 3.2, at: at(e) })
    else if (e.kind === 'slip' || e.kind === 'breakout') add({ t0: e.t - 14, t1: e.t + 26, t: e.t, kind: 'dodge', who: e.f, score: 3, at: at(e) })
  }
  for (const e of tp.ev) if (e.kind === 'demolish') {
    if (out.some(q => q.kind === 'flight' && e.t > q.t && e.t < q.t1 && Math.hypot(q.at[0] - e.x, q.at[2] - e.z) < 20)) continue
    if (out.some(q => q.kind === 'ruin' && Math.abs(q.t - e.t) < 120)) continue
    const d = (i: number): number => Math.hypot(p(i, e.t, 0) - e.x, p(i, e.t, 2) - e.z)
    add({ t0: e.t - 8, t1: e.t + 100, t: e.t, kind: 'ruin', who: d(0) < d(1) ? 0 : 1, score: 6.5, at: at(e) })
  }
  return out.sort((a, b) => a.t0 - b.t0)
}

/** The strong ones win: two moments never fight for the same second. */
function pick(all: Moment[], least: number): Moment[] {
  const got: Moment[] = []
  for (const q of [...all].filter(a => a.score >= least).sort((a, b) => b.score - a.score || a.t - b.t)) {
    let { t0, t1 } = q
    let ok = true
    for (const g of got) {
      if (t1 <= g.t0 || t0 >= g.t1) continue
      // cut a little off, but not the moment itself
      if (q.t > g.t1 + 6) t0 = Math.max(t0, g.t1)
      else if (Math.max(q.t, q.ti) + 10 < g.t0) t1 = Math.min(t1, g.t0)
      else ok = false
    }
    if (ok && t1 - t0 > 30) got.push({ ...q, t0, t1 })
  }
  return got.sort((a, b) => a.t0 - b.t0)
}

/** Seconds on the screen that every picture gets at least. The camera travels from one to the next (glide.ts) and needs time for it. */
export const REST = 3.4
/** What stays when two short pictures become one. */
const WEIGHT: Record<CutKind, number> = { winner: 20, calm: 5, ko: 16, chase: 9, eyes: 7, catch: 4, power: 15, over: 6, dive: 7, back: 14, wide: 8, ruin: 6, inside: 5, land: 4, hero: 5, launch: 3, ride: 4, open: 5, play: 3, shoulder: 2, side: 2, low: 2, orbit: 2, crane: 2 }

/**
 * Fewer and longer pictures. A film with a new angle every second gives a headache (Bhagath, 25 Dec 2026), so a short picture joins
 * the one next to it. dark: there the film jumps to another place behind a black screen, and pictures on both sides stay apart.
 */
function settle(full: Cut[], sec: (a: number, b: number) => number, dark: (t: number) => boolean): Cut[] {
  const list = full.map(c => ({ c, s: sec(c.t0, c.t1), w: (c.flight ? 3 : 1) * WEIGHT[c.kind] * Math.min(1.6, Math.max(0.3, sec(c.t0, c.t1))) }))
  for (;;) {
    let k = -1
    for (let i = 0; i < list.length; i++) if (list[i]!.c.kind !== 'winner' && list[i]!.s < REST && (k < 0 || list[i]!.s < list[k]!.s)) {
      if ((i > 0 && !dark(list[i]!.c.t0)) || (i + 1 < list.length && !dark(list[i]!.c.t1) && list[i + 1]!.c.kind !== 'winner')) k = i
    }
    if (k < 0) break
    const q = list[k]!
    const before = k > 0 && !dark(q.c.t0) ? list[k - 1]! : null, after = k + 1 < list.length && !dark(q.c.t1) && list[k + 1]!.c.kind !== 'winner' ? list[k + 1]! : null
    // to the shorter neighbour, and to the same fighter's picture first
    const cost = (o: typeof q | null): number => (o ? o.s - (o.c.kind === q.c.kind && o.c.who === q.c.who ? 3 : 0) : 1e9)
    const o = cost(before) <= cost(after) ? before! : after!
    const first = o === before ? o : q, last = o === before ? q : o
    const keep = q.w > o.w ? q : o
    list.splice(list.indexOf(first), 2, { c: { ...keep.c, t0: first.c.t0, t1: last.c.t1 }, s: q.s + o.s, w: Math.max(q.w, o.w) })
  }
  return list.map(q => q.c)
}

/** ticks of calm between two loud pictures, and around a big moment */
const BREATH = 900, AWAY = 280
/** Always shown: a knock-out, the way back, a flight to another island, a transformation, super against super. */
const great = (q: Moment): boolean => q.ko || q.last || q.sky || q.kind === 'power' || q.kind === 'back' || (q.kind === 'super' && q.score > 15) || (q.kind === 'clash' && q.score > 12)

/**
 * The eye wants to rest and take in what it saw (Bhagath, 25 Dec 2026, late): the great moments always get their picture, the other
 * loud ones only when there was calm before them. What is left out is still seen, by the calm camera.
 */
function breathe(got: Moment[]): Moment[] {
  const out = got.filter(great)
  for (const q of got.filter(a => !great(a) && a.score >= 5).sort((a, b) => b.score - a.score || a.t - b.t))
    if (out.every(o => (q.t0 > o.t1 ? q.t0 - o.t1 : o.t0 - q.t1) > (great(o) ? AWAY : BREATH))) out.push(q)
  return out.sort((a, b) => a.t0 - b.t0)
}

export type FilmLength = 'full' | 'best'

export function writeScript(tp: Tape, length: FilmLength = 'full'): Script {
  const n = tp.n
  const all = findMoments(tp)
  const speed = new Float32Array(n).fill(1)
  let seed = 0
  for (const e of tp.ev.slice(0, 60)) seed = (seed * 31 + e.t * 7 + e.f) % 100003
  const rnd = (): number => (seed = (seed * 16807 + 11) % 2147483647) / 2147483647
  const flip = (): 1 | -1 => (rnd() < 0.5 ? 1 : -1)
  const d = (t: number): number => {
    const k = clamp(t, 0, n - 1) * 3
    return Math.hypot(tp.pos[0]![k]! - tp.pos[1]![k]!, tp.pos[0]![k + 1]! - tp.pos[1]![k + 1]!, tp.pos[0]![k + 2]! - tp.pos[1]![k + 2]!)
  }
  const lastKo = [...tp.ev].reverse().find(e => e.kind === 'ko')
  const end = tp.win >= 0 && lastKo ? Math.min(n - 1, lastKo.t + 258) : n - 1
  const got = pick(all.filter(q => q.t0 < end - 20), 2)

  // --- what is worth a picture: the moments, and the seconds in which they hit, cast or stand close
  const live = new Uint8Array(n)
  const mark = (a: number, b: number): void => { for (let t = Math.max(0, a); t <= Math.min(n - 1, b); t++) live[t] = 1 }
  if (length === 'best') {
    // about a minute: the best of the best, each with its beginning
    let sum = 0
    for (const q of [...got].sort((a, b) => b.score - a.score)) {
      if (!q.last && (sum > 2500 || (q.score < 6.5 && sum > 1200))) continue
      mark(q.t0 - 80, q.t1 + 45)
      sum += q.t1 - q.t0 + 125
    }
    mark(0, 60)
  } else {
    for (const e of tp.ev) if (e.kind === 'hitfx' || e.kind === 'cast' || e.kind === 'smash' || e.kind === 'crit' || e.kind === 'throw') mark(e.t - 46, e.t + 46)
    for (const q of got) if (q.kind !== 'ride') mark(q.t0, q.t1)
    mark(0, 130)
  }
  mark(end - 200, end)
  // one ride with the wind between two islands is a good picture. Five are not
  if (length === 'full') {
    let rides = 0, lastRide = -9999
    for (const q of got) if (q.kind === 'ride' && q.t0 - lastRide > 900 && rides < 4) {
      mark(q.t0, q.t1)
      rides++
      lastRide = q.t0
    }
  }
  const skips: [number, number][] = []
  for (let t = 0; t < end;) {
    if (live[t]) { t++; continue }
    let e = t
    while (e < end && !live[e]) e++
    // a short pause stays: it is the breath between two blows
    if (e - t > (length === 'best' ? 150 : 170)) {
      const a = t + (length === 'best' ? 4 : 24), b = e - (length === 'best' ? 4 : 30)
      if (b - a > 20) skips.push([a, b])
    }
    t = e
  }
  const gone = (a: number, b: number): boolean => skips.some(([x, y]) => a >= x - 2 && b <= y + 2)

  // --- the pictures of each moment
  const cuts: Cut[] = []
  const put = (t0: number, t1: number, kind: CutKind, who: number, foe: number, o: Partial<Cut> = {}): void => {
    if (t1 - t0 >= 5) cuts.push({ t0: Math.round(t0), t1: Math.round(t1), kind, who, foe, side: flip(), ...o })
  }
  /** time slows down from a to b, and it begins `into` ticks before */
  const slow = (a: number, b: number, v: number, into = 7, out = 16): void => {
    for (let t = Math.max(0, Math.floor(a - into)); t <= Math.min(n - 1, b + out); t++) {
      const k = t < a ? (t - (a - into)) / into : t > b ? 1 - (t - b) / out : 1
      const s = k * k * (3 - 2 * k)
      speed[t] = Math.min(speed[t]!, 1 + (v - 1) * s)
    }
  }
  // a strong blow in the calm part holds the time for a blink: a stress, not a slow motion
  let beat = -999
  for (const e of tp.ev) if (e.kind === 'hitfx' && e.a > 34 && e.t - beat > 120) {
    slow(e.t, e.t + 2, 0.3, 2, 3)
    beat = e.t
  }
  // two moments belong to one fighter: his body goes, and he comes back (lifepace.ts, the same as in a match)
  for (const e of tp.ev) {
    if (e.f >= tp.heroes.length) continue
    const last = e === lastKo && tp.win >= 0
    if (e.kind === 'ko' && e.a !== 1) for (let k = 0; k < (last ? FADE.lastTo : FADE.to); k++) speed[Math.min(n - 1, e.t + k)] = Math.min(speed[Math.min(n - 1, e.t + k)]!, fadePace(k, last))
    if (e.kind === 'gather') for (let k = 0; k < FORM.to + 24; k++) speed[Math.min(n - 1, e.t + k)] = Math.min(speed[Math.min(n - 1, e.t + k)]!, formPace(k))
  }
  for (const e of tp.ev) if (e.kind === 'finale' && e.a === 0) for (const [a, b, v] of FILMS[tp.heroes[e.f]!]?.slow ?? []) for (let k = a; k < b; k++) speed[Math.min(n - 1, e.t + k)] = v
  for (const q of breathe(got)) {
    if (gone(q.t0, q.t1)) continue
    const { t0, t1, t, ti, who, foe } = q
    // he fell off the world. In that tick his body is already gone, so the picture stays with the one who is left
    if (q.ko && !q.last && tp.ev.some(e => e.kind === 'ko' && e.f === who && e.a === 1 && e.t === t)) continue
    if (q.ko) {
      // the last blow and the fall, in one picture that goes with him
      slow(t - 2, t + 12, q.last ? 0.07 : 0.1, 6, 16)
      if (ti > t + 26) slow(ti - 3, ti + 9, q.last ? 0.08 : 0.14, 8, 20)
      put(t0, t1, 'ko', who, foe, { at: q.at })
      continue
    }
    switch (q.kind) {
      case 'flight': {
        // the whole way in one still picture: the blow, the wall, the place where he stops.
        // To another island: his own eyes, from the blow to the crash. He sees the other one come after him
        slow(t - 2, t + 5, 0.35, 5, 10)
        if (ti >= 0) slow(ti - 3, ti + (q.through ? 9 : 6), 0.1, 8, 22)
        if (q.sky) put(t + 5, Math.min(t1, Math.max(t + 60, ti + 40)), 'eyes', who, foe, { flight: true })
        else put(t0, t1, 'wide', who, foe, { at: q.at, hit: ti >= 0 ? ti : t + 20 })
        break
      }
      case 'power':
        slow(t - 1, t + 12, 0.14, 6, 26)
        put(t0, t1, 'power', who, foe)
        break
      case 'super': {
        const go = Math.min(t1 - 30, t + 8)
        if (q.score < 15) slow(go - 6, go + 4, 0.4, 6, 14)
        // over his shoulder: the super leaves his own hands
        put(t0, t1, 'over', who, foe)
        break
      }
      case 'cast':
        put(t0, t1, 'over', who, foe)
        slow(t - 1, t + 4, 0.42, 5, 12)
        break
      case 'clash':
        // both of them and the ball between them, from the side
        put(t0, t1, 'side', who, foe, { hit: t })
        slow(q.ti - 2, q.ti + 8, 0.35, 5, 12)
        slow(t - 4, t + 14, 0.1, 8, 26)
        break
      case 'grab':
        put(t0, t1, 'side', who, foe)
        break
      case 'ruin': put(t0, t1, 'ruin', who, foe, { at: q.at }); slow(t + 6, t + 34, 0.5, 8, 24); break
      case 'back':
        slow(t - 3, t + 7, 0.35, 8, 14)
        put(t0, t1, 'back', who, foe, { at: q.at, hit: t })
        break
      case 'dive':
        put(t0, t1, 'dive', who, foe, { at: q.at, hit: t })
        slow(t - 1, t + 7, 0.28, 8, 16); break
    }
  }
  cuts.sort((a, b) => a.t0 - b.t0)

  // --- between them: the calm camera. In a long calm part one picture from behind a fighter or through his eyes
  const full: Cut[] = []
  let own = 0
  const fill = (a: number, b: number): void => {
    while (b - a > 0) {
      // the jumps of a skip are cuts anyhow
      const s = skips.find(([x, y]) => (x > a && x < b) || (y > a && y < b))
      let to = s ? (s[0] > a ? s[0] : s[1]) : b
      const hidden = skips.some(([x, y]) => a >= x && a < y)
      if (!hidden && to - a > 1e9) { // since 28 Dec 2026 the crew of framer.ts keeps a long part alive, no eyes in between
        // a place in the middle of it where both stand near each other
        let at = -1
        for (let q = a + 540; q < Math.min(to - 420, a + 1300) && at < 0; q += 12) {
          let ok = d(q) < 9
          for (let u = q; u < q + 300 && ok; u += 15) ok = d(u) < 14 && tp.act[0]![u] !== ACT.DEAD && tp.act[1]![u] !== ACT.DEAD
          if (ok) at = q
        }
        if (at > 0) {
          full.push({ t0: a, t1: at, kind: 'calm', who: own % 2, foe: (own + 1) % 2, side: 1 })
          full.push({ t0: at, t1: at + 310, kind: own % 3 === 1 ? 'play' : 'eyes', who: own % 2, foe: (own + 1) % 2, side: 1 })
          own++
          a = at + 310
          continue
        }
      }
      full.push({ t0: a, t1: to, kind: 'calm', who: 0, foe: 1, side: 1 })
      a = to
    }
  }
  let t = 0
  const first = Math.min(110, cuts[0]?.t0 ?? 110)
  if (first > 40) {
    full.push({ t0: 0, t1: first, kind: 'open', who: 0, foe: 1, side: 1 })
    t = first
  }
  for (const c of cuts) {
    if (c.t0 < t) c.t0 = t
    if (c.t1 - c.t0 < 5) continue
    if (c.t0 - t > 0) fill(t, c.t0)
    full.push(c)
    t = c.t1
  }
  if (tp.win >= 0 && lastKo) {
    // the winner stands on the ground again
    const Y = tp.pos[lastKo.f === 0 ? 1 : 0]!
    let calm = lastKo.t + 142 // his body is nearly gone
    while (calm < end - 100 && Math.abs(Y[(calm + 14) * 3 + 1]! - Y[calm * 3 + 1]!) > 0.04) calm++
    const w0 = Math.min(end - 90, Math.max(t, calm))
    if (w0 > t) fill(t, w0)
    full.push({ t0: Math.max(t, w0), t1: end, kind: 'winner', who: lastKo.f === 0 ? 1 : 0, foe: lastKo.f, side: 1 })
  } else if (t < end) fill(t, end)

  const calm = settle(full, (a, b) => {
    let x = 0
    for (let q = a; q < b; q++) if (!skips.some(([p, r]) => q >= p && q < r)) x += 1 / 60 / speed[q]!
    return x
  }, t => skips.some(([a, b]) => t >= a - 2 && t <= b + 2))
  let seconds = 0
  for (let q = 0; q < end; q++) if (!skips.some(([x, y]) => q >= x && q < y)) seconds += 1 / 60 / speed[q]!
  return { cuts: calm, speed, skips, from: 0, to: end, seconds: seconds + skips.length * 0.5, moments: got }
}
