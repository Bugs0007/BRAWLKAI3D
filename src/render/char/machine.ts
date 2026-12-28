// Animation state machine. Input: a plain snapshot of the sim fighter (AnimIn).
// Output: one named state and the seconds spent in it. No three.js, so it runs
// in tests. Render only: it reads the sim and never writes it.
export const ANIM_STATES = [
  'idle', 'walk', 'run', 'sprint', 'flowsprint',
  'crouch_enter', 'crouch_idle', 'crouch_walk', 'crouch_exit', 'slide_in', 'slide', 'slide_out',
  'jump', 'jump2', 'fall', 'land_soft', 'land_hard', 'land_roll', 'airdash', 'pound_start', 'pound_fall', 'pound_impact',
  'wall_cling', 'wall_run', 'wall_run_up', 'wall_kick', 'ledge',
  'hover', 'fly', 'fly_fast', 'fly_boost', 'fly_stop', 'fly_land',
  'firedash', 'icesurf', 'earthride', 'airball', 'rush', 'blinkstep',
  'light1', 'light2', 'light3', 'attack', 'attack_b', 'charge', 'release',
  'guard_in', 'guard', 'guard_break', 'stagger', 'knock_fly', 'knocked_down', 'getup', 'ko', 'respawn', 'victory',
  'cast_wind', 'cast', 'cast_recover',
  'grab', 'held',
] as const
export type AnimState = (typeof ANIM_STATES)[number]

/** What the animation needs from one sim fighter. */
export type AnimIn = {
  move: string // sim MoveState
  st: number // seconds in the sim move state
  grounded: boolean
  vx: number
  vy: number
  vz: number
  facing: number
  yawRate: number // rad/s, set by the caller
  act: number // ACT.*
  actT: number // seconds in the act
  actDur: number // seconds the current light hit lasts
  combo: number
  charge: number // 0..1
  guardHp: number
  stagger: number // seconds left
  kbT: number // seconds of knockback left
  landLag: number // seconds
  airJumps: number
  fly: boolean
  crouch: boolean // crouch held (previous tick)
  wallMode: number
  /** ledge climb 0..1 */
  climb?: number
  castSlot: number // 0 = none
  castI: number // -1 windup, 0.. pattern index, >=len recovery
  castLen: number // pattern count
  castKind: string // pattern kind at castI (or the first, in windup)
  castT: number // seconds since the cast began
  castWind: number // windup seconds
  /** moves (M4): pose style, side (+1 right, -1 left), hit window as fractions of the move */
  atkStyle?: string
  atkSide?: number
  atkHu?: number
  atkHu2?: number
  atkKind?: number
  reactDir?: number // last hit: 0 front 1 right 2 back 3 left
  reactH?: number // 0 low 1 mid 2 high
  reactT?: number // ticks since the last hit
  /** a grab: the part (HOLD.* of combat/grab.ts), how far it is (0..1), ticks in it, blows so far, and if he is the one who is held */
  grab?: { m: number; u: number; t: number; n: number; held: boolean; /** hero of the holder */ by?: string }
}

export const ACTN = { NONE: 0, LIGHT: 1, CHARGE: 2, RELEASE: 3, GUARD: 4, STAGGER: 5, DEAD: 6, CAST: 7, ATTACK: 8, GRAB: 9 } as const

export type Tuning = { walk: number; run: number; sprint: number } // natural speeds m/s (from clipMeta)
export const DEFAULT_SPEEDS: Tuning = { walk: 1.5, run: 4.5, sprint: 7.5 }

/** Seconds a state holds before it may end (one-shots). 0 = no fixed length. */
export const HOLD: Partial<Record<AnimState, number>> = {
  crouch_enter: 0.18, crouch_exit: 0.2, slide_in: 0.14, slide_out: 0.22, jump2: 0.4, land_soft: 0.16, land_hard: 0.42, land_roll: 0.5,
  pound_start: 0.18, pound_impact: 0.42, wall_kick: 0.38, fly_stop: 0.3, fly_land: 0.32, knocked_down: 0.5, getup: 0.62, respawn: 0.7,
}

/** seconds in the air below which a blow is only a hop */
const HOP = 0.36
const LOCO = new Set<AnimState>(['idle', 'walk', 'run', 'sprint', 'flowsprint'])

export class Machine {
  state: AnimState = 'idle'
  t = 0
  prev: AnimState = 'idle'
  force: AnimState | null = null
  // memory
  private airT = 0
  private dt = 1 / 60
  private fallV = 0
  private lastAirJumps = 0
  private launched = false
  private offT = 0 // seconds since the feet left the floor
  private wasDead = false
  private lastMove = 'ground'
  private lastActT = 0
  private lastAct = 0
  private lastFly = false
  private lastHs = 0
  private guardBroke = false
  /** set when the clips are known: walk/run/sprint natural speeds */
  speeds: Tuning = DEFAULT_SPEEDS
  /** event hook for the animator: landed with this downward speed */
  landed = 0

  update(i: AnimIn, dt: number): AnimState {
    this.dt = dt
    this.offT = i.grounded ? 0 : this.offT + dt
    const next = this.force ?? this.pick(i)
    if (next !== this.state) {
      this.prev = this.state
      this.state = next
      this.t = 0
    } else this.t += dt
    this.lastMove = i.move
    this.lastActT = i.actT
    this.lastAct = i.act
    this.lastFly = i.fly
    this.lastHs = Math.hypot(i.vx, i.vz)
    this.lastAirJumps = i.airJumps
    return this.state
  }

  private sticky(s: AnimState): boolean {
    const h = HOLD[s]
    return h !== undefined && this.state === s && this.t < h
  }

  private pick(i: AnimIn): AnimState {
    const hs = Math.hypot(i.vx, i.vz)
    const cur = this.state
    // --- death and respawn
    if (i.act === ACTN.DEAD) {
      this.wasDead = true
      return 'ko'
    }
    if (this.wasDead) {
      this.wasDead = false
      this.launched = false
      if (i.move !== 'pound') return 'respawn' // he dives back into the fight
    }
    if (cur === 'respawn' && this.sticky('respawn')) return 'respawn'
    if (i.grab) {
      this.launched = false
      return i.grab.held ? 'held' : 'grab'
    }
    // --- sticky one-shots that nothing may cut short (but a hit or an attack)
    const busy = i.act !== ACTN.NONE
    if (!busy) {
      for (const s of ['knocked_down', 'getup'] as const) {
        if (cur === s && this.sticky(s) && hs < 2.5 && !i.fly) return s
      }
      if (cur === 'knocked_down' && !this.sticky('knocked_down')) return 'getup'
    }
    // --- combat
    switch (i.act) {
      case ACTN.STAGGER:
        if (cur === 'guard' || cur === 'guard_in' || cur === 'guard_break') {
          this.guardBroke = true
        }
        if (this.guardBroke && i.guardHp <= 1) return 'guard_break'
        this.guardBroke = false
        // a short hop from a blow in a string: he stumbles on his feet, he does not fall flat
        if (cur === 'knock_fly' && i.grounded && this.t < HOP) {
          this.launched = false
          return 'stagger'
        }
        // on the floor after the flight: he lies, he does not stand up to stagger
        if (this.launched && i.grounded && i.vy < 1 && (cur === 'knock_fly' || cur === 'knocked_down')) return 'knocked_down'
        // the small hop from a light blow is no flight: before, he jumped into the flight pose for two or three frames and back
        if (cur !== 'knock_fly' && this.offT < 0.3 && i.vy < 3 && Math.hypot(i.vx, i.vz) < 11) return 'stagger'
        if (i.kbT > 0 && Math.hypot(i.vx, i.vz, i.vy) > 6 && (!i.grounded || i.vy > 1)) {
          this.launched = true
          return 'knock_fly'
        }
        if (cur === 'knock_fly' && !i.grounded) return 'knock_fly'
        return 'stagger'
      case ACTN.GUARD:
        this.guardBroke = false
        return cur === 'guard' || (cur === 'guard_in' && this.t > 0.12) ? 'guard' : 'guard_in'
      case ACTN.CHARGE:
        return 'charge'
      case ACTN.RELEASE:
        return 'release'
      case ACTN.ATTACK: {
        const isA = cur === 'attack' || cur === 'attack_b'
        if (!isA) return 'attack'
        // a new move (the timeline went back) flips between two states so the pose restarts
        return i.actT < this.lastActT - 0.001 ? (cur === 'attack' ? 'attack_b' : 'attack') : cur
      }
      case ACTN.LIGHT:
        return i.combo === 0 ? 'light1' : i.combo === 1 ? 'light2' : 'light3'
      case ACTN.CAST:
        if (i.castI < 0) return 'cast_wind'
        if (i.castI >= i.castLen) return 'cast_recover'
        return 'cast'
    }
    this.guardBroke = false
    if (cur === 'knock_fly' && i.grounded && this.t < HOP) {
      this.launched = false
      return 'stagger'
    }
    // after a knock fly: lie, then get up
    if (this.launched && i.grounded && (cur === 'knock_fly' || cur === 'stagger')) {
      this.launched = false
      return 'knocked_down'
    }
    if (cur === 'knock_fly' && i.grounded) return 'knocked_down'
    // --- movement
    const m = i.move
    // landing memory
    if (!i.grounded && m !== 'wallrun' && m !== 'ledge') {
      this.airT += this.dt
      if (i.vy < 0) this.fallV = Math.max(this.fallV, -i.vy)
    }
    const justLanded = i.grounded && (this.lastMove === 'air' || this.lastMove === 'pound' || this.lastMove === 'airdash' || this.lastMove === 'wallrun')
    if (justLanded) {
      const fv = this.fallV
      const wasFly = this.lastFly
      const wasPound = this.lastMove === 'pound'
      this.fallV = 0
      this.airT = 0
      this.landed = fv
      if (wasPound) return 'pound_impact'
      if (wasFly) return 'fly_land'
      if (m === 'roll') return 'land_roll'
      if (i.landLag > 0 || fv > 9) return 'land_hard'
      if (hs < 3.5 && fv > 2.5) return 'land_soft'
    }
    if (i.grounded) {
      this.airT = 0
      this.fallV = 0
    }
    if (this.sticky('land_hard') && hs < 4) return 'land_hard'
    if (this.sticky('land_soft') && hs < 3.5) return 'land_soft'
    if (this.sticky('land_roll')) return 'land_roll'
    if (this.sticky('pound_impact')) return 'pound_impact'
    if (this.sticky('fly_land') && hs < 4) return 'fly_land'
    if (this.sticky('wall_kick') && !i.grounded) return 'wall_kick'

    switch (m) {
      case 'wallrun':
        if (i.wallMode === 2) return 'wall_run_up'
        return hs < 2.2 ? 'wall_cling' : 'wall_run'
      case 'ledge':
        return 'ledge'
      case 'pound':
        return cur === 'pound_start' && this.t < (HOLD.pound_start ?? 0.18) ? 'pound_start' : cur === 'pound_fall' || this.t >= 0.18 ? 'pound_fall' : 'pound_start'
      case 'firedash':
      case 'icesurf':
      case 'earthride':
      case 'airball':
      case 'rush':
      case 'blinkstep':
        return m
      case 'roll':
        return 'land_roll'
      case 'slide':
        return this.sticky('slide_in') ? 'slide_in' : cur === 'slide' || cur === 'slide_in' ? 'slide' : 'slide_in'
      case 'airdash':
        return i.fly ? 'fly_boost' : 'airdash'
      case 'air': {
        if (i.fly) {
          const bs = this.lastHs
          if (cur !== 'fly_stop' && bs > 6 && hs < bs * 0.5 && cur !== 'hover') return 'fly_stop'
          if (cur === 'fly_stop' && this.sticky('fly_stop') && hs < 6) return 'fly_stop'
          if (hs < 1.6 && Math.abs(i.vy) < 1.6) return 'hover'
          return hs > 11 ? 'fly_fast' : 'fly'
        }
        // double jump: the air jump count dropped
        if (i.airJumps < this.lastAirJumps && i.vy > 0) return 'jump2'
        if (cur === 'jump2' && this.sticky('jump2') && i.vy > -2) return 'jump2'
        if (i.vy > 0.5 && this.airT < 0.9) return 'jump'
        // off a small edge without a jump: keep running for a moment, do not flash a jump pose
        if (cur !== 'jump' && this.airT < 0.13 && LOCO.has(cur)) return cur
        return i.vy < -1 || this.airT > 0.4 || cur !== 'jump' ? 'fall' : 'jump'
      }
    }
    // --- ground
    if (this.sticky('slide_out') && hs < 6) return 'slide_out'
    if (cur === 'slide' || cur === 'slide_in') return 'slide_out'
    if (i.crouch) {
      if (cur !== 'crouch_idle' && cur !== 'crouch_walk' && cur !== 'crouch_enter') return 'crouch_enter'
      if (cur === 'crouch_enter' && this.sticky('crouch_enter')) return 'crouch_enter'
      return hs > 0.6 ? 'crouch_walk' : 'crouch_idle'
    }
    if (cur === 'crouch_idle' || cur === 'crouch_walk' || (cur === 'crouch_enter' && !this.sticky('crouch_enter'))) return 'crouch_exit'
    if (cur === 'crouch_exit' && this.sticky('crouch_exit') && hs < 2) return 'crouch_exit'
    return this.loco(hs, cur)
  }

  /** Locomotion by speed, with a little hysteresis so it does not flicker. */
  private loco(hs: number, cur: AnimState): AnimState {
    // gameplay speeds (docs/specs/movement-tuning.json: run 8.5, sprint 11.5 m/s). The run edge sits between the two,
    // so a normal run does not flicker into the sprint pose.
    const E_WALK = 3.5
    const E_RUN = 9
    const E_FLOW = 11.8
    const up = (a: AnimState, edge: number): boolean => hs > edge * (cur === a ? 1.0 : 1.0)
    void up
    const hy = (below: AnimState[], edge: number): boolean => (below.includes(cur) ? hs > edge * 1.06 : hs > edge * 0.94)
    if (hs < 0.35 && !(cur === 'walk' && hs > 0.25)) return 'idle'
    if (!hy(['idle', 'walk'], E_WALK)) return 'walk'
    if (!hy(['idle', 'walk', 'run'], E_RUN)) return 'run'
    if (!hy(['idle', 'walk', 'run', 'sprint'], E_FLOW)) return 'sprint'
    return 'flowsprint'
  }
}
