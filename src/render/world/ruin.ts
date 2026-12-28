// The bodies of a building that breaks. A body is a set of pieces (arch-boom.ts) that move as one solid part: half a roof, a wall
// slab, a beam. It falls, meets the floor, cracks into smaller bodies, and what is left stays as a ruin. A fight that goes
// through the ruin throws the parts about, and a transformation lifts them into the air.
// All pieces of a body share one row of numbers in a small texture; the vertex shader does the flight (boomNode). Picture only.
import * as THREE from 'three/webgpu'

export const BODIES = 6144
/** texels of a body: middle + start, speed + time of landing, axis + spin, gravity + end + -, turn of the rest pose, shift of the rest pose */
export const BT = 6
export const G = 15 // a little faster than real, it reads better from far away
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
}

export type RuinHost = {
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
  readonly ownerTex: THREE.DataTexture
  readonly table = new Float32Array(BODIES * BT * 4)
  readonly tableTex: THREE.DataTexture
  now = 0
  private bodies: (Body | undefined)[] = []
  private free: number[] = []
  private next = 1
  /** in time order is not needed: the list of what moves is short */
  private moving = new Set<Body>()
  private lying: Body[] = []
  /** height of the heap on the floor, by cells of a metre */
  private heap = new Map<number, number>()
  private dirtyOwner = false
  private dirtyTable = false
  /** thin smoke over a fresh ruin */
  private embers: { x: number; y: number; z: number; w: number; until: number; next: number }[] = []

  constructor(private pieces: Piece[], width: number, rows: number, private host: RuinHost) {
    this.owner = new Float32Array(width * rows)
    this.ownerTex = new THREE.DataTexture(this.owner, width, rows, THREE.RedFormat, THREE.FloatType)
    this.tableTex = new THREE.DataTexture(this.table, BT * 64, BODIES / 64, THREE.RGBAFormat, THREE.FloatType)
    for (const t of [this.ownerTex, this.tableTex]) {
      t.minFilter = t.magFilter = THREE.NearestFilter
      t.needsUpdate = true
    }
  }

  stands(id: number): boolean {
    return this.owner[id] === 0
  }

  clear(): void {
    this.owner.fill(0)
    this.bodies.length = this.free.length = this.lying.length = this.embers.length = 0
    this.next = 1
    this.moving.clear()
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

  private vanish(o: Body): void {
    // its pieces go to a body that is not drawn: number 0 of the table stands for "whole", so they get an own hidden one
    for (const id of o.ids) this.owner[id] = -1
    this.bodies[o.slot] = undefined
    this.free.push(o.slot)
    this.dirtyOwner = true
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
      this.owner[id] = slot
    }
    const mid = new THREE.Vector3().addVectors(lo, hi).multiplyScalar(0.5), half = new THREE.Vector3().subVectors(hi, lo).multiplyScalar(0.5)
    const q = from ? from.q.clone() : new THREE.Quaternion(), off = from ? from.off.clone() : new THREE.Vector3()
    const o: Body = { slot, ids, q, off, mid, half, c: mid.clone().applyQuaternion(q).add(off), v: new THREE.Vector3(), axis: UP.clone(), spin: 0, g: 1, start: this.now, land: 1, state: 'fly', gen: from ? from.gen + 1 : 0, kick: null, main: from?.main ?? false }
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
    const light = 1.25 - Math.min(0.75, r * 0.3)
    const sp = (power * (0.3 + 0.7 / (1 + l * 0.16)) * light + 0.6) * (0.7 + R() * 0.5)
    o.v.set((a.x / l) * sp + (R() - 0.5) * 1.6, Math.max(-0.5, (a.y / l) * sp * 0.5) + power * 0.28 * light * (0.4 + R() * 0.8), (a.z / l) * sp + (R() - 0.5) * 1.6)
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
      this.host.thump(o.c.x, floor, o.c.z, Math.min(1, r * 0.3 * Math.min(1, hit / 8)))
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
          const dx = c.c.x - parent.c.x, dz = c.c.z - parent.c.z, l = Math.hypot(dx, dz) || 1, away = (0.5 + R() * 1.1) * Math.min(1.6, hit * 0.13)
          // the heart of it stays where it fell, the rest jumps a little and slides out
          c.v.set((dx / l) * away + parent.v.x * 0.22, (k === 0 ? 0.05 : 0.10 + R() * 0.12) * hit, (dz / l) * away + parent.v.z * 0.22)
          this.fly(c, 0)
        })
        this.crumbs(o, 1)
        return
      }
    }
    if (hit > 5.5 && o.gen < 3 && r < 1.6) {
      // one more small jump
      o.gen = 3
      o.v.set(o.v.x * 0.35, hit * 0.13, o.v.z * 0.35)
      this.fly(o, 0)
      return
    }
    this.rest(o)
  }

  private rest(o: Body): void {
    this.moving.delete(o)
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
    if (this.dirtyOwner) this.ownerTex.needsUpdate = true
    if (this.dirtyTable) this.tableTex.needsUpdate = true
    this.dirtyOwner = this.dirtyTable = false
  }

  /** Somebody fast, or a blast, goes through the parts that lie there: they fly again. most: how many at once. */
  stir(x: number, y: number, z: number, r: number, vx: number, vy: number, vz: number, power: number, most = 10): number {
    let k = 0
    for (let i = this.lying.length - 1; i >= 0 && k < most; i--) {
      const o = this.lying[i]!, dx = o.c.x - x, dy = o.c.y - y, dz = o.c.z - z, reach = r + Math.min(1, o.half.length() * 0.5)
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue
      const l = Math.sqrt(dx * dx + dz * dz) || 1, light = 1.2 / (0.6 + o.half.length())
      this.lying.splice(i, 1)
      // power under 0: a storm. It pulls to its middle, turns the part around it and lifts it
      const turn = power < 0 ? 4.5 * light : 0
      o.v.set(vx * 0.55 * light + (dx / l) * power * light - (dz / l) * turn, vy * Math.min(1, light) + (1.6 + R() * 2) * Math.min(1.3, light) + Math.abs(power) * 0.35 * light, vz * 0.55 * light + (dz / l) * power * light + (dx / l) * turn)
      o.gen = 1
      this.fly(o, 0, o.half.length() < 0.7 ? 1 : 0)
      k++
    }
    return k
  }

  /** The power of a transformation lifts what lies around. */
  lift(x: number, y: number, z: number, r: number): void {
    let k = 0
    for (let i = this.lying.length - 1; i >= 0 && k < 60; i--) {
      const o = this.lying[i]!, d = Math.hypot(o.c.x - x, o.c.y - y, o.c.z - z)
      if (d > r) continue
      this.lying.splice(i, 1)
      const s = 1 - d / r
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
    return { bodies: this.next - 1 - this.free.length, lying: this.lying.length, moving: this.moving.size }
  }
}
