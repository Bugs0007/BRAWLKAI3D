// Fighter views: code-built toon characters driven by mocap clips.
// Reads sim state, interpolates between the last two ticks, adds squash and
// stretch from events and simple shapes for the Shift moves.
import { elemOf } from './elem'
import { bodyScale } from '../sim/abilities/forms'
import { clipMeta } from './char/clipmeta'
import * as THREE from 'three/webgpu'
import type { SimEvent } from '../sim/events'
import type { Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import { ACT } from '../sim/fighter'
import { juiceSpec } from '../sim/movement/tuning'
import { ctrlParams } from '../sim/movement/flow'
import { raycast } from '../sim/physics/geom'
import { groundProbe } from '../sim/physics/controller'
import { Animator } from './char/animator'
import { padTicks } from '../sim/level/flowlines'
import { Actor, ACTORS } from './char/actor'
import { FLY, LIE, RISE, SKY } from '../sim/combat/crit'
import { RISE_QUICK } from './char/rise'
import { oof, Panic } from './char/panic'
import { inputSettings } from '../input/device'
import { Ragdoll } from './char/ragdoll'
import { FormLook } from './char/form-look'
import { Vfx } from './vfx'
import { loadClips, type Clips } from './char/anim'
import { buildHero } from './char/heroes'
import { heroDef } from '../data/heroes'
import { makeHub } from './fx/hub'
import { FighterFx } from './fx/fighterfx'
import { REBIRTH } from '../sim/combat/rebirth'

const ELEMENT_COLOR: Record<string, number> = { fire: 0xe0603a, water: 0x3a8fe0, earth: 0xa07a4a, air: 0xbfe3ee, lightning: 0xffd23a, shadow: 0x7a3ae0 }

/** the parts of the body, from joint to joint */
const BODY: [string, string][] = [['pelvis', 'spine_03'], ['spine_01', 'neck_01'], ['spine_03', 'Head'], ['upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_l', 'foot_l'], ['thigh_r', 'calf_r'], ['calf_r', 'foot_r'], ['pelvis', 'spine_03']]
const ease3 = (x: number): number => x * x * (3 - 2 * x)

type View = {
  hero: string
  anim: Pick<Animator, 'state' | 'machine' | 'groundAt' | 'setForce' | 'update' | 'bone' | 'rag'> & { enter?: number; still?: boolean; lie?: number; quick?: boolean }
  form: FormLook | null // parts of the power-up forms
  element: string // the view is rebuilt when the fighter's element changes (lab hero switch)
  color: number
  root: THREE.Group
  body: THREE.Group
  spin: THREE.Group // pivot at the body centre, for rolls and flips
  flip: number // side flip progress 0..1, 0 = none
  flipDir: number
  wq: THREE.Quaternion
  wall: number // wall walk blend 0..1 (0 = upright on the ground)
  rise: number // last Fighter.rise
  step: number // the shown body is this much above (+) or below (-) the sim: it fades, so stairs are smooth
  /** the blow he takes: strength 0..1, direction, seconds since. press: he gives one, he leans into it */
  jolt: number
  jx: number
  jz: number
  jt: number
  press: number
  squash: number // > 0 squash, < 0 stretch, decays to 0
  dead: boolean // the ragdoll runs
  turn: number // he got up from lying another way round: this much of the turn is left
  turnT: number
  kip: number // seconds left of the quick way up
  ko: boolean // it is a knocked-out body
  out: number // seconds since the knock-out
  outAt: number // the tick of the knock-out
  gone: number // this much of him has turned into his element, 0..1
  size: number // body scale shown now
  heroScale: number // render scale from the hero's model.heightM (render only; the sim capsule never changes)
}

export type Prev = { x: number; y: number; z: number; facing: number; ahead?: number }

export class FighterViews {
  readonly group = new THREE.Group()
  private views: View[] = []
  private clips: Clips | null = null
  /** effects: see fx/fighterfx.ts (what a fighter gives off) and vfx.ts (recipes) */
  private hub
  private fx: FighterFx
  /** the strongest explosion since the last frame: the camera shakes with it */
  get blow(): { k: number; x: number; y: number; z: number } {
    return this.fx.clashes.blow
  }
  private pt = { x: 0, y: 0, z: 0, scale: 1, visible: true, chest: new THREE.Vector3() }
  private e = new THREE.Euler(0, 0, 0, 'YXZ')
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private wn = new THREE.Vector3()
  private wx = new THREE.Vector3()
  private wz = new THREE.Vector3()

  constructor(world: World) {
    this.hub = makeHub(world)
    this.fx = new FighterFx(this.hub, new Vfx(this.hub))
    this.group.add(this.hub.group)
    for (const f of world.fighters) this.views.push(this.make(f))
    void loadClips().then(c => {
      clipMeta(c) // cached per clip set: measure once at load, not in the first frame
      this.clips = c
    })
  }

  // only solids near the body, so a ray is cheap
  private readonly near = { hf: null as unknown as World['geo']['hf'], obbs: [] as World['geo']['obbs'] }
  private readonly ray = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => {
    const t = raycast(this.near, o, d, max)
    return t < 0 ? max : t
  }

  private readonly spot = { x: 0, y: 0, z: 0 }
  private readonly pa = new THREE.Vector3()
  private readonly pb = new THREE.Vector3()
  /** Knocked out: the body turns into his element. On the way back the element becomes the body again (sim/combat/rebirth.ts). */
  private spirit(world: World, f: Fighter, v: View, dt: number): void {
    const was = v.gone
    if (f.clone > 0) return
    const last = world.winner >= 0 // the body that ends the match lies there a little longer
    const s = v.root.position
    if (f.act === ACT.DEAD && f.born === 1) {
      const k = Math.max(0, Math.min(1, 1 - f.respawnT / REBIRTH.form))
      v.out = 0
      v.gone = 1 - ease3(Math.max(0, Math.min(1, (k - 0.56) / 0.4)))
      this.fx.forming(f, k, s.x, s.y, s.z, dt)
    } else if (f.act === ACT.DEAD) {
      // in ticks of the fight: the camera and the slow motion count the same way (lifepace.ts)
      if (v.out === 0) v.outAt = world.tick
      v.out = f.corpse > 0 ? Math.max(0.001, (world.tick - v.outAt + this.hub.alpha) / 60) : 9
      v.gone = f.corpse > 0 ? Math.max(0, Math.min(1, (v.out - (last ? 1.5 : 0.72)) / (last ? 1.5 : 0.95))) : 1
      if (v.gone > 0 && was < 1) {
        const at = (): { x: number; y: number; z: number } => {
          const [n, m] = BODY[Math.floor(Math.random() * BODY.length)]!
          const a = v.anim.bone(n), b = v.anim.bone(m), p = this.spot
          if (!a || !b) {
            p.x = s.x + Math.random() * 0.4 - 0.2
            p.y = s.y + Math.random() * 1.6
            p.z = s.z + Math.random() * 0.4 - 0.2
            return p
          }
          this.pa.setFromMatrixPosition(a.matrixWorld).lerp(this.pb.setFromMatrixPosition(b.matrixWorld), Math.random())
          p.x = this.pa.x + (Math.random() - 0.5) * 0.2
          p.y = this.pa.y + (Math.random() - 0.5) * 0.2
          p.z = this.pa.z + (Math.random() - 0.5) * 0.2
          return p
        }
        this.fx.melting(f, v.gone, at, dt, v.gone >= 1)
      }
    } else {
      v.out = 0
      v.gone = 0
      if (f.born === 2 && f.state === 'pound') this.fx.diving(f, s.x, s.y, s.z, dt)
    }
    const form = (v.anim as Partial<Actor>).form
    if (form) {
      form.gone = v.gone
      if (v.gone > 0) this.fx.burnOf(f, form.burn)
    }
  }

  /** A knocked-out body, or a fighter who is thrown hard: the sim moves it, the ragdoll bends it. */
  private limp(world: World, f: Fighter, v: View, dt: number): void {
    const out = f.act === ACT.DEAD && f.corpse > 0
    const fast = f.state === 'launched' && (f.smash > 0 || Math.hypot(f.vel.x, f.vel.z) > 14)
    // a living fighter: from the hard throw until just before he gets up. An air combo keeps its own poses (he hangs there)
    const blown = f.act !== ACT.DEAD && (f.crit === FLY || f.crit === LIE || f.crit === SKY)
    const thrown = blown || (f.act !== ACT.DEAD && f.crit === 0 && f.hang <= 0 && (fast || (v.dead && (f.state === 'launched' || f.downT > 10))))
    if (!out && !thrown) {
      if (v.dead) {
        const up = f.act !== ACT.DEAD && !v.ko
        if (up && v.anim.rag) {
          const l = v.anim.rag.lies()
          v.anim.lie = l.side
          v.turnT = 0
          // from the floor he stands up the way he lies. In the air he turns the shortest way
          v.turn = f.grounded ? Math.atan2(Math.sin(l.yaw - f.facing), Math.cos(l.yaw - f.facing)) : 0
          v.kip = f.grounded && f.crit === 0 ? RISE_QUICK : 0
          v.anim.quick = v.kip > 0
        }
        if (v.anim.rag?.will) this.onCry?.(f.id, null)
        v.anim.rag?.stop(up)
      }
      v.dead = v.ko = false
      // while he takes his body over, the loose one still lives
      const r = v.anim.rag
      if (r && !r.on && r.rise > 0) {
        this.around(world, v)
        r.update({ x: v.root.position.x, y: v.root.position.y, z: v.root.position.z, vx: f.vel.x, vy: f.vel.y, vz: f.vel.z, grounded: f.grounded }, f.hitstop > 0 ? 0 : dt, this.ray)
      }
      return
    }
    v.ko = out
    // the frozen frames of the blow: the body folds around it. The ragdoll takes over when he flies
    if (!v.dead && f.hitstop > 0) return
    const rag = (v.anim.rag ??= new Ragdoll())
    const p = v.root.position
    const b = { x: p.x, y: p.y, z: p.z, vx: f.vel.x, vy: f.vel.y, vz: f.vel.z, grounded: f.grounded }
    // to another island he always flies back first, with loose arms and legs that fight for a hold
    if (!v.dead) v.dead = rag.start(v.anim.bone, b, v.size * v.heroScale, f.crit === SKY ? 1 : Ragdoll.chance)
    if (f.id !== this.headless) rag.lens = null
    // to another island he is afraid (setting): his own mind moves the arms and legs, and he shouts
    if (f.crit === SKY && inputSettings.fear) {
      const w = (rag.will ??= new Panic(f.hero)), v3 = Math.hypot(b.vx, b.vy, b.vz) || 1, step = f.hitstop > 0 ? 0 : dt
      w.update({ k: f.arc.t > 0 ? f.arc.n / f.arc.t : 0, left: Math.max(0, f.arc.t - f.arc.n) / 60, pitch: rag.fall.pitch, roll: rag.fall.roll, way: { x: b.vx / v3, y: b.vy / v3, z: b.vz / v3 } }, step)
      if (w.say) this.onCry?.(f.id, w.say)
      w.say = null
    } else if (rag.will) {
      rag.will = null
      this.onCry?.(f.id, f.crit === LIE ? oof(f.hero) : null)
    }
    rag.fight += ((f.crit === SKY ? 1 : 0) - rag.fight) * Math.min(1, dt * 5)
    this.around(world, v)
    v.squash = 0
    rag.update(b, f.hitstop > 0 ? 0 : dt, this.ray)
  }

  /** The solids near him, for the rays of the ragdoll. */
  private around(world: World, v: View): void {
    const p = v.root.position
    this.near.hf = world.geo.hf
    this.near.obbs.length = 0
    for (const o of world.geo.obbs) {
      const x = o.c.x - p.x, y = o.c.y - p.y, z = o.c.z - p.z, r = 3 + o.half.x + o.half.y + o.half.z
      if (x * x + y * y + z * z < r * r) this.near.obbs.push(o)
    }
  }

  /** Body colour of fighter i's view, as hex (tests). */
  colorOf(i: number): string {
    return '#' + (this.views[i]?.color ?? 0).toString(16).padStart(6, '0')
  }

  private make(f: Fighter): View {
    const root = new THREE.Group()
    const body = new THREE.Group()
    const spin = new THREE.Group()
    spin.position.y = 0.85
    body.add(spin)
    const base = ELEMENT_COLOR[elemOf(f)] ?? 0x999999
    const color = f.bot ? new THREE.Color(base).multiplyScalar(0.6).getHex() : base
    const ch = buildHero(f.hero)
    ch.root.position.y = -0.85
    spin.add(ch.root)
    root.add(body)
    this.group.add(root)
    const v: View = { hero: f.hero, anim: new Animator(ch), form: null, element: f.element, color, root, body, spin, flip: 0, flipDir: 1, wall: 0, wq: new THREE.Quaternion(), rise: f.rise, step: 0, jolt: 0, jx: 0, jz: 0, jt: 9, press: 0, squash: 0, dead: false, turn: 0, turnT: 0, kip: 0, ko: false, out: 0, outAt: 0, gone: 0, size: 1, heroScale: ch.heroScale ?? 1 }
    // a finished anime model replaces the code-built body and its animator
    const url = ACTORS[f.hero]
    if (url) {
      spin.remove(ch.root)
      const holder = new THREE.Group()
      holder.position.y = -0.85
      spin.add(holder)
      const actor = new Actor(url, holder)
      v.anim = actor
      v.form = FormLook.make(f.hero, actor)
      return v
    }
    // per-hero .glb model: the generic body shows first, the model replaces it when loaded
    if (heroDef(f.hero).model?.glb) {
      void import('./char/model').then(m => m.loadHeroModel(f.hero)).then(mc => {
        if (!mc || !v.root.parent) return // failed (already warned) or the view is gone
        spin.remove(ch.root)
        mc.root.position.y = -0.85
        spin.add(mc.root)
        v.anim = new Animator(mc)
        v.heroScale = mc.heroScale ?? 1
      }).catch(e => console.warn('[brawlkai] hero model loader failed', e))
    }
    return v
  }

  onEvents(events: readonly SimEvent[]): void {
    this.fx.onEvents(events)
    for (const e of events) {
      const v = this.views[e.f]
      if (!v) continue
      if ((e.kind === 'hitfx' || e.kind === 'rush_hit') && (e.src ?? -1) >= 0) {
        const s = this.views[e.src!]
        const a = Math.min(1, 0.3 + e.a / 20)
        if (s && s !== v) {
          const x = v.root.position.x - s.root.position.x, z = v.root.position.z - s.root.position.z, l = Math.hypot(x, z)
          if (l > 0.05 && l < 6) {
            v.jx = s.jx = x / l
            v.jz = s.jz = z / l
            v.jolt = a
            v.press = 0
            s.press = a
            s.jolt = 0
            v.jt = s.jt = 0
          }
        }
      } else if (e.kind === 'splat' || e.kind === 'through' || e.kind === 'groundbounce') {
        v.jolt = Math.min(1, 0.4 + e.a / 40)
        v.jx = v.jz = 0
        v.jt = 0
      }
      const [sq, st] = [juiceSpec.squash_land, juiceSpec.stretch_jump]
      if (e.kind === 'land' || e.kind === 'pound' || e.kind === 'roll') v.squash = Math.min(1, 0.4 + e.a * 0.08) * (sq[0]! - 1) * 2.5
      if (e.kind === 'jump' || e.kind === 'jump2' || e.kind === 'wallkick' || e.kind === 'slidejump' || e.kind === 'leap') v.squash = -(st[1]! - 1) * 2
      if (e.kind === 'sideflip') {
        v.flip = 0.001
        v.flipDir = e.a
      }
    }
  }

  update(world: World, prev: readonly Prev[], alpha: number, dt: number, camQ?: THREE.Quaternion, eye?: THREE.Vector3): void {
    if (camQ) this.hub.view.set(0, 0, -1).applyQuaternion(camQ)
    if (eye) this.hub.eye.copy(eye)
    this.hub.begin(dt)
    this.hub.alpha = alpha
    for (let i = 0; i < world.fighters.length; i++) {
      const f = world.fighters[i]!
      let v = this.views[i] ?? (this.views[i] = this.make(f))
      if (v.hero !== f.hero || v.element !== f.element) {
        this.group.remove(v.root)
        v = this.views[i] = this.make(f)
      }
      const p = prev[i] ?? { x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing }
      v.root.position.set(p.x + (f.pos.x - p.x) * alpha, p.y + (f.pos.y - p.y) * alpha, p.z + (f.pos.z - p.z) * alpha)
      v.step = Math.max(-0.5, Math.min(0.5, v.step - (f.rise - v.rise))) * Math.exp(-dt * 13)
      v.rise = f.rise
      if (!f.grounded) v.step *= Math.exp(-dt * 10)
      v.root.position.y += v.step
      // a step-up puts the sim body a little ahead: show it where a steady walk would be
      const ah = (p.ahead ?? f.ahead) + (f.ahead - (p.ahead ?? f.ahead)) * alpha
      const hv = Math.hypot(f.vel.x, f.vel.z)
      if (ah > 0.001 && hv > 0.5) {
        v.root.position.x -= (f.vel.x / hv) * ah
        v.root.position.z -= (f.vel.z / hv) * ah
      }
      if (v.jolt > 0 || v.press > 0) {
        // the frozen frames: the one who is hit is driven back and shivers on the line of the blow, the other one leans in
        v.jt += dt
        const stop = f.hitstop > 0
        const back = 1 - Math.exp(-v.jt * 60)
        const left = stop ? Math.min(1, f.hitstop / 6) : 0
        const buzz = Math.sin(v.jt * 128) * 0.055 * v.jolt * left
        const o = (0.17 * v.jolt + 0.09 * v.press) * back + buzz
        v.root.position.x += v.jx * o - v.jz * buzz * 0.35
        v.root.position.z += v.jz * o + v.jx * buzz * 0.35
        if (v.jx === 0 && v.jz === 0) v.root.position.y += buzz * 0.6
        if (!stop) {
          v.jolt *= Math.exp(-dt * 11)
          v.press *= Math.exp(-dt * 9)
          if (v.jolt < 0.01) v.jolt = 0
          if (v.press < 0.01) v.press = 0
        }
      }
      let df = f.facing - p.facing
      if (df > Math.PI) df -= Math.PI * 2
      if (df < -Math.PI) df += Math.PI * 2
      v.root.rotation.set(0, p.facing + df * alpha, 0) // all three: a wall run leaves a tilt in x and z
      // wall walk: the wall is the floor. The body stands on the wall: up = wall normal, forward = move direction in the plane.
      const onWall = f.state === 'wallrun'
      v.wall += ((onWall ? 1 : 0) - v.wall) * (1 - Math.exp(-dt * 10))
      if (v.wall < 0.004) v.wall = 0
      if (v.wall > 0) {
        const k = ease3(v.wall)
        // feet on the wall surface: the capsule centre is one radius off the wall
        v.root.position.x -= f.wnx * 0.35 * k
        v.root.position.y += (0.9 - f.wny * 0.35) * k
        v.root.position.z -= f.wnz * 0.35 * k
        if (onWall) {
          this.wn.set(f.wnx, f.wny, f.wnz)
          this.wz.set(-f.wfx, -f.wfy, -f.wfz)
          this.wx.crossVectors(this.wn, this.wz)
          this.m.makeBasis(this.wx, this.wn, this.wz)
          v.wq.setFromRotationMatrix(this.m)
        }
        this.q.setFromEuler(this.e.set(0, v.root.rotation.y, 0))
        v.root.quaternion.copy(this.q).slerp(v.wq, ease3(v.wall))
      }
      // squash (+) / stretch (-), volume kept
      v.root.visible = f.act !== ACT.DEAD || (f.corpse > 0 && v.gone < 1) || (f.born === 1 && v.gone < 1) || (f.clone > 0 && v.anim.state === 'ko' && v.anim.machine.t < 2.2)
      this.limp(world, f, v, dt)
      this.spirit(world, f, v, dt)
      v.anim.still = this.entrance !== null
      v.anim.enter = this.entrance?.id === f.id ? this.entrance.t : -1
      if (this.entrance) {
        const g = groundProbe(world.geo, { x: f.pos.x, y: f.pos.y + 0.5, z: f.pos.z }, ctrlParams(world.profiles[f.hero]!), 1)?.y
        if (g !== undefined) v.root.position.y = g
      }
      if (v.turn !== 0) {
        // he stands up the way he lies, and turns to the fight when he is on his feet
        const free = f.act !== ACT.NONE && f.act !== ACT.STAGGER ? 4 : 1
        v.turnT = v.dead ? 0 : v.turnT + dt * free
        const k = 1 - ease3(Math.max(0, Math.min(1, (v.turnT - 0.36) / 0.42)))
        if (k <= 0) v.turn = 0
        else v.root.rotateY(v.turn * k)
      }
      if (!v.anim.groundAt) {
        const prof = world.profiles[f.hero]!
        v.anim.groundAt = (x, z) => v.wall > 0 ? v.root.position.y : groundProbe(world.geo, { x, y: v.root.position.y + 0.9, z }, ctrlParams(prof), 1.8)?.y ?? v.root.position.y
      }
      // a key brings him up from the floor: he kicks himself up. As soon as he runs, jumps or hits, that goes first
      if (v.kip > 0) v.kip = f.act !== ACT.NONE || !f.grounded || Math.hypot(f.vel.x, f.vel.z) > 5 ? 0 : v.kip - dt
      const kip = v.kip > 0
      v.anim.setForce(world.winner >= 0 && f.team === world.winner && f.act !== ACT.DEAD ? 'victory' : f.act === ACT.DEAD && f.corpse > 0 && !v.dead && f.hitstop > 0 ? 'knock_fly' : f.crit === RISE || kip ? 'getup' : f.born === 1 ? 'pound_start' : null)
      if (this.clips) v.anim.update(f, this.clips, dt)
      v.form?.update(f, dt)
      this.hideHead(v, f.id === this.headless)
      // forms and giant avatars grow over some frames
      v.size += (bodyScale(f) - v.size) * (1 - Math.exp(-dt * 6))
      v.root.scale.setScalar(v.size * v.heroScale)
      // lean back when staggered, forward on a swing
      v.spin.rotation.x += 0
      v.body.rotation.x = 0
      v.squash *= Math.exp(-dt * 12)
      const sy = 1 - v.squash * 0.5
      const sxz = 1 / Math.sqrt(Math.max(0.3, sy))
      // the blow folds him along its own line and lets go
      const c = v.jolt * Math.exp(-Math.max(0, v.jt - 0.05) * 15)
      v.body.scale.set(sxz * (1 + 0.07 * c), sy * (1 + 0.05 * c), sxz * (1 - 0.2 * c))
      v.spin.rotation.x = 0
      if (v.flip > 0) {
        v.flip = f.grounded ? 0 : Math.min(1, v.flip + dt / 0.45)
        if (v.flip >= 1) v.flip = 0
      }
      v.spin.rotation.z = v.flip > 0 ? v.flipDir * (1 - (1 - v.flip) * (1 - v.flip)) * Math.PI * 2 : 0
    }
    this.fx.update(world, dt, i => {
      const v = this.views[i]
      if (!v) return null
      const p = this.pt
      p.x = v.root.position.x
      p.y = v.root.position.y
      p.z = v.root.position.z
      p.scale = v.root.scale.y
      p.visible = v.root.visible
      // his heart: a little to the left, in the chest of the drawn body
      const b = v.anim.bone(v.anim instanceof Actor ? 'spine_03' : 'chest')
      if (b) {
        b.updateWorldMatrix(true, false)
        p.chest.setFromMatrixPosition(b.matrixWorld)
        p.chest.y += 0.05 * p.scale
      } else p.chest.set(p.x, p.y + 1.25 * p.scale, p.z)
      return p
    })
    // LivingView.update adds its own effects and then closes the frame (hub.end)
  }

  /** Tons reach the ground: a wave of dust rolls out, stones jump, and everybody near bends his knees. k: 0..1 */
  shockwave(world: World, x: number, y: number, z: number, k: number): void {
    this.fx.shockwave(x, y, z, k)
    world.fighters.forEach((f, i) => {
      const d = Math.hypot(f.pos.x - x, f.pos.z - z), v = this.views[i]
      if (!v || !f.grounded || d > 34 || f.act === ACT.DEAD) return
      ;(v.anim as Partial<Actor>).knee?.((2.2 + 3.2 * k) * (1 - d / 40))
    })
  }

  /** Drawn body size of a fighter (forms and giants grow). */
  /** the fighter whose eyes the camera looks through: his head is not drawn. -1: nobody */
  headless = -1
  /** headless has changed after the update: every head as it must be in this frame */
  heads(): void {
    this.views.forEach((v, i) => this.hideHead(v, i === this.headless))
  }
  /** before a fight: who shows himself, seconds (entrance.ts) */
  entrance: { id: number; t: number } | null = null
  /** the element of a fighter bursts out for a show */
  flourish(id: number): void {
    const v = this.views[id]
    if (v) this.fx.flourish(v.hero, v.root.position, v.root.rotation.y, v.anim.bone)
  }

  private headBone(v: View): THREE.Object3D | undefined {
    return v.anim.bone(v.anim instanceof Actor ? 'Head' : 'head')
  }

  /** a fighter shouts (the name of the recording), or stops: null (sound) */
  onCry: ((id: number, line: string | null) => void) | null = null
  /** Fighter i is afraid now: what goes on in his head. */
  fearOf(i: number): Panic | null {
    const r = this.views[i]?.anim.rag
    return r?.on ? r.will : null
  }
  /** World places of his two hands, the middle of them. */
  handsOf(i: number, out: THREE.Vector3): THREE.Vector3 | null {
    const r = this.views[i]?.anim.rag
    return r?.on ? out.copy(r.p[8]!).add(r.p[9]!).multiplyScalar(0.5) : null
  }

  /** The lens is here, in the head of fighter i: his ragdoll keeps arms and legs away from it. */
  lensAt(i: number, eye: THREE.Vector3): void {
    const r = this.views[i]?.anim.rag
    if (r?.on) (r.lens ??= new THREE.Vector3()).subVectors(eye, r.neck)
  }

  /** World place of the breastbone. False: the model is not there yet. */
  chestOf(i: number, out: THREE.Vector3): boolean {
    const v = this.views[i], b = v && v.anim.bone(v.anim instanceof Actor ? 'spine_03' : 'chest')
    if (!b) return false
    b.updateWorldMatrix(true, false)
    out.setFromMatrixPosition(b.matrixWorld)
    return true
  }

  /** World matrix of the head joint. False: the model is not there yet. */
  headOf(i: number, out: THREE.Matrix4): boolean {
    const b = this.views[i] && this.headBone(this.views[i]!)
    if (!b) return false
    b.updateWorldMatrix(true, false)
    out.copy(b.matrixWorld)
    return true
  }

  /** Hair and face hang on the head joint: they shrink into it. The parts of a power-up form (crowns) go too. */
  private hideHead(v: View, hide: boolean): void {
    const b = this.headBone(v)
    if (b && hide === b.scale.x > 0.5) b.scale.setScalar(hide ? 0.001 : 1)
    if (v.form) v.form.shownTo(!hide && v.gone < 0.3)
  }

  sizeOf(i: number): number {
    return this.views[i]?.size ?? 1
  }

  /** Every effect system draws one hidden instance before the first frame, so nothing extra is needed here. */
  warmObjects(): THREE.Object3D[] {
    return []
  }

  /** 0..1: how hard the picture should flash this frame (feed it to Post.punch). */
  get punch(): number {
    return this.hub.punch
  }
}
