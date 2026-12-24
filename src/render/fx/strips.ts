// Long thin shapes that change every frame: punch and kick smears, trails, lightning. One draw for all.
import * as THREE from 'three/webgpu'
import { at4, nz, premul, toCam, uTime, type Nd, tsl } from './gpu'
import type { Pal } from './palette'

const { Discard, Fn, If, abs, cameraPosition, cross, float, fract, max, mix, normalize, positionWorld, pow, saturate, select, smoothstep, vec2, vec3, vec4 } = tsl

const SEG = 28
const STRIDE = 20
/** 0 crescent smear (x tail to head, y inside to outside). 1 trail. 2 trail with foam edges. */
export const STRIP = { SMEAR: 0, TRAIL: 1, FOAM: 2, FLAME: 3, WATER: 4, EARTH: 5, AIR: 6 } as const
/** 3 and up: a slash, a thick crescent that always shows its broad side. One look per element. */

type S = {
  on: boolean; t: number; life: number; style: number; seed: number; pal: Pal; add: number; alpha: number; rough: number
  n: number
  /** inner and outer points (smear), or centre points and half width (trail) */
  a: Float32Array; b: Float32Array
  /** seconds in which the head runs along the path (0 = all at once) */
  rev: number
}

function material(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const P = at4('sP'), Q = at4('sQ'), T = at4('sT'), A = at4('sA'), B = at4('sB')
  // sP: pos, across 0..1 | sQ: along, age, seed, style | sT: tangent, half width | sA: mid colour, add | sB: edge colour, alpha
  m.positionNode = Fn(() => {
    const side = normalize(cross(T.xyz, toCam(P.xyz)))
    return select(T.w.greaterThan(0.0001), P.xyz.add(side.mul(P.w.sub(0.5).mul(2).mul(T.w))), P.xyz)
  })() as never
  m.colorNode = Fn(() => {
    const x = Q.x, y = P.w, age = Q.y, style = Q.w
    const n = nz(vec2(x.mul(0.5).add(Q.z).sub(uTime.mul(0.9)), y.mul(0.55).add(Q.z.mul(3)))).r
    const f = nz(vec2(x.mul(0.22).add(Q.z.mul(2)).sub(uTime.mul(0.5)), y.mul(1.6))).b
    // smear: thick near the head, thin at the tail; the tail goes first
    const lx = saturate(x.sub(age.mul(0.9)).div(float(1.001).sub(age.mul(0.9))))
    const thick = pow(lx, 0.9).mul(smoothstep(1.0, 0.93, x)).mul(n.mul(0.9).add(0.45)).mul(float(1).sub(age.mul(0.55)))
    const e0 = thick.sub(float(1).sub(y))
    const cutLines = smoothstep(0.86, 0.95, f).mul(float(1).sub(y)).mul(0.6)
    const a0 = smoothstep(0, 0.03, e0.sub(cutLines))
    const hot0 = smoothstep(0.55, 0.7, y.add(lx.mul(0.22)).sub(float(1).sub(e0).mul(0.16)))
    // trail
    const c = float(1).sub(abs(y.sub(0.5).mul(2)))
    const tw = pow(saturate(x), 0.7).mul(float(1).sub(age))
    const e1 = c.sub(float(1).sub(tw)).add(n.sub(0.5).mul(0.7).mul(float(1).sub(x).add(0.25)))
    const a1 = smoothstep(0, 0.05, e1)
    const hot1 = smoothstep(0.42, 0.52, e1)
    const foam = smoothstep(0.2, 0.14, e1).max(smoothstep(0.8, 0.9, f))
    const isSmear = style.lessThan(0.5)
    const near = smoothstep(0.7, 2.2, (cameraPosition as Nd).sub(positionWorld).length())
    // slash: hard outer rim, torn inner side, colour bands between them
    const isSlash = style.greaterThan(2.5)
    const water = abs(style.sub(4)).lessThan(0.5), earth = abs(style.sub(5)).lessThan(0.5), air = style.greaterThan(5.5)
    const st = max(pow(lx, 0.75).mul(smoothstep(1.0, 0.9, x)).mul(float(1).sub(age.mul(0.45))), 0.001)
    const lick = nz(vec2(x.mul(0.8).add(Q.z).sub(uTime.mul(1.5)), y.mul(0.3).add(Q.z.mul(5)))).r
    const top = st.mul(0.42).add(st.mul(lick.sub(0.5)).mul(select(earth, 0.35, 0.16))).add(0.5)
    const low = float(0.5).sub(st.mul(0.44).mul(select(water, 0.8, lick.mul(1.5).add(0.25))))
    const q = y.sub(low).div(max(top.sub(low), 0.01))
    const thread = nz(vec2(x.mul(0.3).add(Q.z.mul(3)).sub(uTime.mul(0.6)), q.mul(0.55).add(Q.z))).b
    const tear = nz(vec2(x.mul(0.9).add(Q.z.mul(2)), y.mul(0.7).add(Q.z))).r
    const live = smoothstep(0, 0.03, tear.sub(smoothstep(0.3, 1, age).mul(0.85)).sub(0.08))
    const inside = smoothstep(0, 0.05, q).mul(smoothstep(1, 0.95, q))
    const lines = smoothstep(0.3, 0.38, fract(q.mul(3.2).add(lick.mul(0.9))))
    const a2 = inside.mul(live).mul(select(air, max(lines, smoothstep(0.86, 0.9, q)).mul(smoothstep(0.05, 0.4, q).mul(0.6).add(0.4)), select(water, 0.92, 1)))
    const qq = q.add(lick.sub(0.5).mul(0.5)).add(x.sub(0.75).mul(0.25)).sub(age.mul(0.3))
    const deep = B.xyz.mul(select(water, vec3(0.45, 0.6, 0.85), select(earth, vec3(0.6, 0.52, 0.55), vec3(0.6, 0.3, 0.3))))
    const white = A.xyz.mul(0.35).add(select(earth, 0.5, 0.95))
    let sc: Nd = mix(deep, B.xyz, smoothstep(0.17, 0.2, qq))
    sc = mix(sc, A.xyz, smoothstep(0.44, 0.47, qq))
    sc = mix(sc, white, select(water, max(smoothstep(0.84, 0.87, q), max(smoothstep(0.16, 0.12, q), smoothstep(0.76, 0.82, thread))), smoothstep(0.76, 0.79, qq)))
    const a = select(isSlash, a2, select(isSmear, a0, a1)).mul(B.w).mul(near)
    If(a.lessThan(0.01), () => {
      Discard()
    })
    const hot = select(isSmear, hot0, select(style.greaterThan(1.5), foam, hot1))
    const core = A.xyz.mul(0.45).add(0.75)
    const mid = mix(B.xyz, A.xyz, smoothstep(0.35, 0.45, select(isSmear, y.mul(0.8).add(lx.mul(0.2)), e1.add(0.2))))
    const col = select(isSlash, sc, mix(mid, core, hot))
    return vec4(col.mul(a), a.mul(float(1).sub(A.w)))
  })() as never
  return m
}

export class Strips {
  readonly mesh: THREE.Mesh
  private arr: Float32Array
  private buf: THREE.InterleavedBuffer
  private geo = new THREE.BufferGeometry()
  private pool: S[]
  private next = 0
  private w = 0

  constructor(readonly cap: number) {
    const verts = cap * (SEG + 1) * 2
    this.arr = new Float32Array(verts * STRIDE)
    this.buf = new THREE.InterleavedBuffer(this.arr, STRIDE)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    ;['sP', 'sQ', 'sT', 'sA', 'sB'].forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    this.geo.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0))
    const idx: number[] = []
    for (let s = 0; s < cap; s++) for (let k = 0; k < SEG; k++) {
      const o = (s * (SEG + 1) + k) * 2
      idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
    }
    this.geo.setIndex(idx)
    this.geo.setDrawRange(0, 6)
    for (let i = 0; i < verts; i++) this.arr[i * STRIDE + 1] = -500
    this.mesh = new THREE.Mesh(this.geo, material())
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.pool = Array.from({ length: cap }, () => ({ on: false, t: 0, life: 1, style: 0, seed: 0, pal: null as unknown as Pal, add: 0, alpha: 1, rough: 1, n: 0, a: new Float32Array((SEG + 1) * 3), b: new Float32Array((SEG + 1) * 3), rev: 0 }))
  }

  private take(style: number, pal: Pal, life: number, add: number, alpha: number): S {
    let s = this.pool.find(q => !q.on)
    if (!s) {
      s = this.pool[this.next]!
      this.next = (this.next + 1) % this.cap
    }
    s.on = true
    s.t = 0
    s.life = life
    s.style = style
    s.pal = pal
    s.add = add
    s.alpha = alpha
    s.seed = Math.random() * 7
    s.n = SEG + 1
    s.rev = 0
    return s
  }

  /** A swing: path(u, inner, outer) gives both rims for u = 0 (start of the swing) .. 1 (now). */
  smear(path: (u: number, inner: THREE.Vector3, outer: THREE.Vector3) => void, pal: Pal, life: number, add = 0.35, alpha = 0.95): void {
    const s = this.take(STRIP.SMEAR, pal, life, add, alpha)
    for (let k = 0; k <= SEG; k++) {
      path(k / SEG, VA, VB)
      VA.toArray(s.a, k * 3)
      VB.toArray(s.b, k * 3)
    }
  }

  /**
   * A thick crescent along a path. It follows the limb: the head runs from u = 0 to 1 in `rev` seconds, then the tail burns away.
   * mid: a point on the inner side, so the shader knows which rim is outside. view: camera direction.
   */
  slash(path: (u: number, out: THREE.Vector3) => void, mid: THREE.Vector3, view: THREE.Vector3, half: number, pal: Pal, style: number, life: number, rev: number, add = 0.1, alpha = 1): void {
    const s = this.take(style, pal, life, add, alpha)
    s.rev = rev
    for (let k = 0; k <= SEG; k++) {
      path(k / SEG, VA)
      VA.toArray(s.a, k * 3)
    }
    // which side of the line is outside, seen from the camera
    const m = (SEG >> 1) * 3
    VA.set(s.a[m + 3]! - s.a[m - 3]!, s.a[m + 4]! - s.a[m - 2]!, s.a[m + 5]! - s.a[m - 1]!)
    VA.cross(VB.copy(view).negate())
    VB.set(s.a[m]!, s.a[m + 1]!, s.a[m + 2]!).sub(mid)
    const sign = VA.dot(VB) < 0 ? -1 : 1
    for (let k = 0; k <= SEG; k++) {
      s.b[k * 3] = half
      s.b[k * 3 + 1] = sign
    }
  }

  /** A line of light through given points (x,y,z triples), tail first. It stays where it is and fades. */
  line(pts: ArrayLike<number>, count: number, width: number, pal: Pal, life: number, style: number = STRIP.TRAIL, add = 0.6, alpha = 1, tip = 0): void {
    if (count < 2) return
    const s = this.take(style, pal, life, add, alpha)
    for (let k = 0; k <= SEG; k++) {
      const f = (k / SEG) * (count - 1)
      const i = Math.min(count - 2, Math.floor(f)), u = f - i
      for (let c = 0; c < 3; c++) s.a[k * 3 + c] = pts[i * 3 + c]! * (1 - u) + pts[i * 3 + 3 + c]! * u
      // tip: this part of the line runs out to a point at its head
      const q = tip > 0 ? Math.max(0, (k / SEG - 1 + tip) / tip) : 0
      s.b[k * 3] = width * Math.sqrt(1 - q * q * 0.99)
      s.b[k * 3 + 1] = 1
    }
  }

  /** Same as line(), for this frame only. Call every frame while a thing moves. */
  lineNow(pts: ArrayLike<number>, count: number, width: number, pal: Pal, seed: number, style: number = STRIP.TRAIL, add = 0.6, alpha = 1, tip = 0): void {
    this.line(pts, count, width, pal, 0, style, add, alpha, tip)
    for (const s of this.pool) if (s.on && s.life === 0 && s.t === 0) {
      s.seed = seed
      s.t = -1
      s.life = -1
    }
  }

  update(dt: number): void {
    this.w = 0
    for (const s of this.pool) {
      if (!s.on) continue
      const once = s.life < 0
      if (!once) s.t += dt
      const u = once ? 0 : s.t / s.life
      if (u >= 1) {
        s.on = false
        continue
      }
      this.write(s, u)
      if (once) s.on = false
    }
    this.mesh.visible = this.w > 0
    if (this.w === 0) return
    this.geo.setDrawRange(0, this.w * SEG * 6)
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, this.w * (SEG + 1) * 2 * STRIDE)
    this.buf.needsUpdate = true
  }

  private write(s: S, u: number): void {
    const base = this.w++ * (SEG + 1) * 2
    const d = this.arr
    const smear = s.style === STRIP.SMEAR
    if (s.style >= STRIP.FLAME) return this.writeSlash(s, u, base)
    for (let k = 0; k <= SEG; k++) for (let v = 0; v < 2; v++) {
      const o = (base + k * 2 + v) * STRIDE
      const src = smear && v === 1 ? s.b : s.a
      d[o] = src[k * 3]!
      d[o + 1] = src[k * 3 + 1]!
      d[o + 2] = src[k * 3 + 2]!
      d[o + 3] = v
      d[o + 4] = k / SEG
      d[o + 5] = u
      d[o + 6] = s.seed
      d[o + 7] = s.style
      if (smear) d[o + 11] = 0
      else {
        const i0 = Math.max(0, k - 1) * 3, i1 = Math.min(SEG, k + 1) * 3
        d[o + 8] = s.a[i1]! - s.a[i0]!
        d[o + 9] = s.a[i1 + 1]! - s.a[i0 + 1]!
        d[o + 10] = s.a[i1 + 2]! - s.a[i0 + 2]! + 1e-5
        d[o + 11] = s.b[k * 3]!
      }
      d[o + 12] = s.pal.mid[0]
      d[o + 13] = s.pal.mid[1]
      d[o + 14] = s.pal.mid[2]
      d[o + 15] = s.add
      d[o + 16] = s.pal.edge[0]
      d[o + 17] = s.pal.edge[1]
      d[o + 18] = s.pal.edge[2]
      d[o + 19] = s.alpha
    }
  }

  private writeSlash(s: S, u: number, base: number): void {
    const d = this.arr
    const head = s.rev > 0 ? Math.max(0.08, Math.min(1, (s.t + 0.016) / s.rev)) : 1
    const sign = s.b[1]!
    for (let k = 0; k <= SEG; k++) {
      const f = (k / SEG) * head * SEG, i = Math.min(SEG - 1, Math.floor(f)), w = f - i
      const i0 = i * 3, i1 = i0 + 3
      for (let v = 0; v < 2; v++) {
        const o = (base + k * 2 + v) * STRIDE
        for (let c = 0; c < 3; c++) {
          d[o + c] = s.a[i0 + c]! * (1 - w) + s.a[i1 + c]! * w
          d[o + 8 + c] = (s.a[i1 + c]! - s.a[i0 + c]!) * sign + 1e-6
        }
        d[o + 3] = v
        d[o + 4] = k / SEG
        d[o + 5] = u
        d[o + 6] = s.seed
        d[o + 7] = s.style
        d[o + 11] = s.b[0]! * (0.45 + 0.55 * head)
        d[o + 12] = s.pal.mid[0]
        d[o + 13] = s.pal.mid[1]
        d[o + 14] = s.pal.mid[2]
        d[o + 15] = s.add
        d[o + 16] = s.pal.edge[0]
        d[o + 17] = s.pal.edge[1]
        d[o + 18] = s.pal.edge[2]
        d[o + 19] = s.alpha
      }
    }
  }
}
const VA = new THREE.Vector3()
const VB = new THREE.Vector3()
