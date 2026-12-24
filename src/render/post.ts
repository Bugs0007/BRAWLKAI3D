// Picture effects: contact shadows (high), bloom, colour grade, vignette. Render only.
import * as THREE from 'three/webgpu'
import { dot, float, mix, pass, renderOutput, saturate, screenUV, smoothstep, uniform, vec3, vec4 } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import type { Tier } from './quality'

export class Post {
  private pipe: THREE.RenderPipeline | null = null
  /** 0..1: white flash and colour drain for big hits. Set by game feel code; fades by itself. */
  readonly punch = uniform(0)
  /** 0..1: red edge when the player is hurt. Fades by itself. */
  readonly hurt = uniform(0)
  /** 0..1: the world goes dark around things that shine (a transformation). Set every frame. */
  readonly dim = uniform(0)
  readonly dimTint = uniform(new THREE.Color(0.5, 0.5, 0.8))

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
    let c = scenePass.getTextureNode('output') as unknown as ReturnType<typeof vec4>
    if (tier === 'high') {
      const a = ao(scenePass.getTextureNode('depth'), null as never, this.camera)
      a.resolutionScale = 0.5
      a.radius.value = 0.55
      a.samples.value = 10
      c = vec4(c.rgb.mul(mix(vec3(0.42, 0.36, 0.5), vec3(1), a.getTextureNode().r)), 1) as unknown as ReturnType<typeof vec4>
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
    pipe.outputColorTransform = false
    pipe.outputNode = renderOutput(vec4(rgb, 1))
    this.pipe = pipe
  }

  render(dt: number): void {
    if (!this.pipe) this.renderer.toneMappingExposure = 1 - this.dim.value * 0.5
    else this.renderer.toneMappingExposure = 1
    this.punch.value *= Math.exp(-dt * 14)
    this.hurt.value *= Math.exp(-dt * 3.5)
    if (this.pipe) this.pipe.render()
    else this.renderer.render(this.scene, this.camera)
  }
}
