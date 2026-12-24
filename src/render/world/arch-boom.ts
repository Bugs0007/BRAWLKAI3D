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
    const size = smoothstep(e.y, e.y.add(0.8), t).oneMinus().mul(e.w.oneMinus().mul(smoothstep(0, 0.15, t)).oneMinus()) as N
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
type Piece = { x: number; y: number; z: number; r: number; box: number; hx: number; hy: number; hz: number }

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
  private pieces: Piece[] = [{ x: 0, y: 0, z: 0, r: 0, box: -1, hx: 0, hy: 0, hz: 0 }]
  private byBox = new Map<number, number[]>()
  /** chunk buildings (village) with hanging lanterns and ropes: index, box and first chunk count */
  private yards: { i: number; x0: number; x1: number; z0: number; z1: number; y1: number; n: number; gone: boolean }[] = []
  private solid: World['living']['solid'] | null = null
  private boxes: { b: Obb; i: number }[] = []
  private hard: Obb[] = []
  /** the boxes near the mesh that is being cut */
  private near: { boxes: { b: Obb; i: number }[]; hard: Obb[] } = { boxes: [], hard: [] }
  private world: World
  private dirty = false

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
      if (reach > 3.1) for (const q of this.yards) if (x > q.x0 - 0.9 && x < q.x1 + 0.9 && z > q.z0 - 0.9 && z < q.z1 + 0.9 && y < q.y1) return YARD + q.i
      return -1
    }
    for (const b of this.near.hard) {
      if (x < b.min.x - gap || x > b.max.x + gap || y < b.min.y - gap || y > b.max.y + gap || z < b.min.z - gap || z > b.max.z + gap) continue
      if (boxGap(b, x, y, z) <= gap + 0.004) return -1
    }
    return best
  }

  private piece(x: number, y: number, z: number, hx: number, hy: number, hz: number, box: number): number {
    if (box < 0 || this.pieces.length >= this.d.length / (T * 4) - 1) return 0
    const id = this.pieces.push({ x, y, z, r: Math.max(hx, hy, hz), box, hx, hy, hz }) - 1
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
    const lo = [1e9, 1e9], hi = [-1e9, -1e9]
    for (let i = 0; i < n; i++) for (const k of [0, 1]) { const v = P[i * 3 + k * 2]!; if (v < lo[k]!) lo[k] = v; if (v > hi[k]!) hi[k] = v }
    const close = (b: Obb): boolean => b.min.x < hi[0]! + reach && b.max.x > lo[0]! - reach && b.min.z < hi[1]! + reach && b.max.z > lo[1]! - reach
    this.near = { boxes: this.boxes.filter(q => close(q.b)), hard: this.hard.filter(close) }
    const I = g.getIndex()!.array as Uint32Array
    const root = new Int32Array(n)
    for (let i = 0; i < n; i++) root[i] = i
    const find = (i: number): number => {
      while (root[i] !== i) i = root[i] = root[root[i]!]!
      return i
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
          p = this.piece(x, y, z, hx, hy, hz, own)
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

  /** Throw the pieces of one box. (x, y, z): the blast. power: metres per second near it. */
  private launch(i: number, x: number, y: number, z: number, power: number, wait: number): void {
    const list = this.byBox.get(i)
    if (!list) return
    const R = Math.random
    const d = this.d
    for (const id of list) {
      const o = id * T * 4
      if (d[o + 3]! < WHOLE) continue // flies already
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
      const stay = !deep && (p.r > 0.35 ? R() < 0.5 : R() < 0.22)
      d.set([start, vx, vy, vz, Math.max(0.05, land), ax, ay, az, turn / Math.max(0.05, land), 0, stay ? 1e6 : land + 1.5 + R() * 5, deep ? 0 : Math.min(3.2, hit * 0.2), p.r > 2.2 ? 0.8 : 1], o + 3)
    }
    this.dirty = true
  }

  onEvents(events: readonly SimEvent[], world: World): void {
    this.world = world
    if (this.solid !== world.living.solid) {
      if (this.solid) for (let i = 0; i < this.pieces.length; i++) this.d[i * T * 4 + 3] = WHOLE
      this.solid = world.living.solid
      for (const q of this.yards) q.gone = false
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
      if (e.kind === 'solid') {
        const b = world.geo.obbs[e.a]!
        const up = b.c.y < -500 ? 10000 : 0
        this.launch(e.a, e.x, e.y, e.z, 10, 0)
        const big = Math.min(1, (b.half.x + b.half.y + b.half.z) / 6)
        this.smoke(b.c.x, b.c.y + up, b.c.z, 2 + Math.round(big * 5), 1.4 + big * 1.6, 0.9 + big)
      } else if (e.kind === 'demolish') {
        lm.solids.forEach((s, i) => {
          if (!s || s.mark !== e.a) return
          const b = world.geo.obbs[i]!
          const y = b.c.y < -500 ? b.c.y + 10000 : b.c.y
          this.launch(i, e.x, e.y - 0.5, e.z, 13, Math.max(0, y - e.y) * 0.03)
          this.smoke(b.c.x, y, b.c.z, 4, 3, 1.6)
        })
      }
    }
  }

  update(dt: number): void {
    this.now += dt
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
