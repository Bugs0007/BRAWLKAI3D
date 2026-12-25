// Remembers a fight while it runs: its start, and the keys when a person plays. At the end the replay goes on the shelf by itself.
import type { Intent } from '../../sim/input'
import { snapshotHash, type World, type WorldSetup } from '../../sim/world'
import { keep, packIntents, SIM_VERSION, type Recipe } from './tape'

export class Recorder {
  private readonly keys: Intent[] = []
  private readonly human: boolean
  /** the replay, once the fight is over */
  recipe: Recipe | null = null

  constructor(private readonly setup: WorldSetup) {
    this.human = !setup.fighters[0]?.bot
  }

  /** One tick has run with this intent of fighter 0. */
  tick(w: World, me: Intent): void {
    if (this.recipe || w.tick > 12 * 3600) return
    if (this.human) this.keys.push({ ...me })
    if (w.winner < 0) return
    const kills = (team: number): number => w.fighters.filter(f => f.team === team && f.clone === 0).reduce((a, f) => a + f.kills, 0)
    this.recipe = {
      id: Math.random().toString(36).slice(2, 9), v: SIM_VERSION, setup: this.setup, when: Date.now(), ticks: w.tick, hash: snapshotHash(w),
      kills: [kills(w.fighters[0]!.team), kills(w.fighters[1]?.team ?? 1)], win: w.winner, ...(this.human ? { keys: packIntents(this.keys) } : {}),
    }
    keep(this.recipe)
  }
}

/** Only a duel has a film: the crew follows two. */
export const filmed = (s: WorldSetup): boolean => s.fighters.length === 2 && s.fighters[0]!.team !== s.fighters[1]!.team
