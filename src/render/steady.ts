// The stabilizer: the last stage of the film camera (watch mode, replays, videos). The shots, the travel between them, first person
// and the keeper each say where the lens should be, and each of them may jump: a fighter stops dead in a hit, a wall comes between,
// somebody is thrown away. A real camera has weight. Here the lens is a heavy body on a spring and its head turns on another; both
// know the speed of the fight, so the picture follows without a delay and without a jerk. Only a cut goes through at once.
import * as THREE from 'three/webgpu'

const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
/** a jump of the goal in one frame that is no movement, metres */
const JUMP = 2.5
/** farther than this in one frame: another place, a cut */
const ELSEWHERE = 30

/** hit: a blow, 0..1; rumble: a house comes down, 0..1; kick: the lens jumps in, 0..1; push: metres that a blow shoves the lens */
export type Hand = { hit: number; rumble: number; kick: number; push?: THREE.Vector3 }

/**
 * The weight of a blow. A shake says "something happened", a shove says where it went: the lens is pushed once the way the fist
 * goes, and comes back. One soft swing, no shiver.
 */
export class Recoil {
  readonly x = new THREE.Vector3()
  private readonly v = new THREE.Vector3()
  /** dir: the way of the blow. amount: metres at the far point. */
  add(dir: THREE.Vector3, amount: number): void {
    // blows that follow fast do not add up to an earthquake
    const now = this.x.length() + this.v.length() / 26, go = Math.max(0, Math.min(amount, 0.5) - now * 0.7)
    this.v.addScaledVector(dir, go * 27)
  }
  update(dt: number): void {
    for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      this.v.addScaledVector(this.x, -230 * h).multiplyScalar(1 - 17 * h)
      this.x.addScaledVector(this.v, h)
    }
  }
}
const STILL: Hand = { hit: 0, rumble: 0, kick: 0 }

/** A heavy point that goes after a goal. */
class Body {
  readonly p = new THREE.Vector3()
  readonly v = new THREE.Vector3()
  /** the goal: its last place and its steady speed */
  private readonly g = new THREE.Vector3()
  private readonly gv = new THREE.Vector3()
  private readonly ga = new THREE.Vector3()
  private readonly d = new THREE.Vector3()

  set(p: THREE.Vector3): void {
    this.p.copy(p)
    this.g.copy(p)
    this.v.set(0, 0, 0)
    this.gv.set(0, 0, 0)
    this.ga.set(0, 0, 0)
  }
  /** w: stiffness, 1/s. calm: seconds in which the speed of the goal is learned. */
  to(goal: THREE.Vector3, w: number, calm: number, dt: number): void {
    const d = this.d.copy(goal).sub(this.g)
    this.g.copy(goal)
    if (d.length() < JUMP) {
      // two low passes in a row: the speed itself has no corners
      const k = 1 - Math.exp(-dt / calm)
      this.ga.addScaledVector(d.divideScalar(dt).sub(this.ga), k)
      this.gv.addScaledVector(d.copy(this.ga).sub(this.gv), k)
    }
    for (let left = dt; left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240), v = this.v, p = this.p, u = this.gv
      v.x += (w * w * (goal.x - u.x * (left - h) - p.x) + 2 * w * (u.x - v.x)) * h
      v.y += (w * w * (goal.y - u.y * (left - h) - p.y) + 2 * w * (u.y - v.y)) * h
      v.z += (w * w * (goal.z - u.z * (left - h) - p.z) + 2 * w * (u.z - v.z)) * h
      p.addScaledVector(v, h)
    }
  }
}

/** An angle on a spring, with the same knowledge of the speed of its goal and a top speed. */
class Turn {
  x = 0
  v = 0
  private g = 0
  private gv = 0
  private ga = 0
  set(x: number): void {
    this.x = this.g = x
    this.v = this.gv = this.ga = 0
  }
  to(goal: number, w: number, calm: number, top: number, dt: number): void {
    const d = wrap(goal - this.g)
    this.g = goal
    const k = 1 - Math.exp(-dt / calm), jump = Math.abs(d) > 0.2
    this.ga += ((jump ? 0 : Math.max(-top, Math.min(top, d / dt))) - this.ga) * k
    this.gv += (this.ga - this.gv) * k
    for (let left = dt; left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      // a far goal pulls no harder than a near one: a long turn begins softly
      const e = Math.max(-0.9, Math.min(0.9, wrap(goal - this.gv * (left - h) - this.x)))
      this.v += (w * w * e + 2 * w * (this.gv - this.v)) * h
      this.v = Math.max(-top, Math.min(top, this.v))
      this.x = wrap(this.x + this.v * h)
    }
  }
}
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

/** One number on a spring. */
class Num {
  x = 0
  private v = 0
  set(x: number): void {
    this.x = x
    this.v = 0
  }
  to(g: number, w: number, dt: number): void {
    for (let left = dt; left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240)
      this.v += (w * w * (g - this.x) - 2 * w * this.v) * h
      this.x += this.v * h
    }
  }
}

export class Steady {
  private on = false
  private t = 0
  private readonly lens = new Body()
  private readonly yaw = new Turn()
  private readonly pitch = new Turn()
  private readonly fov = new Num()
  private readonly roll = new Num()
  private readonly far = new Num()
  private readonly hurry = new Num()
  private readonly who = new Body()
  /** 0..1: first person. The eyes of a fighter cannot hang far behind his head */
  private readonly eyes = new Num()
  private readonly f = new THREE.Vector3()
  private readonly u = new THREE.Vector3()
  private readonly a = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()
  private readonly o = new THREE.Euler()
  private readonly o3 = new THREE.Vector3()
  /** this frame was a cut */
  cut = false
  /** the calm picture: its head turns slowly, even when somebody flies past */
  calm = false
  private readonly slowly = new Num()

  /** The next picture is a cut. */
  reset(): void {
    this.on = false
  }

  /**
   * cam: the picture that the shots want; it becomes the steady one. subject: what should stay in the frame. eyes: seen through the
   * eyes of a fighter. dt: real seconds.
   */
  apply(cam: THREE.PerspectiveCamera, subject: THREE.Vector3, eyes: boolean, dt: number, floor: (x: number, z: number) => number, hand: Hand = STILL): void {
    cam.getWorldDirection(this.f)
    this.u.set(0, 1, 0).applyQuaternion(cam.quaternion)
    const side = this.a.crossVectors(this.f, UP).normalize()
    const roll = Math.atan2(-this.u.dot(side), this.u.dot(side.cross(this.f)))
    const depth = Math.max(3, Math.min(18, this.a.copy(subject).sub(cam.position).dot(this.f)))
    if (this.on && dt < 0.4) this.far.to(depth, 5, dt)
    else this.far.set(depth)
    const goal = this.a.copy(cam.position).addScaledVector(this.f, this.far.x)
    if (!this.on || dt >= 0.4 || this.lens.p.distanceTo(cam.position) > ELSEWHERE) {
      this.on = true
      this.cut = true
      this.lens.set(cam.position)
      this.yaw.set(Math.atan2(-this.f.x, -this.f.z))
      this.pitch.set(Math.asin(Math.max(-1, Math.min(1, this.f.y))))
      this.fov.set(cam.fov)
      this.hurry.set(0)
      this.who.set(subject)
      this.roll.set(roll)
      this.eyes.set(eyes ? 1 : 0)
      return
    }
    this.cut = false
    if (dt <= 0) dt = 1e-4
    this.eyes.to(eyes ? 1 : 0, 6, dt)
    const e = Math.max(0, Math.min(1, this.eyes.x))
    this.lens.to(cam.position, 6.5 + 17 * e * e, 0.16 - 0.1 * e, dt)
    // the head: from where the lens is now to the point that the shot looks at
    const way = this.u.copy(goal).sub(this.lens.p), near = way.length()
    if (near < 2.5) way.lerp(this.f, 1 - near / 2.5)
    way.normalize()
    const flat = Math.hypot(way.x, way.z)
    let y = flat < 0.12 ? this.yaw.x : Math.atan2(-way.x, -way.z), p = Math.asin(Math.max(-1, Math.min(1, way.y)))
    // the one who counts stays in the inner part of the frame, whatever the shot says
    const to = this.o3.copy(subject).sub(this.lens.p), sf = Math.hypot(to.x, to.z)
    let edge = 0
    if (sf > 0.6) {
      const tv = Math.tan((this.fov.x * Math.PI) / 360), ly = Math.atan(tv * cam.aspect * 0.5), lp = Math.atan(tv * 0.45)
      const sy = Math.atan2(-to.x, -to.z), sp = Math.atan2(to.y, sf), dy = wrap(y - sy), dp = p - sp
      // near the edge of the frame now: the head of the tripod turns faster
      edge = Math.max(0, Math.min(1, (Math.max(Math.abs(wrap(sy - this.yaw.x)) / ly, Math.abs(sp - this.pitch.x) / lp) - 0.9) / 0.9))
      y = sy + Math.max(-ly, Math.min(ly, dy))
      p = sp + Math.max(-lp, Math.min(lp, dp))
    }
    // it begins and ends softly
    this.hurry.to(edge, 9, dt)
    this.slowly.to(this.calm ? 1 : 0, 3, dt)
    edge = Math.max(0, Math.min(1, this.hurry.x))
    const wt = 8 + 9 * edge + 5 * e, top = (2.6 + 6.5 * edge) * (1 - 0.35 * Math.max(0, Math.min(1, this.slowly.x))) + 2 * e
    this.yaw.to(y, wt, 0.09 - 0.04 * Math.max(e, edge), top, dt)
    this.pitch.to(Math.max(-1.35, Math.min(1.35, p)), wt, 0.09 - 0.04 * Math.max(e, edge), top, dt)
    // fast things need room: a wider lens while somebody flies
    this.who.to(subject, 12, 0.12, dt)
    const quick = eyes ? 0 : Math.max(0, Math.min(1, (this.who.v.length() - 9) / 22))
    this.fov.to(cam.fov + 17 * quick, 5, dt)
    this.roll.to(roll, 7, dt)
    // --- the picture
    cam.position.copy(this.lens.p)
    const low = floor(cam.position.x, cam.position.z) + 0.25
    if (cam.position.y < low && cam.position.y > low - 5) this.lens.p.y = cam.position.y = low
    cam.quaternion.setFromEuler(this.o.set(this.pitch.x, this.yaw.x, 0, 'YXZ'))
    cam.quaternion.multiply(this.q.setFromAxisAngle(Z, this.roll.x))
    // the hand of the man behind it: a slow drift, and the blows that he feels
    this.t += dt
    const n = (f: number, o: number): number => Math.sin(this.t * f + o) * 0.6 + Math.sin(this.t * f * 1.73 + o * 2.1) * 0.4
    const h = 0.005 * (1 - 0.6 * e), s = hand.hit, r = hand.rumble
    cam.rotateY(h * n(0.9, 1) + s * 0.03 * n(36, 2))
    cam.rotateX(h * n(1.1, 4) + s * 0.038 * n(40, 0) + r * 0.011 * n(15, 2))
    cam.rotateZ(h * 0.7 * n(0.7, 2.5) + s * 0.026 * n(31, 4) + r * 0.012 * n(9, 5))
    cam.position.y += r * 0.09 * n(18, 1)
    if (hand.push) {
      // the lens goes a little, its head goes more: the picture gets the push, the place stays
      const x = hand.push, k = 1 - e, r1 = this.a.set(1, 0, 0).applyQuaternion(cam.quaternion).dot(x) * k, u1 = this.u.set(0, 1, 0).applyQuaternion(cam.quaternion).dot(x) * k
      cam.position.addScaledVector(x, 0.5 * k)
      cam.rotateY(-0.075 * r1)
      cam.rotateX(0.075 * u1)
      cam.rotateZ(-0.05 * r1)
    }
    cam.fov = Math.max(12, this.fov.x * (1 - 0.11 * hand.kick))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
}
