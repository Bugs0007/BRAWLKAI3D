// Code-built anime face on a MakeHuman head: eyes (white, two-tone iris, pupil, two highlights),
// upper lash line and crease, lower lid, brows, nose shadow, lips, jaw shadow.
// Blink and expressions (neutral, effort, hurt). Children of the head bone. Render only.
import * as THREE from 'three/webgpu'
import type { MHBody } from '../mhbody'
import type { Rig } from '../rig'

export type Expression = 'neutral' | 'effort' | 'hurt'
export const EXPRESSIONS: Expression[] = ['neutral', 'effort', 'hurt']

export type FaceStyle = {
  skin: number
  iris: number
  brow: number
  lash?: number
  lip?: number
  /** brow thickness factor (1 = default) */
  browK?: number
  /** extra brow angle at rest (radians, + = inner end lower: a strong, set brow) */
  browSet?: number
  /** a small healed scar on one cheek (side: sign of x of that cheek) */
  scar?: { side: number; color: number }
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const mats = new Map<number, THREE.Material>()
function flat(c: number): THREE.Material {
  let m = mats.get(c)
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    mats.set(c, m)
  }
  return m
}
const shade = (c: number, k: number): number => new THREE.Color(c).multiplyScalar(k).getHex()
const mix = (a: number, b: number, t: number): number => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex()

/** A flat shape in the x-y plane, at depth z (toward the viewer is -z). */
function plate(shape: THREE.Shape, z: number, c: number, seg = 12): THREE.Mesh {
  const g = new THREE.ShapeGeometry(shape, seg)
  g.translate(0, 0, z)
  return new THREE.Mesh(g, flat(c))
}
const ellipse = (rx: number, ry: number, cx = 0, cy = 0): THREE.Shape => {
  const s = new THREE.Shape()
  s.absellipse(cx, cy, rx, ry, 0, Math.PI * 2, false, 0)
  return s
}

/** Points of an ellipse. */
const ellPts = (rx: number, ry: number, cx: number, cy: number, n = 24): THREE.Vector2[] =>
  Array.from({ length: n }, (_, k) => new THREE.Vector2(cx + Math.cos((k / n) * Math.PI * 2) * rx, cy + Math.sin((k / n) * Math.PI * 2) * ry))

/** Clip a polygon to a convex polygon (Sutherland-Hodgman). */
function clipTo(poly: THREE.Vector2[], clip: THREE.Vector2[]): THREE.Vector2[] {
  let area = 0
  for (let i = 0; i < clip.length; i++) area += clip[i]!.cross(clip[(i + 1) % clip.length]!)
  const sg = Math.sign(area) || 1
  let out = poly
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i]!, b = clip[(i + 1) % clip.length]!
    const inside = (p: THREE.Vector2): boolean => sg * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) >= 0
    const cut = (p: THREE.Vector2, q: THREE.Vector2): THREE.Vector2 => {
      const d1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
      const d2 = (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x)
      return p.clone().lerp(q, d1 / (d1 - d2))
    }
    const src = out
    out = []
    for (let k = 0; k < src.length; k++) {
      const p = src[k]!, q = src[(k + 1) % src.length]!
      if (inside(q)) {
        if (!inside(p)) out.push(cut(p, q))
        out.push(q)
      } else if (inside(p)) out.push(cut(p, q))
    }
  }
  return out
}

/** A band along a curve: thickness t0 below and t1 above at each point, tapering to the ends. */
function band(pts: THREE.Vector2[], below: (u: number) => number, above: (u: number) => number): THREE.Shape {
  const top = pts.map((p, k) => new THREE.Vector2(p.x, p.y + above(k / (pts.length - 1))))
  const bot = pts.map((p, k) => new THREE.Vector2(p.x, p.y - below(k / (pts.length - 1)))).reverse()
  return new THREE.Shape([...top, ...bot])
}

/**
 * The mouth line from the face's midline profile: below the nose tip comes the recess under the nose,
 * then the upper lip (furthest forward), then the mouth line (the next recess). The bodies' own mouth
 * point is not reliable (it sits above the nose tip on male_normal).
 */
export function mouthLine(mh: MHBody): THREE.Vector3 {
  const top = mh.face.nose.y - 0.004
  const B = 32, step = 0.002
  const z = new Array<number>(B).fill(Infinity)
  for (let i = 0; i < mh.pos.length / 3; i++) {
    if (Math.abs(mh.pos[i * 3]!) > 0.005) continue
    const k = Math.floor((top - mh.pos[i * 3 + 1]!) / step)
    if (k >= 0 && k < B) z[k] = Math.min(z[k]!, mh.pos[i * 3 + 2]!)
  }
  for (let k = 0; k < B; k++) if (!Number.isFinite(z[k]!)) z[k] = k ? z[k - 1]! : mh.face.nose.z
  const sm = z.map((_, k) => (z[Math.max(0, k - 1)]! + z[k]! + z[Math.min(B - 1, k + 1)]!) / 3)
  const peaks = (want: 'min' | 'max', from: number): number => {
    for (let k = Math.max(1, from); k < B - 1; k++) {
      const a = sm[k - 1]!, b = sm[k]!, c = sm[k + 1]!
      if (want === 'max' ? b >= a && b > c : b <= a && b < c) return k
    }
    return -1
  }
  const under = peaks('max', 1)
  const lip = under >= 0 ? peaks('min', under + 1) : -1
  const slit = lip >= 0 ? peaks('max', lip + 1) : -1
  const y = slit >= 0 ? top - (slit + 0.5) * step : mh.face.nose.y - 0.034
  return new THREE.Vector3(0, y, (slit >= 0 ? sm[slit]! : mh.face.lips.z) - 0.002)
}

export class Face {
  readonly root = new THREE.Group()
  private eyes: { open: THREE.Group; lash: THREE.Group; closed: THREE.Mesh }[] = []
  private brows: { m: THREE.Mesh; side: number; y: number }[] = []
  private browSet = 0
  private mouths = new Map<Expression, THREE.Group>()
  private blinkT = 2.2
  private blinkPhase = -1
  private n = 0
  expression: Expression = 'neutral'

  constructor(rig: Rig, mh: MHBody, st: FaceStyle) {
    const hb = mh.rest.head
    rig.bones.head.add(this.root)
    const lash = st.lash ?? 0x1c1416
    const r = mh.eyes.radius
    for (const e of [mh.eyes.l, mh.eyes.r]) {
      const o = Math.sign(e.x) // the outer corner is on this side
      const w = r * 2.15
      const h = w * 0.5
      const grp = new THREE.Group()
      grp.position.copy(V(e.x, e.y, mh.face.eyeZ - 0.0016).sub(hb))
      grp.rotation.set(0.08, -o * 0.32, 0)
      this.root.add(grp)
      // almond: inner corner low, outer corner a little higher (anime eye)
      const inner = new THREE.Vector2(-o * w * 0.5, -h * 0.02)
      const outer = new THREE.Vector2(o * w * 0.5, h * 0.16)
      const upper = (u: number): THREE.Vector2 => {
        // quadratic from inner to outer through a high control point
        const c = new THREE.Vector2(-o * w * 0.08, h * 1.25)
        return new THREE.Vector2((1 - u) ** 2 * inner.x + 2 * (1 - u) * u * c.x + u * u * outer.x, (1 - u) ** 2 * inner.y + 2 * (1 - u) * u * c.y + u * u * outer.y)
      }
      const lower = (u: number): THREE.Vector2 => {
        const c = new THREE.Vector2(o * w * 0.1, -h * 0.95)
        return new THREE.Vector2((1 - u) ** 2 * inner.x + 2 * (1 - u) * u * c.x + u * u * outer.x, (1 - u) ** 2 * inner.y + 2 * (1 - u) * u * c.y + u * u * outer.y)
      }
      const N = 14
      const up = Array.from({ length: N + 1 }, (_, k) => upper(k / N))
      const lo = Array.from({ length: N + 1 }, (_, k) => lower(k / N))
      const pivot = -h * 0.32
      // eye contents squash toward the pivot line for a blink
      const open = new THREE.Group()
      open.position.y = pivot
      grp.add(open)
      const inOpen = (m: THREE.Mesh): void => {
        m.position.y -= pivot
        open.add(m)
      }
      const almond = [...up, ...lo.slice(1, -1).reverse()]
      inOpen(plate(new THREE.Shape(almond), 0, 0xf7f2ea))
      const ic = o * w * 0.04
      const iy = h * 0.12
      // iris layers clipped to the almond: nothing pokes out onto the skin
      const disc = (rx: number, ry: number, cx: number, cy: number, z: number, c: number): void => {
        const pts = clipTo(ellPts(rx, ry, cx, cy), almond)
        if (pts.length >= 3) inOpen(plate(new THREE.Shape(pts), z, c))
      }
      disc(h * 0.52, h * 0.66, ic, iy, -0.0002, shade(st.iris, 0.5))
      disc(h * 0.44, h * 0.57, ic, iy, -0.0004, st.iris)
      disc(h * 0.33, h * 0.26, ic, iy - h * 0.25, -0.0006, mix(st.iris, 0xffffff, 0.35))
      disc(h * 0.2, h * 0.28, ic, iy + h * 0.04, -0.0008, 0x140d0c)
      disc(h * 0.14, h * 0.16, ic + o * h * 0.2, iy + h * 0.26, -0.001, 0xffffff)
      disc(h * 0.07, h * 0.07, ic - o * h * 0.18, iy - h * 0.22, -0.001, 0xffffff)
      // upper lash line: thick in the middle and outer half, a flick past the outer corner
      const lashPts = [...up, new THREE.Vector2(outer.x + o * w * 0.14, outer.y + h * 0.22)]
      const lg = new THREE.Group()
      lg.position.y = pivot
      grp.add(lg)
      const lm = plate(band(lashPts, u => h * (0.06 + 0.1 * Math.sin(Math.PI * Math.min(1, u * 1.1))), u => h * (0.04 + 0.16 * Math.sin(Math.PI * Math.min(1, u)))), -0.0013, lash)
      lm.position.y -= pivot
      lg.add(lm)
      // crease above the lid (outer two thirds) and lower lid line (outer half)
      const crease = up.slice(5).map(p => new THREE.Vector2(p.x, p.y + h * 0.42))
      const cm = plate(band(crease, () => h * 0.035, () => h * 0.035), -0.0012, shade(st.skin, 0.55))
      cm.position.y -= pivot
      lg.add(cm)
      grp.add(plate(band(lo.slice(7), u => h * 0.03 * (0.4 + u), u => h * 0.03 * (0.4 + u)), -0.0012, mix(lash, st.skin, 0.35)))
      // closed eye: a soft downward arc with the flick
      const arc = Array.from({ length: N + 1 }, (_, k) => {
        const u = k / N
        return new THREE.Vector2(inner.x + (outer.x - inner.x) * u, pivot - Math.sin(Math.PI * u) * h * 0.18 + u * h * 0.08)
      })
      const closed = plate(band(arc, () => h * 0.07, () => h * 0.07), -0.0013, lash)
      closed.visible = false
      grp.add(closed)
      this.eyes.push({ open, lash: lg, closed })
      // brow: tapered, thick at the inner end
      const bw = r * 2.4
      const bp = Array.from({ length: 9 }, (_, k) => {
        const u = k / 8
        return new THREE.Vector2(-o * bw * 0.5 + o * bw * u, Math.sin(Math.PI * u) * r * 0.25)
      })
      const bk = st.browK ?? 1
      const brow = plate(band(bp, u => r * 0.2 * bk * (1 - u * 0.7), u => r * 0.16 * bk * (1 - u * 0.75)), 0, st.brow)
      const by = e.y + r * 1.45 - hb.y
      brow.position.set(e.x + o * r * 0.15 - hb.x, by, mh.face.browZ - 0.0014 - hb.z)
      brow.rotation.y = -o * 0.3
      this.root.add(brow)
      this.brows.push({ m: brow, side: o, y: by })
    }
    this.browSet = st.browSet ?? 0
    if (st.scar) this.addScar(mh, st.scar.side, st.scar.color)
    // nose: shadow on the far side of the light and a short line under the tip
    const nose = mh.face.nose.clone().sub(hb)
    const ns = new THREE.Shape([new THREE.Vector2(0, 0.012), new THREE.Vector2(0.006, -0.004), new THREE.Vector2(0.001, -0.006)])
    const nm = plate(ns, 0, shade(st.skin, 0.72))
    nm.position.set(nose.x + 0.002, nose.y + 0.002, nose.z - 0.001)
    nm.rotation.y = 0.5
    this.root.add(nm)
    const nl = plate(band([new THREE.Vector2(-0.005, 0), new THREE.Vector2(0, -0.0015), new THREE.Vector2(0.005, 0)], () => 0.0011, () => 0.0011), 0, shade(st.skin, 0.5))
    nl.position.set(nose.x, nose.y - 0.0085, nose.z + 0.006)
    this.root.add(nl)
    // mouths, one per expression; curved back toward the corners to follow the face
    const lips = mouthLine(mh).sub(hb)
    const lip = st.lip ?? shade(st.skin, 0.45)
    const bend = (g: THREE.Group): THREE.Group => {
      g.traverse(o => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const p = m.geometry.getAttribute('position') as THREE.BufferAttribute
        for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 7 * p.getX(i) ** 2)
      })
      g.position.set(lips.x, lips.y, lips.z - 0.0015)
      this.root.add(g)
      return g
    }
    const line = (pts: [number, number][], t: number, c: number, z = 0): THREE.Mesh =>
      plate(band(pts.map(([x, y]) => new THREE.Vector2(x, y)), u => t * (0.5 + 0.5 * Math.sin(Math.PI * u)), u => t * (0.5 + 0.5 * Math.sin(Math.PI * u))), z, c)
    {
      const g = new THREE.Group()
      g.add(line([[-0.017, 0.0008], [-0.008, 0], [0, -0.0004], [0.008, 0], [0.017, 0.0015]], 0.0013, lip))
      g.add(plate(ellipse(0.009, 0.0028, 0, -0.0062), 0.0002, shade(st.skin, 0.82))) // lower lip shade
      this.mouths.set('neutral', bend(g))
    }
    {
      const g = new THREE.Group()
      const teeth = new THREE.Shape()
      teeth.moveTo(-0.014, 0.004)
      teeth.quadraticCurveTo(0, 0.0055, 0.014, 0.004)
      teeth.lineTo(0.015, -0.004)
      teeth.quadraticCurveTo(0, -0.0058, -0.015, -0.004)
      g.add(plate(teeth, -0.0003, 0xf4efe6))
      const rim = new THREE.Shape()
      rim.moveTo(-0.0165, 0.0055)
      rim.quadraticCurveTo(0, 0.0075, 0.0165, 0.0055)
      rim.lineTo(0.0175, -0.0055)
      rim.quadraticCurveTo(0, -0.0078, -0.0175, -0.0055)
      g.add(plate(rim, 0, 0x2a1414))
      g.add(line([[-0.014, 0], [0, 0.0003], [0.014, 0]], 0.0005, 0x6b5a55, -0.0005))
      for (const x of [-0.009, -0.003, 0.003, 0.009]) g.add(line([[x, 0.004], [x, -0.004]], 0.00035, 0x9a8c86, -0.0005))
      this.mouths.set('effort', bend(g))
    }
    {
      const g = new THREE.Group()
      const m = new THREE.Shape()
      m.moveTo(-0.013, -0.003)
      m.quadraticCurveTo(0, 0.0085, 0.013, -0.003)
      m.quadraticCurveTo(0, -0.011, -0.013, -0.003)
      g.add(plate(m, 0, 0x3a1416))
      g.add(plate(ellipse(0.006, 0.0025, 0, -0.0045), -0.0003, 0xa8484a))
      g.add(line([[-0.0135, -0.003], [-0.0165, -0.0065]], 0.0007, lip, -0.0002))
      g.add(line([[0.0135, -0.003], [0.0165, -0.0065]], 0.0007, lip, -0.0002))
      this.mouths.set('hurt', bend(g))
    }
    this.setExpression('neutral')
  }

  setExpression(e: Expression): void {
    this.expression = e
    for (const [k, g] of this.mouths) g.visible = k === e
    for (const b of this.brows) {
      // rotation z: positive lifts the outer end on the +x side
      const angry = e === 'effort' ? 0.5 : e === 'hurt' ? -0.38 : 0.28
      const dy = e === 'effort' ? -0.0035 : e === 'hurt' ? 0.004 : 0
      b.m.rotation.z = b.side * (angry + this.browSet)
      b.m.position.y = b.y + dy
    }
    this.update(0)
  }

  /** Front surface of the face near (x, y): the vertex furthest forward (-z) within 6 mm, and its normal. */
  private static surface(mh: MHBody, x: number, y: number): { p: THREE.Vector3; n: THREE.Vector3 } {
    let best = -1, bz = Infinity
    for (let i = 0; i < mh.pos.length / 3; i++) {
      if (Math.abs(mh.pos[i * 3]! - x) > 0.006 || Math.abs(mh.pos[i * 3 + 1]! - y) > 0.006) continue
      if (mh.pos[i * 3 + 2]! < bz) (bz = mh.pos[i * 3 + 2]!), (best = i)
    }
    if (best < 0) return { p: V(x, y, mh.face.eyeZ + 0.01), n: V(0, 0, -1) }
    return { p: V(mh.pos[best * 3]!, mh.pos[best * 3 + 1]!, mh.pos[best * 3 + 2]!), n: V(mh.nrm[best * 3]!, mh.nrm[best * 3 + 1]!, mh.nrm[best * 3 + 2]!).normalize() }
  }

  /** A flat mark laid on the face surface at (x, y), facing out along the surface normal. */
  private onSkin(mh: MHBody, shape: THREE.Shape, x: number, y: number, c: number, lift = 0.0012): THREE.Mesh {
    const { p, n } = Face.surface(mh, x, y)
    const m = plate(shape, 0, c, 8)
    m.position.copy(p.addScaledVector(n, lift).sub(mh.rest.head))
    m.quaternion.setFromUnitVectors(V(0, 0, -1), n) // the plate's front (-z) along the normal
    this.root.add(m)
    return m
  }

  /** Small healed scar: a thin slanted line with two short stitch marks, below the outer corner of one eye. */
  private addScar(mh: MHBody, side: number, color: number): void {
    const e = Math.sign(mh.eyes.l.x) === Math.sign(side) ? mh.eyes.l : mh.eyes.r
    const r = mh.eyes.radius
    const x = e.x + Math.sign(side) * r * 0.55, y = e.y - r * 2.1
    const len = 0.028
    const line = band([new THREE.Vector2(-len / 2, len * 0.22), new THREE.Vector2(0, 0), new THREE.Vector2(len / 2, -len * 0.3)], u => 0.0011 * Math.sin(Math.PI * u) + 0.0003, u => 0.0011 * Math.sin(Math.PI * u) + 0.0003)
    const m = this.onSkin(mh, line, x, y, color)
    for (const u of [-0.25, 0.22]) {
      const st = band([new THREE.Vector2(u * len - 0.0006, 0.0028), new THREE.Vector2(u * len + 0.0006, -0.0028)], () => 0.00045, () => 0.00045)
      const sm = plate(st, -0.0002, shade(color, 0.85), 2)
      m.add(sm)
    }
  }

  /** Lid opening for the expression (1 = wide open). */
  private lidFor(): number {
    return this.expression === 'effort' ? 0.68 : this.expression === 'hurt' ? 0.5 : 0.95
  }

  update(dt: number): void {
    // blink every 2.4 to 4.6 s (a fixed pattern: no randomness), 0.16 s close-open
    this.blinkT -= dt
    if (this.blinkT <= 0 && this.blinkPhase < 0) {
      this.blinkPhase = 0
      this.n++
      this.blinkT = 2.4 + ((this.n * 0.618) % 1) * 2.2
    }
    let k = 1
    if (this.blinkPhase >= 0) {
      this.blinkPhase += dt
      const u = this.blinkPhase / 0.16
      k = u < 0.4 ? 1 - u / 0.4 : u < 0.55 ? 0 : Math.min(1, (u - 0.55) / 0.45)
      if (u >= 1) this.blinkPhase = -1
    }
    const open = this.lidFor() * k
    for (const e of this.eyes) {
      const shut = open < 0.18
      e.open.visible = e.lash.visible = !shut
      e.closed.visible = shut
      e.open.scale.y = Math.max(0.05, open)
      e.lash.scale.y = 0.45 + 0.55 * open
    }
  }
}
