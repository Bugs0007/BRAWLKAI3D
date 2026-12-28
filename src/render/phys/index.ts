// The side of the page: who wants a body asks here (Ruin, ChunkView, Hub). Every frame the wishes go to the engine and the new places
// come back. While the engine is not there (it loads, or the device cannot do it) `on` is false and the old, simple flight is used.
import { LEAVES } from '../sight'
import type { World } from '../../sim/world'
import type { Obb } from '../../sim/physics/geom'
import { ROW, type Cmd, type Result, type Solver } from './solver'

/** who owns which numbers */
export const IDS = { ruin: 0, heap: 6200, stone: 7400, bit: 7700, end: 8100 } as const
type Hit = (id: number, hard: number) => void
type Rest = (id: number) => void
type Move = (id: number) => void

const quat = (b: Obb): number[] => {
  // from the three axes of the box
  const m00 = b.ax.x, m10 = b.ax.y, m20 = b.ax.z, m01 = b.ay.x, m11 = b.ay.y, m21 = b.ay.z, m02 = b.az.x, m12 = b.az.y, m22 = b.az.z, t = m00 + m11 + m22
  if (t > 0) {
    const s = 0.5 / Math.sqrt(t + 1)
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]
}

const reach = (p: Float32Array): number => {
  if (p.length === 3) return Math.hypot(p[0]!, p[1]!, p[2]!)
  let m = 0
  for (let i = 0; i < p.length; i += 3) m = Math.max(m, Math.hypot(p[i]!, p[i + 1]!, p[i + 2]!))
  return m
}

const _t = new Float64Array(3)

export class Phys {
  static current: Phys | null = null
  on = false
  /** place, turn, speed and turning of every body: 13 numbers */
  readonly pose = new Float32Array(IDS.end * 13)
  /** 0 nothing, 1 it moves, 2 it lies */
  readonly state = new Uint8Array(IDS.end)
  /** the message that made this body, and the last one that threw it: an answer that is older says nothing about it */
  private readonly birth = new Uint32Array(IDS.end)
  private readonly thrown = new Uint32Array(IDS.end)
  private seq = 1
  private asked = 0
  /** half sizes of a body in its own axes, metres */
  private readonly half = new Float32Array(IDS.end * 3)
  /** half the length of a body, metres */
  private readonly size = new Float32Array(IDS.end)
  private worker: Worker | null = null
  private solver: Solver | null = null
  private busy = false
  private cmds: Cmd[] = []
  private late: { at: number; c: Cmd }[] = []
  private dt = 0
  private now = 0
  private world: World | null = null
  private seen: { b: Obb | undefined; x: number; y: number; z: number; up: boolean }[] = []
  private look = 0
  private ground = true
  private owners: { from: number; to: number; move: Move; hit: Hit; rest: Rest }[] = []

  constructor() {
    Phys.current = this
  }

  /** In a thread of its own, or (films, tests) in this one. */
  async start(inPage = false): Promise<void> {
    if (inPage) {
      const [{ default: R }, { Solver: S }] = await Promise.all([import('@dimforge/rapier3d-simd-compat'), import('./solver')])
      await R.init()
      this.solver = new S(R)
      this.on = true
      return
    }
    try {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<'ready' | Result>) => {
        if (e.data === 'ready') this.on = true
        else {
          this.busy = false
          this.take(e.data)
        }
      }
      // no engine on this device: the simple flight stays
      w.onerror = () => {
        this.on = false
        w.terminate()
        this.worker = null
      }
      this.worker = w
    } catch {
      this.on = false
    }
  }
  stop(): void {
    this.worker?.terminate()
    this.worker = null
    this.on = false
    if (Phys.current === this) Phys.current = null
  }

  owner(from: number, to: number, move: Move, hit: Hit = () => {}, rest: Rest = () => {}): void {
    this.owners = this.owners.filter(o => o.from !== from)
    this.owners.push({ from, to, move, hit, rest })
  }
  private of(id: number): (typeof this.owners)[number] | undefined {
    for (const o of this.owners) if (id >= o.from && id < o.to) return o
    return undefined
  }

  /** A new body. p: points around its middle, or three half sizes. mass: tonnes. small: fighters push it. */
  add(id: number, p: Float32Array, x: number, y: number, z: number, q: readonly number[], v: readonly number[], w: readonly number[], mass: number, small: boolean): void {
    this.pose.set([x, y, z, q[0]!, q[1]!, q[2]!, q[3]!, v[0]!, v[1]!, v[2]!, w[0]!, w[1]!, w[2]!], id * 13)
    this.state[id] = 1
    this.size[id] = reach(p)
    const h = [0.02, 0.02, 0.02]
    for (let i = 0; i < p.length; i++) h[i % 3] = Math.max(h[i % 3]!, Math.abs(p[i]!))
    this.half.set(h, id * 3)
    this.birth[id] = this.thrown[id] = this.seq
    this.late = this.late.filter(q => (q.c as { id?: number }).id !== id)
    this.cmds.push({ k: 'add', id, p, at: [x, y, z], q: [...q], v: [...v], w: [...w], mass, small })
  }
  del(id: number): void {
    if (this.state[id] === 0) return
    this.state[id] = 0
    this.late = this.late.filter(q => (q.c as { id?: number }).id !== id)
    this.cmds.push({ k: 'del', id })
  }
  /** wait: seconds until the wave arrives */
  vel(id: number, v: readonly number[], w: readonly number[], wait = 0): void {
    if (this.state[id] === 0) return
    const c: Cmd = { k: 'vel', id, v: [...v], w: [...w] }
    this.state[id] = 1
    this.thrown[id] = this.seq
    if (wait > 0.01) this.late.push({ at: this.now + wait, c })
    else this.cmds.push(c)
  }
  float(id: number, sec: number): void {
    this.cmds.push({ k: 'float', id, sec })
  }
  clear(): void {
    this.state.fill(0)
    this.late.length = 0
    this.cmds.push({ k: 'clear' })
  }
  /** How far a ray goes before a large loose part stands in its way (for the film camera). d: a unit vector. */
  free(o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, max: number): number {
    let best = max
    if (!this.on) return best
    for (let i = 0; i < IDS.stone; i++) {
      if (this.state[i] === 0 || this.size[i]! < 0.7) continue
      const k = i * 13, x = this.pose[k]! - o.x, y = this.pose[k + 1]! - o.y, z = this.pose[k + 2]! - o.z, t = x * d.x + y * d.y + z * d.z, r = this.size[i]!
      if (t < -r || t > best + r || x * x + y * y + z * z - t * t > r * r) continue
      // the real box: a slab that lies flat hides nobody behind it
      const q = LEAVES.at
      if (q && this.box(i, q.x - this.pose[k]!, q.y - this.pose[k + 1]!, q.z - this.pose[k + 2]!, 0, 0, 0, 0, 0.35) >= 0) continue // he stands in it: see.ts makes it thin
      const hit = this.box(i, -x, -y, -z, d.x, d.y, d.z, best, 0.12)
      if (hit >= 0) best = Math.min(best, Math.max(0.02, hit))
    }
    return best
  }
  /** Where a line from (x, y, z), counted from the middle of body i, meets its box: metres, or -1. 0: it begins in the box. pad: a little more room round it. */
  private box(i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, max: number, pad: number): number {
    const k = i * 13, a = -this.pose[k + 3]!, b = -this.pose[k + 4]!, c = -this.pose[k + 5]!, w = this.pose[k + 6]!
    // into the axes of the box
    const turn = (vx: number, vy: number, vz: number): void => {
      const tx = 2 * (b * vz - c * vy), ty = 2 * (c * vx - a * vz), tz = 2 * (a * vy - b * vx)
      _t[0] = vx + w * tx + b * tz - c * ty
      _t[1] = vy + w * ty + c * tx - a * tz
      _t[2] = vz + w * tz + a * ty - b * tx
    }
    turn(x, y, z)
    const px = _t[0]!, py = _t[1]!, pz = _t[2]!
    turn(dx, dy, dz)
    let lo = 0, hi = max
    for (let e = 0; e < 3; e++) {
      const s = e === 0 ? px : e === 1 ? py : pz, v = _t[e]!, h = this.half[i * 3 + e]! + pad
      if (Math.abs(v) < 1e-7) {
        if (Math.abs(s) > h) return -1
        continue
      }
      const m = (-h - s) / v, n = (h - s) / v
      lo = Math.max(lo, Math.min(m, n))
      hi = Math.min(hi, Math.max(m, n))
      if (lo > hi) return -1
    }
    return lo
  }
  groundChanged(): void {
    this.ground = true
  }

  private take(r: Result): void {
    const d = r.rows
    for (let i = 0; i < d.length; i += ROW) {
      const id = d[i]!
      if (this.state[id] === 0 || this.birth[id]! > this.asked) continue
      this.pose.set(d.subarray(i + 1, i + 14), id * 13)
      const o = this.of(id)
      if (d[i + 14]! > 0 && this.thrown[id]! <= this.asked) {
        this.state[id] = 2
        o?.move(id)
        o?.rest(id)
      } else {
        this.state[id] = 1
        o?.move(id)
      }
    }
    for (let i = 0; i < r.hits.length; i += 2) {
      const id = r.hits[i]!
      if (this.state[id] !== 0 && this.birth[id]! <= this.asked) this.of(id)?.hit(id, r.hits[i + 1]!)
    }
  }

  /** The boxes of the map that came, went or moved. */
  private statics(w: World): void {
    const l = w.geo.obbs, n = Math.max(l.length, this.seen.length)
    // all of them at the start, then an eighth in every frame
    const all = this.world !== w || this.seen.length === 0
    if (all) {
      this.world = w
      this.ground = true
    }
    for (let i = all ? 0 : this.look; i < n; i += all ? 1 : 4) {
      const b = l[i], s = this.seen[i], up = b !== undefined && b.c.y > -500
      if (s && s.b === b && s.up === up && (!up || Math.abs(s.x - b.c.x) + Math.abs(s.y - b.c.y) + Math.abs(s.z - b.c.z) < 0.04)) continue
      if (!s && !up) {
        this.seen[i] = { b, x: 0, y: 0, z: 0, up }
        continue
      }
      this.seen[i] = { b, x: b?.c.x ?? 0, y: b?.c.y ?? 0, z: b?.c.z ?? 0, up }
      this.cmds.push(up ? { k: 'box', id: i, at: [b.c.x, b.c.y, b.c.z], half: [b.half.x, b.half.y, b.half.z], q: quat(b) } : { k: 'box', id: i, at: null, half: [], q: [] })
    }
    this.look = (this.look + 1) % 4
    if (this.ground) {
      this.ground = false
      const g = w.geo.hf
      this.cmds.push({ k: 'ground', ox: g.ox, oz: g.oz, cell: g.cell, nx: g.nx, nz: g.nz, h: Float32Array.from(g.h) })
    }
  }

  /** Once per frame, before the picture. */
  frame(w: World, dt: number): void {
    if (!this.on) return
    this.now += dt
    this.dt += dt
    this.statics(w)
    if (this.late.length > 0) this.late = this.late.filter(q => {
      if (q.at > this.now) return true
      this.cmds.push(q.c)
      return false
    })
    const men: number[] = []
    for (const f of w.fighters) men.push(f.pos.x, f.pos.y, f.pos.z)
    this.cmds.push({ k: 'men', at: men })
    if (this.solver) {
      for (const c of this.cmds) this.solver.do(c)
      this.cmds = []
      const d = this.dt
      this.dt = 0
      this.asked = this.seq++
      // pictures may ask for many ticks at once
      for (let l = Math.min(3, d); l > 1e-4; l -= 1 / 30) this.take(this.solver.step(Math.min(l, 1 / 30)))
    } else if (this.worker && !this.busy && this.dt > 0) {
      this.busy = true
      this.asked = this.seq++
      this.worker.postMessage({ dt: Math.min(0.1, this.dt), cmds: this.cmds })
      this.cmds = []
      this.dt = 0
    }
  }
}
