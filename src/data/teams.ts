// Teams of the watch mode: the viewer puts any fighters into any teams. In the address: teams=ember,gale.tide,boulder.gale
// (a dot between teams, a comma between fighters). Up to four teams, up to eight fighters.
import { HERO_DEFS } from './heroes'

export const MOST_TEAMS = 4, MOST_IN_TEAM = 4, MOST_FIGHTERS = 8
export type TeamLook = { id: string; name: string; color: string; rgb: [number, number, number] }
export const TEAMS: readonly TeamLook[] = [
  { id: 'red', name: 'RED TEAM', color: '#ff6a55', rgb: [0.95, 0.1, 0.06] },
  { id: 'blue', name: 'BLUE TEAM', color: '#5cb4ff', rgb: [0.06, 0.36, 1] },
  { id: 'green', name: 'GREEN TEAM', color: '#7be07a', rgb: [0.12, 0.75, 0.2] },
  { id: 'gold', name: 'GOLD TEAM', color: '#ffd34d', rgb: [1, 0.6, 0.05] },
  // colours for fighters who fight alone (MATCH SETUP has four teams and ten spots)
  { id: 'violet', name: 'VIOLET', color: '#c08cff', rgb: [0.5, 0.15, 1] },
  { id: 'cyan', name: 'CYAN', color: '#5ff0e6', rgb: [0.05, 0.85, 0.8] },
  { id: 'pink', name: 'PINK', color: '#ff8fd0', rgb: [1, 0.2, 0.55] },
  { id: 'lime', name: 'LIME', color: '#c8f04a', rgb: [0.55, 0.9, 0.05] },
  { id: 'orange', name: 'ORANGE', color: '#ffa04d', rgb: [1, 0.35, 0.02] },
  { id: 'white', name: 'WHITE', color: '#eef2ff', rgb: [0.85, 0.9, 1] },
]
export const teamLook = (t: number): TeamLook => TEAMS[((t % TEAMS.length) + TEAMS.length) % TEAMS.length]!
/** How a side is called: a team by its colour, one who fights alone by his own name. */
export function sideName(all: readonly { team: number; hero: string; clone?: number }[], team: number): string {
  const in_ = all.filter(f => f.team === team && !f.clone)
  return in_.length === 1 ? HERO_DEFS[in_[0]!.hero]?.name ?? teamLook(team).name : teamLook(team).name
}
export type Roster = string[][]

/** Only fighters that are allowed, at least two teams, not too many. null: not a roster. */
export function parseTeams(s: string | null, open: readonly string[]): Roster | null {
  if (!s) return null
  const all = s.split('.').slice(0, MOST_TEAMS).map(t => t.split(',').filter(h => open.includes(h) && HERO_DEFS[h]).slice(0, MOST_IN_TEAM)).filter(t => t.length > 0)
  let n = 0
  const list = all.map(t => t.filter(() => n++ < MOST_FIGHTERS)).filter(t => t.length > 0)
  return list.length >= 2 ? list : null
}
export const writeTeams = (r: Roster): string => r.filter(t => t.length > 0).map(t => t.join(',')).join('.')

/** Start places: every team together, the teams as far from each other as the ring of places allows. */
export function placeTeams(r: Roster, places: number): { hero: string; team: number; spawn: number }[] {
  const used = new Set<number>(), out: { hero: string; team: number; spawn: number }[] = []
  // one of each team first, so that no big team takes the place of a small one
  for (let m = 0; m < MOST_IN_TEAM; m++) r.forEach((t, k) => {
    if (m >= t.length) return
    let s = (Math.round((k * places) / r.length) + m) % places
    while (used.has(s) && used.size < places) s = (s + 1) % places
    used.add(s)
    out.push({ hero: t[m]!, team: k, spawn: s })
  })
  return out.sort((a, b) => a.team - b.team)
}
