// Plays the state machine: picks the clip and its time, adds procedural
// layers, cross-fades from the last output pose (no pops), then adds lean,
// look-at and foot placement. Render only: reads the fighter, never writes it.
import { standPose } from './stand'
import { cleanAir, cleanLoco, cleanSprint, levelHead, LOCO, type LocoStyle } from './walk'
import * as THREE from 'three/webgpu'
import { combat as C, heroCombat } from '../../sim/combat/tuning'
import { currentMove } from '../../sim/combat/moves'
import type { AtkStyle } from '../../data/heroes/moves'
import { abilityOf } from '../../sim/abilities/engine'
import { ACT, type Fighter } from '../../sim/fighter'
import { applyPose, blend, Pose, sample, type Clip, type ClipName, type Clips } from './anim'
import { clipMeta, refLegLen, type ClipMeta } from './clipmeta'
import type { Character } from './heroes'
import { updateSprings } from './heroes'
import { applyLayers, fwd, roll, swing, yaw, type Layer } from './layers'
import { ACTN, DEFAULT_SPEEDS, Machine, type AnimIn, type AnimState } from './machine'
import type { Ragdoll } from './ragdoll'
import { BONE_NAMES, type BoneName, type Rig } from './rig'
import { grabU } from '../../sim/combat/grab'
import { Floppy } from './floppy'
import { DEFS, HIT_U, type Def, type P } from './poses'

const MAX_RATE = 2.0 // fastest cadence, as a multiple of the clip's own (walk and run use sqrt of the speed ratio, so this is rarely reached)
const STANCE_CAL = 1 // measured planted-foot speed vs the mean foot speed the grounded animation shows
const MAX_STRIDE = 4 // longest stride, as a multiple of the clip's own
const MAX_TURN_PER_S = 24 // rad/s a bone may turn (a punch is about 15)
// Fast gait (above about 7 m/s): the clip keeps the arms and torso, the legs follow an IK gait. A planted foot stays
// still on the ground (the hip moves over it), so there is no foot slide. The stance is short (a bounding stride), so the
// foot travel stays inside the reach of the leg.
const sat = (x: number): number => Math.max(0, Math.min(1, x))
const ease = (x: number): number => x * x * (3 - 2 * x)

/** Snapshot the parts of a sim fighter that the animation reads. */
export function toAnimIn(f: Fighter, yawRate: number): AnimIn {
  let castKind = ''
  let castLen = 0
  let castWind = 0.1
  if (f.act === ACT.CAST && f.cast > 0) {
    const ab = abilityOf(f, f.cast - 1)
    if (ab) {
      castLen = ab.do.length
      castWind = ab.windup ?? 0.1
      const p = ab.do[Math.max(0, Math.min(ab.do.length - 1, f.castI))]
      castKind = p ? p.kind : ''
    }
  }
  const step = C.light[Math.min(2, Math.max(0, f.combo))]!
  // on the way to the enemy he runs; the blow starts when he is there
  const going = f.act === ACT.ATTACK && f.rushN > 0
  const mvv = going ? null : currentMove(f)
  const hc = heroCombat(f.hero)
  let atk: Partial<AnimIn> = {}
  if (mvv) {
    const h0 = mvv.hits[0]!
    const h1 = mvv.hits[mvv.hits.length - 1]!
    const limb = h0.limb
    atk = {
      atkStyle: mvv.style,
      atkSide: limb === 'lh' || limb === 'lf' ? -1 : limb === 'rh' || limb === 'rf' || limb === 'weapon' ? 1 : f.atkI % 2 === 0 ? 1 : -1,
      atkHu: h0.t0 / mvv.dur,
      atkHu2: h1.t1 / mvv.dur,
      atkKind: f.atkK,
    }
  }
  // wall walk plays the normal ground poses: the body stands on the wall (fighters.ts turns it)
  const wall = f.state === 'wallrun'
  const wvx = f.vel.x - f.wnx * (f.vel.x * f.wnx + f.vel.y * f.wny + f.vel.z * f.wnz)
  const wvy = f.vel.y - f.wny * (f.vel.x * f.wnx + f.vel.y * f.wny + f.vel.z * f.wnz)
  const wvz = f.vel.z - f.wnz * (f.vel.x * f.wnx + f.vel.y * f.wny + f.vel.z * f.wnz)
  const wsp = Math.sqrt(wvx * wvx + wvy * wvy + wvz * wvz)
  const grab = f.act === ACT.GRAB || f.held > 0 ? { m: f.holdM, u: f.held > 0 ? f.holdA : grabU(f), t: f.holdT, n: f.holdN, held: f.held > 0 } : undefined
  return {
    ...(grab ? { grab } : {}),
    ...atk,
    reactDir: f.reactDir,
    reactH: f.reactH,
    reactT: f.reactT,
    move: wall ? 'ground' : f.state === 'skyflight' ? 'air' : f.follow ? 'airdash' : f.brkCd > 284 && f.brkCd <= 300 && f.invuln > 10 ? 'blinkstep' : f.state, // sky flight plays the flight states
    st: f.st / 60,
    grounded: wall || f.grounded,
    vx: wall ? 0 : f.vel.x,
    vy: wall ? 0 : f.vel.y,
    vz: wall ? -wsp : f.vel.z,
    facing: wall ? 0 : f.facing,
    yawRate,
    act: going ? ACT.NONE : f.act,
    actT: f.actT / 60,
    actDur: mvv ? mvv.dur / hc.attack_speed : step.startup + step.active + step.recovery,
    combo: f.combo,
    charge: Math.min(1, f.charge / 72),
    guardHp: f.guardHp,
    stagger: f.stagger / 60,
    kbT: Math.max(f.kbT, f.launchT) / 60,
    landLag: f.landLag / 60,
    airJumps: f.airJumps,
    fly: f.fly === 1 || f.state === 'skyflight',
    crouch: (f.prevButtons & 2) !== 0,
    wallMode: wall ? 0 : f.wallMode,
    climb: f.state === 'ledge' ? f.climb / 13 : 0,
    castSlot: f.cast,
    castI: f.castI,
    castLen,
    castKind,
    castT: f.castT / 60,
    castWind,
  }
}

export type AnimOpts = {
  /** world ground height under (x, z); default flat at the root height */
  groundAt?: (x: number, z: number) => number
}

export class Animator {
  readonly machine = new Machine()
  private a = new Pose() // target pose of the current state
  private b = new Pose() // second pose (locomotion blend)
  private from = new Pose() // output when the state last changed
  private out = new Pose()
  private fin = new Pose()
  private fade = 1
  private blendDur = 0.15
  private clock = 0
  private phase = 0
  private lastFacing: number | null = null
  private lastHs = 0
  private turn = 0
  private accel = 0
  private flyLean = 0
  private gaitW = 0
  private groundW = 0
  private lean = 0
  private bankR = 0
  private lookYaw = 0
  private lookPitch = 0
  private lastState: AnimState = 'idle'
  private started = false
  private started2 = false
  private prevOut = new Pose()
  private floppy = new Floppy()
  /** the lab can pin a state or the whole pose clock */
  groundAt: AnimOpts['groundAt']
  lastPose = this.fin
  meta: Record<string, ClipMeta> | null = null
  /** the Def and clip chosen in the last update (for the lab and tests) */
  curDef: Def = DEFS.idle
  curClip: ClipName = 'idle'
  /** the code-built standing pose (look.idle = 'stand'), built once for this rig */
  private stand: Pose | null = null
  private clean = false
  private cleanW = 0
  private sprinting = false
  /** sprint plays the mocap clip (no IK gait); see look.sprint */
  readonly mocapSprint: boolean = false
  private sprintDrop = 0
  private lock = { l: { w: 0, on: false, x: 0, z: 0 }, r: { w: 0, on: false, x: 0, z: 0 } }
  private fistW = 0
  private morphs: THREE.Mesh[] = []
  private footHalf = LOCO.walk.footHalf
  /** the last foot slide measure: speed of the planted foot in the root frame */
  constructor(readonly ch: Character) {
    // every hero on a MakeHuman body moves like EMBER (user, 2026-12-05): the stand idle and the clean walk, run and
    // sprint. look.idle / look.walk still turn them on for the other bodies.
    if (ch.look?.idle === 'stand' || ch.mh) this.stand = standPose(ch.rig)
    this.clean = ch.look?.walk === 'clean' || !!ch.mh
    // the mocap sprint is a candidate: on with ?sprint=mocap until it is approved; the IK sprint gait is the default
    const q = (globalThis as { location?: { search?: string } }).location?.search ?? ''
    this.mocapSprint = ch.look?.sprint === 'mocap' && /[?&]sprint=mocap\b/.test(q)
    ch.root.traverse(o => {
      const m = o as THREE.Mesh
      if (m.isMesh && m.morphTargetInfluences?.length) this.morphs.push(m)
    })
  }

  get state(): AnimState {
    return this.machine.state
  }

  /** Force a state (lab). null = follow the sim. */
  setForce(s: AnimState | null): void {
    this.machine.force = s
  }

  private clipFor(def: Def, clips: Clips, hs: number): { name: ClipName; clip: Clip } {
    let name: ClipName = def.clip ?? (hs > 0.35 ? (hs > this.machine.speeds.run * 0.8 ? 'run' : 'walk') : 'idle')
    if (!clips[name]) name = def.alt && clips[def.alt] ? def.alt : clips['idle'] ? 'idle' : (Object.keys(clips)[0] as ClipName)
    return { name, clip: clips[name] }
  }

  update(f: Fighter, clips: Clips, dt: number): void {
    const hs = Math.hypot(f.vel.x, f.vel.z)
    let yawRate = 0
    if (this.lastFacing !== null && dt > 0) {
      let d = f.facing - this.lastFacing
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      yawRate = d / dt
    }
    this.lastFacing = f.facing
    this.step(toAnimIn(f, yawRate), clips, dt, f)
  }

  /** Core step. `f` is only used for the aim and wall side, so tests can pass an input alone. */
  step(i: AnimIn, clips: Clips, dt: number, f?: Pick<Fighter, 'aimYaw' | 'aimPitch' | 'facing' | 'lastWallX' | 'lastWallZ' | 'modeY' | 'modeX' | 'modeZ'>): void {
    this.clock += dt
    if (!this.meta) {
      this.meta = clipMeta(clips)
      const m = this.meta
      this.machine.speeds = { walk: m['walk']?.speed || DEFAULT_SPEEDS.walk, run: m['run']?.speed || DEFAULT_SPEEDS.run, sprint: m['sprint']?.speed || DEFAULT_SPEEDS.sprint }
    }
    const hs = Math.hypot(i.vx, i.vz)
    // smoothed motion inputs
    const k = 1 - Math.exp(-dt * 10)
    this.turn += (i.yawRate - this.turn) * k
    const fx = -Math.sin(i.facing)
    const fz = -Math.cos(i.facing)
    const fv = i.vx * fx + i.vz * fz
    const acc = dt > 0 ? (fv - this.lastHs) / dt : 0
    this.lastHs = fv
    this.accel += (Math.max(-30, Math.min(30, acc)) - this.accel) * (1 - Math.exp(-dt * 8))

    const prevState = this.machine.state
    const state = this.machine.update(i, dt)
    const def = DEFS[state]
    if (state !== prevState) {
      this.from.copy(this.out)
      this.fade = this.started ? 0 : 1
      this.blendDur = def.blend
    }
    if (!this.started) {
      this.started = true
      this.fade = 1
    }
    // flight pitch follows the velocity
    const speed3 = Math.hypot(hs, i.vy)
    const gamma = Math.atan2(i.vy, Math.max(0.01, hs))
    const kf = sat((hs - 1.2) / 9)
    const lean = Math.min(2.4, Math.max(0, (Math.PI / 2 - gamma) * kf + 0.1 * (1 - kf) * Math.sign(1)))
    void speed3
    this.flyLean += ((i.fly || i.move === 'airdash' ? lean : 0) - this.flyLean) * (1 - Math.exp(-dt * 7))
    // wall side: +1 when the wall is on the character's right
    let wallSide = 1
    if (f) {
      const rx = Math.cos(i.facing)
      const rz = -Math.sin(i.facing)
      wallSide = -(f.lastWallX * rx + f.lastWallZ * rz) >= 0 ? 1 : -1
    }
    const slope = f ? Math.atan2(f.modeY, Math.max(0.01, Math.hypot(f.modeX, f.modeZ))) : 0
    const hit = HIT_U[Math.min(2, Math.max(0, i.combo))]!
    const u = state === 'attack' || state === 'attack_b' || state === 'light1' || state === 'light2' || state === 'light3' ? sat(i.actT / Math.max(0.05, i.actDur)) : sat(this.machine.t / (def.dur ?? 1))
    const p: P = {
      t: this.machine.t, hs, vy: i.vy, turn: this.turn, accel: this.accel, flyLean: this.flyLean, slope, wallSide, charge: i.charge,
      kind: i.castKind, castT: i.castT, wind: i.castWind, u, clock: this.clock, rate: 1,
      react: { dir: i.reactDir ?? 0, h: i.reactH ?? 1 },
      atk: i.atkStyle ? { style: i.atkStyle as AtkStyle, side: i.atkSide ?? 1, hu: i.atkHu ?? 0.3, hu2: i.atkHu2 ?? 0.45 } : undefined,
    }
    void hit
    // --- sample the state
    const { name, clip } = this.clipFor(def, clips, hs)
    this.curClip = name
    this.curDef = def
    const meta = this.meta[name]
    const looping = def.loop && clip.loop
    let t: number
    let stride = 1
    const locoClip = !!meta && meta.speed > 0.2 && (state === 'walk' || state === 'run' || state === 'sprint' || state === 'flowsprint' || state === 'crouch_walk' || state === 'wall_run' || state === 'wall_run_up' || def.clip === null)
    const mocapSprint = this.mocapSprint && (state === 'sprint' || state === 'flowsprint')
    const gw0 = (state === 'run' || state === 'sprint' || state === 'flowsprint') && i.grounded && !mocapSprint ? sat((hs - 6) / 1.5) : 0
    this.gaitW += (gw0 - this.gaitW) * (1 - Math.exp(-dt * 12))
    const legRatio = ((this.ch.rig.legLen || refLegLen()) * (this.ch.heroScale ?? 1)) / refLegLen()
    const groundLoco = locoClip && (state === 'walk' || state === 'run' || state === 'sprint' || state === 'flowsprint')
    const wMeta = this.meta['walk']
    const hiName: ClipName = state === 'sprint' || state === 'flowsprint' ? 'sprint' : 'run'
    const hiMeta = this.meta[hiName]
    let wHi = 1 // weight of the run (or sprint) clip against the walk clip
    if (groundLoco && wMeta && hiMeta && clips.walk && clips[hiName] && wMeta.speed > 0 && hiMeta.speed > 0) {
      // Locomotion blend space. Walk and run are one 2-step cycle each and both start at a left-foot strike,
      // so they share one phase and blend without the feet crossing. Natural speed and cycle time follow the blend.
      const vw = wMeta.speed * legRatio
      const vr = hiMeta.speed * legRatio
      wHi = ease(sat((hs - vw) / Math.max(0.1, vr - vw)))
      const v0 = vw + (vr - vw) * wHi
      const T0 = wMeta.len + (hiMeta.len - wMeta.len) * wHi
      let rate: number
      if (this.gaitW > 0.01 && hs >= 6) rate = T0 / this.gait(hs).T // the IK gait sets the cadence
      else {
        // People speed up by both a faster cadence and a longer stride, about equally (k = rate x stride).
        // Slower than the clip: mostly a slower cadence.
        const k = Math.max(0.05, hs) / v0
        rate = k >= 1 ? Math.min(MAX_RATE, Math.sqrt(k)) : Math.max(0.3, Math.pow(k, 0.7))
        stride = Math.min(MAX_STRIDE, k / rate)
      }
      this.phase = (this.phase + (rate * dt) / T0) % 1
      sample(clips.walk, this.phase * wMeta.len, this.b)
      sample(clips[hiName], this.phase * hiMeta.len, this.a)
      blend(this.b, this.a, wHi, this.a)
      t = -1
    } else if (locoClip && meta && this.gaitW > 0.01 && hs >= 6) {
      // gait cycle: stance foot travel = ground speed x stance time; the clip phase follows so arms swing with the legs
      this.phase = (this.phase + dt / this.gait(hs).T) % 1
      t = ((this.phase + meta.contact) % 1) * meta.len
    } else if (locoClip && meta) {
      // phase locked cycle: the planted foot matches the ground speed
      const sp = Math.max(0.2, hs)
      const k = sp / (meta.speed * STANCE_CAL * legRatio)
      const rate = k >= 1 ? Math.min(MAX_RATE, Math.sqrt(k)) : Math.max(0.3, Math.pow(k, 0.7))
      stride = Math.min(MAX_STRIDE, k / rate)
      const cycles = rate / meta.len
      this.phase = (this.phase + cycles * dt) % 1
      t = ((this.phase + meta.contact) % 1) * meta.len
    } else if (state.startsWith('light') && meta) {
      // time warp: the strike frame of the clip lands on the sim hit frame
      const hu = HIT_U[state === 'light1' ? 0 : state === 'light2' ? 1 : 2]!
      t = p.u < hu ? (p.u / hu) * meta.peakT : meta.peakT + ((p.u - hu) / (1 - hu)) * (meta.len - meta.peakT)
    } else t = def.time ? def.time(p) : p.t
    if (t >= 0) {
      if (!looping && !locoClip) t = Math.min(t, clip.frames.length / clip.fps - 0.001)
      sample(clip, t, this.a)
    }
    if (this.stand && state === 'idle') this.a.copy(this.stand)
    const loco = this.clean && !mocapSprint ? locoStyle(state) : null
    this.sprinting = !!loco && loco === LOCO.sprint
    if (this.sprinting) cleanSprint(this.a, this.ch.rig, this.phase, hs)
    else if (loco) cleanLoco(this.a, this.ch.rig, loco, { w: this.gaitW, c: Math.cos(this.phase * Math.PI * 2) })
    const clipBaked = !!def.clip && !!clips[def.clip]
    if (Math.abs(stride - 1) > 0.02) strideLegs(this.a, stride)
    // clean sprint builds the whole upper body itself: the state's lean layers are skipped
    // clean sprint builds the upper body itself, the mocap sprint plays the clip as it is: no state layers
    const dl = (def.fallbackOnly && clipBaked) || this.sprinting || mocapSprint ? undefined : def.layers?.(p)
    if (dl) applyLayers(this.a, dl)
    if (this.clean && (state === 'jump' || state === 'jump2' || state === 'fall')) cleanAir(this.a, this.ch.rig, ease(sat(0.5 - i.vy / 6)))
    if (loco && !this.sprinting) levelHead(this.a, this.ch.rig, loco)
    // sprint arm pump: elbows near 90 degrees, the arm opposite the forward leg swings forward (driven by the gait phase)
    if (!loco && this.gaitW > 0.01 && (state === 'run' || state === 'sprint' || state === 'flowsprint')) {
      const k = this.gaitW * (state === 'run' ? 0.6 : 1) * sat((hs - 5) / 3)
      const c = Math.cos(this.phase * Math.PI * 2)
      applyLayers(this.a, [swing('upperarm_l', -0.55 * k * c), swing('upperarm_r', 0.55 * k * c), swing('lowerarm_l', 0.5 * k), swing('lowerarm_r', 0.5 * k), fwd('spine_02', 0.06 * k)])
    }
    // limp body: loose limbs on hits, launches and falls over (render only)
    {
      const want = state === 'stagger' || state === 'knock_fly' ? 1 : state === 'knocked_down' || state === 'ko' || state === 'guard_break' ? 0.7 : 0
      this.floppy.w += (want - this.floppy.w) * (1 - Math.exp(-dt * (want > this.floppy.w ? 30 : 8)))
      if (this.floppy.w < 0.01 && want === 0) this.floppy.reset()
      else {
        this.floppy.update(dt, i.vx, i.vy, i.vz, i.facing, i.reactT ?? 999, i.reactDir ?? 0)
        applyLayers(this.a, this.floppy.layers())
      }
    }
    if (def.hip && !(def.fallbackOnly && clipBaked)) this.a.hip += def.hip(p)
    // --- cross-fade from the last output
    this.fade = Math.min(1, this.fade + dt / Math.max(0.001, this.blendDur))
    blend(this.from, this.a, ease(this.fade), this.out)
    // turn-rate cap: a far-apart pose change (lying to standing) cannot snap in one frame
    if (this.started2) limitTurn(this.prevOut, this.out, MAX_TURN_PER_S * dt)
    this.prevOut.copy(this.out)
    this.started2 = true
    // --- post layers on a copy
    this.fin.copy(this.out)
    const grounded = def.ground && i.grounded
    // lean into turns and acceleration (grounded locomotion only)
    const locoLike = state === 'run' || state === 'sprint' || state === 'flowsprint' || state === 'walk'
    const wantLean = locoLike ? Math.max(-0.25, Math.min(0.3, this.accel * 0.012 + (state === 'flowsprint' ? 0.14 : state === 'sprint' ? 0.05 : state === 'run' ? 0.11 : 0.02))) : 0
    const wantBank = locoLike ? Math.max(-0.35, Math.min(0.35, this.turn * 0.07 * sat(hs / 4))) : 0
    this.lean += (wantLean - this.lean) * (1 - Math.exp(-dt * 9))
    this.bankR += (wantBank - this.bankR) * (1 - Math.exp(-dt * 9))
    const post: Layer[] = [fwd('spine_01', this.lean), roll('spine_01', this.bankR)]
    // clean locomotion: the head stays level while the body leans
    if (this.clean && !mocapSprint) post.push(fwd('head', -this.lean))
    // look toward the aim: head and chest
    if (f) {
      let ry = f.aimYaw - f.facing
      while (ry > Math.PI) ry -= Math.PI * 2
      while (ry < -Math.PI) ry += Math.PI * 2
      const attacking = i.act === ACTN.LIGHT || i.act === ACTN.ATTACK || i.act === ACTN.RELEASE || i.act === ACTN.CAST || state === 'ko' || state === 'knocked_down' || state === 'getup'
      const w = attacking ? 0.25 : state.startsWith('fly') || state === 'airball' || state === 'knock_fly' ? 0 : 1
      const ty = Math.max(-1.1, Math.min(1.1, ry)) * w
      const tp = Math.max(-0.7, Math.min(0.7, f.aimPitch)) * w
      this.lookYaw += (ty - this.lookYaw) * (1 - Math.exp(-dt * 10))
      this.lookPitch += (tp - this.lookPitch) * (1 - Math.exp(-dt * 10))
      post.push(yaw('spine_03', this.lookYaw * 0.35), yaw('head', this.lookYaw * 0.45), fwd('head', -this.lookPitch * 0.5), fwd('spine_03', -this.lookPitch * 0.25))
    }
    applyLayers(this.fin, post)
    applyPose(this.ch.rig, this.fin)
    calmShoulders(this.ch.rig)
    // fists in the clean sprint (morph target 0 of the MakeHuman body, its clothes and outlines)
    this.fistW += ((this.sprinting || mocapSprint ? 1 : 0) - this.fistW) * (1 - Math.exp(-dt * 8))
    for (const m of this.morphs) m.morphTargetInfluences![0] = this.fistW
    // clean walk: ankles at hip width (the CMU walk crosses the feet like a catwalk)
    const st = this.clean && grounded && !mocapSprint ? locoStyle(state) : null
    this.cleanW += ((st ? 1 : 0) - this.cleanW) * (1 - Math.exp(-dt * 10))
    if (st) this.footHalf = st.footHalf
    // only in the ground locomotion states: on a tucked leg (air, rolls) the sideways IK would flip the knee
    if (st && this.cleanW > 0.01) this.walkFeetX(this.cleanW)
    // --- feet on the ground
    if (this.gaitW > 0.01) this.gaitLegs(hs, this.gaitW)
    this.groundW += ((grounded ? 1 : 0) - this.groundW) * (1 - Math.exp(-dt * 14))
    // the gait places the feet itself: the pelvis shift of placeFeet would pull the lifted foot back down
    // mocap sprint: the clip's own hip bounce and flight stay; feet are locked to the ground only in contact
    if (mocapSprint || this.lock.l.w > 0.01 || this.lock.r.w > 0.01) this.contactLock(mocapSprint && grounded, hs, dt)
    else if (this.groundW > 0.02 && this.gaitW < 0.99) this.placeFeet(this.groundW * (1 - this.gaitW))
    if (this.rag?.on) this.ragPose(this.rag)
    else if (this.rag && this.rag.rise > 0) this.ragRise(this.rag, dt)
    this.ch.root.updateMatrixWorld(true)
    updateSprings(this.ch, dt)
    this.lastState = state
    void swing
  }

  /** knocked out: the ragdoll sets the pose (see ragdoll.ts) */
  rag: Ragdoll | null = null
  readonly bone = (name: string): THREE.Object3D | undefined => this.ch.rig.bones[name as BoneName]

  private readonly lay: THREE.Quaternion[] = BONE_NAMES.map(() => new THREE.Quaternion())
  private readonly layAt = new THREE.Vector3()
  /** He gets up from the pose where he lay. */
  private ragRise(rag: Ragdoll, dt: number): void {
    rag.rise = Math.max(0, rag.rise - dt / 0.38)
    const k = ease(rag.rise), { bones, order } = this.ch.rig
    order.forEach((n, i) => bones[n].quaternion.slerp(this.lay[i]!, k))
    bones.pelvis.position.lerp(this.layAt, k)
  }

  private ragPose(rag: Ragdoll): void {
    const { bones, order, parentIndex, root } = this.ch.rig
    root.updateWorldMatrix(true, false)
    const world: THREE.Quaternion[] = []
    const base = root.getWorldQuaternion(new THREE.Quaternion())
    order.forEach((n, i) => {
      const parent = parentIndex[i]! < 0 ? base : world[parentIndex[i]!]!
      const w = rag.rot.get(n)
      if (w) bones[n].quaternion.copy(parent).invert().multiply(w)
      world[i] = parent.clone().multiply(bones[n].quaternion)
    })
    bones.pelvis.position.copy(root.worldToLocal(this.v1.copy(rag.pelvis)))
    order.forEach((n, i) => this.lay[i]!.copy(bones[n].quaternion))
    this.layAt.copy(bones.pelvis.position)
  }

  private v1 = new THREE.Vector3()
  private v2 = new THREE.Vector3()
  private v3 = new THREE.Vector3()
  private q1 = new THREE.Quaternion()
  private q2 = new THREE.Quaternion()

  /** Lower or raise the pelvis so the lowest foot is on the ground, then bend the planted leg to the ground under it (slopes, stairs). */
  private placeFeet(w: number): void {
    const rig = this.ch.rig
    const root = this.ch.root
    root.updateMatrixWorld(true)
    const sc = root.scale.y || 1
    const fh = rig.build.foot * sc
    const base = root.getWorldPosition(this.v1).y
    const gnd = (x: number, z: number): number => (this.groundAt ? this.groundAt(x, z) : base)
    const fl = rig.bones.foot_l.getWorldPosition(this.v2)
    const dl = gnd(fl.x, fl.z) + fh - fl.y
    const fr = rig.bones.foot_r.getWorldPosition(this.v3)
    const dr = gnd(fr.x, fr.z) + fh - fr.y
    const shift = Math.max(-0.9 * sc, Math.min(0.15 * sc, Math.max(dl, dr))) * w
    const pel = rig.bones.pelvis
    pel.position.y += shift / sc
    root.updateMatrixWorld(true)
    if (!this.groundAt) return
    for (const s of ['l', 'r'] as const) this.legIk(s, gnd, fh, w)
  }

  /**
   * Fast gait numbers for ground speed v (sprinter model, scaled to this rig's legs L):
   * the hip joint stays high (0.92 L at mid-stance, stance knee about 140 degrees); the foot strikes a little
   * ahead of the hip (af) and leaves well behind it (ab) with the heel lifted (hl) and the leg near straight.
   * Cadence rises from 200 to 275 steps/min between 6 and 12.5 m/s; the rest of the speed is flight time.
   * T: cycle time (2 steps). d: stance share of the cycle for one foot.
   */
  private gait(v: number): { T: number; d: number; L: number; af: number; ab: number; hl: number; hj: number; rec: number } {
    const L = this.ch.rig.legLen || refLegLen()
    // clean sprint: the foot lands closer in front of the hip (knee bent at contact)
    const af = (this.sprinting ? 0.25 : 0.36) * L
    const ab = (this.sprinting ? 0.46 : 0.56) * L
    const spm = 180 + 55 * sat((Math.max(v, 4) - 6) / 6.5)
    const T = 120 / spm
    const d = Math.max(0.1, Math.min(0.35, (af + ab) / (Math.max(v, 4) * T)))
    // clean sprint: the heel rises less (the foot tips over the toes instead) and folds higher in recovery
    return { T, d, L, af, ab, hl: (this.sprinting ? 0.12 : 0.18) * L, hj: (this.sprinting ? 0.985 : 0.955) * L, rec: this.sprinting ? 0.55 : 0.3 }
  }

  /** Put the feet on the gait: stance feet fixed on the ground, swing feet in an arc. w blends from the clip legs. */
  private gaitLegs(v: number, w: number): void {
    const rig = this.ch.rig
    const root = this.ch.root
    const b = rig.bones
    const g = this.gait(v)
    const vv = Math.max(v, 4)
    const fh = rig.build.foot
    const L = g.L
    const land = 0.03 * L // forefoot strike: the ankle is a little up when the foot lands
    // the hip is lowest in the middle of each stance and rises in the flight between the steps
    const bounce = -0.025 * L * Math.cos(Math.PI * 4 * (this.phase - g.d / 2))
    const pel = b.pelvis
    const hipOff = rig.rest.pelvis.y - rig.rest[`thigh_l`].y
    pel.position.y += (fh + g.hj + bounce + hipOff - pel.position.y) * w
    root.updateMatrixWorld(true)
    for (const s of ['l', 'r'] as const) {
      const u = (this.phase + (s === 'l' ? 0 : 0.5)) % 1
      const H = root.worldToLocal(b[`thigh_${s}`].getWorldPosition(this.v1))
      let z: number
      let y: number
      if (u < g.d) {
        // stance: the foot is fixed to the ground (moves back at the ground speed in the root frame); the forefoot
        // strike settles flat, then the heel rises toward toe-off
        const k = u / g.d
        z = -g.af + k * (g.af + g.ab)
        y = fh + land * (1 - ease(sat(k / 0.25))) + g.hl * ease(sat((k - 0.5) / 0.5))
      } else {
        // swing: a Hermite path from toe-off behind to the strike in front. It ends moving back at the ground speed
        // (the foot paws back), so the strike has no scuff.
        const k = (u - g.d) / (1 - g.d)
        const Ts = (1 - g.d) * g.T
        const k2 = k * k
        const k3 = k2 * k
        z = (2 * k3 - 3 * k2 + 1) * g.ab + (k3 - 2 * k2 + k) * Ts * 0.1 * vv + (-2 * k3 + 3 * k2) * -g.af + (k3 - k2) * Ts * vv
        // heel recovery: the foot folds up under the hip, highest early in the swing
        const y0 = fh + g.hl
        const y1 = fh + land
        // heel recovery: the heel rises highest behind the hip early in the swing (k about 0.3), then the knee
        // drives forward and the shin swings down under it to the strike
        y = y0 + (y1 - y0) * ease(k) + g.rec * L * Math.sin(Math.PI * Math.pow(k, 0.58))
        if (this.sprinting) [z, y] = sprintSwing(k, H.y, fh, L, g.ab, g.af, land, g.hl, vv * Ts)
      }
      if (this.sprinting) this.sprintFoot(s, u, g, y - fh)
      const A = b[`foot_${s}`].getWorldPosition(this.v2)
      const T = root.localToWorld(this.v3.set(H.x, y, z)) // z is fixed to the root, not the hip: the hip sway must not move a planted foot
      T.lerpVectors(A, T, w)
      for (let it = 0; it < 3; it++) this.ikTo(s, T) // a few passes: the first leaves a small error
      if (this.sprinting) this.sprintToes(s, u, g)
    }
    root.updateMatrixWorld(true)
  }

  private legIk(s: 'l' | 'r', gnd: (x: number, z: number) => number, fh: number, w: number): void {
    const rig = this.ch.rig
    const thigh = rig.bones[`thigh_${s}`]
    const calf = rig.bones[`calf_${s}`]
    const foot = rig.bones[`foot_${s}`]
    const H = thigh.getWorldPosition(new THREE.Vector3())
    const K = calf.getWorldPosition(new THREE.Vector3())
    const A = foot.getWorldPosition(new THREE.Vector3())
    const tgtY = gnd(A.x, A.z) + fh
    const dy = tgtY - A.y
    // only a planted foot (close to the ground) is moved
    if (Math.abs(dy) < 0.015 || A.y - tgtY > 0.1) return
    this.ikTo(s, new THREE.Vector3(A.x, A.y + dy * w, A.z))
  }

  /** Two-bone leg IK: bend the leg so the ankle reaches T (world). The foot keeps its world rotation. */
  private ikTo(s: 'l' | 'r', T: THREE.Vector3): void {
    const rig = this.ch.rig
    const thigh = rig.bones[`thigh_${s}`]
    const calf = rig.bones[`calf_${s}`]
    const foot = rig.bones[`foot_${s}`]
    const H = thigh.getWorldPosition(new THREE.Vector3())
    const K = calf.getWorldPosition(new THREE.Vector3())
    const A = foot.getWorldPosition(new THREE.Vector3())
    const l1 = H.distanceTo(K)
    const l2 = K.distanceTo(A)
    const d = Math.min(l1 + l2 - 0.005, Math.max(0.05, T.distanceTo(H)))
    const u = T.clone().sub(H).normalize()
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a))
    // Anatomical pole: a knee only bends toward the front of the body (a little outward). Taking the pole from the
    // last knee position flipped it when the foot passed under the hip, so the knee bent backward like a bird's.
    const root = this.ch.root
    const rq = root.getWorldQuaternion(this.q1)
    const pole = new THREE.Vector3(s === 'l' ? -0.12 : 0.12, 0, -1).applyQuaternion(rq)
    pole.addScaledVector(u, -pole.dot(u))
    if (pole.lengthSq() < 1e-6) {
      // the leg points straight forward or back: bend the knee downward-forward
      pole.set(0, -1, 0).applyQuaternion(rq)
      pole.addScaledVector(u, -pole.dot(u))
    }
    pole.normalize()
    const K2 = H.clone().addScaledVector(u, a).addScaledVector(pole, h)
    const footQ = foot.getWorldQuaternion(new THREE.Quaternion())
    this.rotWorld(thigh, new THREE.Quaternion().setFromUnitVectors(K.clone().sub(H).normalize(), K2.clone().sub(H).normalize()))
    const A1 = foot.getWorldPosition(new THREE.Vector3())
    const Kn = calf.getWorldPosition(new THREE.Vector3())
    const T2 = H.clone().addScaledVector(u, d)
    this.rotWorld(calf, new THREE.Quaternion().setFromUnitVectors(A1.clone().sub(Kn).normalize(), T2.clone().sub(Kn).normalize()))
    // keep the foot's world rotation
    const pq = calf.getWorldQuaternion(new THREE.Quaternion())
    foot.quaternion.copy(pq.invert().multiply(footQ))
    foot.updateMatrixWorld(true)
  }

  /**
   * Foot contact lock (mocap sprint): a foot that comes down is pinned where it landed and moves back at the ground
   * speed (root frame); leg IK holds it there. The pin blends in over about 30 ms and out over about 50 ms as the heel lifts.
   */
  private contactLock(on: boolean, hs: number, dt: number): void {
    const rig = this.ch.rig
    const root = this.ch.root
    root.updateMatrixWorld(true)
    const fh = rig.rest.foot_l.y
    // ground the cycle, not every frame: the lowest foot point of the recent cycle touches the floor (follows a lower
    // point at once, lets go slowly), so the flight between the steps stays
    const lowOf = (s: 'l' | 'r'): number => Math.min(root.worldToLocal(rig.bones[`ball_${s}`].getWorldPosition(this.v1)).y, root.worldToLocal(rig.bones[`foot_${s}`].getWorldPosition(this.v1)).y - fh)
    const low = Math.min(lowOf('l'), lowOf('r'))
    if (!on) this.sprintDrop *= Math.exp(-dt * 8)
    else if (low < this.sprintDrop) this.sprintDrop += (low - this.sprintDrop) * (1 - Math.exp(-dt * 25))
    else this.sprintDrop += (low - this.sprintDrop) * (1 - Math.exp(-dt * 1.5))
    rig.bones.pelvis.position.y -= this.sprintDrop
    root.updateMatrixWorld(true)
    for (const s of ['l', 'r'] as const) {
      const L = this.lock[s]
      const A = root.worldToLocal(rig.bones[`foot_${s}`].getWorldPosition(new THREE.Vector3()))
      const ball = root.worldToLocal(rig.bones[`ball_${s}`].getWorldPosition(new THREE.Vector3()))
      const down = on && ball.y < 0.035 && A.y < fh + 0.07
      L.z += hs * dt // the ground moves back under the runner
      if (down && !L.on) {
        L.on = true
        L.x = A.x
        L.z = A.z
      }
      if (L.on && (!down || Math.abs(A.z - L.z) > 0.3)) L.on = false
      L.w += ((L.on ? 1 : 0) - L.w) * (1 - Math.exp(-dt * (L.on ? 35 : 20)))
      if (L.w < 0.01) continue
      const T = new THREE.Vector3(A.x + (L.x - A.x) * L.w, A.y + (Math.min(A.y, fh) - A.y) * L.w, A.z + (L.z - A.z) * L.w)
      for (let it = 0; it < 2; it++) this.ikTo(s, root.localToWorld(T.clone()))
    }
    root.updateMatrixWorld(true)
  }

  /** Foot pitch for the clean sprint (before the leg IK, which keeps it). up: ankle height over the flat-foot height. */
  private sprintFoot(s: 'l' | 'r', u: number, g: { d: number }, up: number): void {
    const rig = this.ch.rig
    const len = rig.rest[`foot_${s}`].distanceTo(rig.rest[`ball_${s}`])
    const drop = rig.rest[`foot_${s}`].y - rig.rest[`ball_${s}`].y
    // stance: the foot tips over the ball as the ankle rises (forefoot strike, push-off through the toes)
    const tip = (h: number): number => -Math.asin(Math.max(0, Math.min(0.95, (h + drop) / len))) + Math.asin(Math.min(0.95, drop / len))
    let a: number
    if (u < g.d) a = tip(up)
    else {
      // swing: from the toe-off angle, toes up a little as the knee drives, toes down again to land on the forefoot
      const k = (u - g.d) / (1 - g.d)
      const off = tip(0.12 * rig.legLen), land = tip(0.03 * rig.legLen)
      a = off * (1 - ease(sat(k / 0.35))) + land * ease(sat((k - 0.6) / 0.4)) + 0.17 * Math.sin(Math.PI * k)
    }
    const foot = rig.bones[`foot_${s}`]
    const rq = this.ch.root.getWorldQuaternion(this.q1)
    const want = this.q2.copy(rq).multiply(new THREE.Quaternion().setFromAxisAngle(V_X, a))
    foot.quaternion.copy(foot.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(want))
    foot.updateMatrixWorld(true)
  }

  /** In stance the toes stay flat on the ground while the heel rises. */
  private sprintToes(s: 'l' | 'r', u: number, g: { d: number }): void {
    const ball = this.ch.rig.bones[`ball_${s}`]
    const rq = this.ch.root.getWorldQuaternion(new THREE.Quaternion())
    const foot = this.ch.rig.bones[`foot_${s}`].getWorldQuaternion(new THREE.Quaternion())
    const flat = u < g.d ? rq : foot
    ball.quaternion.copy(foot.invert().multiply(flat))
    ball.updateMatrixWorld(true)
  }

  /** Move each ankle sideways (root frame) to hip width, keeping its height and its place front to back. */
  private walkFeetX(w: number): void {
    const root = this.ch.root
    root.updateMatrixWorld(true)
    for (const [s, k] of [['l', -1], ['r', 1]] as const) {
      const A = root.worldToLocal(this.ch.rig.bones[`foot_${s}`].getWorldPosition(new THREE.Vector3()))
      A.x += (k * this.footHalf - A.x) * w
      this.ikTo(s, root.localToWorld(A))
    }
    root.updateMatrixWorld(true)
  }

  private rotWorld(b: THREE.Object3D, delta: THREE.Quaternion): void {
    const wq = b.getWorldQuaternion(this.q1)
    const pq = b.parent!.getWorldQuaternion(this.q2).invert()
    b.quaternion.copy(pq.multiply(delta).multiply(wq))
    b.updateMatrixWorld(true)
  }
}

const sq = new THREE.Quaternion()
const sd = new THREE.Vector3()
/** Make the legs swing wider: longer strides at a cadence the clip can carry. */
function strideLegs(p: Pose, k: number): void {
  const L: Layer[] = []
  for (const b of ['thigh_l', 'thigh_r'] as const) {
    const i = BONE_NAMES.indexOf(b)
    sq.fromArray(p.q, i * 4)
    sd.set(0, 1, 0).applyQuaternion(sq)
    const th = Math.atan2(-sd.z, -sd.y)
    L.push(swing(b, (k - 1) * th))
  }
  applyLayers(p, L)
}

/** Quintic from p0 to p1 over k in [0, 1] with end slopes m0, m1 (per unit k) and zero end accelerations. */
function quintic(p0: number, p1: number, m0: number, m1: number, k: number): number {
  const k2 = k * k, k3 = k2 * k, k4 = k3 * k, k5 = k4 * k
  const h0 = 1 - 10 * k3 + 15 * k4 - 6 * k5
  const h1 = k - 6 * k3 + 8 * k4 - 3 * k5
  const h4 = -4 * k3 + 7 * k4 - 3 * k5
  const h5 = 10 * k3 - 15 * k4 + 6 * k5
  return h0 * p0 + h1 * m0 + h4 * m1 + h5 * p1
}

const lq1 = new THREE.Quaternion()
const lq2 = new THREE.Quaternion()
/** Keep each bone within `cap` radians of where it was last frame. */
function limitTurn(prev: Pose, cur: Pose, cap: number): void {
  for (let i = 0; i < BONE_NAMES.length; i++) {
    lq1.fromArray(prev.q, i * 4)
    lq2.fromArray(cur.q, i * 4)
    const ang = 2 * Math.acos(Math.min(1, Math.abs(lq1.dot(lq2))))
    if (ang > cap) {
      lq1.slerp(lq2, cap / ang)
      lq1.toArray(cur.q, i * 4)
    }
  }
  const dh = cur.hip - prev.hip
  const ch = 0.9 * (1 / 60) * 3 // pelvis height: up to 2.7 leg lengths per second
  if (Math.abs(dh) > ch) cur.hip = prev.hip + Math.sign(dh) * ch
}

/**
 * The CMU clips lift the clavicles up to 25 deg (a shrug) in walk and run: on the MakeHuman bodies the shoulders
 * then rise to the ears. Keep CLAVICLE_KEEP of the clip's clavicle turn; the upper arm keeps its world direction,
 * so the arm swing does not change, only the shoulder point drops back.
 */
const V_X = new THREE.Vector3(1, 0, 0)
export const CLAVICLE_KEEP = 0.25
const _qa = new THREE.Quaternion()
const _qc = new THREE.Quaternion()
const _id = new THREE.Quaternion()
export function calmShoulders(rig: Rig): void {
  for (const s of ['l', 'r'] as const) {
    const c = rig.bones[`clavicle_${s}`], u = rig.bones[`upperarm_${s}`]
    _qa.copy(c.quaternion).multiply(u.quaternion) // upper arm relative to the chest
    c.quaternion.slerp(_id, 1 - CLAVICLE_KEEP)
    u.quaternion.copy(_qc.copy(c.quaternion).invert().multiply(_qa))
  }
}

/** The clean locomotion style of a state (heroes with look.walk = 'clean'), or null. */
function locoStyle(state: AnimState): LocoStyle | null {
  return state === 'walk' ? LOCO.walk : state === 'run' ? LOCO.run : state === 'sprint' || state === 'flowsprint' ? LOCO.sprint : null
}

/**
 * Clean sprint swing path of the ankle (root frame: z back is +, y up), k = 0 at toe-off to 1 at the strike.
 * Key poses of a sprinter: toe-off far behind; heel folds up under the buttock; the knee drives forward with
 * the foot behind and below it (the shin points down and back, not straight down); the shin opens forward;
 * a small paw-back into the strike. Hermite segments, tangents from the neighbours (Catmull-Rom).
 */
export const SPRINT_SWING: [number, number, number][] = [
  // k, z (x leg length L, + = behind the hip), y (x L, from the hip joint down: negative)
  [0, NaN, NaN], // toe-off: filled in (gait ab, ankle height)
  [0.2, 0.56, -0.72], // the leg trails after toe-off: the legs make a split in the flight
  [0.42, 0.18, -0.35], // heel under the buttock
  [0.66, -0.3, -0.46], // knee drive: foot in front of and below the hip
  [0.86, -0.46, -0.82], // shin reaches forward and down
  [1, NaN, NaN], // strike: filled in (gait af)
]
export function sprintSwing(k: number, hipY: number, fh: number, L: number, ab: number, af: number, land: number, hl: number, vTs: number): [number, number] {
  const P = SPRINT_SWING.map(([t, z, y]) => [t, z * L, hipY + y * L] as [number, number, number])
  P[0] = [0, ab, fh + hl]
  P[P.length - 1] = [1, -af, fh + land]
  // end tangents (per unit k): leaving toe-off still moving back and up a little; arriving with a small paw-back
  const t0 = [0.08 * vTs, 1.4 * L], t4 = [0.1 * vTs, -0.4 * L]
  let i = 0
  while (i < P.length - 2 && k > P[i + 1]![0]) i++
  const a = P[i]!, b = P[i + 1]!
  const h = b[0] - a[0]
  const tan = (j: number, c: 1 | 2): number => {
    if (j === 0) return c === 1 ? t0[0]! : t0[1]!
    if (j === P.length - 1) return c === 1 ? t4[0]! : t4[1]!
    return (P[j + 1]![c] - P[j - 1]![c]) / (P[j + 1]![0] - P[j - 1]![0])
  }
  const u = Math.max(0, Math.min(1, (k - a[0]) / h))
  const u2 = u * u, u3 = u2 * u
  const H = (c: 1 | 2): number => (2 * u3 - 3 * u2 + 1) * a[c] + (u3 - 2 * u2 + u) * h * tan(i, c) + (-2 * u3 + 3 * u2) * b[c] + (u3 - u2) * h * tan(i + 1, c)
  return [H(1), H(2)]
}
