// Shared helpers for the scenery: seeded random numbers, one tileable noise texture, the baked zone map,
// the live ground texture (height, dug depth, slope) and a small mesh builder. Render only.
import * as THREE from 'three/webgpu'
import { abs, float, mix, normalWorldGeometry, positionWorld, smoothstep, step, texture, uniform, vec2, vec3, vec4 } from './nature-tsl'
import { COURT, edgeDist, heightAt, paved, pathDist, POND, SIZE, streamDist, TERRACE } from '../../data/maps/sky-temple-layout'
import { gorgeBed, iceDist, isleAt, isleEdge, ISLES, lavaDist, type Isle } from '../../data/maps/isles'
import type { Heightfield } from '../../sim/physics/geom'

export type { N } from './nature-tsl'
import type { N } from './nature-tsl'

export type Rng = () => number
export function rng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
export const sstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** seconds, shared by every scenery shader. Follows the game clock, so captures are repeatable. */
export const clock = uniform(0)
/** direction the wind blows to (xz) */
export const WIND = [0.83, 0.56] as const

// ---------------------------------------------------------------- noise
let noiseTex: THREE.DataTexture | null = null
/** Tileable 256 px noise. R large soft fbm, G fine fbm, B distance to a cell point, A random value of that cell. */
export function noise(): THREE.DataTexture {
  if (noiseTex) return noiseTex
  const S = 256
  const r = rng(77)
  const lattice = (n: number): Float32Array => Float32Array.from({ length: n * n }, () => r())
  const fbm = (base: number, oct: number): Float32Array => {
    const out = new Float32Array(S * S)
    let amp = 1
    for (let o = 0; o < oct; o++, amp *= 0.5) {
      const n = base << o, g = lattice(n), k = n / S
      for (let y = 0; y < S; y++) {
        const fy = y * k, iy = fy | 0, ty = fy - iy, sy = ty * ty * (3 - 2 * ty), y0 = iy * n, y1 = ((iy + 1) % n) * n
        for (let x = 0; x < S; x++) {
          const fx = x * k, ix = fx | 0, tx = fx - ix, sx = tx * tx * (3 - 2 * tx), x1 = (ix + 1) % n
          const a = g[y0 + ix]!, b = g[y0 + x1]!, c = g[y1 + ix]!, d = g[y1 + x1]!
          out[y * S + x]! += amp * (a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy)
        }
      }
    }
    let lo = 1e9, hi = -1e9
    for (const v of out) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
    for (let i = 0; i < out.length; i++) out[i] = clamp(((out[i]! - lo) / (hi - lo) - 0.5) * 1.25 + 0.5, 0, 1)
    return out
  }
  const A = fbm(4, 5), B = fbm(16, 4)
  const C = 16, cs = S / C
  const px = Float32Array.from({ length: C * C }, () => 0.15 + 0.7 * r()), py = Float32Array.from({ length: C * C }, () => 0.15 + 0.7 * r()), id = Float32Array.from({ length: C * C }, () => r())
  const data = new Uint8Array(S * S * 4)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const cx = (x / cs) | 0, cy = (y / cs) | 0
    let best = 9, bi = 0
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const q = ((cy + j + C) % C) * C + ((cx + i + C) % C)
      const dx = cx + i + px[q]! - x / cs, dy = cy + j + py[q]! - y / cs
      const d = dx * dx + dy * dy
      if (d < best) { best = d; bi = q }
    }
    const k = (y * S + x) * 4
    data[k] = A[y * S + x]! * 255
    data[k + 1] = B[y * S + x]! * 255
    data[k + 2] = clamp(Math.sqrt(best), 0, 1) * 255
    data[k + 3] = id[bi]! * 255
  }
  noiseTex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat)
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping
  noiseTex.magFilter = THREE.LinearFilter
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter
  noiseTex.generateMipmaps = true
  noiseTex.anisotropy = 4
  noiseTex.needsUpdate = true
  return noiseTex
}
/** noise sample in a fragment shader */
export const nz = (uv: N): N => texture(noise(), uv)
/** noise sample in a vertex shader (needs an explicit level) */
export const nzv = (uv: N): N => (texture(noise(), uv) as N).level(0)

// ---------------------------------------------------------------- zones
/** signed metres to the box edge, < 0 inside */
const boxDist = (x: number, z: number, b: { x: number; z: number; hx: number; hz: number }): number => {
  const dx = Math.abs(x - b.x) - b.hx, dz = Math.abs(z - b.z) - b.hz
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz)
}
export const courtDist = (x: number, z: number): number => Math.min(boxDist(x, z, COURT), boxDist(x, z, TERRACE), paved(x, z))
/** signed metres to the bank of the pond or the stream, < 0 in the bed. Forge: the lava. Crystal shrine: the frozen lake. */
export const bedDist = (x: number, z: number): number => {
  const a = (x - POND.x) / POND.rx, b = (z - POND.z) / POND.rz
  const id = isleAt(x, z).id
  if (id === 'gorge') return gorgeBed(x, z)
  if (id === 'forge') return lavaDist(x, z)
  if (id === 'crystal') return iceDist(x, z)
  return Math.min((Math.sqrt(a * a + b * b) - 1.02) * 9, streamDist(x, z) - 2)
}

const ZN = 768
export type Zones = { tex: THREE.DataTexture; path(x: number, z: number): number; bed(x: number, z: number): number; court(x: number, z: number): number; edge(x: number, z: number): number }
/** Distances to path, bed, edge and court in one texture. Linear filtering of a distance stays sharp when it is cut. */
export function bakeZones(): Zones {
  const n = ZN, k = SIZE / n
  const ch = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)]
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * k - SIZE / 2, z = (j + 0.5) * k - SIZE / 2, q = j * n + i
    ch[2]![q] = clamp(edgeDist(x, z), -2, 14)
    if (ch[2]![q]! < -1.5) { ch[0]![q] = 6; ch[1]![q] = 4; ch[3]![q] = 6; continue }
    ch[0]![q] = clamp(pathDist(x, z), -2, 6)
    ch[1]![q] = clamp(bedDist(x, z), -4, 4)
    ch[3]![q] = clamp(courtDist(x, z), -2, 6)
  }
  // round the hard ends of the path lines and of the stream
  const tmp = new Float32Array(n * n)
  const blur = (a: Float32Array, r: number): void => {
    for (const [from, to, s, t] of [[a, tmp, 1, n], [tmp, a, n, 1]] as const)
      for (let j = 0; j < n; j++) {
        let sum = 0
        for (let i = -r; i <= r; i++) sum += from[j * t + clamp(i, 0, n - 1) * s]!
        for (let i = 0; i < n; i++) {
          to[j * t + i * s] = sum / (2 * r + 1)
          sum += from[j * t + Math.min(n - 1, i + r + 1) * s]! - from[j * t + Math.max(0, i - r) * s]!
        }
      }
  }
  blur(ch[0]!, 3); blur(ch[0]!, 3); blur(ch[1]!, 2)
  const data = new Uint8Array(n * n * 4)
  const lo = [-2, -4, -2, -2], span = [8, 8, 16, 8]
  for (let q = 0; q < n * n; q++) for (let c = 0; c < 4; c++) data[q * 4 + c] = clamp(((ch[c]![q]! - lo[c]!) / span[c]!) * 255 + 0.5, 0, 255)
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat)
  tex.magFilter = tex.minFilter = THREE.LinearFilter
  tex.needsUpdate = true
  const at = (a: Float32Array) => (x: number, z: number): number => a[clamp(((z + SIZE / 2) / k) | 0, 0, n - 1) * n + clamp(((x + SIZE / 2) / k) | 0, 0, n - 1)]!
  return { tex, path: at(ch[0]!), bed: at(ch[1]!), edge: at(ch[2]!), court: at(ch[3]!) }
}
/** zone distances in metres: x path, y bed, z edge, w court */
export function zoneNode(z: Zones, xz: N): N {
  return (texture(z.tex, xz.div(SIZE).add(0.5)) as N).mul(vecZ(8, 8, 16, 8)).sub(vecZ(2, 4, 2, 2))
}
const vecZ = (a: number, b: number, c: number, d: number): N => vec4(a, b, c, d)

// ---------------------------------------------------------------- ground
/** Live copy of the sim's heightfield for shaders and placement. The void beyond the edge is filled with the rim height. */
export class GroundMap {
  readonly tex: THREE.DataTexture
  readonly w: number
  /** heights with the void filled in */
  readonly h: Float32Array
  readonly base: Float32Array
  private half: Uint16Array
  /** the map of the running match, for materials that are made elsewhere */
  static current: GroundMap | null = null
  constructor(private hf: Heightfield) {
    GroundMap.current = this
    const w = (this.w = hf.nx + 1)
    this.h = new Float32Array(w * w)
    this.base = new Float32Array(w * w)
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const x = hf.ox + i, z = hf.oz + j, q = j * w + i
      this.base[q] = hf.h[q]! > -20 ? heightAt(x, z) : this.rimHeight(x, z)
    }
    this.half = new Uint16Array(w * w * 4)
    this.tex = new THREE.DataTexture(this.half, w, w, THREE.RGBAFormat, THREE.HalfFloatType)
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter
    this.sync()
  }
  private rimHeight(x: number, z: number): number {
    const p = rimPoint(x, z, 1.2)
    return heightAt(p[0], p[1])
  }
  sync(): void {
    const { w, h, half, base, hf } = this
    const H = THREE.DataUtils.toHalfFloat
    for (let q = 0; q < h.length; q++) h[q] = hf.h[q]! > -20 ? hf.h[q]! : base[q]!
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i
      const dx = h[j * w + Math.min(w - 1, i + 1)]! - h[j * w + Math.max(0, i - 1)]!, dz = h[Math.min(w - 1, j + 1) * w + i]! - h[Math.max(0, j - 1) * w + i]!
      half[q * 4] = H(h[q]!)
      half[q * 4 + 1] = H(clamp(base[q]! - h[q]!, 0, 8))
      half[q * 4 + 2] = H(-dx / 2)
      half[q * 4 + 3] = H(-dz / 2)
    }
    this.tex.needsUpdate = true
  }
  /** ground height on the same triangles as the sim */
  at(x: number, z: number): number {
    const { w, h } = this
    const fx = clamp(x - this.hf.ox, 0, w - 1.001), fz = clamp(z - this.hf.oz, 0, w - 1.001)
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, q = j * w + i
    const a = h[q]!, b = h[q + 1]!, c = h[q + w]!, d = h[q + w + 1]!
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v)
  }
  /** x height, y dug depth, zw slope */
  node(xz: N): N {
    return (texture(this.tex, xz.sub(vec2(this.hf.ox, this.hf.oz)).add(0.5).div(this.w)) as N).level(0)
  }
}
/** the point of the nearest island, in the same direction from its centre, that is e metres inside the rim */
export function rimPoint(x: number, z: number, e: number, i: Isle = isleAt(x, z)): [number, number] {
  const u = x - i.x, v = z - i.z, d = Math.hypot(u, v) || 1, q = i.r * 0.9
  const r = isleEdge(i, i.x + (u / d) * q, i.z + (v / d) * q) + q - e
  return [i.x + (u / d) * r, i.z + (v / d) * r]
}
export { ISLES, isleAt, type Isle }

/** One value per island, chosen by the place. The islands stand in separate quarters of the map, so this is cheap. */
export function biome(xz: N, main: N, gorge: N, market: N, forge: N, crystal: N, arena: N): N {
  const px = step(0, xz.x), pz = step(0, xz.y)
  const out = mix(mix(crystal, forge, px), mix(gorge, market, px), pz)
  return mix(main, mix(out, arena, step(abs(xz.x), 24).mul(pz)), step(65, xz.length()))
}

/** Painterly meadow colour at a place. The ground and the grass blades use the same one, so blades melt into it. */
export function meadow(xz: N, sample: (uv: N) => N = nz): N {
  const a = sample(xz.mul(0.0117)), b = sample(xz.mul(0.043).add(0.37))
  let c: N = mix(vec3(0.062, 0.2, 0.026), vec3(0.16, 0.36, 0.034), smoothstep(0.28, 0.72, a.r))
  c = mix(c, vec3(0.3, 0.42, 0.05), smoothstep(0.55, 0.88, b.r).mul(0.65))
  c = mix(c, vec3(0.03, 0.15, 0.05), smoothstep(0.6, 0.9, a.g).mul(0.5))
  // gorge: deep jade moss. market: worn green. forge: ash and dead grass. crystal: snow. arena: dry gold
  const ash = mix(vec3(0.05, 0.043, 0.045), vec3(0.15, 0.105, 0.075), smoothstep(0.25, 0.8, b.r))
  const snow = mix(vec3(0.42, 0.55, 0.74), vec3(0.78, 0.84, 0.9), smoothstep(0.2, 0.65, a.r.mul(0.5).add(b.r.mul(0.5))))
  return biome(xz, c, c.mul(vec3(0.55, 0.82, 0.8)).add(vec3(0, 0.02, 0.012)), c.mul(vec3(0.92, 0.86, 0.9)), ash, snow, mix(c.mul(vec3(1.5, 0.95, 0.8)), vec3(0.4, 0.3, 0.12), 0.45))
}

// ---------------------------------------------------------------- mesh builder
export type P3 = readonly [number, number, number]
/** Collects coloured triangles. Normals are flat unless given. */
export class Mesher {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  tri(a: P3, b: P3, c: P3, ca: P3, cb: P3 = ca, cc: P3 = ca, n?: readonly [P3, P3, P3]): void {
    this.pos.push(...a, ...b, ...c)
    this.col.push(...ca, ...cb, ...cc)
    if (n) return void this.nor.push(...n[0], ...n[1], ...n[2])
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    const l = Math.hypot(x, y, z) || 1
    x /= l; y /= l; z /= l
    this.nor.push(x, y, z, x, y, z, x, y, z)
  }
  quad(a: P3, b: P3, c: P3, d: P3, ca: P3, cb: P3 = ca, cc: P3 = ca, cd: P3 = ca): void {
    this.tri(a, b, c, ca, cb, cc)
    this.tri(a, c, d, ca, cc, cd)
  }
  /** round smooth tube through points */
  tube(pts: P3[], rad: number[], segs: number, col: (t: number) => P3, wob = 0, r: Rng = () => 0.5): void {
    const rings: P3[][] = [], nors: P3[][] = []
    const f = new THREE.Vector3(), s = new THREE.Vector3(1, 0, 0), u = new THREE.Vector3()
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!
      f.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      if (Math.abs(f.dot(s)) > 0.95) s.set(0, 0, 1)
      s.addScaledVector(f, -f.dot(s)).normalize()
      u.crossVectors(f, s)
      const ring: P3[] = [], nr: P3[] = []
      for (let k = 0; k < segs; k++) {
        const th = (k / segs) * Math.PI * 2, c = Math.cos(th), d = Math.sin(th), q = rad[i]! * (1 + wob * (r() - 0.5))
        const n: P3 = [s.x * c + u.x * d, s.y * c + u.y * d, s.z * c + u.z * d]
        ring.push([pts[i]![0] + n[0] * q, pts[i]![1] + n[1] * q, pts[i]![2] + n[2] * q])
        nr.push(n)
      }
      rings.push(ring); nors.push(nr)
    }
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < segs; k++) {
      const l = (k + 1) % segs, A = rings[i]!, B = rings[i + 1]!, a = nors[i]!, b = nors[i + 1]!
      const c0 = col(i / (pts.length - 1)), c1 = col((i + 1) / (pts.length - 1))
      this.tri(A[k]!, A[l]!, B[l]!, c0, c0, c1, [a[k]!, a[l]!, b[l]!])
      this.tri(A[k]!, B[l]!, B[k]!, c0, c1, c1, [a[k]!, b[l]!, b[k]!])
    }
  }
  /** chunky stone: a sphere cut by random planes */
  rock(r: Rng, at: P3, size: P3, colour: P3, detail = 2, cuts = 11): void {
    const g = new THREE.IcosahedronGeometry(1, detail).getAttribute('position')
    const planes = Array.from({ length: cuts }, () => {
      const v = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize()
      return { v, d: 0.52 + r() * 0.32 }
    })
    const v = new THREE.Vector3(), P: P3[] = [], yaw = r() * 6.28, cy = Math.cos(yaw), sy = Math.sin(yaw)
    for (let i = 0; i < g.count; i++) {
      v.set(g.getX(i), g.getY(i), g.getZ(i))
      for (const p of planes) {
        const o = v.dot(p.v) - p.d
        if (o > 0) v.addScaledVector(p.v, -o * 0.94)
      }
      const x = v.x * size[0], z = v.z * size[2]
      P.push([at[0] + x * cy + z * sy, at[1] + v.y * size[1], at[2] - x * sy + z * cy])
    }
    for (let i = 0; i < P.length; i += 3) {
      const t = 0.88 + 0.12 * clamp((P[i]![1] - at[1]) / size[1], -1, 1)
      this.tri(P[i]!, P[i + 1]!, P[i + 2]!, [colour[0] * t, colour[1] * t, colour[2] * t])
    }
  }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    return g
  }
}
/** linear colour from hex, scaled */
export const rgb = (hex: number, k = 1): P3 => {
  const c = new THREE.Color(hex)
  return [c.r * k, c.g * k, c.b * k]
}
export const instances = (geo: THREE.BufferGeometry, mat: THREE.Material, list: { m: THREE.Matrix4; c?: THREE.Color }[], shadow: boolean): THREE.InstancedMesh => {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length))
  list.forEach((l, i) => {
    mesh.setMatrixAt(i, l.m)
    if (l.c) mesh.setColorAt(i, l.c)
  })
  mesh.count = list.length
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
export const place = (x: number, y: number, z: number, yaw: number, sx: number, sy = sx, sz = sx, tiltX = 0, tiltZ = 0): THREE.Matrix4 =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(tiltX, yaw, tiltZ)), _s.set(sx, sy, sz))

/** stone and earth: vertex colour, soft blotches, moss on the top faces */
export function stoneMaterial(moss: number, flat = false, top: P3 = [0.42, 0.95, 0.12]): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial({ vertexColors: true, flatShading: flat })
  const p: N = positionWorld
  const n = nz(vec2(p.x.add(p.z.mul(0.6)), p.y.mul(1.3).add(p.z.mul(0.35))).mul(0.09))
  const strata = nz(vec2(p.x.add(p.z).mul(0.004), p.y.mul(0.11)))
  let k: N = mix(float(0.74), float(1.2), n.r).mul(mix(float(0.86), float(1.1), strata.g))
  k = k.mul(mix(float(0.9), float(1.05), smoothstep(0.4, 0.6, n.g)))
  const tone: N = mix(vec3(1.06, 0.98, 0.9), vec3(0.9, 0.95, 1.1), n.r)
  let c: N = vec3(k).mul(tone)
  if (moss > 0) {
    // the vertex colour multiplies this node, so divide it out for the moss
    const up: N = smoothstep(0.42, 0.72, normalWorldGeometry.y.add(n.g.sub(0.5).mul(0.7)))
    c = mix(c, vec3(...top).mul(mix(float(0.8), float(1.4), n.r)), up.mul(moss))
  }
  m.colorNode = c
  return m
}
