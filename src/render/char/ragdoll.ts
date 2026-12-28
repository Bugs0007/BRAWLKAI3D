// A real ragdoll for a knocked-out fighter: 16 points joined by rods (Verlet). The sim decides where the body flies
// (walls, bounces, sliding); here the hips and the chest follow that, and head, arms and legs are thrown about by it, hit the
// floor and come to rest. Render only. The result is the world rotation of the main bones and the place of the pelvis,
// so it works for every skeleton of the game (all have the same bone names).
import * as THREE from 'three/webgpu'
import type { Panic, Will } from './panic'

const JOINTS = ['pelvis', 'spine_03', 'neck_01', 'tip', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] as const
const [PEL, CHE, NEC, TIP, SHL, SHR, ELL, ELR, HAL, HAR, HIL, HIR, KNL, KNR, FOL, FOR] = JOINTS.map((_, i) => i) as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]
const N = JOINTS.length
/** distance of each point from the floor when it lies there, metres at scale 1 */
const RAD = [0.12, 0.13, 0.09, 0.1, 0.09, 0.09, 0.06, 0.06, 0.05, 0.05, 0.11, 0.11, 0.07, 0.07, 0.06, 0.06]
/** a, b, stiffness */
const RODS: [number, number, number][] = [
  // hips and chest are hard, the waist between them bends a little
  [PEL, HIL, 1], [PEL, HIR, 1], [HIL, HIR, 1], [CHE, NEC, 1], [CHE, SHL, 1], [CHE, SHR, 1], [NEC, SHL, 1], [NEC, SHR, 1], [SHL, SHR, 1],
  [PEL, CHE, 1], [CHE, HIL, 0.35], [CHE, HIR, 0.35], [SHL, HIL, 0.14], [SHR, HIR, 0.14],
  [NEC, TIP, 1],
  [SHL, ELL, 1], [ELL, HAL, 1], [SHR, ELR, 1], [ELR, HAR, 1],
  [HIL, KNL, 1], [KNL, FOL, 1], [HIR, KNR, 1], [KNR, FOR, 1],
]
/** a, b, shortest distance as a share of the straight distance over the joints in between: no folded or crossed limbs */
const APART: [number, number, number][] = [
  [SHL, HAL, 0.42], [SHR, HAR, 0.42], [HIL, FOL, 0.5], [HIR, FOR, 0.5], [CHE, TIP, 0.86], [PEL, NEC, 0.84],
  [CHE, KNL, 0.55], [CHE, KNR, 0.55], [CHE, HAL, 0.3], [CHE, HAR, 0.3], [PEL, HAL, 0.28], [PEL, HAR, 0.28], [CHE, ELL, 0.5], [CHE, ELR, 0.5],
]
const CROSS: [number, number, number][] = [[KNL, KNR, 0.15], [FOL, FOR, 0.14], [HAL, HAR, 0.12]]
const PATH: Record<string, number[]> = { [`${SHL},${HAL}`]: [SHL, ELL, HAL], [`${SHR},${HAR}`]: [SHR, ELR, HAR], [`${HIL},${FOL}`]: [HIL, KNL, FOL], [`${HIR},${FOR}`]: [HIR, KNR, FOR], [`${CHE},${TIP}`]: [CHE, NEC, TIP], [`${PEL},${NEC}`]: [PEL, CHE, NEC], [`${CHE},${KNL}`]: [CHE, HIL, KNL], [`${CHE},${KNR}`]: [CHE, HIR, KNR], [`${CHE},${HAL}`]: [CHE, SHL, ELL, HAL], [`${CHE},${HAR}`]: [CHE, SHR, ELR, HAR], [`${PEL},${HAL}`]: [CHE, SHL, ELL, HAL], [`${PEL},${HAR}`]: [CHE, SHR, ELR, HAR], [`${CHE},${ELL}`]: [CHE, SHL, ELL], [`${CHE},${ELR}`]: [CHE, SHR, ELR] }
const LIMBS: [string, number, number][] = [['upperarm_l', SHL, ELL], ['lowerarm_l', ELL, HAL], ['upperarm_r', SHR, ELR], ['lowerarm_r', ELR, HAR], ['thigh_l', HIL, KNL], ['calf_l', KNL, FOL], ['thigh_r', HIR, KNR], ['calf_r', KNR, FOR], ['head', NEC, TIP]]
const STEP = 1 / 120
const G = 20 // the game falls faster than the real world

export type RagBody = { x: number; y: number; z: number; vx: number; vy: number; vz: number; grounded: boolean }
/** Free way from o along the unit vector d, at most max metres. */
export type RagRay = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number

const t0 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), t3 = new THREE.Vector3()
const q0 = new THREE.Quaternion()
const m0 = new THREE.Matrix4()
/** metres per second: a flight is a trail from here on, and until here */
const TRAIL = { from: 15, end: 9 } as const
const wind = new THREE.Vector3()
const DOWN = new THREE.Vector3(0, -1, 0)

/** q stays within `most` radians of `at`. */
function hold(q: THREE.Quaternion, at: THREE.Quaternion, most: number): void {
  const a = q.angleTo(at)
  if (a > most) q.slerp(at, 1 - most / a)
}

export class Ragdoll {
  on = false
  /**
   * Two ways to fly. Trail: the hips and the back lead, and head, arms and legs stream behind against the wind, as in a fighting
   * anime. It ends when he gets slow or meets something, and then he rolls. Else he tumbles from the start. 0..1 = how much of it now.
   */
  trail = 0
  /** how often a fast flight is a trail (1 always, 0 never) */
  static chance = 0.6
  private trailOn = false
  /** somebody looks through his eyes: where the lens is, from the neck. Arms and legs do not come nearer than a hand to it */
  lens: THREE.Vector3 | null = null
  /** 0..1: he is awake in the flight, and his arms and legs look for a hold in the air. Only a pull on the loose limbs, no pose */
  fight = 0
  /** he is afraid: his mind moves the limbs (panic.ts). null: only the wind and `fight` */
  will: Panic | null = null
  /** how fast the trunk falls over to the front and to his right, radians per second: he feels it */
  readonly fall = { pitch: 0, roll: 0 }
  private readonly wasFz = new THREE.Vector3()
  private readonly wasFx = new THREE.Vector3()
  private sway = 0
  /** 1 when it has just ended and he gets up from the pose where he lay, 0 = no blend (he came back at another place) */
  rise = 0
  /** world rotation of the bones that the ragdoll moves */
  readonly rot = new Map<string, THREE.Quaternion>()
  /** world place of the pelvis joint */
  readonly p = Array.from({ length: N }, () => new THREE.Vector3())
  private readonly o = Array.from({ length: N }, () => new THREE.Vector3())
  private readonly floor = new Float64Array(N)
  private rods = RODS.map(() => 0)
  private apart = APART.map(() => 0)
  private size = 1
  private left = 0
  private fresh = true
  /** upper and lower length of each limb of HINGES */
  private readonly len = new Float64Array(8)
  private readonly goals = Array.from({ length: 8 }, () => new THREE.Vector3())
  private readonly dirs = new Map<string, THREE.Vector3>()
  private readonly frame = { pel: new THREE.Quaternion(), che: new THREE.Quaternion(), pel0: new THREE.Quaternion(), che0: new THREE.Quaternion() }

  get neck(): THREE.Vector3 {
    return this.p[NEC]!
  }
  get pelvis(): THREE.Vector3 {
    return this.p[PEL]!
  }

  /** How he lies: +1 on the back, -1 on the belly, and the way he faces if he stands up from there (radians, 0 = -z). */
  lies(): { side: 1 | -1; yaw: number } {
    const p = this.p
    fx.subVectors(p[SHR]!, p[SHL]!)
    fy.subVectors(p[NEC]!, p[CHE]!)
    fz.crossVectors(fx, fy) // out of the back
    const side = fz.y < 0 ? 1 : -1
    t0.subVectors(p[CHE]!, p[PEL]!).multiplyScalar(-side) // on the back the feet are ahead, on the belly the head is
    return { side, yaw: Math.atan2(-t0.x, -t0.z) }
  }

  stop(rise = false): void {
    this.on = false
    this.lens = null
    this.will = null
    this.rise = rise ? 1 : 0
  }

  /** bone: the joints as they are drawn now. False: the model is not there yet. */
  start(bone: (name: string) => THREE.Object3D | undefined, b: RagBody, size: number, chance = Ragdoll.chance): boolean {
    const head = bone('Head') ?? bone('head')
    if (!head) return false
    this.size = size
    for (let i = 0; i < N; i++) {
      if (i === TIP) continue
      const j = bone(JOINTS[i]!)
      if (!j) return false
      j.updateWorldMatrix(true, false)
      this.p[i]!.setFromMatrixPosition(j.matrixWorld)
    }
    head.updateWorldMatrix(true, false)
    // the top of the skull: up along the head bone
    this.p[TIP]!.set(0, 0.17, 0).applyQuaternion(head.getWorldQuaternion(q0)).multiplyScalar(size).add(t0.setFromMatrixPosition(head.matrixWorld))
    RODS.forEach(([a, c], k) => (this.rods[k] = this.p[a]!.distanceTo(this.p[c]!)))
    APART.forEach(([a, c, s], k) => {
      const way = PATH[`${a},${c}`]!
      let l = 0
      for (let i = 1; i < way.length; i++) l += this.p[way[i - 1]!]!.distanceTo(this.p[way[i]!]!)
      this.apart[k] = l * s
    })
    HINGES.forEach(([a, m, c], k) => {
      this.len[k * 2] = this.p[a]!.distanceTo(this.p[m]!)
      this.len[k * 2 + 1] = this.p[m]!.distanceTo(this.p[c]!)
    })
    this.fresh = true
    // the blow: the whole body moves, and the head side moves more than the feet, so he turns over
    const v = Math.hypot(b.vx, b.vz)
    // back first: only then the front is open for the arms and the legs. Not on a weak throw
    this.axes(true)
    const speed = Math.hypot(v, b.vy)
    this.trailOn = speed > TRAIL.from && (fz.x * b.vx + fz.z * b.vz) / Math.max(0.1, v) > 0.1 && Math.random() < chance
    this.trail = 0
    this.sway = Math.random() * 9
    this.will = null
    this.fall.pitch = this.fall.roll = 0
    this.wasFz.copy(fz)
    this.wasFx.copy(fx)
    const w = this.trailOn ? 1.2 : Math.min(8, 2.5 + v * 0.2)
    const ax = v > 0.1 ? b.vz / v : 1, az = v > 0.1 ? -b.vx / v : 0
    for (let i = 0; i < N; i++) {
      const r = t0.copy(this.p[i]!).sub(this.p[PEL]!)
      const loose = i >= ELL && i !== HIL && i !== HIR ? 0.75 : 1 // limbs stay behind
      t1.set(ax, (i % 2 ? 1 : -1) * 0.08, az).multiplyScalar(w).cross(r).add(t2.set(b.vx * loose, b.vy, b.vz * loose))
      this.o[i]!.copy(this.p[i]!).addScaledVector(t1, -STEP)
    }
    // rotations now, to turn from
    this.rot.clear()
    this.dirs.clear()
    for (const [name, a, c] of LIMBS) {
      const j = name === 'head' ? head : bone(name)!
      this.rot.set(name, j.getWorldQuaternion(new THREE.Quaternion()))
      this.dirs.set(name, new THREE.Vector3().subVectors(this.p[c]!, this.p[a]!).normalize())
    }
    this.torso(this.frame.pel0, HIL, HIR, PEL, CHE)
    this.torso(this.frame.che0, SHL, SHR, CHE, NEC)
    this.frame.pel0.invert().multiply(bone('pelvis')!.getWorldQuaternion(this.frame.pel))
    this.frame.che0.invert().multiply(bone('spine_03')!.getWorldQuaternion(this.frame.che))
    for (const n of ['pelvis', 'spine_01', 'spine_02', 'spine_03']) this.rot.set(n, new THREE.Quaternion())
    this.left = 0
    this.rise = 0
    this.on = true
    this.turnBones()
    return true
  }

  private torso(out: THREE.Quaternion, l: number, r: number, from: number, to: number): void {
    const x = t0.subVectors(this.p[r]!, this.p[l]!).normalize()
    const y = t1.subVectors(this.p[to]!, this.p[from]!)
    y.addScaledVector(x, -y.dot(x)).normalize()
    out.setFromRotationMatrix(m0.makeBasis(x, y, t2.crossVectors(x, y)))
  }

  /** b: the body of the sim as it is drawn now (feet). dt 0 = frozen. */
  update(b: RagBody, dt: number, ray: RagRay): void {
    if ((!this.on && this.rise <= 0) || dt <= 0) return
    const p = this.p, o = this.o, s = this.size
    // walls and floor, once per frame
    const mid = t3.copy(p[PEL]!).lerp(p[CHE]!, 0.5)
    for (let i = 0; i < N; i++) {
      const q = p[i]!
      if (i > TIP) {
        const d = t0.copy(q).sub(mid), l = d.length()
        if (l > 1e-3) {
          const free = ray(mid, d.divideScalar(l), l + 0.05)
          if (free < l) {
            q.copy(mid).addScaledVector(d, Math.max(0.05, free - 0.05))
            o[i]!.lerp(q, 0.8)
          }
        }
      }
      const up = 0.7
      let f = ray(t0.set(q.x, Math.max(q.y, mid.y - 0.2) + up, q.z), DOWN, 6)
      if (f < 0.01) f = ray(t0.setY(mid.y), DOWN, 6) // a roof just above him
      this.floor[i] = f < 0.01 || f >= 6 ? -1e9 : t0.y - f + RAD[i]! * s
    }
    this.left = Math.min(this.left + dt, 0.1)
    const steps = Math.floor(this.left / STEP)
    this.left -= steps * STEP
    for (let n = 0; n < steps; n++) this.step(b)
    if (this.will) {
      this.axes(true)
      const s = Math.min(1, dt * 12)
      this.fall.pitch += (t0.subVectors(fz, this.wasFz).dot(fy) / dt - this.fall.pitch) * s
      this.fall.roll += (-t0.subVectors(fx, this.wasFx).dot(fy) / dt - this.fall.roll) * s
      this.wasFz.copy(fz)
      this.wasFx.copy(fx)
    }
    this.turnBones()
  }

  private step(b: RagBody): void {
    const p = this.p, o = this.o
    for (let i = 0; i < N; i++) {
      const q = p[i]!, w = o[i]!
      const vx = (q.x - w.x) * 0.9985, vy = (q.y - w.y) * 0.9985, vz = (q.z - w.z) * 0.9985
      w.copy(q)
      q.x += vx
      q.y += vy - G * STEP * STEP
      q.z += vz
    }
    // follow the body of the sim: move everything, and take over its speed in the trunk (limbs whip after it)
    const cx = (p[PEL]!.x + p[CHE]!.x) / 2, cy = (p[PEL]!.y + p[CHE]!.y) / 2, cz = (p[PEL]!.z + p[CHE]!.z) / 2
    const k = b.grounded ? 0.05 : 0.14
    const dx = (b.x - cx) * k, dz = (b.z - cz) * k
    const dy = b.grounded ? 0 : (b.y + 0.95 * this.size - cy) * k
    const m = b.grounded ? 0.05 : 0.12
    for (let i = 0; i < N; i++) {
      const q = p[i]!, w = o[i]!
      q.x += dx; q.y += dy; q.z += dz
      w.x += dx; w.y += dy; w.z += dz
      if (i <= NEC || i === HIL || i === HIR || i === SHL || i === SHR) {
        // only the common speed, not the turning
        w.x += ((this.mean(0) - b.vx * STEP)) * m
        w.z += ((this.mean(2) - b.vz * STEP)) * m
        if (!b.grounded) w.y += (this.mean(1) - b.vy * STEP) * m
      }
    }
    this.muscles(b.grounded)
    this.stream(b)
    for (let it = 0; it < 7; it++) {
      for (let r = 0; r < RODS.length; r++) {
        const [a, c, st] = RODS[r]!
        this.pull(a, c, this.rods[r]!, st)
      }
      for (let r = 0; r < APART.length; r++) {
        const [a, c] = APART[r]!
        if (p[a]!.distanceToSquared(p[c]!) < this.apart[r]! ** 2) this.pull(a, c, this.apart[r]!, 0.6)
      }
      for (const [a, c, l] of CROSS) if (p[a]!.distanceToSquared(p[c]!) < (l * this.size) ** 2) this.pull(a, c, l * this.size, 0.6)
      this.hinges()
      if (this.lens) this.sight(this.lens)
      for (let i = 0; i < N; i++) {
        const q = p[i]!, f = this.floor[i]!
        if (q.y < f) q.y = f
      }
    }
    // the floor holds what lies on it
    for (let i = 0; i < N; i++) {
      const q = p[i]!, w = o[i]!
      if (q.y > this.floor[i]! + 0.004) continue
      const slide = b.grounded && Math.hypot(b.vx, b.vz) > 1 ? 0.03 : 0.12
      w.x += (q.x - w.x) * slide
      w.z += (q.z - w.z) * slide
      w.y = q.y + Math.max(-0.02, (q.y - w.y) * 0.25)
    }
  }

  private mean(axis: 0 | 2 | 1): number {
    const c = axis === 0 ? 'x' : axis === 1 ? 'y' : 'z'
    return (this.p[PEL]![c] - this.o[PEL]![c] + this.p[CHE]![c] - this.o[CHE]![c]) / 2
  }

  private pull(a: number, c: number, len: number, k: number): void {
    const A = this.p[a]!, C = this.p[c]!
    const x = C.x - A.x, y = C.y - A.y, z = C.z - A.z
    const l = Math.sqrt(x * x + y * y + z * z) || 1e-6
    const f = ((l - len) / l) * 0.5 * k
    A.x += x * f; A.y += y * f; A.z += z * f
    C.x -= x * f; C.y -= y * f; C.z -= z * f
  }

  /**
   * A body that is thrown is not a cloth doll: the muscles hold the limbs near a loose pose (arms a little out and bent, knees bent).
   * Springs in the frame of the trunk, and a damping against the turning of the trunk. So arms and legs swing, but they do not whirl.
   */
  private muscles(ground: boolean): void {
    const p = this.p, o = this.o
    const K = ground ? 0.0022 : 0.0075, D = ground ? 0.08 : 0.135
    for (let k = 0; k < HINGES.length; k++) {
      const [a, m, c, arm, s] = HINGES[k]!
      if (k % 2 === 0) this.axes(arm)
      const la = this.len[k * 2]!, lb = this.len[k * 2 + 1]!
      const L = arm ? LOOSE.arm : LOOSE.leg
      const A = p[a]!, M = t1.copy(A).addScaledVector(fx, L[0]! * s * la).addScaledVector(fy, L[1]! * la).addScaledVector(fz, L[2]! * la)
      const C = t2.copy(M).addScaledVector(fx, L[3]! * s * lb).addScaledVector(fy, L[4]! * lb).addScaledVector(fz, L[5]! * lb)
      for (const [i, goal, was] of [[m, M, this.goals[k * 2]!], [c, C, this.goals[k * 2 + 1]!]] as const) {
        const q = p[i]!, w = o[i]!
        if (this.fresh) was.copy(goal)
        // the speed of the point against the speed of the trunk at that place
        w.x += (q.x - w.x - (goal.x - was.x)) * D
        w.y += (q.y - w.y - (goal.y - was.y)) * D
        w.z += (q.z - w.z - (goal.z - was.z)) * D
        q.x += (goal.x - q.x) * K
        q.y += (goal.y - q.y) * K
        q.z += (goal.z - q.z) * K
        was.copy(goal)
      }
    }
    this.fresh = false
  }

  /** The flight against the wind: see `trail`. */
  private stream(b: RagBody): void {
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz)
    if (this.trailOn && (v < TRAIL.end || b.grounded || v < this.lastV * 0.6)) {
      // slow, or against a wall: now he rolls
      this.trailOn = false
      const l = Math.hypot(b.vx, b.vz) || 1, roll = Math.min(6, 2 + v * 0.16)
      t1.set(b.vz / l, 0, -b.vx / l).multiplyScalar(roll)
      for (let i = 0; i < N; i++) this.o[i]!.addScaledVector(t2.copy(t1).cross(t0.subVectors(this.p[i]!, this.p[PEL]!)), -STEP)
    }
    this.lastV = v
    this.trail += ((this.trailOn ? 1 : 0) - this.trail) * (this.trailOn ? 0.09 : 0.06)
    const k = this.trail
    if (k < 0.02) return
    const p = this.p, o = this.o
    this.sway += STEP
    wind.set(-b.vx, -b.vy, -b.vz).divideScalar(v || 1)
    // the trunk turns its back to the way he flies, and the turning stops
    for (const [arm, l, r, from, to] of [[true, SHL, SHR, CHE, NEC], [false, HIL, HIR, PEL, CHE]] as const) {
      this.axes(arm)
      for (const [i, j, ax] of [[l, r, fx], [from, to, fy]] as const) {
        const A = p[i]!, B = p[j]!, along = ax.dot(wind), h = A.distanceTo(B) * 0.5
        // out of the wind: this line stands across it. The shoulders hang back a little, so the back is round
        // afraid: he winds himself in the air, the shoulders one way, the hips the other
        const w = this.will, own = w ? (ax === fx ? (arm ? w.twist : -0.55 * w.twist) : arm ? w.bend : -0.5 * w.bend) : 0
        const f = (along - (arm && ax === fy ? 0.42 : ax === fy ? -0.1 : 0) - own) * h * (w ? 0.035 : 0.05) * k
        A.addScaledVector(wind, f)
        B.addScaledVector(wind, -f)
        t0.subVectors(B, A).sub(t1.subVectors(o[j]!, o[i]!)).multiplyScalar(0.03 * k) // how fast it turns
        o[j]!.add(t0)
        o[i]!.sub(t0)
      }
    }
    const D = 0.1 * k
    const go = (i: number, at: THREE.Vector3, soft = 1): void => {
      const q = p[i]!, w = o[i]!, K = 0.05 * k * soft
      const mx = this.mean(0), my = this.mean(1), mz = this.mean(2)
      w.x += (q.x - w.x - mx) * D
      w.y += (q.y - w.y - my) * D
      w.z += (q.z - w.z - mz) * D
      q.x += (at.x - q.x) * K
      q.y += (at.y - q.y) * K
      q.z += (at.z - q.z) * K
    }
    for (let n = 0; n < HINGES.length; n++) {
      const [a, m, c, arm, s] = HINGES[n]!
      if (n % 2 === 0) this.axes(arm)
      // every limb flaps in the wind in its own time
      const f1 = Math.sin(this.sway * (23 + n * 3.1) + n * 2) * 0.13, f2 = Math.sin(this.sway * (31 + n * 2.3) + n) * 0.2
      // awake: slow uneven swings on top, each limb for itself, sometimes strong, sometimes he gives up
      const w = this.fight * (0.55 + 0.45 * Math.sin(this.sway * (0.9 + n * 0.23) + n * 1.7)), t = this.sway * (arm ? 5.1 + n * 0.7 : 6.2 + n * 0.5) + n * 2.4
      const g1 = Math.sin(t + 0.8 * Math.sin(this.sway * 1.7 + n)) * w, g2 = Math.cos(t * 0.83 + n) * w
      const M = t1.copy(wind).multiplyScalar(1).addScaledVector(fx, s * (arm ? 0.34 + 0.45 * w + 0.35 * g2 : 0.16 + 0.12 * g2) + f1).addScaledVector(fy, arm ? 0.3 + f2 + 0.75 * g1 : -0.42 + f1 + 0.38 * g1).normalize().multiplyScalar(this.len[n * 2]!).add(p[a]!)
      const W = this.will?.limbs[n]
      if (W) M.copy(this.aim(t1, wind, W.upper, W, s, f1 * 0.6, arm ? 0.55 : 0.3).multiplyScalar(this.len[n * 2]!).add(p[a]!))
      go(m, M, W ? 0.6 + 2 * W.force : 1)
      if (W) {
        // what the arm throws one way, the trunk gets the other way
        o[a]!.addScaledVector(t0.subVectors(M, p[m]!), 0.004 * W.force * k)
        go(c, this.aim(t2, wind, W.lower, W, s, f2 * 0.5, 0.45).multiplyScalar(this.len[n * 2 + 1]!).add(p[m]!), 0.6 + 2 * W.force)
        continue
      }
      const C = t2.copy(wind).addScaledVector(fx, s * (0.12 - 0.3 * g2) - f1).addScaledVector(fy, arm ? 0.12 + f1 + 0.55 * g2 : -0.3 + f2 - 0.35 * g2).normalize().multiplyScalar(this.len[n * 2 + 1]!).add(p[m]!)
      go(c, C)
    }
    this.axes(true)
    go(TIP, t1.copy(wind).addScaledVector(fy, 0.5 + 0.12 * Math.sin(this.sway * 27)).normalize().multiplyScalar(p[NEC]!.distanceTo(p[TIP]!)).add(p[NEC]!))
  }
  private lastV = 0

  /** The direction that a limb wants (panic.ts) against the wind that takes it. Into out, unit vector. Needs fx, fy, fz of its trunk. */
  private aim(out: THREE.Vector3, wind: THREE.Vector3, d: readonly [number, number, number], W: Will, s: number, flap: number, hold: number): THREE.Vector3 {
    const own = W.force, world = W.world * own
    out.set(0, 0, 0).addScaledVector(fx, d[0] * s).addScaledVector(fy, d[1]).addScaledVector(fz, -d[2]).normalize().multiplyScalar(1 - world)
    out.x += W.to[0] * world
    out.y += W.to[1] * world
    out.z += W.to[2] * world
    // the wind always has a part of it
    out.multiplyScalar(own).addScaledVector(wind, 1 - own + hold * 0.6)
    return out.addScaledVector(fx, flap).addScaledVector(fy, flap * 0.7).normalize()
  }

  /** Nothing of him right before the lens: each arm and leg is pushed out of a ball around it. */
  private sight(lens: THREE.Vector3): void {
    const p = this.p, eye = t3.copy(p[NEC]!).add(lens)
    for (let n = 0; n < HINGES.length; n++) {
      const [a, m, c, arm] = HINGES[n]!
      for (const [i, j, upper] of [[a, m, true], [m, c, false]] as const) {
        const A = p[i]!, B = p[j]!, d = t0.subVectors(B, A), l2 = d.lengthSq() || 1
        let t = Math.max(0, Math.min(1, t1.subVectors(eye, A).dot(d) / l2))
        // the shoulder is always near the eyes
        if (upper) t = Math.max(arm ? 0.6 : 0.3, t)
        const away = t2.copy(A).addScaledVector(d, t).sub(eye), r = (arm ? 0.34 : this.will ? 0.54 : 0.48) * this.size, l = away.length()
        if (l >= r) continue
        if (l < 1e-3) away.set(0, -1, 0)
        else away.divideScalar(l)
        const k = (r - l) * 0.6
        B.addScaledVector(away, k * (upper ? 1 : t))
        if (!upper) A.addScaledVector(away, k * (1 - t))
      }
    }
  }

  /** fx, fy, fz = right, up and back of the chest or of the hips */
  private axes(arm: boolean): void {
    const p = this.p
    const [l, r, from, to] = arm ? [SHL, SHR, CHE, NEC] : [HIL, HIR, PEL, CHE]
    fx.subVectors(p[r]!, p[l]!).normalize()
    fy.subVectors(p[to]!, p[from]!)
    fy.addScaledVector(fx, -fy.dot(fx)).normalize()
    fz.crossVectors(fx, fy)
  }

  /**
   * Knees bend to the front, elbows to the back: seen from the hip and the shoulder as they turn with the limb, not from the
   * straight body. Thighs and upper arms do not go far behind the back.
   */
  private hinges(): void {
    const p = this.p
    for (let k = 0; k < HINGES.length; k++) {
      const [a, m, c, arm, s] = HINGES[k]!
      if (k % 2 === 0) this.axes(arm)
      const d = t0.subVectors(p[m]!, p[a]!), len = d.length() || 1
      d.divideScalar(len)
      const most = arm ? 0.72 : 0.7, back = d.dot(fz)
      if (back > most) {
        const f = (back - most) * len * 0.5
        p[m]!.addScaledVector(fz, -f)
        p[c]!.addScaledVector(fz, -f * 0.6)
        p[a]!.addScaledVector(fz, f * 0.2)
      }
      // the legs do not cross far
      const over = arm ? 0 : -d.dot(fx) * s - 0.5
      if (over > 0) {
        const f = over * len * 0.5 * s
        p[m]!.addScaledVector(fx, f)
        p[c]!.addScaledVector(fx, f * 0.6)
        p[a]!.addScaledVector(fx, -f * 0.2)
      }
      // the side where the joint points: the rest side, carried along by the shortest turn from the rest limb to this one
      if (arm) t1.copy(fx).multiplyScalar(s)
      else t1.copy(fy).negate()
      t2.copy(fz).multiplyScalar(arm ? 1 : -1).applyQuaternion(q0.setFromUnitVectors(t1, d))
      const A = p[a]!, M = p[m]!, C = p[c]!
      // a hip turns the knee less to the inside than to the outside: two borders. An elbow has one
      for (let e = arm ? 1 : 0; e < 2; e++) {
        const w = arm ? t2 : t3.copy(t2).applyAxisAngle(d, (e === 0 ? 0.77 : 0.03) * s)
        const g = (M.x - (A.x + C.x) / 2) * w.x + (M.y - (A.y + C.y) / 2) * w.y + (M.z - (A.z + C.z) / 2) * w.z
        if (g >= 0) continue
        M.addScaledVector(w, -g * 0.7)
        A.addScaledVector(w, g * 0.15)
        C.addScaledVector(w, g * 0.55)
      }
    }
  }

  private turnBones(): void {
    const F = this.frame, p = this.p
    this.torso(q0, HIL, HIR, PEL, CHE)
    const pel = this.rot.get('pelvis')!.copy(q0).multiply(F.pel0)
    this.torso(q0, SHL, SHR, CHE, NEC)
    const che = this.rot.get('spine_03')!.copy(q0).multiply(F.che0)
    hold(che, pel, WAIST)
    this.rot.get('spine_01')!.copy(pel).slerp(che, 0.34)
    this.rot.get('spine_02')!.copy(pel).slerp(che, 0.67)
    for (const [name, a, c] of LIMBS) {
      const d = t0.subVectors(p[c]!, p[a]!).normalize(), was = this.dirs.get(name)!
      this.rot.get(name)!.premultiply(q0.setFromUnitVectors(was, d)).normalize()
      was.copy(d)
    }
    hold(this.rot.get('head')!, che, NECK)
  }
}
/** root, joint, end, arm, side */
const HINGES = [[HIL, KNL, FOL, false, -1], [HIR, KNR, FOR, false, 1], [SHL, ELL, HAL, true, -1], [SHR, ELR, HAR, true, 1]] as const
/** loose directions of the upper and the lower part of a limb: to its side, up, back */
const LOOSE = { arm: [0.62, -0.62, -0.32, 0.12, -0.30, -0.92], leg: [0.17, -0.86, -0.48, 0.05, -0.86, 0.50] } as const
const fx = new THREE.Vector3(), fy = new THREE.Vector3(), fz = new THREE.Vector3()
/** the chest against the hips, the head against the chest: radians */
const WAIST = 1.25, NECK = 1.0
