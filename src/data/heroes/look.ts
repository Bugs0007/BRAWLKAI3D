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
  /**
   * Lean against the body (MakeHuman bodies): the direction (rest pose, x right, y up, z back) in which the part
   * is moved until it sits just outside the skin and the clothes. A part that floats is pulled in; one that sinks is pushed out.
   */
  rest?: Vec3
  /** gap from the skin when leaning (default by bone: 3 to 4.5 cm); more stacks parts (three swords) */
  restGap?: number
  /** parts with the same group move together: they take the lean of the group's first part that has `rest` */
  group?: string
}

export type PartSpec =
  | (Common & { k: 'blob'; r: number; sx?: number; sy?: number; sz?: number; jit?: number; seed?: number; detail?: number })
  | (Common & { k: 'box'; size: Vec3 })
  | (Common & { k: 'cyl'; rt: number; rb: number; h: number; seg?: number; open?: boolean })
  | (Common & { k: 'torus'; r: number; tube: number; seg?: number })
  | (Common & { k: 'spike'; r: number; len: number })
  | (Common & { k: 'limb'; to: string; r0: number; r1: number })
  /** curl: bend between segments (radians, + curls back); collide: stays out of the body (MakeHuman bodies); strand: a round tapered hair strand, not a flat ribbon */
  | (Common & { k: 'tail'; w: number; len: number; stiff?: number; segs?: number; curl?: number; collide?: boolean; strand?: boolean })
  /**
   * A sword in one piece: sheath (or bare blade) in colour c, a guard and a hilt. Its axis is local +y with the hilt
   * at the +y end, centred on `at`; `rot` turns it. len: full length with the hilt; w: width; t: thickness.
   */
  | (Common & { k: 'sword'; len: number; w?: number; t?: number; hilt?: Col; hiltLen?: number; guard?: Col; tip?: 'round' | 'flat' })

/** A hair lock: [yaw, pitch, length, radius, tipFraction] */
export type Lock = [number, number, number, number, number]

export type Look = {
  build: BodyType
  /** MakeHuman body: male (default) or female */
  sex?: 'male' | 'female'
  /** 'stand': code-built relaxed standing pose (and breathing loop) instead of the CMU standing clip */
  idle?: 'stand'
  /** 'clean': the CMU walk tidied in code (upright, small sway, arms front to back, feet at hip width) */
  walk?: 'clean'
  /** 'mocap': this hero has the mocap sprint candidate (CMU run clip, cadence and stride scaled to the speed, feet locked in contact); on with ?sprint=mocap */
  sprint?: 'mocap'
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
  /** how far the shirt covers the shoulder cap on a MakeHuman body: 0.45 (none) to 0.9 (to the deltoid) */
  topShoulder?: number
  /**
   * MakeHuman bodies: an open jacket over the top. sleeve: where the sleeve ends, 0 shoulder to 1 wrist;
   * roll: colour of a rolled cuff at the sleeve end; hem: metres below the waist; open: half width of the front gap, metres.
   */
  jacket?: { c: Col; sleeve?: number; roll?: Col; hem?: number; open?: number; trim?: Col; fit?: boolean }
  /**
   * MakeHuman bodies: a long coat skirt from the waist (cloth with thickness, not a cone). len: metres below the waist;
   * flare: extra width at the hem; open: front gap at the hem (radians, half); trim: hem and edge band colour.
   */
  coat?: { c: Col; len: number; flare?: number; open?: number; trim?: Col }
  /** MakeHuman bodies: 'soft' face: thinner arched brows, lips with a lower-lip tint, a lighter jaw shadow */
  face?: 'soft'
  /** MakeHuman bodies: trousers gathered into a ribbed cuff at the ankle (joggers) */
  pantsCuff?: boolean
  /** MakeHuman bodies: boot shaft height above the ankle (metres), in the shoes colour; wraps: wrapped cloth ridges */
  boots?: { h: number; wraps?: boolean }
  /** baggy trousers factor (1 = tight) and bare feet */
  pantsBaggy?: number
  bare?: boolean
  /** base hair spikes; the hair cap is added automatically unless bald */
  hairLocks?: Lock[]
  bald?: boolean
  parts: PartSpec[]
}
