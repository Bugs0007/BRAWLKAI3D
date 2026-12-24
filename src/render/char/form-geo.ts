// Shapes for the armour, crystals and rock of the power-up forms. Everything is built in the rest space of a hero model
// (metres, T-pose, he looks to -z, his left is -x) and is flat shaded. Pieces and materials: form-look.ts.
// Pure: no scene, no clock, the same call gives the same shape.
import * as THREE from 'three/webgpu'
import type { Kit, PieceSpec } from './form-look'

export type P3 = readonly [number, number, number]
/** Kind of surface (the solid kinds of form-look.ts). lava is its fire without the holes. */
export const KIND = { cloth: 0, glow: 0.25, lava: 0.5, ice: 0.75 } as const
export type Kind = keyof typeof KIND
/** The name of a piece, or two pieces with the same pivot and the weight of the second. */
export type Bind = string | readonly [string, string, number]

export const V = (p: P3): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2])
const mixN = (a: number, b: number, k: number): number => a + (b - a) * k

export function rnd(seed: number): () => number {
  let s = seed * 48271 + 11
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}

const c1 = new THREE.Color()
const rgb = (hex: number): P3 => {
  c1.setHex(hex)
  return [c1.r, c1.g, c1.b]
}
const mix3 = (a: P3, b: P3, k: number): P3 => [mixN(a[0], b[0], k), mixN(a[1], b[1], k), mixN(a[2], b[2], k)]

/** A growing list of flat triangles. Set the bone and the paint, then add shapes. */
export class Shape {
  pos: number[] = []
  nor: number[] = []
  /** outline direction: the mean of all faces that meet in a point of one shape */
  soft: number[] = []
  col: number[] = []
  uv: number[] = []
  binds: Bind[] = []
  private bind: Bind = ''
  private ids = new Map<string, { id: number; at: P3 }>()
  private kind: Kind = 'cloth'
  private a: P3 = [1, 1, 1]
  private b: P3 = [1, 1, 1]
  private vary = 0.08
  private r = rnd(1)
  private start = 0
  /** mirror x (and swap _l and _r) for everything that follows */
  private flip = false
  constructor(private readonly kit: Kit) {}

  /** Name a piece of the kit. Shapes use the name with on(). from: where its pivot is while the shapes are drawn. */
  piece(name: string, spec: PieceSpec, from: P3 = spec.at): this {
    this.ids.set(name, { id: this.kit.piece(spec), at: from })
    return this
  }
  /** The same piece on both arms or legs: bone and name end in _r. */
  pair(name: string, spec: PieceSpec): this {
    this.piece(name, spec)
    return this.piece(name.replace(/_r$/, '_l'), { ...spec, bone: spec.bone.replace(/_r$/, '_l') as PieceSpec['bone'], at: [-spec.at[0], spec.at[1], spec.at[2]] })
  }

  on(b: Bind): this {
    this.bind = b
    return this
  }
  /** from: colour at the root of a shape, to: colour at its tip. vary: how much facets differ in tone. */
  paint(kind: Kind, from: number, to = from, vary = 0.08): this {
    this.kind = kind
    this.a = rgb(from)
    this.b = rgb(to)
    this.vary = vary
    return this
  }
  seed(n: number): this {
    this.r = rnd(n)
    return this
  }
  /** Run once for the right side and once mirrored for the left side. */
  both(fn: (s: this, side: 1 | -1) => void): this {
    fn(this, 1)
    this.flip = true
    fn(this, -1)
    this.flip = false
    return this
  }

  private side(b: string): string {
    return this.flip ? b.replace(/_r(?=$|_)/, '_l') : b
  }
  private tri(p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, k: number, k2 = k, k3 = k, tone = 1, u: P3 = [0.5, 0.5, 0.5]): void {
    if (this.flip) {
      ;[q, r, k2, k3] = [r, q, k3, k2]
      u = [u[0], u[2], u[1]]
    }
    const m = this.flip ? -1 : 1
    const ax = (q.x - p.x) * m, ay = q.y - p.y, az = q.z - p.z, bx = (r.x - p.x) * m, by = r.y - p.y, bz = r.z - p.z
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-9) return
    const bind: Bind = typeof this.bind === 'string' ? this.side(this.bind) : [this.side(this.bind[0]), this.side(this.bind[1]), this.bind[2]]
    for (const [v, kk, uu] of [[p, k, u[0]], [q, k2, u[1]], [r, k3, u[2]]] as const) {
      this.pos.push(v.x * m, v.y, v.z)
      this.nor.push(nx / l, ny / l, nz / l)
      const c = mix3(this.a, this.b, Math.max(0, Math.min(1, kk)))
      this.col.push(Math.min(1, c[0] * tone), Math.min(1, c[1] * tone), Math.min(1, c[2] * tone), KIND[this.kind])
      this.uv.push(this.kind === 'lava' ? uu * 0.36 : uu, kk) // lava: not white in the middle
      this.binds.push(bind)
    }
  }
  private tone(): number {
    return 1 + (this.r() * 2 - 1) * this.vary
  }
  private quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, ka: number, kb: number, kc: number, kd: number, tone = this.tone()): void {
    this.tri(a, b, c, ka, kb, kc, tone, [0, 1, 1])
    this.tri(a, c, d, ka, kc, kd, tone, [0, 1, 0])
  }
  private poly(p: THREE.Vector3[], k: number | number[], tone = this.tone()): void {
    const K = (i: number): number => (typeof k === 'number' ? k : k[i]!)
    for (let i = 1; i + 1 < p.length; i++) this.tri(p[0]!, p[i]!, p[i + 1]!, K(0), K(i), K(i + 1), tone)
  }
  /** Close one shape: outline directions come from the faces of this shape only. */
  private done(): this {
    const key = (i: number): string => `${Math.round(this.pos[i * 3]! * 5e3)},${Math.round(this.pos[i * 3 + 1]! * 5e3)},${Math.round(this.pos[i * 3 + 2]! * 5e3)}`
    const acc = new Map<string, number[]>()
    const n = this.pos.length / 3
    for (let i = this.start; i < n; i++) {
      const k = key(i)
      const v = acc.get(k) ?? [0, 0, 0]
      for (let j = 0; j < 3; j++) v[j]! += this.nor[i * 3 + j]!
      acc.set(k, v)
    }
    for (let i = this.start; i < n; i++) {
      const v = acc.get(key(i))!
      const l = Math.hypot(v[0]!, v[1]!, v[2]!)
      if (l < 1e-4) this.soft.push(this.nor[i * 3]!, this.nor[i * 3 + 1]!, this.nor[i * 3 + 2]!)
      else this.soft.push(v[0]! / l, v[1]! / l, v[2]! / l)
    }
    this.start = n
    return this
  }

  /** A crystal: a prism with a belly and an off-centre point. */
  crystal(at: P3, dir: P3, len: number, r: number, o: { sides?: number; tip?: number; flat?: number; roll?: number } = {}): this {
    const n = o.sides ?? 6, tip = o.tip ?? 0.34
    const y = V(dir).normalize(), x = new THREE.Vector3(Math.abs(y.z) > 0.9 ? 1 : 0, 0, Math.abs(y.z) > 0.9 ? 0 : 1).cross(y).normalize(), z = y.clone().cross(x)
    const p0 = V(at)
    const wob = Array.from({ length: n }, () => 0.82 + this.r() * 0.36)
    const rings = [[-0.12, 0.7], [0.12, 1], [1 - tip, 0.86]].map(([t, k], ri) =>
      Array.from({ length: n }, (_, j) => {
        const a = ((j + 0.12 * wob[j]!) / n) * Math.PI * 2 + (o.roll ?? 0)
        const h = t! + (ri === 2 ? (wob[(j + 2) % n]! - 1) * 0.35 * tip : 0)
        return p0.clone().addScaledVector(y, h * len).addScaledVector(x, Math.cos(a) * r * k! * wob[j]!).addScaledVector(z, Math.sin(a) * r * k! * wob[j]! * (o.flat ?? 1))
      }))
    const top = p0.clone().addScaledVector(y, len).addScaledVector(x, (this.r() - 0.5) * r * 0.5)
    const bot = p0.clone().addScaledVector(y, -0.2 * len)
    for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n
      const t = this.tone()
      this.quad(rings[0]![j]!, rings[0]![j1]!, rings[1]![j1]!, rings[1]![j]!, 0, 0, 0.1, 0.1, t)
      this.quad(rings[1]![j]!, rings[1]![j1]!, rings[2]![j1]!, rings[2]![j]!, 0.1, 0.1, 0.66, 0.66, t)
      this.tri(rings[2]![j]!, rings[2]![j1]!, top, 0.66, 0.66, 1, this.tone(), [0, 1, 0.5])
      this.tri(bot, rings[0]![j1]!, rings[0]![j]!, 0, 0, 0, t)
    }
    return this.done()
  }

  /**
   * A cut stone: an ellipsoid with n flat faces. With crack > 0 every face is a plate of its own with a gap round it;
   * the core that shows in the gaps gets the paint `core`.
   */
  stone(at: P3, half: P3, n = 14, o: { crack?: number; lift?: number; core?: [Kind, number, number]; rot?: P3; up?: number } = {}): this {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot ?? [0, 0, 0])))
    const c = V(at)
    const N: THREE.Vector3[] = []
    for (let i = 0; i < n; i++) {
      const h = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + this.r() * 0.7
      N.push(new THREE.Vector3(Math.sqrt(1 - h * h) * Math.cos(a), h + (this.r() - 0.5) * 0.25, Math.sqrt(1 - h * h) * Math.sin(a)).normalize())
    }
    const D = N.map(() => 0.88 + this.r() * 0.2)
    const place = (v: THREE.Vector3, k = 1): THREE.Vector3 => new THREE.Vector3(v.x * half[0] * k, v.y * half[1] * k, v.z * half[2] * k).applyQuaternion(q).add(c)
    const faces: THREE.Vector3[][] = []
    for (let i = 0; i < n; i++) {
      const u = new THREE.Vector3(Math.abs(N[i]!.y) > 0.8 ? 1 : 0, Math.abs(N[i]!.y) > 0.8 ? 0 : 1, 0).cross(N[i]!).normalize(), w = N[i]!.clone().cross(u)
      const o0 = N[i]!.clone().multiplyScalar(D[i]!)
      let p = [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([s, t]) => o0.clone().addScaledVector(u, s!).addScaledVector(w, t!))
      for (let j = 0; j < n && p.length; j++) {
        if (j === i) continue
        const out: THREE.Vector3[] = []
        for (let k = 0; k < p.length; k++) {
          const s = p[k]!, e = p[(k + 1) % p.length]!
          const ds = s.dot(N[j]!) - D[j]!, de = e.dot(N[j]!) - D[j]!
          if (ds <= 0) out.push(s)
          if (ds * de < 0) out.push(s.clone().lerp(e, ds / (ds - de)))
        }
        p = out
      }
      if (p.length > 2) faces.push(p)
    }
    const shade = (v: THREE.Vector3): number => 0.5 + v.y * 0.5 * (o.up ?? 1)
    const crack = o.crack ?? 0
    if (!crack) {
      for (const f of faces) this.poly(f.map(v => place(v)), f.map(shade))
      return this.done()
    }
    const keep = [this.kind, this.a, this.b, this.vary] as const
    for (const f of faces) {
      const m = f.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / f.length)
      const size = f.reduce((s, v) => s + v.distanceTo(m), 0) / f.length
      const g = Math.min(0.45, crack / size)
      const top = f.map(v => place(v.clone().lerp(m, g * 1.5), 1 + (o.lift ?? 0.1)))
      const low = f.map(v => place(v.clone().lerp(m, g), 0.92))
      const t = this.tone()
      this.poly(top, f.map(shade), t)
      for (let k = 0; k < f.length; k++) {
        const k1 = (k + 1) % f.length
        this.quad(low[k]!, low[k1]!, top[k1]!, top[k]!, 0, 0, 0.3, 0.3, t)
      }
      this.done()
    }
    const [ck, ca, cb] = o.core ?? ['lava', 0xff5a14, 0xffc23a]
    this.paint(ck, ca, cb, 0)
    for (const f of faces) this.poly(f.map(v => place(v, 0.96)), f.map(shade))
    ;[this.kind, this.a, this.b, this.vary] = keep
    return this.done()
  }

  /**
   * An armour plate bent round a limb. axis: from -> to is the middle line, up is the way the plate looks.
   * rows: t along the axis, r distance from the axis, w half width as an angle (0: a point). ridge lifts the middle.
   */
  plate(from: P3, to: P3, up: P3, rows: { t: number; r: number; w: number; k?: number }[], o: { thick?: number; ridge?: number; cols?: number } = {}): this {
    const p0 = V(from), ax = V(to).sub(p0), len = ax.length(), x = ax.normalize()
    const y = V(up).addScaledVector(x, -V(up).dot(x)).normalize(), z = y.clone().cross(x)
    const n = o.cols ?? 4, th = o.thick ?? 0.012, ridge = o.ridge ?? 0.12
    const grid = (inner: boolean): THREE.Vector3[][] =>
      rows.map(row => Array.from({ length: n + 1 }, (_, j) => {
        const u = (j / n) * 2 - 1
        const a = u * row.w
        const edge = 1 - Math.abs(u)
        const r = inner ? row.r - th : row.r * (1 + ridge * edge)
        return p0.clone().addScaledVector(x, row.t * len).addScaledVector(y, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r)
      }))
    const A = grid(false), B = grid(true)
    const K = rows.map((row, i) => row.k ?? i / (rows.length - 1))
    const m = rows.length - 1
    for (let i = 0; i < m; i++) {
      for (let j = 0; j < n; j++) {
        // split along the middle line so both halves mirror
        const t = this.tone()
        if (j < n / 2) this.quad(A[i]![j + 1]!, A[i]![j]!, A[i + 1]![j]!, A[i + 1]![j + 1]!, K[i]!, K[i]!, K[i + 1]!, K[i + 1]!, t)
        else this.quad(A[i]![j]!, A[i + 1]![j]!, A[i + 1]![j + 1]!, A[i]![j + 1]!, K[i]!, K[i + 1]!, K[i + 1]!, K[i]!, t)
        this.quad(B[i]![j]!, B[i]![j + 1]!, B[i + 1]![j + 1]!, B[i + 1]![j]!, 0, 0, 0, 0, 0.7)
      }
      this.quad(A[i]![0]!, B[i]![0]!, B[i + 1]![0]!, A[i + 1]![0]!, 1, 1, 1, 1, 1.05)
      this.quad(B[i]![n]!, A[i]![n]!, A[i + 1]![n]!, B[i + 1]![n]!, 1, 1, 1, 1, 1.05)
    }
    for (let j = 0; j < n; j++) {
      this.quad(A[0]![j]!, A[0]![j + 1]!, B[0]![j + 1]!, B[0]![j]!, 1, 1, 1, 1, 1.05)
      this.quad(A[m]![j + 1]!, A[m]![j]!, B[m]![j]!, B[m]![j + 1]!, 1, 1, 1, 1, 1.05)
    }
    return this.done()
  }

  /**
   * A blade (feather, fin, horn): a diamond cross-section along a bent line.
   * w: half width at t (0..1), bend: how far the tip moves along `side`, thick: half thickness against the half width.
   */
  blade(at: P3, dir: P3, side: P3, len: number, w: (t: number) => number, o: { bend?: number; lean?: number; thick?: number; n?: number; off?: number; curl?: (t: number) => number } = {}): this {
    const n = o.n ?? 4, d = V(dir).normalize()
    const s = V(side).addScaledVector(d, -V(side).dot(d)).normalize(), f = d.clone().cross(s)
    const p0 = V(at)
    const mid = (t: number): THREE.Vector3 => {
      const c = o.curl ? o.curl(t) : t * t
      return p0.clone().addScaledVector(d, t * len).addScaledVector(s, (o.bend ?? 0) * c).addScaledVector(f, (o.lean ?? 0) * c)
    }
    const th = o.thick ?? 0.22, off = o.off ?? 0.25
    const ring = (t: number): THREE.Vector3[] => {
      const m = mid(t), q = w(t)
      // the ridge is off the middle: one wide and one thin facet, so the blade reads as cut
      return [m.clone().addScaledVector(s, q), m.clone().addScaledVector(s, q * off).addScaledVector(f, q * th), m.clone().addScaledVector(s, -q), m.clone().addScaledVector(s, q * off).addScaledVector(f, -q * th)]
    }
    const R = Array.from({ length: n + 1 }, (_, i) => ring(i / n))
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const j1 = (j + 1) % 4
      this.quad(R[i]![j]!, R[i]![j1]!, R[i + 1]![j1]!, R[i + 1]![j]!, i / n, i / n, (i + 1) / n, (i + 1) / n)
    }
    this.poly([R[0]![3]!, R[0]![2]!, R[0]![1]!, R[0]![0]!], 0)
    return this.done()
  }

  /** A faceted ring band or crater wall: rows of [radius, height] round the axis. jag moves the points up and down. */
  ring(at: P3, axis: P3, rows: { r: number; h: number; k?: number }[], n = 10, o: { jag?: number; arc?: [number, number]; from?: P3 } = {}): this {
    const y = V(axis).normalize(), x = V(o.from ?? [0, 0, -1]).addScaledVector(y, -V(o.from ?? [0, 0, -1]).dot(y)).normalize(), z = y.clone().cross(x)
    const arc = o.arc
    const cnt = arc ? n + 1 : n
    const jags = Array.from({ length: cnt }, () => (this.r() - 0.5) * 2 * (o.jag ?? 0))
    const R = rows.map((row, i) => Array.from({ length: cnt }, (_, j) => {
      const a = arc ? mixN(arc[0], arc[1], j / n) : ((j + jags[(j + 3) % cnt]! * 1.5) / n) * Math.PI * 2
      const r = row.r * (1 + jags[(j + i) % cnt]!)
      return V(at).addScaledVector(y, row.h * (1 + (i ? jags[j]! : 0))).addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r)
    }))
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) {
      const j1 = arc ? j + 1 : (j + 1) % n
      const k0 = rows[i]!.k ?? i / (rows.length - 1), k1 = rows[i + 1]!.k ?? (i + 1) / (rows.length - 1)
      this.quad(R[i]![j]!, R[i]![j1]!, R[i + 1]![j1]!, R[i + 1]![j]!, k0, k0, k1, k1)
    }
    return this.done()
  }

  /** A tube whose ring i belongs to joint names[i]: a body that a chain of joints bends. rows: half width, half height, spine fin. */
  tube(names: string[], at: (i: number) => P3, rows: { w: number; h: number; k?: number }[], n = 7): this {
    const R = rows.map((row, i) => Array.from({ length: n }, (_, j) => {
      const a = (j / n) * Math.PI * 2 + Math.PI / 2
      const c = at(i)
      return new THREE.Vector3(c[0] + Math.cos(a) * row.w, c[1] + Math.sin(a) * row.h, c[2])
    }))
    const m = rows.length - 1
    for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) {
      const j1 = (j + 1) % n, t = this.tone()
      const k0 = rows[i]!.k ?? i / m, k1 = rows[i + 1]!.k ?? (i + 1) / m
      const from = this.binds.length
      this.tri(R[i]![j]!, R[i + 1]![j1]!, R[i + 1]![j]!, k0, k1, k1, t)
      this.tri(R[i]![j]!, R[i]![j1]!, R[i + 1]![j1]!, k0, k0, k1, t)
      if (this.binds.length - from === 6) [i, i + 1, i + 1, i, i, i + 1].forEach((q, v) => (this.binds[from + v] = names[q]!))
    }
    return this.done()
  }

  /** Triangles so far. */
  get tris(): number {
    return this.pos.length / 9
  }

  /** Give all shapes to the kit: faces and ink line. Call it once, at the end. */
  flush(): void {
    const byPiece = new Map<number, number[]>()
    const slot = (n: string): { id: number; at: P3 } => {
      const p = this.ids.get(n)
      if (!p) throw new Error(`form piece ${n} is not there`)
      return p
    }
    const get = (b: Bind): [number, number, number, P3] => {
      if (typeof b === 'string') return [slot(b).id, slot(b).id, 0, slot(b).at]
      return [slot(b[0]).id, slot(b[1]).id, b[2], slot(b[0]).at]
    }
    for (let i = 0; i < this.binds.length; i += 3) {
      const id = get(this.binds[i]!)[0]
      byPiece.set(id, [...(byPiece.get(id) ?? []), i])
    }
    const v3 = (a: number[], i: number): P3 => [a[i * 3]!, a[i * 3 + 1]!, a[i * 3 + 2]!]
    for (const [id, list] of byPiece) {
      const verts: Parameters<Kit['raw']>[2][number][] = [], tris: number[] = []
      // the ink hull is smooth: corners of one point share a vertex
      const seen = new Map<string, number>()
      for (const t of list) {
        const ink: number[] = []
        for (let i = t; i < t + 3; i++) {
          const [a, b, w, at] = get(this.binds[i]!)
          const q = v3(this.pos, i), p: P3 = [q[0] - at[0], q[1] - at[1], q[2] - at[2]], s = v3(this.soft, i)
          const c = this.col.slice(i * 4, i * 4 + 4)
          tris.push(verts.push([p, v3(this.nor, i), c, this.uv[i * 2]!, this.uv[i * 2 + 1]!, [0, (id * 0.37) % 1, 0, 0], a, b, w]) - 1)
          const key = `${p.map(x => Math.round(x * 5e3))},${s.map(x => Math.round(x * 50))},${b}`
          let k = seen.get(key)
          if (k === undefined) seen.set(key, (k = verts.push([p, s, c, 0.5, 0.5, [1, (id * 0.37) % 1, 0, 0], a, b, w]) - 1))
          ink.push(k)
        }
        if (this.col[t * 4 + 3] !== KIND.lava) tris.push(ink[0]!, ink[2]!, ink[1]!)
      }
      this.kit.raw(false, id, verts, tris)
    }
  }

  /** A sheet of water: rows of points across, all rows the same length. slots: piece, second piece, weight of the second. */
  sheet(rows: { p: THREE.Vector3[]; slot?: [number, number, number] }[], piece: string | number, at: P3, color: number, o: { u0?: number; v1?: number; phase?: number } = {}): void {
    const c = rgb(color), id = typeof piece === 'number' ? piece : this.ids.get(piece)!.id
    const w = rows[0]!.p.length, n = rows.length - 1, ph = o.phase ?? this.r()
    const verts: Parameters<Kit['raw']>[2][number][] = [], tris: number[] = []
    rows.forEach((r, i) => r.p.forEach((p, j) => {
      const [a, b, k] = r.slot ?? [id, id, 0]
      verts.push([[p.x - at[0], p.y - at[1], p.z - at[2]], [0, 0, 1], [c[0], c[1], c[2], 1], j / (w - 1), (i / n) * (o.v1 ?? 1), [0, ph, 0, 1], a, b, k])
      if (i && j) {
        const q = i * w + j
        tris.push(q - w - 1, q - 1, q, q - w - 1, q, q - w)
      }
    }))
    this.kit.raw(true, id, verts, tris)
  }

  /** A ribbon that runs round an axis: angle, height along the axis, radius and half width at t. */
  coil(piece: string, axis: P3, f: (t: number) => { a: number; h: number; r: number; w: number }, n: number, color: number, v1 = 1): void {
    const at = this.ids.get(piece)!.at
    const y = V(axis).normalize(), x = new THREE.Vector3(0, Math.abs(y.y) > 0.8 ? 0 : 1, Math.abs(y.y) > 0.8 ? -1 : 0).cross(y).normalize(), z = y.clone().cross(x)
    this.sheet(Array.from({ length: n + 1 }, (_, i) => {
      const q = f(i / n)
      const d = x.clone().multiplyScalar(Math.cos(q.a)).addScaledVector(z, Math.sin(q.a))
      const c = V(at).addScaledVector(y, q.h).addScaledVector(d, q.r)
      return { p: [-1, 0, 1].map(s => c.clone().addScaledVector(y, s * q.w).addScaledVector(d, s === 0 ? 0 : -q.w * 0.18)) }
    }), piece, at, color, { v1, phase: this.r() })
  }
}
