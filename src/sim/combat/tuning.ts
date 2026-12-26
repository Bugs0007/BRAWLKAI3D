// Combat numbers from docs/specs/combat-tuning.json (read only). Per-hero scale
// numbers come from the hero's data file (src/data/heroes/<id>.ts, stats).
import spec from '../../../docs/specs/combat-tuning.json'
import { heroDef } from '../../data/heroes'
import type { HeroId } from '../movement/tuning'

export const combat = spec
export type HeroCombat = { attack_speed: number; damage: number; reach: number; knockback: number; poise: number; hp: number }
export const heroCombat = (h: HeroId): HeroCombat => heroDef(h).stats
/** All health in a match (hero HP, form layers, healing) is the number in the data times this: longer fights. */
export const HP_K = spec.hp_scale
export const heroHp = (h: HeroId): number => Math.round(heroDef(h).stats.hp * HP_K)
/** seconds to whole ticks (60 Hz) */
export const ticks = (s: number): number => Math.max(1, Math.round(s * 60))
