// Clothing shells with real thickness, cut from the MakeHuman body mesh (so they always fit).
// Outer surface (gap from the skin, folds as geometry), inner surface (facing in) and a rim
// along every open edge, so collars, cuffs and hems show the cloth thickness.
// Skin weights: copied from the body, then refined (smoothed where the cloth is loose, overridden by region).
// Render only.
import * as THREE from 'three/webgpu'
import type { MHBody } from '../mhbody'
import { BONE_NAMES, type BoneName } from '../rig'

export const NB = BONE_NAMES.length
export const ids = (...names: BoneName[]): number[] => names.map(n => BONE_NAMES.indexOf(n))

/** Weight of vertex i on the given bones. */
export function weightOn(mh: MHBody, i: number, bones: readonly number[]): number {
  let w = 0
  for (let k = 0; k < 4; k++) if (bones.includes(mh.joints[i * 4 + k]!)) w += mh.weights[i * 4 + k]!
  return w
}

export const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export type ShellSpec = {
  /**
   * Where the cloth is: >= 0 inside, < 0 outside, for body vertex i. Triangles that cross the edge are cut
   * where the field is 0 (interpolated), so collars, cuffs and hems are clean lines, not the mesh's stair steps.
   * Use distances in metres where possible (y - hemY, openHalf - |x|).
   */
  field: (i: number) => number
  /** gap from the skin in metres at body vertex i (asked for every vertex next to the cloth too) */
  off: (i: number) => number
  /** cloth thickness (metres) */
  thick: number
  /** 0..1 per vertex: how much to smooth the weights (loose cloth does not pinch at the joints) */
  smooth?: (i: number) => number
  /** hand-set weights for a vertex (bone index, weight)[]; null keeps the (smoothed) body weights */
  weights?: (i: number) => [number, number][] | null
}

export type Shell = { outer: THREE.BufferGeometry; inner: THREE.BufferGeometry }

/** Build one cloth shell. null when no triangle is selected. */
export function clothShell(mh: MHBody, s: ShellSpec): Shell | null {
  const nv = mh.pos.length / 3
  const F = new Float32Array(nv)
  for (let i = 0; i < nv; i++) F[i] = s.field(i)
  // vertices of the cut mesh: a body vertex (b = -1) or a point on the edge a-b at t
  const srcA: number[] = [], srcB: number[] = [], srcT: number[] = []
  const vmap = new Map<number, number>()
  const vert = (a: number): number => {
    let j = vmap.get(a)
    if (j === undefined) (j = srcA.length), vmap.set(a, j), srcA.push(a), srcB.push(-1), srcT.push(0)
    return j
  }
  const cut = (a: number, b: number): number => {
    const key = -1 - (Math.min(a, b) * nv + Math.max(a, b))
    let j = vmap.get(key)
    if (j === undefined) {
      const lo = Math.min(a, b), hi = Math.max(a, b)
      const t = F[lo]! / (F[lo]! - F[hi]!)
      j = srcA.length
      vmap.set(key, j)
      srcA.push(lo), srcB.push(hi), srcT.push(Math.max(0, Math.min(1, t)))
    }
    return j
  }
  const tri: number[] = []
  for (let t = 0; t < mh.index.length; t += 3) {
    const v = [mh.index[t]!, mh.index[t + 1]!, mh.index[t + 2]!]
    const inside = v.map(i => F[i]! >= 0)
    const nIn = inside.filter(Boolean).length
    if (nIn === 0) continue
    if (nIn === 3) {
      tri.push(vert(v[0]!), vert(v[1]!), vert(v[2]!))
      continue
    }
    // rotate so the odd one out is first, keeping the winding
    let k = 0
    if (nIn === 1) k = inside.indexOf(true)
    else k = inside.indexOf(false)
    const a = v[k]!, b = v[(k + 1) % 3]!, c = v[(k + 2) % 3]!
    if (nIn === 1) tri.push(vert(a), cut(a, b), cut(a, c))
    else {
      const ab = cut(a, b), ac = cut(a, c)
      tri.push(ab, vert(b), vert(c), ab, vert(c), ac)
    }
  }
  if (!tri.length) return null
  const n = srcA.length
  const mixv = (f: (i: number) => number, j: number): number => (srcB[j]! < 0 ? f(srcA[j]!) : f(srcA[j]!) * (1 - srcT[j]!) + f(srcB[j]!) * srcT[j]!)
  const offCache = new Map<number, number>()
  const offOf = (i: number): number => {
    let o = offCache.get(i)
    if (o === undefined) offCache.set(i, (o = Math.max(0, s.off(i))))
    return o
  }

  // ---- weights: dense copy (interpolated on cut edges), smoothing over mesh neighbours, region overrides
  const W = new Float32Array(n * NB)
  for (let j = 0; j < n; j++) {
    const ends: [number, number][] = srcB[j]! < 0 ? [[srcA[j]!, 1]] : [[srcA[j]!, 1 - srcT[j]!], [srcB[j]!, srcT[j]!]]
    for (const [i, f] of ends) for (let k = 0; k < 4; k++) W[j * NB + mh.joints[i * 4 + k]!]! += mh.weights[i * 4 + k]! * f
  }
  if (s.smooth) {
    const amt = new Float32Array(n)
    let any = false
    for (let j = 0; j < n; j++) {
      amt[j] = Math.max(0, Math.min(1, mixv(s.smooth, j)))
      if (amt[j]! > 0) any = true
    }
    if (any) {
      const nbr: Set<number>[] = Array.from({ length: n }, () => new Set<number>())
      for (let t = 0; t < tri.length; t += 3) {
        const a = tri[t]!, b = tri[t + 1]!, c = tri[t + 2]!
        nbr[a]!.add(b).add(c)
        nbr[b]!.add(a).add(c)
        nbr[c]!.add(a).add(b)
      }
      const tmp = new Float32Array(n * NB)
      for (let it = 0; it < 6; it++) {
        tmp.set(W)
        for (let j = 0; j < n; j++) {
          const a = amt[j]! * 0.5
          if (a <= 0 || !nbr[j]!.size) continue
          const inv = 1 / nbr[j]!.size
          for (let b = 0; b < NB; b++) {
            let avg = 0
            for (const q of nbr[j]!) avg += tmp[q * NB + b]!
            W[j * NB + b] = tmp[j * NB + b]! * (1 - a) + avg * inv * a
          }
        }
      }
    }
  }
  const si = new Uint16Array(n * 4)
  const sw = new Float32Array(n * 4)
  const order = Array.from({ length: NB }, (_, b) => b)
  for (let j = 0; j < n; j++) {
    const set = s.weights?.(srcB[j]! >= 0 && srcT[j]! > 0.5 ? srcB[j]! : srcA[j]!)
    const pairs: [number, number][] = set ?? order.map(b => [b, W[j * NB + b]!] as [number, number]).sort((x, y) => y[1] - x[1]).slice(0, 4)
    const sum = pairs.reduce((a, p) => a + p[1], 0) || 1
    for (let k = 0; k < 4; k++) {
      const p = pairs[k]
      si[j * 4 + k] = p ? p[0] : 0
      sw[j * 4 + k] = p ? p[1] / sum : 0
    }
  }

  // ---- outer and inner surfaces
  const po = new Float32Array(n * 3)
  const pi = new Float32Array(n * 3)
  const nr = new THREE.Vector3()
  for (let j = 0; j < n; j++) {
    const a = srcA[j]!, b = srcB[j]!, t = srcT[j]!
    const o = mixv(offOf, j)
    if (b < 0) nr.fromArray(mh.nrm, a * 3)
    else nr.fromArray(mh.nrm, a * 3).multiplyScalar(1 - t).add(new THREE.Vector3().fromArray(mh.nrm, b * 3).multiplyScalar(t)).normalize()
    for (let d = 0; d < 3; d++) {
      const p = b < 0 ? mh.pos[a * 3 + d]! : mh.pos[a * 3 + d]! * (1 - t) + mh.pos[b * 3 + d]! * t
      po[j * 3 + d] = p + nr.getComponent(d) * o
      pi[j * 3 + d] = p + nr.getComponent(d) * Math.max(0.0005, o - s.thick)
    }
  }
  const outer = new THREE.BufferGeometry()
  outer.setAttribute('position', new THREE.BufferAttribute(po, 3))
  outer.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
  outer.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
  outer.setIndex(tri)
  outer.computeVertexNormals() // from the folded surface, so the folds shade

  // inner: reversed winding, normals pointing in. Rim: a quad per open edge, own vertices (hard edge).
  const on = outer.getAttribute('normal') as THREE.BufferAttribute
  const edges = new Map<number, [number, number, number]>() // key -> [a, b, count]
  for (let t = 0; t < tri.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = tri[t + e]!, b = tri[t + ((e + 1) % 3)]!
      const key = Math.min(a, b) * n + Math.max(a, b)
      const ex = edges.get(key)
      if (ex) ex[2]++
      else edges.set(key, [a, b, 1])
    }
  const open = [...edges.values()].filter(e => e[2] === 1)
  const total = n + open.length * 4
  const P = new Float32Array(total * 3)
  const N = new Float32Array(total * 3)
  const SI = new Uint16Array(total * 4)
  const SW = new Float32Array(total * 4)
  P.set(pi)
  for (let j = 0; j < n; j++) for (let d = 0; d < 3; d++) N[j * 3 + d] = -on.getComponent(j, d)
  SI.set(si)
  SW.set(sw)
  const idx: number[] = []
  for (let t = 0; t < tri.length; t += 3) idx.push(tri[t]!, tri[t + 2]!, tri[t + 1]!)
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), fn = new THREE.Vector3()
  open.forEach(([a, b], k) => {
    const base = n + k * 4
    A.fromArray(po, a * 3)
    B.fromArray(po, b * 3)
    C.fromArray(pi, b * 3)
    D.fromArray(pi, a * 3)
    // the edge runs a -> b in an outer triangle: (b - a) x (outer normal) points away from that triangle
    fn.subVectors(B, A).cross(A.clone().set(on.getX(a) + on.getX(b), on.getY(a) + on.getY(b), on.getZ(a) + on.getZ(b))).normalize()
    const quad = [A, B, C, D]
    const vi = [a, b, b, a]
    quad.forEach((v, q) => {
      v.toArray(P, (base + q) * 3)
      fn.toArray(N, (base + q) * 3)
      for (let w = 0; w < 4; w++) {
        SI[(base + q) * 4 + w] = si[vi[q]! * 4 + w]!
        SW[(base + q) * 4 + w] = sw[vi[q]! * 4 + w]!
      }
    })
    // winding so the face normal matches fn
    const geoN = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A))
    if (geoN.dot(fn) >= 0) idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    else idx.push(base, base + 2, base + 1, base, base + 3, base + 2)
  })
  const inner = new THREE.BufferGeometry()
  inner.setAttribute('position', new THREE.BufferAttribute(P, 3))
  inner.setAttribute('normal', new THREE.BufferAttribute(N, 3))
  inner.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4))
  inner.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4))
  inner.setIndex(idx)
  return { outer, inner }
}

/** Position of a limb point along a bone (0 at the bone, 1 at the child) and its angle round the bone. */
export function alongBone(mh: MHBody, i: number, bone: BoneName, child: BoneName): { t: number; ang: number; len: number } {
  const a = mh.rest[bone], c = mh.rest[child]
  const ax = c.clone().sub(a)
  const len = ax.length()
  ax.divideScalar(len)
  const v = new THREE.Vector3(mh.pos[i * 3]! - a.x, mh.pos[i * 3 + 1]! - a.y, mh.pos[i * 3 + 2]! - a.z)
  const t = v.dot(ax)
  v.addScaledVector(ax, -t)
  const u = Math.abs(ax.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)
  const e1 = u.clone().addScaledVector(ax, -u.dot(ax)).normalize()
  const e2 = ax.clone().cross(e1)
  return { t: t / len, ang: Math.atan2(v.dot(e2), v.dot(e1)), len }
}

/** Fold ridges: soft rings across a limb or the waist, wobbling with the angle so they do not look machined. */
export function foldRidge(along: number, ang: number, wave: number, seed: number): number {
  const s = Math.sin(along / wave * Math.PI * 2 + Math.sin(ang * 2 + seed) * 1.3 + seed)
  return Math.max(0, s) ** 2
}
