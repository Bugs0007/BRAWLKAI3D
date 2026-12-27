// A room of friends: who is in it, which rules, how many bots, and the match that comes out of it.
import type { RuleKind } from '../sim/rules'
import type { WorldSetup } from '../sim/world'
import type { HeroId } from '../sim/movement/tuning'
import { placeMatch, type Spot } from './match'

export const MOST_PLAYERS = 8
export type Member = { id: string; name: string; hero: string; /** 1 or 2 in a match of two teams */ team: number; /** round trip to the host in ms */ ping: number; /** his line broke during the match: he can come back */ gone?: boolean }
export type Party = {
  code: string
  /** who sees the room in a list: everybody, only devices on the same Wi-Fi, nobody (code or link only) */
  open: 'all' | 'wifi' | 'code'
  rule: RuleKind
  ko: number
  map: string
  /** two teams, or everybody alone */
  teams: boolean
  /** fighters in the match: bots take the free places */
  size: number
  skill: number
  members: Member[]
  /** a match runs now */
  live: boolean
}
export const newParty = (code: string): Party => ({ code, open: 'all', rule: 'ko', ko: 5, map: 'sky-temple', teams: false, size: 4, skill: 50, members: [], live: false })

/** Why the match cannot start. null: ready */
export function partyProblem(p: Party): string | null {
  if (p.rule === 'waves') return null
  const n = p.members.length, all = Math.max(n, p.size)
  if (all < 2) return 'ADD A BOT, OR WAIT FOR A FRIEND'
  if (p.teams && all === n && new Set(p.members.map(m => m.team)).size < 2) return 'ALL ARE IN ONE TEAM'
  return null
}

/** The match. seats[i]: the fighter of player i. */
export function partySetup(p: Party, pool: readonly string[], seed: number, crit: number): { setup: WorldSetup; seats: number[] } {
  const people = p.members.slice(0, MOST_PLAYERS)
  if (p.rule === 'waves') {
    const foes = Array.from({ length: 5 }, (_, k) => ({ hero: pool[(k + 1) % pool.length] as HeroId, bot: p.skill, team: 1, spawn: 3 + k }))
    return { setup: { seed, crit, killLimit: 0, rule: { kind: 'waves' }, map: p.map, fighters: [...people.map((m, i) => ({ hero: m.hero as HeroId, team: 0, spawn: i })), ...foes] }, seats: people.map((_, i) => i) }
  }
  const spots: Spot[] = people.map(m => ({ who: 'bot', hero: m.hero, team: p.teams ? m.team : 0, skill: 0, form: 0 }))
  const count = [0, 0, 0]
  for (const s of spots) count[s.team]!++
  while (spots.length < Math.min(10, p.size)) {
    const team = p.teams ? (count[1]! <= count[2]! ? 1 : 2) : 0
    count[team]!++
    // a fighter that nobody has yet, if there is one
    const free = pool.filter(h => !spots.some(s => s.hero === h))
    spots.push({ who: 'bot', hero: free[0] ?? pool[(spots.length + seed) % pool.length]!, team, skill: p.skill, form: 0 })
  }
  const fighters = placeMatch(spots, pool, seed).map(f => ({ ...f, hero: f.hero as HeroId }))
  return { setup: { seed, crit, killLimit: p.ko, rule: { kind: p.rule }, map: p.map, fighters }, seats: people.map((_, i) => i) }
}
