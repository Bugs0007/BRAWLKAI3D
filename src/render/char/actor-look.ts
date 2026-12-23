// How a finished hero model is shaded: hard cel steps, a warm edge where skin turns into shadow, a rim of sunlight,
// a glint band on hair and ice, glowing marks, and an ink line of constant screen width. Works on WebGPU and WebGL2.
// The model tool (tools/make-heroes.py) writes the kind of surface into the alpha of the vertex colour.
import * as THREE from 'three/webgpu'
import { attribute, dot, max, min, output, select, sqrt, float, mix, modelViewMatrix, normalLocal, normalView, normalize, positionLocal, positionViewDirection, saturate, smoothstep, step, uniform, vec3, vec4 } from 'three/tsl'

type F = THREE.Node<'float'>
type V3 = THREE.Node<'vec3'>
type Direct = { lightDirection: V3; lightColor: V3; reflectedLight: { directDiffuse: { addAssign(x: unknown): void } } }
type Ctx = { context: { irradiance: V3; reflectedLight: { indirectDiffuse: { addAssign(x: unknown): void } } } }

/** 1 when the vertex class is k quarters (cloth 0, skin 1, hair 2, glow 3, ice 4). */
const cls = attribute('color', 'vec4') as unknown as { rgb: V3; a: F }
const is = (k: number): F => (step(k / 4 - 0.1, cls.a) as unknown as F).mul(step(cls.a, k / 4 + 0.1)) as unknown as F
const linear = (c: V3): V3 => c.mul(c).mul(c.mul(0.22).add(0.78)) as unknown as V3

type Surface = { albedo: V3; skin: F; shiny: F; ice: F; flat: boolean }

class CelLighting extends THREE.LightingModel {
  constructor(private s: Surface) {
    super()
  }

  override direct(d: unknown): void {
    const { lightDirection, lightColor: raw, reflectedLight } = d as Direct
    // the golden sun would turn every red into orange: keep about half of its colour
    const lightColor = mix(vec3(dot(raw, vec3(0.3, 0.5, 0.2))), raw, 0.5)
    const { albedo, skin, shiny, ice, flat } = this.s
    if (flat) {
      reflectedLight.directDiffuse.addAssign(albedo.mul(lightColor).mul(0.2))
      return
    }
    const n = dot(normalView, lightDirection)
    const mid = smoothstep(0.0, 0.035, n)
    const top = smoothstep(0.52, 0.56, n)
    const lit = mid.mul(0.86).add(top.mul(0.14))
    // the light turns red under the skin just before the shadow
    const edge = smoothstep(-0.12, 0.0, n).mul(smoothstep(0.16, 0.02, n)).mul(skin)
    const warm = vec3(0.2, 0.05, 0.02).mul(edge)
    const f = float(1).sub(saturate(dot(normalView, positionViewDirection)))
    const rim = smoothstep(0.62, 0.7, f).mul(smoothstep(-0.15, 0.25, n)).mul(0.34)
    const h = saturate(dot(normalView, normalize(lightDirection.add(positionViewDirection as unknown as V3))))
    const glint = smoothstep(0.955, 0.965, h).mul(shiny).mul(0.55).add(smoothstep(0.93, 0.94, h).mul(ice).mul(1.4))
    const c = albedo.mul(vec3(lit).add(warm)).add(albedo.add(0.06).mul(rim.add(glint)))
    reflectedLight.directDiffuse.addAssign(c.mul(lightColor).mul(0.235))
  }

  override indirect(b: unknown): void {
    const { irradiance, reflectedLight } = (b as Ctx).context
    const { albedo, skin } = this.s
    // shadows: cool on cloth, warm on skin
    const tint = mix(vec3(0.9, 0.86, 1.1), vec3(1.12, 0.88, 0.9), skin)
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(albedo).mul(tint).mul(0.34))
  }
}

/**
 * The neutral tone mapping takes the smallest channel out of dark colours, which turns navy into royal blue and moss into neon green.
 * This adds the same amount back first, so a colour in the game is the colour on the reference sheet.
 */
function keepHue(): THREE.Node<'vec4'> {
  const c = max(output.rgb, 0) as unknown as V3
  const lo = min(min(c.x, c.y), c.z)
  const add = select(lo.lessThan(0.04), sqrt(lo).mul(0.4).sub(lo), float(0.04))
  return vec4(c.add(add.mul(0.9)) as never, output.a) as unknown as THREE.Node<'vec4'>
}

class CelMaterial extends THREE.MeshToonNodeMaterial {
  surface!: Surface
  override setupLightingModel(): THREE.LightingModel {
    return new CelLighting(this.surface)
  }
}

/** White flash for a hit, one per hero. */
export type LookUniforms = { flash: { value: number } }

export type HeroMaterials = { body: THREE.Material; face: (map: THREE.Texture) => THREE.Material; eyes: (map: THREE.Texture) => THREE.Material; ink: THREE.Material }

const zero = float(0) as unknown as F

function bodyMaterial(): THREE.Material {
  const m = new CelMaterial()
  m.outputNode = keepHue() as never
  const rgb = linear(cls.rgb)
  const glow = is(3)
  const ice = is(4)
  const albedo = rgb.mul(glow.oneMinus()) as unknown as V3
  m.surface = { albedo, skin: is(1), shiny: is(2), ice, flat: false }
  m.colorNode = vec4(albedo as never, 1)
  const f = float(1).sub(saturate(dot(normalView, positionViewDirection)))
  m.emissiveNode = rgb.mul(glow).mul(1.7).add(rgb.mul(ice).mul(f.mul(f).mul(0.75).add(0.16))) as never
  return m
}

function faceMaterial(map: THREE.Texture, flat: boolean): THREE.Material {
  const m = new CelMaterial({ map, alphaTest: flat ? 0.45 : 0 })
  // the texture is the diffuse colour, so read it back from the material
  const albedo = THREE.TSL.diffuseColor.rgb as unknown as V3
  m.surface = { albedo, skin: float(1) as unknown as F, shiny: zero, ice: zero, flat }
  if (flat) m.side = THREE.DoubleSide
  m.outputNode = keepHue() as never
  return m
}

function inkMaterial(): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide })
  const z = modelViewMatrix.mul(vec4(positionLocal, 1)).z.negate()
  const w = z.mul(INK).clamp(0.0016, 0.02)
  m.positionNode = positionLocal.add(normalLocal.normalize().mul(w)) as never
  m.colorNode = vec4(linear(cls.rgb).mul(0.1).add(vec3(0.006, 0.003, 0.006)) as never, 1)
  return m
}
const INK = uniform(0.0016)

let shared: HeroMaterials | null = null
/** All heroes share one body, one ink and per-texture face materials, so there are few shader programs. */
export function heroMaterials(): HeroMaterials {
  return (shared ??= { body: bodyMaterial(), face: t => faceMaterial(t, false), eyes: t => faceMaterial(t, true), ink: inkMaterial() })
}

/** Gives a loaded hero scene its materials. Returns the face meshes (they have the blink and shout shapes). */
export function dressHero(scene: THREE.Object3D): void {
  const mats = heroMaterials()
  scene.traverse(o => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    const src = m.material as THREE.MeshStandardMaterial
    m.frustumCulled = false
    if (src.name === 'hero_ink') m.material = mats.ink
    else if (src.name === 'hero_face') m.material = mats.face(src.map!)
    else if (src.name === 'hero_eyes') m.material = mats.eyes(src.map!)
    else m.material = mats.body
    m.castShadow = src.name === 'hero_body' || src.name === 'hero_face'
  })
}
