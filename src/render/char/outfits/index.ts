// Outfit looks: the same MakeHuman body, rig and animations, a different set of clothes, hair and face.
// Built beside the normal hero builder (look.ts) and does not change it. A hero with a DEFAULT_OUTFIT is built
// in that outfit by buildHero; 'classic' is the hero's own look from its data (look.ts). Render only.
import * as THREE from 'three/webgpu'
import { heroDef } from '../../../data/heroes'
import { TIDE_ORIGINAL_LOOK } from '../../../data/heroes/tide'
import type { Look } from '../../../data/heroes/look'
import { buildHair, HEAD, type HairFit } from '../body'
import type { Character } from '../look'
import { bodyFor, bodyShell, jawShadow } from '../mhbody'
import { addSkinned, attach, flushSkin, toon } from '../parts'
import { buildRig } from '../rig'
import { streetBrawler, type OutfitDesign } from './brawler'
import { bodyCapsules, Sheet } from './cloth'
import { Face, type Expression } from './face'
import { clothShell } from './shell'

export type OutfitId = 'brawler' | 'classic' | 'original' | 'monk' | 'forge'
export const OUTFITS: { id: OutfitId; name: string; ready: boolean }[] = [
  { id: 'brawler', name: 'Street brawler', ready: true },
  { id: 'classic', name: 'Classic', ready: true },
  { id: 'original', name: 'Original (old look)', ready: true },
  { id: 'monk', name: 'Wandering monk', ready: false },
  { id: 'forge', name: 'Forge fighter', ready: false },
]
/** Heroes that have outfit variants. */
export const OUTFIT_HEROES = ['ember', 'tide']
/** The looks one hero can pick in the lab: its outfits (Ember) or its data variants (Tide). */
export const looksFor = (hero: string): OutfitId[] =>
  hero === 'ember' ? OUTFITS.filter(o => o.id !== 'original').map(o => o.id) : ['classic', ...(Object.keys(LOOK_VARIANTS[hero] ?? {}) as OutfitId[])]
/** The look a hero is built in by default (heroes not listed: their classic look). */
export const DEFAULT_OUTFIT: Partial<Record<string, OutfitId>> = {}

/** Other data looks a hero can be built in (same builder as the classic look). */
export const LOOK_VARIANTS: Partial<Record<string, Partial<Record<OutfitId, Look>>>> = { tide: { original: TIDE_ORIGINAL_LOOK } }

/** Per-frame update of an outfit character (cloth and face), by character root. */
const HANDLES = new WeakMap<THREE.Object3D, OutfitHero>()
/** The outfit handle (cloth, face) of a character built in an outfit, by its root. */
export function outfitOf(root: THREE.Object3D): OutfitHero | undefined {
  return HANDLES.get(root)
}

export type OutfitHero = {
  ch: Character
  face: Face
  setExpression(e: Expression): void
  /** call once per frame after the animator has posed the rig */
  update(dt: number): void
}

const DESIGNS: Partial<Record<OutfitId, typeof streetBrawler>> = { brawler: streetBrawler }

const shadeOf = (c: number, k: number): number => new THREE.Color(c).multiplyScalar(k).getHex()

/** Build a hero in an outfit. null: no such outfit, or the MakeHuman bodies are not loaded. */
export function buildOutfitHero(heroId: string, outfit: OutfitId): OutfitHero | null {
  const make = DESIGNS[outfit]
  const def = heroDef(heroId)
  const L = def.look
  const mh = bodyFor(L)
  if (!make || !mh) return null
  const rig = buildRig(mh.build, mh.rest)
  const ch: Character = { rig, root: rig.root, look: L, springs: [], mh }
  const d: OutfitDesign = make(mh)
  const OL = 0.006

  // skin with the covered parts left out
  const skinCol = d.skinColor ?? L.skin
  const sk = bodyShell(mh, i => (d.skin(i) ? 0 : -1))
  if (sk) addSkinned(rig, sk, toon(skinCol), OL)
  const jaw = jawShadow(mh)
  if (jaw) addSkinned(rig, jaw, toon(shadeOf(skinCol, 0.8)))
  // skin-following layers (hand wraps): copies of the body surface, so they close with the fist morph
  for (const ly of d.layers ?? []) {
    const g = bodyShell(mh, ly.off)
    if (g) addSkinned(rig, g, toon(ly.color), ly.outline ?? OL)
  }
  // clothes: outer surface with an outline, lining (inner surface and rim) in the lining colour
  for (const s of d.shells) {
    const sh = clothShell(mh, s.spec)
    if (!sh) continue
    addSkinned(rig, sh.outer, toon(s.color), s.outline ?? OL)
    addSkinned(rig, sh.inner, toon(s.lining ?? shadeOf(s.color, 0.7)), 0)
  }
  for (const b of d.bits) attach(rig, b.bone, b.geo, toon(b.color), b.at, { skin: true, outline: b.outline ?? OL })

  // hair: the code-built hair fitted to the skull (same fit as the normal builder)
  const hb = mh.rest.head
  const k = 1.06
  rig.headXf = new THREE.Matrix4()
    .makeTranslation(mh.skull.c.x - hb.x, mh.skull.c.y - hb.y, mh.skull.c.z - hb.z)
    .multiply(new THREE.Matrix4().makeScale((mh.skull.r.x * k) / HEAD.rx, (mh.skull.r.y * k) / HEAD.ry, (mh.skull.r.z * k) / HEAD.rz))
    .multiply(new THREE.Matrix4().makeTranslation(0, -HEAD.cy, 0))
  const brow = mh.eyes.l.y + mh.eyes.radius * 1.35 + 0.035
  const fit: HairFit = { hairline: new THREE.Vector3(0, brow - hb.y, mh.eyes.l.z - hb.z).applyMatrix4(rig.headXf.clone().invert()).y }
  if (!L.bald) buildHair(rig, d.hair ? { ...L, hair: d.hair.color, hairTip: d.hair.tip, hairLocks: d.hair.locks } : L, fit)
  flushSkin(rig)

  const face = new Face(rig, mh, { skin: skinCol, iris: L.eyes.iris, brow: L.eyes.brow, ...d.face })
  const caps = bodyCapsules(mh)
  const sheets = d.sheets.map(s => {
    const mat = toon(s.color).clone()
    mat.side = THREE.DoubleSide
    const sh = new Sheet(rig, caps, { ...s, mat })
    rig.root.add(sh.mesh, sh.outline)
    return sh
  })
  ch.nativeHeight = mh.height
  ch.heroScale = (def.model?.heightM ?? mh.height) / mh.height
  const update = (dt: number): void => {
    face.update(dt)
    for (const s of sheets) s.update(dt)
  }
  const handle: OutfitHero = { ch, face, setExpression: e => face.setExpression(e), update }
  HANDLES.set(rig.root, handle)
  return handle
}
