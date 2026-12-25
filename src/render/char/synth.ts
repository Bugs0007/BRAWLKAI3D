// Typical sim input for each animation state. The animation lab and the tests
// use it to show or check a state without a running match. Render only.
import { ACTN, DEFAULT_SPEEDS, type AnimIn, type AnimState, type Tuning } from './machine'

export type SynthOpts = { speeds?: Tuning; speed?: number; kind?: string; charge?: number; style?: string }

const BASE: AnimIn = {
  move: 'ground', st: 1, grounded: true, vx: 0, vy: 0, vz: 0, facing: 0, yawRate: 0, act: ACTN.NONE, actT: 0, actDur: 0.36, combo: 0,
  charge: 0, guardHp: 60, stagger: 0, kbT: 0, landLag: 0, airJumps: 1, fly: false, crouch: false, wallMode: 0, castSlot: 0, castI: -1, castLen: 1,
  castKind: '', castT: 0, castWind: 0.2,
}

/** Forward is -z (facing 0). */
export function synthIn(state: AnimState, t = 0, o: SynthOpts = {}): AnimIn {
  const sp = o.speeds ?? DEFAULT_SPEEDS
  const run = (hs: number, extra: Partial<AnimIn> = {}): AnimIn => ({ ...BASE, vz: -hs, ...extra })
  const air = (hs: number, vy: number, extra: Partial<AnimIn> = {}): AnimIn => ({ ...BASE, move: 'air', grounded: false, vz: -hs, vy, ...extra })
  const cast = (phase: -1 | 0 | 1): AnimIn => ({ ...BASE, act: ACTN.CAST, castSlot: 1, castI: phase === 1 ? 1 : phase, castLen: 1, castKind: o.kind ?? 'projectile', castT: t })
  switch (state) {
    case 'idle': return run(0)
    case 'walk': return run(o.speed ?? sp.walk)
    case 'run': return run(o.speed ?? sp.run)
    case 'sprint': return run(o.speed ?? sp.sprint)
    case 'flowsprint': return run(o.speed ?? sp.sprint * 1.7)
    case 'crouch_enter': case 'crouch_idle': case 'crouch_exit': return run(0, { crouch: true })
    case 'crouch_walk': return run(o.speed ?? 1.4, { crouch: true })
    case 'slide_in': case 'slide': case 'slide_out': return run(o.speed ?? 8, { move: 'slide' })
    case 'jump': return air(0, 6)
    case 'jump2': return air(0, 5, { airJumps: 0 })
    case 'fall': return air(0, -7)
    case 'land_soft': return run(0)
    case 'land_hard': return run(0, { landLag: 0.1 })
    case 'land_roll': return run(3, { move: 'roll' })
    case 'airdash': return air(14, 0, { move: 'airdash' })
    case 'pound_start': case 'pound_fall': return air(0, -16, { move: 'pound' })
    case 'pound_impact': return run(0)
    case 'wall_cling': return run(1, { move: 'wallrun', grounded: false, wallMode: 1 })
    case 'wall_run': return run(o.speed ?? 8, { move: 'wallrun', grounded: false, wallMode: 1 })
    case 'wall_run_up': return run(0, { move: 'wallrun', grounded: false, wallMode: 2, vy: 6 })
    case 'wall_kick': return air(3, 6)
    case 'ledge': return run(0, { move: 'ledge', grounded: false })
    case 'hover': return air(0, 0, { fly: true })
    case 'fly': return air(o.speed ?? 6, 0, { fly: true })
    case 'fly_fast': return air(o.speed ?? 16, 0, { fly: true })
    case 'fly_boost': return air(o.speed ?? 22, 0, { fly: true, move: 'airdash' })
    case 'fly_stop': return air(2, 0, { fly: true })
    case 'fly_land': return run(0)
    case 'firedash': return air(o.speed ?? 18, 0, { move: 'firedash' })
    case 'icesurf': return run(o.speed ?? 12, { move: 'icesurf' })
    case 'earthride': return run(o.speed ?? 8, { move: 'earthride' })
    case 'airball': return air(10, 2, { move: 'airball' })
    case 'rush': return run(o.speed ?? 18, { move: 'rush' })
    case 'blinkstep': return air(o.speed ?? 30, 0, { move: 'blinkstep' })
    case 'attack': case 'attack_b': return run(0, { act: ACTN.ATTACK, actT: t, actDur: 1.6, atkStyle: o.style ?? o.kind ?? 'slashH', atkSide: 1, atkHu: 0.3, atkHu2: 0.45 })
    case 'light1': return run(0, { act: ACTN.LIGHT, combo: 0, actT: t, actDur: 0.36 })
    case 'light2': return run(0, { act: ACTN.LIGHT, combo: 1, actT: t, actDur: 0.35 })
    case 'light3': return run(0, { act: ACTN.LIGHT, combo: 2, actT: t, actDur: 0.59 })
    case 'charge': return run(0, { act: ACTN.CHARGE, charge: o.charge ?? Math.min(1, t / 1.2) })
    case 'release': return run(0, { act: ACTN.RELEASE, actT: t })
    case 'guard_in': case 'guard': return run(0, { act: ACTN.GUARD, actT: t })
    case 'guard_break': return run(0, { act: ACTN.STAGGER, guardHp: 0 })
    case 'stagger': return run(0, { act: ACTN.STAGGER, reactDir: o.kind === 'back' ? 2 : o.kind === 'left' ? 3 : o.kind === 'right' ? 1 : 0, reactT: Math.floor(t * 60) })
    case 'knock_fly': return air(-8, 3, { act: ACTN.STAGGER, kbT: 0.4, reactDir: o.kind === 'back' ? 2 : 0, reactT: Math.floor(t * 60) })
    case 'knocked_down': case 'getup': return run(0)
    case 'ko': case 'respawn': return run(0, { act: state === 'ko' ? ACTN.DEAD : ACTN.NONE })
    case 'victory': return run(0)
    case 'cast_wind': return cast(-1)
    case 'cast': return cast(0)
    case 'cast_recover': return cast(1)
    case 'grab': return { ...BASE, act: ACTN.GRAB, grab: { m: 1, u: 0, t: 0, n: 0, held: false } }
    case 'held': return { ...BASE, move: 'air', grounded: false, act: ACTN.STAGGER, stagger: 0.2, grab: { m: 1, u: 0, t: 0, n: 0, held: true } }
  }
}
