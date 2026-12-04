// Movement numbers. One source of truth: docs/specs/movement-tuning.json.
// Each hero gets a full copy (a profile) with its own overrides; the move lab
// edits the copy in the running world.
import spec from '../../../docs/specs/movement-tuning.json'
import { HERO_IDS, heroDef } from '../../data/heroes'
import type { Element } from '../../data/heroes/types'

type Spec = typeof spec
export type Tuning = Omit<Spec, '_note' | 'camera' | 'juice'>
export { HERO_IDS } from '../../data/heroes'
export type { Element } from '../../data/heroes/types'
export type HeroId = string

/** Element of an element hero; anime heroes have none. */
export function elementOf(id: string): Element | 'none' {
  const s = heroDef(id).shift
  return s.kind === 'element' ? s.element : 'none'
}

export const HEROES: Record<string, { element: Element | 'none'; name: string }> = Object.fromEntries(HERO_IDS.map(i => [i, { element: elementOf(i), name: heroDef(i).name }]))


function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

function merge(into: Record<string, unknown>, from: Record<string, unknown>): void {
  for (const k of Object.keys(from).sort()) {
    const v = from[k]
    if (v && typeof v === 'object' && !Array.isArray(v)) merge(into[k] as Record<string, unknown>, v as Record<string, unknown>)
    else into[k] = v
  }
}

export function baseTuning(): Tuning {
  const { _note, camera, juice, ...rest } = clone(spec)
  void _note
  void camera
  void juice
  return rest
}

export function heroTuning(hero: HeroId): Tuning {
  const t = baseTuning()
  merge(t as unknown as Record<string, unknown>, (heroDef(hero).movement ?? {}) as Record<string, unknown>)
  return t
}

export const cameraSpec = spec.camera
export const juiceSpec = spec.juice
