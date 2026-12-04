// Spring-joint "limp body" for hit reactions and tumbling (render only, M5).
// Each joint is a damped spring around a relaxed pose. The body's velocity
// changes (from the sim) push the joints the other way, so a limb lags behind
// the body like a loose limb: hit from the front, the head and arms snap
// forward of the torso that moves back; hit from behind, the chest arches and
// the arms fly back. No guard pose, no free will. Joint limits keep elbows and
// knees from bending the wrong way. Reads sim velocity only; never writes.
import { fwd, out, R, roll, swing, type Layer } from './layers'
import type { BoneName } from './rig'

type Kind = 'fwd' | 'roll' | 'swing' | 'out' | 'elbow' | 'knee'
type Dof = {
  bone: BoneName
  kind: Kind
  rest: number
  lo: number
  hi: number
  gF: number // rad/s of joint speed per m/s of forward speed change
  gR: number // ... right
  gU: number // ... up
  k: number
  c: number
}
const D = (bone: BoneName, kind: Kind, rest: number, lo: number, hi: number, gF: number, gR: number, gU: number, k = 70, c = 7): Dof => ({ bone, kind, rest, lo, hi, gF, gR, gU, k, c })

const DOFS: Dof[] = [
  D('spine_01', 'fwd', 0, -0.6, 0.7, -0.55, 0, 0),
  D('spine_01', 'roll', 0, -0.5, 0.5, 0, 0.45, 0),
  D('spine_03', 'fwd', 0, -0.8, 0.8, -0.9, 0, -0.08),
  D('spine_03', 'roll', 0, -0.6, 0.6, 0, 0.6, 0),
  D('head', 'fwd', 0, -1.0, 0.9, -1.4, 0, -0.1, 55, 5),
  D('head', 'roll', 0, -0.7, 0.7, 0, 0.9, 0, 55, 5),
  D('upperarm_l', 'swing', 0.1, -1.4, 1.6, -0.9, 0, 0.12, 45, 4.5),
  D('upperarm_r', 'swing', 0.1, -1.4, 1.6, -0.9, 0, 0.12, 45, 4.5),
  D('upperarm_l', 'out', 0.35, 0.05, 1.7, 0, 0, -0.35, 45, 4.5),
  D('upperarm_r', 'out', 0.35, 0.05, 1.7, 0, 0, -0.35, 45, 4.5),
  D('lowerarm_l', 'elbow', 0.45, 0.05, 1.8, 0.1, 0, -0.25, 50, 5),
  D('lowerarm_r', 'elbow', 0.45, 0.05, 1.8, 0.1, 0, -0.25, 50, 5),
  D('thigh_l', 'swing', 0.05, -0.9, 1.3, -0.6, 0, 0.05, 60, 6),
  D('thigh_r', 'swing', 0.05, -0.9, 1.3, -0.6, 0, 0.05, 60, 6),
  D('thigh_l', 'out', 0.06, 0, 0.7, 0, 0, -0.1, 60, 6),
  D('thigh_r', 'out', 0.06, 0, 0.7, 0, 0, -0.1, 60, 6),
  D('calf_l', 'knee', 0.25, 0.02, 1.9, 0.25, 0, -0.18, 60, 6),
  D('calf_r', 'knee', 0.25, 0.02, 1.9, 0.25, 0, -0.18, 60, 6),
]

export class Floppy {
  private a = DOFS.map(d => d.rest)
  private v = DOFS.map(() => 0)
  private lastV: [number, number, number] | null = null
  private lastReactT = 999
  /** 0..1 how much of the spring pose is shown (eased by the caller) */
  w = 0

  reset(): void {
    DOFS.forEach((d, i) => {
      this.a[i] = d.rest
      this.v[i] = 0
    })
    this.lastV = null
  }

  /** Push every joint as if the body speed changed by (f, r, u) m/s in the body frame. */
  kick(f: number, r: number, u: number): void {
    const cl = (x: number): number => Math.max(-14, Math.min(14, x))
    DOFS.forEach((d, i) => {
      this.v[i] = Math.max(-18, Math.min(18, this.v[i]! + cl(d.gF * f + d.gR * r + d.gU * u)))
    })
  }

  /**
   * Advance by dt. vx, vy, vz: sim velocity (world). yaw: body facing. reactT: ticks since the last hit
   * (0 on the hit tick), reactDir 0 front, 1 right, 2 back, 3 left: the jolt of a hit that moved the body little.
   */
  update(dt: number, vx: number, vy: number, vz: number, yaw: number, reactT: number, reactDir: number): void {
    const sy = Math.sin(yaw)
    const cy = Math.cos(yaw)
    const lf = -sy * vx - cy * vz // forward
    const lr = cy * vx - sy * vz // right
    if (this.lastV) this.kick(lf - this.lastV[0], lr - this.lastV[1], vy - this.lastV[2])
    this.lastV = [lf, lr, vy]
    if (reactT === 0 && this.lastReactT !== 0) {
      // a hit from the front moves the body back (negative forward), from behind forward
      const J = 10
      if (reactDir === 0) this.kick(-J, 0, 0)
      else if (reactDir === 2) this.kick(J, 0, 0)
      else if (reactDir === 1) this.kick(0, -J, 0)
      else this.kick(0, J, 0)
    }
    this.lastReactT = reactT
    const h = Math.min(dt, 1 / 30)
    DOFS.forEach((d, i) => {
      const acc = -d.k * (this.a[i]! - d.rest) - d.c * this.v[i]!
      this.v[i] = this.v[i]! + acc * h
      let a = this.a[i]! + this.v[i]! * h
      if (a < d.lo) {
        a = d.lo
        this.v[i] = Math.max(0, this.v[i]!) * 0.3
      } else if (a > d.hi) {
        a = d.hi
        this.v[i] = Math.min(0, this.v[i]!) * 0.3
      }
      this.a[i] = a
    })
  }

  /** The pose as layers, scaled by w. */
  layers(): Layer[] {
    const w = this.w
    const res: Layer[] = []
    DOFS.forEach((d, i) => {
      const a = this.a[i]! * w
      switch (d.kind) {
        case 'fwd': res.push(fwd(d.bone, a)); break
        case 'roll': res.push(roll(d.bone, a)); break
        case 'swing': res.push(swing(d.bone, a)); break
        case 'out': res.push(out(d.bone, a)); break
        case 'elbow': res.push(swing(d.bone, a)); break
        case 'knee': res.push(R(d.bone, -a)); break
      }
    })
    return res
  }
}
