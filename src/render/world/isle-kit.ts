// Shared parts of the outer islands: merged dressing that falls when its building breaks, lamp glow, steam, light shafts,
// leaves in the wind. Reads the sim, never writes.
import * as THREE from 'three/webgpu'
import { int, ivec2, normalLocal, textureLoad } from 'three/tsl'
import { boxGap } from '../../sim/level/landmarks'
import type { World } from '../../sim/world'
import type { Atmosphere } from '../atmosphere'
import { Batch } from './arch-kit'
import { L, surface } from './arch-tex'
import { clock, type N, nz, rng, WIND } from './nature-common'
import { attribute, cameraPosition, cameraWorldMatrix, cos, cross, dot, float, max, mix, normalize, positionLocal, pow, sin, smoothstep, step, uniform, varying, vec2, vec3, vec4 } from './nature-tsl'
import { pushV } from './react-field'

// ---------------------------------------------------------------- what an item hangs on
/** box: index of a breakable box. mark: name of a landmark. struct: name of a chunk building. An item falls when one of them is gone. */
export type Owner = { box?: number; mark?: string; struct?: string; /** a place: the thing stands alone and breaks when a blast reaches it */ at?: [number, number, number] }[]
export const FREE: Owner = []
const ROOM = 2048
const WHOLE = 1e7

/** One number per group in a small texture: the time when the group broke. */
export class Breaks {
  /** of the running match; index.ts tells them about blasts */
  static all: Breaks[] = []
  static begin(): void {
    Breaks.all = []
  }
  readonly tex: THREE.DataTexture
  readonly now = uniform(0) as N
  private t = new Float32Array(ROOM).fill(WHOLE)
  private groups: { boxes: number[]; marks: number[]; structs: { i: number; n: number }[]; at?: [number, number, number]; hit?: boolean }[] = [{ boxes: [], marks: [], structs: [] }]
  private ids = new Map<string, number>()
  private time = 0
  private tick = 0
  constructor(private world: World) {
    Breaks.all.push(this)
    this.tex = new THREE.DataTexture(this.t, ROOM, 1, THREE.RedFormat, THREE.FloatType)
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter
    this.tex.needsUpdate = true
  }
  group(o: Owner): number {
    if (!o.length) return 0
    const key = JSON.stringify(o)
    const got = this.ids.get(key)
    if (got !== undefined) return got
    const g = { boxes: [] as number[], marks: [] as number[], structs: [] as { i: number; n: number }[], at: o[0]?.at, hit: false }
    const lv = this.world.level
    for (const q of o) {
      if (q.box !== undefined && q.box >= 0) g.boxes.push(q.box)
      const m = q.mark ? (lv.landmarks?.marks.findIndex(k => k.name === q.mark) ?? -1) : -1
      if (m >= 0) g.marks.push(m)
      const s = q.struct ? (lv.structures ?? []).findIndex(k => k.name === q.struct) : -1
      if (s >= 0) g.structs.push({ i: s, n: this.world.phys.structs[s]?.chunks.length ?? 0 })
    }
    const id = Math.min(ROOM, this.groups.push(g)) - 1
    this.ids.set(key, id)
    return id
  }
  /** the owner of a thing that stands alone at this place */
  spot(x: number, y: number, z: number): Owner {
    const k = 2.2, c = (v: number): number => Math.round((Math.floor(v / k) + 0.5) * k * 100) / 100
    return [{ at: [c(x), c(y), c(z)] }]
  }
  /** A blast at a place, in map units. */
  blast(x: number, y: number, z: number, r: number): void {
    for (let i = 1; i < this.groups.length && i < ROOM; i++) {
      const g = this.groups[i]!
      if (g.at && !g.hit && (g.at[0] - x) ** 2 + (g.at[1] - y) ** 2 + (g.at[2] - z) ** 2 < (r + 1) ** 2) g.hit = true
    }
  }
  /** a new round */
  reset(): void {
    for (const g of this.groups) g.hit = false
  }

  /** the breakable box next to a point */
  boxAt(x: number, y: number, z: number, reach = 1.2): Owner {
    const lm = this.world.level.landmarks
    let best = -1, gap = reach
    lm?.solids.forEach((s, i) => {
      if (!s) return
      const g = boxGap(this.world.geo.obbs[i]!, x, y, z)
      if (g < gap) { gap = g; best = i }
    })
    return best < 0 ? this.spot(x, y, z) : [{ box: best }]
  }
  update(world: World, dt: number): void {
    this.world = world
    this.time += dt
    this.now.value = this.time
    if (this.tick++ % 3) return
    const st = world.living.solid
    let dirty = false
    for (let i = 1; i < this.groups.length && i < ROOM; i++) {
      const g = this.groups[i]!
      const gone = g.hit === true || g.boxes.some(b => st.hp[b]! <= 0) || g.marks.some(m => st.down[m]) || g.structs.some(s => (world.phys.structs[s.i]?.chunks.length ?? 0) < s.n * 0.62)
      if (gone === this.t[i]! < WHOLE) continue
      this.t[i] = gone ? this.time : WHOLE
      dirty = true
    }
    if (dirty) this.tex.needsUpdate = true
  }
  /** seconds since the group broke, < 0 while it stands */
  since(group: N): N {
    return this.now.sub((textureLoad(this.tex, ivec2(int(group.add(0.01)), 0)) as N).x)
  }
}

// ---------------------------------------------------------------- merged dressing
type Opt = {
  /** 0 = it drops, 0.8 = it is thrown */
  power?: number
  /** own wind weight for a vertex, metres */
  sway?: (x: number, y: number, z: number) => number
  phase?: number
  floor?: number
}
/** Collects parts that are built with the mesh kit. One mesh, one draw call. */
export class Kit {
  private pos: number[] = []
  private nor: number[] = []
  private uv: number[] = []
  private col: number[] = []
  private info: number[] = [] // layer, wind weight, wind phase, height of the ground
  private gv: number[] = [] // centre of the part, group + power
  private idx: number[] = []
  constructor(private br: Breaks, private floor: (x: number, z: number) => number) {}
  add(owner: Owner, f: (b: Batch) => void, o: Opt = {}): void {
    const b = new Batch()
    f(b)
    if (b.empty) return
    const g = b.geometry(), P = g.getAttribute('position').array, n = P.length / 3, base = this.pos.length / 3
    const s = g.getAttribute('swy'), lay = g.getAttribute('lay').array
    g.computeBoundingBox()
    const c = g.boundingBox!.getCenter(new THREE.Vector3())
    const fl = o.floor ?? this.floor(c.x, c.z)
    if (owner === FREE) owner = this.br.spot(c.x, c.y, c.z)
    const id = this.br.group(owner) + Math.min(0.9, 0.05 + (o.power ?? 0.5) * 0.9)
    const push = (to: number[], from: ArrayLike<number>): void => { for (let i = 0; i < from.length; i++) to.push(from[i]!) }
    push(this.pos, P); push(this.nor, g.getAttribute('normal').array); push(this.uv, g.getAttribute('uv').array); push(this.col, g.getAttribute('color').array)
    for (let i = 0; i < n; i++) {
      this.info.push(lay[i]!, o.sway ? o.sway(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!) : s ? s.getX(i) : 0, o.phase ?? (s ? s.getY(i) : 0), Math.max(-40, fl))
      this.gv.push(c.x, c.y, c.z, id)
    }
    const I = g.getIndex()!.array
    for (let i = 0; i < I.length; i++) this.idx.push(I[i]! + base)
  }
  get tris(): number { return this.idx.length / 3 }
  mesh(name: string, soft: boolean): THREE.Mesh {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setAttribute('info', new THREE.Float32BufferAttribute(this.info, 4))
    g.setAttribute('gv', new THREE.Float32BufferAttribute(this.gv, 4))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    g.boundingSphere!.radius += 4
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.info = []; this.gv = []
    const m = new THREE.Mesh(g, kitMaterial(this.br, soft))
    m.name = name
    m.castShadow = m.receiveShadow = true
    return m
  }
}

function kitMaterial(br: Breaks, soft: boolean): THREE.Material {
  const m = new THREE.MeshStandardNodeMaterial({ side: soft ? THREE.DoubleSide : THREE.FrontSide })
  const info: N = attribute('info', 'vec4'), gv: N = attribute('gv', 'vec4')
  surface(m, { uv: attribute('uv', 'vec2'), layer: varying(info.x), color: varying(attribute('color', 'vec3')) })
  const t0: N = br.since(gv.w.floor()), t = max(t0, 0), power = gv.w.fract()
  const c = gv.xyz, h1 = sin(c.x.mul(12.7).add(c.y.mul(31.1)).add(c.z.mul(7.3))).mul(437.5).fract(), h2 = h1.mul(57.3).fract()
  // flight: a push, gravity, then it lies on the ground and goes
  const vel = vec3(cos(h1.mul(6.283)), 0, sin(h1.mul(6.283))).mul(power.mul(6).mul(h2.add(0.3)))
  const up = power.mul(6).mul(h2.mul(0.7).add(0.3))
  const y = c.y.add(up.mul(t)).sub(t.mul(t).mul(7.5))
  const rest = info.w.add(0.12), air = step(rest, y)
  // after it lands it slides no more: the time of landing, solved once
  const land = up.add(max(up.mul(up).add(c.y.sub(rest).max(0).mul(30)), 0).sqrt()).div(15)
  const tl = t.min(land)
  const ax = normalize(vec3(h1.sub(0.5), 0.2, h2.sub(0.5))), an = tl.mul(power.mul(9).mul(h2.add(0.4)))
  const turn = (v: N): N => v.mul(cos(an)).add(cross(ax, v).mul(sin(an))).add(ax.mul(dot(ax, v)).mul(cos(an).oneMinus()))
  const size = smoothstep(land.add(4.5), land.add(3.2), t)
  let p: N = positionLocal
  if (soft) {
    const a = sin(clock.mul(1.7).add(info.z)).add(sin(clock.mul(2.9).add(info.z.mul(2.3)).add(p.y)).mul(0.4))
    const g = pushV(p.xz), kick = info.y.mul(4.5).min(0.7)
    p = p.add(vec3(a.mul(info.y), 0, sin(clock.mul(1.3).add(info.z).add(p.x.mul(0.6))).mul(info.y).mul(0.7))).add(vec3(g.x, g.length().mul(0.25), g.y).mul(kick))
  }
  const go = step(0.0001, t0)
  const flown = vec3(c.x, mix(rest, y, air).max(rest.min(c.y)), c.z).add(vel.mul(tl)).add(turn(p.sub(c)).mul(size))
  m.positionNode = mix(p, flown, go)
  void normalLocal
  if (soft) m.emissiveNode = (m.emissiveNode as N).mul(go.oneMinus().max(0.25))
  return m
}

/** A paper lantern with few triangles, for the long strings. Same shape and wind as paperLantern. */
export function smallLantern(b: Batch, x: number, y: number, z: number, r: number, color: number, power = 2.4): void {
  b.at(x, y, z).noAO()
  b.sway = [0.1, (x * 3.7 + z * 5.1) % 6.28]
  b.pivot = y
  const h = r * 2.1, w = [0.5, 0.86, 1, 0.86, 0.5]
  b.paint(0x2a1a14, L.PAINT).lathe(0, 0, [[0.012, 0], [0.012, -0.2], [r * 0.5, -0.2], [r * 0.46, -0.28]], 6)
  for (let i = 0; i < 4; i++) b.paint(color, L.GLOW, 0).bright(power * (i % 3 ? 1.08 : 0.8)).lathe(0, 0, [[r * w[i]!, -0.27 - (h * i) / 4], [r * w[i + 1]!, -0.27 - (h * (i + 1)) / 4]], 8)
  b.paint(0x2a1a14, L.PAINT).lathe(0, 0, [[r * 0.5, -0.26 - h], [r * 0.46, -0.34 - h], [0.03, -0.35 - h], [0.045, -0.55 - h], [0, -0.56 - h]], 6)
  b.sway = [0, 0]
}

// ---------------------------------------------------------------- instanced quads
const quads = (a: number[], b: number[], centre: THREE.Vector3, r: number): THREE.InstancedBufferGeometry => {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(a), 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(b), 4))
  g.instanceCount = a.length / 4
  g.boundingSphere = new THREE.Sphere(centre, r)
  return g
}
const axis = (x: number, y: number): N => (cameraWorldMatrix as N).mul(vec4(x, y, 0, 0)).xyz
const A = (): N => attribute('iA', 'vec4'), B = (): N => attribute('iB', 'vec4'), Q = (): N => attribute('position', 'vec3')

/** k 0: halo of a lamp. 1: firefly. 2: pool of light on the ground */
export type Glow = { x: number; y: number; z: number; s: number; k: 0 | 1 | 2; hue: number; power: number; group?: number }
/** Additive light: halos, pools on the ground and fireflies in one draw. hue 0 red, 1 gold, 2 green. */
export function glows(list: Glow[], br: Breaks, centre: THREE.Vector3, r: number): THREE.Mesh {
  const a: number[] = [], b: number[] = []
  list.forEach((q, i) => { a.push(q.x, q.y, q.z, q.s); b.push(q.k + (q.group ?? 0) * 4, q.hue, q.power, (i * 0.6180339) % 1) })
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide })
  const iA = A(), iB = B(), p = Q(), t = clock
  const kind = iB.x.mod(4), grp = iB.x.div(4).floor(), fly = step(0.5, kind).mul(step(kind, 1.5)), flat = step(1.5, kind)
  const ph = iB.w.mul(40)
  const roam = vec3(sin(t.mul(0.43).add(ph)).mul(1.5).add(sin(t.mul(1.1).add(ph.mul(2))).mul(0.4)), sin(t.mul(0.61).add(ph.mul(1.7))).mul(0.6), cos(t.mul(0.37).add(ph.mul(1.3))).mul(1.5).add(cos(t.mul(0.9).add(ph)).mul(0.4)))
  const at = iA.xyz.add(roam.mul(fly))
  const eye = normalize(cameraPosition.sub(at))
  const face = at.add(axis(1, 0).mul(p.x).add(axis(0, 1).mul(p.y)).mul(iA.w)).add(eye.mul(0.35).mul(fly.oneMinus()))
  const lying = at.add(vec3(p.x, 0, p.y).mul(iA.w))
  m.positionNode = mix(face, lying, flat)
  const pulse = smoothstep(-0.2, 0.9, sin(t.mul(1.3).add(ph))), flick = sin(t.mul(3.1).add(ph)).mul(0.06).add(0.94)
  const lit = step(br.since(grp), 0)
  const k: N = varying(iB.z.mul(mix(flick, pulse, fly)).mul(lit)), q: N = varying(p.xy), hue: N = varying(iB.y), f: N = varying(fly)
  const d = q.length().mul(2).oneMinus().max(0)
  const shape = mix(d.mul(d).mul(d), d.mul(d).mul(0.5).add(smoothstep(0.72, 0.86, d).mul(2.4)), f)
  const col = mix(mix(vec3(1, 0.27, 0.07), vec3(1, 0.6, 0.18), hue.min(1)), vec3(0.72, 1, 0.24), hue.sub(1).max(0))
  m.colorNode = col.mul(shape).mul(k)
  const mesh = new THREE.Mesh(quads(a, b, centre, r), m)
  mesh.renderOrder = 4
  mesh.name = 'glow'
  return mesh
}

/** Steam (white, soft) or spray: puffs that rise, grow and fade. */
export type Vapour = { x: number; y: number; z: number; s: number; rise: number; n: number; alpha: number; spread: number }
export function vapour(list: Vapour[], tint: N, centre: THREE.Vector3, rad: number): THREE.Mesh {
  const a: number[] = [], b: number[] = [], r = rng(515)
  for (const q of list) for (let i = 0; i < q.n; i++) { a.push(q.x + (r() - 0.5) * q.spread, q.y, q.z + (r() - 0.5) * q.spread * 0.6, q.s * (0.8 + r() * 0.5)); b.push(q.rise, i / q.n + r() * 0.1, r(), q.alpha) }
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const iA = A(), iB = B(), p = Q()
  const life = clock.mul(iB.z.mul(0.1).add(0.24)).add(iB.y).fract()
  const at = iA.xyz.add(vec3(life.mul(life).mul(WIND[0] * 0.9), life.mul(iB.x), life.mul(life).mul(WIND[1] * 0.9)))
  m.positionNode = at.add(axis(1, 0).mul(p.x).add(axis(0, 1).mul(p.y)).mul(iA.w).mul(life.mul(1.3).add(0.4)))
  const q: N = varying(p.xy), seed: N = varying(iB.z), al: N = varying(smoothstep(0, 0.18, life).mul(smoothstep(1, 0.35, life)).mul(iB.w))
  const n = nz(q.mul(0.3).add(vec2(seed.mul(5), seed.mul(9).sub(clock.mul(0.02)))))
  m.colorNode = tint.mul(n.r.mul(0.35).add(0.8))
  m.opacityNode = smoothstep(0, 1, float(1).sub(q.length().mul(2)).add(n.r.sub(0.5).mul(0.7))).mul(smoothstep(0.5, 0.2, q.length())).mul(al)
  const mesh = new THREE.Mesh(quads(a, b, centre, rad), m)
  mesh.renderOrder = 3
  mesh.name = 'vapour'
  return mesh
}

/** Leaves, petals or confetti that fall slowly through a box and drift with the wind. */
export function falling(n: number, seed: number, at: (r: () => number) => [number, number, number], drop: number, size: [number, number], c0: number, c1: number, centre: THREE.Vector3, rad: number): THREE.Mesh {
  const a: number[] = [], b: number[] = [], r = rng(seed)
  for (let i = 0; i < n; i++) { a.push(...at(r), r()); b.push(r(), r(), r(), r()) }
  const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })
  const iA = A(), iB = B(), p = Q(), t = clock
  const life = t.mul(iB.x.mul(0.03).add(0.05)).add(iA.w).fract()
  const s = sin(t.mul(1.5).add(iB.y.mul(30))), c = cos(t.mul(1.2).add(iB.z.mul(30)))
  const pos = vec3(iA.x.add(life.mul(WIND[0] * 6)).add(s.mul(0.6)), iA.y.sub(life.mul(drop)), iA.z.add(life.mul(WIND[1] * 6)).add(c.mul(0.6)))
  const e1 = normalize(vec3(c, s.mul(0.6), s)), e2 = normalize(vec3(s.negate(), c.mul(0.7), c))
  // a leaf: the ends of the quad are pinched
  const w = p.y.mul(size[1]).mul(p.x.abs().mul(-1.7).add(1))
  m.positionNode = pos.add(e1.mul(p.x.mul(size[0])).add(e2.mul(w)).mul(smoothstep(0, 0.06, life).mul(smoothstep(1, 0.92, life))))
  const k0 = new THREE.Color(c0), k1 = new THREE.Color(c1)
  const col = mix(vec3(k0.r, k0.g, k0.b), vec3(k1.r, k1.g, k1.b), varying(iB.w))
  m.colorNode = col
  m.emissiveNode = col.mul(0.16)
  const mesh = new THREE.Mesh(quads(a, b, centre, rad), m)
  mesh.name = 'falling'
  return mesh
}

/** Tall soft sheets of light along the sun direction. x, y, z: the foot. */
export function shafts(atm: Atmosphere, list: { x: number; y: number; z: number; w: number; h: number }[], power: number, centre: THREE.Vector3, rad: number): THREE.Mesh {
  const a: number[] = [], b: number[] = []
  list.forEach((s, i) => { a.push(s.x, s.y, s.z, s.w); b.push(s.h, (i * 0.618) % 1, 0, 0) })
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })
  const iA = A(), iB = B(), p = Q(), sun: N = atm.sunDir
  const view = normalize(cameraPosition.sub(iA.xyz)), side = normalize(sun.cross(view))
  m.positionNode = iA.xyz.add(sun.mul(p.y.add(0.5).mul(iB.x))).add(side.mul(p.x.mul(iA.w)))
  const q: N = varying(p.xy), id: N = varying(iB.y)
  const face: N = varying(smoothstep(0.98, 0.7, dot(view, sun).abs()).mul(smoothstep(3, 9, cameraPosition.sub(iA.xyz).length())))
  const rays = nz(vec2(q.x.mul(0.24).add(id.mul(5)), clock.mul(0.006).add(id))).g
  m.colorNode = vec3(1, 0.86, 0.5).mul(smoothstep(0.5, 0.1, q.x.abs()).mul(smoothstep(-0.5, -0.25, q.y)).mul(smoothstep(0.5, 0.1, q.y)).mul(pow(rays, 2)).mul(face).mul(power))
  const mesh = new THREE.Mesh(quads(a, b, centre, rad), m)
  mesh.renderOrder = 3
  mesh.name = 'shafts'
  return mesh
}
