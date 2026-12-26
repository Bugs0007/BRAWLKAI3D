// What a fighter feels, in a few numbers: breath, pain, fear, pride, the enemy who loads a big attack. The face (face.ts) and the body
// (Actor) both read it, so they always tell the same story. Render only: nothing here changes the fight.
import type { AnimIn, AnimState } from './machine'

const near = (dt: number, tau: number): number => 1 - Math.exp(-dt / tau)
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x))

/** What the view knows about him beside the animation input. */
export type Around = {
  /** health left 0..1 */
  hp: number
  kills: number
  /** metres to the nearest enemy, 99 = nobody */
  far: number
  /** the enemy near him loads a big attack */
  danger: boolean
  /** the enemy lies on the ground, flies away or is out */
  foeDown: boolean
  /** he flies to another island, or was hit by a critical blow */
  thrown: boolean
  /** he is in a power-up form */
  form: boolean
}
export const NOBODY: Around = { hp: 1, kills: 0, far: 99, danger: false, foeDown: false, thrown: false, form: false }

const WORK: Partial<Record<AnimState, number>> = { attack: 0.30, attack_b: 0.30, light1: 0.25, light2: 0.25, light3: 0.3, release: 0.5, cast: 0.45, cast_wind: 0.35, sprint: 0.10, flowsprint: 0.10, charge: 0.25, stagger: 0.45, knock_fly: 0.5, grab: 0.4, held: 0.5, getup: 0.4 }

export class Life {
  /** 0 rested, 1 out of breath */
  effort = 0
  /** -1 empty lungs, 1 full */
  breath = 0
  /** how deep: about 0.3 at rest, 1 when he fights for air */
  depth = 0.3
  /** hurt: 1 at the blow, runs out over seconds; a part stays when his health is low */
  pain = 0
  /** he is near his end: 0..1 */
  weak = 0
  /** he expects a big blow */
  fear = 0
  /** he has just beaten somebody or hit very hard */
  pride = 0
  /** an enemy is near: he is awake */
  alert = 0
  /** thrown to another island and afraid: how loud he shouts, 0..1. -1: no shout of his own (face.ts plays one) */
  cry = -1
  /** the seconds since the last blow that he took */
  since = 99
  private phase = Math.random() * 6
  private kills = -1
  private wasDown = false
  private lastReact = 999

  update(state: AnimState, i: AnimIn, a: Around, dt: number): void {
    if (dt <= 0) return
    const work = WORK[state] ?? 0
    this.effort = clamp01(this.effort + work * dt * 0.75 - (work > 0 ? 0 : dt * 0.13))
    this.weak += (clamp01((0.42 - a.hp) / 0.27) - this.weak) * near(dt, 0.6)
    // the breath: faster and deeper with work, and he holds it in a blow
    const load = Math.max(this.effort, this.weak * 0.75)
    this.depth += (0.28 + 0.72 * load - this.depth) * near(dt, 0.5)
    const held = state === 'cast_wind' || state === 'charge' || state === 'guard' ? 0.15 : 1
    this.phase += dt * (1.7 + 3.6 * load) * held * (1 + 0.18 * Math.sin(this.phase * 0.37))
    // in is quicker than out, and there is a rest at the bottom
    const s = Math.sin(this.phase)
    this.breath = s > 0 ? s ** 0.8 : -((-s) ** 1.5)
    const t = i.reactT ?? 999
    if (t < this.lastReact) {
      this.pain = 1
      this.since = 0
      this.pride = 0
    }
    this.lastReact = t
    this.since += dt
    this.pain += ((state === 'stagger' || state === 'knock_fly' || state === 'guard_break' ? 0.8 : 0) - this.pain) * near(dt, 1.1)
    this.fear += ((a.danger && a.far < 16 ? 1 : 0) - this.fear) * near(dt, a.danger ? 0.12 : 0.5)
    this.alert += ((a.far < 14 ? 1 : a.far < 30 ? 0.5 : 0) - this.alert) * near(dt, 0.4)
    if (this.kills >= 0 && a.kills > this.kills) this.pride = 1
    else if (a.foeDown && !this.wasDown && a.far < 40 && this.since > 0.8) this.pride = Math.max(this.pride, 0.75)
    this.kills = a.kills
    this.wasDown = a.foeDown
    this.pride *= Math.exp(-dt / 2.6)
  }
}
