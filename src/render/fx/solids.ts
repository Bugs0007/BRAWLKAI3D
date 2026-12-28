// Solid pieces of rock, ice and energy: faceted shapes with light, worn edges. Instanced.
import { openHand, stoneFist } from '../finale/stone-hand'
import * as THREE from 'three/webgpu'
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js'
import { nz, uTime, type Nd, tsl } from './gpu'
import { rand } from './noise'
import { seeMask } from '../see'
import { volcanoGeo, volcanoMat } from './shapes'
import { outer } from '../phys/shape'

const { attribute, cameraPosition, dot, float, instanceColor, max, min, mix, normalize, normalWorld, positionGeometry, positionWorld, pow, saturate, smoothstep, vec2, vec3 } = tsl

/**
 * Add 'edge' (vec3) to a triangle soup: the distance to each side of the triangle in metres,
 * but only for sides that are real corners of the shape. The shader lightens a band there: a cheap bevel.
 */
export function withEdges(src: THREE.BufferGeometry, minAngle = 14): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  const p = g.getAttribute('position')
  const n = p.count / 3
  const key = (i: number): string => `${Math.round(p.getX(i) * 500)},${Math.round(p.getY(i) * 500)},${Math.round(p.getZ(i) * 500)}`
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const nor: THREE.Vector3[] = []
  const sides = new Map<string, number[]>()
  const sk = (i: number, j: number): string => {
    const x = key(i), y = key(j)
    return x < y ? x + '|' + y : y + '|' + x
  }
  for (let t = 0; t < n; t++) {
    a.fromBufferAttribute(p, t * 3)
    b.fromBufferAttribute(p, t * 3 + 1)
    c.fromBufferAttribute(p, t * 3 + 2)
    nor.push(b.clone().sub(a).cross(c.clone().sub(a)).normalize())
    for (let e = 0; e < 3; e++) {
      const k = sk(t * 3 + ((e + 1) % 3), t * 3 + ((e + 2) % 3))
      const l = sides.get(k)
      if (l) l.push(t)
      else sides.set(k, [t])
    }
  }
  const lim = Math.cos((minAngle * Math.PI) / 180)
  const out = new Float32Array(p.count * 3)
  for (let t = 0; t < n; t++) for (let e = 0; e < 3; e++) {
    const i1 = t * 3 + ((e + 1) % 3), i2 = t * 3 + ((e + 2) % 3), i0 = t * 3 + e
    const pair = sides.get(sk(i1, i2))!
    const real = pair.length < 2 || nor[pair[0]!]!.dot(nor[pair[1]!]!) < lim
    a.fromBufferAttribute(p, i0)
    b.fromBufferAttribute(p, i1)
    c.fromBufferAttribute(p, i2)
    const side = c.clone().sub(b)
    const h = a.clone().sub(b).cross(side).length() / Math.max(1e-6, side.length())
    for (let v = 0; v < 3; v++) out[(t * 3 + v) * 3 + e] = real ? (v === e ? h : 0) : 9
  }
  g.setAttribute('edge', new THREE.BufferAttribute(out, 3))
  return g
}

/** A lump of rock: the hull of random points on a squashed ball. Radius about 1. */
function boulder(seed: number, points: number, sx: number, sy: number, sz: number): THREE.BufferGeometry {
  const r = rand(seed)
  const ps: THREE.Vector3[] = []
  for (let k = 0; k < points; k++) {
    // even spread on the ball, then moved
    const y = 1 - (2 * (k + 0.5)) / points
    const a = k * 2.39996 + r() * 0.9
    const q = Math.sqrt(1 - y * y)
    const d = 0.82 + r() * 0.3
    ps.push(new THREE.Vector3(Math.cos(a) * q * sx * d, y * sy * d, Math.sin(a) * q * sz * d))
  }
  return withEdges(new ConvexGeometry(ps), 12)
}

/** A standing column, foot at 0, about 1 high and 1 wide in radius: rough sides, broken sloped top. */
function column(seed: number, sides: number, taper: number, tip: number): THREE.BufferGeometry {
  const r = rand(seed)
  const ps: THREE.Vector3[] = []
  const lean = [(r() - 0.5) * 0.2, (r() - 0.5) * 0.2]
  for (const [h, k] of [[0, 1], [0.42, 0.97], [0.8, 0.86 - taper * 0.3]] as const) for (let i = 0; i < sides; i++) {
    const a = (i / sides) * 6.283 + r() * 0.3
    const d = k * (0.86 + r() * 0.22) * (1 - taper * h * 0.5)
    ps.push(new THREE.Vector3(Math.cos(a) * d + lean[0]! * h, h + (r() - 0.5) * 0.06 * h, Math.sin(a) * d + lean[1]! * h))
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.283 + r()
    const d = tip * (0.7 + r() * 0.5)
    ps.push(new THREE.Vector3(Math.cos(a) * d + lean[0]!, 0.9 + r() * 0.12, Math.sin(a) * d + lean[1]!))
  }
  return withEdges(new ConvexGeometry(ps), 10)
}

/** An ice crystal: six-sided, pointed, foot at 0, 1 high, radius about 0.2. */
function crystal(seed: number): THREE.BufferGeometry {
  const r = rand(seed)
  const ps: THREE.Vector3[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283 + (r() - 0.5) * 0.35
    const d = 0.2 * (0.8 + r() * 0.35)
    const top = 0.6 + r() * 0.18
    ps.push(new THREE.Vector3(Math.cos(a) * d * 0.72, 0, Math.sin(a) * d * 0.72), new THREE.Vector3(Math.cos(a) * d, top, Math.sin(a) * d))
  }
  ps.push(new THREE.Vector3((r() - 0.5) * 0.08, 1, (r() - 0.5) * 0.08))
  return withEdges(new ConvexGeometry(ps), 8)
}

/** A plate of broken floor: flat top, ragged sides, about 1 in radius and 0.3 thick, middle at 0. */
function slab(seed: number): THREE.BufferGeometry {
  const r = rand(seed)
  const ps: THREE.Vector3[] = []
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + (r() - 0.5) * 0.5, d = 0.82 + r() * 0.3
    ps.push(new THREE.Vector3(Math.cos(a) * d, 0.15 + (r() - 0.5) * 0.03, Math.sin(a) * d), new THREE.Vector3(Math.cos(a + 0.2) * d * 0.78, -0.2 - r() * 0.14, Math.sin(a + 0.2) * d * 0.78))
  }
  return withEdges(new ConvexGeometry(ps), 12)
}

/** A peak of ice: foot at 0, 1 high, about 0.3 in radius, one steep side, a chisel tip. */
function berg(seed: number): THREE.BufferGeometry {
  const r = rand(seed)
  const ps: THREE.Vector3[] = []
  for (const [h, k, n] of [[-0.05, 0.3, 7], [0.36, 0.27, 7], [0.68, 0.17, 5]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r() * 0.55, d = k * (0.78 + r() * 0.4)
    ps.push(new THREE.Vector3(Math.cos(a) * d + h * 0.05, h + (r() - 0.5) * 0.16, Math.sin(a) * d))
  }
  ps.push(new THREE.Vector3(0.07, 1, 0.02), new THREE.Vector3(0.015, 0.93, -0.035))
  return withEdges(new ConvexGeometry(ps), 8)
}

const edgeD = (): Nd => {
  const e = attribute('edge', 'vec3') as Nd
  return min(min(e.x, e.y), e.z)
}

/**
 * Rock: painted planes, light top, chipped bright edges, layers in the stone.
 * A blue below zero means hot rock: dark crust, fire in the cracks and corners (-1 = very hot).
 */
export function rockMat(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, flatShading: true })
  const w = positionWorld as Nd
  const n = nz(vec2(w.x.add(w.z.mul(0.7)).mul(0.17), w.y.mul(0.31).add(w.z.mul(0.08))))
  const up = (normalWorld as Nd).y
  const raw = instanceColor as Nd
  const hot = saturate(raw.z.negate())
  const base = max(raw, vec3(0.05))
  const layer = smoothstep(0.5, 0.56, nz(vec2(w.x.add(w.z).mul(0.035), w.y.mul(0.42).add(w.x.mul(0.05)))).r)
  let col: Nd = base.mul(1.35).mul(mix(0.82, 1.08, smoothstep(0.35, 0.65, n.r)))
  col = mix(col, col.mul(vec3(0.8, 0.76, 0.82)), layer.mul(0.35))
  col = mix(col, col.mul(vec3(1.22, 1.18, 1.05)), smoothstep(0.35, 0.8, up))
  const chip = smoothstep(0.05, 0.015, edgeD().sub(n.r.sub(0.4).mul(0.09)))
  col = mix(col, col.mul(1.35).add(0.05), chip.mul(0.75))
  m.colorNode = col as never
  const q = positionGeometry as Nd
  const c1 = nz(vec2(q.x.add(q.y.mul(0.6)).mul(0.33), q.z.sub(q.y.mul(0.45)).mul(0.33))).r
  const vein = smoothstep(0.04, 0.0, c1.sub(0.5).abs()).add(smoothstep(0.075, 0.0, edgeD()).mul(0.8))
  const pulse = (uTime as Nd).mul(9).add(q.x.mul(5)).sin().mul(0.18).add(0.9)
  const heat = saturate(vein).mul(pulse)
  m.emissiveNode = mix(vec3(0.95, 0.12, 0.01), vec3(1.9, 0.95, 0.22), smoothstep(0.35, 0.95, heat)).mul(heat.add(0.03)).mul(hot) as never
  // a stone that flies past the lens must not fill the screen
  const far = (cameraPosition as Nd).sub(w).length().greaterThan(2.4) as Nd
  // a stone between the lens and a fighter turns see-through (see.ts)
  m.maskNode = far.and(seeMask(true)) as never
  m.maskShadowNode = tsl.bool(true) as never
  return m
}

/** Shared look of all ice: clear blue body, white corners, cracks at two depths, frost. d: distance to an edge. */
export function iceNodes(d: Nd): { color: Nd; emissive: Nd; opacity: Nd } {
  const w = positionWorld as Nd
  const V = normalize((cameraPosition as Nd).sub(w))
  const N = normalWorld as Nd
  const face = saturate(dot(N, V))
  const flat = vec2(w.x.add(w.y.mul(0.5)), w.z.sub(w.y.mul(0.6)))
  const deepUv = flat.sub(V.xz.mul(0.35))
  const c1 = smoothstep(0.075, 0.03, nz(flat.mul(0.16)).a)
  const c2 = smoothstep(0.09, 0.03, nz(deepUv.mul(0.23).add(0.4)).a)
  const frost = smoothstep(0.54, 0.6, nz(flat.mul(0.21).add(0.7)).r)
  const edge = smoothstep(0.05, 0.02, d)
  const body = mix(vec3(0.1, 0.42, 0.88), vec3(0.42, 0.8, 1.0), pow(float(1).sub(face), 1.2).add(saturate(N.y).mul(0.42)))
  let col: Nd = mix(body, vec3(0.62, 0.9, 1), c2.mul(0.45))
  col = mix(col, vec3(0.93, 0.98, 1), c1.mul(0.8))
  col = mix(col, vec3(0.86, 0.95, 1), frost.mul(0.62))
  col = mix(col, vec3(1, 1, 1), edge)
  return { color: col, emissive: col.mul(0.16).add(vec3(0.5, 0.75, 0.9).mul(edge.mul(0.35))), opacity: saturate(float(0.8).add(edge).add(frost.mul(0.15)).add(c1.mul(0.2))) }
}
export function iceMat(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.18, metalness: 0, flatShading: true, transparent: true, depthWrite: true })
  const n = iceNodes(edgeD())
  m.colorNode = n.color as never
  m.emissiveNode = n.emissive as never
  m.opacityNode = n.opacity as never
  m.maskNode = seeMask() as never
  m.maskShadowNode = tsl.bool(true) as never
  return m
}

/** Solid light: white-hot face, colour toward the outline. */
function energyMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial()
  const V = normalize((cameraPosition as Nd).sub(positionWorld))
  const f = saturate(dot(normalWorld as Nd, V))
  const n = nz(vec2((positionWorld as Nd).x.add((positionWorld as Nd).z).mul(0.4), (positionWorld as Nd).y.mul(0.4).sub(uTime))).r.sub(0.5)
  const c = instanceColor as Nd
  const h = f.add(n.mul(0.4))
  m.colorNode = mix(mix(c, c.mul(0.5).add(0.45), smoothstep(0.38, 0.44, h)), c.mul(0.35).add(1.25), smoothstep(0.68, 0.74, h)) as never
  return m
}

/** Instanced solids filled every frame. */
export class Solids {
  readonly mesh: THREE.InstancedMesh
  n = 0
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly cap: number, shadow = true) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap)
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3)
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    this.mesh.castShadow = this.mesh.receiveShadow = shadow
    this.mesh.frustumCulled = false
    this.mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, -500, 0))
    this.mesh.count = 1
  }
  begin(): void {
    this.n = 0
  }
  /** Euler order YXZ. */
  now(x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number, r: number, g: number, b: number): void {
    if (this.n >= this.cap) return
    Q.setFromEuler(E.set(rx, ry, rz, 'YXZ'))
    this.mesh.setMatrixAt(this.n, M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)))
    const c = this.mesh.instanceColor!.array as Float32Array
    c[this.n * 3] = r
    c[this.n * 3 + 1] = g
    c[this.n * 3 + 2] = b
    this.n++
  }
  /** The turn as a quaternion. */
  turned(x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, s: number, long: number, r: number, g: number, b: number): void {
    if (this.n >= this.cap) return
    this.mesh.setMatrixAt(this.n, M.compose(P.set(x, y, z), Q.set(qx, qy, qz, qw), S.set(s * long, s * long, s * long)))
    const c = this.mesh.instanceColor!.array as Float32Array
    c[this.n * 3] = r
    c[this.n * 3 + 1] = g
    c[this.n * 3 + 2] = b
    this.n++
  }
  private hull: Float32Array | null = null
  /** the outer points of the shape, for the physics engine */
  get corners(): Float32Array {
    return (this.hull ??= outer(this.mesh.geometry.getAttribute('position').array as Float32Array))
  }
  /** Stand along a direction (local +y goes to dir). */
  along(x: number, y: number, z: number, dx: number, dy: number, dz: number, spin: number, sx: number, sy: number, sz: number, r: number, g: number, b: number): void {
    if (this.n >= this.cap) return
    Q.setFromUnitVectors(UP, P.set(dx, dy, dz).normalize()).multiply(Q2.setFromAxisAngle(UP, spin))
    this.mesh.setMatrixAt(this.n, M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz)))
    const c = this.mesh.instanceColor!.array as Float32Array
    c[this.n * 3] = r
    c[this.n * 3 + 1] = g
    c[this.n * 3 + 2] = b
    this.n++
  }
  end(): void {
    this.mesh.count = this.n
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}
const M = new THREE.Matrix4()
const Q = new THREE.Quaternion()
const Q2 = new THREE.Quaternion()
const E = new THREE.Euler()
const P = new THREE.Vector3()
const S = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

export type SolidKind = 'rock0' | 'rock1' | 'column' | 'spire' | 'crystal0' | 'crystal1' | 'slab' | 'berg' | 'volcano' | 'handL' | 'handR' | 'giantFist'
export type EnergyKind = 'crescent' | 'spear' | 'star' | 'leaf' | 'fist' | 'bolt' | 'lance'

export function makeSolids(): Record<SolidKind, Solids> {
  const rock = rockMat(), ice = iceMat()
  return {
    rock0: new Solids(boulder(3, 17, 1, 0.82, 0.92), rock, 420),
    rock1: new Solids(boulder(12, 12, 1.1, 0.55, 0.8), rock, 260),
    column: new Solids(column(5, 7, 0.25, 0.55), rock, 90),
    spire: new Solids(column(9, 6, 0.95, 0.16), rock, 260),
    crystal0: new Solids(crystal(4), ice, 320),
    crystal1: new Solids(crystal(15), ice, 220),
    slab: new Solids(slab(21), rock, 90),
    berg: new Solids(berg(8), ice, 90),
    handL: new Solids(withEdges(openHand(1), 12), rock, 3),
    handR: new Solids(withEdges(openHand(-1), 12), rock, 3),
    giantFist: new Solids(withEdges(stoneFist(), 12), rock, 3),
    volcano: new Solids(volcanoGeo(), volcanoMat(), 2),
  }
}

function crescentGeo(): THREE.BufferGeometry {
  // a curved blade in the x-y plane, bow toward +y, thickest in the middle, sharp ends
  const pos: number[] = [], idx: number[] = []
  const N = 18
  for (let k = 0; k <= N; k++) {
    const u = k / N, a = (u - 0.5) * 2.9, w = Math.sin(u * Math.PI)
    const ox = Math.sin(a), oy = Math.cos(a) - 0.45
    const inner = 1 - 0.46 * w
    pos.push(ox, oy, 0, ox * (1 - 0.2 * w), (oy + 0.45) * (1 - 0.2 * w) - 0.45, 0.1 * w, ox * inner, (oy + 0.45) * inner - 0.45, 0, ox * (1 - 0.2 * w), (oy + 0.45) * (1 - 0.2 * w) - 0.45, -0.1 * w)
    if (k < N) for (let q = 0; q < 4; q++) {
      const a0 = k * 4 + q, a1 = k * 4 + ((q + 1) % 4)
      idx.push(a0, a0 + 4, a1, a1, a0 + 4, a1 + 4)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
function flatShape(pts: [number, number][], thick: number): THREE.BufferGeometry {
  // a double pyramid over an outline: thin rim, raised middle
  const pos: number[] = []
  for (let k = 0; k < pts.length; k++) {
    const [ax, ay] = pts[k]!, [bx, by] = pts[(k + 1) % pts.length]!
    pos.push(ax, ay, 0, bx, by, 0, 0, 0, thick, bx, by, 0, ax, ay, 0, 0, 0, -thick)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

export function makeEnergy(): Record<EnergyKind, Solids> {
  const m = energyMat()
  m.side = THREE.DoubleSide
  const plain = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const o = g.index ? g.toNonIndexed() : g
    o.deleteAttribute('uv')
    return o
  }
  const star: [number, number][] = []
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * 6.283, d = k % 2 ? 0.3 : 1
    star.push([Math.cos(a - (k % 2 ? 0 : 0.18)) * d, Math.sin(a - (k % 2 ? 0 : 0.18)) * d])
  }
  const fist = new THREE.SphereGeometry(1, 14, 10)
  const spear = new THREE.ConeGeometry(0.28, 2.6, 8, 1)
  spear.translate(0, 0.5, 0)
  return {
    crescent: new Solids(plain(crescentGeo()), m, 40, false),
    spear: new Solids(plain(spear), m, 40, false),
    star: new Solids(flatShape(star, 0.22), m, 24, false),
    leaf: new Solids(flatShape([[0, 1], [0.34, 0.25], [0.26, -0.45], [0, -0.8], [-0.26, -0.45], [-0.34, 0.25]], 0.09), m, 90, false),
    fist: new Solids(plain(fist), m, 24, false),
    bolt: new Solids(flatShape([[0.1, 1.4], [0.42, 0.25], [0.12, 0.25], [0.3, -1.4], [-0.38, 0.0], [-0.05, 0.02]], 0.12), m, 24, false),
    lance: new Solids(flatShape([[0, 1.75], [0.17, 1.12], [0.3, 0.98], [0.1, 0.8], [0.055, 0.2], [0.05, -1.5], [0, -1.8], [-0.05, -1.5], [-0.055, 0.2], [-0.1, 0.8], [-0.3, 0.98], [-0.17, 1.12]], 0.07), m, 6, false),
  }
}
