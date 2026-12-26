// Watch mode through the hands of a player: the camera behind one of the two bots, as if you play him (the same rig as in a
// match), or his own eyes. A bot turns his aim at once; here a calm hand on a mouse follows it. Render only.
import * as THREE from 'three/webgpu'
import { SKY } from '../sim/combat/crit'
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
    else if (f.crit === SKY) {
      // thrown to another island: he flies backwards and sees who comes after him. As long as nobody comes, the place he was thrown from
      const c = o && flat < 95
      yaw = c ? Math.atan2(-dx, -dz) : Math.atan2(f.vel.x, f.vel.z)
      pitch = c ? Math.max(-0.8, Math.min(0.5, Math.atan2(dy, Math.max(4, flat)))) : -0.25
      rate = 4
    }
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

    this.look(f, at, dt, cut, clear, floor)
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
    // never inside a wall or under the floor
    this.from.set(at.x, Math.max(at.y + 0.5, Math.min(this.eye.y, at.y + 1.2)), at.z)
    const l = this.dir.copy(this.eye).sub(this.from).length()
    if (l > 0.01) {
      const room = clear(this.from, this.dir.divideScalar(l), l + BODY) - BODY
      if (room < l) this.eye.copy(this.from).addScaledVector(this.dir, Math.max(0, room))
    }
    const g = floor(this.eye.x, this.eye.z)
    if (this.eye.y < g + 0.22 && this.eye.y > g - 2) this.eye.y = g + 0.22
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
