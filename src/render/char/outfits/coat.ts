// Long coat skirt for the default (data) look on a MakeHuman body: a cloth tube from the waist down that hangs
// over both legs (a body-copy shell would split into two trouser legs). Outer surface, inner lining and rim,
// an open front that widens toward the hem, and a trim band on the hem and the front edges. Render only.
import * as THREE from 'three/webgpu'
import type { MHBody } from '../mhbody'
import { BONE_NAMES } from '../rig'
import { ids, ss, weightOn } from './shell'

export type CoatSpec = {
  /** top of the skirt (world y, at rest) and its length down from there */
  top: number
  len: number
  /** extra width at the hem, metres */
  flare: number
  /** half the front gap at the hem, radians (0 = closed) */
  open: number
  /** trim band height at the hem, metres (0 = none) */
  trim: number
  /** gap from the skin at the top, metres */
  gap?: number
  thick?: number
  /** extra room at height y over the skin (the trousers under the skirt: their puff), metres */
  pad?: (y: number) => number
}

export type CoatGeo = { outer: THREE.BufferGeometry; trim: THREE.BufferGeometry | null; inner: THREE.BufferGeometry }

const NA = 44 // columns round the body
const NR = 22 // rings from the top to the hem (close enough that the skirt does not cut in between rings)
const BINS = 72

/** Build the skirt. Angle 0 is the front (-z); positive angles turn toward +x. */
export function coatSkirt(mh: MHBody, s: CoatSpec): CoatGeo {
  const r = mh.rest
  const gap = s.gap ?? 0.03
  const thick = s.thick ?? 0.006
  const cx = r.pelvis.x
  const cz = r.pelvis.z
  const lower = ids('pelvis', 'spine_01', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r')
  const armB = ids('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r')
  const n = mh.pos.length / 3

  // body radius per ring and angle bin
  const ringR: number[][] = []
  for (let j = 0; j <= NR; j++) {
    const h = s.top - (s.len * j) / NR
    const bin = new Array<number>(BINS).fill(-1)
    for (let i = 0; i < n; i++) {
      const y = mh.pos[i * 3 + 1]!
      if (Math.abs(y - h) > 0.03) continue
      if (weightOn(mh, i, armB) > 0.2 || weightOn(mh, i, lower) < 0.5) continue
      const dx = mh.pos[i * 3]! - cx, dz = mh.pos[i * 3 + 2]! - cz
      let a = Math.atan2(dx, -dz)
      if (a < 0) a += Math.PI * 2
      const b = Math.floor((a / (Math.PI * 2)) * BINS) % BINS
      bin[b] = Math.max(bin[b]!, Math.hypot(dx, dz))
    }
    // empty bins (between the legs): the nearest filled neighbours, interpolated round the ring
    const filled = bin.map((v, k) => (v > 0 ? k : -1)).filter(k => k >= 0)
    const out = bin.slice()
    if (filled.length === 0) out.fill(0.15)
    else
      for (let k = 0; k < BINS; k++) {
        if (bin[k]! > 0) continue
        let pa = k, na = k, dp = 0, dn = 0
        while (bin[pa]! <= 0) { pa = (pa - 1 + BINS) % BINS; dp++ }
        while (bin[na]! <= 0) { na = (na + 1) % BINS; dn++ }
        out[k] = (bin[pa]! * dn + bin[na]! * dp) / (dp + dn)
      }
    ringR.push(out)
  }
  // hang: what each ring needs (skin + gap + trousers), never inside the ring above it; then smoothed round the
  // ring AND down the skirt, never below the need. Smoothing only round the ring left kinks between rings (the
  // ring-above rule) that the toon shading drew as dark stripes. The flare is added once at the end.
  const need = ringR.map((row, j) => row.map(v => v + gap + (s.pad?.(s.top - (s.len * j) / NR) ?? 0)))
  let R = need.map(row => row.slice())
  for (let j = 1; j <= NR; j++) R[j] = R[j]!.map((v, k) => Math.max(v, R[j - 1]![k]!))
  for (let it = 0; it < 8; it++) {
    R = R.map((row, j) =>
      row.map((v, k) => {
        const round = (row[(k - 1 + BINS) % BINS]! + 2 * v + row[(k + 1) % BINS]!) / 4
        // down the skirt: the hem keeps its own value below (no ring under it)
        const down = j > 0 && j < NR ? (R[j - 1]![k]! + 2 * v + R[j + 1]![k]!) / 4 : v
        return Math.max(need[j]![k]!, (round + down) / 2)
      }),
    )
  }
  // the flare goes to the front and the back; little at the sides, where the hands hang and swing
  for (let j = 0; j <= NR; j++) ringR[j] = R[j]!.map((v, k) => v + s.flare * Math.pow(j / NR, 1.4) * (0.25 + 0.75 * Math.cos(((k + 0.5) / BINS) * Math.PI * 2) ** 2))
  const radiusAt = (j: number, a: number): number => {
    const f = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * BINS
    const k0 = Math.floor(f) % BINS, k1 = (k0 + 1) % BINS, u = f - Math.floor(f)
    return ringR[j]![k0]! * (1 - u) + ringR[j]![k1]! * u
  }

  // grid: (NR+1) rings x (NA+1) columns, the columns spread over the closed part of the ring
  const pelvis = BONE_NAMES.indexOf('pelvis')
  const tl = BONE_NAMES.indexOf('thigh_l'), tr = BONE_NAMES.indexOf('thigh_r')
  const W = NA + 1
  const posO: number[] = [], posI: number[] = [], si: number[] = [], sw: number[] = []
  // a leg's axis at height h (rest): the skirt near a leg follows that thigh
  const legAt = (sd: 'l' | 'r', h: number): THREE.Vector2 => {
    const a = r[`thigh_${sd}`], b = r[`calf_${sd}`]
    const u = Math.min(1, Math.max(0, (a.y - h) / (a.y - b.y)))
    return new THREE.Vector2(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u)
  }
  for (let j = 0; j <= NR; j++) {
    const t = j / NR
    const h = s.top - s.len * t
    // the front opens from the top (a narrow gap at the waist) and widens to s.open at the hem
    const half = s.open * (0.35 + 0.65 * Math.pow(t, 0.8))
    const Ll = legAt('l', h), Lr = legAt('r', h)
    for (let k = 0; k <= NA; k++) {
      const a = half + ((Math.PI * 2 - 2 * half) * k) / NA
      const R = radiusAt(j, a)
      const sx = Math.sin(a), cz2 = -Math.cos(a)
      posO.push(cx + sx * R, h, cz + cz2 * R)
      posI.push(cx + sx * (R - thick), h, cz + cz2 * (R - thick))
      // pelvis at the top; lower down the cloth follows the thighs, shared by how near each leg is: the panel in
      // front of (or behind) a leg goes with it, the middle goes half way between the legs (it stretches, the legs
      // do not pass through it)
      const px = cx + sx * R, pz = cz + cz2 * R
      const dl = Math.hypot(px - Ll.x, pz - Ll.y), dr = Math.hypot(px - Lr.x, pz - Lr.y)
      const share = 0.85 * ss(0.05, 0.7, t)
      const near = Math.pow(dr, 2) / (Math.pow(dl, 2) + Math.pow(dr, 2))
      const wl = share * near
      const wr = share * (1 - near)
      si.push(pelvis, tl, tr, 0)
      sw.push(1 - wl - wr, wl, wr, 0)
    }
  }
  const trimFrom = s.trim > 0 ? 1 - s.trim / s.len : 2
  const body: number[] = [], trim: number[] = [], bodyIn: number[] = []
  for (let j = 0; j < NR; j++)
    for (let k = 0; k < NA; k++) {
      const a = j * W + k, b = a + 1, c = a + W, d = c + 1
      // trim: the hem band and the two front edges below the top
      const edge = s.open > 0 && j > 0 && (k === 0 || k === NA - 1)
      const dst = (j + 0.5) / NR >= trimFrom || edge ? trim : body
      // outer faces out (away from the body), the lining faces in
      dst.push(a, b, c, b, d, c)
      bodyIn.push(a, c, b, b, c, d)
    }
  const attrs = (pos: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
    return g
  }
  // outer: one surface for smooth normals, split by index into cloth and trim
  const full = attrs(posO)
  full.setIndex([...body, ...trim])
  full.computeVertexNormals()
  const split = (idx: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry()
    for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, full.getAttribute(k))
    g.setIndex(idx)
    return g
  }
  // inner lining plus the rim (hem and front edges) joining it to the outer surface
  const inner = attrs([...posI, ...posO])
  const off = posI.length / 3
  const rim: number[] = []
  const quad = (i0: number, i1: number): void => {
    rim.push(i0, off + i0, i1, i1, off + i0, off + i1)
  }
  for (let k = 0; k < NA; k++) quad(NR * W + k + 1, NR * W + k)
  if (s.open > 0)
    for (let j = 0; j < NR; j++) {
      quad(j * W, (j + 1) * W)
      quad((j + 1) * W + NA, j * W + NA)
    }
  inner.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([...si, ...si], 4))
  inner.setAttribute('skinWeight', new THREE.Float32BufferAttribute([...sw, ...sw], 4))
  inner.setIndex([...bodyIn, ...rim])
  inner.computeVertexNormals()
  return { outer: split(body), trim: trim.length ? split(trim) : null, inner }
}
