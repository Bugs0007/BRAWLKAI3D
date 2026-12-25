// Third-person over-the-shoulder camera: aim from the mouse,
// wheel zoom, smooth follow, collision with the arena (sim ray, cheap), FOV kick when fast.
// The camera looks along the aim, so the crosshair is the aim. Feel is added on top:
// a soft vertical spring (jumps and stairs do not jerk the view), a small bank when you strafe
// or turn, landing dip, FOV punch and shake from big hits.
import * as THREE from 'three/webgpu'
import { cameraSpec } from '../sim/movement/tuning'

/** the camera never comes closer to the hero than this because of a wall, metres */
const CLOSEST = 2.2
/** the low hero angle: how far round, how far away, how high the orbit centre is, the least free air */
const CINE = { angle: 2.55, dist: 2.75, height: 1.1, pitch: 0.2, need: 2.6 }

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera
  distance = cameraSpec.distance
  private pivot = new THREE.Vector3()
  private hasPivot = false
  /** 0..1, squared for the picture; decays by itself */
  private trauma = 0
  private t = 0
  private dip = 0
  private dipV = 0
  private punchFov = 0
  /** 0..1: slow motion; the lens moves in */
  slow = 0
  private vy = 0
  private roll = 0
  private lastYaw: number | null = null
  private readonly kickV = new THREE.Vector3()
  private readonly kickNow = new THREE.Vector3()
  /** 0..1 from the settings: shake, shoves and FOV punches */
  feel = 0.5
  /** seconds that something has stood between the camera and the hero */
  private blocked = 0
  private readonly up = new THREE.Vector3()
  private readonly want = new THREE.Vector3()
  private readonly fwd = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly shoulder = new THREE.Vector3()
  private readonly back = new THREE.Vector3()
  private readonly focus = new THREE.Vector3()
  private fov = cameraSpec.fov
  private near = 0.08
  private dist = cameraSpec.distance
  /** Wall walk: the camera frame turns so the wall normal is "up" on screen. Identity on normal ground. */
  private frameQ = new THREE.Quaternion()
  private frameWant = new THREE.Quaternion()
  private yawOff = 0
  private m = new THREE.Matrix4()
  private qa = new THREE.Quaternion()
  private eu = new THREE.Euler(0, 0, 0, 'YXZ')

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(cameraSpec.fov, aspect, 0.08, 1500)
    this.camera.rotation.order = 'YXZ'
  }

  /** Big hit or explosion. 0.2 light, 0.5 heavy, 1 huge. */
  shake(size: number): void {
    // Bhagath, 25 Dec 2026: "the camera is shaking too much". Small hits hardly move the view now, big ones 40 % less
    const a = size * (0.35 + 0.25 * Math.min(1, size))
    // hits in a row do not add up: a new one only lifts the shake to its own size and a little more
    this.trauma = Math.min(1, Math.max(this.trauma, a) + Math.min(this.trauma, a) * 0.15)
  }

  /** Tons reach the ground: slow and deep, 0..1. */
  quake(size: number): void {
    const a = size * 0.6
    this.tremor = Math.min(1, Math.max(this.tremor, a) + Math.min(this.tremor, a) * 0.3)
  }
  private tremor = 0

  /** A blow lands: the lens goes in for a moment (degrees) and the view nods (m/s). */
  strike(deg: number, nod: number): void {
    const k = 0.35 + 0.65 * this.feel
    this.punchFov = Math.min(this.punchFov, -deg * k)
    this.dipV -= nod * k
  }

  /** A shove of the view in a world direction (hit direction), metres. */
  kick(x: number, y: number, z: number): void {
    this.kickV.set(x, y, z).multiplyScalar(this.feel)
  }

  /** Landing: the view sinks and comes back. a: fall speed in m/s. */
  land(a: number): void {
    this.dipV -= Math.min(3.2, a * 0.16)
  }

  /** Dash, blink, launch: a short wide-angle punch, degrees. */
  punch(deg: number): void {
    this.punchFov = Math.max(this.punchFov, deg * (0.35 + 0.65 * this.feel))
  }

  readonly baseFov = cameraSpec.fov

  /** A cut: the next picture starts at the new place, nothing glides over. */
  cut(): void {
    this.hasPivot = false
    this.lastYaw = null
    this.dist = this.distance
    this.dip = this.dipV = this.blocked = this.trauma = this.tremor = this.punchFov = this.roll = 0
    this.frameQ.identity()
    this.kickV.set(0, 0, 0)
    this.kickNow.set(0, 0, 0)
  }

  zoom(delta: number): void {
    this.distance = Math.min(cameraSpec.zoom_max, Math.max(cameraSpec.zoom_min, this.distance * (1 + delta * 0.001)))
  }

  /** Add a yaw offset that fades out. Use it when the yaw changes meaning (wall enter and exit), so the view does not jump. */
  addYawOffset(d: number): void {
    this.yawOff += d
  }

  /**
   * The camera of a transformation: k 0..1 turns the view from behind the hero to a low angle in front of him.
   * The app drives k from the sim ticks. side: +1 or -1, from cineSide().
   */
  cine(k: number, side: number, size = 1): void {
    this.cineK = k
    this.cineS = side
    this.cineSize = size
  }
  private cineK = 0
  private cineS = 1
  private cineSize = 1

  /** Which way to swing: the side with free air on the whole arc. 0: walls on both sides, stay behind the hero. */
  cineSide(target: THREE.Vector3, yaw: number, clear: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number): number {
    const o = new THREE.Vector3(target.x, target.y + CINE.height, target.z), d = new THREE.Vector3()
    let best = 0, room = CINE.need
    for (const s of [-1, 1]) { // left first: in the stance of the windup the face looks that way
      let free = 9
      for (const k of [0.35, 0.7, 1]) {
        const a = yaw + s * k * CINE.angle
        free = Math.min(free, clear(o, d.set(Math.sin(a), -0.05, Math.cos(a)).normalize(), CINE.dist + 0.6))
      }
      if (free > room + 0.2) {
        best = s
        room = free
      }
    }
    return best
  }

  /** The current frame turn (identity on normal ground). Render code reads it to match the sky and the body. */
  get frame(): THREE.Quaternion {
    return this.frameQ
  }

  /**
   * wall: null on normal ground; else the surface normal n and the up direction U along the wall (unit vectors).
   * The frame is X = U x n, Y = n, Z = -U: the same basis as the fighter on the wall.
   */
  update(target: THREE.Vector3, yaw: number, pitch: number, speed: number, runSpeed: number, sprintSpeed: number, dt: number, clear: (o: THREE.Vector3, d: THREE.Vector3, max: number) => number, wall: { n: THREE.Vector3; u: THREE.Vector3 } | null = null, strafe = 0): void {
    this.t += dt
    if (wall) {
      const x = new THREE.Vector3().crossVectors(wall.u, wall.n)
      this.m.makeBasis(x, wall.n, wall.u.clone().negate())
      this.frameWant.setFromRotationMatrix(this.m)
    } else this.frameWant.identity()
    this.frameQ.slerp(this.frameWant, 1 - Math.exp(-9 * dt))
    this.yawOff *= Math.exp(-9 * dt)
    yaw += this.yawOff
    this.up.set(0, 1, 0).applyQuaternion(this.frameQ)
    const want = this.want.copy(target).addScaledVector(this.up, cameraSpec.height)
    if (!this.hasPivot || want.distanceToSquared(this.pivot) > 400) {
      this.pivot.copy(want)
      this.vy = 0
      this.hasPivot = true
    }
    // sideways: tight. Up and down: a critically damped spring, so a jump moves in the frame and stairs are smooth.
    const k = 1 - Math.exp(-cameraSpec.follow_lerp * 1.5 * dt)
    this.pivot.x += (want.x - this.pivot.x) * k
    this.pivot.z += (want.z - this.pivot.z) * k
    const w = wall ? 22 : 13 + 15 * Math.min(1, Math.max(0, Math.abs(want.y - this.pivot.y) - 0.45))
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      this.vy += (w * w * (want.y - this.pivot.y) - 2 * w * this.vy) * h
      this.pivot.y += this.vy * h
      this.dipV += (-190 * this.dip - 20 * this.dipV) * h
      this.dip += this.dipV * h
    }

    // transformation: go round the hero, come closer and lower. The aim itself does not change.
    const ck = wall ? 0 : this.cineK
    const aim = yaw
    if (ck > 0) {
      yaw += this.cineS * CINE.angle * ck
      pitch += (CINE.pitch - pitch) * ck
      this.focus.copy(this.pivot)
      this.focus.y += (target.y + CINE.height * this.cineSize - this.pivot.y) * ck
    }
    const pivot = ck > 0 ? this.focus : this.pivot
    const cp = Math.cos(pitch)
    const fwd = this.fwd.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).applyQuaternion(this.frameQ)
    const right = this.right.set(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(this.frameQ)
    // the shoulder itself must not go into a wall
    const side = Math.max(0.05, Math.min(cameraSpec.shoulder_offset, clear(pivot, right, cameraSpec.shoulder_offset + 0.25) - 0.25)) * (1 - ck * 0.75)
    const shoulder = this.shoulder.copy(pivot).addScaledVector(right, side)

    // collision: keep the camera in front of walls between it and the shoulder
    const back = this.back.copy(fwd).negate()
    const fast = Math.min(1, Math.max(0, (speed - runSpeed) / Math.max(0.1, sprintSpeed - runSpeed)))
    const reach = (this.distance + fast * 0.7) * (1 - ck) + CINE.dist * (0.75 + this.cineSize * 0.25) * ck
    const free = clear(shoulder, back, reach + 0.3)
    // a wall right behind the hero: do not go closer than CLOSEST. The near plane then cuts the wall away, so the hero stays in view.
    // Not for the floor (looking up), there is nothing to see below it.
    const wallHit = shoulder.y + back.y * free > this.pivot.y - cameraSpec.height + 0.25
    const d = Math.max(wallHit ? Math.min(CLOSEST, reach) : 0.5, Math.min(reach, free - 0.3))
    // pull in fast, ease back out
    // something small that only passes between them does not move the camera; a real wall pulls it in smoothly
    this.blocked = d < this.dist - 0.05 ? this.blocked + dt : 0
    if (d >= this.dist - 0.05 || this.blocked > 0.09 || !wallHit) this.dist += (d - this.dist) * (1 - Math.exp((d < this.dist - 0.02 ? -13 : ck > 0 ? -12 : -2.6) * dt))

    this.kickV.multiplyScalar(Math.exp(-11 * dt))
    this.kickNow.lerp(this.kickV, 1 - Math.exp(-24 * dt)) // a push, not a jump
    this.camera.position.copy(shoulder).addScaledVector(back, this.dist).addScaledVector(this.up, this.dip).add(this.kickNow)

    // bank with strafe and fast turns
    const yawV = this.lastYaw === null || dt <= 0 ? 0 : Math.atan2(Math.sin(aim - this.lastYaw), Math.cos(aim - this.lastYaw)) / dt
    this.lastYaw = aim
    const wantRoll = wall ? 0 : Math.max(-0.03, Math.min(0.03, -strafe * 0.0022 + yawV * 0.003))
    this.roll += (wantRoll - this.roll) * (1 - Math.exp(-7 * dt))
    this.trauma = Math.max(0, this.trauma - dt * 1.9)
    this.tremor = Math.max(0, this.tremor - dt * 0.85)
    const q = this.tremor * this.tremor * this.feel * 2
    const sh = this.trauma * this.trauma * this.feel
    const n = (f: number, p: number): number => Math.sin(this.t * f + p) * 0.6 + Math.sin(this.t * f * 1.83 + p * 2.7) * 0.4
    this.camera.position.y += q * 0.1 * n(19, 1)
    this.camera.position.x += q * 0.05 * n(14, 3)
    this.eu.set(pitch + sh * 0.046 * n(41, 0) + q * 0.011 * n(16, 2), yaw + sh * 0.032 * n(35, 2), this.roll + sh * 0.036 * n(31, 4) + q * 0.014 * n(10, 5))
    this.camera.quaternion.copy(this.frameQ).multiply(this.qa.setFromEuler(this.eu))

    const near = wallHit && this.dist > free - 0.25 ? Math.min(this.dist - 0.8, this.dist - free + 0.2) : 0
    this.near = Math.max(0.08, near)
    this.punchFov *= Math.exp(-6 * dt)
    const fovWant = cameraSpec.fov + cameraSpec.fov_sprint_add * fast + this.punchFov - 7 * this.slow * this.feel
    this.fov += (fovWant - this.fov) * (1 - Math.exp((this.punchFov < -0.5 ? -26 : -10) * dt))
    if (Math.abs(this.camera.fov - this.fov) > 0.01 || Math.abs(this.camera.near - this.near) > 0.001) {
      this.camera.near = this.near
      this.camera.fov = this.fov
      this.camera.updateProjectionMatrix()
    }
  }
}
