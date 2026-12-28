// The special bodies of the supers: fire birds, rolling ring walls, flat plates (danger ring, storm spiral, cut, lava, sun, frost),
// the volcano and the sea goddess. One instanced draw each. All models are made in code. Every mesh draws one hidden copy at load.
import * as THREE from 'three/webgpu'
import { at4, Inst, local, nz, nzv, premul, toCam, toCamLen, uSun, uTime, type Nd, tsl } from './gpu'
import type { Pal, RGB } from './palette'

const { abs, atan, attribute, cos, cross, Discard, dot, Fn, float, fract, If, length, max, min, mix, normalize, positionWorld, pow, saturate, select, sin, smoothstep, step, uv, varying, vec2, vec3, vec4 } = tsl

const hard = (e: number | Nd, x: Nd, w = 0.02): Nd => smoothstep(float(e).sub(w), float(e).add(w), x)
const put = (i: Inst, v: number[]): void => {
  const k = i.slot()
  if (k >= 0) i.a.set(v, k)
}

// --- mesh builder -------------------------------------------------------------------------------------------------
class Build {
  p: number[] = []
  k: number[] = []
  idx: number[] = []
  /** a skin around rings of points: centre, two half sizes; tag(ring 0..1) goes to the 'bk' attribute */
  loft(rings: [number, number, number, number, number][], sides: number, tag: (u: number, a: number) => [number, number, number, number], axis: 'y' | 'z' = 'y'): void {
    const base = this.p.length / 3, n = rings.length
    rings.forEach(([x, y, z, a, b], j) => {
      for (let i = 0; i <= sides; i++) {
        const q = (i / sides) * 6.28318, c = Math.cos(q) * a, s = Math.sin(q) * b
        if (axis === 'y') this.p.push(x + c, y, z + s)
        else this.p.push(x + c, y + s, z)
        this.k.push(...tag(j / (n - 1), i / sides))
        if (j < n - 1 && i < sides) {
          const o = base + j * (sides + 1) + i
          this.idx.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2)
        }
      }
    })
  }
  /** a skin along a line of points, round, with a radius per point */
  tube(pts: [number, number, number][], rad: (u: number) => number, sides: number, flat: number, tag: (u: number, a: number) => [number, number, number, number]): void {
    const c = new THREE.CatmullRomCurve3(pts.map(q => new THREE.Vector3(...q))), n = 14, base = this.p.length / 3
    const T = new THREE.Vector3(), A = new THREE.Vector3(0, 0, 1), B = new THREE.Vector3(), O = new THREE.Vector3()
    for (let j = 0; j <= n; j++) {
      const u = j / n, r = rad(u)
      c.getPoint(u, O)
      c.getTangent(u, T)
      A.addScaledVector(T, -A.dot(T)).normalize()
      B.crossVectors(T, A)
      for (let i = 0; i <= sides; i++) {
        const q = (i / sides) * 6.28318, s = Math.sin(q) * r, e = Math.cos(q) * r * flat
        this.p.push(O.x + A.x * e + B.x * s, O.y + A.y * e + B.y * s, O.z + A.z * e + B.z * s)
        this.k.push(...tag(u, i / sides))
        if (j < n && i < sides) {
          const o = base + j * (sides + 1) + i
          this.idx.push(o, o + sides + 1, o + 1, o + 1, o + sides + 1, o + sides + 2)
        }
      }
    }
  }
  /** a feather: a creased leaf from a root along a direction in the x-z plane */
  feather(x: number, y: number, z: number, ang: number, len: number, wide: number, droop: number, part: number, side: number, heat: number): void {
    const base = this.p.length / 3, N = 6, dx = Math.cos(ang) * side, dz = Math.sin(ang), sx = -dz * side, sz = Math.abs(dx)
    for (let j = 0; j <= N; j++) {
      const u = j / N, w = wide * Math.max(0, Math.sin(Math.min(1, u * 0.9 + 0.1) * 3.1415)) ** 0.7 * (0.55 + 0.6 * u)
      const cx = x + dx * u * len, cz = z + dz * u * len, cy = y - droop * u * u
      for (const s of [-1, 0, 1]) {
        this.p.push(cx + sx * s * w, cy + (s === 0 ? 0.028 : 0), cz + sz * s * w)
        this.k.push(part, u, heat, s)
      }
      if (j < N) for (const s of [0, 1]) {
        const o = base + j * 3 + s
        this.idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4)
      }
    }
  }
  geo(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('bk', new THREE.Float32BufferAttribute(this.k, 4))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    return g
  }
}

// --- the fire bird ------------------------------------------------------------------------------------------------
/** Local space: +x right, +y up, -z forward. Half a wing span is about 2.7. bk: part (0 body, 1 wing, 2 tail, 3 eye), along 0..1, heat, side. */
function birdGeo(): THREE.BufferGeometry {
  const b = new Build()
  const body = (h: number) => (): [number, number, number, number] => [0, 0, h, 0]
  // chest, belly, neck, head: one skin
  b.loft([[0, 0.02, 0.75, 0.02, 0.02], [0, 0.02, 0.55, 0.13, 0.1], [0, 0, 0.2, 0.25, 0.22], [0, 0, -0.18, 0.3, 0.29], [0, 0.06, -0.48, 0.21, 0.24], [0, 0.2, -0.72, 0.12, 0.14], [0, 0.34, -0.9, 0.11, 0.12], [0, 0.42, -1.05, 0.13, 0.13], [0, 0.41, -1.2, 0.08, 0.08], [0, 0.36, -1.3, 0.045, 0.05], [0, 0.29, -1.46, 0.004, 0.004]], 10, u => [0, 0, 0.95 - Math.abs(u - 0.4) * 0.4, 0], 'z')
  for (const s of [-1, 1]) {
    b.loft([[s * 0.1, 0.46, -1.02, 0.001, 0.001], [s * 0.115, 0.46, -1.08, 0.03, 0.028], [s * 0.1, 0.46, -1.14, 0.001, 0.001]], 5, () => [3, 0, 1.4, 0], 'z')
    // the arm of the wing
    b.loft([[s * 0.16, 0.12, -0.12, 0.05, 0.1], [s * 0.2, 0.12, -0.2, 0.06, 0.08]], 5, body(0.9), 'z')
    b.tube([[s * 0.12, 0.1, -0.1], [s * 0.6, 0.12, -0.34], [s * 1.05, 0.11, -0.42], [s * 1.35, 0.1, -0.3]], u => 0.085 * (1 - u * 0.6), 6, 1, u => [1, u * 0.2, 0.95, 0])
    // long hand feathers, a fan
    for (let k = 0; k < 9; k++) {
      const q = k / 8
      b.feather(s * (1.32 - q * 0.34), 0.1 - k * 0.006, -0.33 + q * 0.05, 0.02 + q * 1.28, 1.42 - q * 0.42, 0.15, 0.05, 1, s, 0.42 + q * 0.1)
    }
    for (let k = 0; k < 7; k++) {
      const q = k / 6
      b.feather(s * (0.98 - q * 0.8), 0.07 - k * 0.004, -0.3 + q * 0.18, 1.34 + q * 0.2, 0.95 - q * 0.16, 0.15, 0.04, 1, s, 0.5)
    }
    // short cover feathers, hotter
    for (let k = 0; k < 9; k++) {
      const q = k / 8
      b.feather(s * (1.3 - q * 1.08), 0.135, -0.36 + q * 0.14, 0.35 + q * 1.05, 0.62 - q * 0.14, 0.12, 0.02, 1, s, 0.78)
    }
  }
  for (let k = -3; k <= 3; k++) b.feather(k * 0.035, 0.03 - Math.abs(k) * 0.012, 0.55, 1.5708 - k * 0.15, k === 0 ? 2.5 : 2.2 - Math.abs(k) * 0.38, 0.12, 0.1, 2, 1, 0.55)
  for (let k = -1; k <= 1; k++) b.tube([[k * 0.03, 0.52, -1.02], [k * 0.07, 0.74, -0.92], [k * 0.1, 0.82, -0.68], [k * 0.12, 0.76, -0.46]], u => 0.035 * Math.sin((u * 0.85 + 0.15) * 3.1416), 5, 0.5, u => [0, u, 0.75, 0])
  return b.geo()
}
function birdMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  const P = at4('gP'), F = at4('gF'), X = at4('gX'), Q = at4('gQ'), A = at4('gA'), B = at4('gB'), C = at4('gC')
  // gP pos, scale | gF forward, seed | gX right, erode | gQ beat, lift, fold, flap size | colours
  const K = attribute('bk', 'vec4') as Nd
  const n0 = attribute('normal', 'vec3') as Nd
  const wing = step(0.5, K.x).mul(step(K.x, 1.5)), tail = step(1.5, K.x).mul(step(K.x, 2.5))
  const f = F.xyz, r = X.xyz
  const u3 = cross(r, f)
  const vn = varying(r.mul(n0.x).add(u3.mul(n0.y)).sub(f.mul(n0.z)) as never) as Nd
  m.positionNode = Fn(() => {
    const p = local
    const s = select(p.x.lessThan(0), -1, 1), d = abs(p.x)
    // the wing turns at the shoulder and bends more to the tip, a little later
    const bend = sin(Q.x.sub(d.mul(0.75))).mul(Q.w).mul(d.mul(0.22).add(0.35)).add(Q.y)
    const c = cos(bend), n = sin(bend)
    const fold = Q.z.mul(smoothstep(0.1, 1.2, d))
    const cf = cos(fold), sf = sin(fold)
    const wx = s.mul(d.mul(cf).sub(p.z.mul(sf).mul(0.25))).mul(mix(1, c, wing))
    const wz = p.z.add(d.mul(sf))
    const wy = p.y.add(d.mul(n))
    const tw = K.y.mul(K.y)
    const q = mix(p, vec3(wx, wy, wz), wing).add(vec3(sin(uTime.mul(6).sub(K.y.mul(4)).add(p.x.mul(9))).mul(0.16), sin(uTime.mul(7).sub(K.y.mul(5))).mul(0.2), 0).mul(tw).mul(tail))
    const flick = nzv(vec2(p.x.mul(0.21).add(F.w), p.z.mul(0.2).sub(uTime.mul(0.8)))).r.sub(0.5).mul(K.y).mul(0.22)
    return P.xyz.add(r.mul(q.x).add(u3.mul(q.y.add(flick))).sub(f.mul(q.z)).mul(P.w))
  })() as never
  m.colorNode = Fn(() => {
    const wv = local
    const n = nz(vec2(wv.x.mul(0.26).add(F.w), wv.z.mul(0.24).sub(uTime.mul(0.75)))).r
    const n2 = nz(vec2(wv.x.mul(0.6).add(F.w.mul(3)), wv.z.mul(0.55).sub(uTime.mul(1.2)))).g
    const e = n.mul(0.6).add(n2.mul(0.4))
    const feather = step(0.5, K.x).mul(step(K.x, 2.5))
    // burning tips and edges
    const cut = K.y.sub(0.55).mul(0.95).add(abs(K.w).sub(0.7).mul(0.35)).mul(feather).add(X.w.mul(1.1).sub(0.02))
    If(e.lessThan(cut), () => {
      Discard()
    })
    const face = abs(dot(normalize(vn), toCam(positionWorld)))
    const h = K.z.add(n.sub(0.5).mul(0.75)).sub(K.y.mul(0.42).mul(feather)).add(face.sub(0.5).mul(0.3)).sub(X.w.mul(0.4))
    const deep = C.xyz.mul(vec3(0.55, 0.28, 0.25))
    let c: Nd = mix(deep, C.xyz, hard(0.12, h))
    c = mix(c, B.xyz, hard(0.34, h))
    c = mix(c, A.xyz, hard(0.62, h))
    // a bright quill line
    c = mix(c, A.xyz, smoothstep(0.2, 0.06, abs(K.w)).mul(feather).mul(step(K.y, 0.8)).mul(0.75))
    c = mix(c, vec3(2.2, 2.1, 1.8), step(2.5, K.x))
    c = mix(c, deep, step(e, cut.add(0.045)).mul(feather))
    return vec4(c, 1)
  })() as never
  return m
}
export class Birds {
  readonly inst = new Inst(birdGeo(), ['gP', 'gF', 'gX', 'gQ', 'gA', 'gB', 'gC'], 16, birdMat(), 0)
  /** f: forward, r: right (unit, at a right angle to f). lift: wing angle, fold: swept back 0..1, erode 0..1 burns it away. */
  now(x: number, y: number, z: number, scale: number, f: THREE.Vector3, r: THREE.Vector3, beat: number, lift: number, fold: number, flap: number, erode: number, pal: Pal, seed: number): void {
    put(this.inst, [x, y, z, scale, f.x, f.y, f.z, seed, r.x, r.y, r.z, erode, beat, lift, fold, flap, ...pal.core, 0, ...pal.mid, 0, ...pal.edge, 0])
  }
}

// --- ring walls: rolling dust, running fire, frost ----------------------------------------------------------------
export const WALL = { CLOUD: 0, FIRE: 1, ICE: 2 } as const
function wallMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const P = at4('wP'), Q = at4('wQ'), S = at4('wS'), A = at4('wA'), B = at4('wB'), C = at4('wC')
  // wP foot, radius | wQ height, lean, seed, alpha | wS age, kind, repeats, spin | colours
  const u = uv() as Nd
  const y = u.y
  const an = u.x.mul(6.28318)
  const out = vec3(cos(an), 0, sin(an))
  const au = u.x.mul(S.z)
  m.positionNode = Fn(() => {
    const n = nzv(vec2(au.mul(0.5).add(Q.z), uTime.mul(0.18).add(Q.z))).r
    const n2 = nzv(vec2(au.mul(0.5).add(Q.z).add(uTime.mul(S.w)), y.mul(0.2).sub(uTime.mul(0.3)))).r
    const h = Q.x.mul(n.mul(1.1).add(0.45))
    // the wall rolls: belly out, top curls over
    const belly = sin(y.mul(2.6)).mul(0.42).add(n2.sub(0.5).mul(0.5).mul(y.add(0.15))).mul(h)
    const r = P.w.add(belly).add(y.mul(y).mul(Q.y).mul(h))
    return P.xyz.add(out.mul(max(r, 0.05))).add(vec3(0, y.mul(h).sub(0.08), 0))
  })() as never
  m.colorNode = Fn(() => {
    const N = normalize(out.add(vec3(0, y.mul(1.3).sub(0.2), 0)))
    const V = toCam(positionWorld)
    // ranges, not ==: a value from the vertices is never exact
    const isCloud = step(S.y, 0.5), isFire = step(0.5, S.y).mul(step(S.y, 1.5))
    const spin = au.add(uTime.mul(S.w)).add(Q.z)
    const n = nz(vec2(spin.mul(0.5), y.mul(0.2).sub(uTime.mul(mix(0.13, 0.42, isFire))))).r
    const n2 = nz(vec2(spin, y.mul(0.34).add(0.3).sub(uTime.mul(mix(0.2, 0.62, isFire))))).r
    const e = n.mul(0.62).add(n2.mul(0.38))
    const body = float(1.06).sub(pow(y, 1.25).mul(0.86)).sub(S.x.mul(0.86))
    // stretch the middle of the noise, so the tongues have clear shapes
    const d = e.sub(0.5).mul(1.6).add(0.5).add(body).sub(1)
    const cloudA = smoothstep(0, 0.2, d).mul(0.82)
    const hardA = hard(0.02, d, 0.025)
    // from inside the ring the far side is seen from behind: light it the same way
    const lit = dot(N.mul(select(dot(N, V).lessThan(0), -1, 1)), uSun).mul(0.42).add(0.42).add(e.sub(0.5).mul(1.1)).add(y.mul(0.25))
    let cc: Nd = mix(C.xyz, B.xyz, smoothstep(0.28, 0.46, lit))
    cc = mix(cc, A.xyz, smoothstep(0.55, 0.78, lit))
    const heat = d.mul(1.7).add(float(1).sub(y).mul(0.32)).sub(S.x.mul(0.35))
    let fc: Nd = mix(C.xyz.mul(vec3(0.5, 0.26, 0.26)), C.xyz, hard(0.16, heat))
    fc = mix(fc, B.xyz, hard(0.4, heat))
    fc = mix(fc, A.xyz, hard(0.72, heat, 0.03))
    let ic: Nd = mix(C.xyz, B.xyz, hard(0.42, lit, 0.03))
    ic = mix(ic, A.xyz, max(hard(0.66, lit, 0.03), smoothstep(0.12, 0.05, d)))
    const c = select(isCloud.greaterThan(0.5), cc, select(isFire.greaterThan(0.5), fc, ic))
    const near = smoothstep(1.2, 5, toCamLen(positionWorld))
    const a = mix(hardA, cloudA, isCloud).mul(Q.w).mul(near).mul(smoothstep(0, 0.04, y).mul(0.6).add(0.4))
    If(a.lessThan(0.01), () => {
      Discard()
    })
    return vec4(c.mul(a), a.mul(mix(1, 0.86, isFire)))
  })() as never
  return m
}
export class Walls {
  readonly inst = new Inst(new THREE.CylinderGeometry(1, 1, 1, 72, 8, true), ['wP', 'wQ', 'wS', 'wA', 'wB', 'wC'], 12, wallMat(), 2)
  /** age 0..1 tears it. repeats: noise tiles around, made even so the seam closes. lean: how far the top falls outward (negative: inward). */
  /** set by the hub: no floor at this place */
  bare: (x: number, y: number, z: number) => boolean = () => false
  now(kind: number, x: number, y: number, z: number, r: number, h: number, pal: Pal, seed: number, age: number, alpha = 1, lean = 0.35, repeats = 4, spin = 0): void {
    if (this.bare(x, y, z)) return
    put(this.inst, [x, y, z, r, h, lean, seed, alpha, age, kind, Math.max(2, Math.round(repeats / 2) * 2), spin, ...pal.core, 0, ...pal.mid, 0, ...pal.edge, 0])
  }
}

// --- plates -------------------------------------------------------------------------------------------------------
export const PLATE = { ZONE: 0, SPIRAL: 1, CUT: 2, LAVA: 3, SUN: 4, FROST: 5 } as const
function plateMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
  premul(m)
  const P = at4('pP'), Q = at4('pQ'), N = at4('pN'), A = at4('pA'), B = at4('pB')
  // pP pos, radius | pQ kind, age, seed, alpha | pN normal, width/length | pA light, turn | pB dark, hole
  m.positionNode = Fn(() => {
    const up = N.xyz
    const s0 = normalize(cross(up, select(abs(up.z).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 0, 1))))
    const t0 = cross(s0, up)
    const c = cos(A.w), s = sin(A.w)
    const lx = local.x.mul(2), ly = local.y.mul(2).mul(N.w)
    return P.xyz.add(s0.mul(lx.mul(c).sub(ly.mul(s))).add(t0.mul(lx.mul(s).add(ly.mul(c)))).mul(P.w))
  })() as never
  m.colorNode = Fn(() => {
    const q = (uv() as Nd).sub(0.5).mul(2)
    const r = length(q)
    const an = atan(q.y, q.x).div(6.28318)
    const k = Q.x, age = Q.y, seed = Q.z
    const rad = P.w
    // ZONE: a clean ring at the true radius, dashes that turn, a thin glow to the inside
    const px = float(1).sub(r).mul(rad) // metres from the rim
    const ring = smoothstep(0.16, 0.12, abs(px.sub(0.16)))
    const dash = smoothstep(0.1, 0.07, abs(px.sub(0.5))).mul(step(0.42, fract(an.mul(36).add(uTime.mul(0.7)))))
    const fill = smoothstep(rad.mul(0.42).add(0.4), 0, px).mul(step(0, px)).mul(0.24)
    const zoneA = ring.mul(0.95).add(dash.mul(0.8)).add(fill).mul(step(0, px))
    // SPIRAL: arms of cloud or water that run to the hole
    const lr = pow(max(r, 0.001), 0.55)
    const su = an.mul(3).add(lr.mul(2.1)).sub(uTime.mul(0.42))
    const n1 = nz(vec2(su, lr.mul(1.5).add(uTime.mul(0.16)).add(seed))).r
    const n2 = nz(vec2(su.mul(2).add(0.3), lr.mul(3.2).add(uTime.mul(0.3)).add(seed))).b
    const arms = n1.mul(0.7).add(n2.mul(0.42))
    const holeE = smoothstep(B.w.sub(0.02), B.w.add(0.1), r)
    const spA = max(hard(0.5, arms, 0.05).mul(0.92), hard(0.36, arms, 0.05).mul(0.55)).mul(smoothstep(1, 0.72, r.add(n1.sub(0.5).mul(0.3)))).mul(holeE)
    const eyeRim = smoothstep(0.1, 0.02, abs(r.sub(B.w.add(0.04)))).mul(step(0.02, B.w))
    const spC = mix(B.xyz, A.xyz, max(hard(0.62, arms, 0.04), eyeRim))
    // CUT: a thin scar, white first, then hot, then dark
    const cx = float(1).sub(pow(abs(q.x), 3))
    const cn = nz(vec2(q.x.mul(rad).mul(0.11).add(seed), seed)).r.sub(0.5)
    const cy = abs(q.y.add(cn.mul(0.5)))
    const cw = cx.mul(cn.mul(0.8).add(0.62))
    const cutE = hard(0, cw.sub(cy), 0.06)
    const cutHot = hard(0, cw.mul(float(0.72).sub(age.mul(0.7))).sub(cy), 0.08)
    const cutHalo = smoothstep(1, 0, cy).mul(cx).mul(0.35).mul(float(1).sub(age))
    const cutC = mix(vec3(0.02, 0.016, 0.022), mix(B.xyz, A.xyz, float(1).sub(age.mul(1.6))), cutHot)
    const cutA = max(cutE.mul(0.9), cutHalo).mul(smoothstep(1, 0.7, age))
    // LAVA: plates of crust, bright seams that cool down from the rim
    const lp = q.mul(rad).mul(0.17).add(seed)
    const lw = nz(lp.mul(0.7).add(uTime.mul(0.012))).r.sub(0.5).mul(0.2)
    const vein = nz(lp.add(lw)).a
    const cell = nz(lp.mul(0.8).add(lw).add(0.31)).g
    const cool = age.mul(1.15).add(r.mul(0.42)).add(cell.sub(0.5).mul(0.4))
    const open = float(0.34).sub(cool.mul(0.3))
    const seam = smoothstep(open, open.mul(0.55).sub(0.02), vein)
    const pool = hard(0.52, cell.sub(cool.mul(0.85)).add(0.3), 0.03)
    const hot = max(seam, pool)
    const lavaC = mix(vec3(0.045, 0.026, 0.03).add(B.xyz.mul(0.06).mul(float(1).sub(age))), mix(B.xyz, A.xyz, hard(0.62, cell.sub(cool.mul(0.7)).add(seam.mul(0.35)).add(0.12), 0.05)), hot)
    const rough = nz(vec2(an.mul(3), seed)).r.sub(0.5).mul(0.42)
    const lavaA = hard(0, float(0.84).sub(r).add(rough), 0.03).mul(smoothstep(1, 0.72, age))
    // SUN: a disc of light with rays and rings
    const rays = pow(abs(cos(an.mul(6.28318 * 6).add(uTime.mul(0.9)))), 14).mul(smoothstep(1, 0.36, r))
    const rays2 = pow(abs(cos(an.mul(6.28318 * 9).sub(uTime.mul(0.6)))), 20).mul(smoothstep(0.8, 0.36, r))
    const sr = max(smoothstep(0.035, 0.02, abs(r.sub(0.44))), smoothstep(0.022, 0.012, abs(r.sub(0.56))).mul(step(0.35, fract(an.mul(24).sub(uTime.mul(0.4))))))
    const sunA = max(max(rays, rays2), sr).mul(step(0.3, r)).add(smoothstep(0.5, 0, abs(r.sub(0.4))).mul(0.16))
    const sunC = mix(B.xyz, A.xyz, max(sr, smoothstep(0.7, 0.3, r)))
    // FROST: a pale sheet with feathers of ice, sharp front
    const fp = q.mul(rad).mul(0.12).add(seed)
    const fr = nz(fp).r, fv = nz(fp.mul(1.35).add(0.2)).a, fs = nz(fp.mul(3.1)).g
    const front = float(1).sub(r).add(fr.sub(0.5).mul(0.16))
    const frA = hard(0.02, front, 0.02).mul(mix(0.55, 0.93, hard(0.45, fr.add(front.mul(0.25)), 0.08))).mul(smoothstep(1, 0.6, age.add(fs.sub(0.5).mul(0.3))))
    const frC = mix(B.xyz, A.xyz, max(max(smoothstep(0.1, 0.03, fv), hard(0.52, fr, 0.03).mul(0.75)), smoothstep(0.1, 0.03, front)))
    const a0 = select(k.lessThan(0.5), zoneA, select(k.lessThan(1.5), spA, select(k.lessThan(2.5), cutA, select(k.lessThan(3.5), lavaA, select(k.lessThan(4.5), sunA, frA)))))
    const c = select(k.lessThan(0.5), mix(B.xyz, A.xyz, max(ring, dash)), select(k.lessThan(1.5), spC, select(k.lessThan(2.5), cutC, select(k.lessThan(3.5), lavaC, select(k.lessThan(4.5), sunC, frC)))))
    const a = saturate(a0).mul(Q.w)
    If(a.lessThan(0.01), () => {
      Discard()
    })
    // ring and sun add light, the rest covers
    const cover = select(k.lessThan(0.5), 0.55, select(abs(k.sub(4)).lessThan(0.5), 0.1, 1))
    return vec4(c.mul(a), a.mul(cover))
  })() as never
  return m
}
export class Plates {
  readonly inst = new Inst(new THREE.PlaneGeometry(1, 1), ['pP', 'pQ', 'pN', 'pA', 'pB'], 128, plateMat(), 1)
  /** set by the hub: no floor at this place */
  bare: (x: number, y: number, z: number) => boolean = () => false
  now(kind: number, x: number, y: number, z: number, r: number, a: RGB, b: RGB, age: number, seed: number, alpha = 1, rot = 0, aspect = 1, hole = 0, nx = 0, ny = 1, nz0 = 0): void {
    // a ring that shows the size and a turning circle of wind may stand in the air. Lava, cracks and frost may not
    if (kind !== PLATE.ZONE && kind !== PLATE.SPIRAL && ny > 0.8 && this.bare(x, y, z)) return
    put(this.inst, [x, y, z, r, kind, age, seed, alpha, nx, ny, nz0, aspect, ...a, rot, ...b, hole])
  }
}

// --- the volcano --------------------------------------------------------------------------------------------------
/** Foot radius 1, height 1, open crater. uv: around, up the slope. The instance colour holds heat, age, seed. */
export function volcanoGeo(): THREE.BufferGeometry {
  const A = 44, prof: [number, number][] = [[1, -0.12], [0.86, 0.05], [0.72, 0.22], [0.6, 0.42], [0.5, 0.62], [0.42, 0.82], [0.36, 0.97], [0.31, 1], [0.24, 0.86], [0.16, 0.74], [0.001, 0.72]]
  const pos: number[] = [], u: number[] = [], idx: number[] = []
  prof.forEach(([r, y], j) => {
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * 6.28318
      // ridges that run down, broken by steps
      const w = Math.sin(a * 7 + 1.3) * 0.055 + Math.sin(a * 11 + j * 0.4) * 0.05 + Math.sin(a * 17 + j * 1.7) * 0.03
      const k = r * (1 + w * (j < 8 ? 1.5 - y * 0.6 : 0.3))
      pos.push(Math.cos(a) * k, y + (j > 4 && j < 8 ? Math.sin(a * 5 + 0.7) * 0.06 + Math.sin(a * 9) * 0.03 : 0), Math.sin(a) * k)
      u.push(i / A, j / (prof.length - 1))
      if (j < prof.length - 1 && i < A) {
        const o = j * (A + 1) + i
        idx.push(o, o + A + 1, o + 1, o + 1, o + A + 1, o + A + 2)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
export function volcanoMat(): THREE.MeshStandardNodeMaterial {
  const { instanceColor, normalWorld } = tsl
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, flatShading: true, side: THREE.DoubleSide })
  const I = instanceColor as Nd, u = uv() as Nd, w = positionWorld as Nd
  const n = nz(vec2(w.x.add(w.z).mul(0.13), w.y.mul(0.24)))
  const rock = mix(vec3(0.12, 0.085, 0.09), vec3(0.3, 0.21, 0.19), smoothstep(0.35, 0.65, n.r)).mul(mix(0.8, 1.25, smoothstep(0.2, 0.8, (normalWorld as Nd).y)))
  // streams of lava run down in channels, the bowl is full of it
  const ch = nz(vec2(u.x.mul(3).add(I.z).add(n.g.sub(0.5).mul(0.06)), u.y.mul(0.22).add(uTime.mul(0.07)))).r
  const bowl = smoothstep(0.72, 0.8, u.y)
  const run = max(smoothstep(0.6, 0.66, ch.add(u.y.mul(0.08))), bowl).mul(smoothstep(0, 0.4, I.x))
  const fl = nz(vec2(u.x.mul(4), u.y.mul(1.1).add(uTime.mul(0.5)))).g
  m.colorNode = mix(rock, vec3(0.03, 0.01, 0.01), run) as never
  m.emissiveNode = mix(vec3(1.0, 0.12, 0.015), vec3(1.7, 0.82, 0.16), hard(0.45, fl.add(bowl.mul(0.18)), 0.05)).mul(run).mul(I.x) as never
  return m
}

// --- the sea goddess ----------------------------------------------------------------------------------------------
/** Feet at 0, about 3.4 high, looks to -z. bk: part (0 body, 1 hair, 2 gown, 3 light), along, softness, around. */
function goddessGeo(): THREE.BufferGeometry {
  const b = new Build()
  // gown of water that opens to the floor
  b.loft([[0, 0, 0.1, 1.5, 1.4], [0, 0.12, 0.08, 1.18, 1.1], [0, 0.4, 0.05, 0.86, 0.8], [0, 0.85, 0.02, 0.56, 0.52], [0, 1.25, 0, 0.37, 0.32], [0, 1.52, 0, 0.27, 0.22], [0, 1.68, 0, 0.215, 0.165]], 26, (u, a) => [2, u, (1 - u) ** 1.3, a])
  // waist to throat
  b.loft([[0, 1.62, 0, 0.22, 0.17], [0, 1.74, 0, 0.205, 0.155], [0, 1.9, -0.01, 0.25, 0.185], [0, 2.06, -0.03, 0.3, 0.215], [0, 2.2, -0.02, 0.32, 0.19], [0, 2.32, 0, 0.35, 0.15], [0, 2.4, 0.01, 0.24, 0.12], [0, 2.46, 0.01, 0.095, 0.09], [0, 2.6, 0, 0.082, 0.082]], 18, (u, a) => [0, u, 0, a])
  // head
  b.loft([[0, 2.54, -0.01, 0.03, 0.04], [0, 2.58, -0.025, 0.09, 0.1], [0, 2.66, -0.02, 0.135, 0.15], [0, 2.77, -0.01, 0.165, 0.18], [0, 2.88, 0, 0.165, 0.185], [0, 2.97, 0.01, 0.12, 0.14], [0, 3.01, 0.01, 0.01, 0.01]], 16, (u, a) => [0, u, 0, a])
  for (const s of [-1, 1]) {
    // arms open to the front, palms up
    b.tube([[s * 0.3, 2.29, 0], [s * 0.52, 2.12, -0.02], [s * 0.78, 2.02, -0.22], [s * 1.0, 2.2, -0.52], [s * 1.12, 2.36, -0.72]], u => 0.088 * (1 - u * 0.52), 9, 1, (u, a) => [0, u, 0.12 * u, a])
    for (let k = 0; k < 4; k++) b.tube([[s * 1.12, 2.36, -0.72], [s * (1.13 + k * 0.035), 2.4 + k * 0.015, -0.8], [s * (1.1 + k * 0.06), 2.47, -0.88 + k * 0.03]], u => 0.026 * (1 - u * 0.7), 5, 1, (u, a) => [0, u, 0.15, a])
    // sleeves of falling water
    b.tube([[s * 0.8, 2.02, -0.24], [s * 0.86, 1.76, -0.1], [s * 0.98, 1.4, 0.12], [s * 1.12, 1.0, 0.4]], u => 0.13 * Math.sin((u * 0.86 + 0.12) * 3.1416), 8, 0.3, (u, a) => [1, u, u, a])
    // eyes
    b.loft([[s * 0.06, 2.735, -0.175, 0.001, 0.001], [s * 0.062, 2.75, -0.185, 0.032, 0.012], [s * 0.064, 2.762, -0.175, 0.001, 0.001]], 6, () => [3, 0, 0, 0])
  }
  // hair: long locks that float
  for (let k = 0; k < 13; k++) {
    const q = (k / 12) * 2 - 1, a = q * 2.0, sx = Math.sin(a), cz = Math.cos(a)
    b.tube([[sx * 0.1, 2.98, cz * 0.08], [sx * 0.2, 2.82, cz * 0.2 + 0.02], [sx * 0.32, 2.4, cz * 0.26 + 0.16], [sx * 0.62, 1.9, 0.42 + cz * 0.16], [sx * 0.95 + (k % 2 ? 0.1 : -0.1), 1.45 + (k % 3) * 0.12, 0.75 + (k % 2) * 0.25], [sx * 1.25, 1.35 + (k % 3) * 0.2, 1.1 + (k % 2) * 0.3]], u => 0.115 * Math.max(0, Math.sin((u * 0.9 + 0.1) * 3.1415)) ** 0.8, 7, 0.5, (u, e) => [1, u, u * 1.2, e])
  }
  // crown: five points of ice light
  for (let k = -2; k <= 2; k++) b.tube([[k * 0.062, 2.93, -0.13 + Math.abs(k) * 0.025], [k * 0.075, 3.05, -0.14 + Math.abs(k) * 0.03], [k * 0.095, 3.36 - Math.abs(k) * 0.1, -0.12 + Math.abs(k) * 0.03]], u => 0.026 * (1 - u) + 0.001, 5, 1, () => [3, 0, 0, 0])
  return b.geo()
}
function goddessMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  m.depthWrite = true
  const P = at4('oP'), Q = at4('oQ'), A = at4('oA'), B = at4('oB'), C = at4('oC')
  // oP foot, scale | oQ facing x, facing z, rise 0..1, erode | colours
  const K = attribute('bk', 'vec4') as Nd, n0 = attribute('normal', 'vec3') as Nd
  const turn = (v: Nd): Nd => vec3(v.x.mul(Q.y.negate()).sub(v.z.mul(Q.x)), v.y, v.x.mul(Q.x).sub(v.z.mul(Q.y)))
  const vn = varying(turn(n0) as never) as Nd
  m.positionNode = Fn(() => {
    const p = local
    const w = K.z
    const sway = vec3(sin(uTime.mul(1.9).sub(K.y.mul(4)).add(p.x.mul(3))).mul(0.14), sin(uTime.mul(2.3).sub(K.y.mul(5)).add(p.z.mul(2))).mul(0.09), cos(uTime.mul(1.6).sub(K.y.mul(4)).add(p.x.mul(5))).mul(0.12)).mul(w)
    const swell = nzv(vec2(K.w.mul(2), p.y.mul(0.25).sub(uTime.mul(0.4)))).r.sub(0.5).mul(0.2).mul(step(1.5, K.x)).mul(step(K.x, 2.5)).mul(float(1).sub(K.y))
    const q = p.add(sway).add(n0.mul(swell)).add(vec3(0, sin(uTime.mul(1.2)).mul(0.03), 0))
    // she stands up out of the water
    const y = q.y.sub(float(1).sub(Q.z).mul(3.5))
    return P.xyz.add(turn(vec3(q.x, max(y, -0.05), q.z)).mul(P.w))
  })() as never
  m.colorNode = Fn(() => {
    const p = local
    const n1 = nz(vec2(K.w.mul(2).add(p.x.mul(0.1)), p.y.mul(0.34).add(uTime.mul(0.42)))).r
    const n2 = nz(vec2(K.w.mul(3).sub(0.2), p.y.mul(0.7).add(uTime.mul(0.8)))).b
    const cut = Q.w.mul(1.1).sub(0.02)
    const e = n1.mul(0.6).add(n2.mul(0.4))
    If(e.lessThan(cut), () => {
      Discard()
    })
    If(p.y.lessThan(float(1).sub(Q.z).mul(3.5).sub(0.05)), () => {
      Discard()
    })
    const N = normalize(vn), V = toCam(positionWorld)
    const f = saturate(abs(dot(N, V)))
    const light = saturate(dot(N, vec3(-0.5, 0.66, 0.55)).mul(0.5).add(0.5)).add(n1.sub(0.5).mul(0.5))
    let c: Nd = mix(C.xyz.mul(vec3(0.42, 0.52, 0.72)), C.xyz, hard(0.36, light, 0.03))
    c = mix(c, B.xyz, hard(0.66, light, 0.03))
    const foam = max(hard(0.66, n1.mul(0.55).add(n2.mul(0.5)), 0.02).mul(step(0.5, K.x)), hard(0.7, float(1).sub(f).add(n1.sub(0.5).mul(0.2)), 0.04))
    c = mix(c, A.xyz, foam)
    c = mix(c, vec3(1.9, 2.1, 2.2), step(2.5, K.x))
    const a = mix(0.8, 0.98, max(foam, float(1).sub(f))).mul(smoothstep(1.4, 4, toCamLen(positionWorld)))
    return vec4(c.mul(a), a)
  })() as never
  return m
}
export class Goddess {
  readonly inst = new Inst(goddessGeo(), ['oP', 'oQ', 'oA', 'oB', 'oC'], 2, goddessMat(), 1)
  now(x: number, y: number, z: number, scale: number, fx: number, fz: number, rise: number, erode: number, pal: Pal): void {
    put(this.inst, [x, y, z, scale, fx, fz, rise, erode, ...pal.core, 0, ...pal.mid, 0, ...pal.edge, 0])
  }
}
void min
