// Hero bodies are data: src/data/heroes/<id>.ts. This file only builds one by id.
import { heroDef } from '../../data/heroes'
import { REF_LEG_LEN } from './rig'
import { buildFromLook, type Character, updateSprings as lookSprings } from './look'
import { buildOutfitHero, DEFAULT_OUTFIT, LOOK_VARIANTS, OUTFITS, outfitOf, type OutfitId } from './outfits'

export type { Character, Spring } from './look'

/** Swinging parts, and for a hero in an outfit its cloth and face (blink). Once per frame. */
export function updateSprings(ch: Character, dt: number): void {
  lookSprings(ch, dt)
  if (dt > 0) outfitOf(ch.root)?.update(dt)
}

/** ?outfit=<id> in the page address picks a look for every hero that has it (e.g. ?outfit=classic). */
const urlOutfit = ((): OutfitId | null => {
  const q = (globalThis as { location?: { search?: string } }).location?.search ?? ''
  const v = new URLSearchParams(q).get('outfit')
  return OUTFITS.some(o => o.id === v) ? (v as OutfitId) : null
})()

/** Height of the generic code-built body (and the default heightM). */
export const GENERIC_HEIGHT = 1.7

/**
 * The hero in its default look (DEFAULT_OUTFIT, else its classic look from the data), or in `outfit`.
 * heroScale follows the hero's model.heightM (default: the body's own height).
 */
export function buildHero(hero: string, outfit?: OutfitId | null): Character {
  const want = outfit ?? urlOutfit ?? DEFAULT_OUTFIT[hero]
  if (want && want !== 'classic') {
    const o = buildOutfitHero(hero, want)
    if (o) return o.ch
  }
  const def = heroDef(hero)
  const ch = buildFromLook((want && LOOK_VARIANTS[hero]?.[want]) || def.look)
  // a MakeHuman body keeps its own height (1.6 to 1.93 m) unless the hero data sets model.heightM
  ch.nativeHeight = ch.mh ? ch.mh.height : GENERIC_HEIGHT
  ch.heroScale = (def.model?.heightM ?? ch.nativeHeight) / ch.nativeHeight
  return ch
}

/** World-space leg length ratio against the generic body: scales locomotion stride refs. */
export function strideScale(ch: Character): number {
  return (ch.rig.legLen * (ch.heroScale ?? 1)) / REF_LEG_LEN
}
