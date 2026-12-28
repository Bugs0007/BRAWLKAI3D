// Picture effects: contact shadows (high), bloom, colour grade, vignette. Render only.
import * as THREE from 'three/webgpu'
import { cameraFar, cameraNear, dot, float, max, mix, mrt, output, pass, renderOutput, saturate, screenSize, screenUV, smoothstep, step, atan, texture, uniform, vec2, vec3, vec4 } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { noiseTex } from './fx/noise'
import type { Tier } from './quality'

// biome-ignore lint: graph nodes, typed loosely
type Nd = any

export class Post {
  private pipe: THREE.RenderPipeline | null = null
  /** 0..1: white flash and colour drain for big hits. Set by game feel code; fades by itself. */
  readonly punch = uniform(0)
  /** 0..1: red edge when the player is hurt. Fades by itself. */
  readonly hurt = uniform(0)
  /** 0..1: the world goes dark around things that shine (a transformation). Set every frame. */
  readonly dim = uniform(0)
  readonly dimTint = uniform(new THREE.Color(0.5, 0.5, 0.8))

  /** a drawn picture (a super scene): 0 none, 1 dark figures on white, 2 light figures on dark */
  readonly ink01 = uniform(0)
  readonly inkTint = uniform(new THREE.Color(1, 0.6, 0.2))
  /** where the blow is on the screen, and how far from the lens: nearer things are the figures */
  readonly inkAt = uniform(new THREE.Vector2(0.5, 0.5))
  readonly inkFar = uniform(12)
  readonly inkSeed = uniform(0)
  private readonly lensNear = uniform(0.08)
  private readonly lensFar = uniform(1500)

  constructor(private renderer: THREE.WebGPURenderer, private scene: THREE.Scene, private camera: THREE.Camera, tier: Tier) {
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.toneMappingExposure = 1.0
    this.setTier(tier)
  }

  setTier(tier: Tier): void {
    this.pipe?.dispose()
    this.pipe = null
    if (tier === 'low') return
    const pipe = new THREE.RenderPipeline(this.renderer)
    const scenePass = pass(this.scene, this.camera, { samples: 4 })
    // a second picture says where the ink may go: 1 on stone and wood, 0 on fighters, leaves, sky. Fire and smoke in front wipe it out
    const strength = (uniform(0) as unknown as { onObjectUpdate(f: (q: { material?: THREE.Material | null }) => number): ReturnType<typeof float> }).onObjectUpdate(({ material }) => (material?.userData.ink as number | undefined) ?? 0)
    // green: how much of a solid thing is seen here. Contact shadows shone through thick smoke as dark dots
    const solid = (uniform(0) as unknown as { onObjectUpdate(f: (q: { material?: THREE.Material | null }) => number): ReturnType<typeof float> }).onObjectUpdate(({ material }) => (material?.transparent ? 0 : 1))
    const both = mrt({ output, ink: vec4(strength, solid, 0, output.a) })
    both.setBlendMode('ink', new THREE.BlendMode(THREE.MaterialBlending))
    scenePass.setMRT(both)
    let c = scenePass.getTextureNode('output') as unknown as ReturnType<typeof vec4>
    c = vec4(this.ink(c.rgb as never, scenePass) as never, 1) as unknown as ReturnType<typeof vec4>
    if (tier === 'high') {
      const a = ao(scenePass.getTextureNode('depth'), null as never, this.camera)
      a.resolutionScale = 0.5
      a.radius.value = 0.55
      a.samples.value = 10
      c = vec4(c.rgb.mul(mix(vec3(0.42, 0.36, 0.5), vec3(1), mix(float(1), a.getTextureNode().r, scenePass.getTextureNode('ink').g))), 1) as unknown as ReturnType<typeof vec4>
    }
    const glow = bloom(c, 0.42, 0.55, 0.92)
    let rgb = c.rgb.add(glow.rgb)
    // grade: warm lights, violet shadows, a little more colour and contrast
    const l = dot(rgb, vec3(0.2126, 0.7152, 0.0722))
    rgb = mix(vec3(l), rgb, float(1.14).sub(this.punch.mul(0.8)))
    rgb = rgb.mul(mix(vec3(0.93, 0.93, 1.1), vec3(1.05, 1.0, 0.94), smoothstep(0.02, 0.7, l)))
    // dark moment: only what glows stays bright, the rest takes a little of the element's colour
    rgb = rgb.mul(mix(vec3(1), this.dimTint.mul(0.22).add(0.05), this.dim.mul(float(1).sub(smoothstep(1.0, 1.8, l)))))
    const v = smoothstep(0.35, 0.95, screenUV.sub(0.5).length().mul(1.25))
    rgb = rgb.mul(float(1).sub(v.mul(0.34)))
    rgb = mix(rgb, vec3(0.75, 0.05, 0.04), saturate(v.mul(this.hurt).mul(0.8)))
    rgb = rgb.add(this.punch.mul(0.25))
    rgb = this.manga(rgb as never, l as never, scenePass) as never
    pipe.outputColorTransform = false
    pipe.outputNode = renderOutput(vec4(rgb, 1))
    this.pipe = pipe
  }

  /** The impact frame of a cartoon: for a few pictures everything is ink and paper, with lines that run to the blow. */
  private manga(rgb: Nd, l: Nd, scenePass: ReturnType<typeof pass>): Nd {
    const depth = scenePass.getTextureNode('depth') as unknown as Nd, near = this.lensNear as unknown as Nd, far = this.lensFar as unknown as Nd
    const dist = near.reciprocal().sub(depth.sample(screenUV).r.mul(near.reciprocal().sub(far.reciprocal()))).reciprocal() as Nd
    const k = this.ink01 as unknown as Nd, tint = this.inkTint as unknown as Nd
    const ratio = (screenSize as unknown as Nd).x.div((screenSize as unknown as Nd).y) as Nd
    const q = (screenUV as unknown as Nd).sub(this.inkAt).mul(vec2(ratio as never, 1)) as Nd
    const r = q.length() as Nd, a = atan(q.y, q.x).div(6.28318) as unknown as Nd
    const n = texture(noiseTex(), vec2(a.mul(9).add(this.inkSeed) as never, r.mul(0.06).add((this.inkSeed as unknown as Nd).mul(0.37)) as never)) as unknown as Nd
    const n2 = texture(noiseTex(), vec2(a.mul(23).add(this.inkSeed) as never, r.mul(0.05) as never)) as unknown as Nd
    const rays = smoothstep(0.5, 0.53, (n.r.mul(0.6).add(n2.r.mul(0.4)) as Nd).add(smoothstep(0.75, 0.12, r).mul(-0.22) as never)) as unknown as Nd
    const fig = smoothstep((this.inkFar as unknown as Nd).add(5.5), (this.inkFar as unknown as Nd).add(5), dist) as unknown as Nd
    const lit = smoothstep(0.42, 0.46, l) as unknown as Nd
    const paper = vec3(1.5, 1.48, 1.42) as unknown as Nd, black = vec3(0.004, 0.002, 0.008) as unknown as Nd
    // 1: white paper, black lines and figures. 2: the other way round, in the colour of the element
    const one = mix(mix(paper, black, rays), mix(black, tint.mul(1.2) as never, lit.mul(0.85) as never), fig) as unknown as Nd
    const two = mix(mix(black, tint as never, rays as never), mix(paper, black, lit.mul(0.8) as never), fig) as unknown as Nd
    return mix(rgb, mix(one as never, two as never, step(1.5, k) as never) as never, step(0.5, k) as never) as unknown as Nd
  }

  /**
   * Lines from the depth picture. One over the depth is linear on a flat face, so its bend is zero there and only shows at edges:
   * strongly down at the rim of a thing (ink), a little down on an edge that sticks out (worn, light), up in a corner (ink).
   */
  private ink(rgb: Nd, scenePass: ReturnType<typeof pass>): Nd {
    const depth = scenePass.getTextureNode('depth') as unknown as Nd, mask = scenePass.getTextureNode('ink') as unknown as Nd
    const near = cameraNear as unknown as Nd, far = cameraFar as unknown as Nd
    // 1 / distance
    const at = (u: Nd): Nd => near.reciprocal().sub(depth.sample(u).r.mul(near.reciprocal().sub(far.reciprocal()))) as Nd
    const uv0 = screenUV as unknown as Nd, px = vec2(1).div(screenSize as never) as unknown as Nd
    const w = (screenSize as unknown as Nd).y.div(1080).max(0.8) as Nd // the same line on every screen
    const c = at(uv0).toVar() as Nd
    const bend = (x: number, y: number): Nd => {
      const o = vec2(x, y).mul(px as never).mul(w as never) as unknown as Nd
      return at(uv0.add(o)).add(at(uv0.sub(o))).sub(c.mul(2)).div(c) as Nd
    }
    const h = bend(1, 0).toVar() as Nd, v = bend(0, 1).toVar() as Nd
    const lo = h.min(v) as Nd, hi = h.max(v) as Nd
    const dist = c.reciprocal() as Nd
    // the bend of a right angle is about the size of a pixel
    const unit = (px.y.mul(1.2) as Nd).mul(w) as Nd
    const rim = smoothstep(unit.mul(9), unit.mul(22), lo.negate()) as unknown as Nd
    const worn = (smoothstep(unit.mul(0.5), unit.mul(1.4), lo.negate()) as unknown as Nd).mul(rim.oneMinus()) as Nd
    const corner = (smoothstep(unit.mul(0.5), unit.mul(1.5), hi) as unknown as Nd).mul((smoothstep(unit.mul(6), unit.mul(14), hi) as unknown as Nd).oneMinus()) as Nd
    const k = mask.sample(uv0).r as Nd
    const close = smoothstep(46, 12, dist) as unknown as Nd, mid = smoothstep(130, 40, dist) as unknown as Nd
    const dark = max(rim.mul(mid).mul(0.82) as never, corner.mul(close).mul(0.55) as never).mul(k as never) as unknown as Nd
    const light = worn.mul(close).mul(k).mul(0.38) as Nd
    let q = rgb.mul(light.add(1)).add(light.mul(vec3(0.055, 0.045, 0.03) as never)) as Nd
    q = mix(q as never, q.mul(vec3(0.17, 0.12, 0.2) as never) as never, dark as never) as unknown as Nd
    return q
  }

  render(dt: number): void {
    const lens = this.camera as THREE.PerspectiveCamera
    this.lensNear.value = lens.near
    this.lensFar.value = lens.far
    if (!this.pipe) this.renderer.toneMappingExposure = 1 - this.dim.value * 0.5
    else this.renderer.toneMappingExposure = 1
    this.punch.value *= Math.exp(-dt * 14)
    this.hurt.value *= Math.exp(-dt * 3.5)
    if (this.pipe) this.pipe.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
