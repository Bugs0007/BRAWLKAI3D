// Mesh kit for buildings: bevelled boxes, turned posts, curved sweeps. Everything goes into one merged batch.
import * as THREE from 'three/webgpu'
import { L } from './arch-tex'

let seed = 7
/** Repeatable random numbers for the scenery (render only). */
export const rnd = (): number => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
export const reseed = (n: number): void => void (seed = n >>> 0)
export type P3 = [number, number, number]
const sstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const TC = new THREE.Color()

export class Batch {
  private pos: number[] = []
  private nor: number[] = []
  private uvs: number[] = []
  private col: number[] = []
  private lay: number[] = []
  private swy: number[] = []
  private idx: number[] = []
  private n = 0
  // frame
  private ox = 0; private oy = 0; private oz = 0
  private c = 1; private s = 0; private cp = 1; private sp = 0
  // paint
  private r = 1; private g = 1; private b = 1
  layer: number = L.STONE
  /** soft contact shadow painted into the vertex colours: dark at floor, dark under a roof */
  floor = -1e9
  floorH = 1.3
  roof = 1e9
  roofH = 1.8
  /** wind: weight and phase (used by the swaying batch) */
  sway: [number, number] = [0, 0]
  /** height where the sway weight starts to grow (hanging things swing more at the bottom) */
  pivot = 0

  /** Local frame: origin, yaw about y, then pitch about x (same rule as makeObb). */
  at(x: number, y: number, z: number, yaw = 0, pitch = 0): this {
    this.ox = x; this.oy = y; this.oz = z
    this.c = Math.cos(yaw); this.s = Math.sin(yaw)
    this.cp = Math.cos(pitch); this.sp = Math.sin(pitch)
    return this
  }
  /** Colour with a small random tone change. */
  paint(hex: number, layer: number, jitter = 0.05): this {
    TC.setHex(hex)
    const k = 1 + (rnd() - 0.5) * 2 * jitter
    const w = (rnd() - 0.5) * jitter * 0.6
    this.r = TC.r * k * (1 + w); this.g = TC.g * k; this.b = TC.b * k * (1 - w)
    this.layer = layer
    return this
  }
  bright(k: number): this {
    this.r *= k; this.g *= k; this.b *= k
    return this
  }
  noAO(): this {
    this.floor = -1e9
    this.roof = 1e9
    return this
  }
  ao(floor: number, roof = 1e9, floorH = 1.3, roofH = 1.8): this {
    this.floor = floor; this.roof = roof; this.floorH = floorH; this.roofH = roofH
    return this
  }

  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, w: number, k = 1): number {
    // pitch, then yaw
    const y1 = this.cp * y - this.sp * z, z1 = this.sp * y + this.cp * z
    const m1 = this.cp * ny - this.sp * nz, l1 = this.sp * ny + this.cp * nz
    const X = this.ox + this.c * x + this.s * z1, Y = this.oy + y1, Z = this.oz - this.s * x + this.c * z1
    this.pos.push(X, Y, Z)
    this.nor.push(this.c * nx + this.s * l1, m1, -this.s * nx + this.c * l1)
    this.uvs.push(u * 0.5, w * 0.5)
    if (this.floor > -1e8) k *= 0.56 + 0.44 * sstep(-0.05, this.floorH, Y - this.floor)
    if (this.roof < 1e8) k *= 0.5 + 0.5 * sstep(0, this.roofH, this.roof - Y)
    this.col.push(this.r * k, this.g * k, this.b * k * (0.92 + 0.08 * Math.min(1, k)))
    this.lay.push(this.layer)
    this.swy.push(this.sway[0] * Math.max(0, this.pivot - Y), this.sway[1])
    return this.n++
  }
  tri(a: number, b: number, c: number): void {
    this.idx.push(a, b, c)
  }
  quad(a: number, b: number, c: number, d: number): void {
    this.idx.push(a, b, c, a, c, d)
  }

  /** Bevelled box: rounded shading from the normals, 44 triangles (12 when bev = 0). Grain (v) runs along the longest side for wood. */
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, bev = 0.03, taper = 1): this {
    const h = [hx, hy, hz]
    const b = Math.min(bev, hx * 0.45, hy * 0.45, hz * 0.45)
    const wood = this.layer === L.WOOD || this.layer === L.PAINT || this.layer === L.PLANK
    const du = rnd() * 2, dv = rnd() * 2
    const id: number[] = [] // [axis][sign][corner] 
    for (let a = 0; a < 3; a++) {
      const p = (a + 1) % 3, q = (a + 2) % 3
      const swap = wood ? h[p]! > h[q]! : a === 0 ? true : false // which in-plane axis is v
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
        const sp = k === 0 || k === 3 ? -1 : 1
        const sq = k < 2 ? -1 : 1
        const v = [0, 0, 0]
        v[a] = s * h[a]!
        v[p] = sp * (h[p]! - b)
        v[q] = sq * (h[q]! - b)
        if (taper !== 1 && v[1]! > 0) {
          v[0]! *= taper
          v[2]! *= taper
        }
        const nn = [0, 0, 0]
        nn[a] = s
        // v axis: y for the vertical faces of stone and plaster, else the longest side
        const U = wood ? (swap ? v[q]! : v[p]!) : a === 1 ? v[0]! : a === 0 ? v[2]! : v[0]!
        const V = wood ? (swap ? v[p]! : v[q]!) : a === 1 ? v[2]! : v[1]!
        id.push(this.v(cx + v[0]!, cy + v[1]!, cz + v[2]!, nn[0]!, nn[1]!, nn[2]!, U + du, V + dv))
      }
    }
    const I = (a: number, s: number, k: number): number => id[a * 8 + (s > 0 ? 4 : 0) + k]!
    for (let a = 0; a < 3; a++) {
      this.quad(I(a, 1, 0), I(a, 1, 1), I(a, 1, 2), I(a, 1, 3))
      this.quad(I(a, -1, 0), I(a, -1, 3), I(a, -1, 2), I(a, -1, 1))
    }
    if (b > 0) {
      // corner index of a face from the signs of its two in-plane axes
      const ck = (sp: number, sq: number): number => (sp < 0 ? (sq < 0 ? 0 : 3) : sq < 0 ? 1 : 2)
      const vert = (a: number, sg: number[]): number => I(a, sg[a]!, ck(sg[(a + 1) % 3]!, sg[(a + 2) % 3]!))
      for (let e = 0; e < 3; e++) { // edges along axis e, between faces p and q
        const p = (e + 1) % 3, q = (e + 2) % 3
        for (const sp of [-1, 1]) for (const sq of [-1, 1]) {
          const lo = [0, 0, 0], hi = [0, 0, 0]
          lo[e] = -1; hi[e] = 1
          lo[p] = hi[p] = sp
          lo[q] = hi[q] = sq
          const a0 = vert(p, lo), a1 = vert(p, hi), b0 = vert(q, lo), b1 = vert(q, hi)
          if (sp * sq > 0) this.quad(a0, b0, b1, a1)
          else this.quad(a0, a1, b1, b0)
        }
      }
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
        const g = [x, y, z]
        if (x * y * z > 0) this.tri(vert(0, g), vert(1, g), vert(2, g))
        else this.tri(vert(0, g), vert(2, g), vert(1, g))
      }
    }
    return this
  }

  /** Turned shape: profile of [radius, y], n sides. Flat along the profile, round (or faceted) around. */
  lathe(cx: number, cz: number, prof: readonly (readonly [number, number])[], n = 12, facet = false, turn = 0): this {
    const du = rnd() * 2
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, y0] = prof[i]!, [r1, y1] = prof[i + 1]!
      const l = Math.hypot(r1 - r0, y1 - y0) || 1
      const nr = (y1 - y0) / l, ny = -(r1 - r0) / l
      const R = Math.max(r0, r1)
      let pa = -1, pb = -1
      for (let k = 0; k <= n; k++) {
        const a = turn + (k / n) * Math.PI * 2
        const ca = Math.cos(a), sa = Math.sin(a)
        if (facet) {
          if (k === n) break
          const a2 = turn + ((k + 1) / n) * Math.PI * 2
          const am = (a + a2) / 2
          const cm = Math.cos(am), s2 = Math.sin(am)
          const w = R * Math.sin(Math.PI / n)
          const A = this.v(cx + ca * r0, y0, cz + sa * r0, cm * nr, ny, s2 * nr, du + k - w, y0)
          const B = this.v(cx + ca * r1, y1, cz + sa * r1, cm * nr, ny, s2 * nr, du + k - w, y1 + (y1 === y0 ? l : 0))
          const C = this.v(cx + Math.cos(a2) * r1, y1, cz + Math.sin(a2) * r1, cm * nr, ny, s2 * nr, du + k + w, y1 + (y1 === y0 ? l : 0))
          const D = this.v(cx + Math.cos(a2) * r0, y0, cz + Math.sin(a2) * r0, cm * nr, ny, s2 * nr, du + k + w, y0)
          this.quad(A, B, C, D)
        } else {
          const u = du + (k / n) * 2 * Math.max(1, Math.round(Math.PI * R))
          const A = this.v(cx + ca * r0, y0, cz + sa * r0, ca * nr, ny, sa * nr, u, y0)
          const B = this.v(cx + ca * r1, y1, cz + sa * r1, ca * nr, ny, sa * nr, u, y1 + (Math.abs(y1 - y0) < 0.01 ? l : 0))
          if (k > 0) this.quad(pa, pb, B, A)
          pa = A
          pb = B
        }
      }
    }
    return this
  }

  /** Tube along points in the local frame. r may change along the path. */
  tube(path: readonly P3[], r: number | ((t: number) => number), n = 6): this {
    const m = path.length
    const ring: number[][] = []
    let len = 0
    for (let i = 0; i < m; i++) {
      const a = path[Math.max(0, i - 1)]!, b = path[Math.min(m - 1, i + 1)]!, p = path[i]!
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]
      const l = Math.hypot(tx, ty, tz) || 1
      tx /= l; ty /= l; tz /= l
      if (i > 0) len += Math.hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1], p[2] - path[i - 1]![2])
      // side = t x ref
      const rf: P3 = Math.abs(ty) > 0.9 ? [1, 0, 0] : [0, 1, 0]
      let sx = ty * rf[2] - tz * rf[1], sy = tz * rf[0] - tx * rf[2], sz = tx * rf[1] - ty * rf[0]
      const sl = Math.hypot(sx, sy, sz) || 1
      sx /= sl; sy /= sl; sz /= sl
      const ux = sy * tz - sz * ty, uy = sz * tx - sx * tz, uz = sx * ty - sy * tx
      const R = typeof r === 'number' ? r : r(i / (m - 1))
      const row: number[] = []
      for (let k = 0; k <= n; k++) {
        const a2 = (k / n) * Math.PI * 2
        const ca = Math.cos(a2), sa = Math.sin(a2)
        const nx = sx * ca + ux * sa, ny = sy * ca + uy * sa, nz = sz * ca + uz * sa
        row.push(this.v(p[0] + nx * R, p[1] + ny * R, p[2] + nz * R, nx, ny, nz, (k / n) * 0.5, len))
      }
      ring.push(row)
    }
    for (let i = 0; i + 1 < m; i++) for (let k = 0; k < n; k++) this.quad(ring[i]![k]!, ring[i]![k + 1]!, ring[i + 1]![k + 1]!, ring[i + 1]![k]!)
    return this
  }

  /** Beam with an upright rectangular section (half width w, height h above the path) along points. */
  beam(path: readonly P3[], w: number, h: number, h0 = 0): this {
    const m = path.length
    let len = 0
    const rows: number[][] = []
    for (let i = 0; i < m; i++) {
      const a = path[Math.max(0, i - 1)]!, b = path[Math.min(m - 1, i + 1)]!, p = path[i]!
      const dx = b[0] - a[0], dz = b[2] - a[2]
      const l = Math.hypot(dx, dz) || 1
      const sx = -dz / l, sz = dx / l
      if (i > 0) len += Math.hypot(p[0] - path[i - 1]![0], p[1] - path[i - 1]![1], p[2] - path[i - 1]![2])
      const c = Math.min(0.05, w * 0.35, h * 0.3)
      const P = (k: number, y: number, nk: number, ny: number, u: number): number => this.v(p[0] + sx * k, p[1] + y, p[2] + sz * k, sx * nk, ny, sz * nk, u, len)
      rows.push([
        P(-w, h0, -1, 0, 0), P(-w, h - c, -1, 0, h),
        P(-w + c, h, 0, 1, h), P(w - c, h, 0, 1, h + 2 * w),
        P(w, h - c, 1, 0, h), P(w, h0, 1, 0, 0),
        P(w, h0, 0, -1, 0), P(-w, h0, 0, -1, 2 * w),
      ])
    }
    for (let i = 0; i + 1 < m; i++) for (let k = 0; k < 7; k++) {
      if (k === 5) continue
      this.quad(rows[i]![k]!, rows[i + 1]![k]!, rows[i + 1]![k + 1]!, rows[i]![k + 1]!)
    }
    // ends
    for (const i of [0, m - 1]) {
      const p = path[i]!, q = path[i === 0 ? 1 : m - 2]!
      const dx = p[0] - q[0], dz = p[2] - q[2]
      const l = Math.hypot(dx, dz) || 1
      const e = i === 0 ? 1 : -1
      const sx = (dz / l) * e, sz = (-dx / l) * e // same side as the row direction
      const A = this.v(p[0] - sx * -w, p[1] + h0, p[2] - sz * -w, dx / l, 0, dz / l, 0, 0)
      const B = this.v(p[0] - sx * -w, p[1] + h, p[2] - sz * -w, dx / l, 0, dz / l, 0, h)
      const C = this.v(p[0] - sx * w, p[1] + h, p[2] - sz * w, dx / l, 0, dz / l, 2 * w, h)
      const D = this.v(p[0] - sx * w, p[1] + h0, p[2] - sz * w, dx / l, 0, dz / l, 2 * w, 0)
      this.quad(A, B, C, D)
    }
    return this
  }

  /** Surface from a function on a grid, with normals from finite differences, turned to the side of `face`. */
  grid(nu: number, nv: number, f: (u: number, v: number) => P3, uvf: (u: number, v: number) => [number, number], face: P3, shade?: (u: number, v: number) => number): this {
    const e = 1e-3
    const rows: number[][] = []
    for (let j = 0; j <= nv; j++) {
      const row: number[] = []
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv
        const p = f(u, v)
        const a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e))
        const ax = a[0] - b[0], ay = a[1] - b[1], az = a[2] - b[2], bx = c[0] - d[0], by = c[1] - d[1], bz = c[2] - d[2]
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
        const l = (Math.hypot(nx, ny, nz) || 1) * (nx * face[0] + ny * face[1] + nz * face[2] < 0 ? -1 : 1)
        nx /= l; ny /= l; nz /= l
        const [U, V] = uvf(u, v)
        row.push(this.v(p[0], p[1], p[2], nx, ny, nz, U, V, shade ? shade(u, v) : 1))
      }
      rows.push(row)
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const A = rows[j]![i]!, B = rows[j]![i + 1]!, C = rows[j + 1]![i + 1]!, D = rows[j + 1]![i]!
      this.quad(A, B, C, D)
    }
    return this
  }

  /** Flat polygon (fan) with one normal. */
  poly(pts: readonly P3[], n: P3, uvo: (p: P3) => [number, number]): this {
    const id = pts.map(p => this.v(p[0], p[1], p[2], n[0], n[1], n[2], ...uvo(p)))
    for (let i = 1; i + 1 < id.length; i++) this.tri(id[0]!, id[i]!, id[i + 1]!)
    return this
  }

  get empty(): boolean {
    return this.n === 0
  }
  get tris(): number {
    return this.idx.length / 3
  }

  geometry(): THREE.BufferGeometry {
    // every triangle faces the way its normals point, so the builders do not need to care about winding
    const { pos: P, nor: M, idx: T } = this
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i]! * 3, b = T[i + 1]! * 3, c = T[i + 2]! * 3
      const ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!
      const vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!
      const d = (uy * vz - uz * vy) * (M[a]! + M[b]! + M[c]!) + (uz * vx - ux * vz) * (M[a + 1]! + M[b + 1]! + M[c + 1]!) + (ux * vy - uy * vx) * (M[a + 2]! + M[b + 2]! + M[c + 2]!)
      if (d < 0) {
        const t = T[i + 1]!
        T[i + 1] = T[i + 2]!
        T[i + 2] = t
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uvs), 2))
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.col), 3))
    g.setAttribute('lay', new THREE.BufferAttribute(new Float32Array(this.lay), 1))
    if (this.swy.some(x => x !== 0)) g.setAttribute('swy', new THREE.BufferAttribute(new Float32Array(this.swy), 2))
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1))
    g.computeBoundingSphere()
    return g
  }
}
