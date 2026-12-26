// How good the bots are. The number is the skill of a fighter's bot (sim/ai): how fast it sees, how often it finds the right answer,
// and how much of its move set it uses. MASTER knows everything: combos, launchers, air strings, grabs, slips, breaks, clashes, forms.
export type BotLevel = { id: string; name: string; skill: number; note: string }
export const BOT_LEVELS: readonly BotLevel[] = [
  { id: 'easy', name: 'EASY', skill: 25, note: 'Slow hands. Good to learn the game' },
  { id: 'normal', name: 'NORMAL', skill: 50, note: 'Fights back, and makes mistakes' },
  { id: 'hard', name: 'HARD', skill: 75, note: 'Quick, and punishes your mistakes' },
  { id: 'master', name: 'MASTER', skill: 100, note: 'Uses the whole move set as well as it can be used' },
]
const KEY = 'bk3d.bots'
/** Bots against you: NORMAL until you choose. Bots against bots (watch): MASTER until you choose. */
export function botLevel(watch: boolean): BotLevel {
  let id: string | null = null
  try {
    id = localStorage.getItem(watch ? KEY + '.watch' : KEY)
  } catch {
    /* private mode */
  }
  return BOT_LEVELS.find(l => l.id === id) ?? BOT_LEVELS[watch ? 3 : 1]!
}
export function saveBotLevel(watch: boolean, id: string): void {
  try {
    localStorage.setItem(watch ? KEY + '.watch' : KEY, id)
  } catch {
    /* private mode */
  }
}
