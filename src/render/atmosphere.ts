// Sky, sun, fog and shadows. One preset per map mood. Render only.
import * as THREE from 'three/webgpu'
import { cameraPosition, color, dot, exp, float, fog, max, mix, mx_fractal_noise_float, normalize, positionWorld, pow, saturate, smoothstep, time, uniform, vec2, vec3, vec4 } from 'three/tsl'
import type { TierSpec } from './quality'

type V3 = THREE.Node<'vec3'>

export type Mood = {
  /** direction from the ground to the sun */
  sunDir: [number, number, number]
  sun: number; sunPower: number
  zenith: number; mid: number; horizon: number; glow: number
  cloudLit: number; cloudShade: number
  /** ambient light from above and from the ground */
  skyFill: number; groundFill: number; fillPower: number
  /** aerial haze: metres where it starts, and density */
  hazeFrom: number; haze: number
  stars: number
}

export const MOODS: Record<'golden' | 'day' | 'night', Mood> = {
  golden: {
    sunDir: [-0.6, 0.6, 0.52], sun: 0xffdfb4, sunPower: 4.3,
    zenith: 0x2a62bd, mid: 0x74a9e6, horizon: 0xffdcb4, glow: 0xffb877, cloudLit: 0xfff6e8, cloudShade: 0xa9a3d0,
    skyFill: 0xb4cdf8, groundFill: 0x8d7f78, fillPower: 1.75, hazeFrom: 115, haze: 0.0037, stars: 0,
  },
  day: {
    sunDir: [-0.45, 0.78, -0.43], sun: 0xfff1d6, sunPower: 4.4,
    zenith: 0x2468c8, mid: 0x62a5ea, horizon: 0xd6ecfa, glow: 0xffe9bf, cloudLit: 0xffffff, cloudShade: 0x9db8dc,
    skyFill: 0xbcd8ff, groundFill: 0x7f8a62, fillPower: 1.6, hazeFrom: 115, haze: 0.0035, stars: 0,
  },
  night: {
    sunDir: [0.5, 0.62, -0.6], sun: 0x9fb8ff, sunPower: 2.3,
    zenith: 0x0a1030, mid: 0x1b2a63, horizon: 0x5b5a9a, glow: 0x7d8ad8, cloudLit: 0x7c86c0, cloudShade: 0x232a58,
    skyFill: 0x5a72c8, groundFill: 0x2c2a48, fillPower: 1.5, hazeFrom: 85, haze: 0.005, stars: 1,
  },
}
export type MoodId = keyof typeof MOODS

export class Atmosphere {
  readonly group = new THREE.Group()
  readonly sun: THREE.DirectionalLight
  /** unit vector to the sun, for materials that need it (grass backlight, water glint) */
  readonly sunDir = uniform(new THREE.Vector3(0, 1, 0))
  readonly sunColor = uniform(new THREE.Color(1, 1, 1))
  readonly mood: Mood
  private dome: THREE.Mesh
  private texel = 0.05

  constructor(scene: THREE.Scene, id: MoodId, spec: TierSpec) {
    const m = (this.mood = MOODS[id])
    const dir = new THREE.Vector3(...m.sunDir).normalize()
    this.sunDir.value.copy(dir)
    this.sunColor.value.setHex(m.sun)

    /** Sky colour in a direction, without clouds. The fog uses the same colours, so far things melt into the sky. */
    const sky = (d: V3): V3 => {
      const h = saturate(d.y)
      const base = mix(mix(color(m.horizon), color(m.mid), smoothstep(0.0, 0.28, h)), color(m.zenith), smoothstep(0.18, 0.85, h))
      const s = saturate(dot(d, this.sunDir))
      return base.add(color(m.glow).mul(pow(s, 6).mul(0.4).add(pow(s, 40).mul(0.5)))) as unknown as V3
    }

    const d = normalize(positionWorld.sub(cameraPosition))
    const s = saturate(dot(d, this.sunDir))
    // painted clouds: noise on a flat layer, cut to clear shapes with a lit and a shaded side
    const uv = vec2(d.x, d.z).div(max(d.y.add(0.12), 0.05)).mul(0.62).add(vec2(time.mul(0.004), time.mul(0.0015)))
    const n = mx_fractal_noise_float(vec3(uv, 1.7), 5, 2.1, 0.52)
    const n2 = mx_fractal_noise_float(vec3(uv.add(this.sunDir.xz.mul(0.13)), 1.7), 3, 2.1, 0.5)
    const cover = smoothstep(0.08, 0.2, n).mul(smoothstep(0.02, 0.2, d.y))
    const lit = smoothstep(-0.12, 0.22, n.sub(n2).add(0.05))
    const cloud = mix(color(m.cloudShade), color(m.cloudLit), lit).add(color(m.glow).mul(pow(s, 5).mul(0.7)))
    let col: V3 = mix(sky(d as unknown as V3) as never, cloud as never, cover.mul(0.92)) as unknown as V3
    col = col.add(color(m.sun).mul(smoothstep(0.9988, 0.9994, s).mul(8).mul(cover.oneMinus())) as never)
    if (m.stars > 0) {
      const st = mx_fractal_noise_float(d.mul(95), 1, 2, 0.5)
      col = col.add(vec3(smoothstep(0.62, 0.8, st).mul(cover.oneMinus()).mul(smoothstep(0, 0.3, d.y)).mul(2.5)))
    }
    const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false })
    mat.colorNode = vec4(col as never, 1)
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1300, 32, 20), mat)
    this.dome.frustumCulled = false
    this.dome.renderOrder = -10
    this.group.add(this.dome)

    const dist = positionWorld.sub(cameraPosition).length()
    const haze = float(1).sub(exp(max(dist.sub(m.hazeFrom), 0).mul(-m.haze)))
    scene.fogNode = fog(sky(normalize(vec3(d.x, max(d.y, 0.03), d.z)) as unknown as V3) as never, haze)

    this.group.add(new THREE.HemisphereLight(m.skyFill, m.groundFill, m.fillPower))
    const sun = (this.sun = new THREE.DirectionalLight(m.sun, m.sunPower))
    sun.castShadow = spec.shadows
    const size = Math.max(512, spec.shadowSize)
    sun.shadow.mapSize.set(size, size)
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.08
    sun.shadow.radius = 2
    const half = 38
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 190 })
    this.texel = (half * 2) / size
    this.group.add(sun, sun.target)
    scene.add(this.group)
    this.follow(new THREE.Vector3(), new THREE.Vector3(0, 0, -1))
  }

  /** Keep the sky around the camera and the shadow box in front of the player. Snapped, so shadows do not crawl. */
  follow(at: THREE.Vector3, look: THREE.Vector3): void {
    this.dome.position.copy(at)
    const snap = this.texel * 8
    const x = Math.round((at.x + look.x * 16) / snap) * snap
    const z = Math.round((at.z + look.z * 16) / snap) * snap
    this.sun.target.position.set(x, 0, z)
    this.sun.position.set(x, 0, z).addScaledVector(this.sunDir.value, 95)
    this.sun.target.updateMatrixWorld()
  }
}
