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

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(cameraSpec.fov, aspect, 0.05, 600)
    this.camera.rotation.order = 'YXZ'
  }

  zoom(delta: number): void {
    this.distance = Math.min(cameraSpec.zoom_max, Math.max(cameraSpec.zoom_min, this.distance * (1 + delta * 0.001)))
  }

  update(target: THREE.Vector3, yaw: number, pitch: number, speed: number, runSpeed: number, sprintSpeed: number, dt: number, collidables: THREE.Object3D[]): void {
    const want = new THREE.Vector3(target.x, target.y + cameraSpec.height, target.z)
    if (!this.hasPivot) {
      this.pivot.copy(want)
      this.hasPivot = true
    }
    const k = 1 - Math.exp(-cameraSpec.follow_lerp * dt)
    this.pivot.lerp(want, k)

    const cp = Math.cos(pitch)
    const fwd = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp)
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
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
    this.camera.rotation.set(pitch, yaw, 0)

    const fast = Math.min(1, Math.max(0, (speed - runSpeed) / Math.max(0.1, sprintSpeed - runSpeed)))
    const fovWant = cameraSpec.fov + cameraSpec.fov_sprint_add * fast
    this.fov += (fovWant - this.fov) * (1 - Math.exp(-6 * dt))
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov
      this.camera.updateProjectionMatrix()
    }
  }
}
