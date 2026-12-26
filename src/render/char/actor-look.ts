// How a finished hero model is shaded, in the way of a cel-shaded fighting game:
// - one hard light step whose edge is moved by baked light (folds, armpits and the chin fall into shadow first) and by a small brush wobble
// - shadows keep a rich colour: cool on cloth, warm red under the skin, with a second soft step and light from the ground
// - a rim on the side of the sun, a jagged light ring on hair, steps on metal, a bright edge on ice, glowing marks
// - an ink line whose width comes from the model (thick on the outline of big shapes, thin on small parts and at hair tips)
// Works on WebGPU and WebGL2. tools/make-heroes.py writes the kind of surface and the baked light into the alpha of the
// vertex colour: alpha = (class + 0.05 + 0.9 * light) / 6, and the ink width into the length of the ink mesh's normal.
//
// Forms (power-ups): every hero has its own FormLook. Actor.form points to it. The shared materials read it per object,
// so a hero can change hair, eyes, skin and glow at any time without new shaders.
import * as THREE from 'three/webgpu'
import {
  attribute, dot, float, floor, fract, max, min, mix, modelViewMatrix, normalLocal, normalView, normalize, output, positionGeometry, positionLocal, positionViewDirection,
  saturate, select, sin, smoothstep, sqrt, step, texture, uniform, uv, vec3, vec4,
} from 'three/tsl'

type F = THREE.Node<'float'>
type V3 = THREE.Node<'vec3'>
type V4 = THREE.Node<'vec4'>
type Direct = { lightDirection: V3; lightColor: V3; reflectedLight: { directDiffuse: { addAssign(x: unknown): void } } }
type Ctx = { context: { irradiance: V3; reflectedLight: { indirectDiffuse: { addAssign(x: unknown): void } } } }

/** Colours of a power-up form. Every mix is 0 by default (the normal look). 1 = full. Glow may go over 1. */
export type FormLook = {
  /** hair and brows are tinted to this colour (light and dark of the locks stay) */
  hair: THREE.Color
  hairMix: number
  /** the iris takes this colour and shines */
  eye: THREE.Color
  eyeMix: number
  /** marks, runes and burning cloth take this colour and shine more; a thin aura of it shows on the outline of the whole body */
  glow: THREE.Color
  glowMix: number
  /** the skin is tinted to this colour */
  skin: THREE.Color
  skinMix: number
  /** 0..1: white-hot flash of the whole body (hits use it; it is set by Actor every frame) */
  flash: number
  /** 0..1: this much of the body has turned into his element. burn: the bright edge of the holes */
  gone: number
  burn: THREE.Color
}
export const neutralForm = (): FormLook => ({
  hair: new THREE.Color(1, 1, 1), hairMix: 0, eye: new THREE.Color(1, 1, 1), eyeMix: 0, glow: new THREE.Color(1, 1, 1), glowMix: 0, skin: new THREE.Color(1, 1, 1), skinMix: 0, flash: 0, gone: 0, burn: new THREE.Color(1, 0.5, 0.1),
})
const NEUTRAL = neutralForm()

/** One vec4 (colour, amount) that is read from the drawn mesh's own form. */
function perHero(read: (f: FormLook, o: THREE.Vector4) => void): V4 {
  const u = uniform(new THREE.Vector4())
  return u.onObjectUpdate(({ object }) => {
    read((object?.userData['form'] as FormLook | undefined) ?? NEUTRAL, u.value)
  }) as unknown as V4
}
const FORM = {
  hair: perHero((f, o) => o.set(f.hair.r, f.hair.g, f.hair.b, f.hairMix)),
  eye: perHero((f, o) => o.set(f.eye.r, f.eye.g, f.eye.b, f.eyeMix)),
  glow: perHero((f, o) => o.set(f.glow.r, f.glow.g, f.glow.b, f.glowMix)),
  skin: perHero((f, o) => o.set(f.skin.r, f.skin.g, f.skin.b, f.skinMix)),
  misc: perHero((f, o) => o.set(f.flash, 0, 0, 0)),
  burn: perHero((f, o) => o.set(f.burn.r, f.burn.g, f.burn.b, f.gone)),
}
/** Soft noise 0..1 that sticks to the body: which piece goes first. */
const crumb = ((): F => {
  const p = positionGeometry
  const a = sin(p.x.mul(17).add(sin(p.y.mul(13)).mul(1.7))).mul(sin(p.y.mul(16).add(sin(p.z.mul(15)).mul(1.9)))).mul(sin(p.z.mul(19).add(sin(p.x.mul(11)).mul(1.3))))
  const b = sin(p.x.mul(61).add(p.y.mul(37))).mul(sin(p.y.mul(53).sub(p.z.mul(47)))).mul(sin(p.z.mul(59).add(p.x.mul(31))))
  return saturate(a.mul(0.46).add(b.mul(0.07)).add(0.5)) as unknown as F
})()
/** > 0: this piece is still there */
const left = crumb.sub(FORM.burn.a.mul(1.12).sub(0.06)) as unknown as F
const ember = (): V3 => FORM.burn.rgb.mul(smoothstep(0.13, 0.0, left)).mul(step(0.001, FORM.burn.a)).mul(3.2) as unknown as V3
/** Holes in the body, in its shadow too. */
function fades<T extends THREE.NodeMaterial>(m: T): T {
  m.maskNode = (FORM.burn.a.lessThan(0.001) as unknown as { or(x: unknown): THREE.Node }).or(left.greaterThan(0)) as never
  return m
}

const paint = attribute('color', 'vec4') as unknown as { rgb: V3; a: F }
const packed = (paint.a as F).mul(6) as unknown as F
/** 1 when the vertex class is k: cloth 0, skin 1, hair 2, glow 3, ice 4, metal 5 */
const is = (k: number): F => (step(k - 0.5, floor(packed)) as unknown as F).mul(step(floor(packed), k + 0.5)) as unknown as F
const baked = saturate(fract(packed).sub(0.05).div(0.9)) as unknown as F
const linear = (c: V3): V3 => {
  const l = c.mul(c).mul(c.mul(0.22).add(0.78)) as unknown as V3
  // the lights and the tone curve add colour of their own: take a little out first (less for warm paint)
  return mix(vec3(dot(l, vec3(0.3, 0.55, 0.15))), l, mix(float(0.80), float(1), smoothstep(0.0, 0.08, l.x.sub(l.z)))) as unknown as V3
}
const lum = (c: V3): F => dot(c, vec3(0.3, 0.55, 0.15)) as unknown as F
/** Tint that keeps the painted light and dark. */
const tint = (c: V3, to: V4, mid: number): V3 => mix(c, to.rgb.mul(lum(c).div(mid).mul(0.85).add(0.15)), saturate(to.a)) as unknown as V3
const edge = saturate(float(1).sub(saturate(dot(normalView, positionViewDirection)))) as unknown as F

type Surface = { albedo: V3; light: F; skin: F; hair: F; ice: F; metal: F; wobble: F; flat: boolean; /** more light in the shade: a face must be readable */ fill?: number }

class CelLighting extends THREE.LightingModel {
  constructor(private s: Surface) {
    super()
  }

  override direct(d: unknown): void {
    const { lightDirection, lightColor: raw, reflectedLight } = d as Direct
    // the golden sun would turn every red into orange: keep about half of its colour
    const lightColor = mix(vec3(dot(raw, vec3(0.3, 0.5, 0.2))), raw, 0.5)
    const { albedo, light, skin, hair, ice, metal, wobble, flat } = this.s
    if (flat) {
      reflectedLight.directDiffuse.addAssign(albedo.mul(lightColor).mul(0.2))
      return
    }
    const n = dot(normalView, lightDirection)
    // baked light moves the edge of the shadow: deep folds stay dark, open planes turn to the light early
    const m = n.add(light.sub(0.72).mul(0.75)).add(wobble)
    const lit = smoothstep(-0.012, 0.018, m)
    const top = smoothstep(0.62, 0.66, m)
    const warm = smoothstep(-0.10, 0.0, m).mul(smoothstep(0.13, 0.02, m))
    const skinWarm = vec3(0.30, 0.05, 0.02).mul(warm).mul(skin)
    const clothWarm = vec3(0.07, 0.02, 0.0).mul(warm).mul(skin.oneMinus())
    // rim: the outline on the side of the sun, stronger when the sun stands behind the hero
    const L = lightDirection as V3
    const side = dot(normalView.xy, normalize(L.xy.add(0.0001)))
    const behind = saturate(L.z.negate().mul(0.8).add(0.35))
    const rim = smoothstep(0.60, 0.66, edge).mul(smoothstep(0.15, 0.45, side)).mul(behind.mul(0.75).add(0.22)).mul(light.mul(0.8).add(0.2))
    const half = normalize(lightDirection.add(positionViewDirection as unknown as V3))
    const h = saturate(dot(normalView, half))
    // hair: a band of light with teeth across every lock, as painted in anime. It slides a little with the view and the light
    const along = uv().x, across = uv().y
    const slide = dot(normalView, vec3(L.x.mul(0.3), 1, 0.4)).mul(0.10)
    const at = along.sub(float(0.40).sub(slide)).sub(across.sub(0.4).abs().mul(0.22)).abs()
    // one cut shape per lock: wide in the middle, pointed at the edges
    const wide = float(0.085).mul(float(1).sub(across.sub(0.4).abs().mul(2.3))).max(0.0)
    const ring = smoothstep(0.0, 0.012, wide.sub(at)).mul(smoothstep(0.35, 0.5, dot(normalView, vec3(L.x.mul(0.3), 0.55, 0.75)))).mul(smoothstep(0.45, 0.6, light)).mul(lit.mul(0.75).add(0.25)).mul(hair)
    const shine = smoothstep(0.93, 0.94, h).mul(ice).mul(1.3)
      .add(smoothstep(0.80, 0.82, h).mul(0.35).add(smoothstep(0.955, 0.965, h).mul(1.2)).mul(metal))
    const c = albedo.mul(vec3(lit.mul(0.87).add(top.mul(0.13))).add(clothWarm).add(skinWarm))
      .add(albedo.mul(0.9).add(0.05).mul(rim.add(shine)))
      .add(albedo.mul(1.05).add(0.035).mul(ring))
    reflectedLight.directDiffuse.addAssign(c.mul(lightColor).mul(0.235))
  }

  override indirect(b: unknown): void {
    const { irradiance, reflectedLight } = (b as Ctx).context
    const { albedo, light, skin, flat } = this.s
    // shadows keep their colour: a little more saturated than the paint, cool on cloth, warm on skin
    const rich = albedo.mul(mix(vec3(1), albedo.div(max(max(albedo.x, albedo.y), max(albedo.z, 0.02))), 0.30))
    const shade = mix(vec3(0.95, 0.90, 1.06), vec3(1.20, 0.90, 0.88), skin)
    // second step: where little sky is seen
    const deep = flat ? float(1) : smoothstep(0.30, 0.42, light).mul(0.26).add(0.74)
    // light that comes back from the ground
    const up = vec3(0.16, 0.12, 0.08).mul(smoothstep(-0.35, -0.75, normalView.y)).mul(flat ? 0 : 1)
    reflectedLight.indirectDiffuse.addAssign(irradiance.mul(rich).mul(shade.add(up)).mul(deep).mul(0.56 * (this.s.fill ?? 1)))
  }
}

/**
 * The neutral tone mapping takes the smallest channel out of dark colours, which turns navy into royal blue and moss into neon green.
 * This adds the same amount back first, so a colour in the game is the colour on the reference sheet.
 */
function keepHue(): V4 {
  const flash = FORM.misc.x as unknown as F
  const c = max(mix(output.rgb, vec3(1.5, 1.42, 1.3), flash), 0) as unknown as V3
  const lo = min(min(c.x, c.y), c.z)
  const add = select(lo.lessThan(0.04), sqrt(lo).mul(0.4).sub(lo), float(0.04))
  return vec4(c.add(add.mul(0.9)) as never, output.a) as unknown as V4
}

class CelMaterial extends THREE.MeshToonNodeMaterial {
  surface!: Surface
  override setupLightingModel(): THREE.LightingModel {
    return new CelLighting(this.surface)
  }
}

export type HeroMaterials = { body: THREE.Material; face: (map: THREE.Texture) => THREE.Material; eyes: (map: THREE.Texture) => THREE.Material; ink: THREE.Material }

const zero = float(0) as unknown as F
const aura = (): V3 => FORM.glow.rgb.mul(FORM.glow.a).mul(smoothstep(0.45, 0.95, edge)).mul(0.55) as unknown as V3

function bodyMaterial(): THREE.Material {
  const m = new CelMaterial()
  m.outputNode = keepHue() as never
  const skin = is(1), hair = is(2), glow = is(3), ice = is(4), metal = is(5)
  const cloth = is(0)
  // brush work: slow waves in the rest pose, so they stick to the cloth
  const p = positionGeometry as unknown as V3
  const wave = sin(p.y.mul(61).add(sin(p.x.mul(47)).mul(1.7))).mul(sin(p.z.mul(53).add(p.x.mul(31)).add(sin(p.y.mul(23)).mul(1.4)))) as unknown as F
  const fine = sin(p.y.mul(310).add(p.x.mul(190))).mul(sin(p.z.mul(270).sub(p.x.mul(230)))) as unknown as F
  let rgb = linear(paint.rgb)
  // hair: fine painted strands that run along the lock
  const a = uv().y, along = uv().x
  const strand = smoothstep(0.055, 0.02, a.sub(0.36).sub(along.mul(0.10)).abs()).mul(smoothstep(0.30, 0.5, along))
    .max(smoothstep(0.045, 0.015, a.sub(0.67).add(along.mul(0.08)).abs()).mul(smoothstep(0.12, 0.3, along)).mul(smoothstep(0.75, 0.5, along)))
  rgb = rgb.mul(float(1).sub(strand.mul(hair).mul(0.20))) as unknown as V3
  rgb = mix(rgb, tint(rgb, FORM.hair, 0.16), hair) as unknown as V3
  rgb = mix(rgb, tint(rgb, FORM.skin, 0.42), skin) as unknown as V3
  rgb = rgb.mul(float(1).add(wave.mul(0.045).add(fine.mul(0.03)).mul(cloth))) as unknown as V3
  const marks = mix(rgb, FORM.glow.rgb.mul(lum(rgb).mul(0.7).add(0.45)), saturate(FORM.glow.a)) as unknown as V3
  const albedo = rgb.mul(glow.oneMinus()) as unknown as V3
  m.surface = { albedo, light: baked, skin, hair, ice, metal, wobble: wave.mul(0.045).mul(cloth.add(hair.mul(0.4))) as unknown as F, flat: false }
  m.colorNode = vec4(albedo as never, 1)
  m.emissiveNode = marks.mul(glow).mul(FORM.glow.a.mul(1.3).add(1.7)).add(rgb.mul(ice).mul(edge.mul(edge).mul(0.75).add(0.16))).add(aura()).add(ember()) as never
  return fades(m)
}

/** The iris sits in this part of the eye picture (u from, v to); see Hero.head in tools/make-heroes.py. */
const IRIS = [0.5, 0.25] as const

function faceMaterial(map: THREE.Texture, flat: boolean): THREE.Material {
  const m = new CelMaterial({ alphaTest: flat ? 0.45 : 0 })
  const t = texture(map, uv()) as unknown as V4 & { a: F }
  let albedo = t.rgb as unknown as V3
  if (flat) {
    const iris = step(IRIS[0], uv().x).mul(step(uv().y, IRIS[1])) as unknown as F
    const lit = FORM.eye.rgb.mul(lum(albedo).mul(1.5).add(0.12)) as unknown as V3
    albedo = mix(albedo, lit, iris.mul(saturate(FORM.eye.a))) as unknown as V3
    // the brows live in the lower right corner of the picture and go with the hair
    const brow = step(0.5, uv().x).mul(step(0.75, uv().y)) as unknown as F
    albedo = mix(albedo, tint(albedo, FORM.hair, 0.16), brow) as unknown as V3
    // the white of the eye is skin colour of light, not a lamp
    const white = step(uv().x, IRIS[0]).mul(step(uv().y, IRIS[1])) as unknown as F
    albedo = albedo.mul(float(1).sub(white.mul(0.20))) as unknown as V3
    m.emissiveNode = lit.mul(iris).mul(FORM.eye.a).mul(1.6).add(ember()) as never
    m.side = THREE.DoubleSide
  } else {
    // paint darker than the skin (lines, brows) keeps its colour
    albedo = tint(albedo, FORM.skin, 0.42)
    m.emissiveNode = aura().add(ember()) as never
  }
  m.colorNode = vec4(albedo as never, t.a)
  // the face reads its baked light from the alpha of the picture (1 = open)
  m.surface = { albedo, light: (flat ? float(1) : float(0.8)) as unknown as F, skin: float(1) as unknown as F, hair: zero, ice: zero, metal: zero, wobble: zero, flat, fill: flat ? 1 : 1.3 }
  m.outputNode = keepHue() as never
  return fades(m)
}

function inkMaterial(): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide })
  const z = modelViewMatrix.mul(vec4(positionLocal, 1)).z.negate()
  const w = z.mul(INK).clamp(0.0014, 0.02)
  // the length of the normal is the width of the line at this place
  m.positionNode = positionLocal.add(normalLocal.mul(w)) as never
  const c = mix(linear(paint.rgb), tint(linear(paint.rgb), FORM.hair, 0.16), is(2)) as unknown as V3
  m.colorNode = vec4(c.mul(0.13).add(vec3(0.007, 0.003, 0.006)) as never, 1)
  return fades(m)
}
const INK = uniform(0.0019)

let shared: HeroMaterials | null = null
/** All heroes share one body, one ink and per-texture face materials, so there are few shader programs. */
export function heroMaterials(): HeroMaterials {
  return (shared ??= { body: bodyMaterial(), face: t => faceMaterial(t, false), eyes: t => faceMaterial(t, true), ink: inkMaterial() })
}

/** Gives a loaded hero scene its materials. */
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

/** Every mesh of one hero reads this form. */
export function wearForm(scene: THREE.Object3D, form: FormLook): void {
  scene.traverse(o => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.userData['form'] = form
  })
}
