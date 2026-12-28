// Shared by the forge, crystal and arena islands: the boxes of the map with their look, solid prisms that break into chunks,
// a ground skin that follows craters, and the materials for hot or snowy stone, crystal, lava, flames and weather.
// Reads the sim, never writes.
import * as THREE from 'three/webgpu'
import { BLOCKS, type Block } from '../../data/maps/districts'
import { isle, isleEdge, type IsleId } from '../../data/maps/isles'
import { STYLE } from '../../data/maps/sky-temple'
import { pathDist } from '../../data/maps/sky-temple-layout'
import { makeObb, type Obb } from '../../sim/physics/geom'
import type { P3 } from './arch-kit'
import { Boom, boomNode } from './arch-boom'
import { surface } from './arch-tex'
import type { WorldCtx } from './index'
import type { Breaks } from './isle-kit'
import { clock, GroundMap, type N, nz, rimPoint, rng } from './nature-common'
import { abs, attribute, cameraPosition, cameraWorldMatrix, cos, dot, float, fract, max, min, mix, normalize, normalWorldGeometry, positionLocal, positionWorld, pow, sin, smoothstep, step, transformNormalToView, varying, vec2, vec3, vec4 } from './nature-tsl'
import { marks } from './react-field'
import { reactSurface } from './react-look'

/** The boxes of one style on one island: index in level.geo.obbs, the box, and the entry of the map list. */
export function boxesOf(ctx: WorldCtx, region: string, style: string): { i: number; o: Obb; b: Block }[] {
  const obbs = ctx.level.geo.obbs
  return BLOCKS.filter(b => b.region === region && b.style === style).flatMap(b => {
    const i = STYLE.findIndex((s, k) => s === style && Math.abs(obbs[k]!.c.x - b.x) < 1e-3 && Math.abs(obbs[k]!.c.z - b.z) < 1e-3 && Math.abs(obbs[k]!.c.y - b.y) < 1e-3)
    // heavy things are many parts in the sim: here they are one shape
    return [{ i, o: i < 0 ? makeObb(-1, { x: b.x, y: b.y, z: b.z }, { x: b.hx, y: b.hy, z: b.hz }, b.yaw ?? 0, b.pitch ?? 0) : obbs[i]!, b }]
  })
}

// ---------------------------------------------------------------- closed prisms
const TC = new THREE.Color()
/** Closed solids with flat sides. Each one stays in one piece when Boom cuts the mesh. Same attributes as the mesh kit, plus `info`. */
export class Prisms {
  pos: number[] = []
  nor: number[] = []
  uv: number[] = []
  col: number[] = []
  lay: number[] = []
  /** x, y: metres to the two side edges. z: metres to the nearer end. w: seed */
  info: number[] = []
  idx: number[] = []
  private m = [1, 0, 0, 0, 1, 0, 0, 0, 1]
  private o: P3 = [0, 0, 0]
  private c: P3 = [1, 1, 1]
  layer = 5
  seed = 0
  /** same frame as makeObb: yaw about y, after pitch about x */
  at(x: number, y: number, z: number, yaw = 0, pitch = 0, roll = 0): this {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll)
    const f = (a: number, b: number, c: number): P3 => {
      const x1 = cr * a - sr * b, y1 = sr * a + cr * b, y2 = cp * y1 - sp * c, z2 = sp * y1 + cp * c
      return [cy * x1 + sy * z2, y2, -sy * x1 + cy * z2]
    }
    const X = f(1, 0, 0), Y = f(0, 1, 0), Z = f(0, 0, 1)
    this.m = [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]
    this.o = [x, y, z]
    return this
  }
  paint(hex: number, layer = 5, k = 1): this {
    TC.setHex(hex)
    this.c = [TC.r * k, TC.g * k, TC.b * k]
    this.layer = layer
    return this
  }
  private v(p: P3, n: P3, u: number, w: number, i: [number, number, number], k: number): number {
    const m = this.m
    this.pos.push(m[0]! * p[0] + m[1]! * p[1] + m[2]! * p[2] + this.o[0], m[3]! * p[0] + m[4]! * p[1] + m[5]! * p[2] + this.o[1], m[6]! * p[0] + m[7]! * p[1] + m[8]! * p[2] + this.o[2])
    this.nor.push(m[0]! * n[0] + m[1]! * n[1] + m[2]! * n[2], m[3]! * n[0] + m[4]! * n[1] + m[5]! * n[2], m[6]! * n[0] + m[7]! * n[1] + m[8]! * n[2])
    this.uv.push(u * 0.5, w * 0.5)
    this.col.push(this.c[0] * k, this.c[1] * k, this.c[2] * k)
    this.lay.push(this.layer)
    this.info.push(...i, this.seed)
    return this.pos.length / 3 - 1
  }
  /** Rings of points from the bottom to the top (same count, anticlockwise from above). A last ring of equal points makes a tip. shade: brightness per ring. seam: bit 1 = bright edge at the first ring, bit 2 = at the last. Faces turn away from the middle, so any order of points works. */
  loft(rings: P3[][], shade: (r: number) => number = () => 1, seam = 3): this {
    const n = rings[0]!.length
    let first = -1
    const link = (a: number): void => {
      if (first < 0) first = a
      else this.idx.push(first, a, a)
    }
    const len = (a: P3, b: P3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const nrm = (a: P3, b: P3, c: P3, d: P3): P3 => {
      // diagonals: works for quads and for tips
      const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]
      const x = u[1]! * v[2]! - u[2]! * v[1]!, y = u[2]! * v[0]! - u[0]! * v[2]!, z = u[0]! * v[1]! - u[1]! * v[0]!, l = Math.hypot(x, y, z) || 1
      return [x / l, y / l, z / l]
    }
    for (let j = 0; j + 1 < rings.length; j++) {
      const A = rings[j]!, B = rings[j + 1]!
      const end0 = j === 0 && seam & 1 ? 0 : 9, end1 = j + 2 === rings.length && seam & 2 ? 0 : 9
      const mc: P3 = [0, 0, 0]
      for (const q of [...A, ...B]) { mc[0] += q[0] / n / 2; mc[1] += q[1] / n / 2; mc[2] += q[2] / n / 2 }
      for (let i = 0; i < n; i++) {
        const k = (i + 1) % n
        const a = A[i]!, b = A[k]!, c = B[k]!, d = B[i]!
        // seen from outside the ring runs from right to left, so the normal is turned
        const q0 = nrm(a, d, c, b), sg = q0[0] * ((a[0] + b[0] + c[0] + d[0]) / 4 - mc[0]) + q0[1] * ((a[1] + b[1] + c[1] + d[1]) / 4 - mc[1]) + q0[2] * ((a[2] + b[2] + c[2] + d[2]) / 4 - mc[2]) < 0 ? -1 : 1
        const q: P3 = [q0[0] * sg, q0[1] * sg, q0[2] * sg], w0 = len(a, b), w1 = len(c, d), h = (len(a, d) + len(b, c)) / 2
        const N1 = this.v(a, q, i * 0.7, a[1], [0, w0, end0], shade(j)), N2 = this.v(b, q, i * 0.7 + w0, b[1], [w0, 0, end0], shade(j))
        const N3 = this.v(c, q, i * 0.7 + w1, c[1] + (Math.abs(c[1] - b[1]) < 0.01 ? h : 0), [w1, 0, end1], shade(j + 1)), N4 = this.v(d, q, i * 0.7, d[1] + (Math.abs(d[1] - a[1]) < 0.01 ? h : 0), [0, w1, end1], shade(j + 1))
        sg > 0 ? this.idx.push(N1, N3, N2, N1, N4, N3) : this.idx.push(N1, N2, N3, N1, N3, N4)
        link(N1)
      }
    }
    const all = [rings[0]!, rings[rings.length - 1]!], mid: P3 = [0, 0, 0]
    for (const q of all) for (const v of q) { mid[0] += v[0] / n / 2; mid[1] += v[1] / n / 2; mid[2] += v[2] / n / 2 }
    all.forEach((r, k) => {
      if (len(r[0]!, r[1]!) < 0.01) return
      const c: P3 = [0, 0, 0]
      for (const p of r) { c[0] += p[0] / n; c[1] += p[1] / n; c[2] += p[2] / n }
      const q = nrm(r[0]!, r[Math.floor(n / 4) || 1]!, r[Math.floor(n / 2)]!, r[Math.floor((3 * n) / 4)]!)
      const s = q[0] * (c[0] - mid[0]) + q[1] * (c[1] - mid[1]) + q[2] * (c[2] - mid[2]) < 0 ? -1 : 1, no: P3 = [q[0] * s, q[1] * s, q[2] * s], sh = shade(k ? rings.length - 1 : 0)
      const flat = Math.abs(q[1]) > 0.7, U = (v: P3): [number, number] => (flat ? [v[0], v[2]] : [v[0] + v[2], v[1]])
      const m = this.v(c, no, ...U(c), [9, 9, 1], sh), e = r.map(p => this.v(p, no, ...U(p), [9, 9, 0], sh))
      for (let i = 0; i < n; i++) {
        // winding from the normal
        const a = r[i]!, b = r[(i + 1) % n]!, x = (a[1] - c[1]) * (b[2] - c[2]) - (a[2] - c[2]) * (b[1] - c[1]), y = (a[2] - c[2]) * (b[0] - c[0]) - (a[0] - c[0]) * (b[2] - c[2]), z = (a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0])
        x * no[0] + y * no[1] + z * no[2] > 0 ? this.idx.push(m, e[i]!, e[(i + 1) % n]!) : this.idx.push(m, e[(i + 1) % n]!, e[i]!)
      }
      link(m)
    })
    return this
  }
  get tris(): number { return this.idx.length / 3 }
  geometry(info = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    const put = (n: string, a: number[], s: number): void => void g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s))
    put('position', this.pos, 3); put('normal', this.nor, 3); put('uv', this.uv, 2); put('color', this.col, 3)
    if (info) put('info', this.info, 4)
    else put('lay', this.lay, 1)
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1))
    return g
  }
}
/** ring of n points round the y axis, seen from above against the clock */
export const ring = (n: number, r: number, y: number, turn = 0, f: (i: number) => number = () => 1, tilt: [number, number] = [0, 0]): P3[] => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2, q = r * f(i), x = Math.cos(a) * q, z = Math.sin(a) * q
  return [x, y + x * tilt[0] + z * tilt[1], z]
})
/** Join meshes that have the same attributes. */
export function join(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), names = Object.keys(list[0]!.attributes).filter(n => list.every(g => g.getAttribute(n)))
  for (const n of names) {
    const s = list[0]!.getAttribute(n).itemSize, a = new Float32Array(list.reduce((k, g) => k + g.getAttribute(n).count * s, 0))
    let o = 0
    for (const g of list) { a.set(g.getAttribute(n).array as Float32Array, o); o += g.getAttribute(n).count * s }
    out.setAttribute(n, new THREE.BufferAttribute(a, s))
  }
  const idx = new Uint32Array(list.reduce((k, g) => k + g.getIndex()!.count, 0))
  let o = 0, base = 0
  for (const g of list) {
    const I = g.getIndex()!
    for (let i = 0; i < I.count; i++) idx[o++] = I.getX(i) + base
    base += g.getAttribute('position').count
  }
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  out.computeBoundingSphere()
  return out
}
/** One value per vertex, from its place. */
export function bake(g: THREE.BufferGeometry, name: string, f: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const P = g.getAttribute('position'), a = new Float32Array(P.count)
  for (let i = 0; i < P.count; i++) a[i] = f(P.getX(i), P.getY(i), P.getZ(i))
  g.setAttribute(name, new THREE.BufferAttribute(a, 1))
  return g
}
/** Mesh that breaks with the boxes of the sim. */
export function boomMesh(g: THREE.BufferGeometry, m: THREE.Material, name: string, reach = 0.9): THREE.Mesh {
  const c = Boom.current ? Boom.current.cut(g, reach) : Boom.still(g)
  const mesh = new THREE.Mesh(c, m)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.name = name
  return mesh
}

/** Stone from the surface library. hot: baked `warm` attribute glows like embers. snow: white on every top face. */
export function isleStone(look: 'hot' | 'snow' | 'old'): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial()
  surface(m, { uv: attribute('uv', 'vec2'), layer: varying(attribute('lay', 'float')), color: varying(attribute('color', 'vec3')) })
  const w: N = positionWorld, up: N = normalWorldGeometry.y, flat = mix(vec2(w.x.add(w.z.mul(0.8)), w.y), w.xz, step(0.6, up))
  const n1 = nz(flat.mul(0.11)), n2 = nz(flat.mul(0.42))
  let c: N = m.colorNode as N, e: N = m.emissiveNode as N
  if (look === 'hot') {
    const warm: N = varying(attribute('warm', 'float'))
    const vein = smoothstep(0.06, 0.0, abs(n1.g.sub(0.5))).add(smoothstep(0.03, 0, abs(n2.r.sub(0.5))).mul(0.6))
    const pulse = nz(flat.mul(0.03).add(clock.mul(0.03))).g.mul(1.1).add(0.35)
    e = e.add(vec3(1.3, 0.24, 0.002).mul(vein.mul(smoothstep(0.45, 1, warm)).mul(pulse))).add(vec3(0.14, 0.02, 0.001).mul(warm.mul(warm)))
    // ash on the tops
    c = mix(c, vec3(0.2, 0.18, 0.18), smoothstep(0.55, 0.95, up.add(n1.r.sub(0.5).mul(0.5))).mul(0.5))
  } else if (look === 'snow') c = mix(c, vec3(0.83, 0.9, 1.0), smoothstep(0.45, 0.62, up.add(n1.r.sub(0.5).mul(0.4))).mul(0.95))
  else c = mix(c, vec3(0.17, 0.25, 0.06).mul(n2.r.add(0.55)), smoothstep(0.5, 0.72, up.mul(0.55).add(n1.g.mul(0.62)).add(n2.g.sub(0.5).mul(0.2))).mul(0.8))
  // light that comes back from the ground, so the shaded side keeps its shape
  if (look === 'old') e = e.add(c.mul(vec3(0.2, 0.165, 0.13)))
  // soot, frost and water from the fight
  const r = reactSurface(c, marks(w.xz).mul(varying(smoothstep(4.2, 0.4, w.y.sub(ground(w.xz))))), flat, n1, n2, { puddle: false, crack: true })
  m.colorNode = r.c
  m.emissiveNode = e.add(r.glow)
  m.userData.boom = Boom.current !== null
  m.positionNode = boomNode(positionLocal)
  return m
}
const ground = (xz: N): N => (GroundMap.current ? GroundMap.current.node(xz).x : float(-1e3))

// ---------------------------------------------------------------- ground skin
export type Skin = { mesh: THREE.Mesh; sync(): void }
/** A thin layer over the ground of one island. It uses the same triangles as the ground, so it follows every crater.
 *  zone: four numbers per vertex for the material. Attributes: normal, dig, zone, road (metres to the path). */
export function skin(id: IsleId, mat: THREE.Material, zone: (x: number, z: number, e: number) => [number, number, number, number], keep: (x: number, z: number, e: number) => boolean = () => true): Skin {
  const map = GroundMap.current!, I = isle(id), R = Math.ceil(I.r + 5), n = 2 * R + 1, x0 = Math.round(I.x) - R, z0 = Math.round(I.z) - R
  const half = (map.w - 1) / 2, ids = new Map<number, number>()
  const pos: number[] = [], zn: number[] = [], road: number[] = [], src: number[] = [], low: number[] = [], idx: number[] = []
  const vert = (i: number, j: number): number => {
    const k = j * n + i, got = ids.get(k)
    if (got !== undefined) return got
    let x = x0 + i, z = z0 + j
    const q = (z + half) * map.w + (x + half), out = isleEdge(I, x, z) < 0
    if (out) [x, z] = rimPoint(x, z, 0.3, I)
    ids.set(k, src.length)
    pos.push(x, 0, z)
    zn.push(...zone(x, z, isleEdge(I, x, z)))
    road.push(Math.min(9, pathDist(x, z)))
    src.push(q)
    low.push(out ? 0.12 : 0)
    return src.length - 1
  }
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < n; i++) {
    const cs = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const
    if (cs.every(([a, b]) => isleEdge(I, x0 + a, z0 + b) < 0) || !keep(x0 + i + 0.5, z0 + j + 0.5, isleEdge(I, x0 + i + 0.5, z0 + j + 0.5))) continue
    const [a, b, c, d] = cs.map(([u, v]) => vert(u, v)) as [number, number, number, number]
    idx.push(a, c, b, d, b, c)
  }
  const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(new Float32Array(pos), 3), M = new THREE.BufferAttribute(new Float32Array(pos.length), 3), D = new THREE.BufferAttribute(new Float32Array(src.length), 1)
  g.setAttribute('position', P)
  g.setAttribute('normal', M)
  g.setAttribute('dig', D)
  g.setAttribute('zone', new THREE.Float32BufferAttribute(zn, 4))
  g.setAttribute('road', new THREE.Float32BufferAttribute(road, 1))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(I.x, I.y + 3, I.z), I.r + 8)
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -1
  mat.polygonOffsetUnits = -2
  const mesh = new THREE.Mesh(g, mat)
  mesh.receiveShadow = true
  mesh.name = `skin ${id}`
  const sync = (): void => {
    const { h, w, base } = map
    src.forEach((q, k) => {
      P.setY(k, h[q]! - low[k]! + 0.02)
      D.setX(k, Math.max(0, base[q]! - h[q]!))
      const dx = h[q + 1]! - h[q - 1]!, dz = h[q + w]! - h[q - w]!, l = Math.hypot(dx, 2, dz)
      M.setXYZ(k, -dx / l, 2 / l, -dz / l)
    })
    P.needsUpdate = M.needsUpdate = D.needsUpdate = true
  }
  sync()
  return { mesh, sync }
}
/** Material frame for a skin: colour and glow from f, plus the marks of the fight. deep: colour of a crater. */
export function skinMaterial(deep: N, bump: number, f: (s: { w: N; zone: N; road: N; nrm: N; mid: N; fine: N; big: N }) => { c: N; glow?: N; n?: N }): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial()
  const w: N = positionWorld, xz = w.xz, nrm: N = attribute('normal', 'vec3'), dig: N = attribute('dig', 'float')
  const mid = nz(xz.mul(0.11).add(0.3)), fine = nz(xz.mul(0.53)), big = nz(xz.mul(0.035))
  const o = f({ w, zone: attribute('zone', 'vec4'), road: attribute('road', 'float'), nrm, mid, fine, big })
  const r = reactSurface(o.c, marks(xz), xz, mid, fine, { puddle: false, crack: true })
  const hole = smoothstep(0.07, 0.16, dig.add(mid.g.sub(0.5).mul(0.14))).mul(step(0.015, dig))
  m.colorNode = mix(r.c, deep.mul(mix(float(0.7), float(1.25), fine.g)), hole)
  m.emissiveNode = r.glow.add((o.glow ?? vec3(0)).mul(hole.oneMinus()))
  m.normalNode = transformNormalToView(nrm.add(o.n ?? vec3(fine.g.sub(0.5), 0, fine.r.sub(0.5)).mul(bump)).normalize())
  return m
}

// ---------------------------------------------------------------- crystal
/** Clear ice and crystal: facets with bright edges, planes and light inside that move with the eye. Vertex colour = tint. */
export function crystalMaterial(moves: 'boom' | 'none' | N = 'boom'): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.16, metalness: 0 })
  const w: N = positionWorld, info: N = attribute('info', 'vec4'), tint: N = varying(attribute('color', 'vec3')), seed = info.w
  const nrm: N = normalWorldGeometry, V = normalize(cameraPosition.sub(w))
  // the look into the body: the ray bends at the surface, then meets inner planes at two depths
  const ray = normalize(V.negate().sub(nrm.mul(0.55)))
  const deep = (d: number, k: number): N => {
    const p = w.add(ray.mul(d)).mul(k).add(seed.mul(17.3))
    return nz(vec2(p.x.add(p.z.mul(0.63)), p.y.mul(0.42).add(p.z.mul(0.31))))
  }
  const d1 = deep(0.35, 0.16), d2 = deep(1.1, 0.1)
  // cell borders of the noise read as cracks and planes inside
  const plane = smoothstep(0.35, 0.62, d1.b).mul(0.6).add(d2.a.mul(0.5)), vein = smoothstep(0.05, 0, abs(d2.g.sub(0.5)))
  const face = max(dot(V, nrm), 0), fres = pow(float(1).sub(face), 3)
  const edge = min(min(info.x, info.y), info.z), rim = smoothstep(0.085, 0.0, edge), soft = smoothstep(0.4, 0.0, edge)
  const body = mix(tint.mul(0.16), tint.mul(0.95), plane.mul(face.mul(0.6).add(0.4)))
  let c: N = mix(body, vec3(0.72, 0.9, 1.05), fres.mul(0.55).add(soft.mul(0.16)))
  c = mix(c, vec3(1, 1.05, 1.1), rim.mul(0.75))
  // frost that clings to the top faces
  const frost = smoothstep(0.35, 0.75, nrm.y.add(d1.r.sub(0.5).mul(0.7)))
  c = mix(c, vec3(0.86, 0.93, 1.02), frost.mul(0.7))
  m.colorNode = c
  const pulse = sin(clock.mul(0.7).add(seed.mul(30))).mul(0.14).add(0.86)
  const core = pow(face, 1.6).mul(d2.r.mul(0.9).add(0.15)).mul(pulse)
  // a slow band of light climbs through the crystal
  const band = smoothstep(0.86, 1, fract(w.y.mul(0.045).sub(clock.mul(0.05)).add(seed))).mul(face)
  m.emissiveNode = tint.mul(core.mul(0.75).add(vein.mul(0.35)).add(band.mul(0.5))).add(tint.mul(rim.mul(0.35))).mul(frost.mul(0.8).oneMinus())
  m.roughnessNode = float(0.14).add(frost.mul(0.6)).add(d1.g.mul(0.12))
  if (moves === 'boom') m.userData.boom = Boom.current !== null
  if (moves === 'boom') m.positionNode = boomNode(positionLocal)
  else if (moves !== 'none') m.positionNode = moves
  return m
}
/** One crystal in the current frame: six uneven sides, a slanted cut tip. h: length, r: radius. foot: metres below 0. */
export function crystal(p: Prisms, h: number, r: number, foot: number, seed: number, sides = 6): void {
  const q = rng(seed * 977 + 13), wid = Array.from({ length: sides }, () => 0.86 + q() * 0.26), turn = q() * 6.28, tip = (0.9 + q() * 0.9) * r * 1.5
  p.seed = q()
  const ox = (q() - 0.5) * r * 0.7, oz = (q() - 0.5) * r * 0.7, H = h - tip
  const mid = Math.max(1, Math.round(H / 2.6)), rings: P3[][] = []
  for (let k = 0; k <= mid; k++) {
    const t = k / mid
    rings.push(ring(sides, r * (1 - 0.16 * t), k === 0 ? -foot : H * t, turn, i => wid[i]!, k === mid ? [(q() - 0.5) * 0.9, (q() - 0.5) * 0.9] : [0, 0]))
  }
  rings.push(ring(sides, r * 0.16, h, turn, () => 1).map(v => [v[0] + ox, v[1], v[2] + oz] as P3))
  // long crystals break into several closed pieces
  for (let k = 0; k + 1 < rings.length; k += 2) p.loft(rings.slice(k, Math.min(rings.length, k + 3)), undefined, 0)
}

// ---------------------------------------------------------------- lava
/** uv: metres along the flow and across it. attribute heat: 1 in the middle of the flow, 0 at the bank. speed: attribute, metres per second */
export function lavaMaterial(): THREE.Material {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  const u: N = attribute('uv', 'vec2'), heat: N = attribute('heat', 'float'), sp: N = attribute('speed', 'float'), t = clock
  // the current is not even across the bed: two layers with different speed, swapped with a fade, so the pattern never tears
  const flow = (k: number, off: number): N => {
    const f = fract(t.mul(k).add(off)), q = vec2(u.x.sub(f.sub(0.5).mul(sp).div(k)), u.y).add(off * 7.7)
    const wob = nz(q.mul(0.045)).rg.sub(0.5).mul(1.6)
    const a = nz(q.add(wob).mul(vec2(0.052, 0.068))), b = nz(q.sub(wob).mul(0.16))
    return vec3(a.b.add(b.g.sub(0.5).mul(0.34)), a.r, b.g).mul(f.mul(2).sub(1).abs().oneMinus())
  }
  const n = flow(0.09, 0).add(flow(0.09, 0.5))
  // plates of crust float on the melt; the joints glow
  const melt = n.x.add(heat.mul(0.42)).sub(0.32).add(n.y.sub(0.5).mul(0.55))
  const hot = smoothstep(0.2, 0.62, melt), white = smoothstep(0.62, 0.98, melt)
  const beat = nz(u.mul(0.02).add(t.mul(0.02))).g.mul(0.6).add(0.72)
  let c: N = mix(vec3(0.035, 0.016, 0.014), vec3(0.085, 0.045, 0.04), n.z)
  c = c.add(vec3(0.62, 0.035, 0.003).mul(smoothstep(0.08, 0.34, melt)))
  c = mix(c, vec3(1.12, 0.21, 0.0), hot)
  c = mix(c, vec3(1.35, 0.6, 0.02), white)
  m.colorNode = c.mul(beat)
  m.fog = true
  return m
}
export class Lava {
  private pos: number[] = []
  private uv: number[] = []
  private heat: number[] = []
  private speed: number[] = []
  private idx: number[] = []
  /** f(i, j) gives place, flow metres, metres across, heat, speed */
  sheet(ni: number, nj: number, f: (i: number, j: number) => { p: P3; s: number; c: number; heat: number; v: number }): this {
    const base = this.speed.length
    for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
      const o = f(i, j)
      this.pos.push(...o.p); this.uv.push(o.s, o.c); this.heat.push(o.heat); this.speed.push(o.v)
    }
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const a = base + j * (ni + 1) + i
      this.idx.push(a, a + ni + 1, a + 1, a + 1, a + ni + 1, a + ni + 2)
    }
    return this
  }
  disc(x: number, y: number, z: number, r: number, hot = 1, v = 0.12): this {
    return this.sheet(20, 5, (i, j) => { const a = (i / 20) * Math.PI * 2, q = (j / 5) * r, X = Math.cos(a) * q, Z = Math.sin(a) * q; return { p: [x + X, y, z + Z], s: X, c: Z, heat: hot * (1 - (j / 5) ** 3 * 0.75), v } })
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('heat', new THREE.Float32BufferAttribute(this.heat, 1))
    g.setAttribute('speed', new THREE.Float32BufferAttribute(this.speed, 1))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, lavaMaterial())
    m.name = 'lava'
    return m
  }
}

// ---------------------------------------------------------------- quads in the air
const axis = (x: number, y: number): N => (cameraWorldMatrix as N).mul(vec4(x, y, 0, 0)).xyz
export function quads(a: number[], b: number[], c: THREE.Vector3, r: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4))
  g.instanceCount = a.length / 4
  g.boundingSphere = new THREE.Sphere(c, r)
  return g
}
const iA = (): N => attribute('iA', 'vec4'), iB = (): N => attribute('iB', 'vec4'), corner = (): N => attribute('position', 'vec3')

/** Sparks: they leave a source, rise in a curl and fade. n per source. spread: radius. rise: metres. */
export type Spark = { x: number; y: number; z: number; n: number; spread: number; rise: number; size: number }
export function sparks(list: Spark[], centre: THREE.Vector3, rad: number): THREE.Mesh {
  const a: number[] = [], b: number[] = [], r = rng(4711)
  for (const s of list) for (let i = 0; i < s.n; i++) {
    const t = r() * 6.283, d = Math.sqrt(r()) * s.spread
    a.push(s.x + Math.cos(t) * d, s.y, s.z + Math.sin(t) * d, s.size * (0.6 + r() * 0.8)); b.push(s.rise * (0.5 + r() * 0.7), r(), r(), r())
  }
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
  const A = iA(), B = iB(), p = corner(), t = clock
  const life = t.mul(B.z.mul(0.18).add(0.16)).add(B.y).fract(), ph = B.w.mul(40)
  const at = A.xyz.add(vec3(sin(t.mul(1.7).add(ph)).mul(0.5).add(life.mul(2.2)).mul(life), life.mul(B.x), cos(t.mul(1.4).add(ph)).mul(0.5).add(life.mul(1.4)).mul(life)))
  const fade = smoothstep(0, 0.05, life).mul(smoothstep(1, 0.5, life))
  m.positionNode = at.add(axis(1, 0).mul(p.x).add(axis(0, 1).mul(p.y.mul(1.7))).mul(A.w))
  const q: N = varying(p.xy), k: N = varying(fade.mul(sin(t.mul(9).add(ph)).mul(0.3).add(0.8))), l: N = varying(life)
  m.colorNode = mix(vec3(5, 2.6, 0.7), vec3(3, 0.5, 0.05), smoothstep(0.1, 0.6, l)).mul(smoothstep(0.5, 0.1, q.length())).mul(k)
  const mesh = new THREE.Mesh(quads(a, b, centre, rad), m)
  mesh.name = 'sparks'
  mesh.renderOrder = 4
  return mesh
}

/** Thick painted smoke: it rises, swells and leans with the wind. The foot is lit by the fire below. */
export type Smoke = { x: number; y: number; z: number; size: number; rise: number; n: number; spread: number; fire: number }
export function smokes(list: Smoke[], atmSun: N, centre: THREE.Vector3, rad: number): THREE.Mesh {
  const a: number[] = [], b: number[] = [], r = rng(515)
  for (const q of list) for (let i = 0; i < q.n; i++) { a.push(q.x + (r() - 0.5) * q.spread, q.y, q.z + (r() - 0.5) * q.spread, q.size * (0.75 + r() * 0.5)); b.push(q.rise, i / q.n + r() * 0.03, r(), q.fire) }
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const A = iA(), B = iB(), p = corner(), life = clock.mul(0.045).add(B.y).fract(), lean = life.mul(life)
  const roll = sin(life.mul(9).add(B.z.mul(6))).mul(0.35).mul(A.w).mul(life)
  const at = A.xyz.add(vec3(lean.mul(B.x).mul(0.42).add(roll), life.mul(B.x).mul(life.mul(-0.25).add(1.1)), lean.mul(B.x).mul(0.26).sub(roll.mul(0.6))))
  m.positionNode = at.add(axis(1, 0).mul(p.x).add(axis(0, 1).mul(p.y)).mul(A.w).mul(life.mul(1.5).add(0.45)))
  const q: N = varying(p.xy), sd: N = varying(B.z), l: N = varying(life), fire: N = varying(B.w.mul(smoothstep(0.32, 0.0, life)))
  // the sun in screen axes, for a lit and a shaded side
  const sx: N = varying(dot(axis(1, 0), atmSun)), sy: N = varying(dot(axis(0, 1), atmSun))
  const uv = q.mul(0.34).add(vec2(sd.mul(7.3), sd.mul(3.1))).add(vec2(0, l.mul(-0.12))), n = nz(uv), n2 = nz(uv.add(vec2(sx, sy).mul(0.03)))
  const body = float(1).sub(q.length().mul(2)).add(n.r.sub(0.5).mul(1.0)).add(n.g.sub(0.5).mul(0.35))
  const lit = smoothstep(-0.45, 0.5, q.x.mul(sx).add(q.y.mul(sy)).mul(1.3).add(n.r.sub(n2.r).mul(3.2)))
  m.colorNode = mix(mix(vec3(0.075, 0.06, 0.085), vec3(0.4, 0.33, 0.34), lit), vec3(1.1, 0.24, 0.02), fire.mul(smoothstep(0.35, -0.4, q.y.add(n.g.sub(0.5)))).min(0.85))
  m.opacityNode = smoothstep(0.1, 0.42, body).mul(smoothstep(0.5, 0.4, q.length())).mul(varying(smoothstep(0, 0.06, life).mul(smoothstep(1, 0.45, life)))).mul(0.92)
  const mesh = new THREE.Mesh(quads(a, b, centre, rad), m)
  mesh.name = 'smoke'
  mesh.renderOrder = 3
  return mesh
}

/** Snow or embers in a box that goes with the camera; it fades out where the island ends. */
export function weather(kind: 'snow' | 'ash', n: number, id: IsleId): THREE.Mesh {
  const I = isle(id), r = rng(kind === 'snow' ? 31 : 77), a: number[] = [], b: number[] = [], snow = kind === 'snow'
  for (let i = 0; i < n; i++) { a.push(r(), r(), r(), r()); b.push(r(), r(), r(), r()) }
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const A = iA(), B = iB(), p = corner(), t = clock, box = vec3(30, 14, 30)
  const fall = snow ? B.x.mul(0.6).add(0.9) : B.x.mul(0.5).add(0.45)
  const go = vec3(t.mul(snow ? 1.5 : 0.8).add(sin(t.mul(0.8).add(A.w.mul(40))).mul(0.7)), t.mul(fall).negate(), t.mul(snow ? 0.7 : 0.5).add(cos(t.mul(0.7).add(B.y.mul(40))).mul(0.7)))
  const rel = A.xyz.add(go.div(box)).sub(cameraPosition.div(box)).add(0.5).fract().sub(0.5).mul(box), at = cameraPosition.add(rel)
  const d = rel.length(), over = at.xz.sub(vec2(I.x, I.z)).length()
  const spin = t.mul(B.z.mul(3).add(1)).add(A.w.mul(20)), s = snow ? B.x.mul(0.045).add(0.03) : B.x.mul(0.04).add(0.022)
  const px = p.x.mul(cos(spin)).sub(p.y.mul(sin(spin))), py = p.x.mul(sin(spin)).add(p.y.mul(cos(spin)))
  m.positionNode = at.add(axis(1, 0).mul(px).add(axis(0, 1).mul(py)).mul(s))
  const q: N = varying(p.xy), k: N = varying(smoothstep(15, 9, d).mul(smoothstep(0.6, 1.8, d)).mul(smoothstep(I.r + 6, I.r - 3, over))), live: N = varying(step(0.55, B.w))
  const blink: N = varying(sin(t.mul(4).add(B.y.mul(30))).mul(0.4).add(0.7))
  m.colorNode = snow ? vec3(1.05, 1.1, 1.18) : mix(vec3(0.1, 0.085, 0.085), vec3(4.4, 1.15, 0.12).mul(blink), live)
  m.opacityNode = (snow ? smoothstep(0.5, 0.15, q.length()).mul(0.9) : step(q.x.abs().add(q.y.abs()), 0.5).mul(0.9)).mul(k)
  const mesh = new THREE.Mesh(quads(a, b, new THREE.Vector3(I.x, I.y + 5, I.z), I.r + 20), m)
  mesh.name = kind
  mesh.renderOrder = 4
  return mesh
}

/** Fires: tongues that lick upward, dark orange outside, yellow inside. group: from Breaks, the fire goes out when it breaks. */
export type Fire = { x: number; y: number; z: number; w: number; h: number; group?: number }
export function fires(list: Fire[], br: Breaks, centre: THREE.Vector3, rad: number): THREE.Mesh {
  const a: number[] = [], b: number[] = []
  list.forEach((f, i) => { a.push(f.x, f.y, f.z, f.w); b.push(f.h, (i * 0.618) % 1, f.group ?? 0, 0) })
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
  const A = iA(), B = iB(), p = corner(), on = step(br.since(B.z), 0)
  const to = cameraPosition.xz.sub(A.xz), l = to.length().max(0.01), side = vec3(to.y.div(l), 0, to.x.div(l).negate())
  m.positionNode = A.xyz.add(side.mul(p.x.mul(A.w))).add(vec3(0, p.y.add(0.5).mul(B.x), 0)).mul(on).sub(vec3(0, on.oneMinus().mul(500), 0))
  const q: N = varying(vec2(p.x, p.y.add(0.5))), sd: N = varying(B.y), t = clock
  const n = nz(vec2(q.x.mul(0.16).add(sd.mul(3)), q.y.mul(0.14).sub(t.mul(0.24)))), n2 = nz(vec2(q.x.mul(0.36).add(sd), q.y.mul(0.27).sub(t.mul(0.42))))
  const bend = n.r.sub(0.5).mul(q.y).mul(0.75), x = q.x.add(bend).abs().mul(2)
  // width of the body at a height: round foot, long tip
  const wide = smoothstep(-0.02, 0.16, q.y).mul(pow(float(1).sub(q.y).max(0), 0.8)).mul(0.95)
  const k = wide.sub(x).add(n2.g.sub(0.5).mul(0.75).mul(q.y.add(0.25)))
  const out = smoothstep(0.0, 0.1, k), mid = smoothstep(0.16, 0.34, k), hot = smoothstep(0.38, 0.62, k)
  m.colorNode = mix(mix(vec3(1.0, 0.14, 0.0), vec3(1.15, 0.42, 0.01), mid), vec3(1.5, 1.05, 0.28), hot)
  m.opacityNode = out.mul(smoothstep(1, 0.8, q.y)).mul(0.96)
  const mesh = new THREE.Mesh(quads(a, b, centre, rad), m)
  mesh.name = 'fires'
  mesh.renderOrder = 3
  return mesh
}
export const isleCentre = (id: IsleId, up = 4): THREE.Vector3 => { const i = isle(id); return new THREE.Vector3(i.x, i.y + up, i.z) }
/** Small things of an island are drawn only when the eye is near. */
export function nearOnly(id: IsleId, list: THREE.Object3D[], reach: number): (cam: THREE.Vector3) => void {
  const c = isleCentre(id, 0)
  return cam => {
    const on = Math.hypot(cam.x - c.x, cam.z - c.z) < reach
    for (const o of list) o.visible = on
  }
}
