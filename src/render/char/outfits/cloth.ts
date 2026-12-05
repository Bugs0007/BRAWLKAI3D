// Spring cloth for outfits: jacket hem, sash tails, scarf tails. A small Verlet sheet per piece:
// the top row is pinned to points that move with the skinned body, the rest hangs with gravity,
// follows the body (a soft pull toward its skinned rest shape) and is pushed out of capsules round
// the body bones, so it never passes through. Render only: real-time dt, never touches the sim.
import * as THREE from 'three/webgpu'
import type { MHBody } from '../mhbody'
import { BONE_NAMES, type BoneName, type Rig } from '../rig'
import { weightOn, ids } from './shell'

/** A point carried by the body: rest position plus up to 4 bone weights (same skinning as the meshes). */
export type Carried = { rest: THREE.Vector3; j: number[]; w: number[] }

const tm = new THREE.Vector3()
/** World position of a carried point now (bone world matrix * inverse bind (= minus rest) * point). */
export function carry(rig: Rig, c: Carried, out: THREE.Vector3): THREE.Vector3 {
  out.set(0, 0, 0)
  for (let k = 0; k < c.j.length; k++) {
    const w = c.w[k]!
    if (w <= 0) continue
    const bn = BONE_NAMES[c.j[k]!]!
    tm.copy(c.rest).sub(rig.rest[bn]).applyMatrix4(rig.bones[bn].matrixWorld)
    out.addScaledVector(tm, w)
  }
  return out
}

/** Carried point at a body vertex (pushed out along its normal by `out`). */
export function carriedAt(mh: MHBody, i: number, out = 0): Carried {
  const rest = new THREE.Vector3(mh.pos[i * 3]! + mh.nrm[i * 3]! * out, mh.pos[i * 3 + 1]! + mh.nrm[i * 3 + 1]! * out, mh.pos[i * 3 + 2]! + mh.nrm[i * 3 + 2]! * out)
  const j: number[] = [], w: number[] = []
  for (let k = 0; k < 4; k++) if (mh.weights[i * 4 + k]! > 0) (j.push(mh.joints[i * 4 + k]!), w.push(mh.weights[i * 4 + k]!))
  return { rest, j, w }
}

/** The body vertex furthest out in a horizontal direction at height y (a slab of +-h). */
export function surfaceAt(mh: MHBody, y: number, dir: THREE.Vector3, h = 0.012, skip?: (i: number) => boolean): number {
  let best = -1, bd = -Infinity
  const cx = 0, cz = mh.rest.pelvis.z
  for (let i = 0; i < mh.pos.length / 3; i++) {
    if (Math.abs(mh.pos[i * 3 + 1]! - y) > h || skip?.(i)) continue
    const d = (mh.pos[i * 3]! - cx) * dir.x + (mh.pos[i * 3 + 2]! - cz) * dir.z
    if (d > bd) (bd = d), (best = i)
  }
  return best
}

// ---- collision capsules ------------------------------------------------------------------

type Capsule = { a: BoneName; b: BoneName; r: number; pa: THREE.Vector3; pb: THREE.Vector3 }

/** Capsules round the body bones, radii measured from the skin (a high percentile of the distances). */
export function bodyCapsules(mh: MHBody): Capsule[] {
  const segs: [BoneName, BoneName, BoneName[], number][] = [
    ['pelvis', 'spine_02', ['pelvis', 'spine_01'], 0.3],
    ['spine_02', 'neck_01', ['spine_02', 'spine_03'], 0.45],
    ['neck_01', 'head', ['neck_01'], 0.8],
  ]
  for (const s of ['l', 'r'] as const) {
    segs.push([`thigh_${s}`, `calf_${s}`, [`thigh_${s}`], 0.8], [`calf_${s}`, `foot_${s}`, [`calf_${s}`], 0.85])
    segs.push([`upperarm_${s}`, `lowerarm_${s}`, [`upperarm_${s}`], 0.85], [`lowerarm_${s}`, `hand_${s}`, [`lowerarm_${s}`], 0.85])
  }
  const v = new THREE.Vector3(), cl = new THREE.Vector3()
  return segs.map(([a, b, owners, pct]) => {
    const A = mh.rest[a], B = mh.rest[b]
    const bi = ids(...owners)
    const d: number[] = []
    const seg = new THREE.Line3(A, B)
    for (let i = 0; i < mh.pos.length / 3; i++) {
      if (weightOn(mh, i, bi) < 0.6) continue
      v.set(mh.pos[i * 3]!, mh.pos[i * 3 + 1]!, mh.pos[i * 3 + 2]!)
      seg.closestPointToPoint(v, true, cl)
      d.push(cl.distanceTo(v))
    }
    d.sort((x, y) => x - y)
    return { a, b, r: d.length ? d[Math.floor(d.length * pct)]! : 0.05, pa: new THREE.Vector3(), pb: new THREE.Vector3() }
  })
}

// ---- the sheet ---------------------------------------------------------------------------

export type SheetSpec = {
  /** rest positions, rows x cols (row 0 is pinned) */
  rest: THREE.Vector3[][]
  /** pinned top row: carried points */
  pins: Carried[]
  /** carried rest point per particle (for the follow pull); same layout as rest */
  follow: Carried[][]
  /** follow pull per second (0 = free) */
  follow0: number
  /** cross-links between neighbouring columns (a sheet); false = independent strands (a ribbon of one column) */
  cross: boolean
  /** rendered width of a one-column ribbon (metres); unused for sheets */
  width?: number
  /** side direction of a ribbon at rest (carried by the pin's bones) */
  side?: THREE.Vector3
  thick: number
  /** closed sheet: the last column links to the first */
  wrap?: boolean
  mat: THREE.Material
  /** particle radius against the capsules */
  margin?: number
  damping?: number
  /** narrow the ribbon toward the tip (1 = no taper) */
  taper?: number
}

const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x1a1014, side: THREE.BackSide })
const G = new THREE.Vector3(0, -9.8, 0)

export class Sheet {
  readonly rows: number
  readonly cols: number
  readonly mesh: THREE.Mesh
  readonly outline: THREE.Mesh
  private p: THREE.Vector3[]
  private q: THREE.Vector3[]
  private links: [number, number, number, number][] = [] // a, b, rest length, stiffness
  private started = false
  private renderCols: number
  private lastRoot = new THREE.Vector3()

  constructor(private rig: Rig, private caps: Capsule[], private s: SheetSpec) {
    this.rows = s.rest.length
    this.cols = s.rest[0]!.length
    this.p = s.rest.flat().map(v => v.clone())
    this.q = this.p.map(v => v.clone())
    const at = (r: number, c: number): number => r * this.cols + c
    const link = (a: number, b: number, k: number): void => {
      this.links.push([a, b, this.p[a]!.distanceTo(this.p[b]!), k])
    }
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        if (r + 1 < this.rows) link(at(r, c), at(r + 1, c), 1)
        if (r + 2 < this.rows) link(at(r, c), at(r + 2, c), 0.35)
        if (s.cross) {
          const cn = s.wrap ? (c + 1) % this.cols : c + 1
          if (cn < this.cols && cn !== c) {
            link(at(r, c), at(r, cn), 0.9)
            if (r + 1 < this.rows) link(at(r, c), at(r + 1, cn), 0.4)
          }
        }
      }
    // render grid: a sheet renders its particles; a ribbon renders 2 columns (centre +- half width)
    this.renderCols = s.cross ? this.cols + (s.wrap ? 1 : 0) : 2
    const geo = this.buildGeometry()
    this.mesh = new THREE.Mesh(geo, s.mat)
    this.mesh.castShadow = true
    this.mesh.frustumCulled = false
    const og = new THREE.BufferGeometry()
    og.setIndex(geo.getIndex())
    og.setAttribute('position', (geo.getAttribute('position') as THREE.BufferAttribute).clone())
    this.outline = new THREE.Mesh(og, OUTLINE)
    this.outline.frustumCulled = false
  }

  /** Index layout: front grid, back grid, rim quads round the border. */
  private buildGeometry(): THREE.BufferGeometry {
    const R = this.rows, C = this.renderCols, N = R * C
    const border: [number, number][] = []
    for (let c = 0; c < C - 1; c++) border.push([c, c + 1], [(R - 1) * C + c + 1, (R - 1) * C + c])
    for (let r = 0; r < R - 1; r++) border.push([(r + 1) * C, r * C], [r * C + C - 1, (r + 1) * C + C - 1])
    this.border = border
    const total = N * 2 + border.length * 4
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(total * 3), 3))
    const idx: number[] = []
    for (let r = 0; r < R - 1; r++)
      for (let c = 0; c < C - 1; c++) {
        const a = r * C + c, b = a + 1, d = a + C, e = d + 1
        idx.push(a, d, b, b, d, e) // front
        idx.push(N + a, N + b, N + d, N + b, N + e, N + d) // back
      }
    border.forEach((_, k) => {
      const o = N * 2 + k * 4
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
    })
    g.setIndex(idx)
    return g
  }
  private border: [number, number][] = []

  /** Put every particle at its carried rest place (first frame, teleports). */
  reset(): void {
    const v = new THREE.Vector3()
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        carry(this.rig, this.s.follow[r]![c]!, v)
        this.p[r * this.cols + c]!.copy(v)
        this.q[r * this.cols + c]!.copy(v)
      }
    this.started = true
  }

  update(dt: number): void {
    const rig = this.rig
    rig.root.updateMatrixWorld(true)
    const rootPos = new THREE.Vector3().setFromMatrixPosition(rig.root.matrixWorld)
    if (!this.started || rootPos.distanceTo(this.lastRoot) > 1.5) this.reset()
    this.lastRoot.copy(rootPos)
    for (const c of this.caps) {
      c.pa.setFromMatrixPosition(rig.bones[c.a].matrixWorld)
      c.pb.setFromMatrixPosition(rig.bones[c.b].matrixWorld)
    }
    const scale = rig.root.getWorldScale(new THREE.Vector3()).x
    const steps = Math.min(6, Math.max(1, Math.ceil(dt / (1 / 120))))
    const h = Math.min(dt, 0.05) / steps
    const damp = this.s.damping ?? 0.985
    const tmp = new THREE.Vector3(), cl = new THREE.Vector3(), d = new THREE.Vector3()
    const line = new THREE.Line3()
    const pull = 1 - Math.exp(-this.s.follow0 * h)
    const margin = (this.s.margin ?? 0.012) * scale
    for (let st = 0; st < steps; st++) {
      for (let c = 0; c < this.cols; c++) carry(rig, this.s.pins[c]!, this.p[c]!)
      for (let c = 0; c < this.cols; c++) this.q[c]!.copy(this.p[c]!)
      for (let i = this.cols; i < this.p.length; i++) {
        const p = this.p[i]!, q = this.q[i]!
        tmp.subVectors(p, q).multiplyScalar(damp)
        q.copy(p)
        p.add(tmp).addScaledVector(G, h * h)
        if (pull > 0) {
          carry(rig, this.s.follow[Math.floor(i / this.cols)]![i % this.cols]!, d)
          p.lerp(d, pull)
        }
      }
      for (let it = 0; it < 4; it++) {
        for (const [a, b, len, k] of this.links) {
          const pa = this.p[a]!, pb = this.p[b]!
          d.subVectors(pb, pa)
          const L = d.length() || 1e-6
          const diff = ((L - len * scale) / L) * k
          const fa = a < this.cols ? 0 : b < this.cols ? 1 : 0.5
          const fb = b < this.cols ? 0 : a < this.cols ? 1 : 0.5
          pa.addScaledVector(d, diff * fa)
          pb.addScaledVector(d, -diff * fb)
        }
        for (let i = this.cols; i < this.p.length; i++) {
          const p = this.p[i]!
          for (const c of this.caps) {
            line.set(c.pa, c.pb).closestPointToPoint(p, true, cl)
            d.subVectors(p, cl)
            const r = c.r * scale + margin
            const L = d.length()
            if (L < r && L > 1e-6) p.addScaledVector(d, (r - L) / L)
          }
        }
      }
    }
    this.draw()
  }

  private draw(): void {
    const R = this.rows, C = this.renderCols, N = R * C
    const inv = this.rig.root.matrixWorld.clone().invert()
    const ctr: THREE.Vector3[] = []
    if (this.s.cross) {
      for (let r = 0; r < R; r++)
        for (let c = 0; c < C; c++) ctr.push(this.p[r * this.cols + (c % this.cols)]!.clone().applyMatrix4(inv))
    } else {
      // ribbon: side direction carried by the pin's bones, kept square to the strand
      const pin = this.s.pins[0]!
      const sideW = new THREE.Vector3()
      const a = carry(this.rig, pin, new THREE.Vector3())
      const b = carry(this.rig, { ...pin, rest: pin.rest.clone().add(this.s.side ?? new THREE.Vector3(1, 0, 0)) }, new THREE.Vector3())
      sideW.subVectors(b, a).normalize()
      for (let r = 0; r < R; r++) {
        const p = this.p[r]!
        const nx = this.p[Math.min(R - 1, r + 1)]!, pv = this.p[Math.max(0, r - 1)]!
        const tan = new THREE.Vector3().subVectors(nx, pv).normalize()
        const sd = sideW.clone().addScaledVector(tan, -sideW.dot(tan)).normalize()
        const w = ((this.s.width ?? 0.06) / 2) * (1 - (1 - (this.s.taper ?? 1)) * (r / (R - 1)))
        ctr.push(p.clone().addScaledVector(sd, -w).applyMatrix4(inv), p.clone().addScaledVector(sd, w).applyMatrix4(inv))
      }
    }
    // normals of the mid surface by finite differences; flip the whole sheet to face away from the body
    const nrm: THREE.Vector3[] = []
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++) {
        const du = new THREE.Vector3().subVectors(ctr[r * C + Math.min(C - 1, c + 1)]!, ctr[r * C + Math.max(0, c - 1)]!)
        const dv = new THREE.Vector3().subVectors(ctr[Math.min(R - 1, r + 1) * C + c]!, ctr[Math.max(0, r - 1) * C + c]!)
        nrm.push(dv.cross(du).normalize())
      }
    const pelvis = this.rig.bones.pelvis.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)
    const chest = this.rig.bones.spine_03.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv)
    let sgn = 0
    for (let k = 0; k < ctr.length; k++) {
      const axis = new THREE.Line3(pelvis, chest).closestPointToPoint(ctr[k]!, false, new THREE.Vector3())
      sgn += nrm[k]!.dot(ctr[k]!.clone().sub(axis))
    }
    if (sgn < 0) for (const n of nrm) n.negate()
    const pos = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute
    const th = this.s.thick / 2
    for (let k = 0; k < N; k++) {
      const c = ctr[k]!, n = nrm[k]!
      pos.setXYZ(k, c.x + n.x * th, c.y + n.y * th, c.z + n.z * th)
      pos.setXYZ(N + k, c.x - n.x * th, c.y - n.y * th, c.z - n.z * th)
    }
    this.border.forEach(([a, b], k) => {
      const o = N * 2 + k * 4
      pos.setXYZ(o, pos.getX(a), pos.getY(a), pos.getZ(a))
      pos.setXYZ(o + 1, pos.getX(b), pos.getY(b), pos.getZ(b))
      pos.setXYZ(o + 2, pos.getX(N + b), pos.getY(N + b), pos.getZ(N + b))
      pos.setXYZ(o + 3, pos.getX(N + a), pos.getY(N + a), pos.getZ(N + a))
    })
    // front faces wind toward the flipped normal: when flipped, swap the meaning by mirroring the sheet faces
    pos.needsUpdate = true
    this.mesh.geometry.computeVertexNormals()
    this.mesh.geometry.computeBoundingSphere()
    // outline hull: every vertex pushed out along its normal
    const nr = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute
    const op = this.outline.geometry.getAttribute('position') as THREE.BufferAttribute
    const w = 0.0045
    for (let k = 0; k < pos.count; k++) op.setXYZ(k, pos.getX(k) + nr.getX(k) * w, pos.getY(k) + nr.getY(k) * w, pos.getZ(k) + nr.getZ(k) * w)
    op.needsUpdate = true
  }
}
