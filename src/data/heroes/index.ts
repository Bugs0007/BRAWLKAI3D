// Hero registry. Every file in this folder (except types, look, index) is a hero:
// drop in a new file that exports a HeroDef and it appears in the game.
import type { HeroDef } from './types'

const mods = import.meta.glob<Record<string, unknown>>(['./*.ts', '!./index.ts', '!./types.ts', '!./look.ts', '!./moves.ts'], { eager: true })

export const HERO_DEFS: Record<string, HeroDef> = {}
for (const path of Object.keys(mods).sort()) {
  for (const v of Object.values(mods[path]!)) {
    const d = v as HeroDef
    if (d && typeof d === 'object' && typeof d.id === 'string' && d.look) HERO_DEFS[d.id] = d
  }
}

/** Ids in a stable order: the Elementalists first, then A to Z. */
const FIRST = ['ember', 'tide', 'boulder', 'gale', 'volt', 'umbra']
export const HERO_IDS: string[] = [...FIRST.filter(i => HERO_DEFS[i]), ...Object.keys(HERO_DEFS).filter(i => !FIRST.includes(i)).sort()]

/**
 * The heroes that players see. The others are not finished (models and design), so the menu, the training room and the links do not
 * offer them (Bhagath, 25 Dec 2026). They stay in the code and in the labs; `&allheroes` in the address opens them for work.
 */
export const PLAYABLE: readonly string[] = FIRST.filter(i => HERO_DEFS[i])

export function heroDef(id: string): HeroDef {
  const d = HERO_DEFS[id]
  if (!d) throw new Error(`unknown hero ${id}`)
  return d
}
