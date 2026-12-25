// The film camera does not cut: it travels. The director (watch mode), the script (replays) and first person each say where the
// lens should be. When that place changes, the picture moves there on a smooth way: around the fighters, not through them, and into
// the head of a fighter when his eyes are next. It keeps its speed from one move to the next, so nothing jerks. Render only.
import * as THREE from 'three/webgpu'

type Clear = (o: THREE.Vector3, d: THREE.Vector3, max: number) => number
/** one picture, seen from the middle between the fighters: aim point (3), angle around it, height angle, log of the distance, lens, roll */
const N = 8
/** seconds of one move */
export const TRAVEL = 1.9
/** farther than this the camera would race over the map: a cut is calmer */
const FAR = 55
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const UP = new THREE.Vector3(0, 1, 0)

export class Glide {
  /** on the way to another place */
  moving = false
  /** this frame is a cut: steady.ts must not follow it */
  cut = false
  private t = 0
  private key = ''
  private readonly x = new Float64Array(N)
  private readonly v = new Float64Array(N)
  private readonly goal = new Float64Array(N)
  private readonly last = new Float64Array(N)
  private readonly mid = new THREE.Vector3()
  private started = false
  private readonly f = new THREE.Vector3()
  private readonly d = new THREE.Vector3()
  private readonly u = new THREE.Vector3()
  private readonly q = new THREE.Quaternion()

  /** The next picture may be anywhere (black screen, another place). */
  reset(): void {
    this.started = false
    this.moving = false
  }

  private read(cam: THREE.PerspectiveCamera, mid: THREE.Vector3, o: Float64Array): void {
    cam.getWorldDirection(this.f)
    const far = Math.min(26, Math.max(1.6, this.d.copy(mid).sub(cam.position).dot(this.f)))
    o[0] = cam.position.x + this.f.x * far - mid.x
    o[1] = cam.position.y + this.f.y * far - mid.y
    o[2] = cam.position.z + this.f.z * far - mid.z
    o[3] = Math.atan2(-this.f.x, -this.f.z)
    o[4] = Math.asin(Math.max(-1, Math.min(1, -this.f.y)))
    o[5] = Math.log(far)
    o[6] = cam.fov
    // roll against a level lens
    this.u.set(0, 1, 0).applyQuaternion(cam.quaternion)
    this.d.crossVectors(this.f, UP).normalize()
    o[7] = Math.atan2(-this.u.dot(this.d), this.u.dot(this.d.cross(this.f)))
  }

  /**
   * cam: where the lens should be now; it is changed to where it is on its way. mid: the middle between the fighters (feet).
   * key: another value = another shot. dt: real seconds. snap: the last picture showed nothing, do not travel from it.
   */
  apply(cam: THREE.PerspectiveCamera, mid: THREE.Vector3, key: string, dt: number, hard: Clear, floor: (x: number, z: number) => number, snap = false): void {
    const g = this.goal, x = this.x, v = this.v
    this.cut = false
    this.read(cam, mid, g)
    const step = this.started ? this.f.copy(mid).sub(this.mid) : this.f.set(0, 0, 0)
    // somebody came back to life far away: the world does not move, only the middle
    const hop = step.length() > 4
    if (hop) for (const [i, d] of [[0, step.x], [1, step.y], [2, step.z]] as const) {
      x[i]! -= d
      this.last[i]! -= d
    }
    this.mid.copy(mid)
    if (!this.started || dt > 0.4 || snap) {
      this.started = true
      this.cut = true
      this.moving = false
      this.key = key
      x.set(g)
      v.fill(0)
      this.last.set(g)
      return
    }
    if (dt <= 0) dt = 1e-4
    const cut = key !== this.key
    if (cut) {
      this.key = key
      const far = Math.hypot(g[0]! + Math.sin(g[3]!) * Math.exp(g[5]!) - x[0]! - Math.sin(x[3]!) * Math.exp(x[5]!), g[1]! - x[1]!, g[2]! + Math.cos(g[3]!) * Math.exp(g[5]!) - x[2]! - Math.cos(x[3]!) * Math.exp(x[5]!))
      if (far > FAR) {
        this.cut = true
        x.set(g)
        v.fill(0)
        this.last.set(g)
        this.moving = false
        return
      }
      this.moving = true
      this.t = 0
    }
    if (!this.moving) {
      // the shot itself: remember how it moves, the next move begins with this speed
      const k = 1 - Math.exp(-dt / 0.08)
      for (let i = 0; i < N; i++) {
        const w = ((i === 3 ? wrap(g[i]! - x[i]!) : g[i]! - x[i]!) / dt) * (hop ? 0 : 1)
        v[i]! += (Math.max(-30, Math.min(30, w)) - v[i]!) * k
      }
      x.set(g)
      this.last.set(g)
      return
    }
    this.t += dt
    const s = Math.min(1, this.t / TRAVEL), W = 2.35 + 22 * s * s * s
    for (let i = 0; i < N; i++) {
      // the shot moves too: go with it
      const gv = cut || hop ? 0 : Math.max(-60, Math.min(60, (i === 3 ? wrap(g[i]! - this.last[i]!) : g[i]! - this.last[i]!) / dt))
      for (let left = dt; left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120), at = g[i]! - gv * (left - h)
        const e = i === 3 ? wrap(at - x[i]!) : at - x[i]!
        v[i]! += (W * W * e + 2 * W * (gv - v[i]!)) * h
        x[i]! += v[i]! * h
      }
    }
    this.last.set(g)
    if (s >= 1) {
      this.moving = false
      x.set(g)
      return
    }
    // --- back to a camera
    const aim = this.f.set(mid.x + x[0]!, mid.y + x[1]!, mid.z + x[2]!)
    const el = Math.max(-1.45, Math.min(1.45, x[4]!)), ce = Math.cos(el)
    const dir = this.d.set(Math.sin(x[3]!) * ce, Math.sin(el), Math.cos(x[3]!) * ce)
    let far = Math.exp(Math.min(3.6, x[5]!))
    far = Math.min(far, Math.max(1, hard(aim, dir, far + 0.4) - 0.4))
    cam.position.copy(aim).addScaledVector(dir, far)
    const low = floor(cam.position.x, cam.position.z) + 0.3
    if (cam.position.y < low && cam.position.y > low - 6) cam.position.y = low
    cam.up.copy(UP)
    cam.lookAt(aim)
    cam.quaternion.multiply(this.q.setFromAxisAngle(Z, x[7]!))
    cam.fov = Math.max(12, Math.min(100, x[6]!))
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
}
const Z = new THREE.Vector3(0, 0, 1)
