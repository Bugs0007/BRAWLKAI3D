// A real ragdoll for a knocked-out fighter: 16 points joined by rods (Verlet). The sim decides where the body flies
// (walls, bounces, sliding); here the hips and the chest follow that, and head, arms and legs are thrown about by it, hit the
// floor and come to rest. Render only. The result is the world rotation of the main bones and the place of the pelvis,
// so it works for every skeleton of the game (all have the same bone names).
import * as THREE from 'three/webgpu'

const JOINTS = ['pelvis', 'spine_03', 'neck_01', 'tip', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'] as const
const [PEL, CHE, NEC, TIP, SHL, SHR, ELL, ELR, HAL, HAR, HIL, HIR, KNL, KNR, FOL, FOR] = JOINTS.map((_, i) => i) as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number]
const N = JOINTS.length
/** distance of each point from the floor when it lies there, metres at scale 1 */
const RAD = [0.12, 0.13, 0.09, 0.1, 0.09, 0.09, 0.06, 0.06, 0.05, 0.05, 0.11, 0.11, 0.07, 0.07, 0.06, 0.06]
/** a, b, stiffness */
const RODS: [number, number, number][] = [
  // hips and chest are hard, the waist between them bends a little
  [PEL, HIL, 1], [PEL, HIR, 1], [HIL, HIR, 1], [CHE, NEC, 1], [CHE, SHL, 1], [CHE, SHR, 1], [NEC, SHL, 1], [NEC, SHR, 1], [SHL, SHR, 1],
  [PEL, CHE, 1], [CHE, HIL, 0.35], [CHE, HIR, 0.35], [SHL, HIL, 0.06], [SHR, HIR, 0.06],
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
const DOWN = new THREE.Vector3(0, -1, 0)

export class Ragdoll {
  on = false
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
  private readonly dirs = new Map<string, THREE.Vector3>()
  private readonly frame = { pel: new THREE.Quaternion(), che: new THREE.Quaternion(), pel0: new THREE.Quaternion(), che0: new THREE.Quaternion() }

  get pelvis(): THREE.Vector3 {
    return this.p[PEL]!
  }

  stop(rise = false): void {
    this.on = false
    this.rise = rise ? 1 : 0
  }

  /** bone: the joints as they are drawn now. False: the model is not there yet. */
  start(bone: (name: string) => THREE.Object3D | undefined, b: RagBody, size: number): boolean {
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
    // the blow: the whole body moves, and the head side moves more than the feet, so he turns over
    const v = Math.hypot(b.vx, b.vz)
    const w = Math.min(11, 2.5 + v * 0.3)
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
    if (!this.on || dt <= 0) return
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

  /** Knees bend to the front, elbows to the back. */
  private hinges(): void {
    const p = this.p
    const bend = (l: number, r: number, from: number, to: number, list: readonly (readonly [number, number, number])[], sign: number): void => {
      const x = t0.subVectors(p[r]!, p[l]!), y = t1.subVectors(p[to]!, p[from]!)
      const f = t2.crossVectors(y, x).normalize().multiplyScalar(sign) // forward is -z: up x right
      for (const [a, m, c] of list) {
        const d = (p[m]!.x - (p[a]!.x + p[c]!.x) / 2) * f.x + (p[m]!.y - (p[a]!.y + p[c]!.y) / 2) * f.y + (p[m]!.z - (p[a]!.z + p[c]!.z) / 2) * f.z
        if (d >= 0) continue
        p[m]!.addScaledVector(f, -d * 0.5)
        p[a]!.addScaledVector(f, d * 0.12)
        p[c]!.addScaledVector(f, d * 0.25)
      }
    }
    bend(HIL, HIR, PEL, CHE, KNEES, 1)
    bend(SHL, SHR, CHE, NEC, ELBOWS, -1)
  }

  private turnBones(): void {
    const F = this.frame, p = this.p
    this.torso(q0, HIL, HIR, PEL, CHE)
    const pel = this.rot.get('pelvis')!.copy(q0).multiply(F.pel0)
    this.torso(q0, SHL, SHR, CHE, NEC)
    const che = this.rot.get('spine_03')!.copy(q0).multiply(F.che0)
    this.rot.get('spine_01')!.copy(pel).slerp(che, 0.34)
    this.rot.get('spine_02')!.copy(pel).slerp(che, 0.67)
    for (const [name, a, c] of LIMBS) {
      const d = t0.subVectors(p[c]!, p[a]!).normalize(), was = this.dirs.get(name)!
      this.rot.get(name)!.premultiply(q0.setFromUnitVectors(was, d)).normalize()
      was.copy(d)
    }
  }
}
const KNEES = [[HIL, KNL, FOL], [HIR, KNR, FOR]] as const
const ELBOWS = [[SHL, ELL, HAL], [SHR, ELR, HAR]] as const
