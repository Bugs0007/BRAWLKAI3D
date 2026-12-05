// Third-person over-the-shoulder camera: aim from the mouse,
// wheel zoom, smooth follow, collision with the arena, FOV kick when fast.
// The camera looks exactly along the aim, so the crosshair is the aim.
import * as THREE from 'three/webgpu'
import { cameraSpec } from '../sim/movement/tuning'

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera
  distance = cameraSpec.distance
  private pivot = new THREE.Vector3()
  private hasPivot = false
  private ray = new THREE.Raycaster()
  private fov = cameraSpec.fov
  private dist = cameraSpec.distance
  /** Wall walk: the camera frame turns so the wall normal is "up" on screen. Identity on normal ground. */
  private frameQ = new THREE.Quaternion()
  private frameWant = new THREE.Quaternion()
  private yawOff = 0
  private m = new THREE.Matrix4()
  private qa = new THREE.Quaternion()
  private eu = new THREE.Euler(0, 0, 0, 'YXZ')

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(cameraSpec.fov, aspect, 0.05, 600)
    this.camera.rotation.order = 'YXZ'
  }

  zoom(delta: number): void {
    this.distance = Math.min(cameraSpec.zoom_max, Math.max(cameraSpec.zoom_min, this.distance * (1 + delta * 0.001)))
  }

  /** Add a yaw offset that fades out. Use it when the yaw changes meaning (wall enter and exit), so the view does not jump. */
  addYawOffset(d: number): void {
    this.yawOff += d
  }

  /** The current frame turn (identity on normal ground). Render code reads it to match the sky and the body. */
  get frame(): THREE.Quaternion {
    return this.frameQ
  }

  /**
   * wall: null on normal ground; else the surface normal n and the up direction U along the wall (unit vectors).
   * The frame is X = U x n, Y = n, Z = -U: the same basis as the fighter on the wall.
   */
  update(target: THREE.Vector3, yaw: number, pitch: number, speed: number, runSpeed: number, sprintSpeed: number, dt: number, collidables: THREE.Object3D[], wall: { n: THREE.Vector3; u: THREE.Vector3 } | null = null): void {
    if (wall) {
      const x = new THREE.Vector3().crossVectors(wall.u, wall.n)
      this.m.makeBasis(x, wall.n, wall.u.clone().negate())
      this.frameWant.setFromRotationMatrix(this.m)
    } else this.frameWant.identity()
    const kf = 1 - Math.exp(-9 * dt)
    this.frameQ.slerp(this.frameWant, kf)
    this.yawOff *= Math.exp(-9 * dt)
    yaw += this.yawOff
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.frameQ)
    const want = new THREE.Vector3(target.x, target.y, target.z).addScaledVector(up, cameraSpec.height)
    if (!this.hasPivot) {
      this.pivot.copy(want)
      this.hasPivot = true
    }
    const k = 1 - Math.exp(-cameraSpec.follow_lerp * dt)
    this.pivot.lerp(want, k)

    const cp = Math.cos(pitch)
    const fwd = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp).applyQuaternion(this.frameQ)
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(this.frameQ)
    const shoulder = this.pivot.clone().addScaledVector(right, cameraSpec.shoulder_offset)

    // collision: keep the camera in front of walls between it and the shoulder
    const back = fwd.clone().negate()
    let d = this.distance
    this.ray.set(shoulder, back)
    this.ray.far = this.distance + 0.3
    const hit = this.ray.intersectObjects(collidables, false)[0]
    if (hit) d = Math.max(0.4, hit.distance - 0.3)
    // pull in fast, ease back out
    this.dist = d < this.dist ? d : this.dist + (d - this.dist) * (1 - Math.exp(-4 * dt))

    this.camera.position.copy(shoulder).addScaledVector(back, this.dist)
    this.eu.set(pitch, yaw, 0)
    this.camera.quaternion.copy(this.frameQ).multiply(this.qa.setFromEuler(this.eu))

    const fast = Math.min(1, Math.max(0, (speed - runSpeed) / Math.max(0.1, sprintSpeed - runSpeed)))
    const fovWant = cameraSpec.fov + cameraSpec.fov_sprint_add * fast
    this.fov += (fovWant - this.fov) * (1 - Math.exp(-6 * dt))
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov
      this.camera.updateProjectionMatrix()
    }
  }
}
