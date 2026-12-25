// Flat effect shapes on small planes: glow, impact star, shock ring, streak, flame tongue, leaf, spark dot.
// One instanced draw per shape. Every shape has hard, drawn edges (no photo look).
import * as THREE from 'three/webgpu'
import { at4, camRight, camUp, Inst, local, nz, premul, thin, toCam, toCamLen, uTime, type Nd, tsl } from './gpu'
import type { Pal, RGB } from './palette'

const { Discard, Fn, If, abs, atan, cos, cross, float, length, max, mix, normalize, positionWorld, pow, saturate, select, sin, smoothstep, step, uv, vec2, vec3, vec4 } = tsl

export type CardKind = 'glow' | 'star' | 'ring' | 'streak' | 'dot' | 'leaf' | 'flame'
/** 0 faces the camera. 1 long along `axis`, turned to the camera. 2 flat, `axis` is its normal. 3 upright, turned to the camera, stands on its foot. */
export const MODE = { FACE: 0, ALONG: 1, FLAT: 2, UP: 3 } as const

export type CardSpec = {
  life: number
  delay?: number
  /** size at birth and death: width, and height (default = width) */
  w0: number; w1: number; h0?: number; h1?: number
  a: RGB; b: RGB
  /** 1 adds light, 0 covers */
  add?: number
  alpha?: number
  mode?: number
  ax?: number; ay?: number; az?: number
  rot?: number; spin?: number
  vx?: number; vy?: number; vz?: number
  g?: number; drag?: number
  /** the axis follows the motion */
  follow?: boolean
  /** lets leaves and sparks swirl: m/s of random side motion */
  flutter?: number
}
type P = CardSpec & { x: number; y: number; z: number; t: number; seed: number; on: boolean }

const quad = new THREE.PlaneGeometry(1, 1)

type Shape = (q: Nd, age: Nd, seed: Nd, A: Nd, B: Nd) => { col: Nd; a: Nd }
const hard = (e: number, x: Nd, w = 0.02): Nd => smoothstep(float(e).sub(w), float(e).add(w), x)

const SHAPES: Record<Exclude<CardKind, 'flame'>, Shape> = {
  glow: (q, age, _s, A, B) => {
    const r = length(q)
    const a = pow(saturate(float(1).sub(r)), 2.4)
    return { col: mix(B, A, a), a: a.mul(float(1).sub(age).mul(1.4).min(1)) }
  },
  dot: (q, age, _s, A, B) => {
    const r = length(q)
    const c = hard(0.42, float(1).sub(r), 0.05)
    const halo = pow(saturate(float(1).sub(r)), 2).mul(0.35)
    return { col: mix(B, A, c), a: max(c, halo).mul(smoothstep(1, 0.75, age)) }
  },
  star: (q, age, seed, A, B) => {
    const r = length(q)
    const an = atan(q.y, q.x)
    const s1 = pow(abs(cos(an.mul(2).add(seed))), 26)
    const s2 = pow(abs(cos(an.mul(3.5).add(seed.mul(2.3)))), 34).mul(0.72)
    const s3 = pow(abs(cos(an.mul(6).add(seed.mul(4.1)))), 16).mul(0.42)
    const reach = max(max(s1, s2), s3).mul(0.86).add(0.13)
    const open = float(1).sub(pow(age, 3))
    const e = reach.mul(open).sub(r)
    const body = hard(0, e, 0.012)
    const inner = hard(0.06, e.sub(r.mul(0.05)), 0.03)
    return { col: mix(B, A, inner), a: body.mul(hard(0.02, r.sub(age.mul(0.5).sub(0.25)), 0.03)) }
  },
  ring: (q, age, seed, A, B) => {
    const r = length(q)
    const an = atan(q.y, q.x).div(6.28318)
    const n = nz(vec2(an.mul(3), seed.add(age.mul(0.35)))).r
    const th = mix(0.3, 0.03, pow(age, 0.6)).mul(n.mul(1.1).add(0.45))
    const d = float(0.94).sub(r)
    const band = hard(0, d, 0.012).mul(hard(0, th.sub(d), 0.02))
    const hot = hard(0, th.mul(0.42).sub(d), 0.02)
    const gone = hard(0, n.sub(smoothstep(0.45, 1.05, age).mul(0.9)), 0.03)
    return { col: mix(B, A, hot), a: band.mul(gone) }
  },
  streak: (q, age, _s, A, B) => {
    const y = q.y.mul(0.5).add(0.5)
    const w = pow(y, 0.8).mul(smoothstep(1.0, 0.86, y)).mul(float(1).sub(age.mul(0.7)))
    const e = w.sub(abs(q.x))
    return { col: mix(B, A, hard(0.32, e, 0.08)), a: hard(0.02, e, 0.05) }
  },
  leaf: (q, age, seed, A, B) => {
    const w = float(0.42).mul(float(1).sub(q.y.mul(q.y))).mul(q.y.mul(0.35).add(1))
    const e = w.sub(abs(q.x))
    const side = step(0, q.x.mul(seed.sub(6)))
    return { col: mix(B, A, side), a: hard(0, e, 0.03).mul(smoothstep(1, 0.8, age)) }
  },
}

/** Corner position of an instance, by its mode. */
function place(): Nd {
  const P = at4('cP'), S = at4('cS'), X = at4('cX')
  return Fn(() => {
    const c = local.xy.mul(vec2(S.x, S.y)).mul(smoothstep(0.7, 2.4, toCamLen(P.xyz)))
    const cr = cos(P.w), sr = sin(P.w)
    const cc = vec2(c.x.mul(cr).sub(c.y.mul(sr)), c.x.mul(sr).add(c.y.mul(cr)))
    const V = toCam(P.xyz)
    const ax = normalize(X.xyz)
    const face = camRight().mul(cc.x).add(camUp().mul(cc.y))
    const alongR = normalize(cross(ax, V))
    const along = alongR.mul(c.x).add(ax.mul(c.y))
    const t = select(abs(ax.y).greaterThan(0.95), vec3(1, 0, 0), vec3(0, 1, 0))
    const fr = normalize(cross(t, ax))
    const fu = cross(ax, fr)
    const flat = fr.mul(cc.x).add(fu.mul(cc.y))
    const ur = normalize(cross(vec3(0, 1, 0), V))
    const up = ur.mul(c.x).add(vec3(0, 1, 0).mul(c.y.add(S.y.mul(0.5))))
    const m = S.z
    return P.xyz.add(select(m.lessThan(0.5), face, select(m.lessThan(1.5), along, select(m.lessThan(2.5), flat, up))))
  })()
}

function shapeMat(shape: Shape): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  premul(m)
  const S = at4('cS'), X = at4('cX'), A = at4('cA'), B = at4('cB')
  m.positionNode = place()
  m.colorNode = Fn(() => {
    const q = (uv() as Nd).sub(0.5).mul(2)
    const { col, a } = shape(q, S.w, X.w, A.xyz, B.xyz)
    const al = saturate(a).mul(B.w).mul(smoothstep(0.8, 3.4, toCamLen(positionWorld)))
    If(al.lessThan(0.004), () => {
      Discard()
    })
    return vec4(col.mul(al), al.mul(float(1).sub(A.w)))
  })() as never
  return m
}

/** A drawn flame tongue: hard colour bands, cut out of the plane (no blending), so many can overlap. */
function flameMat(): THREE.MeshBasicNodeMaterial {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  const S = at4('cS'), X = at4('cX'), A = at4('cA'), B = at4('cB')
  m.positionNode = place()
  m.colorNode = Fn(() => {
    const u = uv() as Nd
    const y = u.y
    const asp = S.y.div(max(S.x, 0.01))
    const seed = X.w
    const t = uTime.mul(B.w)
    // the tip sways more than the foot
    const sway = nz(vec2(seed.mul(0.31), y.mul(0.35).sub(t.mul(0.45)))).r.sub(0.5).mul(y.mul(1.15))
    const x = u.x.sub(0.5).mul(2).add(sway)
    const n = nz(vec2(x.mul(0.2).add(seed), y.mul(asp).mul(0.2).sub(t.mul(0.72)).add(seed.mul(0.7)))).r
    const n2 = nz(vec2(x.mul(0.42).add(seed.mul(2)), y.mul(asp).mul(0.36).sub(t.mul(1.25)))).g
    const w = pow(saturate(float(1).sub(y)), 0.75).mul(smoothstep(-0.08, 0.2, y)).mul(0.92)
    const f = w.sub(abs(x)).add(n.sub(0.5).mul(1.5).mul(y.mul(0.9).add(0.12))).add(n2.sub(0.5).mul(0.34).mul(y)).sub(S.w.mul(0.75)).sub(smoothstep(0.82, 1, y).mul(0.5)).sub(smoothstep(0.75, 1.0, abs(u.x.sub(0.5).mul(2))).mul(0.6))
    If(f.lessThan(0.02).or(thin(positionWorld)), () => {
      Discard()
    })
    const h = f.sub(y.mul(0.26))
    let col: Nd = mix(B.xyz.mul(vec3(0.62, 0.36, 0.3)), B.xyz, hard(0.1, f, 0.015))
    const mid = mix(B.xyz, A.xyz, 0.55)
    col = mix(col, mid, hard(0.2, h, 0.02))
    col = mix(col, A.xyz, hard(0.4, h, 0.02))
    return vec4(col, 1)
  })() as never
  return m
}

/** Watch mode, his own eyes: effects that burn around that body would fill the whole picture. */
export const EYE = { on: false, x: 0, y: 0, z: 0 }
export const inEye = (x: number, y: number, z: number, r: number): boolean => EYE.on && Math.hypot(x - EYE.x, z - EYE.z) < r && Math.abs(y - EYE.y) < 1.8

export class Cards {
  readonly inst: Inst
  private ps: P[]
  private next = 0

  constructor(readonly kind: CardKind, cap: number, extra = 40, order = 3) {
    this.inst = new Inst(quad, ['cP', 'cS', 'cX', 'cA', 'cB'], cap + extra, kind === 'flame' ? flameMat() : shapeMat(SHAPES[kind]), kind === 'flame' ? 0 : order)
    this.ps = Array.from({ length: cap }, () => ({ on: false }) as P)
  }

  /** Rings only: true = there is no floor under this point. A big ring there looks like an invisible platform. */
  inAir: ((x: number, y: number, z: number) => boolean) | null = null
  /** what a burst in the air shows in place of a ring */
  onAir: ((x: number, y: number, z: number, o: CardSpec) => void) | null = null

  add(x: number, y: number, z: number, o: CardSpec): void {
    if (this.ps.length === 0) return
    if (this.inAir && Math.max(o.w0, o.w1 ?? 0) > 2.7 && this.inAir(x, y, z)) return this.onAir?.(x, y, z, o)
    const p = this.ps[this.next]!
    this.next = (this.next + 1) % this.ps.length
    Object.assign(p, CLEAR, o)
    p.x = x
    p.y = y
    p.z = z
    p.t = -(o.delay ?? 0)
    p.h0 = o.h0 ?? o.w0
    p.h1 = o.h1 ?? o.h0 ?? o.w1
    p.seed = Math.random() * 12
    p.on = true
  }

  /** Draw one card for this frame only. For 'flame', alpha is the noise speed. */
  now(x: number, y: number, z: number, w: number, h: number, mode: number, ax: number, ay: number, az: number, rot: number, age: number, seed: number, a: RGB, b: RGB, add = 1, alpha = 1): void {
    if (EYE.on && inEye(x, y, z, 0.6 + Math.min(1, w * 0.4))) return
    if (this.inAir && w > 2.2 && mode === MODE.FLAT && Math.abs(ay) > 0.6 * Math.hypot(ax, ay, az) && this.inAir(x, y, z)) return
    const k = this.inst.slot()
    if (k < 0) return
    const d = this.inst.a
    d[k] = x
    d[k + 1] = y
    d[k + 2] = z
    d[k + 3] = rot
    d[k + 4] = w
    d[k + 5] = h
    d[k + 6] = mode
    d[k + 7] = age
    d[k + 8] = ax
    d[k + 9] = ay
    d[k + 10] = az
    d[k + 11] = seed
    d[k + 12] = a[0]
    d[k + 13] = a[1]
    d[k + 14] = a[2]
    d[k + 15] = add
    d[k + 16] = b[0]
    d[k + 17] = b[1]
    d[k + 18] = b[2]
    d[k + 19] = alpha
  }

  update(dt: number): void {
    for (const p of this.ps) {
      if (!p.on) continue
      p.t += dt
      if (p.t < 0) continue
      const u = p.t / p.life
      if (u >= 1) {
        p.on = false
        continue
      }
      const k = Math.exp(-p.drag! * dt)
      p.vy! -= p.g! * dt
      p.vx! *= k
      p.vy! *= k
      p.vz! *= k
      if (p.flutter) {
        const f = p.flutter * dt * 9
        p.vx! += Math.sin(p.t * 9 + p.seed * 7) * f
        p.vz! += Math.cos(p.t * 8 + p.seed * 5) * f
      }
      p.x += p.vx! * dt
      p.y += p.vy! * dt
      p.z += p.vz! * dt
      p.rot! += p.spin! * dt
      if (p.follow) {
        p.ax = p.vx!
        p.ay = p.vy!
        p.az = p.vz! + 1e-5
      }
      const e = 1 - (1 - u) * (1 - u)
      this.now(p.x, p.y, p.z, p.w0 + (p.w1 - p.w0) * e, p.h0! + (p.h1! - p.h0!) * e, p.mode!, p.ax!, p.ay!, p.az!, p.rot!, u, p.seed, p.a, p.b, p.add, p.alpha)
    }
  }
}
const CLEAR = { delay: 0, add: 1, alpha: 1, mode: 0, ax: 0, ay: 1, az: 0, rot: 0, spin: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, follow: false, flutter: 0 }

export type { Pal }
