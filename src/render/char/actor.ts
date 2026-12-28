// A fighter drawn from a finished model (public/models/<hero>.glb, built by tools/make-heroes.py).
// It reads the same state machine as the code-built Animator, so the sim and the other heroes do not change.
// Per frame: pick a source (a clip or a key pose) -> fade from the last pose -> lean, landing, look-at -> feet on the
// ground -> face -> swinging hair and cloth. The parts: actor-rig (maths), actor-poses (data), actor-springs, actor-look.
import * as THREE from 'three/webgpu'
import { ACT, type Fighter } from '../../sim/fighter'
import { currentMove } from '../../sim/combat/moves'
import { FLY, SKY } from '../../sim/combat/crit'
import { Machine, type AnimIn, type AnimState } from './machine'
import { toAnimIn } from './animator'
import { AT, BI, Body, BONES, Bones, NB, NP, PARENT as RAG_PARENT, qAngles, qInvMul, qMul, qNlerp, type Params } from './actor-rig'
import { Overlap } from './overlap'
import { airCast, answered, both, isKick, attackFor, type AttackName, attackPose, AWAKEN, awakenPose, castPose, chargePose, HOLD_FROM, holdPose, guardPose, idlePose, movePose, releasePose, smooth, STANCE, victoryPose, type AttackOut, type HeroId, type MoveName } from './actor-poses'
import { brake, dutyOf, gaitPose, strideOf } from './actor-gait'
import { combat as C, heroCombat } from '../../sim/combat/tuning'
import { MOVE_KINDS, type Move } from '../../data/heroes/moves'
import { heroDef } from '../../data/heroes'
import { Springs } from './actor-springs'
import { dressHero, neutralForm, wearForm, type FormLook } from './actor-look'
import { enterPose } from './enter'
import { Face } from './face'
import { feelPose } from './feel-poses'
import { Life, NOBODY, type Around } from './life'
import { BEATS, grabPose, gripPose, heldPose, heldTurn } from './grab-poses'
import { GRAB, HOLD } from '../../sim/combat/grab'
import { SCENE } from '../../sim/combat/finale'
import { rushPose, scenePose } from '../finale/poses'
import { RISE_QUICK, RISE_T, risePose } from './rise'
import { limitJoints } from './limits'
import type { Ragdoll } from './ragdoll'
import { lerpParams } from './actor-rig'

/** Heroes that have a finished model. Every other hero keeps the code-built body. */
export const ACTORS: Record<string, string> = Object.fromEntries(['ember', 'tide', 'gale', 'boulder', 'volt', 'umbra'].map(id => [id, `/models/${id}.glb`]))
/** Every finished model has the same skeleton, so they share one clip file. */
const ANIMS = '/models/anims.glb'

/** Natural ground speed of each gait clip in m/s for a leg of 1 m (measured from the planted foot). Walk and run: actor-gait.ts. */
const GAIT = { Crouch_Fwd_Loop: 1.22 } as const
type Gait = keyof typeof GAIT

/** What plays: a clip, or a pose from the pose book. */
export type Play = {
  clip?: string
  /** playback rate for loops and free one shots */
  rate?: number
  /** set: the clip position follows this 0..1 value instead of time */
  at?: number
  once?: boolean
  pose?: 'idle' | 'gait' | 'guard' | 'attack' | 'cast' | 'hold' | 'release' | 'win' | 'arc' | 'rise' | 'enter' | 'meteor' | 'grab' | 'held' | MoveName
  /** seconds to fade from the last pose */
  fade: number
  /** feet stand on the ground: no sole goes under it */
  ground?: boolean
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x))
/** Exponential approach that gives the same result at any frame rate. */
const near = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate)
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

/** State and motion -> what to play. Pure, so tests can check it. leg: hip to ankle in metres. */
export function pickPlay(state: AnimState, t: number, i: AnimIn, leg = 0.72): Play {
  const hs = Math.hypot(i.vx, i.vz)
  const crawl = (clip: Gait, lo = 0.7, hi = 1.9, fade = 0.14): Play => ({ clip, rate: clamp(hs / (GAIT[clip] * leg), lo, hi), fade, ground: true })
  const p = (name: NonNullable<Play['pose']>, fade: number, ground = false): Play => ({ pose: name, fade, ground })
  switch (state) {
    case 'idle':
    case 'respawn':
      return p('idle', 0.18, true)
    case 'walk':
    case 'run':
    case 'sprint':
    case 'flowsprint':
    case 'rush':
    case 'wall_run':
    case 'wall_run_up':
      return p('gait', 0.2, true)
    case 'crouch_enter':
    case 'crouch_idle':
    case 'crouch_exit':
      return { clip: 'Crouch_Idle_Loop', rate: 1, fade: 0.12, ground: true }
    case 'crouch_walk':
      return crawl('Crouch_Fwd_Loop', 0.6, 2.4)
    case 'slide_in':
    case 'slide':
      return p('slide', 0.16)
    case 'slide_out':
      return p('idle', 0.16, true)
    case 'icesurf':
      return p('surf', 0.2)
    case 'earthride':
      return p('ride', 0.2)
    case 'airball':
      return p('ball', 0.15)
    case 'jump':
      return p('arc', i.vy > 0 && t < 0.1 ? 0.12 : 0.22)
    case 'jump2':
    case 'wall_kick':
      return p('tuck', 0.12)
    case 'fall':
      return p('arc', 0.26)
    case 'land_soft':
      return p('idle', 0.22, true)
    case 'land_hard':
    case 'fly_land':
      return t < 0.17 ? p('land', 0.09, true) : p('idle', 0.42, true)
    case 'land_roll':
      return { clip: 'Roll', at: clamp(t / 0.5, 0, 1) * 0.8 + 0.08, once: true, fade: 0.05, ground: true }
    case 'pound_start':
      return p('poundUp', 0.12)
    case 'pound_fall':
      return p('meteor', 0.11)
    case 'pound_impact':
      return t < 0.3 ? p('pounded', 0.05, true) : p('idle', 0.45, true)
    case 'airdash':
      // flying up after a launched enemy
      return i.vy > 5 && i.vy > hs * 0.8 ? p('follow', 0.14) : p('dash', 0.11)
    case 'firedash':
    case 'blinkstep':
      return p('dash', 0.11)
    case 'fly':
    case 'fly_stop':
    case 'hover':
    case 'fly_boost':
    case 'fly_fast':
      return p(hs > 4 ? 'fly' : 'hover', 0.24)
    case 'wall_cling':
      return p('cling', 0.08)
    case 'ledge':
      return (i.climb ?? 0) > 0.5 ? p('land', 0.12) : p('hang', 0.08)
    case 'light1':
    case 'light2':
    case 'light3':
    case 'attack':
    case 'attack_b':
      return p('attack', 0.09, i.grounded)
    case 'grab':
      return p('grab', 0.08, i.grounded)
    case 'held':
      return p('held', 0.1)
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
      return p('guard', 0.1, true)
    case 'guard_break':
      return p('broken', 0.04, true)
    case 'stagger': {
      const d = i.reactDir ?? 0, h = i.reactH ?? 1
      return p(d === 2 ? 'hitBack' : d === 1 || d === 3 ? 'hitSide' : h === 0 ? 'hitLow' : 'hitFront', 0.045, i.grounded)
    }
    case 'knock_fly':
      return p('thrown', 0.08)
    case 'knocked_down':
      return p('rise', 0.12, true)
    case 'getup':
      return p('rise', 0.1, true)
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
const seen = new Map<number, { x: number; y: number; z: number; team: number; at: number; dead: boolean; loads: boolean; down: boolean; hero?: string; chest?: [number, number, number] }>()

const m4 = new THREE.Matrix4()
const v3 = new THREE.Vector3()
const ragQ = new THREE.Quaternion()
const bq = new Float64Array(4)
const cq = new Float64Array(4)

const ga = new Float64Array(3)
const gb = new Float64Array(3)
/** The turn from b to a (a = turn x b) as axis x angle. */
function rotGap(a: ArrayLike<number>, b: ArrayLike<number>, i: number, o: Float64Array): void {
  const ax = a[i]!, ay = a[i + 1]!, az = a[i + 2]!, aw = a[i + 3]!, bx = -b[i]!, by = -b[i + 1]!, bz = -b[i + 2]!, bw = b[i + 3]!
  let x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz
  if (w < 0) {
    x = -x
    y = -y
    z = -z
    w = -w
  }
  const l = Math.hypot(x, y, z)
  const k = l < 1e-6 ? 2 : (2 * Math.atan2(l, w)) / l
  o[0] = x * k
  o[1] = y * k
  o[2] = z * k
}
/** q = turn(v) x q */
function rotAdd(q: Float64Array, i: number, v: ArrayLike<number>, j: number): void {
  const vx = v[j]!, vy = v[j + 1]!, vz = v[j + 2]!, l = Math.hypot(vx, vy, vz)
  if (l < 1e-6) return
  const s = Math.sin(l / 2) / l, ax = vx * s, ay = vy * s, az = vz * s, aw = Math.cos(l / 2)
  const bx = q[i]!, by = q[i + 1]!, bz = q[i + 2]!, bw = q[i + 3]!
  q[i] = aw * bx + ax * bw + ay * bz - az * by
  q[i + 1] = aw * by - ax * bz + ay * bw + az * bx
  q[i + 2] = aw * bz + ax * by - ay * bx + az * bw
  q[i + 3] = aw * bw - ax * bx - ay * by - az * bz
}

export class Actor {
  readonly machine = new Machine()
  /** World ground height under (x, z), set by the view. */
  groundAt: ((x: number, z: number) => number) | undefined
  /** World point the head looks at. Not set: the nearest enemy that is a finished hero too. */
  lookAt: { x: number; y: number; z: number } | null = null
  readonly ready: Promise<void>
  readonly hero: HeroId
  /**
   * Look of a power-up form, applied as uniforms of this hero only. Change it at any time:
   * `actor.form.hair.set(0xffdd55); actor.form.hairMix = 1` ... mixes back to 0 = the normal look. See FormLook.
   */
  readonly form: FormLook = neutralForm()
  private body: Body | null = null
  private bones: THREE.Object3D[] = []
  private springs: Springs | null = null
  private twists: (THREE.Object3D | undefined)[] = []
  private twistRest: THREE.Vector3[] = []
  private twistMoved = false
  private clips: ClipBook | null = null
  /** what he feels, and the face that shows it */
  readonly life = new Life()
  private readonly mien: Face
  private around: Around = NOBODY
  private readonly tilt = new THREE.Group()
  // the pose: what plays now, the last output, and the pose a fade starts from
  private readonly now = new Bones()
  private readonly out = new Bones()
  /**
   * A change of pose keeps the speed that every joint has. The new motion plays at once; what is left between it and the body
   * is an offset with its own speed, and that offset runs out like a damped spring. So nothing stops and starts again.
   */
  private readonly before = new Bones() // the frame before `out`, without the layers
  private readonly shown = new Bones() // the last frame, without the layers
  private readonly off = new Float64Array(NB * 3 + 3) // rotation offsets (axis x angle), hips
  private readonly offV = new Float64Array(NB * 3 + 3)
  private carry = false
  private shownDt = 1 / 60
  private readonly prm: Params = new Float64Array(NP)
  private fade = 1
  private fadeLen = 0.1
  /** seconds since the pose or clip that plays now began */
  private sinceStart = 0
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
  /** gait cycle 0..1 (0 = the right foot lands), the share of the brake pose, and the smoothed loss of speed */
  private phase = 0
  private slow = 0
  private lastHs = 0
  private braking = 0
  /** own height of each foot that moves over the ground in a pose: it steps, it does not slide */
  private readonly lift = new Float64Array(2)
  private readonly feetAt = new Float64Array(4)
  private feetKnown = false
  /** the last cast was the transformation: more time to come home */
  private awake = false
  private back = false
  private sink = 0
  private sinkV = 0
  private air = 0
  private wasGrounded = true
  private lastVy = 0
  private headYaw = 0
  private headPitch = 0
  // attacks and casts
  private readonly start: Params = new Float64Array(NP)
  private readonly stretch: AttackOut = { stretch: new Float64Array([1, 1, 1, 1]) }
  private since = 0
  /** parts that trail behind the blow: see overlap.ts */
  private lag = new Overlap()
  /** the jerk of a hit: chest pitch, yaw, roll, head pitch, yaw, arms */
  private readonly wX = new Float64Array(6)
  private readonly wV = new Float64Array(6)
  private lastReact = 999
  private whipN: 1 | -1 = 1
  private lagTo = 0
  private lagOn = false
  private lagSide = 0
  private lagKick = false
  private lagFrom: string | undefined = ''
  private endT = 0
  private castPart = ''
  private answer = true
  private held = false
  private lastU = 0
  private strong = false
  private heavyHit = 1

  constructor(readonly url: string, readonly root: THREE.Group) {
    this.hero = (Object.keys(ACTORS).find(k => ACTORS[k] === url) ?? 'ember') as HeroId
    this.mien = new Face(this.hero)
    root.add(this.tilt)
    this.ready = load(url).then(async tpl => {
      const { clone } = await import('three/addons/utils/SkeletonUtils.js')
      const scene = clone(tpl.scene)
      const find = new Map<string, THREE.Object3D>()
      scene.traverse(o => {
        find.set(o.name, o)
        const mesh = o as THREE.SkinnedMesh
        if (mesh.isSkinnedMesh && mesh.morphTargetInfluences?.length) this.mien.add(mesh.morphTargetInfluences, mesh.morphTargetDictionary)
      })
      this.bones = BONES.map(b => find.get(b)!)
      this.restPelvis.copy(find.get('pelvis')!.position)
      this.twists = [find.get('twist_l'), find.get('twist_r')]
      this.twistRest = this.twists.map(b => b?.position.clone() ?? new THREE.Vector3())
      scene.updateMatrixWorld(true)
      this.body = new Body(b => v3.setFromMatrixPosition(find.get(b)!.matrixWorld).toArray())
      this.springs = new Springs(scene, this.body, tpl.leg)
      this.clips = tpl.clips
      wearForm(scene, this.form)
      this.bone = name => find.get(name)
      this.tilt.add(scene)
    }).catch(e => console.warn(`[brawlkai] model ${url} did not load`, e))
  }

  /**
   * A joint of the skeleton by its name in actor-rig.ts BONES ('Head', 'hand_r', 'spine_03' ...), to attach things to:
   * add an object as its child, or read its matrixWorld. Undefined until `ready`. Joint axes in the rest pose are the model's
   * axes: x = the hero's right, y = up, -z = forward. The rest pose is a T-pose.
   */
  bone: (name: string) => THREE.Object3D | undefined = () => undefined

  /** knocked out: the ragdoll sets the pose (see ragdoll.ts) */
  rag: Ragdoll | null = null
  private limp = false
  /** seconds of his entrance before a fight, -1: not now. still: all wait for the fight */
  enter = -1
  still = false
  /** how he lay when the ragdoll ended: +1 on the back, -1 on the belly */
  lie = 1
  private readonly ragOut = new Bones()
  private readonly grip = [0, 0]
  private readonly ragMix = new Bones()
  private readonly rolls = new Float64Array(4).fill(9)
  private readonly ragLast = new Bones()
  private readonly ragRot = new Float64Array(NB * 4)

  /** World matrix of a joint after the last update(). False when the model is not loaded or the joint does not exist. */
  boneMatrix(name: string, out: THREE.Matrix4): boolean {
    const b = this.bone(name)
    if (!b) return false
    b.updateWorldMatrix(true, false)
    out.copy(b.matrixWorld)
    return true
  }

  /** Parts that go with the body (form-look.ts) hang here: the space of the model, after the lean. */
  get mount(): THREE.Group {
    return this.tilt
  }

  /** Where bone i (BI[name]) is this frame, in the space of `mount`. */
  joint(i: number, out: THREE.Matrix4): THREE.Matrix4 {
    const b = this.body
    if (!b) return out.makeTranslation(0, -500, 0)
    return out.makeRotationFromQuaternion(jointQ.fromArray(b.rot as unknown as number[], i * 4)).setPosition(b.pos[i * 3]!, b.pos[i * 3 + 1]!, b.pos[i * 3 + 2]!)
  }

  /** The same for a swinging bone (spr_...). False: this hero has no such bone. */
  swinging(name: string, out: THREE.Matrix4): boolean {
    const l = this.springs?.links.find(x => x.bone.name === name)
    if (l) out.makeRotationFromQuaternion(l.rot).setPosition(l.joint)
    return !!l
  }

  /** Rest position of bone i in the model. */
  rest(i: number): ArrayLike<number> {
    return this.body ? this.body.rest.subarray(i * 3, i * 3 + 3) : ORIGIN
  }

  get state(): AnimState {
    return this.machine.state
  }

  /** Labs: forget all motion, so that a pose starts from a calm stand. */
  settle(): void {
    this.fade = 1
    this.off.fill(0)
    this.offV.fill(0)
    this.source = ''
    this.fwdV = this.lastFwd = this.sideV = this.lean = this.pitch = this.turn = this.legYaw = this.sink = this.sinkV = this.air = this.slow = this.lastHs = this.braking = 0
    this.feetKnown = false
    this.back = false
    this.wasGrounded = true
    this.springs?.reset()
  }

  /** Labs: the hips in the rest pose, and one step of only the cloth and the hair. */
  readonly restPelvis = new THREE.Vector3()
  shake(dt: number): void {
    this.tilt.updateWorldMatrix(true, true)
    if (this.body) this.springs?.update(this.body, m4.copy(this.tilt.matrixWorld), dt)
  }

  /** The ground or a blow pushes the knees: metres per second. */
  knee(v: number): void {
    this.sinkV += v
  }

  private grabPart = -1
  /** he gets up because the player pressed a key: a kick, not a slow sit-up */
  quick = false
  /** for attackPose: the speed of the pose, and the next blow of the string */
  private readonly flowing: { v: Params; next?: { name: AttackName; side: number } } = { v: new Float64Array(NP) }
  private readonly prmWas: Params = new Float64Array(NP)
  private stepDt = 0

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
    const me = seen.get(f.id) ?? { x: 0, y: 0, z: 0, team: 0, at: 0, dead: false, loads: false, down: false }
    me.x = f.pos.x
    me.y = f.pos.y
    me.z = f.pos.z
    me.team = f.team
    me.hero = f.hero
    me.dead = f.act === ACT.DEAD
    me.at = now
    me.loads = (f.act === ACT.CAST && f.castI < 0 && (f.cast === 3 || f.cast === 4 || f.cast === AWAKEN.slot)) || (f.act === ACT.CHARGE && f.charge > 35)
    me.down = me.dead || f.crit !== 0 || f.downT > 0
    seen.set(f.id, me)
    let target = this.lookAt
    let near2 = 1e9, danger = false, foeDown = false
    {
      let best = 144
      for (const o of seen.values()) {
        if (o.team === f.team || now - o.at > 500) continue
        const d = (o.x - f.pos.x) ** 2 + (o.z - f.pos.z) ** 2
        if (d < near2) {
          near2 = d
          foeDown = o.down
          danger = o.loads
        }
        if (this.lookAt || o.dead) continue
        if (d < best && d > 0.2) {
          best = d
          target = o
        }
      }
    }
    this.around = { hp: clamp(f.hp / f.maxHp, 0, 1), kills: f.kills, far: Math.min(99, Math.sqrt(near2)), danger, foeDown, thrown: f.crit === SKY || f.crit === FLY, form: f.formHp > 0 }
    let yaw = 0, pitch = 0
    if (target) {
      const dx = target.x - f.pos.x, dz = target.z - f.pos.z
      yaw = Math.atan2(-dx, -dz) - f.facing
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw))
      pitch = Math.atan2(f.pos.y - target.y, Math.hypot(dx, dz))
      if (Math.abs(yaw) > 1.9) yaw = pitch = 0
    }
    // the enemy that this blow goes to: where his chest is drawn (reach)
    this.foe = null
    if (f.act === ACT.ATTACK) {
      const o = seen.get(f.strV) ?? (target && 'chest' in target ? (target as { x: number; z: number; chest?: [number, number, number] }) : null)
      if (o && o.chest && o !== me && (o.x - f.pos.x) ** 2 + (o.z - f.pos.z) ** 2 < 7) this.foe = o.chest
    }
    this.self = me
    const mv = currentMove(f)
    const kind = mv ? MOVE_KINDS[f.atkK]! : 'light'
    const ai = toAnimIn(f, yawRate)
    // the next blow of the string: he loads it with the swing of this one
    const after = mv && (kind === 'light' || kind === 'airLight') ? (heroDef(f.hero).moves?.[kind] as Move[] | undefined)?.[f.atkI + 1] : undefined
    const limb = after?.hits[0]?.limb
    this.flowing.next = after && limb ? { name: attackFor(this.hero, after.style, limb, `${kind}${f.atkI + 1}`), side: limb === 'lh' || limb === 'lf' ? -1 : limb === 'rh' || limb === 'rf' || limb === 'body' || limb === 'weapon' ? 1 : f.atkI % 2 === 0 ? -1 : 1 } : undefined
    if (ai.grab?.held) ai.grab.by = seen.get(f.held - 1)?.hero ?? ''
    // before the fight nobody has touched the ground yet: they stand
    if (this.still) Object.assign(ai, { grounded: true, move: 'ground', vx: 0, vy: 0, vz: 0 })
    this.drive(ai, dt, { yaw, pitch, limb: mv?.hits[0]?.limb ?? 'rh', slot: mv ? (kind === 'light' || kind === 'airLight' ? `${kind}${f.atkI}` : kind) : '', stop: f.hitstop > 0 })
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
      this.slow += (clamp((this.lastHs - hs) / step, -60, 60) - this.slow) * near(step, 22)
      this.lastHs = hs
    }
    this.air += ((i.grounded ? 0 : 1) - this.air) * near(step, 16)
    this.life.update(state, i, this.around, dt)
    if (this.enter > 0.4) this.life.pride = 0.8 // he shows himself before the fight
    if (i.act !== ACT.ATTACK) this.aim.w = 0
    // --- what plays
    let play = pickPlay(state, this.machine.t, i, body.leg)
    if (this.enter >= 0) play = { pose: 'enter', fade: 0.12, ground: true }
    const id = play.clip ?? play.pose!
    // the three parts of a cast are one time line
    const restart = state !== this.lastState && (play.once === true || play.pose === 'attack' || (play.pose === 'cast' && (state === 'cast_wind' || !this.lastState.startsWith('cast'))))
    if (id !== this.source || restart) {
      // poses start from the last pose itself, so a chain of hits is one motion
      if (this.source in GAIT || this.clips.has(this.source)) this.start.set(STANCE[this.hero])
      else this.start.set(this.prm)
      for (const k of [AT.R, AT.R + 1, AT.R + 2]) this.start[k] = Math.atan2(Math.sin(this.start[k]!), Math.cos(this.start[k]!))
      this.since = this.endT = this.sinceStart = 0
      this.castPart = ''
      this.strong = Math.hypot(i.vx, i.vz) > 11 || i.vy > 9
      this.carry = true
      this.take(play.pose === 'attack' && !(this.source in GAIT) && !this.clips.has(this.source) && this.source !== 'gait' && this.source !== '')
      this.fade = 0
      // a cast ends in a big pose: more time to come home
      this.fadeLen = play.pose === 'idle' ? (this.source === 'cast' ? (this.awake ? 0.5 : 0.28) : this.source === 'gait' ? 0.20 + 0.16 * this.braking : play.fade) : play.fade
      this.awake = false
      if (play.pose === 'gait') {
        // he starts with a push of the right foot; after a landing the left foot is already ahead
        this.phase = dutyOf(Math.max(hs, 3)) * 0.92
        this.pitch = 0
      }
      const phase = play.clip && play.clip in GAIT && this.source in GAIT ? (this.clipT / (this.clips.get(this.source)?.dur ?? 1)) % 1 : 0
      this.clipT = phase * (play.clip ? this.clips.get(play.clip)?.dur ?? 1 : 1)
      if (play.pose === 'hitSide') this.side = i.reactDir === 3 ? -1 : 1
      this.source = id
      if (state === 'jump' && this.lastState !== 'jump') this.side = -this.side
    }
    this.lastState = state
    this.sinceStart += step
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
    } else {
      this.lagTo = play.pose === 'cast' || play.pose === 'release' ? 0.8 : 0
      this.lagSide = 0
      this.lagKick = false
      this.poseFor(play, i, state, x.limb ?? 'rh', x.slot ?? '', dt)
    }
    if (turnLegs) this.runStyle(hs, step)
    else this.legYaw *= 1 - near(step, 14)
    this.flow(dt, step)
    this.layers(i, state, play, x, hs, step)
    this.whip(i, dt)
    // --- feet
    const limp = this.rag?.on === true
    let show = limp ? this.ragPose(this.rag!) : this.out
    if (!limp && this.rag && this.rag.rise > 0) {
      // he gets up from where he lies, or catches himself in the air. The loose body goes on in its own world (fighters.ts runs it),
      // and the muscles take it over part by part: the trunk first, then the arms, the legs last. No frame in which he snaps
      this.rag.rise = Math.max(0, this.rag.rise - step / (i.grounded ? 0.46 : 0.36))
      show = this.takeOver(this.ragMix.copy(this.out), this.ragPose(this.rag), this.rag.rise)
    }
    if (this.limp && !limp && !(this.rag && this.rag.rise > 0)) {
      // back in the match: no blend from the place where he lay
      this.fade = 1
      this.off.fill(0)
      this.offV.fill(0)
      this.springs?.reset()
    }
    this.limp = limp
    if (show !== this.out) body.stretch.fill(1)
    body.forward(show)
    if (show !== this.out) {
      // the ragdoll has met the floor already
    } else if (play.ground && i.grounded && state !== 'ko' && state !== 'knocked_down' && !(state === 'getup' && this.machine.t < RISE_T * 0.5)) body.plant(this.out, Math.max(0, this.sink) * body.leg, 0, 0)
    else if (play.ground) this.floor(body)
    // no joint goes where a joint cannot go, whatever moved it: pose, blend, blow or ragdoll
    limitJoints(body, show, this.rolls)
    if (limp) {
      this.steady(show, dt)
      limitJoints(body, show)
    }
    this.ragLast.copy(show)
    body.forward(show)
    // --- to three.js
    for (let b = 0; b < NB; b++) this.bones[b]!.quaternion.fromArray(show.q as unknown as number[], b * 4)
    this.bones[0]!.position.fromArray(show.hips as unknown as number[])
    for (const b of LIMBS) {
      const e = body.scaleOf(b)
      this.bones[b]!.position.set(body.off[b * 3]! * e, body.off[b * 3 + 1]! * e, body.off[b * 3 + 2]! * e)
    }
    // the forearm turns with the hand: the bone near the wrist takes most of the hand's twist
    for (let k = 0; k < 2; k++) {
      const h = this.bones[k ? BI['hand_r']! : BI['hand_l']!]!.quaternion
      const l = Math.hypot(h.x, h.w)
      if (l > 1e-3) this.twists[k]?.quaternion.set(h.x / l, 0, 0, h.w / l).slerp(IDENTITY, 0.15)
      const e = body.scaleOf(k ? BI['hand_r']! : BI['hand_l']!)
      if (e !== 1 || this.twistMoved) this.twists[k]?.position.copy(this.twistRest[k]!).multiplyScalar(e)
    }
    this.twistMoved = this.stretch.stretch[0] !== 1 || this.stretch.stretch[1] !== 1
    this.express(state, dt, i, x)
    // a frozen hero shakes a little
    this.tilt.position.x = stop ? Math.sin(performance.now() * 0.11) * (state === 'stagger' || state === 'knock_fly' ? 0.022 : 0.007) : 0
    this.tilt.updateWorldMatrix(true, false)
    if (this.self) {
      const p = body.pos, k = BI['spine_03']! * 3
      v3.set(p[k]!, p[k + 1]!, p[k + 2]!).applyMatrix4(this.tilt.matrixWorld)
      const c = (this.self.chest ??= [0, 0, 0])
      c[0] = v3.x
      c[1] = v3.y
      c[2] = v3.z
    }
    this.springs!.update(body, m4.copy(this.tilt.matrixWorld), dt)
  }

  /** The speed of the pose goes into the blow that begins now. on: the poses follow each other without a gap, so no other blend is needed. */
  private take(on: boolean): void {
    const v = this.flowing.v
    for (let k = 0; k < NP; k++) v[k] = on && this.stepDt > 1e-4 ? clamp((this.prm[k]! - this.prmWas[k]!) / this.stepDt, -16, 16) : 0
    if (on) this.carry = false
  }

  /** now + what is left of the last motion -> out. */
  private flow(dt: number, step: number): void {
    const X = this.off, V = this.offV
    if (this.carry) {
      this.carry = false
      const idt = this.shownDt > 1e-4 ? 1 / this.shownDt : 0
      for (let b = 0; b < NB; b++) {
        rotGap(this.shown.q, this.now.q, b * 4, ga)
        rotGap(this.before.q, this.now.q, b * 4, gb)
        for (let k = 0; k < 3; k++) {
          X[b * 3 + k] = ga[k]!
          V[b * 3 + k] = clamp((ga[k]! - gb[k]!) * idt, -14, 14)
        }
      }
      for (let k = 0; k < 3; k++) {
        X[NB * 3 + k] = this.shown.hips[k]! - this.now.hips[k]!
        V[NB * 3 + k] = clamp((this.shown.hips[k]! - this.before.hips[k]!) * idt, -4, 4)
      }
    }
    // critically damped: gone after about fadeLen. It runs on in hit stop: the victim must show the hit in the frozen frames
    const w = 5 / Math.max(0.02, this.fadeLen), e = Math.exp(-w * dt)
    let left = 0
    for (let k = 0; k < X.length; k++) {
      const x = X[k]!, c = V[k]! + w * x
      X[k] = (x + c * dt) * e
      V[k] = (V[k]! - w * c * dt) * e
      left = Math.max(left, Math.abs(X[k]!))
    }
    this.before.copy(this.shown)
    this.out.copy(this.now)
    if (left > 1e-4) {
      for (let b = 0; b < NB; b++) rotAdd(this.out.q, b * 4, X, b * 3)
      for (let k = 0; k < 3; k++) this.out.hips[k]! += X[NB * 3 + k]!
    }
    this.shown.copy(this.out)
    if (dt > 0) this.shownDt = dt
    void step
  }

  /**
   * No joint jumps. Where the limits leave two ways (an arm that passes over the shoulder can turn to either side) the ragdoll would
   * change from one to the other in one frame; a real joint needs time for that.
   */
  private steady(b: Bones, dt: number): void {
    const L = this.ragLast.q, k = 1 - Math.exp(-dt / 0.03)
    for (let i = 0; i < NB; i++) {
      const n = i * 4
      const c = Math.min(1, Math.abs(L[n]! * b.q[n]! + L[n + 1]! * b.q[n + 1]! + L[n + 2]! * b.q[n + 2]! + L[n + 3]! * b.q[n + 3]!))
      const a = 2 * Math.acos(c)
      if (a > 1e-4) qNlerp(b.q, n, L, n, b.q, n, Math.min(k, ((i === 0 ? 24 : 13) * dt) / a))
    }
  }

  /** r 1..0: how much of the loose body b is left in a. */
  private takeOver(a: Bones, b: Bones, r: number): Bones {
    for (let k = 0; k < NB; k++) {
      const n = BONES[k]!, lo = n === 'pelvis' ? 0.12 : n.startsWith('spine') || n.startsWith('neck') || n === 'Head' ? 0.3 : n.startsWith('thigh') || n.startsWith('calf') || n.startsWith('foot') || n.startsWith('ball') ? 0 : 0.16
      const w = smooth((r - lo) / (1 - lo))
      if (w > 0) qNlerp(a.q, k * 4, a.q, k * 4, b.q, k * 4, w)
    }
    const w = smooth((r - 0.12) / 0.88)
    for (let k = 0; k < 3; k++) a.hips[k]! += (b.hips[k]! - a.hips[k]!) * w
    return a
  }

  /** World rotations of the ragdoll as a pose of this skeleton. Fingers, hands and feet keep their own small angles. */
  private ragPose(rag: Ragdoll): Bones {
    const o = this.ragOut.copy(this.out), r = this.ragRot
    this.tilt.updateWorldMatrix(true, false)
    jointQ.setFromRotationMatrix(m4.extractRotation(this.tilt.matrixWorld)).invert()
    for (let b = 0; b < NB; b++) {
      const w = rag.rot.get(BONES[b] === 'Head' ? 'head' : BONES[b]!)
      const p = RAG_PARENT[b]!
      if (w) {
        ragQ.copy(jointQ).multiply(w).toArray(r as unknown as number[], b * 4)
        if (p < 0) for (let k = 0; k < 4; k++) o.q[b * 4 + k] = r[b * 4 + k]!
        else qInvMul(o.q, b * 4, r, p * 4, r, b * 4)
      } else qMul(r, b * 4, r, p * 4, o.q, b * 4)
    }
    // afraid: open hands that snatch at the air
    this.life.cry = rag.will ? rag.will.cry : -1
    if (rag.will && this.body) for (const n of [2, 3]) {
      const g = rag.will.limbs[n]!.grip
      this.grip[n - 2]! += (g - this.grip[n - 2]!) * 0.3
      this.body.fingers(o, n === 3, this.grip[n - 2]!)
    }
    v3.copy(rag.pelvis).applyMatrix4(m4.copy(this.tilt.matrixWorld).invert())
    o.hips[0] = v3.x
    o.hips[1] = v3.y
    o.hips[2] = v3.z
    return o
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
    this.prmWas.set(o)
    this.stepDt = dt
    const h = this.hero
    const t = this.machine.t
    switch (play.pose) {
      case 'idle':
        // no clockwork: the small motions of the stand run a little faster and slower
        idlePose(o, h, this.clock + 0.55 * Math.sin(this.clock * 0.61) + 0.3 * Math.sin(this.clock * 0.23))
        feelPose(o, h, this.life, this.sinceStart, this.clock)
        this.settleFeet(o)
        break
      case 'gait':
        this.gait(o, i, dt)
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
          this.take(true) // the speed of the last blow goes into the next one
        }
        this.lastU = u
        if (u >= hu - 1e-3) this.since += dt
        attackPose(o, h, attackFor(h, style, limb, slot), side, u, hu, i.atkHu2 ?? 0.55, 1 / 60 / Math.max(0.05, i.actDur), this.start, this.since, this.air, this.stretch, this.flowing)
        const pose = attackFor(h, style, limb, slot)
        this.lagTo = 1
        this.lagSide = both(pose) ? 0 : side
        this.lagKick = isKick(pose)
        this.reachFor(u, hu, 1 / 60 / Math.max(0.05, i.actDur), limb, side)
        break
      }
      case 'grab':
      case 'held': {
        const g = i.grab
        if (!g) break
        if (g.m === SCENE) {
          // a super that landed: both play a scene
          if (this.grabPart !== SCENE) {
            this.grabPart = SCENE
            this.start.set(this.prm)
            this.carry = true
            this.fade = 0
            this.fadeLen = 0.06
          }
          scenePose(o, h, (g.held ? g.by ?? 'ember' : h) as HeroId, g.t, g.held, this.clock, this.stretch)
          break
        }
        // every part of a grab starts from the last pose, with its speed
        const part = g.m * 10 + (g.m === HOLD.beat ? g.n : 0) + (g.held ? 500 : 0)
        if (part !== this.grabPart) {
          this.grabPart = part
          this.start.set(this.prm)
          this.since = 0
          this.carry = true
          this.fade = 0
          this.fadeLen = g.held ? 0.12 : 0.08
        }
        if (g.held) {
          heldPose(o, h, g.m, g.u, this.clock, i.reactT ?? 99)
          o[AT.R]! += heldTurn((g.by ?? '') as HeroId, g.m, g.u)
        }
        else if (g.m === HOLD.beat) {
          const name = BEATS[h][(g.n - 1) % BEATS[h].length]!
          if (g.u >= GRAB.beatHit / GRAB.beat) this.since += dt
          attackPose(o, h, name, g.n % 2 ? 1 : -1, g.u, GRAB.beatHit / GRAB.beat, 0.6, 1 / GRAB.beat, this.start, this.since, this.air, this.stretch)
          gripPose(o, h, g.n % 2 ? -1 : 1)
          this.lagTo = 1
          this.lagSide = g.n % 2 ? 1 : -1
          this.lagKick = isKick(name)
        } else grabPose(o, h, g.m, g.u, this.clock, this.stretch)
        break
      }
      case 'hold':
        chargePose(o, h, i.charge, t, this.clock)
        airCast(o, this.air, clamp(t / 0.35, 0, 1), 0, this.clock)
        break
      case 'release': {
        // the bolt leaves after a short wind up: that is the frame with the arm out
        const r = i.actT - C.heavy.windup / heroCombat(h).attack_speed
        if (r < 0) chargePose(o, h, 1, 1, this.clock)
        else releasePose(o, h, r, this.stretch)
        airCast(o, this.air, r < 0 ? 1 : -1, Math.max(0, r), this.clock)
        break
      }
      case 'cast': {
        const slotI = Math.max(0, i.castSlot - 1)
        if (i.castSlot === AWAKEN.slot) {
          const b = i.castT - AWAKEN.wind
          this.endT = state === 'cast_wind' ? 0 : this.endT + dt
          this.awake = true
          awakenPose(o, h, state === 'cast_wind' ? clamp(1 + b / AWAKEN.wind, 0, 1) : -1, this.endT, this.start, this.clock, this.stretch)
          break
        }
        const actT = Math.max(0.017, i.castT - i.castWind)
        const part = state === 'cast_wind' ? 'wind' : state === 'cast_recover' ? 'end' : i.castI > 0 ? 'next' : 'act'
        if (part !== this.castPart) {
          this.castPart = part
          this.endT = 0
          if (part === 'end') {
            this.answer = answered(h, slotI, actT)
            this.held = slotI < 2 && actT > HOLD_FROM + 0.1
            if (this.held) this.start.set(o)
          }
        }
        this.endT += dt
        if (i.castKind === 'finale') {
          rushPose(o, h, part === 'wind' ? clamp(i.castT / Math.max(0.05, i.castWind), 0, 1) : part === 'end' ? -2 : -1, part === 'end' ? this.endT : actT, this.start, this.clock)
          break
        }
        if (part === 'wind') castPose(o, h, slotI, 'wind', clamp(i.castT / Math.max(0.05, i.castWind), 0, 1), this.start, this.clock, this.stretch)
        else if (part === 'end' && !this.answer) {
          // nobody hit the stance: he only lets it go
          castPose(o, h, slotI, 'act', actT, this.start, this.clock)
          lerpParams(o, o, STANCE[h], smooth(this.endT / 0.22))
        } else {
          castPose(o, h, slotI, part, part === 'act' ? actT : this.endT, this.start, this.clock, this.stretch, actT)
          if (part === 'act' && i.castI === 0) holdPose(o, h, slotI, actT, this.clock, this.stretch)
          // he lets the load go: from the carrying pose into the last pose of the skill
          else if (part === 'end' && this.held) lerpParams(o, this.start, o, 1 - Math.pow(1 - clamp(this.endT / 0.12, 0, 1), 3))
          if (part === 'end') lerpParams(o, o, STANCE[h], smooth((this.endT - 0.10) / 0.5))
        }
        airCast(o, this.air, part === 'wind' ? clamp(i.castT / Math.max(0.05, i.castWind), 0, 1) : -1, actT, this.clock)
        break
      }
      case 'arc': {
        // one motion for the whole jump: the speed up or down picks the place between rising, floating and falling
        const v = i.vy
        o.set(movePose(h, 'peak', this.side))
        if (v > 0) lerpParams(o, o, movePose(h, 'rise', this.side), smooth(v / 7))
        else lerpParams(o, o, movePose(h, 'fall', this.side), smooth(-v / 11))
        // the legs change places slowly, the arms balance
        const q = Math.sin(this.sinceStart * 4.2 + 0.6) * 0.09
        o[AT.fr + 2]! += q
        o[AT.fl + 2]! -= q
        o[AT.hr + 1]! += 0.05 * Math.sin(this.clock * 9) + q * 0.4
        o[AT.hl + 1]! += 0.05 * Math.sin(this.clock * 8 + 1) - q * 0.4
        this.flight(o, i, 0.03)
        break
      }
      case 'enter':
        if (!enterPose(o, h, this.enter)) victoryPose(o, h, this.enter)
        break
      case 'rise':
        risePose(o, h, this.lie, state === 'getup' ? clamp(t / (this.quick ? RISE_QUICK : RISE_T), 0, 1) : 0, this.clock, this.quick)
        this.lagTo = state === 'getup' ? 0.75 : 0
        this.lagSide = 0
        this.lagKick = false
        break
      case 'meteor': {
        // the landing smash, each hero in an own way
        const down = Math.atan2(Math.hypot(i.vx, i.vz), i.vy)
        const k = smooth(this.sinceStart / 0.14)
        if (h === 'boulder') {
          // both fists over the head, knees wide: a rock
          lerpParams(o, movePose(h, 'poundUp'), movePose(h, 'land'), 0.25)
          o[AT.pr]! += 0.35 * k
          o[AT.R] = 0.35 * k
        } else if (h === 'gale') {
          // feet first, a drill of wind
          o.set(movePose(h, 'fall', this.side))
          o[AT.R] = -0.35 * k
          o[AT.R + 1]! += t * 17
        } else {
          // the fist leads, the body is one line behind it
          o.set(movePose(h, 'follow', this.side))
          this.whole(o, clamp(down, 0, h === 'tide' ? 2.15 : 2.35) * k)
          if (h === 'tide') o[AT.R + 1]! += Math.PI * 2 * smooth(t / 0.4)
        }
        o[AT.hl + 1]! += 0.04 * Math.sin(this.clock * 40)
        o[AT.fl + 2]! += 0.04 * Math.sin(this.clock * 34)
        break
      }
      default: {
        const name = play.pose as MoveName
        o.set(movePose(h, name, name === 'rise' || name === 'peak' || name === 'fall' || name === 'hitSide' || name === 'dash' ? this.side : 1))
        this.live(name, i, state, t)
      }
    }
    if (play.ground && i.grounded && play.pose !== 'gait') this.stepFeet(o, i, dt)
    else this.feetKnown = false
    if (this.lagFrom !== play.pose) {
      if (this.lagTo > 0 && !this.lagOn) this.lag.from(this.start)
      this.lagFrom = play.pose
    }
    this.lagOn = this.lagTo > 0
    if (this.lagOn) this.lag.run(o, dt, this.lagSide, this.lagKick, this.air, this.lagTo, play.pose === 'cast' || play.pose === 'release' || play.pose === 'rise')
    body.stretch.set(this.stretch.stretch)
    if (this.aim.w > 0.01) this.touch(o)
    body.solve(o, this.now)
    if (this.stretch.drill) {
      qAngles(bq, 0, 0, this.stretch.drill, 0)
      for (let n = 0; n < 4; n++) cq[n] = this.now.q[n]!
      qMul(this.now.q, 0, cq, 0, bq, 0)
    }
  }

  private foe: readonly [number, number, number] | null = null
  private self: { chest?: [number, number, number] } | null = null
  /** the blow has to meet the body of the enemy. w: how much, bone: what hits, z, y: the way that is missing, away: seconds since the contact */
  private aim = { w: 0, bone: 0, kick: false, right: true, z: 0, y: 0, at: 0, away: 0 }
  /** From three frames before the contact the blow looks for the enemy. It stays on him while the picture is frozen, then lets go. */
  private reachFor(u: number, hu: number, tick: number, limb: string, side: number): void {
    const a = this.aim, right = side > 0
    a.kick = limb === 'rf' || limb === 'lf'
    a.right = right
    a.bone = BI[(a.kick ? 'foot' : 'hand') + (right ? '_r' : '_l')]!
    const before = smooth((u - (hu - 4 * tick)) / (3 * tick))
    a.w = !this.foe || limb === 'body' ? 0 : before * Math.exp(-Math.max(0, this.since - 0.09) * 10)
    a.away = u >= hu - 1e-3 ? this.since : 0 // from the contact on he gives way: the fist goes in deeper
    if (u < hu - 4 * tick) a.z = a.y = 0
  }
  /** The whole body goes the missing way: hips and a longer step, the arm only a little. */
  private touch(o: Params): void {
    const a = this.aim, body = this.body!, L = body.leg, foe = this.foe
    if (foe) {
      body.solve(o, this.now)
      this.tilt.updateWorldMatrix(true, false)
      v3.set(foe[0], foe[1], foe[2]).applyMatrix4(m4.copy(this.tilt.matrixWorld).invert())
      const p = body.pos, k = a.bone * 3
      // model space looks along -z. The knuckles are in front of the wrist, the skin is in front of the spine
      const z = clamp(p[k + 2]! - v3.z - (a.away > 0 ? 0.10 : a.kick ? 0.20 : 0.27), -0.25, 0.62), y = v3.y - p[k + 1]!
      const near = Math.abs(p[k]! - v3.x) < 0.7 && Math.abs(y) < 1
      // after the contact the arm folds: the hips do not run after it
      if (a.away <= 0) a.at = near ? z : 0
      a.z = near ? (a.away > 0 ? Math.min(z, a.at + 0.14) : z) : 0
      // high and low blows stay high and low, only a clear miss is moved
      a.y = near ? clamp(Math.sign(y) * Math.max(0, Math.abs(y) - 0.28), -0.35, 0.35) : 0
    }
    const z = (a.z * a.w) / L, y = a.y * a.w
    o[AT.p + 2]! += z * (a.kick ? 0.75 : 1)
    if (a.kick) {
      const f = a.right ? AT.fr : AT.fl
      o[f + 2]! += o[a.right ? AT.ar : AT.al]! > 0.5 ? z * 0.25 : z
      o[f + 1]! += y / L
    } else o[(a.right ? AT.hr : AT.hl) + 1]! += y / body.arm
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
      case 'hover': {
        // stands in the air: slow breath, the legs trail behind it
        const a = w * 1.7
        o[AT.p + 1]! += 0.05 * Math.sin(a)
        o[AT.fr + 2]! += 0.06 * Math.sin(a - 1.1)
        o[AT.fl + 2]! += 0.08 * Math.sin(a - 1.9)
        o[AT.fl + 1]! += 0.05 * Math.sin(a - 1.4)
        o[AT.hr + 1]! += 0.05 * Math.sin(a - 0.7)
        o[AT.hl + 1]! += 0.05 * Math.sin(a - 0.9)
        o[AT.pr + 1]! += 0.08 * Math.sin(w * 0.8)
        this.flight(o, i, 0.055)
        break
      }
      case 'fly': {
        const hs = Math.hypot(i.vx, i.vz)
        // not flat on the belly: the chest stays up, so he looks like he flies and not like he lies on a board
        this.whole(o, 0.30 + 0.72 * smooth((hs - 4) / 10) - clamp(i.vy * 0.045, -0.5, 0.45))
        o[AT.s]! -= 0.10
        o[AT.p + 1]! += 0.05 * Math.sin(w * 9.4)
        // the legs trail and swing a little behind the turn
        o[AT.fl + 2]! += 0.06 * Math.sin(w * 2.3)
        o[AT.fr + 2]! += 0.05 * Math.sin(w * 2.3 + 2.4)
        o[AT.fr + 1]! += 0.03 * Math.sin(w * 7)
        o[AT.fl + 1]! += 0.04 * Math.sin(w * 6.3 + 1)
        o[AT.hr + 1]! += 0.02 * Math.sin(w * 15)
        o[AT.hl + 1]! += 0.02 * Math.sin(w * 14 + 1)
        o[AT.R + 2] = clamp(-this.turn * 0.16, -0.7, 0.7)
        break
      }
      case 'follow':
        o[AT.fl + 1]! += 0.05 * Math.sin(w * 16)
        o[AT.fr + 1]! += 0.03 * Math.sin(w * 18)
        break
      case 'dash': {
        // point the body along the flight
        const fx = -Math.sin(i.facing), fz = -Math.cos(i.facing)
        const f = i.vx * fx + i.vz * fz, s = i.vx * -fz + i.vz * fx
        const l = Math.hypot(f, s, i.vy * 0.7) || 1
        this.whole(o, (this.hero === 'boulder' ? 0.70 : 1.0) * (f / l) + 0.05)
        o[AT.R + 2] = 0.8 * (s / l)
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
        if (t < 0.02) this.heavyHit = clamp(1 + i.stagger * 1.2, 1.1, 1.75)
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
    void state
  }

  /** Walk and run, with the brake before a stop and the lean of a push. */
  private gait(o: Params, i: AnimIn, dt: number): void {
    const body = this.body!
    const hs = Math.hypot(i.vx, i.vz)
    const f = this.lastFwd, s = this.sideV
    const dir = hs > 0.4 ? Math.atan2(-s, f) : 0
    this.phase = (this.phase + (dt * hs) / strideOf(this.hero, hs, body.leg)) % 1
    const e = BI['ball_l']!
    gaitPose(o, this.hero, this.phase, hs, dir, body.leg, -body.off[e * 3 + 2]! / body.leg, body.ankle / body.leg, this.clock)
    const want = f > 0 ? smooth((this.slow - 16) / 22) : 0
    this.braking += (want - this.braking) * near(dt, want > this.braking ? 20 : 9)
    // speeding up: the body falls ahead of the feet
    const push = clamp(this.fwdV * 0.013, 0, 0.42)
    this.pitch += (push - this.pitch) * near(dt, 13)
    o[AT.pr]! += this.pitch
    o[AT.p + 2]! += this.pitch * 0.35
    o[AT.p + 1]! -= this.pitch * 0.16
    // into the turn: the hips and the chest go first
    const t = clamp(this.turn, -8, 8)
    o[AT.s + 1]! += t * 0.035
    o[AT.pr + 1]! += t * 0.02
    brake(o, this.hero, this.braking)
    // turning on the spot out of a run: low and wide over the planted foot, the chest already falls the new way
    const spin = smooth((Math.abs(this.turn) - 4) / 8) * (1 - 0.75 * smooth((hs - 5) / 4))
    if (spin > 0.01) {
      const d = Math.sign(this.turn)
      o[AT.p + 1]! -= 0.24 * spin
      o[AT.fr]! += 0.20 * spin
      o[AT.fl]! -= 0.20 * spin
      o[d > 0 ? AT.fr + 2 : AT.fl + 2]! -= 0.22 * spin
      o[AT.pr]! += 0.26 * spin
      o[AT.pr + 2]! -= d * 0.20 * spin
      o[AT.s + 1]! += d * 0.35 * spin
      o[AT.hr]! += 0.25 * spin
      o[AT.hl]! -= 0.25 * spin
    }
  }

  /** Coming to a stand: one foot steps home, then the other one. */
  private settleFeet(o: Params): void {
    const t = this.sinceStart
    if (t > 0.36) return
    const s = this.start
    const far = (f: number): number => Math.hypot(o[f]! - s[f]!, o[f + 2]! - s[f + 2]!)
    const first = far(AT.fl) >= far(AT.fr) ? 0 : 1
    for (let n = 0; n < 2; n++) {
      const f = n === 0 ? AT.fl : AT.fr, tn = n === 0 ? AT.tl : AT.tr, a = n === 0 ? AT.al : AT.ar
      if (s[a]! > 0.4 || far(f) < 0.05) continue
      const k = smooth((t - (n === first ? 0.02 : 0.16)) / 0.18)
      for (let q = 0; q < 3; q++) o[f + q] = (q === 1 ? Math.min(0.12, s[f + 1]!) : s[f + q]!) * (1 - k) + o[f + q]! * k
      o[f + 1]! += 0.10 * Math.sin(Math.PI * k)
      for (let q = 0; q < 2; q++) o[tn + q] = s[tn + q]! * (1 - k) + o[tn + q]! * k
    }
  }

  /** A foot that a pose moves over the floor lifts a little: a step, not a slide. */
  private stepFeet(o: Params, i: AnimIn, dt: number): void {
    const leg = this.body!.leg, F = this.feetAt
    const vf = this.lastFwd, vs = this.sideV
    for (let n = 0; n < 2; n++) {
      const f = n === 0 ? AT.fl : AT.fr, x = o[f]! * leg, z = o[f + 2]! * leg
      if (this.feetKnown && dt > 0) {
        const v = Math.hypot((x - F[n * 2]!) / dt + vs * 0.5 + i.yawRate * z, (z - F[n * 2 + 1]!) / dt + vf * 0.5 - i.yawRate * x)
        const want = clamp((v - 0.9) * 0.028, 0, 0.10)
        this.lift[n]! += (want - this.lift[n]!) * near(dt, want > this.lift[n]! ? 45 : 16)
      }
      F[n * 2] = x
      F[n * 2 + 1] = z
      const free = o[n === 0 ? AT.al : AT.ar]!
      const k = this.lift[n]! * (1 - free)
      o[f + 1]! += k
      o[n === 0 ? AT.tl : AT.tr]! += k * 3.5
    }
    if (!this.feetKnown) this.lift.fill(0)
    this.feetKnown = true
  }

  /** Tilts the whole body, legs too. The head still looks ahead. */
  private whole(o: Params, a: number): void {
    o[AT.R] = a
    o[AT.h]! -= a * 0.8
  }

  /** In the air: the body leans the way it goes. */
  private flight(o: Params, i: AnimIn, k: number): void {
    o[AT.pr]! += clamp(this.lastFwd * k, -0.35, 0.5) - clamp(i.vy * 0.03, -0.2, 0.2)
    o[AT.pr + 2]! += clamp(this.sideV * k, -0.45, 0.45)
  }

  /** Sideways and backwards on the crouch clip. */
  private runStyle(hs: number, dt: number): void {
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
  }

  /** Additive layers: lean from turning and speeding up, landing, head to the enemy. */
  /** Every hit jerks the body: chest first, the head snaps after it, the arms fly up behind. Left and right in turn, on springs. */
  private whip(i: AnimIn, dt: number): void {
    const t = i.reactT ?? 999
    if (t < this.lastReact) {
      const h = i.reactH ?? 1, back = (i.reactDir ?? 0) === 2 ? -1 : 1, side = (i.reactDir ?? 0) === 1 ? 1 : (i.reactDir ?? 0) === 3 ? -1 : (this.whipN = this.whipN > 0 ? -1 : 1)
      const k = i.grounded ? 0.8 : 1.15
      // a blow to the belly folds him, one to the head throws it back
      this.wV[0]! += (h === 0 ? 7 : -6.5) * back * k
      this.wV[1]! += 7.5 * side * k
      this.wV[2]! += 3.6 * side * k
      this.wV[3]! += (h === 0 ? 9 : -12) * back * k
      this.wV[4]! += 9 * side * k
      this.wV[5]! += 8 * k
    }
    this.lastReact = t
    let live = 0
    for (let left = Math.min(dt, 0.05); left > 0; left -= 1 / 120) {
      const s = Math.min(left, 1 / 120)
      for (let n = 0; n < 6; n++) {
        const w = n < 3 ? 23 : n < 5 ? 19 : 15
        this.wV[n]! += (-this.wX[n]! * w * w - this.wV[n]! * 2 * 0.3 * w) * s
        this.wX[n]! = clamp(this.wX[n]! + this.wV[n]! * s, -0.75, 0.75)
      }
    }
    for (let n = 0; n < 6; n++) live = Math.max(live, Math.abs(this.wX[n]!), Math.abs(this.wV[n]!) * 0.02)
    if (live < 0.003) return
    const o = this.out, X = this.wX
    const add = (bone: number, pitch: number, yaw: number, roll: number): void => {
      qAngles(bq, 0, pitch, yaw, roll)
      for (let n = 0; n < 4; n++) cq[n] = o.q[bone * 4 + n]!
      qMul(o.q, bone * 4, bq, 0, cq, 0)
    }
    add(1, X[0]! * 0.45, X[1]! * 0.4, X[2]! * 0.5)
    add(2, X[0]! * 0.45, X[1]! * 0.4, X[2]! * 0.5)
    add(4, X[3]! * 0.4, X[4]! * 0.35, X[2]! * 0.4)
    add(5, X[3]! * 0.7, X[4]! * 0.6, X[2]! * 0.5)
    add(BI['upperarm_r']!, -X[5]! * 0.7, 0, X[5]! * 0.5)
    add(BI['upperarm_l']!, -X[5]! * 0.7, 0, -X[5]! * 0.5)
    if (!i.grounded) {
      add(BI['thigh_r']!, X[0]! * 0.7 + X[1]! * 0.4, 0, 0)
      add(BI['thigh_l']!, X[0]! * 0.7 - X[1]! * 0.4, 0, 0)
    }
  }

  private layers(i: AnimIn, state: AnimState, play: Play, x: { yaw?: number; pitch?: number }, hs: number, dt: number): void {
    const o = this.out
    const walk = play.pose === 'gait'
    const run = i.grounded && hs > 2 && walk
    this.lean += ((run ? clamp(this.turn * hs * 0.016, -0.38, 0.38) : 0) - this.lean) * near(dt, 9)
    if (!walk) this.pitch *= 1 - near(dt, 11)
    this.tilt.rotation.set(0, 0, 0)
    // lean about the feet
    if (Math.abs(this.lean) > 0.002) this.tilt.rotation.set(0, 0, this.lean, 'YXZ')
    const add = (bone: number, pitch: number, yaw: number, roll: number): void => {
      qAngles(bq, 0, pitch, yaw, roll)
      const k = bone * 4
      for (let n = 0; n < 4; n++) cq[n] = o.q[k + n]!
      qMul(o.q, k, bq, 0, cq, 0)
    }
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
    const free = play.pose === 'idle' || play.pose === 'guard' || run || play.pose === 'peak' || play.pose === 'fall' || play.pose === 'hover' || play.pose === 'fly'
    this.headYaw += ((free ? clamp(x.yaw ?? 0, -1.0, 1.0) : 0) - this.headYaw) * near(dt, 7)
    this.headPitch += ((free ? clamp(x.pitch ?? 0, -0.5, 0.5) : 0) - this.headPitch) * near(dt, 7)
    if (Math.abs(this.headYaw) + Math.abs(this.headPitch) > 0.004) {
      add(4, this.headPitch * 0.4, this.headYaw * 0.4, 0)
      add(5, this.headPitch * 0.6, this.headYaw * 0.6, 0)
    }
    // the breath: the chest opens and the shoulders rise with it, the head stays where it was
    if (!limpState(state)) {
      const l = this.life, d = l.depth * l.breath
      add(3, -0.045 * d, 0, 0)
      add(4, 0.030 * d, 0, 0)
      add(BI['clavicle_r']!, 0, 0, 0.06 * d)
      add(BI['clavicle_l']!, 0, 0, -0.06 * d)
      if (play.pose === 'idle' || walk || play.pose === 'guard') {
        // the head is never quite still, and it hangs when he is tired
        const c = this.clock
        add(4, 0.14 * l.weak * (1 - l.fear) + 0.018 * Math.sin(c * 0.9) + 0.012 * Math.sin(c * 2.3), 0.035 * Math.sin(c * 0.53) + 0.015 * Math.sin(c * 1.9), 0.030 * Math.sin(c * 0.41) + 0.05 * l.weak * Math.sin(c * 0.8))
        // after a blow the pain sits in the back
        if (l.pain > 0.05) add(2, 0.10 * l.pain, 0, 0.05 * l.pain * this.whipN)
      }
    }
    // a body that falls on its back bounces once
    if (state === 'knocked_down' && this.machine.t < 0.34) o.hips[1]! += 0.15 * Math.sin((this.machine.t / 0.34) * Math.PI) * this.body!.leg
  }

  /** The face: what he does, what he feels, and where the enemy is, seen from the head as it is turned now. */
  private express(state: AnimState, dt: number, i: AnimIn, x: { yaw?: number; pitch?: number }): void {
    if (!this.mien.any) return
    const q = this.body!.rot, k = BI['Head']! * 4
    v3.set(0, 0, -1).applyQuaternion(jointQ.set(q[k]!, q[k + 1]!, q[k + 2]!, q[k + 3]!))
    const cast = state === 'cast_wind' || state === 'cast' || state === 'cast_recover'
    const yaw = (x.yaw ?? 0) - Math.atan2(-v3.x, -v3.z), flat = Math.hypot(v3.x, v3.z)
    this.mien.update({
      state, t: this.machine.t, i, life: this.life, around: this.around,
      yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: -(x.pitch ?? 0) - Math.atan2(v3.y, flat),
      big: cast && (i.castSlot === 3 || i.castSlot === 4 || i.castSlot === AWAKEN.slot), // R, V and AWAKEN
      part: cast ? i.castT / Math.max(0.05, i.castWind) : 0, awake: this.awake,
    }, dt)
  }
}
const limpState = (s: AnimState): boolean => s === 'ko' || s === 'knocked_down' || s === 'knock_fly' || s === 'getup'
const IDENTITY = new THREE.Quaternion()
const scratch = new Bones()
const jointQ = new THREE.Quaternion()
const ORIGIN = new Float64Array(3)
const LIMBS = ['lowerarm_l', 'hand_l', 'lowerarm_r', 'hand_r', 'calf_l', 'foot_l', 'calf_r', 'foot_r'].map(n => BI[n]!)
