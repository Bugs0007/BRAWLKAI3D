// The storm of the BATTLE ROYALE and the ring of KING OF THE HILL in the world. Reads the sim, never writes to it.
import * as THREE from 'three/webgpu'
import { abs, float, max, mix, mx_noise_float, normalView, positionLocal, positionViewDirection, positionWorld, pow, smoothstep, texture, time, uniform, uv, vec2, vec3 } from 'three/tsl'
import { ACT } from '../sim/fighter'
import { inRing } from '../sim/rules'
import type { World } from '../sim/world'

export class RuleFx {
  readonly group = new THREE.Group()
  private readonly wall: THREE.Mesh | null = null
  private readonly core: THREE.Mesh | null = null
  private readonly tint = uniform(new THREE.Color(0xffd35a))
  /** 1 when the lens is near the wall, less from far away: the sky stays the sky */
  private readonly near = uniform(1)
  private readonly base = uniform(0)
  private y = 0

  constructor(w: World) {
    const kind = w.rule.kind
    if (kind !== 'royale' && kind !== 'hill') return
    const storm = kind === 'royale', high = storm ? 190 : 5
    const geo = new THREE.CylinderGeometry(1, 1, high, storm ? 160 : 72, 1, true)
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    // along the wall in metres, so the clouds keep their size when the ring gets small
    const p = positionWorld
    if (storm) {
      // two looks into one small cloud picture: cheap, also when it fills the whole screen. The pattern goes around the ring, so it gets
      // denser while the ring gets small
      const u = uv().x, y = p.y.sub(this.base).div(150)
      const a = texture(clouds(), vec2(u.mul(14).add(time.mul(0.012)), y.mul(0.9).sub(time.mul(0.03)))).r
      const b = texture(clouds(), vec2(u.mul(37).sub(time.mul(0.03)), y.mul(1.6).sub(time.mul(0.11)).add(a.mul(0.35)))).r
      const cloud = smoothstep(0.25, 0.8, a.mul(0.6).add(b.mul(0.5)))
      const vein = pow(float(1).sub(smoothstep(0, 0.035, abs(b.sub(0.5)))), 2).mul(smoothstep(0.5, 0.75, a))
      const flash = smoothstep(0.62, 0.85, texture(clouds(), vec2(time.mul(0.31), u.mul(3).add(0.3))).r)
      m.colorNode = mix(vec3(0.09, 0.02, 0.2), vec3(0.42, 0.16, 0.8), cloud).add(vec3(0.95, 0.6, 1.6).mul(vein.mul(flash.mul(2).add(0.12)))) as never
      const fade = smoothstep(0.95, 0.3, y).mul(smoothstep(-0.6, -0.2, y))
      m.opacityNode = cloud.mul(0.5).add(0.16).add(vein.mul(flash).mul(0.5)).mul(fade).mul(this.near).clamp(0, 0.88) as never
    } else {
      const k = positionLocal.y.div(high).add(0.5)
      const wave = mx_noise_float(vec3(p.x.mul(0.5), p.y.mul(0.5).sub(time.mul(1.6)), p.z.mul(0.5))).mul(0.5).add(0.5)
      m.colorNode = this.tint.mul(mix(float(1.5), float(0.9), k)) as never
      m.opacityNode = pow(max(float(1).sub(k), 0), 2.2).mul(wave.mul(0.7).add(0.35)).mul(0.85) as never
      m.blending = THREE.AdditiveBlending
      // a light that you see from the other side of the island. Soft at its sides
      const c = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
      const h = positionLocal.y.div(70).add(0.5)
      c.colorNode = this.tint as never
      c.opacityNode = pow(max(normalView.dot(positionViewDirection), 0), 2.5).mul(pow(max(float(1).sub(h), 0), 1.4)).mul(0.34) as never
      this.core = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 70, 24, 1, true), c)
      this.core.frustumCulled = false
      this.core.renderOrder = 8
      this.group.add(this.core)
    }
    this.wall = new THREE.Mesh(geo, m)
    this.wall.frustumCulled = false
    this.wall.renderOrder = 7
    this.group.add(this.wall)
  }

  /** floor: height of the ground at a place. mine: the side of the viewer. */
  update(w: World, floor: (x: number, z: number) => number, mine: number, eye: { x: number; z: number }, dt: number): void {
    if (!this.wall) return
    const g = w.rule.ring, storm = w.rule.kind === 'royale'
    const y = Math.max(-30, floor(g.x, g.z))
    this.y = this.y === 0 ? y : this.y + (y - this.y) * Math.min(1, dt * 4)
    this.base.value = this.y
    this.wall.position.set(g.x, this.y + (storm ? 20 : 2.2), g.z)
    this.wall.scale.set(Math.max(0.01, g.r), 1, Math.max(0.01, g.r))
    this.wall.visible = !storm || g.r > 0.5
    if (storm) {
      const d = Math.abs(Math.hypot(eye.x - g.x, eye.z - g.z) - g.r)
      this.near.value = 0.3 + 0.7 * Math.max(0, 1 - Math.max(0, d - 25) / 110)
    }
    if (storm || !this.core) return
    this.core.position.set(g.x, this.y + 34, g.z)
    // whose hill is it: gold nobody, green yours, red theirs, white a fight
    let team = -1, many = false
    for (const f of w.fighters) if (f.act !== ACT.DEAD && f.clone === 0 && inRing(g, f.pos.x, f.pos.z)) {
      if (team >= 0 && team !== f.team) many = true
      team = f.team
    }
    this.tint.value.lerp(TINT.set(many ? 0xffffff : team < 0 ? 0xffc23a : team === mine ? 0x3fe070 : 0xff4a3a), Math.min(1, dt * 6))
  }
}

let cloudMap: THREE.DataTexture | null = null
/** Soft clouds that fit at all four sides: 128 x 128, one channel. */
function clouds(): THREE.DataTexture {
  if (cloudMap) return cloudMap
  const N = 128, d = new Uint8Array(N * N * 4), h = (x: number, y: number, s: number): number => {
    const q = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453
    return q - Math.floor(q)
  }
  const soft = (t: number): number => t * t * (3 - 2 * t)
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, w = 0
    for (let o = 0; o < 4; o++) {
      const c = 5 << o, fx = (x / N) * c, fy = (y / N) * c, ix = Math.floor(fx), iy = Math.floor(fy), tx = soft(fx - ix), ty = soft(fy - iy), a = 0.55 ** o
      const at = (i: number, j: number): number => h((ix + i) % c, (iy + j) % c, o)
      v += a * ((at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty)
      w += a
    }
    const k = (y * N + x) * 4
    d[k] = d[k + 1] = d[k + 2] = Math.round((v / w) * 255)
    d[k + 3] = 255
  }
  cloudMap = new THREE.DataTexture(d, N, N)
  cloudMap.wrapS = cloudMap.wrapT = THREE.RepeatWrapping
  cloudMap.magFilter = THREE.LinearFilter
  cloudMap.minFilter = THREE.LinearMipmapLinearFilter
  cloudMap.generateMipmaps = true
  cloudMap.needsUpdate = true
  return cloudMap
}
const TINT = new THREE.Color()
