// Bot balance survey: every hero pair, both spawn sides, many seeds, bots only.
// Run: npm run survey   (writes test-results/balance-survey.md)
// A match ends at 3 kills or 90 s. Win = more kills. Output is win rate per hero.
import { mkdirSync, writeFileSync } from 'node:fs'
import { it } from 'vitest'
import { NO_INPUT } from '../src/sim/input'
import type { HeroId } from '../src/sim/movement/tuning'
import { PLAYABLE } from '../src/data/heroes'
import { createWorld, step } from '../src/sim/world'
import { moveCfg } from '../src/sim/combat/moves'

if (process.env.NOMOVES) moveCfg.on = false // the 'before' run: old shared light string

/** the heroes that players see; HEROES=ember,volt for a few of them */
const HERO_IDS = (process.env.HEROES?.split(',') ?? PLAYABLE) as HeroId[]
const SEEDS = Number(process.env.SEEDS ?? 16)
const SKILL = Number(process.env.SKILL ?? 100)
/** SKILLB: level of the second one, to compare levels with the same hero */
const SKILLB = Number(process.env.SKILLB ?? SKILL)
const MAX = Number(process.env.SEC ?? 90) * 60
/** the map of a real match; MAP=test for the flat one */
const MAP = process.env.MAP ?? 'sky-temple'

let timeouts = 0
let matches = 0
function match(a: HeroId, b: HeroId, seed: number): 0 | 1 | 2 {
  const w = createWorld({ seed, ...(MAP === 'test' ? {} : { map: MAP }), fighters: [{ hero: a, bot: SKILL, team: 0, spawn: 0 }, { hero: b, bot: SKILLB, team: 1, spawn: 4 }] } as never)
  const idle = [NO_INPUT, NO_INPUT]
  for (let t = 0; t < MAX; t++) {
    step(w, idle)
    if (w.fighters[0]!.kills >= 3 || w.fighters[1]!.kills >= 3) break
  }
  const [x, y] = [w.fighters[0]!, w.fighters[1]!]
  matches++
  if (x.kills < 3 && y.kills < 3) timeouts++
  if (x.kills === y.kills) return x.hp === y.hp ? 0 : x.hp + x.formHp > y.hp + y.formHp ? 1 : 2
  return x.kills > y.kills ? 1 : 2
}

it('survey', () => {
  const wins: Record<string, number> = {}
  const games: Record<string, number> = {}
  const pair: Record<string, number> = {}
  for (const h of HERO_IDS) wins[h] = games[h] = 0
  for (const a of HERO_IDS)
    for (const b of HERO_IDS) {
      if ((a === b) !== (SKILL !== SKILLB)) continue
      let aw = 0
      for (let s = 1; s <= SEEDS; s++) {
        const r = match(a, b, s * 7919 + Number(process.env.OFF ?? 0))
        games[a]!++
        games[b]!++
        if (r === 1) (wins[a]!++, aw++)
        else if (r === 2) wins[b]!++
      }
      pair[`${a}>${b}`] = aw / SEEDS
    }
  const lines = ['# Bot balance survey', '', `Seeds per ordered pair: ${SEEDS}. Skill ${SKILL}. Match ends at 3 kills or 90 s.`, '', '| hero | win rate |', '|---|---|']
  for (const h of HERO_IDS) lines.push(`| ${h} | ${((wins[h]! / games[h]!) * 100).toFixed(0)}% |`)
  lines.push('', `Matches that hit the 90 s limit: ${timeouts} of ${matches}.`)
  lines.push('', '| row beats col (row spawns first) | ' + HERO_IDS.join(' | ') + ' |', '|---|' + HERO_IDS.map(() => '---').join('|') + '|')
  for (const a of HERO_IDS) lines.push(`| ${a} | ` + HERO_IDS.map(b => (pair[`${a}>${b}`] === undefined ? '-' : `${Math.round(pair[`${a}>${b}`]! * 100)}%`)).join(' | ') + ' |')
  mkdirSync('test-results', { recursive: true })
  writeFileSync(process.env.OUT ?? (process.env.NOMOVES ? 'test-results/balance-survey-before.md' : 'test-results/balance-survey.md'), lines.join('\n') + '\n')
})
