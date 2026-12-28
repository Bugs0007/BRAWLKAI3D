// Toon blobs: solid, noisy balls that break up. Many together make flames, smoke, dust and splashes.
// They are opaque (cut out, not see-through), so they overlap cleanly and keep hard shapes.
import * as THREE from 'three/webgpu'
import { at4, dirUv, Inst, local, nz, nzv, thin, toCam, toCamLen, uSun, uTime, type Nd, tsl } from './gpu'
import type { Pal } from './palette'
import { veil } from '../see'

const { dot, Fn, float, If, Discard, mix, normalize, positionWorld, saturate, smoothstep, step, varying, vec2, vec3, vec4, max } = tsl

export type BlobSpec = {
  pal: Pal
  /** radius in metres at birth and at death */
  r0: number; r1: number
  life: number
  delay?: number
  vx?: number; vy?: number; vz?: number
  /** pull down in m/s2 (negative rises) */
  g?: number
  drag?: number
  /** 1: lit by the sun like a cloud. 0: shines by itself. */
  lit?: number
  /** how far the noise moves the surface (0..1) */
  amp?: number
  /** noise speed */
  flow?: number
  /** colour shift to hot (+) or dark (-) */
  heat?: number
  /** teardrop along the motion, 0 = round */
  stretch?: number
  /** life fraction where the break-up starts */
  hold?: number
}

type P = BlobSpec & { x: number; y: number; z: number; t: number; seed: number; on: boolean }

/** cloud: soft, see-through dust, smoke and steam. Else: solid flames and drops with hard bands. */
function material(cloud: boolean): THREE.MeshBasicNodeMaterial {
  const P = at4('bP'), D = at4('bD'), Q = at4('bQ'), A = at4('bA'), B = at4('bB'), C = at4('bC')
  const m = new THREE.MeshBasicNodeMaterial(cloud ? { transparent: true, depthWrite: false } : {})
  const d = normalize(local)
  const vd = varying(d as never) as Nd
  const seed = vec2(Q.x, Q.x.mul(1.73))
  m.positionNode = Fn(() => {
    const n = nzv(dirUv(d).mul(0.21).add(seed).sub(vec2(0, uTime.mul(B.w)))).r.sub(0.5).mul(2)
    const k = dot(d, D.xyz)
    const len = D.w
    // teardrop: the side toward D gets long and thin
    const across = (d as Nd).sub(D.xyz.mul(k)).mul(float(1).sub(saturate(len).mul(0.55).mul(smoothstep(-0.4, 1, k))))
    const along = D.xyz.mul(k.add(max(k, 0).mul(len)))
    const near = smoothstep(mix(0.8, 1.6, Q.w), mix(2.6, 6.5, Q.w), toCamLen(P.xyz))
    // a big ball never fills the picture: it gets smaller when the lens comes inside its reach
    const big = smoothstep(P.w.mul(1.05), P.w.mul(2.5), toCamLen(P.xyz)).mul(0.8).add(0.2)
    return P.xyz.add(across.add(along).mul(P.w.mul(near).mul(big)).mul(n.mul(A.w).add(1)))
  })() as never
  m.colorNode = Fn(() => {
    const N = normalize(vd)
    const V = toCam(positionWorld)
    // fire: long features that climb. clouds: round ones.
    const uv = dirUv(N).mul(mix(vec2(0.4, 0.21), vec2(0.34, 0.34), Q.w)).add(seed.mul(1.3)).sub(vec2(0, uTime.mul(B.w).mul(1.4)))
    const n = nz(uv)
    const n2 = nz(uv.mul(2.3).add(0.37)).r
    const e = n.r.mul(0.62).add(n2.mul(0.38))
    // break-up: holes with a dark burnt rim
    const cut = Q.z.mul(1.05)
    If(e.lessThan(cut).or(Q.w.lessThan(0.5).and(thin(positionWorld, veil(positionWorld)))), () => {
      Discard()
    })
    const rim = step(cut.add(0.05), e).oneMinus().mul(step(0.02, Q.z)).mul(Q.w.oneMinus())
    const face = saturate(dot(N, V))
    const heat = face.mul(0.78).add(n.r.sub(0.5).mul(1.25)).add(n2.sub(0.5).mul(0.55)).add(C.w).sub(Q.y.mul(0.45))
    const sun = dot(N, uSun).mul(0.5).add(0.5).add(n.r.sub(0.5).mul(0.55)).add(n2.sub(0.5).mul(0.2)).add(face.sub(0.5).mul(0.12)).add(C.w)
    const h = mix(heat, sun, Q.w)
    // fire has hard bands, clouds soft ones
    const w = mix(h.fwidth().mul(0.7).clamp(0.004, 0.08), float(0.17), Q.w)
    const deep = C.xyz.mul(mix(vec3(0.42, 0.2, 0.22), vec3(0.82, 0.8, 0.88), Q.w))
    let col: Nd = mix(deep, C.xyz, smoothstep(w.negate().add(0.2), w.add(0.2), h))
    col = mix(col, B.xyz, smoothstep(w.negate().add(0.42), w.add(0.42), h))
    col = mix(col, A.xyz, smoothstep(w.negate().add(0.68), w.add(0.68), h))
    col = mix(col, deep.mul(mix(0.45, 0.9, Q.w)), rim)
    if (!cloud) return vec4(col, 1)
    const body = smoothstep(0.18, 0.85, saturate(dot(N, V)).add(n.r.sub(0.5).mul(0.55)))
    return vec4(col, body.mul(smoothstep(0, 0.1, Q.y)).mul(float(0.72).sub(Q.y.mul(Q.y).mul(0.66))).mul(veil(positionWorld).mul(0.86).oneMinus()))
  })() as never
  return m
}

export class Blobs {
  readonly inst: Inst
  readonly clouds: Inst
  private ps: P[]
  private next = 0

  constructor(cap: number, detail = 2) {
    const geo = new THREE.IcosahedronGeometry(1, detail)
    this.inst = new Inst(geo, ['bP', 'bD', 'bQ', 'bA', 'bB', 'bC'], cap + 60, material(false), 0)
    this.clouds = new Inst(geo, ['bP', 'bD', 'bQ', 'bA', 'bB', 'bC'], cap + 60, material(true), 1)
    this.ps = Array.from({ length: cap }, () => ({ on: false }) as P)
  }

  add(x: number, y: number, z: number, o: BlobSpec): void {
    const p = this.ps[this.next]!
    this.next = (this.next + 1) % this.ps.length
    Object.assign(p, CLEAR, o)
    p.x = x
    p.y = y
    p.z = z
    p.t = -(o.delay ?? 0)
    p.seed = Math.random() * 13
    p.on = true
  }

  /** How much smoke and dust stands between two points, 0..1. */
  veil(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
    const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1
    let sum = 0
    for (const p of this.ps) {
      if (!p.on || p.t < 0) continue
      const u = p.t / p.life, r = p.r0 + (p.r1 - p.r0) * u
      if (r < 0.15) continue
      const k = Math.min(1.03, Math.max(0.05, ((p.x - ax) * dx + (p.y - ay) * dy + (p.z - az) * dz) / l2))
      const x = ax + dx * k - p.x, y = ay + dy * k - p.y, z = az + dz * k - p.z, w = r + 0.45
      const d2 = x * x + y * y + z * z
      if (d2 < w * w) sum += Math.min(1, r) * (1 - u) * (1 - d2 / (w * w))
    }
    return Math.min(1, sum / 0.9)
  }

  /** Draw one blob for this frame only (things that follow a shot or a hand). u: age 0..1, cut: break-up 0..1. */
  now(x: number, y: number, z: number, r: number, pal: Pal, seed: number, amp = 0.35, flow = 0.5, heat = 0, dx = 0, dy = 1, dz = 0, stretch = 0, u = 0, cut = 0, lit = 0): void {
    const inst = lit > 0 ? this.clouds : this.inst
    const k = inst.slot()
    if (k < 0) return
    const a = inst.a
    // the teardrop shader needs a unit direction
    const l = Math.hypot(dx, dy, dz) || 1
    dx /= l
    dy /= l
    dz /= l
    a[k] = x
    a[k + 1] = y
    a[k + 2] = z
    a[k + 3] = r
    a[k + 4] = dx
    a[k + 5] = dy
    a[k + 6] = dz
    a[k + 7] = stretch
    a[k + 8] = seed
    a[k + 9] = u
    a[k + 10] = cut
    a[k + 11] = lit
    a[k + 12] = pal.core[0]
    a[k + 13] = pal.core[1]
    a[k + 14] = pal.core[2]
    a[k + 15] = amp
    a[k + 16] = pal.mid[0]
    a[k + 17] = pal.mid[1]
    a[k + 18] = pal.mid[2]
    a[k + 19] = flow
    a[k + 20] = pal.edge[0]
    a[k + 21] = pal.edge[1]
    a[k + 22] = pal.edge[2]
    a[k + 23] = heat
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
      p.vy! -= p.g! * dt
      const k = Math.exp(-p.drag! * dt)
      p.vx! *= k
      p.vy! *= k
      p.vz! *= k
      p.x += p.vx! * dt
      p.y += p.vy! * dt
      p.z += p.vz! * dt
      const pop = Math.min(1, u * 9)
      const r = (p.r0 + (p.r1 - p.r0) * (1 - (1 - u) * (1 - u))) * (0.45 + 0.55 * pop) 
      const h = p.hold!
      const w = u < h ? 0 : (u - h) / (1 - h)
      // fire breaks up; clouds shrink, or thin white shreds stay in the air
      const cut = u < h ? 0 : p.lit! > 0 ? 0 : 0.2 + 0.55 * w
      let dx = 0, dy = 1, dz = 0
      if (p.stretch! > 0) {
        const l = Math.hypot(p.vx!, p.vy!, p.vz!)
        if (l > 0.3) {
          dx = p.vx! / l
          dy = p.vy! / l
          dz = p.vz! / l
        }
      }
      this.now(p.x, p.y, p.z, r, p.pal, p.seed, p.amp, p.flow, p.heat, dx, dy, dz, p.stretch, u, cut, p.lit)
    }
  }
}
const CLEAR = { vx: 0, vy: 0, vz: 0, g: 0, drag: 0, lit: 0, amp: 0.35, flow: 0.45, heat: 0, stretch: 0, hold: 0.35, delay: 0 }
