// Form ladder math. A form only goes up: damage and a knock-out never take it away, and the form that is chosen before the
// match is the base. formHp holds the level (layers), each level also adds one layer to the health of the fighter.
// Hero data decides what each level gives (src/data/heroes/<id>.ts).
import { heroDef } from '../../data/heroes'
import type { Form } from '../../data/heroes/types'
import { combat as C, heroHp } from '../combat/tuning'
import { ACT, type Fighter } from '../fighter'

export const layerOf = (hero: string): number => (heroDef(hero).stats.formHp ?? C.form_layer_hp) * C.hp_scale
export const maxForms = (hero: string): number => Math.max(1, heroDef(hero).kit?.forms?.length ?? C.max_forms)
export const maxFormHp = (hero: string): number => layerOf(hero) * maxForms(hero)

/** Current form level 0..4 (0 = base). */
export const formLevel = (f: Pick<Fighter, 'formHp' | 'hero'>): number => (f.formHp <= 0 ? 0 : Math.ceil(f.formHp / layerOf(f.hero) - 1e-9))

/** Puts him in this form. His health grows by one layer for each level, and what is new is full. */
export function setForm(f: Fighter, level: number): void {
  const l = Math.min(maxForms(f.hero), Math.max(0, Math.round(level))), layer = layerOf(f.hero)
  f.formHp = l * layer
  if (f.clone > 0) return
  const max = heroHp(f.hero) + l * layer
  f.hp = Math.max(1, f.hp + (max - f.maxHp))
  f.maxHp = max
}

export function formDef(f: Pick<Fighter, 'formHp' | 'hero'>): Form | undefined {
  const l = formLevel(f)
  return l > 0 ? heroDef(f.hero).kit?.forms?.[l - 1] : undefined
}

/** Damage multiplier of the attacker: form (hero data, or the shared +12% per level), buffs, and what he took out of the world (nature.ts). */
export function dmgMul(f: Fighter): number {
  const l = formLevel(f)
  const fd = formDef(f)
  const base = fd?.damage ?? 1 + C.form_damage_bonus * l
  return base * (f.bT > 0 ? f.bDmg : 1) * (f.cast > 0 ? 1 + 0.2 * f.nat : 1)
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
export const POWER = { max: 100, deal: 0.06, take: 0.045, second: 0.8, orb: 34, keep: 0.6 } as const
export function addPower(f: Fighter, n: number): void {
  if (f.clone > 0 || f.act === ACT.DEAD) return
  f.power = Math.min(POWER.max, f.power + n)
}

/** The power bar is full and there is a form above this one. After the last form nothing more comes. */
export const canTransform = (f: Fighter): boolean => f.power >= POWER.max && formLevel(f) < maxForms(f.hero)
