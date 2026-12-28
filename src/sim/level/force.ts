// How hard a blow hits the world. A building has weight: a punch of a fighter in base form cracks a wall and takes chips off it, but it
// does not bring the wall down. Every form is stronger, abilities break walls, and a super throws a whole ruin apart.
// force: 0.3 light punch, 1 heavy blow, 2-4 ability, 5 body that flies in, 10+ super. The picture reads the same number (render/world/ruin.ts).
import { formLevel } from '../abilities/forms'
import type { Fighter } from '../fighter'

export const FORCE = { ability: 2.2, perForm: 0.7, super: 11, superForm: 1.6 } as const
/** share of the damage of a melee blow that goes into a building, by form */
const BLOW = [0.38, 0.62, 0.9, 1.2, 1.6]

export function meleeForce(f: Fighter, heavy: boolean): { force: number; k: number } {
  const l = formLevel(f)
  return { force: 0.3 + 0.38 * l + (heavy ? 0.55 : 0), k: (BLOW[l] ?? 1.6) * (heavy ? 1.25 : 1) }
}
/** big: a super */
export const castForce = (f: Fighter, big: boolean, dmg: number): number => {
  const l = formLevel(f)
  return big ? FORCE.super + FORCE.superForm * l : FORCE.ability + FORCE.perForm * l + Math.min(2.5, dmg * 0.035)
}
/** The part of the health of a wall that a weak blow can never take. */
export const holds = (force: number): number => (force < 0.55 ? 0.4 : force < 0.8 ? 0.18 : 0)
