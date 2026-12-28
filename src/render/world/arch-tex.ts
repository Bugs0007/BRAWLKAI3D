// Surface library for buildings, breakable chunks and props: one texture array (painted in code) and one material.
// Every vertex carries a layer number, so a whole region of the map is a single draw call.
import { Boom, boomNode, vBurn } from './arch-boom'
import * as THREE from 'three/webgpu'
import { GroundMap, nz } from './nature-common'
import { positionWorld, type N } from './nature-tsl'
import { marks, pushV } from './react-field'
import { reactSurface } from './react-look'
import { abs, attribute, cross, dot, float, inverseSqrt, max, mix, normalize, normalView, normalWorldGeometry, positionLocal, positionView, positionViewDirection, select, sin, smoothstep, step, texture, time, uv, varying, vec2, vec3 } from 'three/tsl'

/** Texture layers. One texture repeat covers 2 m. */
export const L = { PAINT: 0, WOOD: 1, PLANK: 2, PLASTER: 3, BLOCK: 4, STONE: 5, TILE: 6, BRICK: 7, CLOTH: 8, CRACK: 9, GOLD: 10, GLOW: 11 } as const
const N = 12
const S = 256

type F = THREE.Node<'float'>
type V2 = THREE.Node<'vec2'>
type V3 = THREE.Node<'vec3'>

// --- painting -------------------------------------------------------------------------------------
const lat = new Float32Array(65536)
{
  let s = 1234567
  for (let i = 0; i < lat.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    lat[i] = s / 4294967296
  }
}
const hash = (x: number, y: number, k: number): number => lat[((x * 73 + y * 1571 + k * 6271) & 65535)]!
/** Tileable value noise: px, py = cells per texture. */
function noise(u: number, v: number, px: number, py: number, k: number): number {
  const x = u * px, y = v * py
  const x0 = Math.floor(x), y0 = Math.floor(y)
  let fx = x - x0, fy = y - y0
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  const xa = ((x0 % px) + px) % px, xb = (xa + 1) % px, ya = ((y0 % py) + py) % py, yb = (ya + 1) % py
  const a = hash(xa, ya, k), b = hash(xb, ya, k), c = hash(xa, yb, k), d = hash(xb, yb, k)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
const fbm = (u: number, v: number, p: number, k: number): number => noise(u, v, p, p, k) * 0.55 + noise(u, v, p * 2, p * 2, k + 1) * 0.3 + noise(u, v, p * 4, p * 4, k + 2) * 0.15
const sm = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Distance to the edge of a cell, 0 at the joint, 1 inside; w = joint width in cells. */
const cell = (f: number, w: number): number => sm(0, w, Math.min(f, 1 - f))

/** out: r, g, b (multiplier, 1 = unchanged), height 0..1, roughness */
type Px = [number, number, number, number, number]
const o: Px = [1, 1, 1, 0.5, 0.9]
const put = (v: number, warm: number, h: number, rough: number): void => {
  o[0] = v * (1 + warm)
  o[1] = v
  o[2] = v * (1 - warm)
  o[3] = h
  o[4] = rough
}

const PAINTERS: ((u: number, v: number) => void)[] = [
  // PAINT: lacquer with soft vertical brush streaks
  (u, v) => {
    const s = noise(u, v, 48, 3, 3) * 0.6 + noise(u, v, 96, 6, 4) * 0.4
    const b = fbm(u, v, 4, 5)
    put(0.86 + 0.16 * b - 0.07 * (1 - s), 0.02 * (b - 0.5), 0.5 + 0.12 * s, 0.42 + 0.2 * s)
  },
  // WOOD: one beam, grain along v
  (u, v) => {
    const w = u + 0.05 * noise(u, v, 4, 2, 9)
    const g = noise(w, v, 40, 2, 10) * 0.6 + noise(w, v, 90, 5, 11) * 0.4
    const line = sm(0.42, 0.5, g) * (1 - sm(0.5, 0.6, g))
    const b = fbm(u, v, 3, 12)
    put(0.8 + 0.2 * b - 0.22 * line, 0.05 * (b - 0.4), 0.6 + 0.2 * g - 0.4 * line, 0.8)
  },
  // PLANK: boards 0.4 m wide, grain along v
  (u, v) => {
    const k = Math.floor(u * 5)
    const f = u * 5 - k
    const off = hash(k, 3, 20)
    const vv = (v + off) % 1
    const g = noise(u, vv, 60, 3, 21 + k) * 0.7 + noise(u, vv, 120, 7, 22) * 0.3
    const line = sm(0.42, 0.5, g) * (1 - sm(0.5, 0.58, g))
    const butt = sm(0, 0.006, Math.abs(vv - 0.5))
    const seam = cell(f, 0.09) * butt
    const nail = sm(0.02, 0.012, Math.hypot(f - 0.5, (vv - 0.5) * 5 - 0.12) * 0.4)
    const tone = 0.8 + 0.2 * hash(k + (vv > 0.5 ? 7 : 0), 5, 23)
    put((tone - 0.14 * line) * (0.42 + 0.58 * seam) * (1 - 0.5 * nail), 0.05 * (hash(k, 8, 24) - 0.4), (0.35 + 0.4 * seam) + 0.12 * g - 0.15 * line, 0.85)
  },
  // PLASTER: soft clouds, trowel strokes, a few hair cracks
  (u, v) => {
    const b = fbm(u, v, 3, 30)
    const t = noise(u + 0.1 * b, v, 10, 26, 33)
    put(0.88 + 0.14 * b - 0.03 * t, 0.035 * (b - 0.5), 0.5 + 0.18 * t + 0.1 * b, 0.95)
  },
  // BLOCK: masonry, rows of 0.5 m
  (u, v) => {
    const r = Math.floor(v * 4)
    const fv = v * 4 - r
    const uu = (u + (r % 2) * 0.25 + 0.04 * hash(r, 1, 40)) % 1
    const n = 2 + (r % 2)
    const c = Math.floor(uu * n)
    const fu = uu * n - c
    const wob = (noise(u, v, 24, 24, 41) - 0.5) * 0.05
    const e = Math.min(cell(fu + wob, 0.045 * (n / 2)), cell(fv + wob, 0.09))
    const tone = 0.8 + 0.22 * hash(c + r * 5, r, 42)
    const b = fbm(u, v, 6, 43)
    put(tone * (0.5 + 0.5 * e) * (0.88 + 0.16 * b), 0.05 * (hash(c, r, 44) - 0.5), 0.15 + 0.7 * e + 0.15 * b, 0.95)
  },
  // STONE: smooth carved stone with chips
  (u, v) => {
    const b = fbm(u, v, 4, 50)
    const chip = sm(0.78, 0.88, noise(u, v, 13, 13, 53))
    const spk = noise(u, v, 90, 90, 54)
    put(0.84 + 0.18 * b - 0.07 * chip + 0.05 * (spk - 0.5), 0.03 * (b - 0.5), 0.6 + 0.2 * b - 0.2 * chip, 0.92)
  },
  // TILE: flat roof tiles in overlapping courses; v runs down the slope
  (u, v) => {
    const r = Math.floor(v * 6)
    const f = v * 6 - r
    const uu = (u + (r % 2) * 0.05) * 10
    const c = Math.floor(uu)
    const fu = uu - c
    const lip = sm(0.82, 0.98, f)
    const tone = 0.76 + 0.26 * hash(c % 10, r, 60)
    const shade = 0.55 + 0.45 * sm(0, 0.22, f)
    put(tone * shade * (0.75 + 0.25 * cell(fu, 0.12)) * (1 + 0.12 * lip), 0.03 * (hash(c % 10, r, 61) - 0.5), 0.2 + 0.7 * f * cell(fu, 0.1), 0.62)
  },
  // BRICK
  (u, v) => {
    const r = Math.floor(v * 12)
    const fv = v * 12 - r
    const uu = u * 5 + (r % 2) * 0.5
    const c = Math.floor(uu) % 5
    const fu = uu - Math.floor(uu)
    const e = Math.min(cell(fu, 0.06), cell(fv, 0.13))
    put((0.72 + 0.3 * hash(c, r, 70)) * (0.55 + 0.45 * e), 0.05 * (hash(c, r, 71) - 0.5), 0.2 + 0.7 * e, 0.95)
  },
  // CLOTH
  (u, v) => {
    const b = fbm(u, v, 3, 80)
    const w = noise(u, v, 100, 100, 81)
    put(0.86 + 0.14 * b + 0.06 * (w - 0.5), 0, 0.5 + 0.15 * w, 1)
  },
  // CRACK: r = distance to a crack (dark = crack), used for damage
  (u, v) => {
    let d1 = 9, d2 = 9
    const p = 7
    const x = u * p, y = v * p
    const xi = Math.floor(x), yi = Math.floor(y)
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = (xi + i + p) % p, cy = (yi + j + p) % p
      const dx = xi + i + hash(cx, cy, 90) - x, dy = yi + j + hash(cx, cy, 91) - y
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < d1) {
        d2 = d1
        d1 = d
      } else if (d < d2) d2 = d
    }
    const e = d2 - d1 + (noise(u, v, 40, 40, 92) - 0.5) * 0.12
    put(sm(0, 0.35, e), 0, sm(0, 0.12, e), noise(u, v, 5, 5, 93))
  },
  // GOLD: hammered metal
  (u, v) => {
    const b = fbm(u, v, 14, 100)
    put(0.78 + 0.34 * b, 0.04 * (b - 0.5), b, 0.3 + 0.2 * b)
  },
  // GLOW: paper with fibres
  (u, v) => {
    const b = fbm(u, v, 5, 110)
    const f = noise(u, v, 60, 9, 113)
    put(0.82 + 0.2 * b - 0.08 * f, 0.03, 0.5, 1)
  },
]

let arrays: { color: THREE.DataArrayTexture; normal: THREE.DataArrayTexture } | null = null
function buildArrays(): { color: THREE.DataArrayTexture; normal: THREE.DataArrayTexture } {
  if (arrays) return arrays
  const c = new Uint8Array(S * S * N * 4)
  const n = new Uint8Array(S * S * N * 4)
  const h = new Float32Array(S * S)
  const strength = [0.6, 1.6, 2.4, 1.0, 3.4, 1.5, 3.2, 3, 0.6, 3, 1.6, 0.3]
  for (let l = 0; l < N; l++) {
    const paint = PAINTERS[l]!
    const base = l * S * S * 4
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      paint((x + 0.5) / S, (y + 0.5) / S)
      const k = base + (y * S + x) * 4
      c[k] = Math.min(255, o[0] * 232)
      c[k + 1] = Math.min(255, o[1] * 232)
      c[k + 2] = Math.min(255, o[2] * 232)
      c[k + 3] = Math.min(255, o[4] * 255)
      h[y * S + x] = o[3]
    }
    const st = strength[l]!
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (h[y * S + ((x + S - 1) % S)]! - h[y * S + ((x + 1) % S)]!) * st
      const dy = (h[((y + S - 1) % S) * S + x]! - h[((y + 1) % S) * S + x]!) * st
      const q = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      const k = base + (y * S + x) * 4
      n[k] = (dx * q * 0.5 + 0.5) * 255
      n[k + 1] = (dy * q * 0.5 + 0.5) * 255
      n[k + 2] = (q * 0.5 + 0.5) * 255
      n[k + 3] = h[y * S + x]! * 255
    }
  }
  const make = (d: Uint8Array, srgb: boolean): THREE.DataArrayTexture => {
    const t = new THREE.DataArrayTexture(d as Uint8Array<ArrayBuffer>, S, S, N)
    t.format = THREE.RGBAFormat
    t.type = THREE.UnsignedByteType
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = true
    t.anisotropy = 4
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.needsUpdate = true
    return t
  }
  arrays = { color: make(c, true), normal: make(n, false) }
  return arrays
}

/** Tangent-space normal with any uv node (the built-in normalMap only knows the uv attribute). */
function bump(uvn: V2, n: V3): V3 {
  const q0 = positionView.dFdx(), q1 = positionView.dFdy()
  const s0 = uvn.dFdx(), s1 = uvn.dFdy()
  const q1p = cross(q1, normalView), q0p = cross(normalView, q0)
  const T = q1p.mul(s0.x).add(q0p.mul(s1.x))
  const B = q1p.mul(s0.y).add(q0p.mul(s1.y))
  const k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-12))
  return normalize(T.mul(k).mul(n.x).add(B.mul(k).mul(n.y)).add(normalView.mul(n.z))) as unknown as V3
}

export type SurfaceIn = { uv: V2; layer: F; color: V3; damage?: F; burn?: F; seed?: F; glowPulse?: F }

/** Plug the surface library into a node material. */
export function surface(mat: THREE.MeshStandardNodeMaterial, s: SurfaceIn): void {
  const { color, normal } = buildArrays()
  const layer = s.layer.add(0.5).floor().toInt()
  const t = texture(color, s.uv).depth(layer)
  const nt = texture(normal, s.uv).depth(layer)
  let c = t.rgb.mul(1.1).mul(s.color) as unknown as V3
  let rough = t.a as unknown as F
  const glow = step(10.5, s.layer) as unknown as F
  let emissive = c.mul(glow) as unknown as V3
  c = mix(c, c.mul(0.35), glow) as unknown as V3
  let nrm = nt.xyz.mul(2).sub(1) as unknown as V3
  if (s.damage && s.burn && s.seed) {
    const cr = texture(color, s.uv.mul(0.9).add(vec2(s.seed.mul(3.7), s.seed.mul(1.9)))).depth(float(L.CRACK).toInt())
    const open = smoothstep(cr.r.mul(0.95).add(0.02), cr.r.add(0.12), s.damage.mul(0.62))
    c = mix(c, c.mul(vec3(0.2, 0.17, 0.2)), open.mul(0.9)) as unknown as V3
    // burning: black char, bright ember lines in the cracks, a glow that runs along the edge
    const char = smoothstep(cr.a.mul(0.6), cr.a.mul(0.6).add(0.25), s.burn)
    c = mix(c, vec3(0.035, 0.028, 0.03), char.mul(0.92)) as unknown as V3
    const ember = smoothstep(0.32, 0.0, cr.r).mul(char).add(char.mul(float(1).sub(char)).mul(2.2))
    emissive = emissive.add(vec3(3.4, 0.85, 0.12).mul(ember).mul(s.glowPulse ?? float(1))) as unknown as V3
    emissive = emissive.mul(float(1).sub(open.mul(0.7))) as unknown as V3
    rough = mix(rough, float(1), char) as unknown as F
  }
  mat.colorNode = c
  mat.roughnessNode = rough
  mat.metalnessNode = float(0)
  mat.emissiveNode = emissive
  nrm = mix(nrm, vec3(0, 0, 1), glow) as unknown as V3
  mat.normalNode = bump(s.uv, nrm)
}

let still: THREE.MeshStandardNodeMaterial | null = null
/** Material of merged buildings: attributes uv (texture repeats), color, lay (layer). */
export function archMaterial(): THREE.MeshStandardNodeMaterial {
  if (still) return still
  still = new THREE.MeshStandardNodeMaterial()
  surface(still, { uv: uv() as unknown as V2, layer: varying(attribute<'float'>('lay', 'float')) as unknown as F, color: varying(attribute<'vec3'>('color', 'vec3')) as unknown as V3 })
  reactWalls(still)
  charred(still)
  still.userData.boom = Boom.current !== null
  still.positionNode = boomNode(positionLocal as unknown as N, true)
  return still
}

/** Burning wood: a glowing front eats over it, behind the front it is black with embers in it (Ruin.fire). */
function charred(m: THREE.MeshStandardNodeMaterial): void {
  const p = positionWorld as N, flat = vec2(p.x.add(p.z.mul(0.8)), p.y) as N
  const c0 = m.colorNode as N, e0 = m.emissiveNode as N
  const far = (abs(vBurn) as N).mul(1.7) as N, on = step(0.00005, vBurn as never) as unknown as N
  const n = (nz(flat.mul(0.16)) as N).r.mul(0.75).add((nz(flat.mul(0.6)) as N).r.mul(0.3)) as N
  const k = far.sub(n.mul(0.7)) as N
  const any = step(0.0001, abs(vBurn) as never) as unknown as N
  const black = smoothstep(-0.02, 0.07, k).mul(any) as N
  const beat = sin(time.mul(5).add(n.mul(30))).mul(0.25).add(0.8) as unknown as N
  const front = smoothstep(-0.03, 0.015, k).mul(smoothstep(0.09, 0.02, k)).mul(0.95) as N
  // embers: thin lines in the black wood, they go out at the end
  const coal = smoothstep(0.07, 0.02, (nz(flat.mul(0.33)) as N).a).mul(smoothstep(0.03, 0.15, k)).mul(smoothstep(1.2, 0.5, k)).mul(0.5) as N
  m.colorNode = mix(c0 as never, vec3(0.03, 0.024, 0.024), black.mul(0.94) as never)
  m.emissiveNode = (e0.mul(black.oneMinus()) as N).add(vec3(2.6, 0.6, 0.06).mul(front.add(coal).mul(beat).mul(on) as never)) as never
}

/** Walls and columns take soot, frost and water from the ground marks beside them; lamps flicker in a blast. */
function reactWalls(m: THREE.MeshStandardNodeMaterial): void {
  const map = GroundMap.current
  if (!map) return
  const p = positionWorld as N
  const low = smoothstep(4.2, 0.4, p.y.sub(varying(map.node(p.xz).x as never) as N)) as N
  const flat = vec2(p.x.add(p.z.mul(0.8)), p.y) as N
  const r = reactSurface(m.colorNode as N, (marks(p.xz) as N).mul(low), flat, nz(flat.mul(0.11)), nz(flat.mul(0.42)), { puddle: false, crack: true })
  const shake = varying((pushV(p.xz) as N).length() as never) as N
  m.colorNode = r.c
  m.emissiveNode = (m.emissiveNode as N).mul(lampFlicker(shake)).add(r.glow)
}
/** 1 when calm; dips and jumps while the air is pushed */
export const lampFlicker = (shake: N): N => {
  const k = (nz(vec2(time.mul(1.9) as never, 0.3)) as N).g as N
  return mix(float(1), smoothstep(0.3, 0.62, k).mul(1.5) as never, (shake.mul(1.6) as N).min(1)) as N
}

/** Material of a plain box that the sim makes during a match (earth wall, ice wall, wooden wall): pattern in world space. */
export function solidMaterial(kind: 'stone' | 'wood' | 'ice'): THREE.Material {
  const m = new THREE.MeshStandardNodeMaterial()
  const n = abs(normalWorldGeometry)
  const w = positionWorld
  const uvn = select(n.y.greaterThan(0.6), w.xz, select(n.x.greaterThan(0.6), w.zy, w.xy)).mul(0.5) as unknown as V2
  const up = smoothstep(-0.4, 1.4, positionLocal.y.add(0.6))
  if (kind === 'ice') {
    // clear blue core, white frost on the rim and in the cracks
    const { color } = buildArrays()
    const cr = texture(color, uvn.mul(0.8)).depth(float(L.CRACK).toInt()).r
    const rim = float(1).sub(max(dot(normalView, positionViewDirection), 0)).pow(2)
    const frost = float(1).sub(smoothstep(0.02, 0.35, cr)).mul(0.55).add(rim.mul(0.8))
    m.colorNode = mix(vec3(0.16, 0.5, 0.78), vec3(0.86, 0.97, 1), frost.min(1))
    m.emissiveNode = mix(vec3(0.02, 0.12, 0.22), vec3(0.2, 0.42, 0.5), frost.min(1))
    m.roughnessNode = float(0.12).add(frost.mul(0.4))
    m.opacityNode = float(0.72).add(frost.mul(0.28))
    m.transparent = true
    return m
  }
  surface(m, { uv: uvn, layer: float(kind === 'wood' ? L.PLANK : L.BLOCK) as unknown as F, color: (kind === 'wood' ? vec3(0.42, 0.22, 0.09) : vec3(0.5, 0.42, 0.34)).mul(up.mul(0.45).add(0.6)) as unknown as V3 })
  return m
}
