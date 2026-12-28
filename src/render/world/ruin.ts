// The bodies of a building that breaks. A body is a set of pieces (arch-boom.ts) that move as one solid part: half a roof, a wall
// slab, a beam. It falls, meets the floor, cracks into smaller bodies, and what is left stays as a ruin. A fight that goes
// through the ruin throws the parts about, and a transformation lifts them into the air.
// When the physics engine is there (render/phys), every loose body is a real rigid body: the parts hit each other, pile up and lean.
// Without it they fly on a curve that is worked out before (fly, down). All pieces of a body share one row of numbers in a small texture; the vertex shader does the flight (boomNode). Picture only.
import * as THREE from 'three/webgpu'

export const BODIES = 6144
/** texels of a body: middle + start, speed + time of landing, axis + spin, gravity + end + -, turn of the rest pose, shift of the rest pose */
export const BT = 6
export const G = 17 // faster than real: heavy parts come down hard, and it reads better from far away
/** seconds that one piece of wood burns until it is ash */
export const BURN = 6.5
/** tonnes for a cubic metre, by layer of arch-tex.ts: paint, wood, plank, plaster, block, stone, tile, brick, cloth, crack, gold, glow */
const DENSE = [0.65, 0.65, 0.6, 1.3, 2.3, 2.4, 1.9, 1.8, 0.08, 2, 3, 0.3]
/** layers that burn. Glow is paper in a window, but also crystal: it burns only together with wood */
export const burns = (layer: number): boolean => layer <= 2 || layer === 8
const NEVER = 1e7

/** hx, hy, hz: half size. r: the largest of them. flat: a thin cut of a big surface */
export type Piece = { x: number; y: number; z: number; r: number; box: number; hx: number; hy: number; hz: number; flat: boolean; layer: number; c: [number, number, number] }

type Body = {
  slot: number
  ids: number[]
  /** from the whole building to where this phase starts: turn, then shift */
  q: THREE.Quaternion
  off: THREE.Vector3
  /** the middle in the whole building, and at the start of the phase */
  mid: THREE.Vector3
  c: THREE.Vector3
  half: THREE.Vector3
  v: THREE.Vector3
  axis: THREE.Vector3
  spin: number
  g: number
  start: number
  land: number
  /** lean: it still hangs together with the house. rest: it lies */
  state: 'lean' | 'fly' | 'float' | 'rest'
  gen: number
  /** what it gets when it comes loose */
  kick: THREE.Vector3 | null
  main: boolean
  /** tonnes */
  mass: number
  /** the engine moves it */
  phys: boolean
  /** hardest hit since it cracked last */
  hitAt: number
}

/** The physics engine in the units of the map. */
export type RuinPhys = {
  /** ids: the pieces, mid: their middle in the whole building */
  add(slot: number, ids: readonly number[], mid: THREE.Vector3, half: THREE.Vector3, c: THREE.Vector3, q: THREE.Quaternion, v: THREE.Vector3, w: THREE.Vector3, mass: number): void
  del(slot: number): void
  vel(slot: number, v: THREE.Vector3, w: THREE.Vector3, wait: number): void
  float(slot: number, sec: number): void
  /** reads place, turn and speed of now */
  read(slot: number, c: THREE.Vector3, q: THREE.Quaternion, v: THREE.Vector3): void
  clear(): void
}

export type RuinHost = {
  /** null: no engine */
  phys?(): RuinPhys | null
  floor(x: number, z: number, y: number): number
  smoke(x: number, y: number, z: number, n: number, size: number, speed: number): void
  rubble(x: number, y: number, z: number, size: number, layer: number, r: number, g: number, b: number): void
  thump(x: number, y: number, z: number, big: number): void
}

const a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3(), u = new THREE.Vector3()
const q1 = new THREE.Quaternion(), m = new THREE.Matrix4()
const R = Math.random
const UP = new THREE.Vector3(0, 1, 0)

export class Ruin {
  /** which body a piece belongs to (0: it stands) */
  readonly owner: Float32Array
  /** when a piece began to burn, 0: no fire, below 0: it burned and is out (how black) */
  readonly fire: Float32Array
  private pix: Float32Array
  /** pieces that burn now, for the flames */
  readonly hot: number[] = []
  /** ash that falls: read and cleared by the effects */
  readonly ash: { x: number; y: number; z: number; r: number }[] = []
  readonly midTex: THREE.DataTexture
  private mids: Float32Array
  private dirtyMid = false
  private hotAt = 0
  readonly ownerTex: THREE.DataTexture
  readonly table = new Float32Array(BODIES * BT * 4)
  readonly tableTex: THREE.DataTexture
  now = 0
  private bodies: (Body | undefined)[] = []
  private free: number[] = []
  private next = 1
  /** in time order is not needed: the list of what moves is short */
  private moving = new Set<Body>()
  /** bodies that the engine moves now */
  private loose = new Set<Body>()
  private lying: Body[] = []
  /** height of the heap on the floor, by cells of a metre */
  private heap = new Map<number, number>()
  private dirtyOwner = false
  private dirtyTable = false
  /** thin smoke over a fresh ruin */
  private embers: { x: number; y: number; z: number; w: number; until: number; next: number }[] = []

  constructor(private pieces: Piece[], width: number, rows: number, private host: RuinHost) {
    this.owner = new Float32Array(width * rows)
    this.fire = new Float32Array(width * rows)
    this.pix = new Float32Array(width * rows * 2)
    this.mids = new Float32Array(width * rows * 4)
    this.ownerTex = new THREE.DataTexture(this.pix, width, rows, THREE.RGFormat, THREE.FloatType)
    this.midTex = new THREE.DataTexture(this.mids, width, rows, THREE.RGBAFormat, THREE.FloatType)
    this.tableTex = new THREE.DataTexture(this.table, BT * 64, BODIES / 64, THREE.RGBAFormat, THREE.FloatType)
    for (const t of [this.ownerTex, this.tableTex, this.midTex]) {
      t.minFilter = t.magFilter = THREE.NearestFilter
      t.needsUpdate = true
    }
  }

  stands(id: number): boolean {
    return this.owner[id] === 0
  }

  clear(): void {
    this.owner.fill(0)
    this.fire.fill(0)
    this.pix.fill(0)
    this.hot.length = this.ash.length = 0
    this.bodies.length = this.free.length = this.lying.length = this.embers.length = 0
    this.next = 1
    this.moving.clear()
    this.loose.clear()
    this.host.phys?.()?.clear()
    this.heap.clear()
    this.dirtyOwner = true
  }

  // --- making bodies -----------------------------------------------------------------

  private slot(): number {
    const f = this.free.pop()
    if (f !== undefined) return f
    if (this.next < BODIES) return this.next++
    // full: the oldest small part that lies goes
    let k = this.lying.findIndex(q => q.half.length() < 0.8)
    if (k < 0) k = 0
    const old = this.lying.splice(k, 1)[0]
    if (!old) return 0
    this.vanish(old)
    return this.free.pop() ?? 0
  }

  private own(id: number, v: number): void {
    this.owner[id] = this.pix[id * 2] = v
    this.dirtyOwner = true
  }
  private vanish(o: Body): void {
    // its pieces go to a body that is not drawn: number 0 of the table stands for "whole", so they get an own hidden one
    for (const id of o.ids) this.own(id, -1)
    this.release(o)
    this.dirtyOwner = true
  }

  /** The place of a body in the table is free again. */
  private release(o: Body): void {
    if (o.phys) this.host.phys?.()?.del(o.slot)
    o.phys = false
    this.loose.delete(o)
    this.bodies[o.slot] = undefined
    this.free.push(o.slot)
  }

  private body(ids: number[], from?: Body): Body | null {
    if (ids.length === 0) return null
    const slot = this.slot()
    if (slot === 0) return null
    const lo = a.set(1e9, 1e9, 1e9), hi = b.set(-1e9, -1e9, -1e9)
    for (const id of ids) {
      const p = this.pieces[id]!
      lo.set(Math.min(lo.x, p.x - p.hx), Math.min(lo.y, p.y - p.hy), Math.min(lo.z, p.z - p.hz))
      hi.set(Math.max(hi.x, p.x + p.hx), Math.max(hi.y, p.y + p.hy), Math.max(hi.z, p.z + p.hz))
      this.own(id, slot)
    }
    const mid = new THREE.Vector3().addVectors(lo, hi).multiplyScalar(0.5), half = new THREE.Vector3().subVectors(hi, lo).multiplyScalar(0.5)
    const q = from ? from.q.clone() : new THREE.Quaternion(), off = from ? from.off.clone() : new THREE.Vector3()
    const o: Body = { slot, ids, q, off, mid, half, c: mid.clone().applyQuaternion(q).add(off), v: new THREE.Vector3(), axis: UP.clone(), spin: 0, g: 1, start: this.now, land: 1, state: 'fly', gen: from ? from.gen + 1 : 0, kick: null, main: from?.main ?? false, mass: 0, phys: false, hitAt: -9 }
    let den = 0, sum = 0
    for (const id of ids) {
      const p = this.pieces[id]!, k = Math.max(p.hx * p.hy, p.hy * p.hz, p.hx * p.hz) + 0.01
      den += (DENSE[p.layer] ?? 1.5) * k
      sum += k
    }
    o.mass = Math.min(9, half.x * half.y * half.z * 8 * 0.45 * (den / sum))
    this.bodies[slot] = o
    this.dirtyOwner = true
    return o
  }

  private write(o: Body, end = NEVER): void {
    const d = this.table, i = o.slot * BT * 4
    d.set([o.c.x, o.c.y, o.c.z, o.start, o.v.x, o.v.y, o.v.z, o.land, o.axis.x, o.axis.y, o.axis.z, o.spin, o.g, end, 0, 0, o.q.x, o.q.y, o.q.z, o.q.w, o.off.x, o.off.y, o.off.z, 0], i)
    this.dirtyTable = true
  }

  /** Cut a set of pieces into parts of about `size` metres with uneven borders. */
  split(ids: readonly number[], size: number, tall = 1): number[][] {
    const cells = new Map<number, number[]>()
    // borders that are not straight: every cell of the grid has its middle somewhere else. Worked out once for each cell
    const mids = new Map<number, Float64Array>()
    const H = size * tall
    const odd = (s: number): number => {
      const h = Math.sin(s) * 43758.5453
      return (h - Math.floor(h) - 0.5) * 0.7
    }
    const around = (cx: number, cy: number, cz: number): Float64Array => {
      const key = ((cx + 512) * 1024 + cz + 512) * 256 + cy + 64
      let l = mids.get(key)
      if (l) return l
      mids.set(key, (l = new Float64Array(27 * 4)))
      let o = 0
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const s = ((cx + i) * 7.13 + (cy + j) * 3.7 + (cz + k) * 11.9) * 127.1
        l[o++] = (cx + i + 0.5 + odd(s + 1)) * size
        l[o++] = (cy + j + 0.5 + odd(s + 2)) * H
        l[o++] = (cz + k + 0.5 + odd(s + 3)) * size
        l[o++] = ((cx + i + 512) * 1024 + cz + k + 512) * 256 + cy + j + 64
      }
      return l
    }
    for (const id of ids) {
      const p = this.pieces[id]!
      const l = around(Math.floor(p.x / size), Math.floor(p.y / H), Math.floor(p.z / size))
      let best = 0, d = 1e9
      for (let o = 0; o < l.length; o += 4) {
        const x = p.x - l[o]!, y = (p.y - l[o + 1]!) / tall, z = p.z - l[o + 2]!, g = x * x + y * y + z * z
        if (g < d) {
          d = g
          best = l[o + 3]!
        }
      }
      const c = cells.get(best)
      if (c) c.push(id)
      else cells.set(best, [id])
    }
    return [...cells.values()]
  }

  // --- flights -------------------------------------------------------------------------

  private cell(x: number, z: number): number {
    return (Math.floor(x) + 2048) * 4096 + Math.floor(z) + 2048
  }
  private heapAt(x: number, z: number): number {
    return this.heap.get(this.cell(x, z)) ?? 0
  }

  /** The part flies with speed v and comes to lie on its broad side. turns: whole turns on the way. */
  private fly(o: Body, wait: number, turns = 0): void {
    const P = this.host.phys?.()
    if (P) {
      // heavy parts hardly turn, small ones tumble
      const w = (turns > 0 ? 3 + R() * 5 : 0.9) / (0.55 + o.mass * 0.9)
      u.set((R() - 0.5) * 2 * w, (R() - 0.5) * w, (R() - 0.5) * 2 * w)
      o.state = 'fly'
      o.start = this.now
      this.moving.delete(o)
      if (o.phys) P.vel(o.slot, o.v, u, wait)
      else {
        o.phys = true
        P.add(o.slot, o.ids, o.mid, o.half, o.c, o.q, o.v, u, o.mass)
        this.pose(o)
      }
      this.loose.add(o)
      return
    }
    const h = o.half
    // the thin side of the part, as it is turned now
    const k = h.x <= h.y && h.x <= h.z ? 0 : h.y <= h.z ? 1 : 2
    const long = Math.max(h.x, h.y, h.z), thin = [h.x, h.y, h.z][k]!
    n.set(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0).applyQuaternion(o.q)
    if (n.y < 0) n.negate()
    // a block may lie on any side: the one that is nearest
    if (thin > long * 0.62) {
      let best = 0
      for (const e of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) {
        u.set(e[0], e[1], e[2]).applyQuaternion(o.q)
        if (Math.abs(u.y) > best) {
          best = Math.abs(u.y)
          n.copy(u).multiplyScalar(Math.sign(u.y) || 1)
        }
      }
    }
    // it does not lie quite flat: other parts are under it
    const heap = this.heapAt(o.c.x + o.v.x * 0.5, o.c.z + o.v.z * 0.5)
    const tilt = 0.05 + R() * 0.12 + Math.min(0.42, heap * 0.5) * R()
    const w = R() * 6.283
    u.set(Math.cos(w) * tilt, 1, Math.sin(w) * tilt).normalize()
    o.axis.crossVectors(n, u)
    let ang = Math.acos(Math.max(-1, Math.min(1, n.dot(u))))
    if (o.axis.lengthSq() < 1e-4) o.axis.set(R() - 0.5, 0, R() - 0.5)
    o.axis.normalize()
    if (turns > 0) ang += (R() < 0.5 ? -1 : 1) * Math.PI * 2 * turns
    // half height when it lies
    q1.setFromAxisAngle(o.axis, ang).multiply(o.q)
    m.makeRotationFromQuaternion(q1)
    const e = m.elements, tallY = Math.abs(e[1]!) * h.x + Math.abs(e[5]!) * h.y + Math.abs(e[9]!) * h.z
    const rest = tallY * 0.74
    o.g = 1
    let land = 0.05
    for (let i = 0, x = o.c.x + o.v.x * 0.6, z = o.c.z + o.v.z * 0.6; i < 3; i++) {
      const y = this.host.floor(x, z, o.c.y) + Math.min(0.75, this.heapAt(x, z)) + rest
      const drop = o.c.y - y
      land = Math.max(0.05, (o.v.y + Math.sqrt(Math.max(0, o.v.y * o.v.y + 2 * G * drop))) / G)
      x = o.c.x + o.v.x * land
      z = o.c.z + o.v.z * land
    }
    o.land = Math.min(land, 6)
    o.spin = ang / o.land
    o.start = this.now + wait
    o.state = 'fly'
    this.moving.add(o)
    this.write(o)
  }

  /** The engine says where it is. */
  private pose(o: Body): void {
    a.copy(o.mid).applyQuaternion(o.q)
    o.off.copy(o.c).sub(a)
    this.table.set([o.c.x, o.c.y, o.c.z, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, NEVER, 0, 0, o.q.x, o.q.y, o.q.z, o.q.w, o.off.x, o.off.y, o.off.z, 0], o.slot * BT * 4)
    this.dirtyTable = true
  }
  onMove(slot: number): void {
    const o = this.bodies[slot], P = this.host.phys?.()
    if (!o?.phys || !P) return
    P.read(slot, o.c, o.q, o.v)
    this.pose(o)
    if (o.c.y < -34) {
      this.leave(o)
      this.vanish(o)
    }
  }
  /** It hit something: dust and a thud, and a large part cracks. hard: metres per second, in map units */
  onHit(slot: number, hard: number): void {
    const o = this.bodies[slot]
    if (!o?.phys || hard < 1.6) return
    const r = o.half.length()
    if (this.now - o.hitAt > 0.16) {
      o.hitAt = this.now
      const low = o.c.y - Math.min(o.half.x, o.half.y, o.half.z)
      if (r > 0.8 && hard > 2.4) this.host.smoke(o.c.x, low + 0.2, o.c.z, r > 1.2 && hard > 5 ? 3 : 1, 0.8 + Math.min(2.2, r) * 0.8, 0.3 + Math.min(1, r * 0.3))
      if (r > 0.6) this.host.thump(o.c.x, low, o.c.z, Math.min(1, (r * 0.18 + o.mass * 0.18) * Math.min(1, hard / 8)))
    }
    if (o.gen < 2 && o.ids.length > 3 && r > 0.75 && hard > 4.6 + o.gen * 2) this.crack(o, hard)
  }
  private crack(o: Body, hard: number): void {
    const groups = this.split(o.ids, Math.max(0.8, o.half.length() * (o.gen === 0 ? 0.92 : 0.75)))
    if (groups.length < 2) {
      o.gen = 2
      return
    }
    const parent = { ...o, c: o.c.clone(), q: o.q.clone(), off: o.off.clone(), v: o.v.clone() }
    this.leave(o)
    this.release(o)
    for (const g of groups) {
      const c = this.body(g, parent)
      if (!c) continue
      const dx = c.c.x - parent.c.x, dz = c.c.z - parent.c.z, l = Math.hypot(dx, dz) || 1, away = ((0.3 + R() * 0.7) * Math.min(1.4, hard * 0.1)) / (1 + parent.mass * 0.3)
      c.v.copy(parent.v).multiplyScalar(0.7)
      c.v.x += (dx / l) * away
      c.v.z += (dz / l) * away
      c.hitAt = this.now
      this.fly(c, 0)
    }
    this.crumbs(o, 1)
  }
  /** A fighter stands or runs here, (x, y, z) = his chest. A large slab that is on him breaks, so the engine can push it off him. */
  wade(x: number, y: number, z: number): void {
    const go = (o: Body): boolean => {
      const r = o.half.length()
      if (!o.phys || o.gen >= 3 || r < 0.95 || o.ids.length < 4 || this.now - o.start < 0.25) return false
      u.set(x, y, z).sub(o.c)
      if (u.lengthSq() > (r + 1) ** 2) return false
      // in the axes of the slab
      q1.copy(o.q).conjugate()
      u.applyQuaternion(q1)
      if (Math.abs(u.x) > o.half.x + 0.55 || Math.abs(u.y) > o.half.y + 0.7 || Math.abs(u.z) > o.half.z + 0.55) return false
      this.crack(o, 6)
      // it has no joint to break at
      if (this.bodies[o.slot] === o) o.gen = 3
      return true
    }
    for (const o of this.lying) if (go(o)) return
    for (const o of this.loose) if (go(o)) return
  }
  onRest(slot: number): void {
    const o = this.bodies[slot]
    if (!o?.phys || o.state === 'rest') return
    this.rest(o)
  }

  /** The phase is over: where the part is now becomes its pose. */
  private settle(o: Body, t = o.land): void {
    q1.setFromAxisAngle(o.axis, o.spin * t)
    const cx = o.c.x + o.v.x * t, cy = o.c.y + o.v.y * t - (G / 2) * o.g * t * t, cz = o.c.z + o.v.z * t
    o.off.sub(o.c).applyQuaternion(q1)
    o.off.x += cx
    o.off.y += cy
    o.off.z += cz
    o.q.premultiply(q1).normalize()
    // the middle of the part, not the point it turned about
    o.c.copy(o.mid).applyQuaternion(o.q).add(o.off)
  }

  /** A blow throws these pieces. (x, y, z): the blow. power: metres per second beside it. */
  burst(ids: readonly number[], x: number, y: number, z: number, power: number, size: number, wait = 0): void {
    const left = ids.filter(id => this.stands(id))
    if (left.length === 0) return
    const far: number[] = [], close: number[] = []
    for (const id of left) {
      const p = this.pieces[id]!
      ;((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < 1 && p.r < 0.7 ? close : far).push(id)
    }
    // right at the blow it breaks fine, the rest comes off in slabs
    for (const part of [...this.split(close, 0.55), ...this.split(far, size)]) {
      const o = this.body(part)
      if (o) this.throw(o, x, y, z, power, wait)
    }
  }

  private throw(o: Body, x: number, y: number, z: number, power: number, wait: number): void {
    a.set(o.c.x - x, o.c.y - y, o.c.z - z)
    const l = a.length() || 1, r = o.half.length()
    const light = 1.25 - Math.min(0.95, o.mass * 0.32 + r * 0.12)
    const sp = (power * (0.3 + 0.7 / (1 + l * 0.16)) * light + 0.6) * (0.7 + R() * 0.5)
    o.v.set((a.x / l) * sp + (R() - 0.5) * 1.6, Math.max(-0.5, (a.y / l) * sp * 0.5) + power * 0.2 * light * (0.4 + R() * 0.8), (a.z / l) * sp + (R() - 0.5) * 1.6)
    this.fly(o, wait + Math.min(0.35, l * 0.02), r < 0.6 ? 1 : 0)
  }

  /**
   * A house comes down. First it leans and creaks as one, then it breaks into large parts, the lower ones first; the roof comes down
   * in big slabs on top of them. (x, y, z): the blow. base: the line on the floor it turns about. w: how fast it leans.
   */
  collapse(ids: readonly number[], x: number, y: number, z: number, base: { x: number; y: number; z: number; dx: number; dz: number; w: number; top: number }): void {
    const left = ids.filter(id => this.stands(id))
    if (left.length === 0) return
    const tall = Math.max(1, base.top - base.y), roof = base.y + tall * 0.6
    const low = left.filter(id => this.pieces[id]!.y < roof), high = left.filter(id => this.pieces[id]!.y >= roof)
    const parts = [...this.split(low, 2.1, 1.15), ...this.split(high, 2.9, 1.6)]
    for (const part of parts) {
      const o = this.body(part)
      if (!o) continue
      o.main = true
      const h = Math.max(0, o.mid.y - base.y), d = Math.hypot(o.mid.x - x, o.mid.z - z)
      const near = Math.hypot(d, o.mid.y - y)
      // the lean: all parts turn about the same line, so the house is still one body
      o.c.set(base.x, base.y, base.z)
      o.axis.set(base.dz, 0, -base.dx)
      o.spin = base.w * 0.55
      o.v.set(0, -0.35, 0)
      o.g = 0
      o.start = this.now
      o.state = 'lean'
      o.land = near < 2.8 ? 0.02 : 0.10 + Math.min(0.5, d * 0.028) + h * 0.028 + R() * 0.16
      const out = 0.5 + R() * 0.9, l = Math.hypot(o.mid.x - base.x, o.mid.z - base.z) || 1
      o.kick = new THREE.Vector3(base.dx * base.w * h * 0.9 + ((o.mid.x - base.x) / l) * out, -0.6 - R() * 0.6, base.dz * base.w * h * 0.9 + ((o.mid.z - base.z) / l) * out)
      if (near < 3.2) o.kick.add(a.set(o.mid.x - x, 0.6, o.mid.z - z).normalize().multiplyScalar(5.5 - near))
      this.moving.add(o)
      this.write(o)
    }
    this.embers.push({ x: base.x, y: base.y, z: base.z, w: Math.min(5, tall * 0.5), until: this.now + 9, next: this.now + 1.4 })
  }

  // --- time ------------------------------------------------------------------------------

  private down(o: Body): void {
    const hit = Math.abs(o.v.y - G * o.land), r = o.half.length()
    this.settle(o)
    const low = o.c.y
    if (low < -30) {
      this.moving.delete(o)
      this.vanish(o)
      return
    }
    const floor = o.c.y - Math.min(o.half.x, o.half.y, o.half.z)
    if (o.gen === 0 || r > 0.8) {
      this.host.smoke(o.c.x, floor + 0.25, o.c.z, r > 1.2 ? 3 : 1, 0.9 + Math.min(2.2, r) * 0.9, 0.4 + Math.min(1, r * 0.35))
      this.host.thump(o.c.x, floor, o.c.z, Math.min(1, (r * 0.2 + o.mass * 0.16) * Math.min(1, hit / 8)))
    }
    // a big part cracks when it meets the floor
    if (o.gen < 2 && o.ids.length > 3 && r > 0.75 && hit > 3.6) {
      const groups = this.split(o.ids, Math.max(0.8, r * (o.gen === 0 ? 0.92 : 0.75)))
      if (groups.length > 1) {
        groups.sort((p, q) => q.length - p.length)
        const parent = { ...o }
        this.moving.delete(o)
        this.bodies[o.slot] = undefined
        this.free.push(o.slot)
        groups.forEach((g, k) => {
          const c = this.body(g, parent)
          if (!c) return
          const dx = c.c.x - parent.c.x, dz = c.c.z - parent.c.z, l = Math.hypot(dx, dz) || 1, away = ((0.5 + R() * 1.1) * Math.min(1.6, hit * 0.13)) / (1 + parent.mass * 0.25)
          // the heart of it stays where it fell, the rest jumps a little and slides out
          c.v.set((dx / l) * away + parent.v.x * 0.22, ((k === 0 ? 0.04 : 0.08 + R() * 0.1) * hit) / (1 + parent.mass * 0.3), (dz / l) * away + parent.v.z * 0.22)
          this.fly(c, 0)
        })
        this.crumbs(o, 1)
        return
      }
    }
    // light parts make one more small jump, heavy parts stay where they hit
    if (hit > 5.5 && o.gen < 3 && o.mass < 0.6) {
      o.gen = 3
      o.v.set(o.v.x * 0.35, hit * 0.13, o.v.z * 0.35)
      this.fly(o, 0)
      return
    }
    this.rest(o)
  }

  private rest(o: Body): void {
    this.moving.delete(o)
    this.loose.delete(o)
    o.state = 'rest'
    o.v.set(0, 0, 0)
    o.spin = 0
    o.g = 0
    o.start = this.now
    const r = o.half.length()
    // fine bits do not litter the floor: they are gone after a while
    const thinOne = o.ids.length < 3 && o.ids.every(id => this.pieces[id]!.flat)
    const goes = thinOne ? 0.01 : r < 0.42 ? 1.5 + R() * 4 : NEVER
    if (thinOne) this.crumbs(o, 1)
    if (o.phys && goes === NEVER) {
      this.pose(o)
      this.lying.push(o)
      return
    }
    if (o.phys) {
      this.host.phys?.()?.del(o.slot)
      o.phys = false
    }
    this.write(o, goes)
    if (goes < NEVER) {
      o.state = 'float'
      o.land = goes + 0.4
      o.gen = 99
      this.moving.add(o)
      return
    }
    this.lying.push(o)
    // the heap grows under the next ones
    const add = Math.min(0.3, (o.half.x * o.half.y * o.half.z * 8 * 0.3) / Math.max(1, 4 * Math.max(o.half.x * o.half.z, o.half.x * o.half.y, o.half.y * o.half.z)))
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const k = this.cell(o.c.x + i, o.c.z + j)
      this.heap.set(k, Math.min(0.75, (this.heap.get(k) ?? 0) + add * (i === 0 && j === 0 ? 1 : 0.4)))
    }
  }

  /** Some stones and splinters in the colour of the part. */
  private crumbs(o: Body, k: number): void {
    for (let i = 0; i < k; i++) {
      const p = this.pieces[o.ids[Math.floor(R() * o.ids.length)]!]!
      const x = o.c.x + (R() - 0.5) * o.half.x * 1.6, z = o.c.z + (R() - 0.5) * o.half.z * 1.6
      this.host.rubble(x, this.host.floor(x, z, o.c.y), z, p.r, p.layer, p.c[0], p.c[1], p.c[2])
    }
  }

  update(dt: number): void {
    if (dt <= 0) return
    this.now += dt
    for (const o of this.moving) {
      if (this.now < o.start + o.land) continue
      if (o.gen === 99) {
        this.moving.delete(o)
        this.vanish(o)
      } else if (o.state === 'lean') {
        this.settle(o)
        o.v.copy(o.kick!)
        this.fly(o, 0)
      } else if (o.state === 'float') {
        // the power lets go: it falls
        this.settle(o)
        o.v.set(o.v.x, 0, o.v.z)
        o.gen = 1
        this.fly(o, 0)
      } else this.down(o)
    }
    for (let k = this.embers.length - 1; k >= 0; k--) {
      const e = this.embers[k]!
      if (this.now < e.next) continue
      e.next = this.now + 0.4 + R() * 0.3
      this.host.smoke(e.x + (R() - 0.5) * e.w * 2, e.y + 0.6, e.z + (R() - 0.5) * e.w * 2, 1, 1.5 + R(), 0.12)
      if (this.now > e.until) this.embers.splice(k, 1)
    }
    this.stepFire()
    if (this.dirtyMid) this.midTex.needsUpdate = true
    this.dirtyMid = false
    if (this.dirtyOwner) this.ownerTex.needsUpdate = true
    if (this.dirtyTable) this.tableTex.needsUpdate = true
    this.dirtyOwner = this.dirtyTable = false
  }

  /**
   * Somebody fast, or a blast, goes through the parts: they fly again. most: how many at once. force: see sim/level/force.ts.
   * A part moves only when the force is enough for its mass. From force 2 on it also takes parts that are in the air, from 8 on it
   * breaks the large ones, and what lies right under the blow turns to dust.
   */
  stir(x: number, y: number, z: number, r: number, vx: number, vy: number, vz: number, power: number, most = 10, force = 3): number {
    let k = 0
    const go = (o: Body): boolean => {
      const dx = o.c.x - x, dy = o.c.y - y, dz = o.c.z - z, size = o.half.length(), reach = r + Math.min(1, size * 0.5), d2 = dx * dx + dy * dy + dz * dz
      if (d2 > reach * reach) return false
      const ease = force / (0.3 + 1.5 * o.mass)
      if (ease < 0.75) {
        // it stays, but it shudders and loses dust
        if (force > 1.5 && R() < 0.08) this.host.smoke(o.c.x, o.c.y, o.c.z, 1, 0.7, 0.4)
        return false
      }
      const d = Math.sqrt(d2), l = Math.sqrt(dx * dx + dz * dz) || 1, near = 1 - 0.5 * Math.min(1, d / reach), light = Math.min(1.25, 0.3 + 0.42 * Math.sqrt(ease)) * near
      this.leave(o)
      // power under 0: a storm. It pulls to its middle, turns the part around it and lifts it
      const turn = power < 0 ? 5 * light : 0
      const shove = (q: Body, wait: number): void => {
        const own = 0.8 + R() * 0.45
        q.v.set((vx * 0.7 * light + (dx / l) * power * light - (dz / l) * turn) * own, vy * light * 0.8 + (1.4 + R() * 2) * light + Math.abs(power) * (0.22 + R() * 0.3) * light, (vz * 0.7 * light + (dz / l) * power * light + (dx / l) * turn) * own)
        q.gen = Math.min(q.gen, 1)
        this.fly(q, wait, q.half.length() < (force >= 8 ? 1.6 : 0.7) ? 1 : 0)
      }
      // the shock wave needs time to get there
      const wait = force >= 8 ? d / 42 : 0
      if (force >= 8 && d < reach * 0.3 && size < 1 && R() < 0.5) {
        this.crumbs(o, 1)
        this.host.smoke(o.c.x, o.c.y, o.c.z, 1, 1.1, 0.8)
        this.vanish(o)
        return true
      }
      if (force >= 8 && size > 1.1 && o.ids.length > 3) {
        const parts = this.split(o.ids, Math.max(0.7, size * 0.8))
        if (parts.length > 1) {
          const parent = { ...o }
          this.release(o)
          for (const g of parts) {
            const c = this.body(g, parent)
            if (c) shove(c, wait)
          }
          return true
        }
      }
      shove(o, wait)
      return true
    }
    for (let i = this.lying.length - 1; i >= 0 && k < most; i--) {
      const o = this.lying[i]!, dx = o.c.x - x, dz = o.c.z - z
      if (dx * dx + dz * dz > (r + 1) * (r + 1)) continue
      if (!go(o)) continue
      k++
      if (i > this.lying.length) i = this.lying.length
    }
    if (force >= 2 && k < most) for (const o of [...this.loose]) {
      if (k >= most) break
      if (this.now - o.start > (force >= 8 ? 0.05 : 0.3) && go(o)) k++
    }
    if (force >= 2 && k < most) for (const o of [...this.moving]) {
      if (k >= most) break
      const t = this.now - o.start
      if (o.gen === 99 || t < (force >= 8 ? 0.05 : 0.3) || (o.state === 'lean' && force < 8)) continue
      // where it is now
      const s = Math.min(t, o.land), px = o.c.x + o.v.x * s, py = o.c.y + o.v.y * s - (G / 2) * o.g * s * s, pz = o.c.z + o.v.z * s
      const mx = o.state === 'lean' ? o.mid.x : px, my = o.state === 'lean' ? o.mid.y : py, mz = o.state === 'lean' ? o.mid.z : pz
      if ((mx - x) ** 2 + (my - y) ** 2 + (mz - z) ** 2 > (r + 0.6) ** 2 || force / (0.3 + 1.5 * o.mass) < 0.75) continue
      this.settle(o, s)
      o.v.y -= G * o.g * s
      if (go(o)) k++
      else this.fly(o, 0)
    }
    return k
  }
  /** Out of the lists: it gets a new flight, or it goes. */
  private leave(o: Body): void {
    this.moving.delete(o)
    this.loose.delete(o)
    if (o.state === 'rest') {
      const i = this.lying.indexOf(o)
      if (i >= 0) this.lying.splice(i, 1)
    }
  }

  /** Boulder calls the stones: they rise, fly to (tx, ty, tz) and become part of him. Returns how many. */
  gather(x: number, y: number, z: number, r: number, tx: number, ty: number, tz: number, most: number): number {
    let k = 0
    for (let i = this.lying.length - 1; i >= 0 && k < most; i--) {
      const o = this.lying[i]!
      if ((o.c.x - x) ** 2 + (o.c.z - z) ** 2 > r * r || Math.abs(o.c.y - y) > 4 || o.mass > 5) continue
      this.lying.splice(i, 1)
      if (o.phys) {
        this.host.phys?.()?.del(o.slot)
        o.phys = false
      }
      const d = Math.hypot(tx - o.c.x, ty - o.c.y, tz - o.c.z), T = 0.34 + d * 0.035 + R() * 0.16
      o.g = 0.5
      o.v.set((tx - o.c.x) / T, (ty - o.c.y) / T + (G / 2) * o.g * T, (tz - o.c.z) / T)
      o.axis.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize()
      o.spin = (4 + R() * 5) / (0.6 + o.mass)
      o.start = this.now + R() * 0.12
      o.land = T
      o.state = 'float'
      o.gen = 99
      this.moving.add(o)
      this.write(o, Math.max(0.05, T - 0.33))
      if (R() < 0.4) this.host.smoke(o.c.x, o.c.y, o.c.z, 1, 0.8, 0.5)
      k++
    }
    return k
  }

  // --- fire --------------------------------------------------------------------------------

  /** A piece starts to burn after `wait` seconds. */
  light(id: number, wait: number): void {
    const p = this.pieces[id]!
    if (this.fire[id]! > 0 || this.owner[id]! < 0) return
    // out before: it goes on from there
    const was = Math.max(0, -this.fire[id]!)
    this.fire[id] = this.pix[id * 2 + 1] = Math.max(0.01, this.now + wait - was * BURN)
    this.mids.set([p.x, p.y, p.z, p.r], id * 4)
    this.hot.push(id)
    this.dirtyOwner = this.dirtyMid = true
  }
  /** Water: it stays black, but it does not burn any more. */
  quench(ids: readonly number[]): void {
    for (const id of ids) {
      if (this.fire[id]! <= 0) continue
      this.fire[id] = this.pix[id * 2 + 1] = -Math.max(0.0001, Math.min(0.98, (this.now - this.fire[id]!) / BURN))
    }
    this.dirtyOwner = true
  }
  sizeOf(id: number): number {
    return this.pieces[id]!.r
  }
  /** How far it has burned, 0..1 */
  burnt(id: number): number {
    const f = this.fire[id]!
    return f > 0 ? Math.max(0, Math.min(1, (this.now - f) / BURN)) : -f
  }
  /** These pieces are ash now. */
  toAsh(ids: readonly number[]): void {
    for (const id of ids) {
      const p = this.pieces[id]!
      if (this.ash.length < 60 && R() < 0.4) this.ash.push({ x: p.x, y: p.y, z: p.z, r: p.r })
      this.own(id, -1)
    }
  }
  /** Fire touches parts of a ruin: the wood in them burns, stone and tiles do not. */
  scorch(x: number, y: number, z: number, r: number, most: number): number {
    let k = 0
    for (const o of this.lying) {
      if (k >= most) break
      const dx = o.c.x - x, dy = o.c.y - y, dz = o.c.z - z
      if (dx * dx + dy * dy + dz * dz > (r + 0.5) ** 2) continue
      let some = false
      const wood = o.ids.some(id => burns(this.pieces[id]!.layer))
      if (!wood) continue
      for (const id of o.ids) if ((burns(this.pieces[id]!.layer) || this.pieces[id]!.layer === 11) && this.fire[id]! <= 0) {
        this.light(id, R() * 2)
        some = true
      }
      if (some) k++
    }
    return k
  }
  /** Where a burning piece is now. */
  where(id: number, out: THREE.Vector3): THREE.Vector3 {
    const p = this.pieces[id]!, o = this.bodies[this.owner[id]!]
    out.set(p.x, p.y, p.z)
    if (!o || this.owner[id]! <= 0) return out
    const t = Math.max(0, Math.min(this.now - o.start, o.land))
    out.applyQuaternion(o.q).add(o.off)
    if (o.state === 'rest' || o.phys) return out
    out.sub(o.c).applyQuaternion(q1.setFromAxisAngle(o.axis, o.spin * t))
    return out.set(out.x + o.c.x + o.v.x * t, out.y + o.c.y + o.v.y * t - (G / 2) * o.g * t * t, out.z + o.c.z + o.v.z * t)
  }
  private stepFire(): void {
    if (this.hot.length === 0 || this.now < this.hotAt) return
    this.hotAt = this.now + 0.2
    // it goes on through a ruin: burning wood lights the wood beside it
    if (this.lying.length > 0) for (let k = 0; k < 3 && this.hot.length < 1400; k++) {
      const id = this.hot[Math.floor(R() * this.hot.length)]!, u = this.burnt(id)
      if (u < 0.2 || u > 0.85) continue
      this.where(id, a)
      this.scorch(a.x, a.y - 0.4, a.z, 1.5, 2)
    }
    const done = new Set<Body>()
    for (let k = this.hot.length - 1; k >= 0; k--) {
      const id = this.hot[k]!, f = this.fire[id]!
      if (f > 0 && this.owner[id]! >= 0 && this.now - f < BURN) continue
      this.hot[k] = this.hot[this.hot.length - 1]!
      this.hot.pop()
      if (f <= 0 || this.owner[id]! < 0) continue
      this.where(id, a)
      if (this.ash.length < 60 && R() < 0.4) this.ash.push({ x: a.x, y: a.y, z: a.z, r: this.pieces[id]!.r })
      const o = this.owner[id]! > 0 ? this.bodies[this.owner[id]!] : undefined
      if (o) done.add(o)
      this.own(id, -1)
    }
    // a body that lost all its pieces frees its place
    for (const o of done) {
      o.ids = o.ids.filter(id => this.owner[id]! >= 0)
      if (o.ids.length > 0) continue
      this.leave(o)
      this.vanish(o)
    }
  }

  /** The power of a transformation lifts what lies around. */
  lift(x: number, y: number, z: number, r: number): void {
    let k = 0
    for (let i = this.lying.length - 1; i >= 0 && k < 60; i--) {
      const o = this.lying[i]!, d = Math.hypot(o.c.x - x, o.c.y - y, o.c.z - z)
      if (d > r) continue
      this.lying.splice(i, 1)
      const s = 1 - d / r
      if (o.phys) {
        // the engine takes its weight away for a moment, the heavy parts rise less
        o.v.set((R() - 0.5) * 0.6, ((1.2 + 2.2 * s * (0.5 + R())) / (0.7 + o.mass * 0.25)), (R() - 0.5) * 0.6)
        this.fly(o, 0)
        this.host.phys?.()?.float(o.slot, 0.7 + R() * 0.5)
        k++
        continue
      }
      o.v.set(0, 0.9 + 1.5 * s * (0.5 + R()), 0)
      o.axis.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize()
      o.spin = (R() - 0.5) * 2.4
      o.g = 0
      o.start = this.now + (d / r) * 0.35
      o.land = 0.9 + R() * 0.5
      o.state = 'float'
      this.moving.add(o)
      this.write(o)
      k++
    }
  }

  get count(): { bodies: number; lying: number; moving: number } {
    return { bodies: this.next - 1 - this.free.length, lying: this.lying.length, moving: this.moving.size + this.loose.size }
  }
}
