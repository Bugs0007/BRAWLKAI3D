// Fighter state. Plain data only (hashed every snapshot).
import type { Element, HeroId } from './movement/tuning'
import { heroHp, heroCombat } from './combat/tuning'
import { HEROES } from './movement/tuning'
import { heroDef } from '../data/heroes'
import type { V3 } from './vec'

/** combat act */
export const ACT = { NONE: 0, LIGHT: 1, CHARGE: 2, RELEASE: 3, GUARD: 4, STAGGER: 5, DEAD: 6, CAST: 7, ATTACK: 8, GRAB: 9 } as const

export type MoveState =
  | 'ground'
  | 'air'
  | 'slide'
  | 'roll'
  | 'pound'
  | 'wallrun'
  | 'ledge'
  | 'firedash'
  | 'earthride'
  | 'icesurf'
  | 'airball'
  | 'rush' // dash Shift: charge with a shoulder hit
  | 'blinkstep' // blink Shift: a short fast step
  | 'skyflight' // flight Shift: aim-steered flight
  | 'launched' // flung by a hit: ballistic, no control until the stun ends

export type Fighter = {
  id: number
  hero: HeroId
  element: Element | 'none' // 'none' for anime heroes (they have no element Shift move)
  shiftKind: 'element' | 'flight' | 'blink' | 'dash'
  rushHit: number[] // fighters the current rush already hit
  launchT: number // ticks of launch stun left (state 'launched' while > 0)
  spin: number // tumble rate in rad/s, decays
  tech: number // ticks of recovery window after the stun ends (jump or dash cancels the fall)
  bounces: number // ground bounces in this launch
  skid: boolean // sliding on the floor after a launch
  bot: number // 0 = human, 1..100 = bot skill in percent
  pos: V3
  vel: V3
  facing: number // radians, 0 faces -z
  aimYaw: number
  aimPitch: number
  state: MoveState
  st: number // ticks in state
  grounded: boolean
  gny: number
  airJumps: number
  wallRuns: number
  coyote: number
  jumpBuf: number
  jumpCut: boolean // a jump is rising and can still be cut short
  sprintT: number
  landLag: number
  wallLock: number
  lastWallX: number
  lastWallZ: number
  touchWallX: number // wall touched in the last move (0, 0 when none)
  touchWallZ: number
  modeX: number // direction of the current dash / ride / surf / slide
  modeY: number
  modeZ: number
  modeSpeed: number
  wallMode: number // wall walk: 1 along, 2 up, 3 free (stand on the wall)
  wnx: number // wall walk: surface normal (unit, points out of the wall)
  wny: number
  wnz: number
  wfx: number // wall walk: facing direction in the wall plane (unit)
  wfy: number
  wfz: number
  wmiss: number // wall walk: ticks without wall contact
  shiftCd: number
  shiftBuf: number // ticks left on a Shift press buffered during cooldown
  rideY: number // ice surf / earth ramp: height of the road under the feet
  jumpY: number // take-off height of the current jump (minimum jump height)
  airTopY: number
  jam: number // ticks that he is in the air and does not get away: he hangs in a gap of a cliff
  jamX: number
  jamY: number
  jamZ: number
  ledgeX: number
  ledgeZ: number
  ledgeTop: number
  climb: number // ticks of the ledge climb so far, 0 = hangs
  ahead: number // metres that step-ups moved the fighter too far; taken back from the next ticks
  rise: number // running sum of step heights, so the view can smooth stairs
  roadDist: number
  prevButtons: number
  spawn: V3
  falls: number
  // combat
  team: number
  hp: number
  formHp: number // the form: level x layer (forms.ts setForm). It only goes up
  act: number // ACT.*
  actT: number // ticks in the current act
  combo: number // next light string step 0..2
  chain: number // ticks left to continue the string
  lightBuf: boolean
  charge: number // ticks of heavy charge
  hitMask: number // bit i = fighter i already hit by this swing
  hitstop: number
  /** bots: where he was the last time he got on, and ticks since then */
  aiX: number
  aiZ: number
  aiT: number
  /** ticks in which he runs and jumps without care, and how often he had to */
  aiB: number
  aiN: number
  burst: number // ticks in which a throw is still faster than its flight
  invuln: number
  stagger: number // ticks left
  kbX: number
  kbZ: number
  kbT: number
  guardHp: number
  poise: number // armour points left (hero with poise > 0 shrugs off light hits while attacking)
  lastHitBy: number
  lastHitT: number
  respawnT: number
  kills: number
  deaths: number
  // abilities (src/sim/abilities)
  maxHp: number
  cd: number[] // cooldown ticks per slot E F R V 1 2 3 4
  ch: number[] // charges left per slot
  chT: number[] // ticks to the next charge
  cast: number // slot + 1 while casting, else 0
  castT: number
  nat: number // what he took out of the world for this cast, 0..1 (abilities/nature.ts)
  castI: number // pattern index, -1 = windup
  castP: number // ticks in the pattern
  castK: number // charge ticks held
  castHit: number[]
  aimV: number // enemy of the running skill (id + 1), 0 = none
  leapV: number // a leap: speed up, ticks, height at which the dive began
  leapT: number
  leapY: number
  steadyN: number // light blows that he stood in this build-up
  cdx: number // locked aim direction of the cast
  cdy: number
  cdz: number
  mkx: number // marked point
  mky: number
  mkz: number
  bT: number // buff ticks
  bSpeed: number
  bDmg: number
  bKb: number
  bReduce: number
  bFly: boolean
  bReflect: number
  bDodge: number
  fly: number // 1 while in flight mode
  burnT: number
  giant: number // body scale (giant avatar)
  giantT: number
  owner: number // clone: id of the owner, else -1
  clone: number // clone life ticks (0 = not a clone)
  cloneDmg: number
  gravMul: number // map gravity zones
  // defence skill (keys 3, 4)
  dfT: number // ticks left
  dfKind: number // 1 cloak 2 shell 3 stone 4 mirror
  dfReduce: number
  dfThorn: number
  dfRegen: number
  dfShots: number // 0 none 1 absorb 2 reflect
  pyT: number // counter stance ticks left
  pyHit: boolean // the counter stance was hit
  // moves (M4)
  atkK: number // move kind index (MOVE_KINDS) of the running ATTACK
  atkI: number // light string step of the running move
  atkConn: boolean // the running move hit someone (opens hit cancels)
  atkHi: number // index of the hit keyframe whose targets are in hitMask
  lightT: number // ticks that the light button is held (1000: this press has made a grab)
  bufL: number // ticks left on a buffered light press
  bufH: number // ticks left on a buffered heavy press
  bufJ: number // ticks left on a buffered jump press (jump cancel)
  juggle: number // hits taken since the last launch or knockdown
  jugT: number // ticks since the last juggle hit
  counterT: number // ticks left in which a block allows a guard counter
  downT: number // ticks lying down after a hard landing
  crit: number // blown away by a critical hit: 0 no, 1 flies, 2 lies, 3 gets up, 4 flies to another island (combat/crit.ts)
  critT: number // ticks in this part
  critD: number // 1: he has hit the ground in this flight
  critH: number // he was hit while he lay there (once for each fall)
  /** a flight over the void to another island: start, end, ticks so far (0 = none; below 0: he waits to leap after the other one), length */
  arc: { x: number; y: number; z: number; tx: number; ty: number; tz: number; n: number; t: number }
  critW: number // tick from which the next hit on him has a chance to be critical
  atkV: number // the enemy that the running blow means (id + 1), 0 = none
  rushN: number // ticks left in which he still runs to that enemy; the blow waits for it
  rushA: number // 1: light blows do not stop this attack before it lands
  hlpT: number // ticks in which he could do nothing, small breaks included (combat/breath.ts)
  hlpF: number // ticks of freedom since then
  brT: number // ticks left of the safe moment after that
  aiR: number // bots: ticks in which he gives the other one room
  aiS: number // bots: ticks until the next skill
  wakeT: number // ticks of get-up invulnerability
  reactDir: number // last hit: 0 front 1 right 2 back 3 left (relative to facing)
  reactH: number // last hit height: 0 low 1 mid 2 high
  reactT: number // ticks since the last hit
  slowT: number // ticks slowed (frost pool)
  wetT: number // ticks wet: lightning bites more, fire turns to steam
  skT: number[] // bots: tick of the last use of each skill, so that they show the whole move set
  // Shift stamina
  stam: number // 0..100
  mana: number // 0..100: every skill costs some, time brings it back (abilities/engine.ts MANA)
  manaT: number // ticks until it comes back again
  stamW: number // ticks before it fills again
  shHeld: number // ticks Shift was held in the running Shift move
  // air combat
  hang: number // ticks held in the air (attack, cast, air combo)
  hangY: number // the height to hold
  dive: number // 0 no, 1 smash dive (landing smash): the way is in modeX/Y/Z. After the landing: height of the fall for one tick
  hangN: number // ticks of own air hold used since the last ground contact
  follow: number // victim id + 1 while flying up after a launch, else 0
  followT: number
  strN: number // light hits landed in a row on strV: opens the launcher
  strV: number
  // a skill press waits here for a moment
  bufS: number // slot + 1
  bufST: number
  growK: number // how much the held skill grew, 1 = normal
  growT: number // tick when it started
  power: number // 0..100, full: press T to transform
  cmbT: number // ticks held in stun without a real pause (combat/breakout.ts)
  cmbN: number // hits in this combo
  cmbGap: number // ticks since the last hit
  cmbFree: number // ticks of freedom since the last stun
  born: number // the way back: 1 his element comes together in the air (still ACT.DEAD), 2 he dives down, 0 he is here
  corpse: number // knocked out: 1 the flight starts in the next tick, 2 his body flies or lies in the arena
  fling: [number, number, number] // speed of that flight, m/s
  smash: number // ticks left of a SMASH flight: he breaks through walls
  brkCd: number // ticks until BREAK FREE works again
  // grabs (combat/grab.ts)
  hold: number // he holds this fighter: id + 1, else 0
  held: number // he is held by this fighter: id + 1, else 0
  holdM: number // part of the grab: HOLD.*
  holdT: number // ticks in this part (the held one: ticks since he was caught)
  holdN: number // the holder: blows so far. The held one: ticks that his presses took from the hold
  holdA: number // yaw of the throw
  sceneD: number // health points of the super whose scene he plays (combat/finale.ts)
  noHold: number // ticks in which nobody can grab him
  duel: number // 1: his super stands against another super (combat/clash.ts)
  castL: number // form level at the start of the cast, so a lost form does not change the running skill
}

export function createFighter(id: number, hero: HeroId, spawn: V3, bot = 0, team = id): Fighter {
  return {
    id,
    hero,
    element: HEROES[hero]!.element,
    shiftKind: heroDef(hero).shift.kind,
    rushHit: [],
    bot,
    pos: { x: spawn.x, y: spawn.y, z: spawn.z },
    vel: { x: 0, y: 0, z: 0 },
    facing: 0,
    aimYaw: 0,
    aimPitch: 0,
    state: 'air',
    st: 0,
    grounded: false,
    gny: 1,
    airJumps: 0,
    wallRuns: 1,
    coyote: 0,
    jumpBuf: 0,
    jumpCut: false,
    sprintT: 0,
    landLag: 0,
    wallLock: 0,
    lastWallX: 0,
    lastWallZ: 0,
    touchWallX: 0,
    touchWallZ: 0,
    modeX: 0,
    modeY: 0,
    modeZ: 0,
    modeSpeed: 0,
    wallMode: 0,
    wnx: 0,
    wny: 0,
    wnz: 1,
    wfx: 0,
    wfy: 1,
    wfz: 0,
    wmiss: 0,
    shiftCd: 0,
    shiftBuf: 0,
    stam: 100,
    mana: 100,
    manaT: 0,
    stamW: 0,
    shHeld: 0,
    hang: 0,
    hangY: 0,
    hangN: 0,
    dive: 0,
    follow: 0,
    followT: 0,
    strN: 0,
    strV: -1,
    bufS: 0,
    bufST: 0,
    growK: 1,
    growT: 0,
    power: 0,
    castL: 0,
    cmbT: 0,
    cmbN: 0,
    cmbGap: 999,
    cmbFree: 0,
    brkCd: 0,
    hold: 0,
    held: 0,
    holdM: 0,
    holdT: 0,
    holdN: 0,
    holdA: 0,
    sceneD: 0,
    noHold: 0,
    duel: 0,
    born: 0,
    corpse: 0,
    fling: [0, 0, 0],
    smash: 0,
    rideY: spawn.y,
    jumpY: spawn.y,
    airTopY: spawn.y,
    jam: 0,
    jamX: 0,
    jamY: 0,
    jamZ: 0,
    ledgeX: 0,
    ledgeZ: 0,
    ledgeTop: 0,
    climb: 0,
    ahead: 0,
    rise: 0,
    roadDist: 0,
    prevButtons: 0,
    spawn: { x: spawn.x, y: spawn.y, z: spawn.z },
    falls: 0,
    team,
    hp: heroHp(hero),
    formHp: 0,
    act: 0,
    actT: 0,
    combo: 0,
    chain: 0,
    lightBuf: false,
    charge: 0,
    hitMask: 0,
    hitstop: 0,
    aiX: 0,
    aiZ: 0,
    aiT: 0,
    aiB: 0,
    aiN: 0,
    burst: 0,
    invuln: 0,
    stagger: 0,
    launchT: 0,
    spin: 0,
    tech: 0,
    bounces: 0,
    skid: false,
    kbX: 0,
    kbZ: 0,
    kbT: 0,
    guardHp: 60,
    poise: heroCombat(hero).poise,
    lastHitBy: -1,
    lastHitT: 0,
    respawnT: 0,
    kills: 0,
    deaths: 0,
    maxHp: heroHp(hero),
    cd: [0, 0, 0, 0, 0, 0, 0, 0],
    ch: [0, 0, 0, 0, 0, 0, 0, 0],
    chT: [0, 0, 0, 0, 0, 0, 0, 0],
    cast: 0,
    castT: 0,
    nat: 0,
    castI: -1,
    castP: 0,
    castK: 0,
    castHit: [], aimV: 0, leapV: 0, leapT: 0, leapY: 0, steadyN: 0,
    cdx: 0,
    cdy: 0,
    cdz: -1,
    mkx: 0,
    mky: 0,
    mkz: 0,
    bT: 0,
    bSpeed: 1,
    bDmg: 1,
    bKb: 1,
    bReduce: 0,
    bFly: false,
    bReflect: 0,
    bDodge: 0,
    fly: 0,
    burnT: 0,
    giant: 1,
    giantT: 0,
    owner: -1,
    clone: 0,
    cloneDmg: 1,
    gravMul: 1,
    dfT: 0,
    dfKind: 0,
    dfReduce: 0,
    dfThorn: 0,
    dfRegen: 0,
    dfShots: 0,
    pyT: 0,
    pyHit: false,
    atkK: 0,
    atkI: 0,
    atkConn: false,
    atkHi: -1,
    lightT: 0,
    bufL: 0,
    bufH: 0,
    bufJ: 0,
    juggle: 0,
    jugT: 0,
    counterT: 0,
    downT: 0,
    crit: 0,
    critT: 0,
    critD: 0,
    critH: 0,
    arc: { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, n: 0, t: 0 },
    critW: 0,
    atkV: 0,
    rushN: 0,
    rushA: 0,
    hlpT: 0,
    hlpF: 0,
    brT: 0,
    aiR: 0,
    aiS: 0,
    wakeT: 0,
    reactDir: 0,
    reactH: 1,
    reactT: 999,
    slowT: 0,
    wetT: 0,
    skT: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  }
}
