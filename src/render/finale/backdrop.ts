// The sky of a super scene: a dome of drawn speed lines in the colours of the element, and the red moon that is an eye.
// Two meshes, made once. They are drawn behind everything else, so the islands stay in view under the fight.
import * as THREE from 'three/webgpu'
import { nz, tsl, uTime, type Nd } from '../fx/gpu'

const { abs, atan, cameraPosition, dot, float, floor, fract, max, mix, normalize, positionLocal, positionWorld, pow, saturate, sin, smoothstep, step, vec2, vec3, vec4 } = tsl
const uniform = tsl.uniform as (v: unknown) => { value: never } & Nd

/** colours of a sky: top, middle, foot, lines. way: metres of noise per second that the lines run up (minus: down). fast: 0 calm .. 1 storm */
export type Sky = { top: number; mid: number; low: number; line: number; way: number; fast: number }

export class Backdrop {
  readonly group = new THREE.Group()
  private readonly k = uniform(0)
  private readonly top = uniform(new THREE.Color())
  private readonly mid = uniform(new THREE.Color())
  private readonly low = uniform(new THREE.Color())
  private readonly line = uniform(new THREE.Color())
  private readonly run = uniform(0)
  private readonly fast = uniform(0)
  private readonly dome: THREE.Mesh
  private readonly moon: THREE.Mesh
  /** the eye: how far it is open, where it looks (unit vector), how bright, and how narrow the pupil is */
  private readonly open = uniform(0)
  private readonly dir = uniform(new THREE.Vector3(0, 0, 1))
  private readonly glow = uniform(1)
  private readonly slit = uniform(0.2)
  private flow = 0
  private shown = 0

  constructor() {
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, transparent: true })
    const d = normalize((positionWorld as Nd).sub(cameraPosition)) as Nd
    const an = atan(d.x, d.z).div(6.28318) as Nd
    // the lines run up along the dome. They get thinner to the top, like in a drawing
    const lay = (n: number, s: number, o: number): Nd => {
      const c = an.mul(n) as Nd, id = floor(c) as Nd, h = fract(sin(id.mul(12.9898).add(o)).mul(43758.5)) as Nd
      const x = abs(fract(c).sub(0.5)).mul(2) as Nd
      const y = fract(d.y.mul(s).sub((this.run as Nd).mul(h.mul(0.7).add(0.65))).add(h.mul(7))) as Nd
      return smoothstep(float(0.5).sub(y.mul(0.42)), 0.02, x).mul(smoothstep(0, 0.12, y)).mul(smoothstep(1, 0.4, y)).mul(step(0.45, h))
    }
    const n = nz(vec2(an.mul(3), d.y.mul(0.5).sub((this.run as Nd).mul(0.3)))).r as Nd
    const y = d.y.add(n.sub(0.5).mul(0.42)) as Nd
    let c: Nd = mix(this.low, this.mid, smoothstep(-0.5, -0.46, y).mul(0.4).add(smoothstep(-0.14, -0.1, y).mul(0.6)))
    c = mix(c, this.top, smoothstep(0.2, 0.24, y).mul(0.5).add(smoothstep(0.52, 0.56, y).mul(0.5)))
    const l = max(lay(90, 0.9, 1.3), lay(210, 1.6, 4.1).mul(0.7)).mul(this.fast) as Nd
    c = mix(c, this.line, l)
    m.colorNode = vec4(c, this.k) as never
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1100, 40, 24), m)
    this.dome.frustumCulled = false
    this.dome.renderOrder = -9

    const q = new THREE.MeshBasicNodeMaterial({ fog: false, transparent: true, depthWrite: false })
    const N = normalize(positionLocal) as Nd
    const D = this.dir as Nd
    const s0 = normalize(vec3(D.z, 0, D.x.negate())) as Nd, up = normalize(tsl.cross(D, s0)) as Nd
    const ex = dot(N, s0) as Nd, ey = dot(N, up) as Nd, face = dot(N, D) as Nd
    const V = saturate(dot(N, normalize((cameraPosition as Nd).sub(positionWorld)))) as Nd
    const cr = nz(vec2(ex.mul(0.42).add(0.2), ey.mul(0.42))) as Nd, fine = nz(vec2(ex.mul(1.3), ey.mul(1.3).add(0.4))) as Nd
    const land = smoothstep(0.47, 0.5, cr.r.mul(0.7).add(fine.r.mul(0.3))).mul(0.36).add(smoothstep(0.3, 0.05, cr.a).mul(0.3)) as Nd
    let moon: Nd = mix(vec3(0.86, 0.045, 0.035), vec3(0.36, 0.006, 0.02), land)
    moon = mix(moon, vec3(1.5, 0.2, 0.1), smoothstep(0.34, 0.08, V).mul(0.9))
    // the eye lies on the side that looks at him
    const r = pow(ex.mul(ex).add(ey.mul(ey)), 0.5) as Nd
    const ray = nz(vec2(atan(ey, ex).div(6.28318).mul(5), r.mul(0.35).sub(uTime.mul(0.03)))).b as Nd
    const iris = smoothstep(0.6, 0.58, r) as Nd
    let eye: Nd = mix(vec3(1.7, 0.85, 0.1), vec3(1.1, 0.1, 0.02), smoothstep(0.12, 0.58, r.add(ray.sub(0.5).mul(0.35))))
    eye = mix(eye, vec3(0.05, 0, 0.02), smoothstep(0.5, 0.56, r))
    const pupil = smoothstep(0.02, 0, abs(ex).sub((this.slit as Nd).mul(float(1).sub(pow(abs(ey).div(0.54).min(1), 1.6))))) as Nd
    eye = mix(eye, vec3(0.01, 0, 0.012), pupil)
    const lid = (this.open as Nd).mul(0.66).mul(pow(saturate(float(1).sub(ex.mul(ex).div(0.92))), 0.8)) as Nd
    const seen = smoothstep(0.012, 0, abs(ey).sub(lid)).mul(step(0, face)).mul(step(0.004, this.open)) as Nd
    const white = mix(vec3(0.22, 0.0, 0.03), eye, iris) as Nd
    moon = mix(moon, vec3(0.02, 0, 0.01), smoothstep(0.075, 0.04, abs(abs(ey).sub(lid))).mul(step(0, face)).mul(smoothstep(0, 0.1, this.open)).mul(0.95))
    moon = mix(moon, white, seen)
    q.colorNode = vec4(moon.mul(this.glow), 1) as never
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), q)
    this.moon.frustumCulled = false
    this.moon.renderOrder = -8
    this.moon.scale.setScalar(0.001)
    this.group.add(this.dome, this.moon)
  }

  /** k: 0 = the real sky, 1 = only this one. eye: camera. Call it in every frame. */
  sky(s: Sky | null, k: number, eye: THREE.Vector3, dt: number): void {
    if (s) {
      const set = (u: unknown, h: number, m = 1): void => void (u as { value: THREE.Color }).value.setHex(h).multiplyScalar(m)
      set(this.top, s.top)
      set(this.mid, s.mid)
      set(this.low, s.low)
      set(this.line, s.line, 1.25)
      this.flow += dt * s.way
      ;(this.run as { value: number }).value = this.flow
      ;(this.fast as { value: number }).value = s.fast
    }
    ;(this.k as { value: number }).value = s ? k : 0
    this.dome.position.copy(eye)
    // the first frames draw it, so that it is ready
    this.dome.visible = this.shown < 4 || (s !== null && k > 0.003)
    this.moon.visible = this.shown < 4 || this.moon.visible
    this.shown++
  }

  /** The moon. r 0: it is not there. (dx, dy, dz): where the eye looks. */
  setMoon(x: number, y: number, z: number, r: number, dx: number, dy: number, dz: number, open: number, slit: number, glow: number): void {
    this.moon.visible = r > 0.01
    if (r <= 0.01) return
    this.moon.position.set(x, y, z)
    this.moon.scale.setScalar(r)
    ;(this.dir as { value: THREE.Vector3 }).value.set(dx, dy, dz).normalize()
    ;(this.open as { value: number }).value = open
    ;(this.slit as { value: number }).value = slit
    ;(this.glow as { value: number }).value = glow
  }
}
