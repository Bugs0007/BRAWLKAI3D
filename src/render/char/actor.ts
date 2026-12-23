// A fighter drawn from a finished model (public/models/<hero>.glb, built by tools/make-heroes.py).
// It reads the same state machine as the code-built Animator, so the sim and the other heroes do not change.
// Per frame: pick a source (a clip or a key pose) -> fade from the last pose -> lean, landing, look-at -> feet on the
// ground -> face -> swinging hair and cloth. The parts: actor-rig (maths), actor-poses (data), actor-springs, actor-look.
import * as THREE from 'three/webgpu'
import { ACT, type Fighter } from '../../sim/fighter'
import { currentMove } from '../../sim/combat/moves'
import { Machine, type AnimIn, type AnimState } from './machine'
import { toAnimIn } from './animator'
import { AT, BI, Body, BONES, Bones, NB, NP, qAngles, qMul, qNlerp, type Params } from './actor-rig'
import { answered, attackFor, attackPose, castPose, chargePose, guardPose, idlePose, movePose, releasePose, smooth, STANCE, victoryPose, type AttackOut, type HeroId, type MoveName } from './actor-poses'
import { combat as C, heroCombat } from '../../sim/combat/tuning'
import { MOVE_KINDS } from '../../data/heroes/moves'
import { Springs } from './actor-springs'
import { dressHero } from './actor-look'
import { lerpParams } from './actor-rig'

/** Heroes that have a finished model. Every other hero keeps the code-built body. */
export const ACTORS: Record<string, string> = Object.fromEntries(['ember', 'tide', 'gale', 'boulder'].map(id => [id, `/models/${id}.glb`]))
/** Every finished model has the same skeleton, so they share one clip file. */
const ANIMS = '/models/anims.glb'

/** Natural ground speed of each gait clip in m/s for a leg of 1 m (measured from the planted foot). */
const GAIT = { Walk_Loop: 1.32, Jog_Fwd_Loop: 6.06, Sprint_Loop: 9.09, Crouch_Fwd_Loop: 1.22 } as const
type Gait = keyof typeof GAIT

/** What plays: a clip, or a pose from the pose book. */
export type Play = {
  clip?: string
  /** playback rate for loops and free one shots */
  rate?: number
  /** set: the clip position follows this 0..1 value instead of time */
  at?: number
  once?: boolean
  pose?: 'idle' | 'guard' | 'attack' | 'cast' | 'hold' | 'release' | 'win' | MoveName
  /** seconds to fade from the last pose */
  fade: number
  /** feet stand on the ground: no sole goes under it */
  ground?: boolean
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))
/** Exponential approach that gives the same result at any frame rate. */
const near = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate)

/** State and motion -> what to play. Pure, so tests can check it. leg: hip to ankle in metres. */
export function pickPlay(state: AnimState, t: number, i: AnimIn, leg = 0.72): Play {
  const hs = Math.hypot(i.vx, i.vz)
  const gait = (clip: Gait, lo = 0.7, hi = 1.9, fade = 0.14): Play => ({ clip, rate: clamp(hs / (GAIT[clip] * leg), lo, hi), fade, ground: true })
  const p = (name: NonNullable<Play['pose']>, fade: number, ground = false): Play => ({ pose: name, fade, ground })
  switch (state) {
    case 'idle':
    case 'respawn':
      return p('idle', 0.18, true)
    case 'walk':
      return hs < 1.7 ? gait('Walk_Loop', 0.6, 2.2) : gait('Jog_Fwd_Loop', 0.5, 1.4)
    case 'run':
      return hs < 5 ? gait('Jog_Fwd_Loop') : gait('Sprint_Loop')
    case 'sprint':
    case 'flowsprint':
    case 'rush':
    case 'wall_run':
    case 'wall_run_up':
      return gait('Sprint_Loop', 0.8)
    case 'crouch_enter':
    case 'crouch_idle':
    case 'crouch_exit':
      return { clip: 'Crouch_Idle_Loop', rate: 1, fade: 0.12, ground: true }
    case 'crouch_walk':
      return gait('Crouch_Fwd_Loop', 0.6, 2.4)
    case 'slide_in':
    case 'slide':
      return p('slide', 0.09)
    case 'slide_out':
      return p('idle', 0.16, true)
    case 'icesurf':
      return p('surf', 0.10)
    case 'earthride':
      return p('ride', 0.10)
    case 'airball':
      return p('ball', 0.15)
    case 'jump':
      return p(i.vy > 2.5 || t < 0.12 ? 'rise' : 'peak', t < 0.05 ? 0.07 : 0.22)
    case 'jump2':
    case 'wall_kick':
      return p('tuck', 0.07)
    case 'fall':
      return p(i.vy < -7 ? 'fall' : 'peak', 0.22)
    case 'land_soft':
      return p('idle', 0.10, true)
    case 'land_hard':
    case 'fly_land':
      return t < 0.2 ? p('land', 0.05, true) : p('idle', 0.26, true)
    case 'land_roll':
      return { clip: 'Roll', at: clamp(t / 0.5, 0, 1) * 0.8 + 0.08, once: true, fade: 0.05, ground: true }
    case 'pound_start':
      return p('poundUp', 0.07)
    case 'pound_fall':
      return p('poundDown', 0.06)
    case 'pound_impact':
      return t < 0.28 ? p('pounded', 0.03, true) : p('idle', 0.2, true)
    case 'airdash':
    case 'firedash':
    case 'blinkstep':
    case 'fly_boost':
    case 'fly_fast':
      return p('dash', 0.06)
    case 'fly':
    case 'fly_stop':
    case 'hover':
      return p('peak', 0.2)
    case 'wall_cling':
      return p('cling', 0.08)
    case 'ledge':
      return (i.climb ?? 0) > 0.5 ? p('land', 0.12) : p('hang', 0.08)
    case 'light1':
    case 'light2':
    case 'light3':
    case 'attack':
    case 'attack_b':
      return p('attack', 0.03, i.grounded)
    case 'charge':
      return p('hold', 0.08, i.grounded)
    case 'release':
      return p('release', 0.03, i.grounded)
    case 'cast_wind':
    case 'cast':
    case 'cast_recover':
      return p('cast', 0.05, i.grounded)
    case 'guard_in':
    case 'guard':
      return p('guard', 0.05, true)
    case 'guard_break':
      return p('broken', 0.04, true)
    case 'stagger': {
      const d = i.reactDir ?? 0, h = i.reactH ?? 1
      return p(d === 2 ? 'hitBack' : d === 1 || d === 3 ? 'hitSide' : h === 0 ? 'hitLow' : 'hitFront', 0.035, i.grounded)
    }
    case 'knock_fly':
      return p('thrown', 0.05)
    case 'knocked_down':
      return { clip: 'LayToIdle', at: 0, once: true, fade: 0.12, ground: true }
    case 'getup':
      return { clip: 'LayToIdle', at: clamp(t / 0.85, 0, 1), once: true, fade: 0.1, ground: true }
    case 'ko':
      return { clip: 'Death01', rate: 1.35, once: true, fade: 0.08, ground: true }
    case 'victory':
      return p('win', 0.15, true)
  }
}

// ---- clips as plain arrays ------------------------------------------------------------
type Clip = { n: number; dur: number; q: (Float32Array | null)[]; hips: Float32Array }
export type ClipBook = Map<string, Clip>

function readClips(list: readonly THREE.AnimationClip[]): ClipBook {
  const out: ClipBook = new Map()
  for (const c of list) {
    const q: (Float32Array | null)[] = BONES.map(() => null)
    let hips = new Float32Array(3)
    let count = 2
    for (const t of c.tracks) {
      const [bone, what] = t.name.split('.') as [string, string]
      const v = Float32Array.from(t.values)
      if (what === 'quaternion') {
        q[BI[bone]!] = v
        count = v.length / 4
      } else if (bone === 'pelvis' && what === 'position') hips = v
    }
    out.set(c.name, { n: count, dur: c.duration, q, hips })
  }
  return out
}

function sampleClip(c: Clip, time: number, loop: boolean, body: Body, o: Bones): void {
  const x = clamp((loop ? ((time % c.dur) + c.dur) % c.dur : Math.min(time, c.dur)) / c.dur, 0, 1) * (c.n - 1)
  const i = Math.min(c.n - 2, Math.floor(x))
  const f = x - i
  for (let b = 0; b < NB; b++) {
    const v = c.q[b]
    if (v) qNlerp(o.q, b * 4, v, i * 4, v, i * 4 + 4, f)
  }
  for (let k = 0; k < 3; k++) o.hips[k] = body.rest[k]! + (c.hips[i * 3 + k]! * (1 - f) + c.hips[i * 3 + 3 + k]! * f) * body.leg
}

// ---- loading ------------------------------------------------------------------------------
type Template = { scene: THREE.Group; clips: ClipBook; leg: number }
const templates = new Map<string, Promise<Template>>()
let clipFile: Promise<ClipBook> | null = null

function load(url: string): Promise<Template> {
  let p = templates.get(url)
  if (!p) {
    p = import('three/addons/loaders/GLTFLoader.js').then(async ({ GLTFLoader }) => {
      const loader = new GLTFLoader()
      const [g, clips] = await Promise.all([loader.loadAsync(url), (clipFile ??= loader.loadAsync(ANIMS).then(a => readClips(a.animations)))])
      dressHero(g.scene)
      return { scene: g.scene, clips, leg: (g.scene.userData['radius'] as number | undefined) ?? 0.075 }
    })
    templates.set(url, p)
    p.catch(() => {
      templates.delete(url)
      clipFile = null
    })
  }
  return p
}

/** Where every hero is, so that heads can turn to the nearest enemy. Written by each Actor, stale entries are ignored. */
const seen = new Map<number, { x: number; y: number; z: number; team: number; at: number; dead: boolean }>()

const m4 = new THREE.Matrix4()
const v3 = new THREE.Vector3()
const bq = new Float64Array(4)
const cq = new Float64Array(4)

export class Actor {
  readonly machine = new Machine()
  /** World ground height under (x, z), set by the view. */
  groundAt: ((x: number, z: number) => number) | undefined
  /** World point the head looks at. Not set: the nearest enemy that is a finished hero too. */
  lookAt: { x: number; y: number; z: number } | null = null
  readonly ready: Promise<void>
  readonly hero: HeroId
  private body: Body | null = null
  private bones: THREE.Object3D[] = []
  private springs: Springs | null = null
  private clips: ClipBook | null = null
  private faces: { influence: number[] }[] = []
  private readonly tilt = new THREE.Group()
  // the pose: what plays now, the last output, and the pose a fade starts from
  private readonly now = new Bones()
  private readonly out = new Bones()
  private readonly from = new Bones()
  private readonly prm: Params = new Float64Array(NP)
  private fade = 1
  private fadeLen = 0.1
  private source = ''
  private clipT = 0
  private clock = Math.random() * 20
  private lastState: AnimState = 'idle'
  private side = 1
  // motion memory
  private lastFacing: number | null = null
  private turn = 0
  private lean = 0
  private pitch = 0
  private fwdV = 0
  private lastFwd = 0
  private sideV = 0
  private legYaw = 0
  private back = false
  private sink = 0
  private sinkV = 0
  private air = 0
  private wasGrounded = true
  private lastVy = 0
  private headYaw = 0
  private headPitch = 0
  private blinkT = 2
  private shout = 0
  private hurt = 0
  private grit = 0
  // attacks and casts
  private readonly start: Params = new Float64Array(NP)
  private readonly stretch: AttackOut = { stretch: new Float64Array([1, 1, 1, 1]) }
  private since = 0
  private endT = 0
  private castPart = ''
  private answer = true
  private lastU = 0
  private strong = false
  private heavyHit = 1

  constructor(readonly url: string, readonly root: THREE.Group) {
    this.hero = (Object.keys(ACTORS).find(k => ACTORS[k] === url) ?? 'ember') as HeroId
    root.add(this.tilt)
    this.ready = load(url).then(async tpl => {
      const { clone } = await import('three/addons/utils/SkeletonUtils.js')
      const scene = clone(tpl.scene)
      const find = new Map<string, THREE.Object3D>()
      scene.traverse(o => {
        find.set(o.name, o)
        const mesh = o as THREE.SkinnedMesh
        if (mesh.isSkinnedMesh && mesh.morphTargetInfluences?.length) this.faces.push({ influence: mesh.morphTargetInfluences })
      })
      this.bones = BONES.map(b => find.get(b)!)
      scene.updateMatrixWorld(true)
      this.body = new Body(b => v3.setFromMatrixPosition(find.get(b)!.matrixWorld).toArray())
      this.springs = new Springs(scene, this.body, tpl.leg)
      this.clips = tpl.clips
      this.tilt.add(scene)
    }).catch(e => console.warn(`[brawlkai] model ${url} did not load`, e))
  }

  get state(): AnimState {
    return this.machine.state
  }

  setForce(s: AnimState | null): void {
    this.machine.force = s
  }

  update(f: Fighter, _clips: unknown, dt: number): void {
    let yawRate = 0
    if (this.lastFacing !== null && dt > 0) {
      let d = f.facing - this.lastFacing
      if (d > Math.PI) d -= Math.PI * 2
      if (d < -Math.PI) d += Math.PI * 2
      yawRate = d / dt
    }
    this.lastFacing = f.facing
    const now = performance.now()
    const me = seen.get(f.id) ?? { x: 0, y: 0, z: 0, team: 0, at: 0, dead: false }
    me.x = f.pos.x
    me.y = f.pos.y
    me.z = f.pos.z
    me.team = f.team
    me.dead = f.act === ACT.DEAD
    me.at = now
    seen.set(f.id, me)
    let target = this.lookAt
    if (!target) {
      let best = 144
      for (const o of seen.values()) {
        if (o.team === f.team || o.dead || now - o.at > 500) continue
        const d = (o.x - f.pos.x) ** 2 + (o.z - f.pos.z) ** 2
        if (d < best && d > 0.2) {
          best = d
          target = o
        }
      }
    }
    let yaw = 0, pitch = 0
    if (target) {
      const dx = target.x - f.pos.x, dz = target.z - f.pos.z
      yaw = Math.atan2(-dx, -dz) - f.facing
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
      pitch = Math.atan2(f.pos.y - target.y, Math.hypot(dx, dz))
      if (Math.abs(yaw) > 1.9) yaw = pitch = 0
    }
    const mv = currentMove(f)
    const kind = mv ? MOVE_KINDS[f.atkK]! : 'light'
    this.drive(toAnimIn(f, yawRate), dt, { yaw, pitch, limb: mv?.hits[0]?.limb ?? 'rh', slot: mv ? (kind === 'light' ? `light${f.atkI}` : kind) : '', stop: f.hitstop > 0 })
  }

  /** One frame from plain numbers. Labs and tests call this without a sim. */
  drive(i: AnimIn, dt: number, x: { yaw?: number; pitch?: number; limb?: string; slot?: string; stop?: boolean } = {}): void {
    const state = this.machine.update(i, dt)
    const body = this.body
    if (!body || !this.clips) return
    const stop = x.stop === true
    const step = stop ? 0 : dt // hit stop: the pose freezes, the cloth and hair go on
    this.clock += step
    // --- speed seen from the hero
    const fx = -Math.sin(i.facing), fz = -Math.cos(i.facing)
    const fv = i.vx * fx + i.vz * fz
    const sv = i.vx * -fz + i.vz * fx
    const hs = Math.hypot(i.vx, i.vz)
    if (step > 0) {
      this.fwdV += (clamp((fv - this.lastFwd) / step, -60, 60) - this.fwdV) * near(step, 9)
      this.lastFwd = fv
      this.sideV += (sv - this.sideV) * near(step, 10)
      this.turn += (i.yawRate - this.turn) * near(step, 8)
    }
    this.air += ((i.grounded ? 0 : 1) - this.air) * near(step, 16)
    // --- what plays
    const play = pickPlay(state, this.machine.t, i, body.leg)
    const id = play.clip ?? play.pose!
    // the three parts of a cast are one time line
    const restart = state !== this.lastState && (play.once === true || play.pose === 'attack' || (play.pose === 'cast' && (state === 'cast_wind' || !this.lastState.startsWith('cast'))))
    if (id !== this.source || restart) {
      // poses start from the last pose itself, so a chain of hits is one motion
      if (this.source in GAIT || this.clips.has(this.source)) this.start.set(STANCE[this.hero])
      else this.start.set(this.prm)
      for (const k of [AT.R, AT.R + 1, AT.R + 2]) this.start[k] = Math.atan2(Math.sin(this.start[k]!), Math.cos(this.start[k]!))
      this.since = this.endT = 0
      this.castPart = ''
      this.strong = Math.hypot(i.vx, i.vz) > 11 || i.vy > 9
      this.from.copy(this.out)
      this.fade = 0
      // a cast ends in a big pose: more time to come home
      this.fadeLen = play.pose === 'idle' && this.source === 'cast' ? 0.28 : play.fade
      const phase = play.clip && play.clip in GAIT && this.source in GAIT ? (this.clipT / (this.clips.get(this.source)?.dur ?? 1)) % 1 : 0
      this.clipT = phase * (play.clip ? this.clips.get(play.clip)?.dur ?? 1 : 1)
      if (play.pose === 'hitSide') this.side = i.reactDir === 3 ? -1 : 1
      this.source = id
      if (state === 'jump' && this.lastState !== 'jump') this.side = -this.side
    }
    this.lastState = state
    // the fade runs on in hit stop: the victim must show the hit in the frozen frames
    this.fade = Math.min(1, this.fade + dt / Math.max(0.01, this.fadeLen))
    this.stretch.stretch.fill(1)
    this.stretch.drill = 0
    let turnLegs = false
    if (play.clip) {
      body.stretch.fill(1)
      const c = this.clips.get(play.clip)!
      const gait = play.clip in GAIT
      this.clipT += step * (play.rate ?? 1) * (gait && this.back ? -1 : 1)
      sampleClip(c, play.at !== undefined ? play.at * c.dur : this.clipT, !play.once, body, this.now)
      turnLegs = gait
    } else this.poseFor(play, i, state, x.limb ?? 'rh', x.slot ?? '', dt)
    if (turnLegs) this.runStyle(i, hs, step)
    else this.legYaw *= 1 - near(step, 14)
    this.out.copy(this.from).blend(this.now, this.fade >= 1 ? 1 : smooth(this.fade))
    this.layers(i, state, play, x, hs, step)
    // --- feet
    body.forward(this.out)
    if (play.ground && i.grounded && state !== 'ko' && state !== 'knocked_down') body.plant(this.out, Math.max(0, this.sink) * body.leg, 0, 0)
    else if (play.ground) this.floor(body)
    // --- to three.js
    for (let b = 0; b < NB; b++) this.bones[b]!.quaternion.fromArray(this.out.q as unknown as number[], b * 4)
    this.bones[0]!.position.fromArray(this.out.hips as unknown as number[])
    for (const b of LIMBS) {
      const e = body.scaleOf(b)
      this.bones[b]!.position.set(body.off[b * 3]! * e, body.off[b * 3 + 1]! * e, body.off[b * 3 + 2]! * e)
    }
    this.face(state, dt, i)
    // a frozen hero shakes a little
    this.tilt.position.x = stop ? Math.sin(performance.now() * 0.11) * (state === 'stagger' || state === 'knock_fly' ? 0.022 : 0.007) : 0
    this.tilt.updateWorldMatrix(true, false)
    this.springs!.update(body, m4.copy(this.tilt.matrixWorld), dt)
  }

  /** Lying and rolling: the lowest joint rests on the ground. */
  private floor(body: Body): void {
    let low = 9
    for (const k of [BI['pelvis']!, BI['spine_03']!, BI['Head']!, BI['foot_l']!, BI['foot_r']!, BI['calf_l']!, BI['calf_r']!]) low = Math.min(low, body.pos[k * 3 + 1]! - (k === BI['foot_l'] || k === BI['foot_r'] ? 0.05 : 0.10))
    if (low < 0) {
      this.out.hips[1]! -= low
      body.forward(this.out)
    }
  }

  private poseFor(play: Play, i: AnimIn, state: AnimState, limb: string, slot: string, dt: number): void {
    const body = this.body!
    const o = this.prm
    const h = this.hero
    const t = this.machine.t
    switch (play.pose) {
      case 'idle':
        idlePose(o, h, this.clock)
        break
      case 'guard':
        o.set(guardPose(h))
        o[AT.p + 1]! += 0.01 * Math.sin(this.clock * 6)
        break
      case 'win':
        victoryPose(o, h, t)
        break
      case 'attack': {
        const u = i.actDur > 0 ? clamp(i.actT / i.actDur, 0, 1) : 0
        const style = i.atkStyle ?? (state === 'light3' ? 'hook' : 'jab')
        const side = i.atkStyle ? (limb === 'lh' || limb === 'lf' ? -1 : limb === 'body' ? 1 : i.atkSide ?? 1) : state === 'light2' ? -1 : 1
        const hu = i.atkHu ?? 0.38
        // a new move of the string without a state change: the time line went back
        if (u < this.lastU - 0.02) {
          this.start.set(this.prm)
          this.since = 0
        }
        this.lastU = u
        if (u >= hu - 1e-3) this.since += dt
        attackPose(o, h, attackFor(h, style, limb, slot), side, u, hu, i.atkHu2 ?? 0.55, 1 / 60 / Math.max(0.05, i.actDur), this.start, this.since, this.air, this.stretch)
        break
      }
      case 'hold':
        chargePose(o, h, i.charge, t, this.clock)
        break
      case 'release': {
        // the bolt leaves after a short wind up: that is the frame with the arm out
        const r = i.actT - C.heavy.windup / heroCombat(h).attack_speed
        if (r < 0) chargePose(o, h, 1, 1, this.clock)
        else releasePose(o, h, r, this.stretch)
        break
      }
      case 'cast': {
        const slotI = Math.max(0, i.castSlot - 1)
        const actT = Math.max(0.017, i.castT - i.castWind)
        const part = state === 'cast_wind' ? 'wind' : state === 'cast_recover' ? 'end' : i.castI > 0 ? 'next' : 'act'
        if (part !== this.castPart) {
          this.castPart = part
          this.endT = 0
          if (part === 'end') this.answer = answered(h, slotI, actT)
        }
        this.endT += dt
        if (part === 'wind') castPose(o, h, slotI, 'wind', clamp(i.castT / Math.max(0.05, i.castWind), 0, 1), this.start, this.clock, this.stretch)
        else if (part === 'end' && !this.answer) {
          // nobody hit the stance: he only lets it go
          castPose(o, h, slotI, 'act', actT, this.start, this.clock)
          lerpParams(o, o, STANCE[h], smooth(this.endT / 0.22))
        } else {
          castPose(o, h, slotI, part, part === 'act' ? actT : this.endT, this.start, this.clock, this.stretch, actT)
          if (part === 'end') lerpParams(o, o, STANCE[h], smooth((this.endT - 0.24) / 0.3))
        }
        break
      }
      default: {
        const name = play.pose as MoveName
        o.set(movePose(h, name, name === 'rise' || name === 'peak' || name === 'fall' || name === 'hitSide' || name === 'dash' ? this.side : 1))
        this.live(name, i, state, t)
      }
    }
    body.stretch.set(this.stretch.stretch)
    body.solve(o, this.now)
    if (this.stretch.drill) {
      qAngles(bq, 0, 0, this.stretch.drill, 0)
      for (let n = 0; n < 4; n++) cq[n] = this.now.q[n]!
      qMul(this.now.q, 0, cq, 0, bq, 0)
    }
  }

  /** Motion inside the held poses, so that nothing freezes. */
  private live(name: MoveName, i: AnimIn, state: AnimState, t: number): void {
    const o = this.prm
    const w = this.clock
    switch (name) {
      case 'tuck':
        // one clean somersault; Gale turns about his own axis too
        o[AT.R]! += Math.PI * 2 * smooth(t / 0.42)
        if (this.hero === 'gale') o[AT.R + 1]! += Math.PI * 2 * smooth(t / 0.42) * this.side
        break
      case 'fall':
      case 'peak':
      case 'poundDown': {
        const a = name === 'fall' ? 0.06 : 0.03
        o[AT.hr + 1]! += a * Math.sin(w * 17)
        o[AT.hl + 1]! += a * Math.sin(w * 15 + 1)
        o[AT.fr + 2]! += a * Math.sin(w * 11)
        o[AT.fl + 2]! += a * Math.sin(w * 12 + 2)
        break
      }
      case 'dash': {
        // point the body along the flight
        const fx = -Math.sin(i.facing), fz = -Math.cos(i.facing)
        const f = i.vx * fx + i.vz * fz, s = i.vx * -fz + i.vz * fx
        const l = Math.hypot(f, s) || 1
        o[AT.pr] = 0.95 * (f / l) + 0.1
        o[AT.pr + 2]! += 0.8 * (s / l)
        break
      }
      case 'surf':
      case 'ride':
        o[AT.p + 1]! += 0.025 * Math.sin(w * 7)
        o[AT.pr + 2]! += clamp(-this.turn * 0.10, -0.4, 0.4)
        o[AT.hr + 1]! += 0.05 * Math.sin(w * 6)
        o[AT.hl + 1]! += 0.05 * Math.sin(w * 6.6 + 1)
        o[AT.pr]! += clamp(-i.vy * 0.03, -0.35, 0.35)
        break
      case 'ball':
        o[AT.p + 1]! += 0.05 * Math.sin(w * 3)
        o[AT.pr + 2]! += clamp(-this.turn * 0.08, -0.35, 0.35)
        o[AT.pr]! += clamp(Math.hypot(i.vx, i.vz) * 0.02, 0, 0.3)
        break
      case 'slide':
        o[AT.p + 1]! += 0.01 * Math.sin(w * 26)
        break
      case 'thrown': {
        // a strong launch turns him over once in the air, a weaker one only lays him back
        if (this.strong) o[AT.R]! -= Math.PI * 2 * smooth(t / 0.75) + 0.25 * Math.sin(Math.min(1, t / 0.75) * Math.PI)
        else o[AT.R]! -= Math.min(0.6, t * 1.4)
        // the limbs trail behind the body, the first moment is one hard fold
        const fold = Math.exp(-t * 7)
        o[AT.s]! += 0.55 * fold
        o[AT.h]! += 0.30 * fold
        o[AT.hr + 1]! += 0.14 * Math.sin(w * 13)
        o[AT.hl + 1]! += 0.14 * Math.sin(w * 11 + 1)
        o[AT.fr + 1]! += 0.10 * Math.sin(w * 12 + 2)
        o[AT.fl + 1]! += 0.08 * Math.sin(w * 10)
        break
      }
      case 'charge':
        o[AT.p]! += 0.012 * i.charge * Math.sin(w * 60)
        o[AT.p + 1]! -= 0.06 * i.charge
        break
      case 'hitFront':
      case 'hitLow':
      case 'hitSide':
      case 'hitBack':
      case 'broken': {
        // full at once (past full on a heavy hit), the head whips after the chest, then the body swings back while the stun ends
        if (t < 0.02) this.heavyHit = clamp(0.8 + i.stagger * 1.1, 0.85, 1.4)
        const k = clamp(i.stagger / 0.22, 0, 1)
        const sway = Math.exp(-t * 9) * Math.cos(t * 26) * 0.22
        lerpParams(o, STANCE[this.hero], o, (0.30 + 0.70 * smooth(k)) * this.heavyHit * (1 + sway))
        const whip = Math.exp(-t * 11) * Math.cos(t * 30 - 0.7) * 0.5 * this.heavyHit
        const dir = name === 'hitBack' || name === 'hitLow' ? 1 : -1
        if (name === 'hitSide') {
          o[AT.h + 1]! += whip * this.side
          o[AT.h + 2]! -= whip * 0.7 * this.side
        } else o[AT.h]! += whip * dir
        for (const f of [AT.fr + 1, AT.fl + 1]) o[f] = Math.max(0, o[f]!)
        break
      }
      default:
    }
    if (state === 'fly_fast' || state === 'fly_boost') o[AT.pr] = 1.35
  }

  /** Strafing, running backwards, and the hero's own way to carry the arms. */
  private runStyle(i: AnimIn, hs: number, dt: number): void {
    const b = this.now
    const f = this.lastFwd, s = this.sideV
    let a = hs > 0.8 ? Math.atan2(-s, f) : 0 // + = moves to his left
    if (this.back ? Math.abs(a) < 1.45 : Math.abs(a) > 1.85) this.back = !this.back
    if (this.back) a -= Math.sign(a) * Math.PI
    this.legYaw += (clamp(a, -1.25, 1.25) - this.legYaw) * near(dt, 12)
    const y = this.legYaw
    const turnBone = (bone: number, pitch: number, yaw: number, roll: number, before: boolean): void => {
      qAngles(bq, 0, pitch, yaw, roll)
      const k = bone * 4
      for (let n = 0; n < 4; n++) cq[n] = b.q[k + n]!
      if (before) qMul(b.q, k, bq, 0, cq, 0)
      else qMul(b.q, k, cq, 0, bq, 0)
    }
    if (Math.abs(y) > 0.01) {
      turnBone(0, 0, y, 0, true)
      const c = Math.cos(y), n = Math.sin(y)
      const dx = b.hips[0]! - this.body!.rest[0]!, dz = b.hips[2]! - this.body!.rest[2]!
      b.hips[0] = this.body!.rest[0]! + c * dx + n * dz
      b.hips[2] = this.body!.rest[2]! - n * dx + c * dz
      for (const k of [1, 2, 3]) turnBone(k, 0, -y * 0.3, 0, true)
    }
    const fast = smooth((hs - 5) / 4)
    if (fast > 0) {
      // power: longer steps, the chest works against the hips
      for (const k of [BI['thigh_l']!, BI['thigh_r']!]) {
        const q = b.q
        const p = Math.atan2(q[k * 4]!, q[k * 4 + 3]!) * 2
        turnBone(k, -p * 0.12 * fast, 0, 0, true)
      }
      if (this.hero === 'gale') this.armsBack(b, 0.8 * fast)
    }
    void i
  }

  /** Gale runs with both arms swept behind him. */
  private armsBack(b: Bones, k: number): void {
    const p = this.prm
    p.set(movePose('gale', 'dash'))
    p[AT.pr] = 0.4
    this.body!.solve(p, scratch)
    for (const s of ['l', 'r']) for (const n of ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_']) {
      const x = BI[n + s]! * 4
      qNlerp(b.q, x, b.q, x, scratch.q, x, k)
    }
  }

  /** Additive layers: lean from turning and speeding up, landing, head to the enemy. */
  private layers(i: AnimIn, state: AnimState, play: Play, x: { yaw?: number; pitch?: number }, hs: number, dt: number): void {
    const o = this.out
    const run = i.grounded && hs > 2 && play.clip !== undefined && play.clip in GAIT
    this.lean += ((run ? clamp(this.turn * hs * 0.016, -0.38, 0.38) : 0) - this.lean) * near(dt, 9)
    const push = run ? clamp(this.fwdV * 0.011, -0.42, 0.34) + clamp((hs - 5) * 0.028, 0, 0.17) : 0
    this.pitch += (push - this.pitch) * near(dt, 11)
    this.tilt.rotation.set(0, 0, 0)
    // lean about the feet
    if (Math.abs(this.lean) > 0.002 || Math.abs(this.pitch) > 0.002) this.tilt.rotation.set(-this.pitch * 0.55, 0, this.lean, 'YXZ')
    const add = (bone: number, pitch: number, yaw: number, roll: number): void => {
      qAngles(bq, 0, pitch, yaw, roll)
      const k = bone * 4
      for (let n = 0; n < 4; n++) cq[n] = o.q[k + n]!
      qMul(o.q, k, bq, 0, cq, 0)
    }
    if (Math.abs(this.pitch) > 0.002) {
      add(1, this.pitch * 0.35, 0, 0)
      add(5, -this.pitch * 0.55, 0, 0)
    }
    if (Math.abs(this.turn) > 0.05 && run) add(3, 0, clamp(this.turn * 0.05, -0.3, 0.3), 0)
    // landing: the knees take the speed of the fall like a spring
    if (i.grounded && !this.wasGrounded && this.lastVy < -2) this.sinkV += Math.min(7, -this.lastVy * 0.42)
    this.wasGrounded = i.grounded
    if (!i.grounded) this.lastVy = i.vy
    let left = dt
    while (left > 0) {
      const s = Math.min(left, 1 / 120)
      this.sinkV += (-this.sink * 380 - this.sinkV * 24) * s
      this.sink = clamp(this.sink + this.sinkV * s, -0.05, 0.42)
      left -= s
    }
    if (!i.grounded) this.sink = this.sinkV = 0
    // the head follows the enemy when nothing else moves it
    const free = play.pose === 'idle' || play.pose === 'guard' || run || play.pose === 'peak' || play.pose === 'fall'
    this.headYaw += ((free ? clamp(x.yaw ?? 0, -1.0, 1.0) : 0) - this.headYaw) * near(dt, 7)
    this.headPitch += ((free ? clamp(x.pitch ?? 0, -0.5, 0.5) : 0) - this.headPitch) * near(dt, 7)
    if (Math.abs(this.headYaw) + Math.abs(this.headPitch) > 0.004) {
      add(4, this.headPitch * 0.4, this.headYaw * 0.4, 0)
      add(5, this.headPitch * 0.6, this.headYaw * 0.6, 0)
    }
    void state
  }

  /** Blinks, shouts on heavy blows, winces on hits. */
  private face(state: AnimState, dt: number, i: AnimIn): void {
    if (!this.faces.length) return
    this.blinkT -= dt
    if (this.blinkT < -0.14) this.blinkT = 1.6 + Math.random() * 3.4
    const blink = this.blinkT < 0 ? Math.sin((-this.blinkT / 0.14) * Math.PI) : 0
    const attack = state === 'attack' || state === 'attack_b' || state === 'light1' || state === 'light2' || state === 'light3'
    const u = attack && i.actDur > 0 ? i.actT / i.actDur : 0
    const blow = attack && u > (i.atkHu ?? 0.35) * 0.8 && u < 0.75
    const loud = blow && (i.atkKind ?? 0) > 0
    const ease = near(dt, 26)
    this.shout += ((loud || state === 'cast' || state === 'release' || state === 'pound_fall' ? 1 : 0) - this.shout) * ease
    this.grit += (((attack && !loud) || state === 'cast_wind' || state === 'charge' || state === 'guard' ? 0.85 : 0) - this.grit) * ease
    const hit = state === 'stagger' || state === 'knock_fly' || state === 'guard_break' || state === 'ko' || state === 'knocked_down'
    this.hurt += ((hit ? 1 : 0) - this.hurt) * (hit ? 1 : near(dt, 10))
    const b = Math.max(blink * (1 - this.hurt), state === 'ko' && this.machine.t > 0.6 ? 1 : 0)
    for (const f of this.faces) {
      f.influence[0] = b
      f.influence[1] = this.shout * (1 - this.hurt)
      f.influence[2] = this.grit * (1 - this.shout) * (1 - this.hurt)
      f.influence[3] = this.hurt * (1 - (state === 'ko' ? b : 0))
    }
  }
}
const scratch = new Bones()
const LIMBS = ['lowerarm_l', 'hand_l', 'lowerarm_r', 'hand_r', 'calf_l', 'foot_l', 'calf_r', 'foot_r'].map(n => BI[n]!)
