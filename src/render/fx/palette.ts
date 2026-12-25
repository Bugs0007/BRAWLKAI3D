// Colours of the effects. Values are linear light. Over 1.0 they glow (bloom in post.ts).
import * as THREE from 'three/webgpu'

export type Kind = 'fire' | 'water' | 'earth' | 'air' | 'lightning' | 'shadow' | 'energy'
export type RGB = [number, number, number]
/** Four toon bands, hot to dark, and the light colour. */
export type Pal = { kind: Kind; core: RGB; mid: RGB; edge: RGB; light: number }

const lin = (hex: number, k = 1): RGB => {
  const c = new THREE.Color(hex)
  return [c.r * k, c.g * k, c.b * k]
}
const pal = (kind: Kind, core: number, ck: number, mid: number, mk: number, edge: number, ek: number, light: number): Pal => ({ kind, core: lin(core, ck), mid: lin(mid, mk), edge: lin(edge, ek), light })

export const FIRE = pal('fire', 0xffd95a, 1.3, 0xff8a14, 1.12, 0xf23a06, 0.95, 0xff7a28)
export const WATER = pal('water', 0xf4fdff, 1.05, 0x86d9ff, 0.95, 0x2a86e0, 0.85, 0x62c0ff)
export const ICE = pal('water', 0xffffff, 1.15, 0xaee8ff, 1.0, 0x4aa8ee, 0.9, 0x8fd8ff)
export const EARTH = pal('earth', 0xf0dcb4, 0.95, 0xc49c68, 0.85, 0x86603f, 0.8, 0xd8a860)
export const AIR = pal('air', 0xffffff, 1.1, 0xd6f3f6, 0.95, 0x8fcfdc, 0.85, 0xc8f0ff)
/** the body of a tornado: darker than the wind lines, so it reads against a bright sky */
export const STORM = pal('air', 0xffffff, 0.98, 0xd5e8ec, 0.9, 0x86a9b8, 0.8, 0xc8f0ff)
/** yellow, so that nobody takes it for water */
export const LIGHTNING = pal('lightning', 0xffffff, 2.0, 0xffee58, 1.45, 0xf2c200, 1.08, 0xffe98a)
/** the night: a dark violet body with a hot rose rim. It must read against a bright sky and against a dark roof */
export const SHADOW = pal('shadow', 0xffd0ee, 1.5, 0x8a3ae8, 1.2, 0x2a0e5c, 1.0, 0xb060ff)
export const GOLD = pal('energy', 0xfffbe0, 1.8, 0xffd858, 1.45, 0xff9a1e, 1.15, 0xffd070)
export const HIT = pal('energy', 0xffffff, 1.6, 0xffe27a, 1.4, 0xff8a1e, 1.3, 0xffc060)
export const GUARD = pal('energy', 0xffffff, 1.4, 0x9adcff, 1.2, 0x3a90ff, 1.1, 0x80c0ff)

/** Lit clouds (not glowing): sunlit top, middle, shaded underside. */
export const DUST = pal('earth', 0xf6ead2, 0.9, 0xe2cfae, 0.84, 0xb8a4a2, 0.78, 0xffffff)
export const DIRT = pal('earth', 0xcfae80, 0.85, 0x9c7a54, 0.8, 0x5e4a50, 0.75, 0xffffff)
export const SMOKE = pal('earth', 0x9a8f9e, 0.8, 0x857a8c, 0.78, 0x6d637a, 0.75, 0xffffff)
export const STEAM = pal('water', 0xffffff, 0.95, 0xe6f2fa, 0.9, 0xb8cbe4, 0.84, 0xffffff)

const ELEMENT: Record<string, Pal> = { fire: FIRE, water: WATER, earth: EARTH, air: AIR, lightning: LIGHTNING, shadow: SHADOW }
/** by the sim's element number (engine.ts ELEM) */
export const BY_ELEM: (Pal | null)[] = [null, FIRE, WATER, EARTH, AIR, LIGHTNING, SHADOW]
export const elementPal = (e: string): Pal | undefined => ELEMENT[e]

const cache = new Map<number, Pal>()
/** Energy colours for any hero: white-hot core, bright accent, clear main colour at the edge. */
export function energyPal(main: number, accent = main): Pal {
  const key = main * 16777216 + accent
  let p = cache.get(key)
  if (!p) {
    const w = new THREE.Color(0xffffff)
    const a = new THREE.Color(accent), m = new THREE.Color(main)
    // very dark main colours keep a dark edge and get their light from the accent
    const core = a.clone().lerp(w, 0.62).multiplyScalar(1.7)
    const mid = a.clone().lerp(m, 0.35).lerp(w, 0.12).multiplyScalar(1.45)
    const edge = m.clone().multiplyScalar(1.15)
    p = { kind: 'energy', core: [core.r, core.g, core.b], mid: [mid.r, mid.g, mid.b], edge: [edge.r, edge.g, edge.b], light: a.getHex() }
    cache.set(key, p)
  }
  return p
}
