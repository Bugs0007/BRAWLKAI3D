// Buildings that blow apart. When the map is built, the merged meshes are cut into loose pieces: every beam, tile, bracket
// and wall panel. Each piece belongs to one breakable box of the sim (Level.landmarks). When that box breaks, its pieces become
// parts of large bodies (ruin.ts): a slab of a wall, half a roof. The vertex shader moves them. Reads the sim only.
import * as THREE from 'three/webgpu'
import { attribute, cos, cross, Fn, If, int, ivec2, max, normalLocal, sin, float, smoothstep, step, textureLoad, uniform, varyingProperty } from 'three/tsl'
import type { SimEvent } from '../../sim/events'
import { boxGap } from '../../sim/level/landmarks'
import { terrainAt, type Obb } from '../../sim/physics/geom'
import type { World } from '../../sim/world'
import type { N } from './nature-tsl'
import { BT, BURN, burns, G, Ruin, type Piece, type RuinPhys } from './ruin'
import { IDS, Phys } from '../phys'
import { DIRS } from '../phys/shape'
import { vLoose } from '../see'
import { fireSeconds } from '../../sim/level/landmarks'
import { solidParts } from './arch-solid'
import type { Gust } from '../../sim/physics/gust'

const W = 1024 // texture width
const ROWS = 72 // room for all pieces: the size of a texture cannot change later
const CELL = 2.2 // large surfaces break into parts of about this size, metres
const YARD = 100000 // piece owner: YARD + index of a chunk building
const LOOSE = 200000 // piece owner: LOOSE + index of a cell with things that stand on nothing breakable
const CELLS = 2.4
/** corner points that are kept of every piece, for the shape of the body in the physics engine */
const ND = DIRS.length
const LONG = 6.5 // a beam up to this length stays one piece

/** How far this piece has burned, 0..1; below 0: it is out and stays black. Written by boomNode, read by archMaterial */
export const vBurn = varyingProperty('float', 'vBurn') as unknown as N

/** Position (and normal) of a vertex in flight. p: its place in the whole building. char: this material shows the fire. */
export function boomNode(p: N, char = false): N {
  const b = Boom.current
  if (!b) return p
  return Fn(() => {
    const id = int((attribute('piece', 'float') as N).add(0.5)) as N
    const two = (textureLoad(b.ruin.ownerTex, ivec2(id.mod(W), id.div(W))) as N).toVar() as N, own = two.x as N
    const at = p.toVar() as N, burn = float(0).toVar() as N
    If(two.y.greaterThan(0), () => {
      // wood that burns: at the end the piece shrinks and sinks, that is ash
      burn.assign(b.time.sub(two.y).div(BURN).clamp(0.0001, 1))
      const mid = (textureLoad(b.ruin.midTex, ivec2(id.mod(W), id.div(W))) as N).toVar() as N
      const left = smoothstep(0.66, 1, burn.add(sin(p.x.mul(7).add(p.y.mul(9)).add(p.z.mul(8))).mul(0.05))).oneMinus() as N
      at.assign((mid.xyz as N).add((p as N).sub(mid.xyz).mul(left)))
      at.y.subAssign(left.oneMinus().mul(mid.w).mul(0.5))
    }).Else(() => {
      burn.assign(two.y)
    })
    if (char) vBurn.assign(burn as never)
    vLoose.assign(step(0.5, own) as never)
    const nor = (normalLocal as N).toVar() as N
    // a wall that stands costs one look into a table
    If(own.greaterThan(0.5), () => {
      const row = int(own.add(0.5)) as N
      const get = (k: number): N => textureLoad(b.ruin.tableTex, ivec2(row.mod(64).mul(BT).add(k), row.div(64))) as N
      const a = get(0).toVar() as N, v = get(1).toVar() as N, s = get(2).toVar() as N, e = get(3).toVar() as N, q = get(4).toVar() as N, o = get(5).toVar() as N
      const t = max(b.time.sub(a.w), 0).toVar() as N
      const fly = t.min(v.w).toVar() as N
      // the pose in which this phase began
      const rot = (x: N): N => x.add(cross(q.xyz, cross(q.xyz, x).add(x.mul(q.w))).mul(2)) as N
      const ang = s.w.mul(fly) as N
      const c = cos(ang).toVar() as N, w = sin(ang).toVar() as N
      const turn = (x: N): N => x.mul(c).add(cross(s.xyz, x).mul(w)).add(s.xyz.mul(s.xyz.dot(x)).mul(c.oneMinus())) as N
      const size = smoothstep(e.y, e.y.add(0.35), t).oneMinus() as N
      const fall = fly.mul(fly).mul(G / 2).mul(e.x) as N
      const from = rot(at).add(o.xyz).sub(a.xyz).toVar() as N
      at.assign(a.xyz.add(v.xyz.mul(fly)).add(turn(from).mul(size)))
      at.y.subAssign(fall)
      nor.assign(turn(rot(normalLocal as N)))
    }).ElseIf(own.lessThan(-0.5), () => {
      at.assign(at.mul(0).sub(900))
    })
    normalLocal.assign(nor as never)
    return at
  })() as N
}

/** parts smaller than SMALL metres share a piece with their neighbours in a cell of CLUMP metres */
const SMALL = 0.7
const CLUMP = 0.9

export class Boom {
  /** the building shaders of the running match read this one */
  static current: Boom | null = null
  /** clouds, stones and splinters: set by the scenery (ChunkView.blowUp) */
  smoke: (x: number, y: number, z: number, n: number, size: number, speed: number) => void = () => {}
  readonly time = uniform(0) as unknown as N
  ruin!: Ruin
  /** the fight is this much larger than the map */
  k = 1
  private far = new Float32Array(W * ROWS * ND).fill(-1e9)
  private tip = new Int16Array(W * ROWS * ND * 3)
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
  /** clouds that rise when the mass reaches the floor */
  /** real rubble on the floor: set by the scenery (ChunkView.rubble) */
  rubble: (x: number, y: number, z: number, size: number, layer: number, r: number, g: number, b: number) => void = () => {}
  /** the building that falls now: its floors fall as one mass */
  private lean: { until: number; x: number; z: number; y: number; top: number; dx: number; dz: number; w: number } | null = null
  /** the mass hits the floor: 0..1, read and cleared by the app (camera, sound) */
  thud = 0
  readonly thudAt = { x: 0, y: 0, z: 0 }
  /** the main mass of a building meets the floor now: size 0..1 (0 = nothing). Read and cleared by the app */
  readonly slam = { k: 0, x: 0, y: 0, z: 0 }
  /** what has come down in the last moment: the big blow is felt when it is most */
  private mass = { sum: 0, x: 0, y: 0, z: 0, done: true, all: 0 }

  constructor(world: World) {
    this.world = world
    Boom.current = this
    this.ruin = new Ruin(this.pieces, W, ROWS, {
      floor: (x, z, y) => this.floorAt(x, z, y),
      smoke: (x, y, z, k, size, speed) => this.smoke(x, y, z, k, size, speed),
      rubble: (x, y, z, size, layer, r, g, b) => this.rubble(x, y, z, size, layer, r, g, b),
      thump: (x, y, z, big) => this.thump(x, y, z, big),
      phys: () => this.engine(),
    })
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
  }

  private wadeAt = 0
  private link: RuinPhys | null = null
  private linked: Phys | null = null
  /** The bridge to the physics engine: it counts in metres of the fight. */
  private engine(): RuinPhys | null {
    const p = Phys.current
    if (!p?.on) return null
    if (this.linked === p) return this.link
    this.linked = p
    const K = this.k, r = this.ruin, S = 0.93
    p.owner(IDS.ruin, IDS.heap, id => r.onMove(id), (id, hard) => r.onHit(id, hard / K), id => r.onRest(id))
    this.link = {
      add: (slot, ids, mid, half, c, q, v, w, mass) => {
        const pts = this.corners(ids, mid, half, K * S)
        p.add(slot, pts, c.x * K, c.y * K, c.z * K, [q.x, q.y, q.z, q.w], [v.x * K, v.y * K, v.z * K], [w.x, w.y, w.z], mass, mass < 0.05)
      },
      del: slot => p.del(slot),
      vel: (slot, v, w, wait) => p.vel(slot, [v.x * K, v.y * K, v.z * K], [w.x, w.y, w.z], wait),
      float: (slot, sec) => p.float(slot, sec),
      read: (slot, c, q, v) => {
        const d = p.pose, o = slot * 13
        c.set(d[o]! / K, d[o + 1]! / K, d[o + 2]! / K)
        q.set(d[o + 3]!, d[o + 4]!, d[o + 5]!, d[o + 6]!)
        v.set(d[o + 7]! / K, d[o + 8]! / K, d[o + 9]! / K)
      },
      clear: () => {
        for (let i = 0; i < IDS.heap; i++) p.del(i)
      },
    }
    return this.link
  }
  /** The outer points of a set of pieces around its middle: this is the shape that the engine knows. */
  private corners(ids: readonly number[], mid: THREE.Vector3, half: THREE.Vector3, k: number): Float32Array {
    const out = new Float32Array(ND * 3), best = new Float32Array(ND).fill(-1e9)
    let any = false
    for (const id of ids) {
      const p = this.pieces[id]!
      for (let d = 0; d < ND; d++) {
        const i = id * ND + d
        if (this.far[i]! < -1e8) break
        any = true
        const D = DIRS[d]!, x = p.x + this.tip[i * 3]! / 500 - mid.x, y = p.y + this.tip[i * 3 + 1]! / 500 - mid.y, z = p.z + this.tip[i * 3 + 2]! / 500 - mid.z, s = x * D[0] + y * D[1] + z * D[2]
        if (s <= best[d]!) continue
        best[d] = s
        out[d * 3] = x * k
        out[d * 3 + 1] = y * k
        out[d * 3 + 2] = z * k
      }
    }
    return any ? out : Float32Array.of(half.x * k, half.y * k, half.z * k)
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
      this.launch(LOOSE + i, x, y, z, 7.5, 1.1)
    }
  }

  private piece(x: number, y: number, z: number, hx: number, hy: number, hz: number, box: number, flat: boolean, layer: number, c: [number, number, number]): number {
    if (box < 0 || this.pieces.length >= W * ROWS - 1) return 0
    const id = this.pieces.push({ x, y, z, r: Math.max(hx, hy, hz), box, hx, hy, hz, flat, layer, c }) - 1
    const l = this.byBox.get(box)
    if (l) l.push(id)
    else this.byBox.set(box, [id])
    return id
  }

  /** Cut a merged mesh into pieces. Adds the attribute 'piece'. whole: vertices per part when the parts are known (banners). */
  cut(g0: THREE.BufferGeometry, reach = 3, whole = 0): THREE.BufferGeometry {
    // closed bodies first: a broken part is not a sheet of paper
    const solid = whole > 0 ? null : solidParts(g0, CELL, (size, tris) => size > LONG || (size > 1.8 && tris > 60))
    const g = solid ? solid.g : g0
    const P = g.getAttribute('position').array as Float32Array
    const n = P.length / 3
    const COL = g.hasAttribute('color') ? (g.getAttribute('color').array as Float32Array) : null
    const LAY = g.hasAttribute('lay') ? (g.getAttribute('lay').array as Float32Array) : null
    const lo = [1e9, 1e9], hi = [-1e9, -1e9]
    for (let i = 0; i < n; i++) for (const k of [0, 1]) { const v = P[i * 3 + k * 2]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v }
    const close = (b: Obb): boolean => b.min.x < hi[0]! + reach && b.max.x > lo[0]! - reach && b.min.z < hi[1]! + reach && b.max.z > lo[1]! - reach
    this.near = { boxes: this.boxes.filter(q => close(q.b)), hard: this.hard.filter(close) }
    const I = g.getIndex()!.array as Uint32Array
    const find = solid ? (i: number): number => solid.part[i]! : (i: number): number => i - (i % whole)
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
      const key = r
      const x = (b[0]! + b[3]!) / 2, y = (b[1]! + b[4]!) / 2, z = (b[2]! + b[5]!) / 2
      const hx = sx / 2, hy = sy / 2, hz = sz / 2
      let p = made.get(key)
      if (p === undefined) {
        const own = this.owner(x, y, z, reach)
        // small parts (tiles, nails, trims) of the same box that touch the same cell fly as one piece: saves room in the table
        const small = whole === 0 && size < SMALL && own >= 0
        const ck = small ? `s${own}/${Math.floor(x / CLUMP)}/${Math.floor(y / CLUMP)}/${Math.floor(z / CLUMP)}` : ''
        p = small ? made.get(ck) : undefined
        if (p === undefined) {
          const v0 = I[t]!
          p = this.piece(x, y, z, hx, hy, hz, own, false, LAY ? LAY[v0]! : 0, COL ? [COL[v0 * 3]!, COL[v0 * 3 + 1]!, COL[v0 * 3 + 2]!] : [0.6, 0.55, 0.5])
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
    // the outer points of every piece
    const Q = r.getAttribute('position').array as Float32Array
    for (let v = 0; v < ids.length; v++) {
      const id = ids[v]!
      if (id === 0) continue
      const p = this.pieces[id]!, x = Q[v * 3]! - p.x, y = Q[v * 3 + 1]! - p.y, z = Q[v * 3 + 2]! - p.z
      for (let d = 0; d < ND; d++) {
        const D = DIRS[d]!, s = x * D[0] + y * D[1] + z * D[2], i = id * ND + d
        if (s <= this.far[i]!) continue
        this.far[i] = s
        this.tip[i * 3] = x * 500
        this.tip[i * 3 + 1] = y * 500
        this.tip[i * 3 + 2] = z * 500
      }
    }
    r.setIndex(new THREE.BufferAttribute(out, 1))
    r.computeBoundingSphere()
    r.boundingSphere!.radius += 20 // pieces fly out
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

  /** A blow that does not break the part: pieces near it come off, more with every hit. */
  private chipOff(i: number, x: number, y: number, z: number, left: number, force: number): void {
    const list = this.byBox.get(i)
    if (!list) return
    let gone = 0
    for (const id of list) if (!this.ruin.stands(id)) gone++
    const n = Math.ceil((1 - left) * 0.4 * list.length) - gone
    if (n <= 0) return
    const near = list.filter(id => this.ruin.stands(id) && this.pieces[id]!.r < 2.2).map(id => {
      const p = this.pieces[id]!
      return { id, g: (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 }
    }).filter(q => q.g < 9).sort((a, b) => a.g - b.g)
    this.ruin.burst(near.slice(0, Math.min(n, force < 1 ? 3 : 40)).map(q => q.id), x, y, z, force < 1 ? 2.2 : 3.4 + Math.min(4, force * 0.4), 0.9)
  }

  /** Which pieces of a box can burn. A bamboo stem or a tree trunk is drawn with an own look: there all of it is wood. */
  private wood = new Map<number, number[]>()
  private woodOf(i: number): number[] {
    let l = this.wood.get(i)
    if (l) return l
    const all = this.byBox.get(i) ?? []
    l = all.filter(id => burns(this.pieces[id]!.layer) || this.pieces[id]!.layer === 11)
    if (l.length < all.length * 0.12) l = all
    this.wood.set(i, l)
    return l
  }
  /** The fire goes from the place where it began over the whole part. sec: time until the part is gone. */
  private burnBox(i: number, x: number, y: number, z: number, sec: number): void {
    const far = Math.max(0.5, sec - BURN + 0.6)
    for (const id of this.woodOf(i)) {
      if (!this.ruin.stands(id)) continue
      const p = this.pieces[id]!, d = Math.hypot(p.x - x, (p.y - y) * (p.y > y ? 0.55 : 1.3), p.z - z)
      this.ruin.light(id, Math.min(far, d * 0.85 + Math.random() * 0.7))
    }
  }
  /** Burned through: the wood is ash, the tiles and stones that it carried come down. */
  private burnDown(i: number, x: number, y: number, z: number): void {
    const ash = this.woodOf(i).filter(id => this.ruin.stands(id) && this.ruin.burnt(id) > 0.6)
    this.ruin.toAsh(ash)
    this.launch(i, x, y + 1, z, 0.7, 1.5)
  }

  /** Throw the pieces of one box. (x, y, z): the blast. power: metres per second near it. */
  private launch(i: number, x: number, y: number, z: number, power: number, size = 1.35): void {
    const list = this.byBox.get(i)
    if (list) this.ruin.burst(list, x, y, z, power, size)
  }

  private thump(x: number, y: number, z: number, big: number): void {
    this.thud = Math.min(1, this.thud + 0.03 + big * 0.2)
    this.thudAt.x = x
    this.thudAt.y = y
    this.thudAt.z = z
    const m = this.mass
    if (m.done) return
    m.sum += big
    m.x += x * big
    m.y += y * big
    m.z += z * big
    if (m.sum < m.all) return
    m.done = true
    const k = Math.min(1, 0.3 + m.all * 0.16)
    // the mass is down: a ring of dust rolls out over the floor
    const cx = m.x / m.sum, cy = m.y / m.sum, cz = m.z / m.sum
    for (let i = 0, n = 6 + Math.round(k * 12); i < n; i++) {
      const w = (i / n) * 6.283, r = 1.5 + k * 3.5
      this.smoke(cx + Math.cos(w) * r, cy + 0.4, cz + Math.sin(w) * r, 2, 1.8 + k * 2.2, 0.8 + k)
    }
    if (k > this.slam.k) Object.assign(this.slam, { k, x: m.x / m.sum, y: m.y / m.sum, z: m.z / m.sum })
  }

  onEvents(events: readonly SimEvent[], world: World): void {
    this.world = world
    if (this.solid !== world.living.solid) {
      if (this.solid) this.ruin.clear()
      this.solid = world.living.solid
      for (const q of this.yards) q.gone = false
      for (const q of this.cells) q.gone = false
      this.mass.done = true
    }
    // flames on the floor light the wood that lies there
    if (world.tick % 30 === 0) for (const q of world.living.fires) this.ruin.scorch(q.x, q.y + 0.3, q.z, 0.9, 2)
    // lanterns and ropes on a village building fall with it
    if (world.tick % 6 === 0) for (const q of this.yards) {
      if (q.gone || (world.phys.structs[q.i]?.chunks.length ?? 0) > q.n * 0.62) continue
      q.gone = true
      this.launch(YARD + q.i, (q.x0 + q.x1) / 2, 1, (q.z0 + q.z1) / 2, 6)
    }
    const lm = world.level.landmarks
    if (!lm) return
    for (const e of events) {
      // the power of a transformation lifts the parts of a ruin. All other forces: gusts()
      if (e.kind === 'transform') this.ruin.lift(e.x, e.y, e.z, 9)
      if (e.kind === 'blast' && e.a > 1) this.shatterLoose(e.x, e.y, e.z, e.a * 0.9)
      else if (e.kind === 'crater' || e.kind === 'pound') this.shatterLoose(e.x, e.y, e.z, Math.max(1.4, e.a * 0.8))
      else if (e.kind === 'through' || e.kind === 'splat') this.shatterLoose(e.x, e.y + 0.6, e.z, 1.2)
      if (e.kind === 'solid') {
        const b = world.geo.obbs[e.a]!
        const up = b.c.y < -500 ? 10000 : 0
        const force = e.p ?? 3
        if (force <= 0) this.burnDown(e.a, e.x, e.y, e.z)
        // weak: it comes off in big slabs and drops. A super: small parts, far
        else this.launch(e.a, e.x, e.y, e.z, force < 1 ? 1.8 : force < 9 ? 3 + force * 1.25 : 9 + force * 0.6, force < 1 ? 1.9 : force < 9 ? 1.45 : 0.95)
        const big = Math.min(1, (b.half.x + b.half.y + b.half.z) / 6)
        this.smoke(b.c.x, b.c.y + up, b.c.z, 2 + Math.round(big * 5), 1.4 + big * 1.6, 0.9 + big)
        // a floating stone is drawn as one body: it bursts into rocks
        if (!this.byBox.has(e.a)) for (let k = 0; k < 12; k++) this.rubble(b.c.x + (Math.random() - 0.5) * b.half.x * 1.6, b.c.y + up + (Math.random() - 0.5) * b.half.y, b.c.z + (Math.random() - 0.5) * b.half.z * 1.6, 0.55, 5, 0.42, 0.38, 0.33)
      } else if (e.kind === 'crack') {
        this.chipOff(e.a, e.x, e.y, e.z, Math.max(0, world.living.solid.hp[e.a]! / (lm.solids[e.a]?.hp || 1)), e.p ?? 3)
        this.smoke(e.x, e.y, e.z, 1, 0.8, 0.6)
      } else if (e.kind === 'ignite') this.burnBox(e.a, e.x, e.y, e.z, fireSeconds(lm.solids[e.a]?.hp ?? 30))
      else if (e.kind === 'quench') {
        this.ruin.quench(this.byBox.get(e.a) ?? [])
        const b = world.geo.obbs[e.a]!
        for (let k = 0; k < 3; k++) this.smoke(b.c.x, b.c.y + k * 0.5, b.c.z, 1, 1.2, 0.5)
      } else if (e.kind === 'draw' && e.el === 3) {
        const f = world.fighters[e.f]
        if (f) this.ruin.gather(e.x, e.y, e.z, 4.2, f.pos.x, f.pos.y + 0.7, f.pos.z, 30)
      } else if (e.kind === 'demolish') {
        this.startLean(e, world)
        const q = this.lean
        if (!q) continue
        const ids: number[] = []
        let k = 0
        lm.solids.forEach((s, i) => {
          if (!s || s.mark !== e.a) return
          ids.push(...(this.byBox.get(i) ?? []))
          const b = world.geo.obbs[i]!, y = b.c.y < -500 ? b.c.y + 10000 : b.c.y
          // dust shoots out of the joints when it starts to lean
          if (k++ % 2 === 0) this.smoke(b.c.x, y - b.half.y * 0.6, b.c.z, 2, 1.7, 0.9)
        })
        // signs, plaques and lamps that hang on nothing of their own go with the house
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9
        lm.solids.forEach((s, i) => {
          if (!s || s.mark !== e.a) return
          const b = world.geo.obbs[i]!, up = b.c.y < -500 ? 10000 : 0
          x0 = Math.min(x0, b.min.x)
          x1 = Math.max(x1, b.max.x)
          y0 = Math.min(y0, b.min.y + up)
          y1 = Math.max(y1, b.max.y + up)
          z0 = Math.min(z0, b.min.z)
          z1 = Math.max(z1, b.max.z)
        })
        this.cells.forEach((c, i) => {
          if (c.gone || c.x < x0 - 0.8 || c.x > x1 + 0.8 || c.z < z0 - 0.8 || c.z > z1 + 0.8 || c.y < y0 + 1 || c.y > y1 + 1.5) return
          c.gone = true
          ids.push(...(this.byBox.get(LOOSE + i) ?? []))
        })
        this.ruin.collapse(ids, e.x, e.y, e.z, { ...q })
        if (this.mass.done) Object.assign(this.mass, { sum: 0, x: 0, y: 0, z: 0, done: false, all: 0 })
        this.mass.all += Math.min(3, ids.length / 260)
      }
    }
  }

  /** The abilities and the fighters throw the parts that lie there. k: the world of the fight is k times larger than this one. */
  gusts(list: readonly Gust[], k: number): void {
    for (const g of list) {
      const n = this.ruin.stir(g.x / k, g.y / k, g.z / k, g.r / k, g.vx / k, g.vy / k, g.vz / k, g.out / k, g.most, g.force)
      if (g.elem === 1 && g.force > 1.4 && Math.random() < 0.3) this.ruin.scorch(g.x / k, g.y / k, g.z / k, (g.r / k) * 0.9, 6)
      // dust jumps up where something was thrown
      if (n > 0 && (n > 12 || Math.random() < 0.25)) for (let q = Math.min(5, 1 + n / 30); q > 0; q--) this.smoke(g.x / k, g.y / k, g.z / k, 1, 0.8 + Math.min(1.2, n * 0.12), 0.9)
    }
  }

  /** Which way it falls: to the side where the feet are gone. Floors that follow at once use the same line. */
  private startLean(e: SimEvent, world: World): void {
    if (this.lean && this.ruin.now < this.lean.until) {
      this.lean.until = this.ruin.now + 0.25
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
    this.lean = { until: this.ruin.now + 0.25, x, z, y, top, dx, dz, w: 0.28 + 0.3 * Math.min(1, (top - y) / 9) }
  }

  update(dt: number): void {
    this.ruin.update(dt)
    if (dt > 0 && this.ruin.now > this.wadeAt) {
      this.wadeAt = this.ruin.now + 0.1
      for (const f of this.world.fighters) if (f.hp > 0) this.ruin.wade(f.pos.x / this.k, (f.pos.y + 1) / this.k, f.pos.z / this.k)
    }
    ;(this.time as unknown as { value: number }).value = this.ruin.now
  }

  get count(): number {
    return this.pieces.length
  }
}
