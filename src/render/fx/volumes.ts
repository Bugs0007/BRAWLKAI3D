// Larger see-through shapes: wind and shield shells, tornado and aura funnels, beams, suns, water arms.
import { EYE, inEye } from './cards'
import * as THREE from 'three/webgpu'
import { at4, dirUv, Inst, local, nz, nzv, premul, toCam, toCamLen, uSun, uTime, type Nd, tsl } from './gpu'
import type { Pal, RGB } from './palette'

const { abs, atan, clamp, cos, cross, Discard, dot, Fn, float, fract, If, max, min, mix, normalize, positionWorld, pow, saturate, select, sin, smoothstep, step, uv, varying, vec2, vec3, vec4 } = tsl

const put = (i: Inst, v: number[]): void => {
  const k = i.slot()
  if (k >= 0) i.a.set(v, k)
}
const hard = (e: number, x: Nd, w = 0.02): Nd => smoothstep(float(e).sub(w), float(e).add(w), x)

// --- shells ---------------------------------------------------------------------
export const SHELL = { WIND: 0, HEX: 1, BURST: 2, BUBBLE: 3 } as const

function shellMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const P = at4('hP'), Q = at4('hQ'), F = at4('hF'), A = at4('hA'), B = at4('hB')
  // hP pos, radius | hQ kind, age, seed, alpha | hF facing, flash | hA mid colour | hB edge colour
  const d = normalize(local) as Nd
  const vd = varying(d as never) as Nd
  m.positionNode = Fn(() => {
    const n = nzv(dirUv(d).mul(0.3).add(Q.z).add(vec2(0, uTime.mul(0.4)))).r.sub(0.5)
    const k = select(Q.x.equal(SHELL.BURST), n.mul(0.35), select(Q.x.equal(SHELL.WIND), n.mul(0.16), 0))
    return P.xyz.add(d.mul(P.w).mul(k.add(1)))
  })() as never
  m.colorNode = Fn(() => {
    const N = normalize(vd)
    const V = toCam(positionWorld)
    const fd = dot(N, V)
    const face = abs(fd)
    const rim = pow(float(1).sub(face), 2)
    const back = step(fd, 0)
    // wind: thin lines that run around a tilted axis
    const ax = normalize(vec3(sin(Q.z), 1.4, cos(Q.z)))
    const h = dot(N, ax)
    const t1 = normalize(cross(ax, vec3(1, 0.01, 0)))
    const t2 = cross(ax, t1)
    const an = atan(dot(N, t1), dot(N, t2)).div(6.28318)
    const wuv = vec2(an.add(uTime.mul(0.9)).add(h.mul(0.35)), h.mul(1.05).add(Q.z))
    const wn = nz(wuv).b
    const wn2 = nz(vec2(an.sub(uTime.mul(0.35)).sub(h.mul(0.2)), h.mul(0.7).add(Q.z.mul(2)))).r
    const lines = smoothstep(0.66, 0.74, wn).mul(smoothstep(0.42, 0.56, wn2))
    const windA = max(lines.mul(mix(0.95, 0.35, back)), rim.mul(0.34).mul(step(0.4, wn2.add(rim.mul(0.4)))))
    const windC = mix(B.xyz, A.xyz, saturate(lines.add(rim)))
    // hex shield: only the cap in front
    const f = F.xyz
    const s1 = normalize(cross(vec3(0, 1, 0), f)), s2 = cross(f, s1)
    const cap = dot(N, f)
    const hp = vec2(dot(N, s1), dot(N, s2)).mul(5.2)
    const r = vec2(1, 1.7320508)
    const ha = hp.sub(r.mul(hp.div(r).add(0.5).floor())), hq = hp.sub(r.mul(0.5))
    const hb = hq.sub(r.mul(hq.div(r).add(0.5).floor()))
    const g = select(dot(ha, ha).lessThan(dot(hb, hb)), ha, hb)
    const hd = max(abs(g.x), abs(g.x).mul(0.5).add(abs(g.y).mul(0.8660254)))
    const id = hp.sub(g)
    const cell = fract(sin(dot(id, vec2(12.98, 78.2))).mul(4375.5))
    const edge = smoothstep(0.42, 0.47, hd)
    const inCap = hard(0.45, cap.add(cell.sub(0.5).mul(0.22)), 0.01)
    const capRim = smoothstep(0.62, 0.5, cap)
    const wave = smoothstep(0.12, 0, abs(cap.sub(float(1).sub(fract(uTime.mul(0.55)).mul(0.7)))))
    const hexA = inCap.mul(edge.mul(0.8).add(0.1).add(cell.mul(0.12)).add(capRim.mul(0.5)).add(wave.mul(0.25)).add(F.w.mul(0.55)))
    const hexC = mix(B.xyz, A.xyz, saturate(edge.mul(0.7).add(F.w).add(wave.mul(0.5))))
    // burst: a skin of energy that tears open
    const bn = nz(dirUv(N).mul(0.42).add(Q.z)).r
    const tear = hard(0, bn.sub(smoothstep(0.1, 1, Q.y).mul(0.82)).add(rim.mul(0.12)), 0.03)
    const burstA = tear.mul(rim.mul(0.9).add(0.12)).mul(float(1).sub(back.mul(0.6)))
    const burstC = mix(B.xyz, A.xyz, hard(0.38, rim.add(bn.sub(0.5).mul(0.6)), 0.04))
    // bubble: clear skin with a clean bright outline
    const bubA = rim.mul(0.85).add(0.05).add(hard(0.72, bn, 0.02).mul(0.1))
    const k = Q.x
    const a = select(k.lessThan(0.5), windA, select(k.lessThan(1.5), hexA, select(k.lessThan(2.5), burstA, bubA)))
    const c = select(k.lessThan(0.5), windC, select(k.lessThan(1.5), hexC, select(k.lessThan(2.5), burstC, A.xyz)))
    const al = saturate(a).mul(Q.w).mul(smoothstep(0.8, 3.6, toCamLen(positionWorld)))
    If(al.lessThan(0.006), () => {
      Discard()
    })
    return vec4(c.mul(al), al.mul(0.35))
  })() as never
  return m
}
export class Shells {
  readonly inst = new Inst(new THREE.SphereGeometry(1, 40, 26), ['hP', 'hQ', 'hF', 'hA', 'hB'], 40, shellMat(), 4)
  now(kind: number, x: number, y: number, z: number, r: number, pal: Pal, alpha = 1, age = 0, seed = 0, fx = 0, fy = 0, fz = -1, flash = 0): void {
    if (EYE.on && Math.hypot(x - EYE.x, y - EYE.y, z - EYE.z) < r + 0.15) return
    put(this.inst, [x, y, z, r, kind, age, seed, alpha, fx, fy, fz, flash, ...pal.core, 0, ...pal.edge, 0])
  }
}

// --- funnels: tornado and body aura -----------------------------------------------
/** WALL is a tornado that is wide at the foot too: the storm around a hero */
export const FUNNEL = { TORNADO: 0, WALL: 0.25, AURA: 1, COLUMN: 2 } as const

function funnelMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const P = at4('fP'), Q = at4('fQ'), S = at4('fS'), A = at4('fA'), B = at4('fB')
  // fP foot, radius | fQ height, kind, seed, alpha | fS spin, twist, sway, erode | fA light | fB shade
  const u = uv() as Nd
  const yy = u.y
  const centre = (y: Nd): Nd => vec2(sin(uTime.mul(1.7).add(y.mul(3.4)).add(Q.z)), cos(uTime.mul(1.35).add(y.mul(2.7)).add(Q.z.mul(1.3)))).mul(y.mul(S.z))
  m.positionNode = Fn(() => {
    const a = u.x.mul(6.28318)
    const n = nzv(vec2(u.x.sub(uTime.mul(S.x).mul(0.3)).add(Q.z), yy.mul(0.6).sub(uTime.mul(0.25)))).r.sub(0.5)
    const tor = select(Q.y.greaterThan(0.1), yy.mul(0.28).add(0.72), pow(yy, 1.5).mul(0.86).add(0.14)).add(sin(yy.mul(19).sub(uTime.mul(7)).add(Q.z)).mul(0.025).mul(yy.add(0.3)))
    const aura = mix(1, 0.42, pow(yy, 0.8)).mul(smoothstep(-0.12, 0.12, yy)).add(n.mul(0.35))
    const col = float(1).add(n.mul(0.22)).add(pow(float(1).sub(yy), 6).mul(0.5))
    const r = select(Q.y.lessThan(0.5), tor.add(n.mul(0.1)), select(Q.y.lessThan(1.5), aura, col)).mul(P.w)
    const c = centre(yy)
    return vec3(P.x.add(c.x).add(cos(a).mul(r)), P.y.add(yy.mul(Q.x)), P.z.add(c.y).add(sin(a).mul(r)))
  })() as never
  m.colorNode = Fn(() => {
    const y = yy
    // true surface direction is not stored: use the angle for a cheap facing term
    const a = u.x.mul(6.28318)
    const out = vec3(cos(a), 0, sin(a))
    const V = toCam(positionWorld)
    const fd = dot(out, V)
    const rim = pow(float(1).sub(abs(fd)), 1.5)
    const back = step(fd, 0)
    // tornado: long bands that climb and turn
    const tu = u.x.add(uTime.mul(S.x))
    const n1 = nz(vec2(tu.add(y.mul(S.y)), y.mul(1.7).sub(uTime.mul(0.35)).add(Q.z))).r
    const n2 = nz(vec2(tu.mul(2).add(y.mul(S.y).mul(2)).add(0.3), y.mul(3.6).sub(uTime.mul(0.6)).add(Q.z.mul(2)))).b
    const band = n1.mul(0.7).add(n2.mul(0.42)).add(rim.mul(0.16))
    const ends = smoothstep(1.0, 0.72, y.add(n1.mul(0.25)).sub(0.12)).mul(smoothstep(-0.02, 0.06, y))
    const lit = saturate(dot(out, uSun).mul(0.5).add(0.55))
    const torA = max(hard(0.5, band, 0.02).mul(0.94), hard(0.36, band, 0.03).mul(0.72)).mul(ends).mul(mix(1, 0.55, back)).mul(smoothstep(1.5, 6, toCamLen(positionWorld)))
    const tone = band.add(lit.sub(0.6).mul(0.5))
    const torC = mix(mix(B.xyz.mul(0.62), B.xyz, hard(0.44, tone, 0.02)), mix(B.xyz, A.xyz, 0.75), hard(0.58, tone, 0.02)).add(A.xyz.mul(hard(0.74, tone, 0.02)).mul(0.35))
    // aura: tongues that rise from the feet
    const an = nz(vec2(u.x.mul(2).add(Q.z), y.mul(0.55).sub(uTime.mul(1.15)))).r
    const an2 = nz(vec2(u.x.mul(4).add(Q.z.mul(3)), y.mul(0.9).sub(uTime.mul(1.9)))).g
    const h = an.mul(0.75).add(an2.mul(0.4)).sub(y.mul(0.72)).add(0.08)
    const auA = hard(0.3, h, 0.03).mul(rim.mul(0.95).add(0.07)).mul(smoothstep(0, 0.3, y).mul(0.8).add(0.2)).mul(mix(1, 0.6, back))
    const auC = mix(B.xyz, A.xyz, hard(0.42, h, 0.03))
    // column: light that shoots up
    const cn = nz(vec2(u.x.mul(3).add(Q.z), y.mul(0.35).sub(uTime.mul(2.4)))).b
    const cA = hard(0.45, cn.add(rim.mul(0.4)), 0.05).mul(0.7).add(0.22).mul(float(1).sub(y)).mul(smoothstep(0, 0.02, y))
    const k = Q.y
    const e = nz(vec2(u.x.mul(3), y.mul(1.3).add(Q.z))).r
    const gone = hard(0, e.sub(S.w.mul(0.95)).add(0.02), 0.03)
    const al = saturate(select(k.lessThan(0.5), torA, select(k.lessThan(1.5), auA, cA))).mul(Q.w).mul(gone)
    const c = select(k.lessThan(0.5), torC, select(k.lessThan(1.5), auC, mix(B.xyz, A.xyz, y.oneMinus())))
    If(al.lessThan(0.006), () => {
      Discard()
    })
    return vec4(c.mul(al), al.mul(select(k.lessThan(0.5), 0.9, 0.25)))
  })() as never
  return m
}
const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 36, 26, true)

export class Funnels {
  readonly inst = new Inst(tubeGeo, ['fP', 'fQ', 'fS', 'fA', 'fB'], 40, funnelMat(), 3)
  now(kind: number, x: number, y: number, z: number, r: number, h: number, pal: Pal, seed: number, alpha = 1, spin = 1, twist = 1.2, sway = 0.3, erode = 0): void {
    if (EYE.on && kind === FUNNEL.AURA && inEye(x, y, z, r + 0.2)) return
    put(this.inst, [x, y, z, r, h, kind, seed, alpha, spin, twist, sway, erode, ...(kind === FUNNEL.AURA ? pal.mid : pal.core), 0, ...(kind === FUNNEL.COLUMN ? pal.mid : pal.edge), 0])
  }
}

// --- beams ------------------------------------------------------------------------
function beamMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const P = at4('rP'), D = at4('rD'), Q = at4('rQ'), A = at4('rA'), B = at4('rB')
  // rP start, half width | rD direction, length | rQ layer, age, seed, alpha
  const u = uv() as Nd
  const ax = D.xyz
  const side = normalize(cross(ax, select(abs(ax.y).greaterThan(0.9), vec3(1, 0, 0), vec3(0, 1, 0))))
  const up = cross(side, ax)
  const an = u.x.mul(6.28318)
  const out = side.mul(cos(an)).add(up.mul(sin(an)))
  const vo = varying(out as never) as Nd
  m.positionNode = Fn(() => {
    const l = u.y.mul(D.w)
    const n = nzv(vec2(u.x.add(Q.z), l.mul(0.11).sub(uTime.mul(3)))).r.sub(0.5)
    const start = smoothstep(0, 0.9, l).mul(0.65).add(0.35)
    const r = P.w.mul(start).mul(n.mul(Q.x.mul(0.6).add(0.12)).add(1))
    return P.xyz.add(ax.mul(l)).add(out.mul(r))
  })() as never
  m.colorNode = Fn(() => {
    const f = abs(dot(normalize(vo), toCam(positionWorld)))
    const l = u.y.mul(D.w)
    const n = nz(vec2(u.x.mul(2).add(Q.z).add(l.mul(0.12)), l.mul(0.09).sub(uTime.mul(3.4)))).r
    const inner = smoothstep(0.12, 0.3, f)
    const lines = hard(0.55, n.add(f.mul(0.12)), 0.03)
    const a = select(Q.x.lessThan(0.5), inner, lines.mul(0.75).mul(pow(float(1).sub(f), 0.6).add(0.25)).add(pow(float(1).sub(f), 2).mul(0.35))).mul(Q.w)
    const c = select(Q.x.lessThan(0.5), mix(B.xyz, A.xyz, hard(0.5, f.add(n.sub(0.5).mul(0.35)), 0.06)), mix(B.xyz, A.xyz, lines.mul(0.6)))
    return vec4(c.mul(a), a.mul(select(Q.x.lessThan(0.5), 0.9, 0.2)))
  })() as never
  return m
}
export class Beams {
  readonly inst = new Inst(tubeGeo, ['rP', 'rD', 'rQ', 'rA', 'rB'], 16, beamMat(), 3)
  now(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, half: number, pal: Pal, seed: number, alpha = 1): void {
    put(this.inst, [x, y, z, half * 1.9, dx, dy, dz, len, 1, 0, seed, alpha, ...pal.mid, 0, ...pal.edge, 0])
    put(this.inst, [x, y, z, half, dx, dy, dz, len, 0, 0, seed, alpha, ...pal.core, 0, ...pal.mid, 0])
  }
}

// --- sun ----------------------------------------------------------------------------
function sunMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial()
  const P = at4('uP'), Q = at4('uQ'), A = at4('uA'), B = at4('uB'), C = at4('uC')
  const d = normalize(local) as Nd
  const vd = varying(d as never) as Nd
  m.positionNode = Fn(() => {
    const n = nzv(dirUv(d).mul(0.35).add(Q.x).add(uTime.mul(0.12))).r.sub(0.5)
    return P.xyz.add(d.mul(P.w).mul(n.mul(0.2).add(1)))
  })() as never
  m.colorNode = Fn(() => {
    const N = normalize(vd)
    const f = saturate(dot(N, toCam(positionWorld)))
    const w = nz(dirUv(N).mul(0.28).add(Q.x).add(uTime.mul(0.05))).r.sub(0.5).mul(0.35)
    const uv1 = dirUv(N).mul(0.55).add(Q.x).add(w)
    const cell = nz(uv1.add(vec2(0, uTime.mul(-0.16)))).g
    const vein = nz(uv1.mul(1.1).add(vec2(uTime.mul(0.09), 0.3))).a
    const h = cell.mul(0.75).add(f.mul(0.35)).add(smoothstep(0.02, 0.35, vein).mul(0.22))
    let c: Nd = mix(C.xyz.mul(vec3(0.8, 0.42, 0.4)), C.xyz, hard(0.4, h, 0.03))
    c = mix(c, B.xyz, hard(0.62, h, 0.03))
    c = mix(c, A.xyz, hard(0.88, h, 0.04))
    // hot outline
    return vec4(mix(c, B.xyz.mul(1.25), smoothstep(0.42, 0.18, f)), 1)
  })() as never
  return m
}
export class Suns {
  readonly inst = new Inst(new THREE.SphereGeometry(1, 48, 32), ['uP', 'uQ', 'uA', 'uB', 'uC'], 6, sunMat(), 0)
  now(x: number, y: number, z: number, r: number, pal: Pal, seed: number): void {
    put(this.inst, [x, y, z, r, seed, 0, 0, 0, ...pal.core, 0, ...pal.mid, 0, ...pal.edge, 0])
  }
}

// --- tubes: water arms, whips, stretched limbs -----------------------------------------
const TR = 22 // rings
const TS = 9 // sides
const TSTR = 12
export const TUBE = { WATER: 0, SKIN: 1 } as const

function tubeMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial()
  premul(m)
  m.depthWrite = true
  const P = at4('tP'), N = at4('tN'), C = at4('tC')
  // tP pos, along (m) | tN normal, around 0..1 | tC colour, kind
  m.positionNode = P.xyz as never
  m.colorNode = Fn(() => {
    const n0 = normalize(N.xyz) as Nd
    const f = saturate(dot(n0, toCam(positionWorld)))
    const w = nz(vec2(N.w.add(P.w.mul(0.1)), P.w.mul(0.16).sub(uTime.mul(0.8))))
    const w2 = nz(vec2(N.w.mul(2).sub(P.w.mul(0.08)), P.w.mul(0.3).sub(uTime.mul(1.3))))
    const light = saturate(dot(n0, vec3(-0.56, 0.62, 0.55)).mul(0.5).add(0.5)).add(w.r.sub(0.5).mul(0.7))
    let c: Nd = mix(C.xyz.mul(vec3(0.35, 0.5, 0.78)), C.xyz, hard(0.42, light, 0.02))
    c = mix(c, C.xyz.mul(0.8).add(vec3(0.1, 0.22, 0.26)), hard(0.7, light, 0.02))
    const foam = max(hard(0.71, w.r.mul(0.6).add(w2.b.mul(0.5)), 0.02), hard(0.66, float(1).sub(f).add(w.r.sub(0.5).mul(0.25)), 0.03))
    const water = mix(c, vec3(1.0, 1.06, 1.1), foam)
    const skin = mix(C.xyz.mul(vec3(0.55, 0.42, 0.5)), C.xyz, hard(0.45, light, 0.03))
    const a = select(C.w.lessThan(0.5), mix(0.72, 0.97, max(foam, float(1).sub(f))), 1)
    return vec4(select(C.w.lessThan(0.5), water, skin).mul(a), a)
  })() as never
  return m
}
export class Tubes {
  readonly mesh: THREE.Mesh
  private arr: Float32Array
  private buf: THREE.InterleavedBuffer
  private geo = new THREE.BufferGeometry()
  private n = 0
  constructor(readonly cap: number) {
    const V = (TR + 1) * (TS + 1)
    this.arr = new Float32Array(cap * V * TSTR)
    for (let i = 0; i < cap * V; i++) this.arr[i * TSTR + 1] = -500
    this.buf = new THREE.InterleavedBuffer(this.arr, TSTR)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    ;['tP', 'tN', 'tC'].forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    this.geo.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0))
    const idx: number[] = []
    for (let t = 0; t < cap; t++) for (let j = 0; j < TR; j++) for (let i = 0; i < TS; i++) {
      const a = t * V + j * (TS + 1) + i
      idx.push(a, a + 1, a + TS + 1, a + 1, a + TS + 2, a + TS + 1)
    }
    this.geo.setIndex(idx)
    this.mesh = new THREE.Mesh(this.geo, tubeMat())
    ;(this.mesh.material as THREE.Material).side = THREE.DoubleSide
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }
  begin(): void {
    this.n = 0
  }
  /** path(u, out) gives the centre line, radius(u) the thickness, u = 0 root .. 1 tip. */
  now(path: (u: number, out: THREE.Vector3) => void, radius: (u: number) => number, color: RGB, kind: number = TUBE.WATER): void {
    if (this.n >= this.cap) return
    const V = (TR + 1) * (TS + 1)
    const base = this.n++ * V
    let dist = 0
    path(0, a0)
    path(1 / TR, a1)
    side.set(0.3, 0.1, 1).normalize()
    for (let j = 0; j <= TR; j++) {
      const u = j / TR
      path(u, a0)
      path(Math.min(1, u + 0.5 / TR), a1)
      path(Math.max(0, u - 0.5 / TR), a2)
      tan.copy(a1).sub(a2)
      const seg = tan.length() || 1e-5
      tan.divideScalar(seg)
      // carry the frame along the line so the skin does not twist
      side.addScaledVector(tan, -side.dot(tan))
      if (side.lengthSq() < 1e-6) side.set(tan.y, -tan.x, 0.01)
      side.normalize()
      bin.crossVectors(tan, side)
      const r = Math.max(0.001, radius(u))
      if (j > 0) dist += seg
      for (let i = 0; i <= TS; i++) {
        const an = (i / TS) * 6.28318
        const c = Math.cos(an), s = Math.sin(an)
        const nx = side.x * c + bin.x * s, ny = side.y * c + bin.y * s, nz0 = side.z * c + bin.z * s
        const o = (base + j * (TS + 1) + i) * TSTR
        const d = this.arr
        d[o] = a0.x + nx * r
        d[o + 1] = a0.y + ny * r
        d[o + 2] = a0.z + nz0 * r
        d[o + 3] = dist
        d[o + 4] = nx
        d[o + 5] = ny
        d[o + 6] = nz0
        d[o + 7] = i / TS
        d[o + 8] = color[0]
        d[o + 9] = color[1]
        d[o + 10] = color[2]
        d[o + 11] = kind
      }
    }
  }
  end(): void {
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.geo.setDrawRange(0, this.n * TR * TS * 6)
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, this.n * (TR + 1) * (TS + 1) * TSTR)
    this.buf.needsUpdate = true
  }
}
const a0 = new THREE.Vector3(), a1 = new THREE.Vector3(), a2 = new THREE.Vector3()
const tan = new THREE.Vector3(), side = new THREE.Vector3(), bin = new THREE.Vector3()

// --- health bars ------------------------------------------------------------------------
function barMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false })
  const P = at4('gP'), Q = at4('gQ'), A = at4('gA')
  // gP pos, width | gQ health, lagging health, form 0..1, fade | gA colour
  const W = 1, H = 0.17
  m.positionNode = Fn(() => {
    const V = toCam(P.xyz)
    const right = normalize(cross(vec3(0, 1, 0), V))
    const up = cross(V, right)
    // a bar close to the camera keeps the size it has at 5 m
    const far = toCamLen(P.xyz)
    // and one that is far away does not get too small to read
    const w = P.w.mul(saturate(far.div(5))).mul(clamp(far.div(9), 1, 3))
    return P.xyz.add(right.mul(local.x.mul(w))).add(up.mul(local.y.mul(w).mul(H)))
  })() as never
  m.colorNode = Fn(() => {
    const p = (uv() as Nd).sub(0.5).mul(vec2(W, H))
    const box = (c: Nd, h: Nd, r: number): Nd => {
      const q = abs(p.sub(c)).sub(h).add(r)
      return vec2(max(q.x, 0), max(q.y, 0)).length().add(min(max(q.x, q.y), 0)).sub(r)
    }
    const aa = 0.006
    const on = (d: Nd): Nd => smoothstep(aa, -aa, d)
    const frame = on(box(vec2(0, 0.018), vec2(0.495, 0.055), 0.05))
    const inner = on(box(vec2(0, 0.018), vec2(0.475, 0.035), 0.032))
    const x = p.x.add(0.475).div(0.95)
    const seg = smoothstep(0.006, 0.002, abs(fract(x.mul(5).add(0.5)).sub(0.5)).div(5).sub(0.0005)).mul(step(0.05, x)).mul(step(x, 0.95))
    let c: Nd = vec3(0.012, 0.014, 0.022)
    c = mix(c, vec3(0.06, 0.065, 0.085), inner)
    c = mix(c, vec3(1, 0.82, 0.55), inner.mul(step(x, Q.y)))
    const gloss = smoothstep(0.012, 0.02, p.y).mul(0.4).add(0.8)
    c = mix(c, A.xyz.mul(gloss), inner.mul(step(x, Q.x)))
    c = mix(c, vec3(0.012, 0.014, 0.022), inner.mul(seg).mul(0.55))
    const fr = on(box(vec2(0, -0.062), vec2(0.4, 0.018), 0.018)).mul(step(0.001, Q.z))
    const fi = on(box(vec2(0, -0.062), vec2(0.388, 0.009), 0.009)).mul(step(p.x.add(0.39).div(0.78), Q.z))
    c = mix(mix(c, vec3(0.012, 0.014, 0.022), fr), vec3(1, 0.72, 0.16), fi)
    return vec4(c, max(frame, fr).mul(0.94).mul(Q.w))
  })() as never
  return m
}
export class Bars {
  readonly inst = new Inst(new THREE.PlaneGeometry(1, 1), ['gP', 'gQ', 'gA'], 32, barMat(), 10)
  now(x: number, y: number, z: number, w: number, hp: number, lag: number, form: number, color: RGB, fade = 1): void {
    if (EYE.on && inEye(x, y, z, 0.8)) return
    put(this.inst, [x, y, z, w, hp, lag, form, fade, ...color, 0])
  }
}

// --- the heart of a fighter: where is he in all that smoke? --------------------------------
/** A small burning point with a soft light around it. It is drawn over smoke, fire and the body. */
function heartMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })
  const P = at4('gP'), Q = at4('gQ')
  // gP place, radius of the light | gQ colour, strength
  m.positionNode = Fn(() => {
    const V = toCam(P.xyz)
    const right = normalize(cross(vec3(0, 1, 0), V))
    const up = cross(V, right)
    return P.xyz.add(right.mul(local.x.mul(P.w).mul(2))).add(up.mul(local.y.mul(P.w).mul(2)))
  })() as never
  m.colorNode = Fn(() => {
    const d = (uv() as Nd).sub(0.5).length().mul(2)
    const edge = smoothstep(1, 0.55, d)
    const core = d.mul(-15).exp().mul(1.5), light = d.mul(-4.6).exp().mul(0.5)
    return vec4(mix(Q.xyz, vec3(1, 1, 1), 0.65).mul(core).add(Q.xyz.mul(light)).mul(edge).mul(Q.w), 1)
  })() as never
  return m
}
export class Hearts {
  readonly inst = new Inst(new THREE.PlaneGeometry(1, 1), ['gP', 'gQ'], 24, heartMat(), 9)
  now(x: number, y: number, z: number, r: number, color: RGB, k: number): void {
    if (k < 0.01 || (EYE.on && inEye(x, y, z, 0.8))) return
    put(this.inst, [x, y, z, r, ...color, k])
  }
}

// --- water sheets: the tidal wave --------------------------------------------------------
const SU = 26, SV = 16
export class Sheets {
  readonly mesh: THREE.Mesh
  private arr: Float32Array
  private buf: THREE.InterleavedBuffer
  private geo = new THREE.BufferGeometry()
  private n = 0
  constructor(readonly cap: number) {
    const V = (SU + 1) * (SV + 1)
    this.arr = new Float32Array(cap * V * TSTR)
    for (let i = 0; i < cap * V; i++) this.arr[i * TSTR + 1] = -500
    this.buf = new THREE.InterleavedBuffer(this.arr, TSTR)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    ;['tP', 'tN', 'tC'].forEach((n, i) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)))
    this.geo.setAttribute('position', new THREE.InterleavedBufferAttribute(this.buf, 3, 0))
    const idx: number[] = []
    for (let t = 0; t < cap; t++) for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) {
      const a = t * V + j * (SU + 1) + i
      idx.push(a, a + 1, a + SU + 1, a + 1, a + SU + 2, a + SU + 1)
    }
    this.geo.setIndex(idx)
    const m = tubeMat()
    m.side = THREE.DoubleSide
    this.mesh = new THREE.Mesh(this.geo, m)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 1
  }
  begin(): void {
    this.n = 0
  }
  /** surface(u, v, out): u across 0..1, v from the back foot over the crest to the lip 0..1 */
  now(surface: (u: number, v: number, o: THREE.Vector3) => void, color: RGB): void {
    if (this.n >= this.cap) return
    const V = (SU + 1) * (SV + 1), base = this.n++ * V, d = this.arr
    for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) {
      surface(i / SU, j / SV, a0)
      const o = (base + j * (SU + 1) + i) * TSTR
      d[o] = a0.x
      d[o + 1] = a0.y
      d[o + 2] = a0.z
      d[o + 3] = j * 0.42
      d[o + 7] = i / SU
      d[o + 8] = color[0]
      d[o + 9] = color[1]
      d[o + 10] = color[2]
      d[o + 11] = 0
    }
    for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) {
      const at = (jj: number, ii: number): number => (base + Math.max(0, Math.min(SV, jj)) * (SU + 1) + Math.max(0, Math.min(SU, ii))) * TSTR
      const l = at(j, i - 1), r = at(j, i + 1), b = at(j - 1, i), t = at(j + 1, i), o = at(j, i)
      a1.set(d[r]! - d[l]!, d[r + 1]! - d[l + 1]!, d[r + 2]! - d[l + 2]!)
      a2.set(d[t]! - d[b]!, d[t + 1]! - d[b + 1]!, d[t + 2]! - d[b + 2]!)
      a1.cross(a2).normalize()
      d[o + 4] = a1.x
      d[o + 5] = a1.y
      d[o + 6] = a1.z
    }
  }
  end(): void {
    this.mesh.visible = this.n > 0
    if (this.n === 0) return
    this.geo.setDrawRange(0, this.n * SU * SV * 6)
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0, this.n * (SU + 1) * (SV + 1) * TSTR)
    this.buf.needsUpdate = true
  }
}
