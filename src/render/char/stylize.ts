// Anime stylisation of the CC0 MakeHuman head and torso, applied once when the bodies load.
// The exported .bin files are not changed. Every change depends on |x|, so the body stays mirror-symmetric.
// Head: softer planes (no nostril or lip creases in the toon bands), a smaller nose, a narrower jaw and chin,
// and normals blended toward a round head so the face shades as one clean surface.
// Torso (male only): a light V-taper, broader chest and narrower hips.
import { BONE_NAMES, type BoneName } from './rig'

type Data = {
  pos: Float32Array
  nrm: Float32Array
  joints: Uint16Array
  weights: Float32Array
  index: Uint16Array
  eyeY: number
  eyeX: number
  rest: (b: BoneName) => { x: number; y: number; z: number }
  male: boolean
}

const ss = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function stylizeBody(d: Data): { pos: Float32Array; nrm: Float32Array } {
  const pos = d.pos.slice(), nrm = d.nrm.slice()
  const nv = pos.length / 3
  const bone = (n: BoneName): number => BONE_NAMES.indexOf(n)
  const head = bone('head')
  const torso = new Set((['pelvis', 'spine_01', 'spine_02', 'spine_03', 'clavicle_l', 'clavicle_r'] as BoneName[]).map(bone))
  const weight = (i: number, has: (j: number) => boolean): number => {
    let w = 0
    for (let k = 0; k < 4; k++) if (has(d.joints[i * 4 + k]!)) w += d.weights[i * 4 + k]!
    return w
  }
  const headW = new Float32Array(nv)
  for (let i = 0; i < nv; i++) headW[i] = weight(i, j => j === head)

  // weld vertices split at seams, so smoothing and normals treat them as one
  const weld = new Int32Array(nv)
  const at = new Map<string, number>()
  for (let i = 0; i < nv; i++) {
    const k = `${Math.round(pos[i * 3]! * 1e5)},${Math.round(pos[i * 3 + 1]! * 1e5)},${Math.round(pos[i * 3 + 2]! * 1e5)}`
    const f = at.get(k)
    if (f === undefined) at.set(k, i)
    weld[i] = f ?? i
  }
  const nbr: Set<number>[] = Array.from({ length: nv }, () => new Set<number>())
  for (let t = 0; t < d.index.length; t += 3) {
    const tri = [weld[d.index[t]!]!, weld[d.index[t + 1]!]!, weld[d.index[t + 2]!]!]
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) nbr[tri[a]!]!.add(tri[b]!)
  }

  // 1. smooth the face (front of the head, below the brow)
  const faceW = (i: number): number => ss(0.5, 0.95, headW[i]!) * ss(0.0, -0.035, pos[i * 3 + 2]!) * (1 - ss(d.eyeY + 0.025, d.eyeY + 0.05, pos[i * 3 + 1]!))
  const face: [number, number][] = []
  for (let i = 0; i < nv; i++) if (weld[i] === i) { const w = faceW(i); if (w > 0.01 && nbr[i]!.size) face.push([i, w]) }
  for (let pass = 0; pass < 10; pass++) {
    const next: [number, number, number, number][] = []
    for (const [i, w] of face) {
      let x = 0, y = 0, z = 0
      for (const j of nbr[i]!) (x += pos[j * 3]!), (y += pos[j * 3 + 1]!), (z += pos[j * 3 + 2]!)
      const n = nbr[i]!.size
      // Taubin-style: alternate shrink and grow so the head keeps its size
      const k = (pass % 2 === 0 ? 0.6 : -0.45) * w
      next.push([i, pos[i * 3]! + (x / n - pos[i * 3]!) * k, pos[i * 3 + 1]! + (y / n - pos[i * 3 + 1]!) * k, pos[i * 3 + 2]! + (z / n - pos[i * 3 + 2]!) * k])
    }
    for (const [i, x, y, z] of next) (pos[i * 3] = x), (pos[i * 3 + 1] = y), (pos[i * 3 + 2] = z)
  }

  // 2. anime proportions: flatter small nose, narrow jaw and chin
  const cheek = surfaceZ(pos, headW, 0.032, d.eyeY - 0.038)
  for (let i = 0; i < nv; i++) {
    if (weld[i] !== i || headW[i]! < 0.3) continue
    const w = ss(0.3, 0.9, headW[i]!)
    const x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!
    const nose = ss(0.03, 0.012, Math.abs(x)) * ss(d.eyeY - 0.065, d.eyeY - 0.045, y) * (1 - ss(d.eyeY - 0.012, d.eyeY + 0.008, y))
    if (z < cheek && nose > 0) pos[i * 3 + 2] = z + (cheek - z) * 0.45 * nose * w
    const jaw = ss(d.eyeY - 0.015, d.eyeY - 0.095, y)
    pos[i * 3] = x * (1 - 0.13 * jaw * w)
  }

  // toes merge into one rounded front of the foot, so shoes read as shoes and not as painted feet
  const balls = new Set([bone('ball_l'), bone('ball_r')])
  const toes: [number, number][] = []
  for (let i = 0; i < nv; i++) if (weld[i] === i && nbr[i]!.size) { const w = weight(i, j => balls.has(j)); if (w > 0.15) toes.push([i, ss(0.15, 0.6, w)]) }
  for (let pass = 0; pass < 8; pass++) {
    const next = toes.map(([i, w]) => {
      let x = 0, y = 0, z = 0
      for (const j of nbr[i]!) (x += pos[j * 3]!), (y += pos[j * 3 + 1]!), (z += pos[j * 3 + 2]!)
      const n = nbr[i]!.size, k = 0.6 * w
      return [i, pos[i * 3]! + (x / n - pos[i * 3]!) * k, Math.max(0.004, pos[i * 3 + 1]! + (y / n - pos[i * 3 + 1]!) * k), pos[i * 3 + 2]! + (z / n - pos[i * 3 + 2]!) * k] as const
    })
    for (const [i, x, y, z] of next) (pos[i * 3] = x), (pos[i * 3 + 1] = y), (pos[i * 3 + 2] = z)
  }

  // 3. male V-taper
  if (d.male) {
    const hip = d.rest('pelvis').y, chest = d.rest('spine_03').y, neck = d.rest('neck_01').y
    for (let i = 0; i < nv; i++) {
      if (weld[i] !== i) continue
      const w = weight(i, j => torso.has(j))
      if (w <= 0) continue
      const y = pos[i * 3 + 1]!
      const wide = ss(hip + 0.12, chest + 0.02, y) * (1 - ss(neck - 0.04, neck + 0.02, y))
      const slim = (1 - ss(hip + 0.02, hip + 0.16, y)) * ss(hip - 0.2, hip - 0.06, y)
      pos[i * 3] = pos[i * 3]! * (1 + (0.07 * wide - 0.055 * slim) * w)
    }
  }
  for (let i = 0; i < nv; i++) if (weld[i] !== i) pos.set(pos.subarray(weld[i]! * 3, weld[i]! * 3 + 3), i * 3)

  // 4. normals: recompute on the changed areas, then round off the face for clean toon bands
  const acc = new Float32Array(nv * 3)
  for (let t = 0; t < d.index.length; t += 3) {
    const a = d.index[t]!, b = d.index[t + 1]!, c = d.index[t + 2]!
    const ux = pos[b * 3]! - pos[a * 3]!, uy = pos[b * 3 + 1]! - pos[a * 3 + 1]!, uz = pos[b * 3 + 2]! - pos[a * 3 + 2]!
    const vx = pos[c * 3]! - pos[a * 3]!, vy = pos[c * 3 + 1]! - pos[a * 3 + 1]!, vz = pos[c * 3 + 2]! - pos[a * 3 + 2]!
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) acc[weld[i]! * 3 + k] = acc[weld[i]! * 3 + k]! + n[k]!
  }
  const hz = d.rest('head').z
  for (let i = 0; i < nv; i++) {
    const j = weld[i]!
    let x = acc[j * 3]!, y = acc[j * 3 + 1]!, z = acc[j * 3 + 2]!
    let l = Math.hypot(x, y, z)
    if (l < 1e-12) continue
    ;(x /= l), (y /= l), (z /= l)
    const f = faceW(j) * 0.7
    if (f > 0) {
      let sx = pos[i * 3]!, sy = pos[i * 3 + 1]! - d.eyeY + 0.01, sz = pos[i * 3 + 2]! - hz
      const sl = Math.hypot(sx, sy, sz) || 1
      ;(sx /= sl), (sy /= sl), (sz /= sl)
      ;(x += (sx - x) * f), (y += (sy - y) * f), (z += (sz - z) * f)
      l = Math.hypot(x, y, z)
      ;(x /= l), (y /= l), (z /= l)
    }
    nrm[i * 3] = x
    nrm[i * 3 + 1] = y
    nrm[i * 3 + 2] = z
  }
  return { pos, nrm }
}

/** Front-most head surface near (±x, y). */
function surfaceZ(pos: Float32Array, headW: Float32Array, x: number, y: number): number {
  let z = 9
  for (let i = 0; i < pos.length / 3; i++)
    if (headW[i]! > 0.5 && Math.abs(Math.abs(pos[i * 3]!) - x) < 0.008 && Math.abs(pos[i * 3 + 1]! - y) < 0.008) z = Math.min(z, pos[i * 3 + 2]!)
  return z === 9 ? -0.08 : z
}
