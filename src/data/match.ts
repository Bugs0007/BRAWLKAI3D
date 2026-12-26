// MATCH SETUP: ten spots. Each one is empty, the player or a bot, with a fighter, a team, a skill and a form. The whole match stands in
// the address, so a reload, a rematch and a link give the same match:
//   ?mode=match&s=you.ember.1.0-75.tide.2.0-100.any.0.2&ko=5        who . fighter . team (0 = alone, 1 to 4) . form
import { HERO_DEFS } from './heroes'
import type { RuleKind } from '../sim/rules'

export const SPOTS = 10
export const KO_CHOICES = [1, 3, 5, 10, 20] as const
export type Who = 'empty' | 'you' | 'bot'
export type Spot = { who: Who; /** a fighter id, or 'any' */ hero: string; /** 0 = alone, 1..4 */ team: number; skill: number; form: number }
/** the rules that a match with spots can have (SURVIVAL has its own fighters) */
export const MATCH_RULES = ['ko', 'death', 'royale', 'hill'] as const satisfies readonly RuleKind[]
export type MatchRule = (typeof MATCH_RULES)[number]
export const matchRule = (s: string | null | undefined): MatchRule => (MATCH_RULES as readonly string[]).includes(s ?? '') ? (s as MatchRule) : 'ko'
/** ready-made: you against so many bots */
export const QUICK: Partial<Record<RuleKind, number>> = { royale: 7, death: 5, hill: 3, waves: 5 }
export type MatchCfg = { spots: Spot[]; ko: number; map: string; rule: MatchRule }
export const MOST_FORM = 4

export const emptySpot = (i: number, open: readonly string[]): Spot => ({ who: 'empty', hero: open[i % open.length]!, team: 0, skill: 50, form: 0 })

export function defaultMatch(open: readonly string[], hero = open[0]!): MatchCfg {
  const spots = Array.from({ length: SPOTS }, (_, i) => emptySpot(i, open))
  spots[0] = { ...spots[0]!, who: 'you', hero }
  for (let i = 1; i < 4; i++) spots[i] = { ...spots[i]!, who: 'bot', hero: open.filter(h => h !== hero)[i - 1] ?? open[0]! }
  return { spots, ko: 5, map: 'sky-temple', rule: 'ko' }
}

export const active = (c: Pick<MatchCfg, 'spots'>): Spot[] => c.spots.filter(s => s.who !== 'empty')
/** Nobody plays: it is a fight to watch. */
export const watched = (c: MatchCfg): boolean => !c.spots.some(s => s.who === 'you')

/** Why it cannot start. null: ready. */
export function problem(c: Pick<MatchCfg, 'spots'>): string | null {
  const a = active(c)
  if (a.length < 2) return 'PUT IN TWO FIGHTERS'
  if (a.every(s => s.team > 0 && s.team === a[0]!.team)) return 'ALL ARE IN ONE TEAM'
  return null
}

const num = (v: string | undefined, lo: number, hi: number, or: number): number => {
  const n = Number(v)
  return v === undefined || v === '' || !Number.isFinite(n) ? or : Math.round(Math.min(hi, Math.max(lo, n)))
}

export const writeMatch = (c: Pick<MatchCfg, 'spots'>): string => active(c).map(s => `${s.who === 'you' ? 'you' : s.skill}.${s.hero}.${s.team}.${s.form}`).join('-')

/** Only what is allowed. null: no match in it. */
export function parseMatch(s: string | null, open: readonly string[]): Spot[] | null {
  if (!s) return null
  let me = false
  const out: Spot[] = []
  for (const part of s.split('-').slice(0, SPOTS)) {
    const [who, hero, team, form] = part.split('.')
    if (!hero || (hero !== 'any' && !(open.includes(hero) && HERO_DEFS[hero]))) continue
    const you: boolean = who === 'you' && !me
    if (you) me = true
    out.push({ who: you ? 'you' : 'bot', hero, team: num(team, 0, 4, 0), skill: num(who, 5, 100, 50), form: num(form, 0, MOST_FORM, 0) })
  }
  return problem({ spots: out }) === null ? out : null
}

export type Placed = { hero: string; bot: number; team: number; spawn: number; form: number }
/**
 * The fighters of the match. The player is the first one. A team has the number of its colour (0..3); who fights alone gets a number
 * that no team has. Every team stands together, the sides are as far from each other as the ring of `places` allows.
 */
export function placeMatch(spots: readonly Spot[], open: readonly string[], seed: number, places = 8): Placed[] {
  // 'any': the same seed gives the same fighter
  let r = (Math.abs(seed) % 2147483646) + 1
  const any = (): string => open[(r = (r * 16807) % 2147483647) % open.length]!
  const list = [...spots].filter(s => s.who !== 'empty').sort((a, b) => Number(b.who === 'you') - Number(a.who === 'you'))
  const taken = new Set(list.filter(s => s.team > 0).map(s => s.team - 1))
  let next = 0
  const out = list.map(s => {
    let team = s.team - 1
    if (s.team === 0) {
      while (taken.has(next)) next++
      taken.add(team = next)
    }
    return { hero: s.hero === 'any' ? any() : s.hero, bot: s.who === 'you' ? 0 : s.skill, team, spawn: 0, form: s.form }
  })
  const sides = [...new Set(out.map(f => f.team))], n = out.length, ring = Math.max(places, n)
  const used = new Map<number, number>()
  let before = 0
  sides.forEach((t, k) => {
    out.filter(f => f.team === t).forEach((f, i) => {
      const at = Math.floor(((Math.round(before + (k * (ring - n)) / sides.length) + i) * places) / ring) % places, again = used.get(at) ?? 0
      used.set(at, again + 1)
      f.spawn = at + places * again
    })
    before += out.filter(f => f.team === t).length
  })
  return out
}

/** Other fighters in the same spots (the end screen of WATCH). */
export const remix = (spots: readonly Spot[], open: readonly string[], rnd: () => number = Math.random): Spot[] => spots.map(s => ({ ...s, hero: open[Math.floor(rnd() * open.length)]! }))
