// The script of the film. It reads the whole tape first and then decides: which moments matter, from where each one is seen, where
// time slows down (before the impact, because the script knows that it comes) and which idle seconds are cut out.
// Pure data in, pure data out: no three.js, no clock, no chance. The same fight always gives the same film.
import { ACT } from '../../sim/fighter'
import type { Tape, TapeEvent } from './tape'

export type CutKind =
  | 'open' | 'side' | 'low' | 'orbit' | 'shoulder' | 'play' | 'eyes' | 'crane' // while they fight
  | 'launch' | 'chase' | 'catch' | 'inside' | 'land' // one is thrown
  | 'power' | 'hero' | 'over' // transformation, big attack
  | 'ruin' | 'dive' | 'ride' | 'ko' | 'winner'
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
}
export type Moment = { t0: number; t1: number; t: number; ti: number; kind: 'flight' | 'power' | 'super' | 'cast' | 'ruin' | 'dive' | 'ride' | 'dodge'; who: number; foe: number; score: number; at: [number, number, number]; through: boolean; ko: boolean; last: boolean }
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
  const thrown = tp.ev.filter(e => (e.kind === 'smash' || e.kind === 'throw' || e.kind === 'ko') && base(e.f))
  let done = -1
  for (const e of thrown) {
    if (e.t < done) continue
    const v = e.f
    let ti = -1, wall = false, house = false, at0: [number, number, number] = at(e)
    for (const q of tp.ev) {
      if (q.t <= e.t + 2 || q.t > e.t + 110) continue
      const near = Math.hypot(q.x - p(v, q.t, 0), q.y - p(v, q.t, 1), q.z - p(v, q.t, 2)) < 5
      if ((q.kind === 'through' || q.kind === 'splat') && q.f === v && (ti < 0 || (q.kind === 'through' && !wall))) {
        ti = q.t
        wall = q.kind === 'through'
        at0 = at(q)
      }
      if (q.kind === 'demolish' && (near || ti >= 0) && Math.hypot(q.x - at0[0], q.z - at0[2]) < 26) house = true
    }
    // where he comes to rest
    let rest = Math.max(e.t + 20, ti)
    while (rest < n - 1 && rest < e.t + 170 && tp.air[v]![rest]) rest++
    const ko = kos.find(k => k.f === v && Math.abs(k.t - e.t) < 40)
    const far = Math.hypot(p(v, rest, 0) - p(v, e.t, 0), p(v, rest, 2) - p(v, e.t, 2))
    if (far < 5 && !ko && ti < 0) continue
    const score = 4 + (e.kind === 'smash' ? 2 : 0) + (ti >= 0 ? 2 : 0) + (wall ? 3 : 0) + (house ? 3 : 0) + (ko ? 5 : 0) + Math.min(2, far / 20) + (ko && ko === lastKo ? 10 : 0)
    add({ t0: e.t - 26, t1: Math.max(rest, ti + 40) + (ko ? 40 : 16), t: e.t, ti, kind: 'flight', who: v, foe: base(e.src) ? e.src : other(v), score, at: at0, through: wall, ko: !!ko, last: !!ko && ko === lastKo })
    done = e.t + 40
  }
  for (const e of tp.ev) {
    if (!base(e.f)) continue
    // the first time a form wakes it is a big moment, later a smaller one
    if (e.kind === 'transform') add({ t0: e.t - 56, t1: e.t + 62, t: e.t, kind: 'power', who: e.f, score: out.some(q => q.kind === 'power' && q.who === e.f) ? 6.2 : 12, at: at(e) })
    else if (e.kind === 'cast' && (e.a === 2 || e.a === 3)) add({ t0: e.t - 4, t1: e.t + 150, t: e.t + 55, kind: 'super', who: e.f, score: 9, at: at(e) })
    else if (e.kind === 'cast' && (e.a < 2 || e.a === 4 || e.a === 5)) {
      const hit = tp.ev.find(q => q.kind === 'hitfx' && q.src === e.f && q.t > e.t + 18 && q.t < e.t + 95 && q.a > 14)
      add({ t0: e.t - 3, t1: hit ? hit.t + 16 : e.t + 62, t: hit ? hit.t : e.t + 40, kind: 'cast', who: e.f, score: hit ? 4.5 + Math.min(2, hit.a / 40) : 2.4, at: at(e) })
    } else if (e.kind === 'pound' && e.a > 4) add({ t0: e.t - 34, t1: e.t + 30, t: e.t, kind: 'dive', who: e.f, score: 5.5, at: at(e) })
    else if (e.kind === 'pad') add({ t0: e.t - 8, t1: e.t + 96, t: e.t, kind: 'ride', who: e.f, score: 3.2, at: at(e) })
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
  const end = tp.win >= 0 && lastKo ? Math.min(n - 1, lastKo.t + 255) : n - 1
  const got = pick(all.filter(q => q.t0 < end - 20), 2)

  // --- what is worth a picture: the moments, and the seconds in which they hit, cast or stand close
  const live = new Uint8Array(n)
  const mark = (a: number, b: number): void => { for (let t = Math.max(0, a); t <= Math.min(n - 1, b); t++) live[t] = 1 }
  if (length === 'best') {
    // about a minute: the best of the best, each with its beginning
    let sum = 0
    for (const q of [...got].sort((a, b) => b.score - a.score)) {
      if (!q.last && (sum > 2300 || (q.score < 6.5 && sum > 1200))) continue
      mark(q.t0 - 34, q.t1 + 10)
      sum += q.t1 - q.t0 + 44
    }
    mark(0, 60)
  } else {
    for (const e of tp.ev) if (e.kind === 'hitfx' || e.kind === 'cast' || e.kind === 'smash' || e.kind === 'throw') mark(e.t - 46, e.t + 46)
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
    if (e - t > (length === 'best' ? 24 : 110)) {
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
  for (const q of got) {
    if (gone(q.t0, q.t1)) continue
    const { t0, t1, t, ti, who, foe } = q
    switch (q.kind) {
      case 'flight': {
        const big = q.score > 9
        slow(t - 2, t + (big ? 6 : 3), big ? 0.3 : 0.45, 5, 9)
        if (ti >= 0) {
          slow(ti - 3, ti + (q.last ? 14 : q.through ? 9 : 6), q.last ? 0.12 : big ? 0.17 : 0.3, 8, big ? 28 : 16)
          const s = flip()
          if (ti - t > 34) {
            put(t0, t + 9, 'launch', who, foe, { side: s })
            put(t + 9, ti - 11, 'chase', who, foe, { side: s })
            put(ti - 11, ti + 26, 'catch', who, foe, { at: q.at, hit: ti, side: s })
          } else if (ti - t > 15) {
            put(t0, t + 6, 'launch', who, foe, { side: s })
            put(t + 6, ti + 26, 'catch', who, foe, { at: q.at, hit: ti, side: s })
          } else put(t0, ti + 26, 'catch', who, foe, { at: q.at, hit: ti, side: s })
          put(ti + 26, t1, q.ko ? 'ko' : q.through ? 'inside' : 'land', who, foe, { at: q.at, side: s })
        } else {
          const s = flip()
          put(t0, t + 9, 'launch', who, foe, { side: s })
          put(t + 9, t1, q.ko ? 'ko' : 'chase', who, foe, { side: s })
        }
        if (q.last) slow(t - 2, t + 14, 0.14, 6, 14)
        break
      }
      case 'power':
        slow(t - 1, t + 12, 0.24, 6, 26)
        put(t0, t1, 'power', who, foe)
        break
      case 'super': {
        const go = Math.min(t1 - 30, t + 8)
        put(t0, go, 'hero', who, foe)
        slow(go - 6, go + 4, 0.4, 6, 14)
        put(go, t1, 'over', who, foe)
        break
      }
      case 'cast': {
        const go = Math.min(t0 + 44, t1 - 12)
        put(t0, go, rnd() < 0.6 ? 'hero' : 'low', who, foe)
        put(go, t1, rnd() < 0.45 ? 'play' : 'over', who, foe)
        if (q.score > 5.6) slow(t - 1, t + 4, 0.42, 5, 12)
        break
      }
      case 'ruin': put(t0, t1, 'ruin', who, foe, { at: q.at }); slow(t + 6, t + 34, 0.5, 8, 24); break
      case 'dive': put(t0, t1, 'dive', who, foe, { at: q.at, hit: t }); slow(t - 1, t + 7, 0.28, 8, 16); break
      case 'ride': put(t0, t1, rnd() < 0.5 ? 'ride' : 'play', who, foe); break
      case 'dodge': slow(t - 1, t + 6, 0.35, 5, 12); break // no cut: only a breath
    }
  }
  cuts.sort((a, b) => a.t0 - b.t0)

  // --- between them: the fight itself, from behind a fighter, through his eyes, from the side, close and wide in turn
  const full: Cut[] = []
  const PLAN: CutKind[] = ['side', 'play', 'low', 'eyes', 'orbit', 'shoulder', 'play', 'side', 'eyes', 'crane']
  let k = Math.floor(rnd() * PLAN.length), turn = 0, side: 1 | -1 = 1
  const fill = (a: number, b: number): void => {
    while (b - a > 0) {
      let len = 105 + Math.floor(rnd() * 80)
      if (b - a - len < 60) len = b - a
      if (len > 230) len = Math.floor(len / 2)
      // the island jumps of a skip are cuts anyhow
      const s = skips.find(([x, y]) => (x > a && x < a + len) || (y > a && y < a + len))
      if (s) len = (s[0] > a ? s[0] : s[1]) - a
      const mid = a + len / 2, far = d(mid)
      let kind = PLAN[k++ % PLAN.length]!
      const down = tp.air[turn % 2]![Math.floor(mid)] || tp.act[turn % 2]![Math.floor(mid)] === ACT.DEAD || tp.act[turn % 2]![Math.floor(a)] === ACT.DEAD
      if (far > 16 && kind !== 'play' && kind !== 'crane') kind = rnd() < 0.5 ? 'play' : 'crane'
      if (kind === 'eyes' && (far > 12 || down || len < 60)) kind = 'shoulder'
      if (len < 40 && full.length > 0 && full[full.length - 1]!.t1 === a) {
        full[full.length - 1]!.t1 = a + len // too short for a new picture
      } else {
        if (down) turn++
        side = rnd() < 0.7 ? side : (-side as 1 | -1)
        full.push({ t0: a, t1: a + len, kind, who: turn % 2, foe: (turn + 1) % 2, side })
        turn++
      }
      a += len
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
    let calm = lastKo.t + 80
    while (calm < end - 100 && Math.abs(Y[(calm + 14) * 3 + 1]! - Y[calm * 3 + 1]!) > 0.04) calm++
    const w0 = Math.min(end - 90, Math.max(t, calm))
    if (w0 > t) fill(t, w0)
    full.push({ t0: Math.max(t, w0), t1: end, kind: 'winner', who: lastKo.f === 0 ? 1 : 0, foe: lastKo.f, side: 1 })
  } else if (t < end) fill(t, end)

  let seconds = 0
  for (let q = 0; q < end; q++) if (!skips.some(([x, y]) => q >= x && q < y)) seconds += 1 / 60 / speed[q]!
  return { cuts: full, speed, skips, from: 0, to: end, seconds: seconds + skips.length * 0.5, moments: got }
}
