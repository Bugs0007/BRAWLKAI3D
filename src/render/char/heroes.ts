// Hero bodies are data: src/data/heroes/<id>.ts. This file only builds one by id.
import { heroDef } from '../../data/heroes'
import { REF_LEG_LEN } from './rig'
import { buildFromLook, type Character, updateSprings } from './look'

export type { Character, Spring } from './look'
export { updateSprings }

/** Height of the generic code-built body (and the default heightM). */
export const GENERIC_HEIGHT = 1.7

/** The generic body. heroScale follows the hero's model.heightM (default 1.7 m = scale 1). */
export function buildHero(hero: string): Character {
  const def = heroDef(hero)
  const ch = buildFromLook(def.look)
  ch.nativeHeight = GENERIC_HEIGHT
  ch.heroScale = (def.model?.heightM ?? GENERIC_HEIGHT) / GENERIC_HEIGHT
  return ch
}

/** World-space leg length ratio against the generic body: scales locomotion stride refs. */
export function strideScale(ch: Character): number {
  return (ch.rig.legLen * (ch.heroScale ?? 1)) / REF_LEG_LEN
}
