// Building blocks for code-built toon characters: faceted shapes fixed to
// bones, 3-step toon shading, inverted-hull outlines, canvas-drawn eyes.
import * as THREE from 'three/webgpu'
import { dot, float, normalView, positionViewDirection, saturate, smoothstep, uniform, vec3 } from 'three/tsl'
import { BONE_NAMES, type BoneName, type Rig } from './rig'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

let gradient: THREE.DataTexture | null = null
function toonRamp(): THREE.DataTexture {
  if (gradient) return gradient
  // three hard steps: shadow, mid, lit (the hard cel shadows of the style sheet)
  const data = new Uint8Array([84, 84, 84, 255, 172, 172, 172, 255, 255, 255, 255, 255])
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat)
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter
  gradient.needsUpdate = true
  return gradient
}

/** Soft rim light (fresnel). One shared node graph: every toon material has the same shader code. */
let rimNode: ReturnType<typeof vec3> | null = null
function rim(): ReturnType<typeof vec3> {
  if (!rimNode) {
    const f = float(1).sub(saturate(dot(normalView, positionViewDirection)))
    rimNode = vec3(1.0, 0.95, 0.88).mul(smoothstep(0.55, 0.95, f).mul(0.13)) as never
  }
  return rimNode!
}

const mats = new Map<string, THREE.Material>()
export function toon(color: number, opts: { emissive?: number; transparent?: number; vertexColors?: boolean } = {}): THREE.Material {
  const key = `${color}|${opts.emissive ?? 0}|${opts.transparent ?? 1}|${opts.vertexColors ? 'v' : ''}`
  let m = mats.get(key)
  if (!m) {
    const t = new THREE.MeshToonNodeMaterial({ color: opts.vertexColors ? 0xffffff : color, gradientMap: toonRamp(), vertexColors: !!opts.vertexColors })
    t.emissiveNode = opts.emissive ? rim().add(uniform(new THREE.Color(opts.emissive))) : rim()
    if (opts.transparent !== undefined && opts.transparent < 1) {
      t.transparent = true
      t.opacity = opts.transparent
      t.depthWrite = false
    }
    m = t
    mats.set(key, m)
  }
  return m
}

/** Toon material for a textured model (same ramp and rim light as the code-built parts). */
export function toonMap(map: THREE.Texture | null, color: THREE.Color, alphaTest: number, side: THREE.Side): THREE.Material {
  const t = new THREE.MeshToonNodeMaterial({ map, color, alphaTest, side, gradientMap: toonRamp() })
  t.emissiveNode = rim()
  return t
}

const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1014, side: THREE.BackSide })

export type Part = { mesh: THREE.Mesh; outline: THREE.Mesh | null }

/**
 * Add a mesh to a bone, with an inverted-hull outline (a slightly larger back-face copy).
 * Default is the faceted look (flat normals per triangle).
 * smooth: the geometry is indexed with its own smooth normals (lofts, head, hair); the outline moves along those normals.
 * skin: smooth, and the part is not a mesh of its own: it joins the character's skinned batch (rigid weight 1 to
 * the bone), so the whole body is a few SkinnedMesh draws. Call flushSkin(rig) when the body is built.
 */
export function attach(rig: Rig, bone: BoneName, geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Vector3, opts: { outline?: number; rot?: THREE.Euler; quat?: THREE.Quaternion; smooth?: boolean; skin?: boolean } = {}): Part {
  const w = opts.outline ?? 0.012
  if (opts.skin) {
    const m = new THREE.Matrix4().compose(at, opts.quat ?? new THREE.Quaternion().setFromEuler(opts.rot ?? new THREE.Euler()), new THREE.Vector3(1, 1, 1))
    if (bone === 'head' && rig.headXf) m.premultiply(rig.headXf)
    const rest = rig.rest[bone]
    const add = (g: THREE.BufferGeometry, mt: THREE.Material): void => {
      const wg = g.clone().applyMatrix4(m).translate(rest.x, rest.y, rest.z)
      const n = wg.getAttribute('position').count
      const bi = BONE_NAMES.indexOf(bone)
      const si = new Uint16Array(n * 4)
      const sw = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        si[i * 4] = bi
        sw[i * 4] = 1
      }
      wg.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4))
      wg.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4))
      let list = batches.get(rig)
      if (!list) batches.set(rig, (list = []))
      list.push({ geo: wg, mat: mt })
    }
    add(geo, mat)
    if (w > 0) add(inflateSmooth(geo, w), outlineMat)
    return { mesh: new THREE.Mesh(geo, mat), outline: null }
  }
  let flat: THREE.BufferGeometry
  if (opts.smooth) flat = geo
  else {
    flat = geo.index ? geo.toNonIndexed() : geo.clone()
    flat.computeVertexNormals()
  }
  const mesh = new THREE.Mesh(flat, mat)
  mesh.position.copy(at)
  if (opts.quat) mesh.quaternion.copy(opts.quat)
  else if (opts.rot) mesh.rotation.copy(opts.rot)
  mesh.castShadow = true
  if (bone === 'head' && rig.headXf) mesh.applyMatrix4(rig.headXf)
  rig.bones[bone].add(mesh)
  let outline: THREE.Mesh | null = null
  if (w > 0) {
    outline = new THREE.Mesh(opts.smooth ? inflateSmooth(geo, w) : inflate(geo, w), outlineMat)
    mesh.add(outline)
  }
  return { mesh, outline }
}

type SkinItem = { geo: THREE.BufferGeometry; mat: THREE.Material }
const batches = new WeakMap<Rig, SkinItem[]>()

/** Add a geometry that already has rest-space positions, normals, skinIndex and skinWeight (MakeHuman body, clothes). */
export function addSkinned(rig: Rig, geo: THREE.BufferGeometry, mat: THREE.Material, outline = 0): void {
  let list = batches.get(rig)
  if (!list) batches.set(rig, (list = []))
  list.push({ geo, mat })
  if (outline > 0) {
    const o = inflateSmooth(geo, outline)
    o.setAttribute('skinIndex', geo.getAttribute('skinIndex'))
    o.setAttribute('skinWeight', geo.getAttribute('skinWeight'))
    list.push({ geo: o, mat: outlineMat })
  }
}

/** Merge the skinned parts of a rig into one SkinnedMesh per material (outlines share one). Returns the meshes. */
export function flushSkin(rig: Rig): THREE.SkinnedMesh[] {
  const items = batches.get(rig) ?? []
  batches.delete(rig)
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>()
  for (const it of items) {
    const key = `${it.mat.uuid}|${Object.keys(it.geo.attributes).sort().join(',')}|${Object.keys(it.geo.morphAttributes).sort().join(',')}`
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { mat: it.mat, geos: [] }))
    g.geos.push(it.geo)
  }
  rig.root.updateMatrixWorld(true)
  const inv = BONE_NAMES.map(n => new THREE.Matrix4().makeTranslation(-rig.rest[n].x, -rig.rest[n].y, -rig.rest[n].z))
  const skeleton = new THREE.Skeleton(BONE_NAMES.map(n => rig.bones[n]) as unknown as THREE.Bone[], inv)
  const out: THREE.SkinnedMesh[] = []
  for (const g of groups.values()) {
    const geo = g.geos.length === 1 ? g.geos[0]! : mergeGeometries(g.geos, false)
    if (!geo) continue
    const sm = new THREE.SkinnedMesh(geo, g.mat)
    sm.castShadow = g.mat !== outlineMat
    sm.frustumCulled = false
    rig.root.add(sm)
    sm.bind(skeleton, new THREE.Matrix4())
    out.push(sm)
  }
  return out
}

/** Outline hull of a smooth indexed geometry: push every vertex out along its normal. */
function inflateSmooth(geo: THREE.BufferGeometry, w: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry()
  const pos = (geo.getAttribute('position') as THREE.BufferAttribute).clone()
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, pos.getX(i) + nor.getX(i) * w, pos.getY(i) + nor.getY(i) * w, pos.getZ(i) + nor.getZ(i) * w)
  g.setAttribute('position', pos)
  g.setAttribute('normal', nor)
  g.setIndex(geo.index)
  // morph targets (the fist): the hull follows, its offset turning with the normal
  const mp = geo.morphAttributes.position as THREE.BufferAttribute[] | undefined
  const mn = geo.morphAttributes.normal as THREE.BufferAttribute[] | undefined
  if (mp && mn) {
    g.morphAttributes.position = mp.map((a, t) => {
      const o = a.clone()
      for (let i = 0; i < o.count; i++) o.setXYZ(i, a.getX(i) + mn[t]!.getX(i) * w, a.getY(i) + mn[t]!.getY(i) * w, a.getZ(i) + mn[t]!.getZ(i) * w)
      return o
    })
    g.morphAttributes.normal = mn
    g.morphTargetsRelative = geo.morphTargetsRelative
  }
  return g
}

/** Copy of a geometry pushed out along its smooth normals by w metres (for outlines). */
function inflate(geo: THREE.BufferGeometry, w: number): THREE.BufferGeometry {
  const g = geo.clone()
  const pos = g.getAttribute('position') as THREE.BufferAttribute
  // smooth normals per unique position so faceted parts keep closed outlines
  const key = (i: number) => `${pos.getX(i).toFixed(4)},${pos.getY(i).toFixed(4)},${pos.getZ(i).toFixed(4)}`
  const acc = new Map<string, THREE.Vector3>()
  const tmp = g.index ? g.toNonIndexed() : g
  const tp = tmp.getAttribute('position') as THREE.BufferAttribute
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3()
  const tkey = (i: number) => `${tp.getX(i).toFixed(4)},${tp.getY(i).toFixed(4)},${tp.getZ(i).toFixed(4)}`
  for (let i = 0; i < tp.count; i += 3) {
    a.fromBufferAttribute(tp, i)
    b.fromBufferAttribute(tp, i + 1)
    c.fromBufferAttribute(tp, i + 2)
    n.subVectors(c, b).cross(b.clone().sub(a)).normalize().negate()
    for (let k = 0; k < 3; k++) {
      const s = tkey(i + k)
      const v = acc.get(s) ?? new THREE.Vector3()
      v.add(n)
      acc.set(s, v)
    }
  }
  for (let i = 0; i < pos.count; i++) {
    const v = acc.get(key(i))
    if (!v) continue
    const d = v.clone().normalize().multiplyScalar(w)
    pos.setXYZ(i, pos.getX(i) + d.x, pos.getY(i) + d.y, pos.getZ(i) + d.z)
  }
  pos.needsUpdate = true
  g.computeVertexNormals()
  return g
}

const UP = new THREE.Vector3(0, 1, 0)

/** Quaternion turning +Y to dir. */
export function alongDir(dir: THREE.Vector3): THREE.Quaternion {
  return new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize())
}

/** A faceted limb segment from a bone to its child (bone local space, rest pose). */
export function limb(rig: Rig, bone: BoneName, child: BoneName, r0: number, r1: number, mat: THREE.Material, sides = 6, opts: { extend?: number; outline?: number } = {}): Part {
  const from = rig.rest[bone]
  const to = rig.rest[child]
  const dir = to.clone().sub(from)
  const len = dir.length() + (opts.extend ?? 0)
  const geo = new THREE.CylinderGeometry(r1, r0, len, sides, 1)
  const at = dir.clone().normalize().multiplyScalar(len / 2)
  return attach(rig, bone, geo, mat, at, { quat: alongDir(dir), outline: opts.outline })
}

/** A baggy lathe shape (pants leg, sleeve) along a bone: radii from top to bottom. */
export function lathe(rig: Rig, bone: BoneName, child: BoneName, radii: number[], mat: THREE.Material, sides = 7, opts: { outline?: number; extend?: number } = {}): Part {
  const from = rig.rest[bone]
  const to = rig.rest[child]
  const dir = to.clone().sub(from)
  const len = dir.length() + (opts.extend ?? 0)
  // points bottom to top so the faces point outward
  const n = radii.length - 1
  const pts = radii.map((r, i) => new THREE.Vector2(r, -len * (i / n))).reverse()
  const geo = new THREE.LatheGeometry(pts, sides)
  // lathe runs down -y from the bone: turn -Y to dir
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize())
  return attach(rig, bone, geo, mat, new THREE.Vector3(), { quat: q, outline: opts.outline })
}

/** Low-poly faceted blob (head, rock, fist). */
export function blob(radius: number, detail = 1, sx = 1, sy = 1, sz = 1, jitter = 0, seed = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(radius, detail)
  if (sx !== 1 || sy !== 1 || sz !== 1) g.scale(sx, sy, sz)
  if (jitter > 0) {
    const p = g.getAttribute('position') as THREE.BufferAttribute
    let s = seed
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5
    const seen = new Map<string, [number, number, number]>()
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
      let o = seen.get(k)
      if (!o) {
        o = [rnd() * jitter, rnd() * jitter, rnd() * jitter]
        seen.set(k, o)
      }
      p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2])
    }
    g.computeVertexNormals()
  }
  return g
}

/** A spike (hair lock): cone with its base at the origin pointing along dir. */
export function spike(r: number, len: number, sides = 4): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(r, len, sides, 1)
  g.translate(0, len / 2, 0)
  return g
}

/** A flat cloth strip (scarf tail, sash, headband tail) hanging down -y. */
export function strip(w: number, len: number, thick = 0.015, wBottom = w): THREE.BufferGeometry {
  // a trapezoid slab: width w at the top (y = 0), wBottom at the bottom (y = -len); a little overlap above the
  // top so the segments of a tail stay joined when they bend
  const g = new THREE.BoxGeometry(1, len + 0.004, thick)
  g.translate(0, -len / 2 + 0.002, 0)
  const p = g.getAttribute('position') as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, -p.getY(i) / len))
    p.setX(i, p.getX(i) * (w + (wBottom - w) * t))
  }
  g.computeVertexNormals()
  return g
}

/** One cross-section of a loft: height y, half sizes rx / rz, centre offset cx / cz. */
export type Ring = { y: number; rx: number; rz: number; cx?: number; cz?: number }
export type LoftOpts = {
  seg?: number
  /** superellipse power of the cross-section: 2 is round, 4 is a rounded square */
  power?: number
  start?: 'flat' | 'round' | 'none'
  end?: 'flat' | 'round' | 'none'
  /** vertex colour per ring (index into the final ring list is not exposed: t runs 0..1 along y) */
  color?: (t: number, y: number) => THREE.Color
}

/**
 * A smooth tube through horizontal cross-sections (rings sorted by y, bottom to top).
 * Indexed, with smooth normals, UVs and optional vertex colours. Ends can be closed flat,
 * rounded (a hemisphere of 3 rings) or left open (to hide inside a neighbour part).
 */
export function loft(rings: Ring[], o: LoftOpts = {}): THREE.BufferGeometry {
  const seg = o.seg ?? 8
  const pw = 2 / (o.power ?? 2)
  const list = rings.map(r => ({ cx: 0, cz: 0, ...r }))
  const cap = (first: boolean, kind: 'flat' | 'round' | 'none'): { x: number; y: number; z: number } | null => {
    const r = first ? list[0]! : list[list.length - 1]!
    if (kind === 'none') return null
    const rr = (r.rx + r.rz) / 2
    if (kind === 'round') {
      for (const a of [50, 82]) {
        const rad = (a * Math.PI) / 180
        const n = { ...r, y: r.y + (first ? -1 : 1) * rr * Math.sin(rad), rx: r.rx * Math.cos(rad), rz: r.rz * Math.cos(rad) }
        if (first) list.unshift(n)
        else list.push(n)
      }
      return { x: r.cx, y: r.y + (first ? -1 : 1) * rr, z: r.cz }
    }
    return { x: r.cx, y: r.y, z: r.cz }
  }
  const c0 = cap(true, o.start ?? 'flat')
  const c1 = cap(false, o.end ?? 'flat')
  const n = list.length
  const pos: number[] = []
  const uv: number[] = []
  const col: number[] = []
  const y0 = list[0]!.y
  const yr = list[n - 1]!.y - y0 || 1
  for (let i = 0; i < n; i++) {
    const r = list[i]!
    const cc = o.color?.((r.y - y0) / yr, r.y)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2
      const c = Math.cos(a)
      const s = Math.sin(a)
      pos.push(r.cx! + r.rx * Math.sign(c) * Math.abs(c) ** pw, r.y, r.cz! + r.rz * Math.sign(s) * Math.abs(s) ** pw)
      uv.push(j / seg, i / (n - 1))
      if (cc) col.push(cc.r, cc.g, cc.b)
    }
  }
  const idx: number[] = []
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j
      const b = i * seg + ((j + 1) % seg)
      const c = (i + 1) * seg + ((j + 1) % seg)
      const d = (i + 1) * seg + j
      idx.push(a, c, b, a, d, c)
    }
  const fan = (p: { x: number; y: number; z: number }, ringStart: number, up: boolean, t: number): void => {
    const ci = pos.length / 3
    pos.push(p.x, p.y, p.z)
    uv.push(0.5, t)
    if (col.length) col.push(col[ringStart * 3]!, col[ringStart * 3 + 1]!, col[ringStart * 3 + 2]!)
    for (let j = 0; j < seg; j++) {
      const a = ringStart + j
      const b = ringStart + ((j + 1) % seg)
      if (up) idx.push(ci, b, a)
      else idx.push(ci, a, b)
    }
  }
  if (c0) fan(c0, 0, false, 0)
  if (c1) fan(c1, (n - 1) * seg, true, 1)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** A rounded box centred on the origin (superellipse section, chamfered ends): knuckles, fingers, soles. lite = 3 rings. */
export function rbox(sx: number, sy: number, sz: number, power = 4, seg = 8, lite = false): THREE.BufferGeometry {
  const h = sy / 2
  const k = lite ? [0.78, 1, 0.78] : [0.74, 0.96, 1, 0.96, 0.74]
  const ys = lite ? [-h, 0, h] : [-h, -h * 0.82, 0, h * 0.82, h]
  return loft(ys.map((y, i) => ({ y, rx: (sx / 2) * k[i]!, rz: (sz / 2) * k[i]! })), { seg, power })
}

/** A smooth ellipsoid (ears, nose, joints). */
export function ellipsoid(rx: number, ry: number, rz: number, seg = 8): THREE.BufferGeometry {
  const rings: Ring[] = []
  for (const a of [20, 50, 90, 130, 160]) {
    const r = (a * Math.PI) / 180
    rings.push({ y: -ry * Math.cos(r), rx: rx * Math.sin(r), rz: rz * Math.sin(r) })
  }
  return loft(rings.sort((p, q) => p.y - q.y), { seg })
}

export type EyeStyle = { iris: number; pupil?: number; brow: number; skin: number; angry?: number; lash?: boolean; mark?: { color: number; side: 1 | -1 } }

/** Canvas size of the face decal. It covers FACE_W x FACE_H metres of the head front (see body.ts). */
export const FACE_PX = { w: 1024, h: 640 }
export const FACE_W = 0.2
export const FACE_H = 0.125
/** Metres above the head centre where the decal top sits. */
export const FACE_TOP = 0.045

const faceCache = new Map<string, THREE.CanvasTexture>()

/**
 * Face decal drawn in code at 1024 x 640 with mipmaps and anisotropy so it stays sharp up close:
 * large eyes (gradient iris, pupil, two highlights, thick upper lid with a lash flick),
 * tapered brows and a small mouth. Canvas left is the viewer's left.
 */
export function faceTexture(e: EyeStyle): THREE.CanvasTexture {
  const key = JSON.stringify(e)
  const hit = faceCache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = FACE_PX.w
  c.height = FACE_PX.h
  const g = c.getContext('2d')!
  const hex = (n: number, k = 1): string => {
    const r = Math.min(255, Math.round(((n >> 16) & 255) * k))
    const gg = Math.min(255, Math.round(((n >> 8) & 255) * k))
    const b = Math.min(255, Math.round((n & 255) * k))
    return `rgb(${r},${gg},${b})`
  }
  g.clearRect(0, 0, FACE_PX.w, FACE_PX.h)
  const ang = e.angry ?? 0.35
  const ink = '#1a1014'
  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const s of [-1, 1]) {
    const cx = 512 + s * 248
    const cy = 292
    g.save()
    g.translate(cx, cy)
    g.scale(1.2, 1.2)
    g.translate(-cx, -cy)
    // eye outline: inner corner lower and outer corner higher when the face is determined
    const ix = cx - s * 122
    const iy = cy - 28 + 40 * ang
    const ox = cx + s * 124
    const oy = cy - 46 - 10 * ang
    const top = Math.min(iy, oy) - 96
    const lid = (): void => {
      g.moveTo(ix, iy)
      g.bezierCurveTo(cx - s * 50, top - 8, cx + s * 64, top - 14, ox, oy)
    }
    g.beginPath()
    lid()
    g.bezierCurveTo(cx + s * 66, cy + 112, cx - s * 54, cy + 118, ix, iy)
    g.closePath()
    g.save()
    g.clip()
    g.fillStyle = '#fbf7f2'
    g.fillRect(cx - 160, cy - 200, 320, 400)
    // iris: dark at the top, light at the bottom
    const gi = g.createLinearGradient(0, cy - 90, 0, cy + 110)
    gi.addColorStop(0, hex(e.iris, 0.42))
    gi.addColorStop(0.55, hex(e.iris, 1))
    gi.addColorStop(1, hex(e.iris, 1.35))
    g.fillStyle = gi
    g.beginPath()
    g.ellipse(cx - s * 8, cy + 10, 76, 100, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = hex(e.pupil ?? 0x1a1014)
    g.beginPath()
    g.ellipse(cx - s * 8, cy + 14, 36, 54, 0, 0, Math.PI * 2)
    g.fill()
    // lid shadow, then the highlights
    const gs = g.createLinearGradient(0, top, 0, top + 90)
    gs.addColorStop(0, 'rgba(10,6,8,0.55)')
    gs.addColorStop(1, 'rgba(10,6,8,0)')
    g.fillStyle = gs
    g.fillRect(cx - 160, top - 10, 320, 110)
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.ellipse(cx - s * 38, cy - 30, 23, 29, 0, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.ellipse(cx + s * 26, cy + 48, 11, 13, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
    // thick upper lid and lash flick, thin lower lid
    g.strokeStyle = ink
    g.lineWidth = e.lash ? 26 : 21
    g.beginPath()
    lid()
    g.stroke()
    g.lineWidth = e.lash ? 16 : 12
    g.beginPath()
    g.moveTo(ox, oy)
    g.lineTo(ox + s * 38, oy - 24)
    g.stroke()
    g.lineWidth = 5
    g.globalAlpha = 0.55
    g.beginPath()
    g.moveTo(ix, iy + 4)
    g.bezierCurveTo(cx - s * 54, cy + 118, cx + s * 66, cy + 112, ox, oy + 4)
    g.stroke()
    g.globalAlpha = 1
    g.restore()
    // brow: a tapered wedge, thick at the inner end
    const bi = 96 + 40 * ang
    const bo = 88 - 8 * ang
    g.fillStyle = hex(e.brow)
    g.strokeStyle = hex(e.brow)
    g.lineWidth = 8
    g.beginPath()
    g.moveTo(cx - s * 130, bi - 16)
    g.quadraticCurveTo(cx, Math.min(bi, bo) - 30, cx + s * 150, bo - 4)
    g.lineTo(cx + s * 146, bo + 9)
    g.quadraticCurveTo(cx, Math.min(bi, bo) + 2, cx - s * 130, bi + 14)
    g.closePath()
    g.fill()
    g.stroke()
  }
  // mouth: a small smile, a little higher on one side
  g.strokeStyle = '#3a1a1e'
  g.lineWidth = 10
  g.beginPath()
  g.moveTo(452, 532)
  g.quadraticCurveTo(512, 556, 578, 524)
  g.stroke()
  if (e.mark) {
    g.fillStyle = hex(e.mark.color)
    g.beginPath()
    g.arc(512 + e.mark.side * 330, 450, 22, 0, Math.PI * 2)
    g.fill()
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 8
  faceCache.set(key, t)
  return t
}
