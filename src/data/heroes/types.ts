// One file per hero in src/data/heroes/<id>.ts exports a HeroDef. The sim and
// the renderer read only this data. A new hero needs no change in sim or render code.
//
// UNITS (2D to 3D, decision D-P5-1): 1 px = 0.1 m. Use `px()` for distances and
// speeds. Damage: use `dm()` (2D damage x 0.6, because 3D fighters have 100 hp
// for a 2D hp stat of 100 and lights are stronger in 3D). Seconds stay seconds.
import type { BoneName } from '../../render/char/rig' // type only: erased at build, the sim never loads render code
import type { Look } from './look'
import type { MoveSet } from './moves'

export type Element = 'fire' | 'water' | 'earth' | 'air'
export type Status = 'ported' | 'approximated' | 'todo'

/** 2D pixels to 3D metres. */
export const px = (n: number): number => n * 0.1
/** 2D damage to 3D damage. */
export const dm = (n: number): number => n * 0.6

/** Animation clip an ability plays (baked CMU clips). */
export type AnimName = 'idle' | 'run' | 'sprint' | 'jump' | 'land' | 'jump_fwd' | 'kick' | 'spin_kick' | 'cartwheel' | 'backflip'

/** Effect colours for the ability library visuals. */
export type Tint = { main: number; accent: number }

// --- the shared ability library -------------------------------------------
// Fields named `*pf` add that much per form level above the first (2D "perLevel").
type Scaling = { dpf?: number; rpf?: number }
/** Element tag for the terrain rules (docs/specs/element-rules.md). Fire is implied by `burn`. */
export type Elem = 'fire' | 'water' | 'earth' | 'air' | 'lightning' | 'shadow'

/** One or more shots. */
export type Projectile = Scaling & {
  kind: 'projectile'
  count?: number // shots per cast (default 1)
  spread?: number // degrees between shots
  speed: number
  damage: number
  radius: number // hit radius of the shot
  life: number // seconds
  gravity?: number
  homing?: number // 0..1 turn rate toward the nearest enemy
  knockback?: number
  up?: number
  pierce?: number // extra targets it passes through
  explode?: number // blast radius at the end (impact or life)
  epf?: number // explode radius per form
  stun?: number
  burn?: number // seconds of burning on hit
  delay?: number // seconds between shots of one cast
  size?: number // visual scale
  shape?: 'orb' | 'crescent' | 'spear' | 'arrow' | 'shuriken' | 'leaf' | 'bolt' | 'giantfist' | 'firebird' | 'icelance' | 'wave' | 'rock' | 'spikes' | 'windblade'
  sky?: boolean // falls from above onto the aim point (meteor, thunder)
  elem?: Elem
  crater?: number // crater depth (m) where the blast lands on the ground
  ground?: boolean // runs along the ground (waves, rock spikes)
  slow?: number // seconds the target moves slowly
}
export type DashStrike = Scaling & {
  kind: 'dash'
  speed: number
  time: number
  hold?: number // max time when the key stays held
  damage: number
  radius: number
  knockback?: number
  up?: number
  stun?: number
  invuln?: boolean
  arcs?: number // shock jumps to more enemies (Chidori)
  arcRange?: number
  aimed?: boolean // the dash follows the aim up and down too
  back?: boolean // dash away from the aim (Propel)
  lift?: number // upward speed held during the dash (leaps)
}
export type AreaBlast = Scaling & {
  kind: 'blast'
  grow?: Grow // a blast with pulses (tornado) grows while the key is held
  grows?: boolean // the radius follows the object that grew before it
  radius: number
  damage: number
  knockback?: number
  up?: number
  stun?: number
  at?: 'self' | 'aim' | 'foe'
  range?: number // for aim / foe
  pulses?: number
  every?: number // seconds between pulses
  pull?: number // m/s toward the centre
  burn?: number
  fall?: boolean // 0.5 damage at the rim (default true)
  shape?: 'ring' | 'column' | 'burst'
  elem?: Elem
  crater?: number
  wait?: number // seconds before it goes off; it stays on its enemy until then
  onLand?: boolean // wait until the caster lands, and slam down (Meteor Slam)
}
export type Beam = Scaling & {
  kind: 'beam'
  range: number
  width: number // half width (m)
  damage: number // damage at the minimum charge (per whole beam)
  damageMax?: number // at full charge
  widthMax?: number
  charge?: number // seconds the key may be held to charge
  time: number // active seconds
  every?: number // seconds between pulses (damage is split over the pulses)
  knockback?: number
  knockbackMax?: number
  stun?: number
  wpf?: number
  burn?: number // seconds of burning on hit
}
export type Blink = { kind: 'blink'; range: number; behind?: boolean; invuln?: number; lock?: number }
export type Stretch = { kind: 'stretch'; range: number; pull: 'self' | 'foe' | 'none'; damage?: number; knockback?: number; time?: number }
/** A flurry of close hits in front (Gatling, Concasse). */
export type Flurry = Scaling & { kind: 'flurry'; range: number; time: number; every: number; damage: number; last?: number; knockback?: number; lastKnockback?: number; stun?: number; step?: number }
/** A timed list of strikes (chords, specials, counters). */
export type Strike = { t: number; damage: number; reach: number; radius: number; knockback?: number; up?: number; stun?: number; down?: number; lift?: number }
export type Strikes = { kind: 'strikes'; hits: Strike[]; lunge?: number; marked?: boolean; absorb?: number; reach?: number; time?: number }
export type Buff = { kind: 'buff'; time: number; speed?: number; damage?: number; knockback?: number; poise?: number; reduce?: number; heal?: number; fly?: boolean; reflect?: number; dodge?: number }
export type Summon = { kind: 'summon'; count: number; cpf?: number; hpFrac: number; life: number; damage: number; hero?: string }
/** Raises the form ladder or makes a giant. */
export type Transform = { kind: 'transform'; levels?: number; scale?: number; time?: number; giant?: string; heal?: number }
/** Raises a solid or a zone in the world (stone wall, pillar, ice wall, frost pool, ward, fire ring). */
export type Obj = { kind: 'object'; what: 'stone-wall' | 'pillar' | 'ice-wall' | 'frost-pool' | 'ward' | 'fire-ring'; at?: 'self' | 'aim' | 'foe'; range?: number; size?: number; hp?: number; life?: number; /** a second one under the enemy at the same time */ twin?: number; /** it comes up under an enemy who is not farther away than this */ under?: number; grow?: Grow }
/** Hold the key: the object gets bigger for `time` seconds, up to `size` times. */
export type Grow = { time: number; size: number }
/** A defence that stays on the fighter for some seconds. It does not replace a Buff. */
export type Guardian = {
  kind: 'defend'
  what: 'cloak' | 'shell' | 'stone' | 'mirror' // fire, water, earth, air
  time: number
  reduce?: number // part of the damage that is removed (0..1)
  thorns?: number // damage to anyone who hits from close range
  regen?: number // HP per second
  shots?: 'absorb' | 'reflect' // what happens to shots
  poise?: number
}
/** Counter stance: the first hit in this time is stopped, and a blast answers it. */
export type Counter = { kind: 'counter'; time: number; radius: number; damage: number; knockback?: number; up?: number; stun?: number; elem?: Elem; burn?: number; slow?: number; crater?: number }
/** A spirit dragon that hunts (src/sim/abilities/dragon.ts). */
export type DragonCall = { kind: 'dragon'; elem: Elem; speed: number; life: number; radius: number; damage: number; tail: number; knockback: number; up: number; stun: number; explode: number; boom: number; burn?: number; slow?: number; crater?: number }
/** A super: he shoots at his enemy. If he gets him, both play a scene (finales.ts). damage: health points of the whole scene */
export type FinaleRush = { kind: 'finale'; speed: number; time: number; radius: number; damage: number }
export type Pattern = FinaleRush | Guardian | Counter | DragonCall | Obj | Projectile | DashStrike | AreaBlast | Beam | Blink | Stretch | Flurry | Strikes | Buff | Summon | Transform

export type Ability = {
  name: string
  /** seconds between uses */
  cd: number
  /** uses before the cooldown starts (default 1) and seconds to refill one */
  charges?: number
  windup?: number // seconds before the effect (a hit cancels it)
  recover?: number // seconds after
  anim?: AnimName
  tint: Tint
  /** the library parts the move is made of; they run in order */
  do: Pattern[]
  /** needs at least this form level (supers need 1) */
  minForm?: number
  /** the caster cannot be hurt during the windup (supers) */
  guarded?: boolean
  note?: string
  status?: Status
}

export type Stats = {
  hp: number
  attack_speed: number
  damage: number
  reach: number
  knockback: number
  poise: number
  /** run and air speed multiplier (1 = base) */
  speed?: number
  /** form health layer size (default 30) */
  formHp?: number
  /** always able to fly (Goku, Vegeta) */
  flies?: boolean
}

export type Form = {
  name: string
  speed?: number
  damage?: number
  knockback?: number
  reach?: number
  fly?: boolean
  reflect?: number // damage kept when the guard throws shots back (0..1); undefined = no reflect
  dodge?: number // chance to dodge (Ultra Instinct)
  reduce?: number // part of the damage that is removed
  regen?: number // HP per second
  poise?: number // light hits up to this damage do not stop the attack
  scale?: number // body size (drawn, and reach of blows)
  tint?: Tint
  /** giant avatar shown with this form's super */
  giant?: string
  note?: string
}

export type Kit = {
  /** E (2D ability 1) */
  e?: Ability
  /** F (2D ability 2) */
  f?: Ability
  /** R: the super, one per form level, index 0 = form 1 (the last one repeats) */
  ult?: Ability[]
  /** Q: the chord / roster special (2D PUNCH + ABILITY) */
  q?: Ability
  /** 1, 2, 3 and 4: attack skills */
  a1?: Ability
  a2?: Ability
  a3?: Ability
  a4?: Ability
  /** F by form: replaces `f` at this form level and up (Sasuke Amaterasu) */
  fForm?: { from: number; ability: Ability }
  forms?: Form[]
  /** skills that change with the form: at this level and up, `ability` takes the slot (0 E, 1 F, 4 to 7 keys 1 to 4) */
  evo?: { slot: number; from: number; ability: Ability }[]
  /** the partner system of Ash and the like is not generic: a note says what was ported */
  note?: string
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

/** Optional per-hero 3D model (docs/ADDING-A-HERO-MODEL.md). Without `glb` the code-built generic body is used. */
export type HeroModel = {
  /** URL of the .glb, by convention /heroes/<id>/model.glb (file in public/heroes/<id>/) */
  glb?: string
  /** standing height in metres on screen (default 1.7). Render scale only: the sim capsule never changes. */
  heightM?: number
  /** bone naming style; 'auto' detects it */
  rig?: 'auto' | 'mixamo' | 'vrm' | 'game' | 'humanoid'
  /** shift of the model in metres (model space, after it faces -z) */
  offset?: { x?: number; y?: number; z?: number }
  /** our bone name to the node name in the glb, for odd rigs */
  boneMap?: Partial<Record<BoneName, string>>
}

/**
 * Shift move. Only the four element heroes use 'element' (fire dash, ice surf, earth ride, air ball).
 * Anime heroes use their own move: 'flight' (aim-steered toggle, time limit), 'blink' (short step with
 * after-image) or 'dash' (charge with a shoulder hit). `cooldown` is never above the old element move's.
 */
export type ShiftDef = { kind: 'element'; element: Element } | { kind: 'flight' | 'blink' | 'dash'; name: string; cooldown: number }

export type HeroDef = {
  /** fights with loose stones: thumps lift them, blows shoot them (src/sim/abilities/rocks.ts) */
  rocks?: boolean
  id: string
  name: string
  anime: string
  /** the Shift move: an element move (Ember, Tide, Boulder, Gale only) or a hero move */
  shift: ShiftDef
  status: Status
  note?: string
  stats: Stats
  /** overrides on the movement profile (docs/specs/movement-tuning.json) */
  movement?: DeepPartial<Record<string, unknown>>
  look: Look
  model?: HeroModel
  kit?: Kit
  /** basic moves: light string, heavy, air light, dash attack, launcher, slam, counter (src/data/heroes/moves.ts) */
  moves?: MoveSet
}
