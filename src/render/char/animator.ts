// Plays the state machine: picks the clip and its time, adds procedural
// layers, cross-fades from the last output pose (no pops), then adds lean,
// look-at and foot placement. Render only: reads the fighter, never writes it.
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
import { BONE_NAMES } from './rig'
import { Floppy } from './floppy'
import { DEFS, HIT_U, type Def, type P } from './poses'

const MAX_RATE = 2.0 // fastest cadence, as a multiple of the clip's own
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
  const mvv = currentMove(f)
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
  return {
    ...atk,
    reactDir: f.reactDir,
    reactH: f.reactH,
    reactT: f.reactT,
    move: wall ? 'ground' : f.state === 'skyflight' ? 'air' : f.state, // sky flight plays the flight states
    st: f.st / 60,
    grounded: wall || f.grounded,
    vx: wall ? 0 : f.vel.x,
    vy: wall ? 0 : f.vel.y,
    vz: wall ? -wsp : f.vel.z,
    facing: wall ? 0 : f.facing,
    yawRate,
    act: f.act,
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

const meanCache = new WeakMap<Clip, Float32Array>()
const _qa = new THREE.Quaternion()
const _qb = new THREE.Quaternion()
/** Mean pose of a looping clip (per bone, sign aligned to the first frame). */
function clipMean(c: Clip): Float32Array {
  let m = meanCache.get(c)
  if (m) return m
  m = new Float32Array(BONE_NAMES.length * 4)
  for (let b = 0; b < BONE_NAMES.length; b++) {
    let x = 0, y = 0, z = 0, w = 0
    const f0 = c.frames[0]!
    for (const f of c.frames) {
      let sgn = f[b * 4]! * f0[b * 4]! + f[b * 4 + 1]! * f0[b * 4 + 1]! + f[b * 4 + 2]! * f0[b * 4 + 2]! + f[b * 4 + 3]! * f0[b * 4 + 3]!
      sgn = sgn < 0 ? -1 : 1
      x += f[b * 4]! * sgn
      y += f[b * 4 + 1]! * sgn
      z += f[b * 4 + 2]! * sgn
      w += f[b * 4 + 3]! * sgn
    }
    const l = Math.hypot(x, y, z, w) || 1
    m.set([x / l, y / l, z / l, w / l], b * 4)
  }
  meanCache.set(c, m)
  return m
}
const EXAG: [string, number][] = [['upperarm_l', 1], ['upperarm_r', 1], ['lowerarm_l', 0.7], ['lowerarm_r', 0.7], ['spine_02', 1.1], ['spine_03', 1.1], ['clavicle_l', 0.5], ['clavicle_r', 0.5]]
/** Push selected bones away from the clip mean: q = slerp(mean, q, 1 + (g - 1) * weight). */
function exaggerate(p: Pose, mean: Float32Array, g: number): void {
  for (const [name, wt] of EXAG) {
    const b = BONE_NAMES.indexOf(name as never)
    if (b < 0) continue
    _qa.fromArray(mean, b * 4)
    _qb.fromArray(p.q, b * 4)
    if (_qa.dot(_qb) < 0) _qa.set(-_qa.x, -_qa.y, -_qa.z, -_qa.w)
    _qa.slerp(_qb, 1 + (g - 1) * wt)
    _qa.toArray(p.q, b * 4)
  }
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
  /** the last foot slide measure: speed of the planted foot in the root frame */
  constructor(readonly ch: Character) {}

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
    const gw0 = (state === 'run' || state === 'sprint' || state === 'flowsprint') && i.grounded ? sat((hs - 6) / 1.5) : 0
    this.gaitW += (gw0 - this.gaitW) * (1 - Math.exp(-dt * 12))
    if (locoClip && meta && this.gaitW > 0.01 && hs >= 6) {
      // gait cycle: stance foot travel = ground speed x stance time; the clip phase follows so arms swing with the legs
      this.phase = (this.phase + dt / this.gait(hs).T) % 1
      t = ((this.phase + meta.contact) % 1) * meta.len
    } else if (locoClip && meta) {
      // phase locked cycle: the planted foot matches the ground speed
      const legRatio = ((this.ch.rig.legLen || refLegLen()) * (this.ch.heroScale ?? 1)) / refLegLen()
      const sp = Math.max(0.2, hs)
      const want = sp / (meta.speed * STANCE_CAL * legRatio) // cadence multiple that would match the ground speed
      const rate = Math.min(want, MAX_RATE)
      stride = Math.min(MAX_STRIDE, want / rate)
      const cycles = rate / meta.len
      this.phase = (this.phase + cycles * dt) % 1
      t = ((this.phase + meta.contact) % 1) * meta.len
    } else if (state.startsWith('light') && meta) {
      // time warp: the strike frame of the clip lands on the sim hit frame
      const hu = HIT_U[state === 'light1' ? 0 : state === 'light2' ? 1 : 2]!
      t = p.u < hu ? (p.u / hu) * meta.peakT : meta.peakT + ((p.u - hu) / (1 - hu)) * (meta.len - meta.peakT)
    } else t = def.time ? def.time(p) : p.t
    if (!looping && !locoClip) t = Math.min(t, clip.frames.length / clip.fps - 0.001)
    sample(clip, looping || locoClip ? t : t, this.a)
    const clipBaked = !!def.clip && !!clips[def.clip]
    if (locoClip && (state === 'run' || state === 'sprint' || state === 'flowsprint' || state === 'walk')) {
      // the CMU jog swings the arms and twists the torso far less than a real run: scale the motion about its mean
      const g = state === 'walk' ? 1.9 : state === 'run' ? 2.4 : 2.0
      exaggerate(this.a, clipMean(clip), g)
    }
    if (stride > 1.02) strideLegs(this.a, stride)
    const dl = def.fallbackOnly && clipBaked ? undefined : def.layers?.(p)
    if (dl) applyLayers(this.a, dl)
    // sprint arm pump: elbows near 90 degrees, the arm opposite the forward leg swings forward (driven by the gait phase)
    if (this.gaitW > 0.01 && (state === 'run' || state === 'sprint' || state === 'flowsprint')) {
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
    const wantLean = locoLike ? Math.max(-0.25, Math.min(0.3, this.accel * 0.012 + (state === 'sprint' || state === 'flowsprint' ? 0.05 : 0.02))) : 0
    const wantBank = locoLike ? Math.max(-0.35, Math.min(0.35, this.turn * 0.07 * sat(hs / 4))) : 0
    this.lean += (wantLean - this.lean) * (1 - Math.exp(-dt * 9))
    this.bankR += (wantBank - this.bankR) * (1 - Math.exp(-dt * 9))
    const post: Layer[] = [fwd('spine_01', this.lean), roll('spine_01', this.bankR)]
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
    // --- feet on the ground
    if (this.gaitW > 0.01) this.gaitLegs(hs, this.gaitW)
    this.groundW += ((grounded ? 1 : 0) - this.groundW) * (1 - Math.exp(-dt * 14))
    // the gait places the feet itself: the pelvis shift of placeFeet would pull the lifted foot back down
    if (this.groundW > 0.02 && this.gaitW < 0.99) this.placeFeet(this.groundW * (1 - this.gaitW))
    this.ch.root.updateMatrixWorld(true)
    updateSprings(this.ch, dt)
    this.lastState = state
    void swing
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

  /** Gait numbers for ground speed v: cycle time T, foot travel in stance 2a, stance share d, leg stretch ks. */
  private gait(v: number): { T: number; a: number; d: number; L: number; hgt: number } {
    const L0 = this.ch.rig.legLen || refLegLen()
    const L = L0
    const hgt = 0.82 * L
    const a = 0.9 * Math.sqrt(Math.max(0.01, L * L - hgt * hgt))
    const d = 0.28 - 0.13 * sat((v - 6) / 6.5)
    const T = (2 * a) / (Math.max(v, 4) * d)
    return { T, a, d, L, hgt }
  }

  /** Put the feet on the gait: stance feet fixed on the ground, swing feet in an arc. w blends from the clip legs. */
  private gaitLegs(v: number, w: number): void {
    const rig = this.ch.rig
    const root = this.ch.root
    const b = rig.bones
    const g = this.gait(v)
    const vv = Math.max(v, 4)
    const fh = rig.build.foot
    // the hip is lowest in the middle of a stance and rises in the flight between the steps
    const bounce = 1 - 0.06 * Math.cos(Math.PI * 4 * (this.phase - g.d / 2))
    const pel = b.pelvis
    pel.position.y += ((fh + g.hgt * bounce) - pel.position.y) * w
    root.updateMatrixWorld(true)
    for (const s of ['l', 'r'] as const) {
      const u = (this.phase + (s === 'l' ? 0 : 0.5)) % 1
      const H = root.worldToLocal(b[`thigh_${s}`].getWorldPosition(this.v1))
      let z: number
      let y = fh
      if (u < g.d) z = -g.a + (u / g.d) * 2 * g.a
      else {
        // swing: a Hermite path from the back of the stance to the front. It ends moving backward at the ground
        // speed, so the foot lands without a scuff (the next stance starts at the speed of the ground).
        const k = (u - g.d) / (1 - g.d)
        const Ts = (1 - g.d) * g.T
        const k2 = k * k
        const k3 = k2 * k
        z = (2 * k3 - 3 * k2 + 1) * g.a + (k3 - 2 * k2 + k) * Ts * 0.1 * vv + (-2 * k3 + 3 * k2) * -g.a + (k3 - k2) * Ts * vv * 0.35
        y = fh + 0.4 * g.L * Math.pow(Math.sin(Math.PI * k), 0.6)
      }
      const A = b[`foot_${s}`].getWorldPosition(this.v2)
      const T = root.localToWorld(this.v3.set(H.x, y, z)) // z is fixed to the root, not the hip: the hip sway must not move a planted foot
      T.lerpVectors(A, T, w)
      for (let it = 0; it < 3; it++) this.ikTo(s, T) // a few passes: the first leaves a small error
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
    const pole = K.clone().sub(H)
    pole.addScaledVector(u, -pole.dot(u))
    if (pole.lengthSq() < 1e-8) pole.set(0, 0, -1)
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
