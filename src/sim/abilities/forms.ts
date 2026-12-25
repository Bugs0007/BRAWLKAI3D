// Form ladder math. A form is a layer of form health on top of hp (30 per orb
// by default). Hero data decides what each level gives (src/data/heroes/<id>.ts).
import { heroDef } from '../../data/heroes'
import type { Form } from '../../data/heroes/types'
import { combat as C } from '../combat/tuning'
import { ACT, type Fighter } from '../fighter'

export const layerOf = (hero: string): number => (heroDef(hero).stats.formHp ?? C.form_layer_hp) * C.hp_scale
export const maxForms = (hero: string): number => Math.max(1, heroDef(hero).kit?.forms?.length ?? C.max_forms)
export const maxFormHp = (hero: string): number => layerOf(hero) * maxForms(hero)

/** Current form level 0..4 (0 = base). */
export const formLevel = (f: Pick<Fighter, 'formHp' | 'hero'>): number => (f.formHp <= 0 ? 0 : Math.ceil(f.formHp / layerOf(f.hero) - 1e-9))

export function formDef(f: Pick<Fighter, 'formHp' | 'hero'>): Form | undefined {
  const l = formLevel(f)
  return l > 0 ? heroDef(f.hero).kit?.forms?.[l - 1] : undefined
}

/** Damage multiplier of the attacker: form (hero data, or the shared +12% per level) and buffs. */
export function dmgMul(f: Fighter): number {
  const l = formLevel(f)
  const fd = formDef(f)
  const base = fd?.damage ?? 1 + C.form_damage_bonus * l
  return base * (f.bT > 0 ? f.bDmg : 1)
}
export function kbMul(f: Fighter): number {
  const fd = formDef(f)
  return (fd?.knockback ?? 1 + 0.1 * formLevel(f)) * (f.bT > 0 ? f.bKb : 1)
}
export function speedMul(f: Fighter): number {
  const fd = formDef(f)
  const st = heroDef(f.hero).stats.speed ?? 1
  return st * (fd?.speed ?? 1) * (f.bT > 0 ? f.bSpeed : 1) * (f.slowT > 0 ? 0.5 : 1)
}
export function canFly(f: Fighter): boolean {
  return f.bT > 0 && f.bFly ? true : heroDef(f.hero).stats.flies === true || formDef(f)?.fly === true
}
/** Share of damage a reflected shot keeps, or -1 when the guard does not reflect. */
export function reflectKeep(f: Fighter): number {
  const fd = formDef(f)
  if (fd?.reflect !== undefined) return fd.reflect
  return f.bT > 0 && f.bReflect > 0 ? f.bReflect : -1
}
export const dodgeChance = (f: Fighter): number => formDef(f)?.dodge ?? (f.bT > 0 ? f.bDodge : 0)
export const reachAdd = (f: Fighter): number => (formDef(f)?.reach ?? 0) * 0.1 + (bodyScale(f) - 1) * 1.2
/** Body size: giant avatars and big forms. */
export const bodyScale = (f: Fighter): number => f.giant * (formDef(f)?.scale ?? 1)

// ---- power bar: damage given and taken fill it, T spends it on the next form
export const POWER = { max: 100, deal: 0.17, take: 0.12, second: 0.8, orb: 20, keep: 0.6 } as const
export function addPower(f: Fighter, n: number): void {
  if (f.clone > 0 || f.act === ACT.DEAD) return
  f.power = Math.min(POWER.max, f.power + n)
}
