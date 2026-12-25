// Buildings that blow apart. When the map is built, the merged meshes are cut into loose pieces: every beam, tile, bracket
// and wall panel. Each piece belongs to one breakable box of the sim (Level.landmarks). When that box breaks, its pieces get a speed,
// a spin and a landing point here, once, in a small data texture. The vertex shader does the flight. Reads the sim only.
import * as THREE from 'three/webgpu'
import { attribute, cos, cross, Fn, int, ivec2, max, mix, normalLocal, positionLocal, select, sin, smoothstep, textureLoad, uniform, varying, vec3 } from 'three/tsl'
import type { SimEvent } from '../../sim/events'
import { boxGap } from '../../sim/level/landmarks'
import { terrainAt, type Obb } from '../../sim/physics/geom'
import type { World } from '../../sim/world'
import type { N } from './nature-tsl'

const W = 1024 // texture width
const T = 4 // texels per piece: centre + start, speed + land time, axis + spin, landing height + end + bounce + scale
const WHOLE = 1e7
const G = 15 // a little faster than real, it reads better from far away
const CELL = 1.25 // large surfaces break into parts of about this size, metres
const YARD = 100000 // piece owner: YARD + index of a chunk building
const LOOSE = 200000 // piece owner: LOOSE + index of a cell with things that stand on nothing breakable
const CELLS = 2.4
const LONG = 6.5 // a beam up to this length stays one piece

/** Position (and normal) of a vertex in flight. p: its place in the whole building. */
export function boomNode(p: N): N {
  const b = Boom.current
  if (!b) return p
  return Fn(() => {
    const id = attribute('piece', 'float') as N
    const at = (k: number): N => {
      const i = int(id.add(0.5)).mul(T).add(k) as N
      return textureLoad(b.texture, ivec2(i.mod(W), i.div(W))) as N
    }
    const a = at(0).toVar() as N, v = at(1).toVar() as N, s = at(2).toVar() as N, e = at(3).toVar() as N
    const t = max(b.time.sub(a.w), 0).toVar() as N
    const fly = t.min(v.w).toVar() as N
    const after = max(t.sub(v.w), 0).toVar() as N
    // one small bounce, then it lies still
    const roll = after.min(e.z.mul(2 / G)) as N
    const hop = max(e.z.mul(after).sub(after.mul(after).mul(G / 2)), 0) as N
    const ang = s.w.mul(fly) as N
    const c = cos(ang) as N, q = sin(ang) as N
    const turn = (x: N): N => x.mul(c).add(cross(s.xyz, x).mul(q)).add(s.xyz.mul(s.xyz.dot(x)).mul(c.oneMinus())) as N
    const size = smoothstep(e.y, e.y.add(0.22), t).oneMinus().mul(e.w.oneMinus().mul(smoothstep(0, 0.15, t)).oneMinus()) as N
    const centre = a.xyz.add(vec3(v.x.mul(fly.add(roll.mul(0.35))), v.y.mul(fly).sub(fly.mul(fly).mul(G / 2)).add(hop), v.z.mul(fly.add(roll.mul(0.35))))) as N
    const moved = centre.add(turn(p.sub(a.xyz) as N).mul(size)) as N
    const go = t.greaterThan(0) as N
    normalLocal.assign(select(go, turn(normalLocal as N), normalLocal) as never)
    return select(go, moved, p)
  })() as N
}
void mix
void varying
void positionLocal

/** hx, hy, hz: half size. r: the largest of them */
/** flat: a thin part of a big surface (a roof, a wall). In the air it is fine, on the floor it would look like paper: there it
 *  turns into real rubble (tiles, planks, blocks) of the same colour. layer, c: its surface */
type Piece = { x: number; y: number; z: number; r: number; box: number; hx: number; hy: number; hz: number; flat: boolean; layer: number; c: [number, number, number] }

/** parts smaller than SMALL metres share a piece with their neighbours in a cell of CLUMP metres */
const SMALL = 0.7
const CLUMP = 0.9

export class Boom {
  /** the building shaders of the running match read this one */
  static current: Boom | null = null
  /** clouds, stones and splinters: set by the scenery (ChunkView.blowUp) */
  smoke: (x: number, y: number, z: number, n: number, size: number, speed: number) => void = () => {}
  texture = new THREE.DataTexture(new Float32Array(W * T * 4), W, T, THREE.RGBAFormat, THREE.FloatType)
  readonly time = uniform(0) as unknown as N
  private now = 0
  private d = this.texture.image.data as Float32Array
  private pieces: Piece[] = [{ x: 0, y: 0, z: 0, r: 0, box: -1, hx: 0, hy: 0, hz: 0, flat: false, layer: 0, c: [1, 1, 1] }]
  private byBox = new Map<number, number[]>()
  /** chunk buildings (village) with hanging lanterns and ropes: index, box and first chunk count */
  private yards: { i: number; x0: number; x1: number; z0: number; z1: number; y1: number; n: number; gone: boolean }[] = []
  private loose = new Map<string, number>()
  private cells: { x: number; y: number; z: number; gone: boolean }[] = []
  private solid: World['living']['solid'] | null = null
  private boxes: { b: Obb; i: number }[] = []
  private hard: Obb[] = []
  /** the boxes near the mesh that is being cut */
  private near: { boxes: { b: Obb; i: number }[]; hard: Obb[] } = { boxes: [], hard: [] }
  private world: World
  private dirty = false
  /** clouds that rise when the mass reaches the floor */
  /** real rubble on the floor: set by the scenery (ChunkView.rubble) */
  rubble: (x: number, y: number, z: number, size: number, layer: number, r: number, g: number, b: number) => void = () => {}
  private falls: { t: number; id: number; x: number; y: number; z: number }[] = []
  private puffs: { t: number; x: number; y: number; z: number; big: number }[] = []
  /** the building that falls now: its floors fall as one mass */
  private lean: { until: number; x: number; z: number; y: number; dx: number; dz: number; w: number } | null = null
  /** the mass hits the floor: 0..1, read and cleared by the app (camera, sound) */
  thud = 0
  readonly thudAt = { x: 0, y: 0, z: 0 }
  /** the main mass of a building meets the floor now: size 0..1 (0 = nothing). Read and cleared by the app */
  readonly slam = { k: 0, x: 0, y: 0, z: 0 }
  private slams: { t: number; k: number; x: number; y: number; z: number }[] = []

  constructor(world: World) {
    this.world = world
    Boom.current = this
    // room for all pieces: the size of a texture cannot change later
    const rows = 288
    this.texture.dispose()
    this.d = new Float32Array(W * rows * 4)
    this.texture = new THREE.DataTexture(this.d, W, rows, THREE.RGBAFormat, THREE.FloatType)
    this.texture.minFilter = this.texture.magFilter = THREE.NearestFilter
    for (let i = 0; i < (W * rows) / T; i++) this.d[i * T * 4 + 3] = WHOLE
    const lm = world.level.landmarks
    if (lm) lm.solids.forEach((s, i) => {
      const b = world.geo.obbs[i]!
      if (s) this.boxes.push({ b, i })
      else this.hard.push(b)
    })
    ;(world.level.structures ?? []).forEach((s, i) => {
      const q = { i, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y1: -1e9, n: world.phys.structs[i]?.chunks.length ?? 0, gone: false }
      for (const p of s.parts) {
        q.x0 = Math.min(q.x0, p.x - p.hx)
        q.x1 = Math.max(q.x1, p.x + p.hx)
        q.z0 = Math.min(q.z0, p.z - p.hz)
        q.z1 = Math.max(q.z1, p.z + p.hz)
        q.y1 = Math.max(q.y1, p.y + p.hy)
      }
      if (q.y1 > 3) this.yards.push(q)
    })
    this.texture.needsUpdate = true
  }

  /** The breakable box a part belongs to, or -1 for parts that never break. */
  private owner(x: number, y: number, z: number, reach: number): number {
    let best = -1
    let gap = reach
    for (const q of this.near.boxes) {
      const b = q.b
      if (x < b.min.x - gap || x > b.max.x + gap || y < b.min.y - gap || y > b.max.y + gap || z < b.min.z - gap || z > b.max.z + gap) continue
      const g = boxGap(b, x, y, z)
      if (g < gap) {
        gap = g
        best = q.i
      }
    }
    if (best < 0) {
      // the tip of a spire: it belongs to the highest box under it
      let top = y - 9
      for (const q of this.near.boxes) {
        const b = q.b
        if (x < b.min.x - 0.6 || x > b.max.x + 0.6 || z < b.min.z - 0.6 || z > b.max.z + 0.6 || b.max.y > y || b.max.y <= top) continue
        top = b.max.y
        best = q.i
      }
      if (best >= 0) return best
      if (reach > 3.1) for (const q of this.yards) if (x > q.x0 - 0.9 && x < q.x1 + 0.9 && z > q.z0 - 0.9 && z < q.z1 + 0.9 && y < q.y1) return YARD + q.i
      return this.cell(x, y, z)
    }
    for (const b of this.near.hard) {
      if (x < b.min.x - gap || x > b.max.x + gap || y < b.min.y - gap || y > b.max.y + gap || z < b.min.z - gap || z > b.max.z + gap) continue
      if (boxGap(b, x, y, z) <= gap + 0.004) return this.cell(x, y, z)
    }
    return best
  }

  /** Things that belong to no box: neighbours break together when a blast reaches them. Picture only. */
  private cell(x: number, y: number, z: number): number {
    const k = `${Math.floor(x / CELLS)}/${Math.floor(y / CELLS)}/${Math.floor(z / CELLS)}`
    let i = this.loose.get(k)
    if (i === undefined) this.loose.set(k, (i = this.cells.push({ x: (Math.floor(x / CELLS) + 0.5) * CELLS, y: (Math.floor(y / CELLS) + 0.5) * CELLS, z: (Math.floor(z / CELLS) + 0.5) * CELLS, gone: false }) - 1))
    return LOOSE + i
  }

  private shatterLoose(x: number, y: number, z: number, r: number): void {
    for (let i = 0; i < this.cells.length; i++) {
      const c = this.cells[i]!
      if (c.gone || (c.x - x) ** 2 + (c.y - y) ** 2 + (c.z - z) ** 2 > (r + CELLS * 0.45) ** 2) continue
      c.gone = true
      this.launch(LOOSE + i, x, y, z, 9, 0)
    }
  }

  private piece(x: number, y: number, z: number, hx: number, hy: number, hz: number, box: number, flat: boolean, layer: number, c: [number, number, number]): number {
    if (box < 0 || this.pieces.length >= this.d.length / (T * 4) - 1) return 0
    const id = this.pieces.push({ x, y, z, r: Math.max(hx, hy, hz), box, hx, hy, hz, flat, layer, c }) - 1
    const l = this.byBox.get(box)
    if (l) l.push(id)
    else this.byBox.set(box, [id])
    const o = id * T * 4
    this.d[o] = x
    this.d[o + 1] = y
    this.d[o + 2] = z
    return id
  }

  /** Cut a merged mesh into pieces. Adds the attribute 'piece'. whole: vertices per part when the parts are known (banners). */
  cut(g: THREE.BufferGeometry, reach = 3, whole = 0): THREE.BufferGeometry {
    const P = g.getAttribute('position').array as Float32Array
    const n = P.length / 3
    const COL = g.hasAttribute('color') ? (g.getAttribute('color').array as Float32Array) : null
    const LAY = g.hasAttribute('lay') ? (g.getAttribute('lay').array as Float32Array) : null
    const lo = [1e9, 1e9], hi = [-1e9, -1e9]
    for (let i = 0; i < n; i++) for (const k of [0, 1]) { const v = P[i * 3 + k * 2]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v }
    const close = (b: Obb): boolean => b.min.x < hi[0]! + reach && b.max.x > lo[0]! - reach && b.min.z < hi[1]! + reach && b.max.z > lo[1]! - reach
    this.near = { boxes: this.boxes.filter(q => close(q.b)), hard: this.hard.filter(close) }
    // no index: the triangles that share a place belong together
    const bare = g.getIndex() === null
    const I = bare ? Uint32Array.from({ length: n }, (_, i) => i) : (g.getIndex()!.array as Uint32Array)
    const root = new Int32Array(n)
    for (let i = 0; i < n; i++) root[i] = i
    const find = (i: number): number => {
      while (root[i] !== i) i = root[i] = root[root[i]!]!
      return i
    }
    if (bare) {
      const at = new Map<string, number>()
      for (let i = 0; i < n; i++) {
        const k = `${Math.round(P[i * 3]! * 500)},${Math.round(P[i * 3 + 1]! * 500)},${Math.round(P[i * 3 + 2]! * 500)}`
        const j = at.get(k)
        if (j === undefined) at.set(k, i)
        else root[find(i)] = find(j)
      }
    }
    if (whole > 0) for (let i = 0; i < n; i++) root[i] = i - (i % whole)
    else for (let t = 0; t < I.length; t += 3) {
      const a = find(I[t]!)
      root[find(I[t + 1]!)] = a
      root[find(I[t + 2]!)] = a
    }
    // size of every part
    const box = new Map<number, number[]>()
    for (let i = 0; i < n; i++) {
      const r = find(i)
      let b = box.get(r)
      if (!b) box.set(r, (b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]))
      for (let k = 0; k < 3; k++) {
        const v = P[i * 3 + k]!
        if (v < b[k]!) b[k] = v
        if (v > b[k + 3]!) b[k + 3] = v
      }
    }
    const tris = new Map<number, number>()
    for (let t = 0; t < I.length; t += 3) {
      const r = find(I[t]!)
      tris.set(r, (tris.get(r) ?? 0) + 1)
    }
    const id = new Float32Array(n).fill(-1)
    const made = new Map<string | number, number>()
    const out = new Uint32Array(I.length)
    const extra: number[] = [] // source vertex of every copy
    const extraId: number[] = []
    const copies = new Map<number, number>()
    for (let t = 0; t < I.length; t += 3) {
      const r = find(I[t]!)
      const b = box.get(r)!
      const sx = b[3]! - b[0]!, sy = b[4]! - b[1]!, sz = b[5]! - b[2]!
      const size = Math.max(sx, sy, sz)
      const split = whole === 0 && (size > LONG || (size > 1.8 && tris.get(r)! > 60))
      let key: string | number = r
      let x = (b[0]! + b[3]!) / 2, y = (b[1]! + b[4]!) / 2, z = (b[2]! + b[5]!) / 2
      let hx = sx / 2, hy = sy / 2, hz = sz / 2
      if (split) {
        const c = [0, 1, 2].map(k => (P[I[t]! * 3 + k]! + P[I[t + 1]! * 3 + k]! + P[I[t + 2]! * 3 + k]!) / 3)
        const q = c.map(v => Math.floor(v / CELL))
        key = `${r}/${q[0]}/${q[1]}/${q[2]}`
        x = c[0]!
        y = c[1]!
        z = c[2]!
        hx = Math.min(hx, CELL / 2)
        hy = Math.min(hy, CELL / 2)
        hz = Math.min(hz, CELL / 2)
      }
      let p = made.get(key)
      if (p === undefined) {
        const own = this.owner(x, y, z, reach)
        // small parts (tiles, nails, trims) of the same box that touch the same cell fly as one piece: saves room in the table
        const small = whole === 0 && !split && size < SMALL && own >= 0
        const ck = small ? `s${own}/${Math.floor(x / CLUMP)}/${Math.floor(y / CLUMP)}/${Math.floor(z / CLUMP)}` : ''
        p = small ? made.get(ck) : undefined
        if (p === undefined) {
          const v0 = I[t]!
          p = this.piece(x, y, z, hx, hy, hz, own, split, LAY ? LAY[v0]! : 0, COL ? [COL[v0 * 3]!, COL[v0 * 3 + 1]!, COL[v0 * 3 + 2]!] : [0.6, 0.55, 0.5])
          if (small) made.set(ck, p)
        }
        made.set(key, p)
      }
      for (let k = 0; k < 3; k++) {
        const v = I[t + k]!
        if (id[v] === -1) id[v] = p
        if (id[v] === p) out[t + k] = v
        else {
          // the corner is used by two pieces: give the second one its own copy
          const ck = v * 65536 + p
          let j = copies.get(ck)
          if (j === undefined) {
            copies.set(ck, (j = n + extra.push(v) - 1))
            extraId.push(p)
          }
          out[t + k] = j
        }
      }
    }
    const r = new THREE.BufferGeometry()
    for (const name of Object.keys(g.attributes)) {
      const a = g.getAttribute(name) as THREE.BufferAttribute
      const m = a.itemSize
      const src = a.array as Float32Array
      const dst = new Float32Array((n + extra.length) * m)
      dst.set(src)
      extra.forEach((v, j) => {
        for (let k = 0; k < m; k++) dst[(n + j) * m + k] = src[v * m + k]!
      })
      r.setAttribute(name, new THREE.BufferAttribute(dst, m))
    }
    const ids = new Float32Array(n + extra.length)
    for (let i = 0; i < n; i++) ids[i] = Math.max(0, id[i]!)
    ids.set(extraId, n)
    r.setAttribute('piece', new THREE.BufferAttribute(ids, 1))
    r.setIndex(new THREE.BufferAttribute(out, 1))
    r.computeBoundingSphere()
    r.boundingSphere!.radius += 20 // pieces fly out
    this.texture.needsUpdate = true
    return r
  }

  /** Same shape for a mesh that never breaks. */
  static still(g: THREE.BufferGeometry): THREE.BufferGeometry {
    g.setAttribute('piece', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count), 1))
    return g
  }

  private floorAt(x: number, z: number, y: number): number {
    let h = terrainAt(this.world.geo.hf, x, z)?.h ?? -60
    if (h < -20) h = -60
    for (const b of this.hard) if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y < y + 0.3 && b.max.y > h) h = b.max.y
    return h
  }

  /**
   * A building loses its feet and falls as one mass: every piece turns with the same speed around the same line on the floor,
   * so floors and roofs stay together in the air. Each piece lies still where it meets the ground. Near the blow parts fly off.
   */
  private topple(i: number, x: number, y: number, z: number): void {
    const list = this.byBox.get(i), q = this.lean
    if (!list || !q) return
    const R = Math.random, d = this.d
    let n = 0
    for (const id of list) {
      const o = id * T * 4
      if (d[o + 3]! < WHOLE) continue
      const p = this.pieces[id]!
      const ex = p.x - x, ey = p.y - y, ez = p.z - z
      const near = Math.sqrt(ex * ex + ey * ey + ez * ez)
      if (near < 2.6 && R() < 0.75) {
        this.throwOne(id, x, y, z, 9, 0, 0)
        continue
      }
      // axis on the floor, across the way it falls: (dz, 0, -dx) turns up towards (dx, dz)
      const h = p.y - q.y
      const along = (p.x - q.x) * q.dx + (p.z - q.z) * q.dz
      const loose = R() < 0.14 ? 1 : 0
      const w = q.w * (1 + (R() - 0.5) * 0.06)
      const j = 0.25 + loose * 1.6
      const vx = q.dx * w * h + (R() - 0.5) * j, vz = q.dz * w * h + (R() - 0.5) * j
      const vy = Math.max(-3.5, -w * along) + (R() - 0.5) * j * 0.5
      // the lower part gives way first; a short wave runs up
      const wait = Math.max(0, h) * 0.012 + R() * 0.03
      this.fly(id, vx, vy, vz, wait, loose ? [R() - 0.5, R() - 0.5, R() - 0.5] : [q.dz, 0, -q.dx], loose ? 2 + R() * 5 : w, 0.9)
      if (n++ % 9 === 0) {
        const land = d[o + 7]!
        this.puffs.push({ t: this.now + wait + land, x: p.x + vx * land, y: d[o + 12]!, z: p.z + vz * land, big: Math.min(1, 0.35 + p.r * 0.3 + h * 0.04) })
      }
    }
    this.dirty = true
  }

  /** One piece with a given speed and spin. keep: chance that it stays as rubble. */
  private fly(id: number, vx: number, vy: number, vz: number, wait: number, axis: number[], spin: number, keep: number): void {
    const p = this.pieces[id]!, d = this.d, o = id * T * 4, R = Math.random
    const thin = Math.min(p.hx, p.hy, p.hz)
    const rest = Math.min(0.55, thin + 0.25 * R()) + 0.03
    let floor = this.floorAt(p.x + vx * 0.6, p.z + vz * 0.6, p.y) + rest
    let land = 0
    for (let k = 0; k < 3; k++) {
      land = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * Math.max(0, p.y - floor)))) / G
      floor = this.floorAt(p.x + vx * land, p.z + vz * land, p.y) + rest
    }
    const deep = floor < -30
    const hit = Math.abs(vy - G * land)
    const al = Math.hypot(axis[0]!, axis[1]!, axis[2]!) || 1
    const stay = !deep && !p.flat && R() < (p.r > 0.35 ? keep : keep * 0.55)
    if (p.flat && !deep) this.falls.push({ t: this.now + wait + land, id, x: p.x + vx * land, y: floor - rest, z: p.z + vz * land })
    d.set([this.now + wait, vx, vy, vz, Math.max(0.05, land), axis[0]! / al, axis[1]! / al, axis[2]! / al, spin, floor, stay ? 1e6 : p.flat ? land : land + 3 + R() * 7, deep ? 0 : Math.min(1.8, hit * 0.1), p.flat ? 0.55 : p.r > 2.2 ? 0.8 : 1], o + 3)
  }

  /** A blow that does not break the part: pieces near it come off, more with every hit. */
  private chipOff(i: number, x: number, y: number, z: number, left: number): void {
    const list = this.byBox.get(i)
    if (!list) return
    const d = this.d
    let gone = 0
    for (const id of list) if (d[id * T * 4 + 3]! < WHOLE) gone++
    let n = Math.ceil((1 - left) * 0.5 * list.length) - gone
    if (n <= 0) return
    const near = list.filter(id => d[id * T * 4 + 3]! >= WHOLE && this.pieces[id]!.r < 2.2).map(id => {
      const p = this.pieces[id]!
      return { id, g: (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 }
    }).sort((a, b) => a.g - b.g)
    for (const q of near) {
      if (n-- <= 0 || q.g > 12) break
      this.throwOne(q.id, x, y, z, 5, 0, 0.7)
      this.dirty = true
    }
  }

  /** Throw the pieces of one box. (x, y, z): the blast. power: metres per second near it. */
  private launch(i: number, x: number, y: number, z: number, power: number, wait: number): void {
    const list = this.byBox.get(i)
    if (!list) return
    for (const id of list) this.throwOne(id, x, y, z, power, wait, 0.62)
    this.dirty = true
  }

  /** keep: chance that a big piece stays as rubble (0: the usual). */
  private throwOne(id: number, x: number, y: number, z: number, power: number, wait: number, keep: number): void {
    const R = Math.random
    const d = this.d
    {
      const o = id * T * 4
      if (d[o + 3]! < WHOLE) return // flies already
      const p = this.pieces[id]!
      let dx = p.x - x, dy = p.y - y, dz = p.z - z
      const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
      dx /= l
      dy /= l
      dz /= l
      const light = 1.25 - Math.min(0.6, p.r * 0.35)
      const sp = (power * (0.35 + 0.65 / (1 + l * 0.13)) * light + 1) * (0.55 + R() * 0.75)
      const vx = dx * sp + (R() - 0.5) * 3
      const vz = dz * sp + (R() - 0.5) * 3
      const vy = Math.max(-1, dy * sp * 0.5) + power * 0.32 * light * (0.3 + R()) + R() * 1.5
      const start = this.now + wait + Math.min(0.5, l * 0.02) + R() * 0.07
      // where does it land?
      const thin = Math.min(p.hx, p.hy, p.hz)
      const rest = Math.min(0.5, thin) + 0.03
      let floor = this.floorAt(p.x + vx * 0.9, p.z + vz * 0.9, p.y) + rest
      let land = 0
      for (let k = 0; k < 3; k++) {
        const h = Math.max(0, p.y - floor)
        land = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * h))) / G
        floor = this.floorAt(p.x + vx * land, p.z + vz * land, p.y) + rest
      }
      const deep = floor < -30
      const hit = Math.abs(vy - G * land)
      // it turns a whole number of times and lands on its flat side
      let ax = R() - 0.5, ay = (R() - 0.5) * 0.6, az = R() - 0.5
      let turn = Math.PI * 2 * Math.max(1, Math.round((0.35 + R() * 0.9) * light * land))
      if (p.hy > thin * 1.3) {
        ax = p.hx <= p.hz ? 0 : 1
        ay = 0
        az = 1 - ax
        turn += Math.PI / 2
      }
      if (R() < 0.5) turn = -turn + (p.hy > thin * 1.3 ? Math.PI : 0)
      const al = Math.sqrt(ax * ax + ay * ay + az * az) || 1
      ax /= al
      ay /= al
      az /= al
      // one part of the pieces stays as rubble until the round ends, the rest goes after some seconds
      if (p.flat && !deep) this.falls.push({ t: start + land, id, x: p.x + vx * land, y: floor - rest, z: p.z + vz * land })
      const stay = !deep && !p.flat && (p.r > 0.35 ? R() < Math.max(0.5, keep) : R() < 0.35)
      d.set([start, vx, vy, vz, Math.max(0.05, land), ax, ay, az, turn / Math.max(0.05, land), 0, stay ? 1e6 : p.flat ? land : land + 1.5 + R() * 5, deep ? 0 : Math.min(3.2, hit * 0.2), p.flat ? 0.55 : p.r > 2.2 ? 0.8 : 1], o + 3)
    }
  }

  onEvents(events: readonly SimEvent[], world: World): void {
    this.world = world
    if (this.solid !== world.living.solid) {
      if (this.solid) for (let i = 0; i < this.pieces.length; i++) this.d[i * T * 4 + 3] = WHOLE
      this.solid = world.living.solid
      for (const q of this.yards) q.gone = false
      for (const q of this.cells) q.gone = false
      this.falls.length = this.puffs.length = this.slams.length = 0
      this.dirty = true
    }
    // lanterns and ropes on a village building fall with it
    if (world.tick % 6 === 0) for (const q of this.yards) {
      if (q.gone || (world.phys.structs[q.i]?.chunks.length ?? 0) > q.n * 0.62) continue
      q.gone = true
      this.launch(YARD + q.i, (q.x0 + q.x1) / 2, 1, (q.z0 + q.z1) / 2, 6, 0)
    }
    const lm = world.level.landmarks
    if (!lm) return
    for (const e of events) {
      if (e.kind === 'blast' && e.a > 1) this.shatterLoose(e.x, e.y, e.z, e.a * 0.9)
      else if (e.kind === 'crater' || e.kind === 'pound') this.shatterLoose(e.x, e.y, e.z, Math.max(1.4, e.a * 0.8))
      else if (e.kind === 'through' || e.kind === 'splat') this.shatterLoose(e.x, e.y + 0.6, e.z, 1.2)
      if (e.kind === 'solid') {
        const b = world.geo.obbs[e.a]!
        const up = b.c.y < -500 ? 10000 : 0
        this.launch(e.a, e.x, e.y, e.z, 10, 0)
        const big = Math.min(1, (b.half.x + b.half.y + b.half.z) / 6)
        this.smoke(b.c.x, b.c.y + up, b.c.z, 2 + Math.round(big * 5), 1.4 + big * 1.6, 0.9 + big)
        // a floating stone is drawn as one body: it bursts into rocks
        if (!this.byBox.has(e.a)) for (let k = 0; k < 12; k++) this.rubble(b.c.x + (Math.random() - 0.5) * b.half.x * 1.6, b.c.y + up + (Math.random() - 0.5) * b.half.y, b.c.z + (Math.random() - 0.5) * b.half.z * 1.6, 0.55, 5, 0.42, 0.38, 0.33)
      } else if (e.kind === 'crack') {
        this.chipOff(e.a, e.x, e.y, e.z, Math.max(0, world.living.solid.hp[e.a]! / (lm.solids[e.a]?.hp || 1)))
        this.smoke(e.x, e.y, e.z, 1, 0.8, 0.6)
      } else if (e.kind === 'demolish') {
        this.startLean(e, world)
        const from = this.puffs.length
        lm.solids.forEach((s, i) => {
          if (!s || s.mark !== e.a) return
          const b = world.geo.obbs[i]!
          const y = b.c.y < -500 ? b.c.y + 10000 : b.c.y
          this.topple(i, e.x, e.y, e.z)
          if (i % 3 === 0) this.smoke(b.c.x, y - b.half.y, b.c.z, 2, 2.2, 0.8)
        })
        // when most of it has come down: that is the blow that everybody feels
        const land = this.puffs.slice(from).filter(q => q.y > -30).sort((a, b) => a.t - b.t)
        if (land.length > 2) {
          const q = land[Math.floor(land.length * 0.55)]!
          let x = 0, z = 0
          for (const p of land) {
            x += p.x / land.length
            z += p.z / land.length
          }
          this.slams.push({ t: q.t, k: Math.min(1, 0.25 + land.length / 34), x, y: q.y, z })
        }
      }
    }
  }

  /** Which way it falls: to the side where the feet are gone. Floors that follow at once use the same line. */
  private startLean(e: SimEvent, world: World): void {
    if (this.lean && this.now < this.lean.until) {
      this.lean.until = this.now + 0.25
      return
    }
    let x = 0, z = 0, n = 0, y = 1e9, top = -1e9
    world.level.landmarks!.solids.forEach((s, i) => {
      if (!s || s.mark !== e.a) return
      const b = world.geo.obbs[i]!, up = b.c.y < -500 ? 10000 : 0
      x += b.c.x
      z += b.c.z
      n++
      y = Math.min(y, b.min.y + up)
      top = Math.max(top, b.max.y + up)
    })
    if (n === 0) return
    x /= n
    z /= n
    let dx = e.x - x, dz = e.z - z
    const l = Math.hypot(dx, dz)
    if (l < 0.3) {
      const a = Math.random() * 6.283
      dx = Math.cos(a)
      dz = Math.sin(a)
    } else {
      dx /= l
      dz /= l
    }
    // tall and thin buildings lean far, flat ones sink down
    this.lean = { until: this.now + 0.25, x, z, y, dx, dz, w: 0.28 + 0.3 * Math.min(1, (top - y) / 9) }
  }

  update(dt: number): void {
    this.now += dt
    if (dt > 0) for (let k = this.falls.length - 1; k >= 0; k--) {
      const q = this.falls[k]!
      if (q.t > this.now) continue
      this.falls[k] = this.falls[this.falls.length - 1]!
      this.falls.pop()
      const p = this.pieces[q.id]!
      this.rubble(q.x, q.y, q.z, p.r, p.layer, p.c[0], p.c[1], p.c[2])
    }
    for (let k = this.slams.length - 1; k >= 0; k--) {
      const q = this.slams[k]!
      if (q.t > this.now) continue
      this.slams.splice(k, 1)
      if (q.k > this.slam.k) Object.assign(this.slam, { k: q.k, x: q.x, y: q.y, z: q.z })
    }
    for (let k = this.puffs.length - 1; k >= 0; k--) {
      const q = this.puffs[k]!
      if (q.t > this.now) continue
      this.puffs.splice(k, 1)
      if (q.y < -30) continue
      this.smoke(q.x, q.y + 0.3, q.z, 2, 1.6 + q.big * 2.2, 0.5 + q.big * 0.8)
      this.thud = Math.min(1, this.thud + 0.05 + q.big * 0.12)
      this.thudAt.x = q.x
      this.thudAt.y = q.y
      this.thudAt.z = q.z
    }
    ;(this.time as unknown as { value: number }).value = this.now
    if (this.dirty) {
      this.dirty = false
      this.texture.needsUpdate = true
    }
  }

  get count(): number {
    return this.pieces.length
  }
}
