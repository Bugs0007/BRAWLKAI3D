// Hero look as plain data (no three.js). src/render/char/look.ts turns it into
// meshes on the rig. A new hero is a new data file; no render code changes.
export type BodyType = 'slim' | 'normal' | 'heavy'
export type Vec3 = [number, number, number]
/** A colour: a number, or the name of a palette slot of the look. */
export type Col = number | 'skin' | 'hair' | 'hairTip' | 'top' | 'top2' | 'pants' | 'shoes' | 'wrap' | 'sash' | 'glow'

type Common = {
  /** bone name; "{s}" stands for l / r and makes a mirrored pair (x of `at` flips) */
  bone: string
  at: Vec3
  rot?: Vec3
  c: Col
  glow?: boolean
  outline?: number
  /** 0..1, below 1 makes the part see-through */
  alpha?: number
}

export type PartSpec =
  | (Common & { k: 'blob'; r: number; sx?: number; sy?: number; sz?: number; jit?: number; seed?: number; detail?: number })
  | (Common & { k: 'box'; size: Vec3 })
  | (Common & { k: 'cyl'; rt: number; rb: number; h: number; seg?: number; open?: boolean })
  | (Common & { k: 'torus'; r: number; tube: number; seg?: number })
  | (Common & { k: 'spike'; r: number; len: number })
  | (Common & { k: 'limb'; to: string; r0: number; r1: number })
  | (Common & { k: 'tail'; w: number; len: number; stiff?: number; segs?: number })

/** A hair lock: [yaw, pitch, length, radius, tipFraction] */
export type Lock = [number, number, number, number, number]

export type Look = {
  build: BodyType
  /** body scale on top of the build (giants, kids) */
  scale?: number
  skin: number
  hair: number
  hairTip: number
  top: number
  top2: number
  pants: number
  shoes: number
  wrap: number
  sash: number
  glow: number
  eyes: { iris: number; pupil?: number; brow: number; angry?: number; lash?: boolean; mark?: { color: number; side: 1 | -1 } }
  /** baggy trousers factor (1 = tight) and bare feet */
  pantsBaggy?: number
  bare?: boolean
  /** base hair spikes; the hair cap is added automatically unless bald */
  hairLocks?: Lock[]
  bald?: boolean
  parts: PartSpec[]
}
