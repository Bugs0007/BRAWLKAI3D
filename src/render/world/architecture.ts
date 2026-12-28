// The look of every solid: temple, towers, pagoda, galleries, walls, court furniture, bridge, floating stones, banners and lanterns.
// It draws from the same lists as the colliders (src/data/maps/sky-temple.ts). Merged per region: one draw call each.
import * as THREE from 'three/webgpu'
import { attribute, mix, positionLocal, sin, smoothstep, time, varying, vec3 } from 'three/tsl'
import { BRIDGE, bridgeY, COLUMNS, CT, CX, CZ, FLOATS, FLOOR, FRONT, HOUSES, LANTERNS, PAGODA, ROOFS, STAIRS, STOREYS, SHOWN, STYLE, TZ, WALLS } from '../../data/maps/sky-temple'
import { heightAt, onMain, TERRACE } from '../../data/maps/sky-temple-layout'
import { isleAt } from '../../data/maps/isles'
import { RAILS, TOWERS } from '../../data/maps/districts'
import { bridges, decks, padStones, slideRail, windLines } from './isles-ways'
import type { Obb } from '../../sim/physics/geom'
import type { World } from '../../sim/world'
import { Batch, reseed, rnd, type P3 } from './arch-kit'
import { archMaterial, L, lampFlicker, surface } from './arch-tex'
import { chunkView } from '../chunks'
import { Boom, boomNode } from './arch-boom'
import { marksV, pushV } from './react-field'
import type { N } from './nature-tsl'
import { buildRoof, C } from './arch-roof'
import { bracket, charmRope, column, coping, cord, lattice, masonry, paperLantern, paving, plasterWall, rail, spire, stairs, stoneLantern, storey, tieBeam } from './arch-parts'
import { buildBanners, type Banner } from './arch-cloth'
import type { Solids, WorldCtx } from './index'

/** The camera collides with this: a ray test against the sim boxes (permanent ones and living chunks), no meshes. */
export class BoxCollider extends THREE.Object3D {
  constructor(private world: World) {
    super()
  }
  override raycast(rc: THREE.Raycaster, hits: THREE.Intersection[]): void {
    const o = rc.ray.origin, d = rc.ray.direction
    let best = rc.far
    let found = false
    const obbs = this.world.geo.obbs
    for (let i = 0; i < obbs.length; i++) {
      const b = obbs[i]!
      if (b.max.y < -500) continue
      const t = slab(b, o, d, best)
      if (t >= rc.near && t < best) {
        best = t
        found = true
      }
    }
    if (found) hits.push({ distance: best, point: rc.ray.at(best, new THREE.Vector3()), object: this })
  }
}
function slab(b: Obb, o: THREE.Vector3, d: THREE.Vector3, far: number): number {
  // quick reject with the bounds
  let t0 = -1e9, t1 = far
  for (let k = 0; k < 3; k++) {
    const oo = k === 0 ? o.x : k === 1 ? o.y : o.z, dd = k === 0 ? d.x : k === 1 ? d.y : d.z
    const lo = k === 0 ? b.min.x : k === 1 ? b.min.y : b.min.z, hi = k === 0 ? b.max.x : k === 1 ? b.max.y : b.max.z
    if (Math.abs(dd) < 1e-9) {
      if (oo < lo || oo > hi) return -1
      continue
    }
    const a = (lo - oo) / dd, c = (hi - oo) / dd
    t0 = Math.max(t0, Math.min(a, c))
    t1 = Math.min(t1, Math.max(a, c))
    if (t0 > t1) return -1
  }
  const px = o.x - b.c.x, py = o.y - b.c.y, pz = o.z - b.c.z
  t0 = -1e9
  t1 = far
  for (let k = 0; k < 3; k++) {
    const a = k === 0 ? b.ax : k === 1 ? b.ay : b.az
    const h = k === 0 ? b.half.x : k === 1 ? b.half.y : b.half.z
    const p = px * a.x + py * a.y + pz * a.z, v = d.x * a.x + d.y * a.y + d.z * a.z
    if (Math.abs(v) < 1e-9) {
      if (p < -h || p > h) return -1
      continue
    }
    const s = (-h - p) / v, e = (h - p) / v
    t0 = Math.max(t0, Math.min(s, e))
    t1 = Math.min(t1, Math.max(s, e))
    if (t0 > t1) return -1
  }
  return t0
}

export function buildArchitecture(ctx: WorldCtx): Solids {
  const group = new THREE.Group()
  group.name = 'architecture'
  reseed(11)
  const boom = new Boom(ctx.world)
  const K = ctx.live.level.k ?? 1
  boom.k = K
  boom.smoke = (x, y, z, ...a) => chunkView()?.blowUp(x * K, y * K, z * K, ...a)
  boom.rubble = (x, y, z, ...a) => chunkView()?.rubble(x * K, y * K, z * K, ...a)
  const mat = archMaterial()
  const batches = new Map<string, Batch>()
  const B = (r: string): Batch => {
    let b = batches.get(r)
    if (!b) batches.set(r, (b = new Batch()))
    return b
  }
  const wind = new Batch() // everything that hangs
  const banners: Banner[] = []

  const obbs = ctx.level.geo.obbs
  const obbMeshes: (THREE.Object3D | undefined)[] = obbs.map(b => (b.chunk ? undefined : new THREE.Object3D()))

  const add = (b: Batch, m: THREE.Material, name: string): THREE.Mesh => {
    const g = b.geometry()
    const mesh = new THREE.Mesh(name === 'float' || /^way (\d|pads)/.test(name) ? Boom.still(g) : boom.cut(g, name === 'core' ? 0.4 : name.startsWith('hanging') ? 3.4 : 3), m)
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = name
    group.add(mesh)
    return mesh
  }

  // --- simple solids, by style
  SHOWN.forEach(({ style, c, h }) => {
    const top = c[1] + h[1]
    if (style === 'terrace') {
      const b = B('temple')
      masonry(b, c, h, { pz: c[2] > TERRACE.z + 5 && h[0] > 5 && Math.abs(c[0]) > 5, nz: c[2] < TERRACE.z - 5, px: c[0] > 5 && h[2] > 5, nx: c[0] < -5 && h[2] > 5 }, { ground: -0.3, frieze: h[0] > 5 && c[2] > TERRACE.z })
    } else if (style === 'cheek') masonry(B('temple'), c, h, { px: true, nx: true, pz: true }, { ground: 0, row: 0.45 })
    else if (style === 'rail') balustrade(B('temple'), c, h)
    else if (style === 'podium' && !onMain(c[0], c[2])) {
      const b = B(isleAt(c[0], c[2]).id)
      masonry(b, c, h, { px: true, nx: true, pz: true, nz: true }, { ground: top - 0.62, row: 0.36, coping: true, tint: C.stoneLight })
      paving(b, c[0] - h[0] + 0.45, c[0] + h[0] - 0.45, c[2] - h[2] + 0.45, c[2] + h[2] - 0.45, top + 0.012, 1.1, 0xb9a78c)
    } else if (style === 'podium') {
      const b = B(c[0] > 30 ? 'pagoda' : Math.abs(c[0]) > 15 ? 'court' : 'temple')
      const g = c[0] > 30 ? PAGODA.base - 0.75 : Math.abs(c[0]) > 15 ? 0 : TERRACE.y
      masonry(b, c, h, { px: true, nx: true, pz: true, nz: true }, { ground: g, row: 0.36, coping: true, tint: C.stoneLight })
      paving(b, c[0] - h[0] + 0.45, c[0] + h[0] - 0.45, c[2] - h[2] + 0.45, c[2] + h[2] - 0.45, top + 0.012, 1.1, 0xb9a78c)
    } else if (style === 'towerbase') {
      const b = B('temple')
      masonry(b, c, h, { px: true, nx: true, pz: true, nz: true }, { ground: 0, row: 0.55, frieze: true })
      paving(b, c[0] - h[0] + 0.3, c[0] + h[0] - 0.3, c[2] - h[2] + 0.3, c[2] + h[2] - 0.3, top + 0.012, 1, 0xb9a78c)
    } else if (style === 'platform') {
      const b = B('court')
      masonry(b, c, h, { px: true, nx: true, pz: true, nz: true }, { ground: 0, row: 0.8, len: 1.3, frieze: true })
      paving(b, c[0] - h[0] + 0.3, c[0] + h[0] - 0.3, c[2] - h[2] + 0.3, c[2] + h[2] - 0.3, top + 0.012, 1, C.stoneLight)
    } else if (style === 'lowwall') balustrade(B('court'), c, h)
    else if (style === 'capwall') capWall(B('court'), c, h)
    else if (style === 'dais') {
      const b = B(c[0] > 30 ? 'pagoda' : 'temple')
      b.at(...c).noAO().paint(C.lacquerDark, L.PAINT, 0.02).box(0, 0, 0, h[0], h[1] - 0.06, h[2], 0.05)
      b.paint(C.gold, L.GOLD).box(0, h[1] - 0.05, 0, h[0] + 0.05, 0.05, h[2] + 0.05, 0.02)
      b.box(0, -h[1] + 0.1, 0, h[0] + 0.04, 0.06, h[2] + 0.04, 0.02)
      for (let k = -1; k <= 1; k++) if (h[0] > 2) b.paint(C.jade, L.PAINT).box(k * 1.9, 0, h[2], 0.75, h[1] * 0.5, 0.03, 0.02)
    } else if (style === 'lantern') {
      const l = LANTERNS.find(q => Math.abs(q.x - c[0]) < 0.01 && Math.abs(q.z - c[2]) < 0.01)!
      stoneLantern(B(!onMain(l.x, l.z) ? isleAt(l.x, l.z).id : l.z < -20 ? 'temple' : 'court'), l.x, l.y, l.z, l.big ? 1.25 : 1)
    }
  })

  // the inside of the heavy parts: rough blocks. They show when a part next to them is gone, and they fly when their own part breaks
  const core = B('core')
  ctx.level.landmarks?.solids.forEach((s, i) => {
    if (!s || s.mark !== -1 || STYLE[i] === 'float' || STYLE[i] === 'icefloat') return
    const o = obbs[i]!, n = [o.half.x, o.half.y, o.half.z].map(v => Math.max(1, Math.round((v * 2) / 1.15)))
    const yaw = Math.atan2(o.az.x, o.az.z), pit = Math.asin(Math.max(-1, Math.min(1, -o.az.y)))
    const [hx, hy, hz] = [o.half.x - 0.06, o.half.y - 0.06, o.half.z - 0.06]
    for (let a = 0; a < n[0]!; a++) for (let b = 0; b < n[1]!; b++) for (let c = 0; c < n[2]!; c++) {
      const r = (k: number): number => ((Math.sin(i * 12.9 + a * 78.2 + b * 37.7 + c * 11.3 + k * 5.1) * 43758.5) % 1 + 1) % 1
      core.at(o.c.x, o.c.y, o.c.z, yaw, pit).noAO().paint([0x7a6d5e, 0x6a5f55, 0x877763][Math.floor(r(1) * 3)]!, L.STONE, 0.12)
      core.box(-hx + (hx * (2 * a + 1)) / n[0]!, -hy + (hy * (2 * b + 1)) / n[1]!, -hz + (hz * (2 * c + 1)) / n[2]!, (hx / n[0]!) * (0.86 + r(2) * 0.13), (hy / n[1]!) * (0.86 + r(3) * 0.13), (hz / n[2]!) * (0.86 + r(4) * 0.13), 0.06)
    }
  })

  for (const s of STAIRS) stairs(B(s.region), s)
  for (const c of COLUMNS) column(B(c.region), c)
  for (const w of WALLS) plasterWall(B(w.region), w)
  for (const s of STOREYS) storey(B(s.region), s)
  for (const r of ROOFS) buildRoof(B(r.region), r, { ribGap: r.hx > 6 ? 0.42 : 0.36 })

  hall(B('temple'), wind, banners)
  towers(B('temple'), wind)
  pagoda(B('pagoda'), wind)
  galleries(B('court'), wind, banners)
  bridge(B('west'))
  village(B('village'), wind, banners)

  const windOut = new Batch() // the outer islands and the ways to them
  for (const t of TOWERS) towerFrame(B(t.region), t)
  decks(B)
  bridges(B, windOut)
  RAILS.forEach((r, i) => slideRail(B(`way ${i}`), windOut, r))
  padStones(B('way pads'))
  group.add(windLines())

  // floating stones: still ones are merged, moving ones keep a mesh that LivingView moves with the collider
  STYLE.forEach((style, i) => {
    if (style !== 'float') return // icefloat: isle-crystal.ts
    const o = obbs[i]!
    const f = FLOATS.find(q => q.x === o.c.x && q.z === o.c.z)!
    const b = f.bob > 0 ? new Batch() : B(f.ice ? 'way ice' : Math.hypot(f.x, f.z) < 64 ? 'rim' : f.z < 0 ? 'way north' : f.x < 0 ? 'way west' : 'way east')
    const c: P3 = f.bob > 0 ? [0, 0, 0] : [o.c.x, o.c.y, o.c.z]
    floatStone(b, c, o.half.x, o.half.y, f.ice)
    if (f.bob > 0) {
      const m = add(b, mat, 'float')
      m.position.set(o.c.x, o.c.y, o.c.z)
      obbMeshes[i] = m
    }
  })

  for (const [name, b] of batches) if (!b.empty) add(b, mat, name)

  // hanging things: the arch look, plus a small sway
  const windMat = archWind()
  if (!wind.empty) add(wind, windMat, 'hanging')
  if (!windOut.empty) add(windOut, windMat, 'hanging out')
  if (banners.length) group.add(buildBanners(banners))

  const collider = new BoxCollider(ctx.live)
  return { group, obbMeshes, collidables: [collider], update: f => boom.update(f.dt), onEvents: (e, w) => boom.onEvents(e, w) }
}

let windMat: THREE.MeshStandardNodeMaterial | null = null
function archWind(): THREE.MeshStandardNodeMaterial {
  if (windMat) return windMat
  const m = (windMat = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }))
  surface(m, { uv: attribute<'vec2'>('uv', 'vec2'), layer: attribute<'float'>('lay', 'float'), color: attribute<'vec3'>('color', 'vec3') })
  const s = attribute<'vec2'>('swy', 'vec2')
  const a = sin(time.mul(1.7).add(s.y)).add(sin(time.mul(2.9).add(s.y.mul(2.3))).mul(0.4))
  const g = pushV(positionLocal.xz), kick = s.x.mul(4.5).min(0.7)
  m.userData.boom = Boom.current !== null
  m.positionNode = boomNode(positionLocal.add(vec3(a.mul(s.x), 0, sin(time.mul(1.3).add(s.y)).mul(s.x).mul(0.7))).add(vec3(g.x, g.length().mul(0.25), g.y).mul(kick)) as N)
  // lanterns: water puts them out, fire burns the paper; both come back as the mark fades
  const f = varying(marksV(positionLocal.xz)) as N
  const out = smoothstep(0.22, 0.4, f.z).max(smoothstep(0.1, 0.25, f.x).mul(smoothstep(0.96, 0.85, f.x))).max(smoothstep(0.5, 0.8, f.y).mul(0.6))
  m.emissiveNode = (m.emissiveNode as N).mul(out.oneMinus()).mul(lampFlicker(varying(g.length()))).mul(smoothstep(0.86, 0.98, f.x).mul(2.5).add(1))
  m.colorNode = mix(m.colorNode as N, vec3(0.03, 0.022, 0.02), smoothstep(0.1, 0.4, f.x).mul(0.85))
  return m
}

// --- pieces ------------------------------------------------------------------------------------------

/** Stone rail: posts with a lotus knob, carved panels between them, a round bar on top. */
function balustrade(b: Batch, c: P3, h: P3): void {
  const alongX = h[0] >= h[2]
  const half = alongX ? h[0] : h[2]
  const t = alongX ? h[2] : h[0]
  const y0 = c[1] - h[1]
  const g = y0 < 2 ? 0 : TERRACE.y
  const H = c[1] + h[1] - g
  const yaw = alongX ? 0 : Math.PI / 2
  b.at(c[0], g, c[2], yaw).ao(g, 1e9, 1)
  const n = Math.max(1, Math.round(half / 0.95))
  const w = half / n
  b.paint(C.stoneDark, L.STONE, 0.05).box(0, 0.02, 0, half + 0.12, 0.14, t + 0.06, 0.04)
  for (let k = 0; k < n; k++) {
    const x = -half + w * (2 * k + 1)
    b.paint(C.stone, L.STONE, 0.08).box(x, H * 0.44, 0, w - 0.02, H * 0.34, t * 0.6, 0.04)
    b.paint(C.stoneDark, L.STONE, 0.06)
    for (const s of [-1, 1]) {
      b.box(x, H * 0.44, s * t * 0.6, w - 0.26, H * 0.2, 0.015, 0.01)
      b.paint(C.stoneLight, L.STONE, 0.06)
      for (const q of [-1, 0, 1]) b.box(x + q * w * 0.36, H * 0.44, s * (t * 0.6 + 0.02), 0.09, 0.09, 0.02, 0.015)
      b.paint(C.stoneDark, L.STONE, 0.06)
    }
  }
  b.paint(C.stoneLight, L.STONE, 0.05).box(0, H - 0.1, 0, half, 0.1, t * 0.85, 0.06)
  for (let k = 0; k <= n; k++) {
    const x = -half + 2 * w * k
    b.at(c[0] + (alongX ? x : 0), g, c[2] + (alongX ? 0 : x), yaw)
    b.paint(C.stone, L.STONE, 0.08).box(0, H * 0.5, 0, 0.15, H * 0.5 + 0.03, Math.max(0.15, t * 0.95), 0.035)
    if (t < 0.2 || k === 0 || k === n) b.lathe(0, 0, [[0.1, H], [0.16, H + 0.08], [0.17, H + 0.16], [0.08, H + 0.27], [0, H + 0.3]], 10)
  }
  b.noAO()
}

/** Tall plaster wall with a stone foot, timber frame and a small tiled roof. */
function capWall(b: Batch, c: P3, h: P3): void {
  const top = c[1] + h[1]
  plasterWall(b, { region: 'court', x: c[0], z: c[2], y0: -0.6, y1: top - 0.35, len: h[2] * 2, axis: 'z', t: 0.24, window: false })
  buildRoof(b, { region: 'court', x: c[0], y: top - 0.42, z: c[2], hx: 0.78, hz: h[2] + 0.35, ix: 0, iz: h[2] + 0.35, rise: 0.44, sag: 0.2, gable: 0, up: 0, strips: 1, ridge: 0, tone: 0 }, { rafters: false, bells: false, ribGap: 0.3 })
  // fire-coloured round emblems on the faces that look at the court
  const s = Math.sign(c[0])
  for (const z of [-2.2, 2.2]) for (const f of [-1, 1]) {
    b.at(c[0] + f * 0.27, 2.75, c[2] + z, f > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI / 2)
    const col = [C.lacquer, C.blue, 0xb08a3a, C.jade][(s > 0 ? 0 : 1) + (z > 0 ? 2 : 0)]!
    b.paint(C.timber, L.PAINT).lathe(0, 0, [[0.62, 0], [0.62, 0.05], [0.54, 0.07]], 24)
    b.paint(col, L.PAINT).lathe(0, 0, [[0.54, 0.05], [0.2, 0.06], [0, 0.06]], 24)
    b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.4, 0.055], [0.39, 0.085], [0.33, 0.085], [0.32, 0.055]], 24)
    b.lathe(0, 0, [[0.14, 0.055], [0.1, 0.1], [0, 0.11]], 10)
  }
}

function hall(b: Batch, w: Batch, banners: Banner[]): void {
  // tie beams between the columns, brackets between them, and a ceiling
  const y = CT + 0.1
  for (const s of [-1, 1]) {
    const z = TZ + s * CZ
    const xs = [-CX[0]!, -CX[1]!, -CX[2]!, CX[2]!, CX[1]!, CX[0]!]
    for (let k = 0; k < 5; k++) {
      const m = (xs[k]! + xs[k + 1]!) / 2, half = (xs[k + 1]! - xs[k]!) / 2
      tieBeam(b, m, y - 0.35, z, half, 'x')
      bracket(b, m, CT + 0.05, z, 1.05)
      if (k === 2) for (const q of [-1.3, 1.3]) bracket(b, m + q, CT + 0.05, z, 0.85)
    }
    tieBeam(b, 0, y + 0.02, z, 11.8, 'x', 0.1, 0.24)
    for (const [z0, hz] of [[-3.55, 1.75], [0, 1.8], [3.55, 1.75]] as const) {
      tieBeam(b, s * CX[0]!, y - 0.35, TZ + z0, hz, 'z')
      bracket(b, s * CX[0]!, CT + 0.05, TZ + z0, 1.05)
    }
    tieBeam(b, s * CX[0]!, y + 0.02, TZ, 5.7, 'z', 0.1, 0.24)
  }
  b.at(0, 0, 0).noAO()
  b.paint(C.lacquerDark, L.PLANK, 0).bright(0.6).box(0, 11.18, TZ, 11.4, 0.04, 5.3, 0)
  for (let k = -4; k <= 4; k++) b.paint(C.timber, L.WOOD).box(k * 2.5, 11.06, TZ, 0.09, 0.12, 5.3, 0.02)
  for (let k = -2; k <= 2; k++) b.paint(C.timber, L.WOOD).box(0, 11.04, TZ + k * 2.1, 11.4, 0.11, 0.09, 0.02)
  // door frame in the middle bay: carved transom with warm paper
  b.at(0, 0, TZ + CZ)
  b.paint(C.lacquerDark, L.PAINT)
  for (const s of [-1, 1]) {
    for (const bay of [0, s * 5.3]) lattice(b, bay, 8.75, bay === 0 ? 2.55 : 1.6, 0.5, 0.1, 2.2)
  }
  // plaque
  b.at(0, 10.75, TZ + CZ + 1.7, 0, 0.22).noAO()
  b.paint(C.gold, L.GOLD).box(0, 0, 0, 1.75, 0.68, 0.07, 0.03)
  b.paint(0x14263f, L.PAINT, 0).box(0, 0, 0.05, 1.6, 0.54, 0.06, 0.02)
  b.paint(C.gold, L.GOLD)
  for (const s of [-0.95, 0, 0.95]) {
    b.box(s, 0.26, 0.12, 0.3, 0.035, 0.02, 0.01)
    b.box(s, 0.02, 0.12, 0.035, 0.36, 0.02, 0.01)
    b.box(s - 0.17, -0.18, 0.12, 0.13, 0.035, 0.02, 0.01)
    b.box(s + 0.19, -0.05, 0.12, 0.035, 0.22, 0.02, 0.01)
  }
  // back wall: the ring of the four elements behind the altar, glowing
  b.at(0, 7.3, TZ - CZ + 0.24, 0, Math.PI / 2).noAO()
  b.paint(C.gold, L.GOLD).lathe(0, 0, [[1.75, 0], [1.75, 0.1], [1.6, 0.14], [1.5, 0.1], [1.5, 0]], 40)
  b.paint(0xffb050, L.GLOW, 0).bright(2.4).lathe(0, 0, [[1.5, 0.04], [0, 0.05]], 40)
  const el = [0xff5a26, 0x3aa0ff, 0xd9a03a, 0x4fe0b8]
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4
    b.paint(C.timber, L.PAINT).lathe(Math.cos(a) * 0.85, Math.sin(a) * 0.85, [[0.42, 0.02], [0.42, 0.1], [0.34, 0.13]], 18)
    b.paint(el[k]!, L.GLOW, 0).bright(2.2).lathe(Math.cos(a) * 0.85, Math.sin(a) * 0.85, [[0.34, 0.12], [0, 0.16]], 18)
  }
  b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.3, 0.05], [0.3, 0.14], [0.2, 0.2], [0, 0.22]], 18)
  // altar: bronze bowl, candles, side vases
  const az = TZ - 4.1
  b.at(0, FLOOR + 0.7, az).paint(C.gold, L.GOLD).lathe(0, 0, [[0.28, 0], [0.18, 0.12], [0.24, 0.2], [0.5, 0.42], [0.54, 0.56], [0.46, 0.58], [0, 0.5]], 16)
  b.paint(0xff9a3a, L.GLOW, 0).bright(4).lathe(0, 0, [[0.4, 0.55], [0.28, 0.75], [0.1, 1.05], [0, 1.2]], 8)
  for (const s of [-1, 1]) for (const q of [1.3, 1.7, 2.1, 2.5]) {
    const h = 0.3 + (q * 7.3 % 1) * 0.35
    b.at(s * q, FLOOR + 0.7, az + (q % 0.8) * 0.3 - 0.1)
    b.paint(C.paper, L.PLASTER).lathe(0, 0, [[0.07, 0], [0.065, h], [0, h]], 8)
    b.paint(0xffc060, L.GLOW, 0).bright(5).lathe(0, 0, [[0.02, h], [0.045, h + 0.07], [0, h + 0.17]], 6)
  }
  // rope with charms across the front, lanterns under the eave, banners between the columns
  for (const [a, c, n] of [[-CX[2]!, CX[2]!, 5], [-CX[1]!, -CX[2]!, 3], [CX[2]!, CX[1]!, 3]] as const) charmRope(w, [a, 9.3, TZ + CZ + 0.48], [c, 9.3, TZ + CZ + 0.48], 0.45, 0.14, n)
  for (const x of [-13.2, -9.45, -5.3, 5.3, 9.45, 13.2]) paperLantern(w, x, 9.35, TZ + 7.7, 0.42, 0xff5418, 1.7)
  for (const s of [-1, 1]) for (const z of [-3, 0.2, 3.4]) paperLantern(w, s * 13.7, 9.35, TZ + z, 0.36, 0xff5418, 1.7)
  for (const s of [-1, 1]) for (const z of [-1.5, 1.6]) paperLantern(w, s * 2.6, 10.9, TZ + z, 0.46, 0xffa030, 1.8)
  banners.push({ p: [-5.3, 8.1, TZ + CZ + 0.5], dir: [1, 0], w: 1.3, h: 3.2, kind: 0, loose: 0.22 }, { p: [5.3, 8.1, TZ + CZ + 0.5], dir: [1, 0], w: 1.3, h: 3.2, kind: 1, loose: 0.22 })
  // long banners on the terrace wall, one per element
  ;[-13.6, -8.3, 8.3, 13.6].forEach((x, k) => {
    b.at(x, 0, FRONT + 0.52).noAO().paint(C.timber, L.WOOD).box(0, 2.72, 0, 0.95, 0.05, 0.05, 0.015)
    b.paint(C.gold, L.GOLD)
    for (const s of [-1, 1]) b.box(s * 0.97, 2.72, 0, 0.05, 0.075, 0.075, 0.02)
    banners.push({ p: [x, 2.68, FRONT + 0.56], dir: [1, 0], w: 1.4, h: 2.35, kind: [2, 0, 1, 3][k]!, loose: 0.1 })
  })
  // balcony of the upper storey
  const u = STOREYS[0]!
  rail(b, [[-u.hx - 0.75, 13.05, TZ + u.hz + 0.55], [u.hx + 0.75, 13.05, TZ + u.hz + 0.55]], 0.7, 1.45)
  rail(b, [[-u.hx - 0.75, 13.05, TZ - u.hz - 0.55], [u.hx + 0.75, 13.05, TZ - u.hz - 0.55]], 0.7, 1.45)
  for (const s of [-1, 1]) rail(b, [[s * (u.hx + 0.75), 13.05, TZ - u.hz - 0.55], [s * (u.hx + 0.75), 13.05, TZ + u.hz + 0.55]], 0.7, 1.45)
  b.at(0, 0, 0).paint(C.lacquerDark, L.PLANK, 0).box(0, 12.98, TZ, u.hx + 0.85, 0.07, u.hz + 0.68, 0.02)
  for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) bracket(b, k * 2.4, 16.1, TZ + s * (u.hz + 0.12), 0.85)
  for (const s of [-1, 1]) for (const z of [-1.6, 1.6]) bracket(b, s * (u.hx + 0.12), 16.1, TZ + z, 0.72)
  // banner poles in front of the terrace, at the court edge
  ;[-15.6, -9.2, 9.2, 15.6].forEach((x, k) => pole(b, banners, x, -19.4, k))
}

/** Tall standard: a pole with a side bar and a long banner. */
function pole(b: Batch, banners: Banner[], x: number, z: number, kind: number, along: [number, number] = [1, 0]): void {
  const y = heightAt(x, z)
  b.at(x, y, z).ao(y, 1e9, 0.8)
  b.paint(C.stone, L.STONE).box(0, 0.12, 0, 0.32, 0.22, 0.32, 0.05, 0.86)
  b.paint(C.timber, L.WOOD).lathe(0, 0, [[0.075, 0.2], [0.05, 6.2]], 8)
  b.noAO().paint(C.gold, L.GOLD).lathe(0, 0, [[0.05, 6.15], [0.12, 6.25], [0.12, 6.32], [0.04, 6.45], [0, 6.85]], 8)
  const yaw = Math.atan2(-along[1], along[0])
  b.at(x, y, z, yaw).paint(C.timber, L.WOOD).box(0.55, 5.9, 0, 0.62, 0.035, 0.035, 0.01)
  banners.push({ p: [x + along[0] * 0.62, y + 5.86, z + along[1] * 0.62], dir: along, w: 1.05, h: 3.9, kind, loose: 0.5 })
}

function towers(b: Batch, w: Batch): void {
  for (const s of [-1, 1]) {
    const x = s * 21.9, z = -28, y = 3.4
    for (const e of [-1, 1]) {
      tieBeam(b, x, 7.05, z + e * 1.9, 1.9, 'x', 0.16, 0.11)
      tieBeam(b, x + e * 1.9, 7.05, z, 1.9, 'z', 0.16, 0.11)
    }
    rail(b, [[x - 2.35, y, z + 2.35], [x + 2.35, y, z + 2.35]], 0.7, 1.2)
    rail(b, [[x + 2.35, y, z - 2.35], [x - 2.35, y, z - 2.35]], 0.7, 1.2)
    b.at(x, 0, z).noAO()
    if (s > 0) {
      // bronze bell with raised bands
      b.paint(C.timber, L.WOOD).box(0, 6.75, 0, 1.9, 0.12, 0.12, 0.03)
      b.paint(0x6f8f74, L.GOLD, 0).lathe(0, 0, [[0.1, 6.65], [0.12, 6.4], [0.42, 6.32], [0.56, 6.1], [0.62, 5.5], [0.66, 5.1], [0.78, 4.86], [0.78, 4.78], [0.62, 4.8]], 20)
      b.paint(C.gold, L.GOLD)
      for (const h of [6.05, 5.5, 5.05]) b.lathe(0, 0, [[0.55, h - 0.04], [0.69, h - 0.03], [0.69, h + 0.03], [0.55, h + 0.04]], 20)
    } else {
      // great drum on a stand
      b.at(x, 5.15, z, Math.PI / 2, Math.PI / 2)
      b.paint(C.lacquer, L.PAINT).lathe(0, 0, [[0.82, -0.75], [1.0, -0.35], [1.02, 0], [1.0, 0.35], [0.82, 0.75]], 22)
      b.paint(C.paper, L.PLASTER).lathe(0, 0, [[0.8, 0.76], [0, 0.78]], 22).lathe(0, 0, [[0.8, -0.76], [0, -0.78]], 22)
      b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.83, 0.66], [0.9, 0.7], [0.84, 0.78], [0.78, 0.78]], 22).lathe(0, 0, [[0.83, -0.66], [0.9, -0.7], [0.84, -0.78], [0.78, -0.78]], 22)
      b.paint(C.timber, L.WOOD).at(x, 0, z)
      for (const e of [-1, 1]) b.box(0, 4.0, e * 0.85, 0.7, 0.6, 0.1, 0.03, 0.7)
    }
    for (const sx of [-1, 1]) paperLantern(w, x + sx * 2.9, 6.6, z + 2.9, 0.28, 0xff5418, 1.7)
  }
}

function pagoda(b: Batch, w: Batch): void {
  const { x, z, base } = PAGODA
  for (const e of [-1, 1]) {
    tieBeam(b, x, base + 3.45, z + e * 3.1, 3.1, 'x', 0.2, 0.13)
    tieBeam(b, x + e * 3.1, base + 3.45, z, 3.1, 'z', 0.2, 0.13)
    for (const q of [-1.1, 1.1]) {
      bracket(b, x + q, base + 3.7, z + e * 3.1, 0.62)
      bracket(b, x + e * 3.1, base + 3.7, z + q, 0.62)
    }
  }
  b.at(0, 0, 0).noAO().paint(C.lacquerDark, L.PLANK, 0).bright(0.6).box(x, base + 4.12, z, 3.1, 0.05, 3.1, 0)
  // floor lines between the storeys: brackets and a rail that follows the roof top
  for (const s of STOREYS) if (s.region === 'pagoda') {
    const r = s.hx + 0.42
    const y = s.y0 + 0.92
    b.at(0, 0, 0).paint(C.lacquerDark, L.PLANK, 0).box(x, y - 0.06, z, r + 0.1, 0.07, r + 0.1, 0.02)
    rail(b, [[x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r], [x - r, y, z + r]], 0.55, 1.1)
    for (const q of [-1, 0, 1]) for (const e of [-1, 1]) {
      bracket(b, x + q * s.hx * 0.8, s.y1 - 0.75, z + e * (s.hz + 0.08), 0.5)
      bracket(b, x + e * (s.hx + 0.08), s.y1 - 0.75, z + q * s.hx * 0.8, 0.5)
    }
  }
  spire(b, base + 13.55)
  for (const [ry, d] of [[3.45, 5.0], [7.05, 4.35], [10.55, 3.8]] as const) for (const sx of [-1, 1]) for (const sz of [-1, 1]) paperLantern(w, x + sx * d, base + ry, z + sz * d, 0.26, 0xff5c1c, 1.7)
  charmRope(w, [x - 3.45, base + 3.05, z - 2.8], [x - 3.45, base + 3.05, z + 2.8], 0.3, 0.09, 4)
  paperLantern(w, x, base + 4.0, z, 0.42, 0xffa030, 1.8)
}

function galleries(b: Batch, w: Batch, banners: Banner[]): void {
  for (const s of [-1, 1]) {
    const x = s * 18.7
    for (const [z0, z1] of [[-15, -12.1], [-12.1, -9.1], [-9.1, -6.2]] as const) {
      const m = (z0 + z1) / 2
      tieBeam(b, x, 4.35, m, (z1 - z0) / 2, 'z', 0.16, 0.11)
      bracket(b, x, 4.55, m, 0.5)
      paperLantern(w, x - s * 0.55, 4.05, m, 0.27, 0xff5c1c, 1.7)
    }
    for (const z of [-15, -6.2]) tieBeam(b, s * 20.4, 4.4, z, 1.8, 'x', 0.14, 0.1)
    banners.push({ p: [s * 21.97, 3.9, -10.6], dir: [0, 1], w: 1.2, h: 2.5, kind: s > 0 ? 0 : 3, loose: 0.08 })
  }
}

function bridge(b: Batch): void {
  const K = BRIDGE
  b.at(0, 0, 0).noAO()
  const n = 40
  for (let k = 0; k < n; k++) {
    const u = -1 + (2 * k + 1) / n
    const y = bridgeY(u)
    const slope = Math.atan2(-2 * K.rise * u, K.half)
    b.at(K.x + u * K.half, y, K.z, -Math.PI / 2, slope)
    b.paint(C.timberLight, L.WOOD, 0.16).box(0, -0.05, 0, K.w + 0.12, 0.05, K.half / n - 0.012, 0.018)
  }
  const arc = (z: number, dy: number, m = 14): P3[] => Array.from({ length: m + 1 }, (_, i) => {
    const u = -1 + (2 * i) / m
    return [K.x + u * K.half, bridgeY(u) + dy, z] as P3
  })
  b.at(0, 0, 0)
  for (const s of [-1, 1]) {
    const z = K.z + s * (K.w - 0.05)
    b.paint(C.lacquerDark, L.PAINT, 0.02).beam(arc(K.z + s * (K.w - 0.15), -0.42), 0.12, 0.34)
    b.paint(C.lacquer, L.PAINT, 0.02).beam(arc(z, 0.72), 0.07, 0.12)
    b.paint(C.lacquer, L.PAINT, 0.02).beam(arc(z, 0.34), 0.045, 0.08)
    for (let i = 0; i <= 8; i++) {
      const u = -1 + i / 4
      const x = K.x + u * K.half, y = bridgeY(u)
      const end = i % 4 === 0
      b.at(x, y, z).paint(C.lacquer, L.PAINT, 0.05).box(0, 0.36, 0, end ? 0.11 : 0.065, end ? 0.62 : 0.45, end ? 0.11 : 0.065, 0.025)
      if (end) b.paint(C.gold, L.GOLD).lathe(0, 0, [[0.11, 0.98], [0.15, 1.02], [0.1, 1.08], [0.13, 1.16], [0.1, 1.24], [0, 1.4]], 10)
      b.at(0, 0, 0)
    }
    for (const u of [-0.42, 0.42]) {
      const x = K.x + u * K.half
      b.paint(C.lacquerDark, L.WOOD).box(x, bridgeY(u) - 1.2, K.z + s * 1.2, 0.13, 1.1, 0.13, 0.03)
    }
  }
  for (const s of [-1, 1]) masonry(b, [K.x + s * (K.half + 0.1), -0.35, K.z], [0.55, 0.4, K.w + 0.45], { px: true, nx: true, pz: true, nz: true }, { ground: -0.4, row: 0.4, coping: true })
}

/** Not breakable, no colliders: lantern strings, banners, well-worn details of the village and the road. */
function village(b: Batch, w: Batch, banners: Banner[]): void {
  const posts: [number, number][] = [[-7.4, 36.4], [0.2, 35.0], [8.2, 37.2], [16.6, 35.6]]
  const tops = posts.map(([x, z]) => {
    const y = heightAt(x, z)
    b.at(x, y, z).ao(y, 1e9, 0.9)
    b.paint(C.stone, L.STONE).box(0, 0.05, 0, 0.24, 0.16, 0.24, 0.04)
    b.paint(C.timber, L.WOOD).box(0, 2.1, 0, 0.07, 2.1, 0.07, 0.02)
    b.noAO().paint(C.lacquer, L.PAINT).box(0, 4.15, 0, 0.4, 0.05, 0.05, 0.015)
    return [x, y + 4.15, z] as P3
  })
  for (let k = 0; k + 1 < tops.length; k++) {
    const line = cord(w, tops[k]!, tops[k + 1]!, 0.55, 0.014, 12)
    for (const i of [2, 4, 6, 8, 10]) {
      const p = line[i]!
      paperLantern(w, p[0], p[1], p[2], 0.22, [0xff5a2a, 0xffb347, 0xff5a2a, 0xffd27a, 0xff5a2a][(i + k) % 5]!, 2.5)
    }
  }
  // lanterns at the house doors
  for (const h of HOUSES) for (const s of [-1, 1]) paperLantern(w, h.x + s * h.hx * 0.98, h.h - 0.12, h.z + h.door * (h.hz + 0.55), 0.21, 0xff5418, 1.7)
  pole(b, banners, -6.6, 23.4, 0)
  pole(b, banners, 5.4, 23.4, 1)
  pole(b, banners, -16.8, 26, 2)
  pole(b, banners, 17.2, 26, 3)
  // rope and charms on the gate
  charmRope(w, [-3.7, 4.7, 21.72], [3.7, 4.7, 21.72], 0.5, 0.13, 6)
}

/** Tie beams and brackets round the open ground floor of a tower house, and a gold point on a square top. */
function towerFrame(b: Batch, t: (typeof TOWERS)[number]): void {
  const [hx, hz] = t.tiers[0]!, y = t.floor + 3.6
  for (const e of [-1, 1]) {
    tieBeam(b, t.x, y - 0.4, t.z + e * hz, hx, 'x', 0.18, 0.12)
    tieBeam(b, t.x + e * hx, y - 0.4, t.z, hz, 'z', 0.18, 0.12)
    for (let k = 0; k < Math.round(hx / 1.1); k++) bracket(b, t.x - hx + ((k + 0.5) * 2 * hx) / Math.round(hx / 1.1), y - 0.12, t.z + e * hz, 0.55)
    for (let k = 0; k < Math.round(hz / 1.1); k++) bracket(b, t.x + e * hx, y - 0.12, t.z - hz + ((k + 0.5) * 2 * hz) / Math.round(hz / 1.1), 0.55)
  }
  b.at(t.x, 0, t.z).noAO().paint(C.lacquerDark, L.PLANK, 0).bright(0.6).box(0, y + 0.3, 0, hx, 0.05, hz, 0)
  const last = t.tiers[t.tiers.length - 1]!
  if (last[0] === last[1]) b.at(t.x, t.top - 0.1, t.z).paint(C.gold, L.GOLD).lathe(0, 0, [[0.34, 0], [0.4, 0.12], [0.16, 0.3], [0.24, 0.5], [0.27, 0.68], [0.1, 0.9], [0.14, 1.05], [0.05, 1.2], [0, 1.9]], 10)
}

/** A rock that hangs in the sky: paved top, rough cone below. */
function floatStone(b: Batch, c: P3, r: number, hy: number, ice = false): void {
  paving(b, c[0] - r, c[0] + r, c[2] - r, c[2] + r, c[1] + hy, r * 0.7, ice ? 0xdcf1ff : C.stoneLight)
  masonry(b, c, [r, hy, r], { px: true, nx: true, pz: true, nz: true }, { ground: -1e8, row: 0.55, coping: false, ...(ice ? { tint: 0xa5d2ee } : {}) })
  b.at(c[0], c[1] - hy, c[2]).noAO()
  const n = 9
  const ring = (y: number, k: number, ph: number): P3[] => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + ph
    const w = k * (0.8 + 0.35 * rnd())
    return [Math.cos(a) * w, y + (rnd() - 0.5) * 0.35, Math.sin(a) * w]
  })
  const rings = [ring(0.1, r * 1.12, 0), ring(-0.8, r * 1.0, 0.2), ring(-1.9, r * 0.66, 0.5), ring(-3.1, r * 0.34, 0.6)]
  for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) {
    const A = rings[j]![i]!, D = rings[j]![(i + 1) % n]!, E = rings[j + 1]![i]!, F = rings[j + 1]![(i + 1) % n]!
    for (const t of [[A, D, E], [D, F, E]] as const) facet(b, t[0], t[1], t[2], ice)
  }
  for (let i = 0; i < n; i++) facet(b, rings[3]![i]!, rings[3]![(i + 1) % n]!, [0, -4.4, 0], ice)
}
function facet(b: Batch, p: P3, q: P3, s: P3, ice = false): void {
  const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2]
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
  const l = (Math.hypot(nx, ny, nz) || 1) * (nx * (p[0] + q[0] + s[0]) + nz * (p[2] + q[2] + s[2]) < 0 ? -1 : 1)
  nx /= l; ny /= l; nz /= l
  b.paint(ice ? 0x8cc4ea : 0x8d7a6e, ice ? L.PLASTER : L.STONE, 0.12).poly([p, q, s], [nx, ny, nz], o => [o[0] + o[2], o[1]])
}
void coping
