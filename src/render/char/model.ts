// Loads a per-hero .glb and turns it into a Character (see retarget.ts).
// GLTFLoader is loaded on demand, so it stays out of the main bundle.
// A missing or broken file gives null and one console.warn: the caller keeps the generic body.
import type { Object3D } from 'three/webgpu'
import { heroDef } from '../../data/heroes'
import type { HeroModel } from '../../data/heroes/types'
import type { Look } from '../../data/heroes/look'
import type { Character } from './look'
import { retargetModel } from './retarget'

const templates = new Map<string, Promise<Object3D>>()

/** Load (once) and return the parsed scene of a .glb. Callers must clone it with SkeletonUtils. */
function template(url: string): Promise<Object3D> {
  let p = templates.get(url)
  if (!p) {
    p = import('three/addons/loaders/GLTFLoader.js').then(async ({ GLTFLoader }) => (await new GLTFLoader().loadAsync(url)).scene)
    templates.set(url, p)
    p.catch(() => templates.delete(url))
  }
  return p
}

/** Build a Character from a .glb url. Throws when the file is bad. */
export async function loadModelCharacter(url: string, opts: HeroModel & { look: Look }): Promise<Character> {
  const [tpl, { clone }] = await Promise.all([template(url), import('three/addons/utils/SkeletonUtils.js')])
  return retargetModel(clone(tpl), opts)
}

/** The hero's model as a Character, or null (no model set, or it failed to load; the failure is logged). */
export async function loadHeroModel(heroId: string): Promise<Character | null> {
  const def = heroDef(heroId)
  const m = def.model
  if (!m?.glb) return null
  try {
    return await loadModelCharacter(m.glb, { ...m, look: def.look })
  } catch (e) {
    console.warn(`[brawlkai] model for "${heroId}" (${m.glb}) did not load; using the generic body.`, e)
    return null
  }
}

/** Lab helper: a model by folder id, /heroes/<id>/model.glb, with the look of a hero. */
export function loadModelById(id: string, look: Look, heightM?: number): Promise<Character> {
  return loadModelCharacter(`/heroes/${id}/model.glb`, { look, heightM })
}
