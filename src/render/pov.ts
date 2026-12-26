// Watch mode through the hands of a player: the camera behind one of the two bots, as if you play him (the same rig as in a
// match), or his own eyes. A bot turns his aim at once; here a calm hand on a mouse follows it. Render only.
import * as THREE from 'three/webgpu'
import { FLY, LIE, SKY } from '../sim/combat/crit'
import { ACT, type Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import type { CameraRig } from './camera'
import type { FighterViews } from './fighters'
import { EYE } from './fx/cards'

export type PovMode = 'play' | 'eyes'
/** 'first': the player himself looks through the eyes of his hero; the mouse turns the view */
type Mode = PovMode | 'first'
type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
const FOV = 80
const BODY = 0.33
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const near = (tau: number, dt: number): number => 1 - Math.exp(-dt / tau)

export class Pov {
  yaw = 0
  pitch = -0.1
  private yawV = 0
  private pitchV = 0
  private roll = 0
  private over = 0
  /** he flies and cannot steer: tumble() has the view */
  private thrown = false
  private t = 0
  private wide = 0
  private readonly skull = new THREE.Quaternion()
  private readonly view = new THREE.Quaternion()
  private readonly axis = new THREE.Vector3()
  private who = -1
  private mode: Mode | null = null
  private readonly off = new THREE.Vector3()
  private readonly head = new THREE.Matrix4()
  private readonly eye = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly fwd = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private readonly from = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()

  constructor(private readonly rig: CameraRig, private readonly views: FighterViews) {}

  /** Another camera takes over. */
  stop(): void {
    if (this.mode === null) return
    this.mode = null
    this.views.headless = -1
    EYE.on = false
    const c = this.rig.camera
    c.near = 0.08
    c.updateProjectionMatrix()
  }

  /** The nearest living enemy. */
  private foe(w: World, f: Fighter): Fighter | null {
    let best: Fighter | null = null, bd = 1e9
    for (const o of w.fighters) {
      if (o.team === f.team || o.act === ACT.DEAD || o.clone > 0) continue
      const d = Math.hypot(o.pos.x - f.pos.x, o.pos.y - f.pos.y, o.pos.z - f.pos.z)
      if (d < bd) {
        bd = d
        best = o
      }
    }
    return best
  }

  /** Where a player would look: at the enemy; on a flight or far from him, where the way goes. */
  private aim(w: World, f: Fighter, at: THREE.Vector3, dt: number, cut: boolean, seen: (i: number, out: THREE.Vector3) => THREE.Vector3): void {
    const o = this.foe(w, f)
    let yaw = this.yaw, pitch = -0.12, rate = 5
    const hs = Math.hypot(f.vel.x, f.vel.z)
    const p = o ? seen(o.id, this.from) : null
    const dx = p ? p.x - at.x : 0, dy = p ? p.y - at.y : 0, dz = p ? p.z - at.z : 0, flat = Math.hypot(dx, dz)
    if (f.act === ACT.DEAD) rate = 0
    else if (o && flat < 30) {
      // very close he would turn wildly when they change sides: slow hand there, and no turn at all in the same place
      rate = this.mode === 'eyes' ? 4.5 + 7 * Math.min(1, flat / 4) : 2.5 + 6 * Math.min(1, flat / 5)
      if (flat > 0.5) yaw = Math.atan2(-dx, -dz)
      else rate = 0
      pitch = Math.max(-1, Math.min(0.85, Math.atan2(dy - (this.mode === 'eyes' ? 0.3 : 0.1), Math.max(1.6, flat)))) - (this.mode === 'play' ? 0.13 : 0.02)
    } else {
      yaw = hs > 3 ? Math.atan2(-f.vel.x, -f.vel.z) : f.facing
      pitch = Math.max(-0.5, Math.min(0.35, Math.atan2(f.vel.y, Math.max(4, hs)) * 0.5)) - 0.08
      rate = 3.2
    }
    if (cut) {
      this.yaw = rate > 0 ? yaw : f.facing
      this.pitch = pitch
      this.yawV = this.pitchV = 0
      return
    }
    // a damped spring with a top speed
    for (let left = Math.min(dt, 0.1); left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120)
      this.yawV += (rate * rate * wrap(yaw - this.yaw) - 2 * Math.max(rate, 3) * this.yawV) * h
      this.yawV = Math.max(-9, Math.min(9, this.yawV))
      this.pitchV += (rate * rate * (pitch - this.pitch) - 2 * Math.max(rate, 3) * this.pitchV) * h
      this.yaw = wrap(this.yaw + this.yawV * h)
      this.pitch += this.pitchV * h
    }
  }

  /** at: the drawn feet of the fighter. dt: real seconds. */
  update(mode: PovMode, w: World, id: number, at: THREE.Vector3, dt: number, clear: Clear, seen: (i: number, out: THREE.Vector3) => THREE.Vector3, floor: (x: number, z: number) => number, feel: number): void {
    const f = w.fighters[id]!
    const cut = this.mode !== mode || this.who !== id
    this.mode = mode
    this.who = id
    this.views.headless = mode === 'eyes' ? id : -1
    this.aim(w, f, at, dt, cut, seen)
    if (cut) this.rig.cut()
    const prof = w.profiles[f.hero]!.base
    const cam = this.rig.camera
    this.rig.feel = feel
    this.rig.update(at, this.yaw, this.pitch, Math.hypot(f.vel.x, f.vel.z), prof.run_speed, prof.sprint_speed, dt, clear, null, f.vel.x * Math.cos(this.yaw) - f.vel.z * Math.sin(this.yaw))
    EYE.on = mode === 'eyes'
    if (mode === 'play') {
      const p = cam.position, h = floor(p.x, p.z)
      if (p.y < h + 0.2 && p.y > h - 2) p.y = h + 0.2
      return
    }

    if (f.crit === SKY || f.crit === FLY || (f.crit === LIE && this.thrown)) this.tumble(w, f, at, dt, cut, clear, seen, floor)
    else {
      this.thrown = false
      this.look(f, at, dt, cut, clear, floor)
    }
  }

  /**
   * He is thrown and cannot do anything about it. The view is his head as the body throws it about: the horizon leans, the sky and
   * the ground go past, arms and legs are there when the wind brings them there. His will is only a pull on it: he looks for the
   * enemy, loses him, and near the end he looks over his shoulder to the place where he will crash.
   */
  private tumble(w: World, f: Fighter, at: THREE.Vector3, dt: number, cut: boolean, clear: Clear, seen: (i: number, out: THREE.Vector3) => THREE.Vector3, floor: (x: number, z: number) => number): void {
    const cam = this.rig.camera, s = this.views.sizeOf(f.id), first = cut || !this.thrown
    this.thrown = true
    this.t = first ? 0 : this.t + dt
    if (!this.views.headOf(f.id, this.head)) this.head.makeRotationY(this.yaw).setPosition(at.x, at.y + 1.5 * s, at.z)
    // --- the head of the body: the joint has no size while it is hidden, so only its axes count
    const h = this.head.elements
    M.makeBasis(X.set(h[0]!, h[1]!, h[2]!).normalize(), Y.set(h[4]!, h[5]!, h[6]!).normalize(), F.set(h[8]!, h[9]!, h[10]!).normalize())
    // a neck and two eyes take the shiver out of it, not the swing
    Q.setFromRotationMatrix(M)
    if (first) this.skull.copy(Q)
    else this.skull.slerp(Q, near(f.crit === LIE ? 0.26 : 0.24, dt))
    this.fwd.set(0, 0, -1).applyQuaternion(this.skull)
    this.up.set(0, 1, 0).applyQuaternion(this.skull)
    // --- his will
    const o = this.foe(w, f), k = f.crit === SKY && f.arc.t > 0 ? f.arc.n / f.arc.t : 0
    let will = 0
    const fear = this.views.fearOf(f.id)
    if (fear) {
      // afraid: the eyes jump. The enemy, the drop below, his own hands that hold nothing, the place where he will crash
      const d = this.dir.set(0, 0, 0), g = fear.look
      if (g === 'foe' && o) seen(o.id, d).sub(at)
      else if (g === 'hands' && this.views.handsOf(f.id, d)) d.sub(X.setFromMatrixPosition(this.head))
      else if (g === 'down') d.set(this.fwd.x, -1.1, this.fwd.z)
      else if (g === 'crash') d.set(f.vel.x, f.vel.y - 0.12 * Math.hypot(f.vel.x, f.vel.z), f.vel.z)
      if (d.lengthSq() > 1e-4) this.turnTo(d.normalize(), fear.wish)
    } else if (f.crit !== LIE) {
      const land = Math.max(0, Math.min(1, (k - 0.66) / 0.16))
      if (o) {
        seen(o.id, this.dir).sub(at)
        const far = this.dir.length()
        // a glance: he has him, he loses him
        will = Math.max(0, Math.min(1, 0.55 + 0.75 * Math.sin(this.t * 1.6 + 0.6) * Math.sin(this.t * 0.7 + 1.2))) * Math.max(0, Math.min(1, (75 - far) / 30)) * (1 - land)
        this.turnTo(this.dir.normalize(), will * 0.75)
      }
      // the crash: where he goes, a little below
      if (land > 0 && f.crit === SKY) this.turnTo(this.dir.set(f.vel.x, f.vel.y, f.vel.z).normalize(), land * 0.95)
    }
    // --- the picture: level it a little, never upside down
    const p = Math.asin(Math.max(-1, Math.min(1, this.fwd.y))), pitch = Math.max(-1.2, Math.min(1.2, p)), flat = Math.hypot(this.fwd.x, this.fwd.z)
    const yaw = flat > 0.12 ? Math.atan2(-this.fwd.x, -this.fwd.z) : this.yaw
    this.right.set(Math.cos(yaw), 0, -Math.sin(yaw))
    const lean = -Math.asin(Math.max(-1, Math.min(1, this.up.dot(this.right)))), roll = Math.max(-0.6, Math.min(0.6, lean * (fear ? 0.55 : 0.7)))
    Q.setFromEuler(E.set(pitch, yaw, roll, 'YXZ'))
    if (first) this.view.copy(Q)
    else {
      // as quick as a head that is thrown about, not quicker. Quick in the blow and in the crash, slow in the long middle
      const top = f.crit === SKY ? (fear ? 1.45 : 1.05) + 2.9 * Math.max(0, 1 - this.t / 0.5) + 1.0 * Math.max(0, (k - 0.66) / 0.34) : 2.6
      const a = this.view.angleTo(Q), go = Math.min(a * near(0.13, dt), top * dt)
      if (a > 1e-4) this.view.slerp(Q, go / a)
    }
    this.yaw = yaw
    this.pitch = pitch
    this.yawV = this.pitchV = 0
    // --- the place: in his head, a hand before the neck
    this.eye.set(h[12]!, h[13]!, h[14]!).sub(at)
    if (first) this.off.copy(this.eye)
    else this.off.lerp(this.eye, near(0.08, dt))
    this.fwd.set(0, 0, -1).applyQuaternion(this.view)
    this.eye.copy(at).add(this.off).addScaledVector(this.fwd, 0.10 * s).addScaledVector(this.up.set(0, 1, 0).applyQuaternion(this.view), 0.07 * s)
    // he breathes fast
    if (fear) this.eye.y += 0.012 * Math.sin(this.t * 17) * (1 - fear.cry)
    // the chin is on the chest: his own body would fill the picture. The lens rises over it, only as far as it must
    let shut = 0
    if (this.views.chestOf(f.id, this.dir)) {
      this.dir.sub(this.eye)
      const l = this.dir.length() || 1
      shut = Math.max(0, Math.min(1, (this.dir.dot(this.fwd) / l - 0.05) / 0.45))
    }
    this.over += (shut - this.over) * (first ? 1 : near(shut > this.over ? (f.crit === SKY ? 0.07 : 0.025) : 0.25, dt))
    this.eye.addScaledVector(this.fwd, 0.10 * this.over * s).addScaledVector(this.up, 0.46 * this.over * s)
    this.inside(at, clear, floor)
    this.views.lensAt(f.id, this.eye)
    cam.position.copy(this.eye)
    // the wind
    const n = Math.min(1, Math.hypot(f.vel.x, f.vel.y, f.vel.z) / 60) * (f.crit === LIE ? 0 : 1)
    cam.quaternion.copy(this.view).multiply(Q.setFromEuler(E.set(0.003 * n * Math.sin(this.t * 31), 0.003 * n * Math.sin(this.t * 24 + 1), 0.005 * n * Math.sin(this.t * 19 + 2), 'YXZ')))
    cam.near = 0.10
    // fear opens the eyes
    this.wide += ((fear ? 5 + 3 * fear.cry : 0) - this.wide) * near(0.12, dt)
    cam.fov = FOV + 8 * n + this.wide
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.roll = roll
    EYE.on = true
    EYE.x = this.eye.x
    EYE.y = this.eye.y
    EYE.z = this.eye.z
  }

  /** The look (fwd, up) goes towards a direction, as far as a neck can: k = 1 is all the way, at most 65 degrees. */
  private turnTo(d: THREE.Vector3, k: number): void {
    const a = this.fwd.angleTo(d)
    if (a < 1e-3 || k <= 0) return
    this.axis.crossVectors(this.fwd, d)
    if (this.axis.lengthSq() < 1e-6) return
    Q.setFromAxisAngle(this.axis.normalize(), Math.min(a * k, 1.13 * Math.min(1, k * 1.3)))
    this.fwd.applyQuaternion(Q)
    this.up.applyQuaternion(Q)
  }

  /** The eye is never inside a wall or under the floor. */
  private inside(at: THREE.Vector3, clear: Clear, floor: (x: number, z: number) => number): void {
    this.from.set(at.x, Math.max(at.y + 0.5, Math.min(this.eye.y, at.y + 1.2)), at.z)
    const l = this.dir.copy(this.eye).sub(this.from).length()
    if (l > 0.01) {
      const room = clear(this.from, this.dir.divideScalar(l), l + BODY) - BODY
      if (room < l) this.eye.copy(this.from).addScaledVector(this.dir, Math.max(0, room))
    }
    const g = floor(this.eye.x, this.eye.z)
    if (this.eye.y < g + 0.22 && this.eye.y > g - 2) this.eye.y = g + 0.22
  }

  /** First person in a match. The rig has done its frame already: its shakes, its lens and the aim stay, only the place is another. */
  first(w: World, id: number, at: THREE.Vector3, yaw: number, dt: number, clear: Clear, floor: (x: number, z: number) => number): void {
    const cut = this.mode !== 'first' || this.who !== id
    this.mode = 'first'
    this.who = id
    this.views.headless = id
    EYE.on = true
    this.yaw = yaw
    this.look(w.fighters[id]!, at, dt, cut, clear, floor)
  }

  private look(f: Fighter, at: THREE.Vector3, dt: number, cut: boolean, clear: Clear, floor: (x: number, z: number) => number): void {
    const cam = this.rig.camera, mine = this.mode === 'first', id = f.id
    // --- his eyes. The view keeps the shakes and the nods of the rig, the place comes from the head of the model
    const s = this.views.sizeOf(id)
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw)
    this.fwd.set(-sy, 0, -cy)
    this.right.set(cy, 0, -sy)
    let tilt = 0, chest = 0
    if (this.views.headOf(id, this.head)) {
      this.eye.setFromMatrixPosition(this.head).sub(at)
      this.up.setFromMatrixColumn(this.head, 1).normalize()
      // he lies or is thrown on his back: his chest is between the eyes and the enemy. Then the view goes over it
      chest = Math.max(0, Math.min(1, (0.05 - this.up.dot(this.fwd) * 0.3) / 0.22)) * Math.max(0, 1 - Math.max(0, this.up.y))
      tilt = -Math.asin(Math.max(-1, Math.min(1, this.up.dot(this.right))))
    } else this.eye.set(0, 1.5 * s, 0)
    // the head of a fighter jerks and turns over; eyes that you look through may do only a part of it
    if (cut) this.off.copy(this.eye)
    else this.off.lerp(this.eye, near(f.state === 'launched' ? 0.14 : mine ? 0.05 : 0.022, dt)) // the hand on the mouse wants a calm head
    const free = f.act === ACT.DEAD || f.state === 'launched' || f.act === ACT.STAGGER
    const most = f.act === ACT.DEAD ? 0.55 : f.state === 'launched' ? (mine ? 0.2 : 0.3) : mine ? 0.05 : 0.13
    this.roll += ((free ? Math.max(-most, Math.min(most, tilt * 0.45)) : mine ? 0 : tilt * 0.06) - this.roll) * (cut ? 1 : near(0.12, dt))
    this.over += (chest - this.over) * (cut ? 1 : near(f.state === 'launched' ? 0.22 : 0.09, dt))
    this.eye.copy(at).add(this.off).addScaledVector(this.fwd, (0.21 + 0.36 * this.over) * s)
    this.eye.y += (0.09 + 0.45 * this.over) * s
    this.inside(at, clear, floor)
    cam.position.copy(this.eye)
    cam.quaternion.multiply(this.q.setFromAxisAngle(Z, this.roll))
    // his own collar, neck and coat right before the lens are cut away; walls stay further off than that
    cam.near = 0.14
    // the rig moves its own lens on dashes and hits: the same change here, on wider eyes
    cam.fov = FOV + (cam.fov - this.rig.baseFov) * 0.8
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    EYE.x = this.eye.x
    EYE.y = this.eye.y
    EYE.z = this.eye.z
  }
}
const Z = new THREE.Vector3(0, 0, 1)
const M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), F = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler()
