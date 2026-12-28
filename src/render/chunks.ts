// Draws the chunk physics (src/sim/physics). Reads the sim only.
// Every chunk is a bevelled box with a surface from the shared library (planks, plaster, stone ...). The map says how a
// part looks (Part.style); whole roof, window and awning chunks get a shaped piece on top, which goes when the chunk breaks.
// Damage draws cracks, fire draws char and embers. Debris and small chips tumble. Dust is a pool of soft puffs.
import { hub } from './fx/hub'
import * as THREE from 'three/webgpu'
import { attribute, cameraWorldMatrix, Fn, mix, positionLocal, positionWorld, smoothstep, uv, varying, vec2, vec4 } from 'three/tsl'
import { veil } from './see'
import type { Part } from '../data/maps/sky-temple'
import type { SimEvent } from '../sim/events'
import { terrainAt } from '../sim/physics/geom'
import { MATERIAL_IDS } from '../sim/physics/materials'
import { LIMITS, type Chunk, type Debris } from '../sim/physics/phys'
import { pushOf, type Gust } from '../sim/physics/gust'
import type { World } from '../sim/world'
import { IDS, Phys } from './phys'
import { floorBelow } from './support'
import { bevelBox, InstBatch, Q0, UVM } from './world/arch-inst'
import { awning, latticePanel, lump, ridgeEnd, ridgePiece, roofPanel, shard } from './world/arch-pieces'
import { L } from './world/arch-tex'

type Look = { layer: number; col: THREE.Color; jit: number; bevel: number }
const look = (hex: number, layer: number, jit = 0.1, bevel = 0.025): Look => ({ layer, col: new THREE.Color(hex), jit, bevel })

/** Look by material, for structures without a style (other maps, loose pieces). Order: MATERIAL_IDS. */
const BY_MAT: Look[] = [
  look(0xb9ae9e, L.STONE, 0.14, 0.04), look(0xb5583f, L.BRICK, 0.08, 0.015), look(0x9a683a, L.PLANK, 0.14), look(0xffc98a, L.GLOW, 0.05, 0.01),
  look(0xbfe9ff, L.STONE, 0.05, 0.04), look(0x8d949f, L.GOLD, 0.05), look(0x7a5a3c, L.STONE, 0.12, 0.04), look(0xd8cdb8, L.STONE, 0.1, 0.03),
]
const BY_STYLE: Record<string, Look> = {
  footing: look(0xb3a896, L.BLOCK, 0.1, 0.03), post: look(0x5a3824, L.WOOD, 0.1), beam: look(0x63402a, L.WOOD, 0.1, 0.02), plaster: look(0xf3e6cf, L.PLASTER, 0.035, 0.01),
  gable: look(0xeadbc0, L.PLASTER, 0.03, 0.008), lattice: look(0xffb765, L.GLOW, 0.06, 0.01), fencepost: look(0x7d5533, L.WOOD, 0.14, 0.03), rail: look(0x8f6540, L.WOOD, 0.14, 0.02),
  crate: look(0xa8743f, L.PLANK, 0.1), plank: look(0xb98850, L.PLANK, 0.08, 0.02), lacquer: look(0xbd3420, L.PAINT, 0.05, 0.04), gold: look(0xe9ad3f, L.GOLD, 0.03, 0.03),
  plaque: look(0x17304f, L.PAINT, 0.02, 0.04), stone: look(0xc3b8a6, L.STONE, 0.08, 0.06),
  'roof-teal': look(0x3a8791, L.TILE, 0.09), 'roof-rust': look(0xb0573a, L.TILE, 0.09), 'roof-blue': look(0x3f6fa6, L.TILE, 0.09),
  'ridge-teal': look(0x357680, L.TILE, 0.04), 'ridge-rust': look(0x96472f, L.TILE, 0.04), 'ridge-blue': look(0x355f92, L.TILE, 0.04),
  'cloth-red': look(0xd8432c, L.CLOTH, 0.02), 'cloth-blue': look(0x2f77bd, L.CLOTH, 0.02), 'cloth-gold': look(0xe5a434, L.CLOTH, 0.02),
}
for (const l of Object.values(BY_STYLE)) if (l.layer === L.GLOW) l.col.multiplyScalar(1.5)
BY_MAT[3]!.col.multiplyScalar(0.8)
/** Inside of a roof or awning piece that is no longer whole. */
const RAW_ROOF = look(0x8b5a34, L.PLANK, 0.16, 0.02)

const DUST = [0xd3cbbf, 0xd9a48c, 0xd8b88c, 0xffe6c4, 0xe3f4ff, 0xffd98a, 0xb89a78, 0xf0e8da]

type Rec = { look: Look; part: Part | null; whole: boolean; kind: '' | 'roof' | 'ridge' | 'lattice' | 'cloth'; r: number; g: number; b: number; seed: number; mode: number; q: THREE.Quaternion | null; edge: number }
type Spin = { ref: Debris; q: THREE.Quaternion; ax: THREE.Vector3; w: number; shape: number; s: number; /** the engine moves it: its place */ phys?: boolean; x?: number; y?: number; z?: number }
type Chip = { x: number; y: number; z: number; vx: number; vy: number; vz: number; q: THREE.Quaternion; ax: THREE.Vector3; w: number; s: number; shape: number; life: number; r: number; g: number; b: number }

const CHIPS = 320
/** rubble that stays on the floor until the round ends; the oldest goes first */
const RUBBLE = 1100
const PUFFS = 420
const UP = new THREE.Vector3(0, 1, 0)
const XA = new THREE.Vector3(1, 0, 0), ZA = new THREE.Vector3(0, 0, 1)
const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453
  return s - Math.floor(s)
}

/** Soft camera-facing puffs with a lit and a shaded side. */
class Dust {
  readonly mesh: THREE.Mesh
  private a = new Float32Array(PUFFS * 8)
  private buf = new THREE.InstancedInterleavedBuffer(this.a, 8, 1)
  private p = Array.from({ length: PUFFS }, () => ({ x: 0, y: -500, z: 0, vx: 0, vy: 0, vz: 0, s: 1, grow: 1, life: 0, max: 1, r: 1, g: 1, b: 1 }))
  private head = 0
  private geo = new THREE.InstancedBufferGeometry()
  constructor() {
    const q = new THREE.PlaneGeometry(2, 2)
    for (const k of ['position', 'normal', 'uv']) this.geo.setAttribute(k, q.getAttribute(k))
    this.geo.setIndex(q.getIndex())
    this.buf.setUsage(THREE.DynamicDrawUsage)
    this.geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0))
    this.geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4))
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
    const A = attribute<'vec4'>('iA', 'vec4'), B = attribute<'vec4'>('iB', 'vec4')
    m.positionNode = Fn(() => {
      const c = attribute<'vec3'>('position', 'vec3').xy.mul(A.w)
      positionLocal.assign(A.xyz.add(cameraWorldMatrix.mul(vec4(c, 0, 0)).xyz))
      return positionLocal
    })()
    const p = uv().mul(2).sub(1)
    const seed = varying(A.w.mul(13).add(B.r.mul(50)))
    // three overlapping lobes make a small cloud
    const lobe = (cx: number, cy: number, r: number) => smoothstep(r, r * 0.35, p.sub(vec2(cx, cy)).length())
    const d = lobe(0, -0.05, 0.85).max(lobe(-0.38, 0.12, 0.55)).max(lobe(0.36, 0.22, 0.5))
    void seed
    const lit = smoothstep(-0.7, 0.7, p.y.sub(p.x.mul(0.5)))
    m.colorNode = varying(B.rgb).mul(mix(0.62, 1.06, lit))
    m.opacityNode = d.mul(varying(B.w)).mul(veil(positionWorld).mul(0.86).oneMinus())
    this.mesh = new THREE.Mesh(this.geo, m)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.geo.instanceCount = 1
    this.a[1] = -500
  }
  add(x: number, y: number, z: number, n: number, mat: number, speed: number, size: number): void {
    const c = TMP_C.setHex(DUST[mat] ?? DUST[7]!)
    for (let k = 0; k < n; k++) {
      const p = this.p[this.head]!
      this.head = (this.head + 1) % PUFFS
      const a = Math.random() * 6.283, sp = speed * (0.3 + Math.random() * 0.7)
      p.x = x + Math.cos(a) * size * 0.3
      p.y = y
      p.z = z + Math.sin(a) * size * 0.3
      p.vx = Math.cos(a) * sp
      p.vz = Math.sin(a) * sp
      p.vy = 0.5 + Math.random() * 1.3
      p.s = size * (0.35 + Math.random() * 0.45)
      p.grow = size * (0.7 + Math.random() * 0.9)
      p.life = p.max = 0.8 + Math.random() * 0.9
      const t = 0.88 + Math.random() * 0.2
      p.r = c.r * t
      p.g = c.g * t
      p.b = c.b * t
    }
  }
  update(dt: number): void {
    let n = 0
    const a = this.a
    for (const p of this.p) {
      if (p.life <= 0) continue
      p.life -= dt
      if (p.life <= 0) continue
      const drag = Math.exp(-2.6 * dt)
      p.vx *= drag
      p.vz *= drag
      p.vy = p.vy * drag + 0.25 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      p.s += p.grow * dt * drag
      p.grow *= Math.exp(-1.5 * dt)
      const t = p.life / p.max
      const o = n++ * 8
      a[o] = p.x; a[o + 1] = p.y; a[o + 2] = p.z; a[o + 3] = p.s
      a[o + 4] = p.r; a[o + 5] = p.g; a[o + 6] = p.b
      a[o + 7] = Math.min(1, (1 - t) * 8) * Math.min(1, t * 1.6) * 0.62
    }
    this.mesh.visible = n > 0
    this.geo.instanceCount = Math.max(1, n)
    if (n > 0) {
      this.buf.clearUpdateRanges()
      this.buf.addUpdateRange(0, n * 8)
      this.buf.needsUpdate = true
    }
  }
}
const TMP_C = new THREE.Color()

let view: ChunkView | null = null
/** the chunk view of the running match: the scenery throws its chips through this pool */
export const chunkView = (): ChunkView | null => view

export class ChunkView {
  readonly group = new THREE.Group()
  private box = new InstBatch(bevelBox(), LIMITS.chunks + 500 + RUBBLE, 'chunk boxes')
  private panel = new InstBatch(roofPanel(false), 900, 'roof panels')
  private panelEnd = new InstBatch(roofPanel(true), 160, 'roof eaves')
  private ridge = new InstBatch(ridgePiece(), 80, 'ridges')
  private curl = new InstBatch(ridgeEnd(), 40, 'ridge ends')
  private win = new InstBatch(latticePanel(), 120, 'windows')
  private cloth = new InstBatch(awning(), 40, 'awnings')
  private stone = new InstBatch(lump(), LIMITS.debris + CHIPS + RUBBLE, 'rubble')
  private tile = new InstBatch(shard(), LIMITS.debris + CHIPS + RUBBLE, 'shards')
  private all = [this.box, this.panel, this.panelEnd, this.ridge, this.curl, this.win, this.cloth, this.stone, this.tile]
  private dust = new Dust()
  private queue: SimEvent[] = []
  private recs: Rec[] = []
  private refs: (Chunk | undefined)[] = []
  private spins: (Spin | undefined)[] = []
  private chips: Chip[] = Array.from({ length: CHIPS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), w: 0, s: 0, shape: 0, life: 0, r: 1, g: 1, b: 1 }))
  private chipHead = 0
  private heap: { /** 3: a piece of a roof, timber with its tiles */ shape: 0 | 1 | 2 | 3; x: number; y: number; z: number; hx: number; hy: number; hz: number; q: THREE.Quaternion; r: number; g: number; b: number; layer: number; /** the way up when it lies: it leans on other parts */ up?: THREE.Vector3; /** it flies (a storm took it, or its floor is gone) */ v?: { x: number; y: number; z: number; ax: THREE.Vector3; w: number; /** seconds until it has reached the fighter who called it */ end?: number }; /** the engine moves it */ phys?: boolean }[] = []
  private heapLook = 0
  private heapHead = 0
  private heapNew = false
  private phys: World['phys'] | null = null
  private lastLive = -1
  private wait = 0
  private slopes = new Map<string, THREE.Quaternion>()
  private q = new THREE.Quaternion()
  private v = new THREE.Vector3()
  /** camera shake amount 0..1 (read by the app) */
  shake = 0

  /** the engine that moves the rubble and the stones, if it is there (render/phys) */
  private linked: Phys | null = null
  private get engine(): Phys | null {
    const p = Phys.current
    if (!p?.on) return null
    if (this.linked !== p) {
      this.linked = p
      p.owner(IDS.heap, IDS.stone, () => void (this.heapNew = true))
      p.owner(IDS.stone, IDS.bit, () => void (this.heapNew = true))
    }
    return p
  }
  /** A new thing on the heap. The oldest one goes when there is no room. */
  private lay(item: (typeof this.heap)[number], v?: { x: number; y: number; z: number }, spin = 0): void {
    let i = this.heap.length
    if (i < RUBBLE) this.heap.push(item)
    else {
      i = this.heapHead
      this.heap[i] = item
      this.heapHead = (i + 1) % RUBBLE
    }
    this.heapNew = true
    const p = this.engine
    if (!p) return
    const { hx, hy, hz } = item, ball = item.shape === 1 || item.shape === 2, k = ball ? 0.8 : 1
    delete item.v
    const m = hx * hy * hz * 8 * (item.shape === 0 || item.shape === 3 ? 0.6 : 2) * (ball ? 0.5 : 1)
    p.add(IDS.heap + i, Float32Array.of(hx * k, hy * k, hz * k), item.x, item.y, item.z, [item.q.x, item.q.y, item.q.z, item.q.w], v ? [v.x, v.y, v.z] : [0, 0, 0], [(Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin], m, m < 0.12)
    item.phys = true
  }

  constructor() {
    this.group.name = 'chunks'
    view = this
    for (const b of this.all) this.group.add(b.mesh)
    this.group.add(this.dust.mesh)
  }

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) if (e.kind === 'shatter' || e.kind === 'collapse' || e.kind === 'impact' || e.kind === 'splat' || e.kind === 'groundbounce' || e.kind === 'crash' || e.kind === 'bodyhit') this.queue.push(e)
  }

  /** Find how a chunk looks: the part of the map it was cut from. */
  private record(world: World, c: Chunk, fresh: boolean): Rec {
    let part: Part | null = null
    const st = c.struct >= 0 ? world.phys.structs[c.struct] : undefined
    const def = st ? world.level.structures?.[c.struct] : undefined
    if (def && def.name === st!.name) {
      const mat = MATERIAL_IDS[c.mat]
      let best = 1e9
      for (const p of def.parts) {
        if (p.mat !== mat || Math.abs(c.x - p.x) > p.hx + 0.01 || Math.abs(c.y - p.y) > p.hy + 0.01 || Math.abs(c.z - p.z) > p.hz + 0.01) continue
        const vol = p.hx * p.hy * p.hz // the smallest part that holds the chunk
        if (vol < best) {
          best = vol
          part = p
        }
      }
    }
    const style = part?.style ?? ''
    let l = BY_STYLE[style] ?? BY_MAT[c.mat] ?? BY_MAT[0]!
    const kind = style.startsWith('roof') ? 'roof' : style.startsWith('ridge') ? 'ridge' : style.startsWith('cloth') ? 'cloth' : style === 'lattice' ? 'lattice' : ''
    if (!fresh && (kind === 'roof' || kind === 'ridge')) l = hash(c.x, c.y, c.z) < 0.4 ? l : RAW_ROOF
    const h = hash(c.x * 1.7, c.y * 2.3, c.z * 1.1)
    const k = 1 + (h - 0.5) * 2 * l.jit
    const w = (hash(c.z, c.x, c.y) - 0.5) * l.jit * 0.5
    const grain = l.layer === L.WOOD || l.layer === L.PAINT || l.layer === L.PLANK || l.layer === L.TILE
    const mode = !grain ? UVM.Y : c.hx >= c.hy && c.hx >= c.hz ? UVM.X : c.hy >= c.hz ? UVM.Y : UVM.Z
    let q: THREE.Quaternion | null = null
    if (part?.slope) {
      const key = `${part.slope.dir}/${part.slope.k.toFixed(3)}`
      q = this.slopes.get(key) ?? null
      if (!q) {
        q = new THREE.Quaternion().setFromAxisAngle(UP, part.slope.dir > 0 ? 0 : Math.PI).multiply(new THREE.Quaternion().setFromAxisAngle(XA, Math.atan(part.slope.k)))
        this.slopes.set(key, q)
      }
    }
    // is this the first or last chunk of its row?
    const edge = part ? (c.x + c.hx > part.x + part.hx - 0.02 ? 1 : 0) + (c.x - c.hx < part.x - part.hx + 0.02 ? 2 : 0) : 0
    return { look: l, part, whole: fresh, kind, r: l.col.r * k * (1 + w), g: l.col.g * k, b: l.col.b * k * (1 - w), seed: h, mode, q, edge }
  }

  /** Pieces that fly off a surface with normal n. shape: 0 wood splinter, 1 roof tile, 2 stone. dust: material index or -1 */
  burst(x: number, y: number, z: number, nx: number, ny: number, nz: number, count: number, shape: 0 | 1 | 2, c: { r: number; g: number; b: number }, size: number, speed: number, dust = -1): void {
    const from = this.chipHead
    this.chip(x, y, z, count, shape, c, size, speed * 0.55)
    for (let k = 0; k < count; k++) {
      const p = this.chips[(from + k) % CHIPS]!
      p.vx += nx * speed * (0.5 + Math.random() * 0.7)
      p.vy += ny * speed * 0.6
      p.vz += nz * speed * (0.5 + Math.random() * 0.7)
    }
    if (dust >= 0) this.dust.add(x + nx * 0.2, y, z + nz * 0.2, Math.min(5, 1 + (count >> 2)), dust, speed * 0.35, 0.7)
  }

  /** A part of a roof or a wall has reached the floor: here it lies as tiles, broken planks or blocks in its own colour. */
  rubble(x: number, y: number, z: number, size: number, layer: number, r: number, g: number, b: number): void {
    const R = Math.random
    if (layer === L.GLOW || layer === L.CLOTH || layer === L.CRACK) return // paper and cloth leave nothing
    const shape = layer === L.TILE ? 1 : layer === L.WOOD || layer === L.PLANK || layer === L.PAINT || layer === L.GOLD ? 0 : 2
    const n = shape === 1 ? 3 : shape === 0 ? 1 + (R() < 0.35 ? 1 : 0) : 1 + (R() < 0.6 ? 1 : 0)
    const s0 = Math.min(1, 0.45 + size)
    for (let k = 0; k < n; k++) {
      const a = R() * 6.283, d = R() * 0.55, t = 0.72 + R() * 0.4
      const yaw = this.q.setFromAxisAngle(UP, R() * 6.283).clone()
      // it lies nearly flat, some pieces lean on others
      this.v.set(R() - 0.5, 0, R() - 0.5).normalize()
      const lean = R() < 0.25 ? 0.35 + R() * 0.45 : R() * 0.14
      const q = new THREE.Quaternion().setFromAxisAngle(this.v, lean).multiply(yaw)
      let hx: number, hy: number, hz: number
      if (shape === 1) hx = hy = hz = (0.1 + R() * 0.07) * s0 * 1.25
      else if (shape === 0) {
        hx = (0.05 + R() * 0.07) * s0
        hy = 0.025 + R() * 0.035
        hz = (0.25 + R() * 0.5) * s0
      } else {
        hx = (0.1 + R() * R() * 0.22) * s0
        hy = hx * (0.55 + R() * 0.3)
        hz = hx * (0.8 + R() * 0.5)
      }
      const item = { shape: shape as 0 | 1 | 2, x: x + Math.cos(a) * d, y: y + hy * 0.75 + Math.sin(lean) * hz * 0.45, z: z + Math.sin(a) * d, hx, hy, hz, q, r: r * t, g: g * t, b: b * t, layer }
      // several bits of one part do not start in one place
      if (this.engine) item.y += k * hy * 2.2 + 0.05
      this.lay(item, { x: (R() - 0.5) * 2, y: 0.6 + R(), z: (R() - 0.5) * 2 }, 5)
    }
  }

  /** The part itself falls: a panel of a wall, a piece of the roof. It turns over and stays on the floor. */
  private slab(c: Chunk, r: Rec): void {
    const h = [c.hx, c.hy, c.hz], most = Math.max(...h)
    if (most < 0.2 || r.kind === 'lattice' || r.kind === 'cloth') return
    const R = Math.random, thin = h.indexOf(Math.min(...h))
    // the thin side is its own up, so it comes to lie on the broad side
    const q = thin === 1 ? new THREE.Quaternion() : new THREE.Quaternion().setFromAxisAngle(thin === 0 ? ZA : XA, Math.PI / 2)
    const [hx, hy, hz] = thin === 0 ? [h[1]!, h[0]!, h[2]!] : thin === 2 ? [h[0]!, h[2]!, h[1]!] : [h[0]!, h[1]!, h[2]!]
    const roof = r.kind === 'roof' || r.kind === 'ridge'
    const a = R() * 6.283, sp = 1 + R() * 3.4, lean = 0.1 + R() * 0.3, k = 0.8 + R() * 0.12
    const item = { shape: (roof ? 3 : 0) as 0 | 3, x: c.x, y: c.y, z: c.z, hx: hx * k, hy: Math.max(0.05, Math.min(hy, hx * 0.5) * k), hz: hz * k, q, r: r.r, g: r.g, b: r.b, layer: roof ? L.TILE : r.look.layer, up: new THREE.Vector3(Math.cos(a * 3) * lean, 1, Math.sin(a * 3) * lean).normalize(),
      v: { x: Math.cos(a) * sp, y: 0.8 + R() * 2.4, z: Math.sin(a) * sp, ax: new THREE.Vector3(R() - 0.5, (R() - 0.5) * 0.4, R() - 0.5).normalize(), w: (R() - 0.5) * (5 / (0.4 + most)) } }
    const v = item.v
    this.lay(item, v, 2.5 / (0.4 + most))
    if (!this.engine) item.v = v
  }

  /** A big part of a building goes: a cloud, stones and splinters. */
  blowUp(x: number, y: number, z: number, n: number, size: number, speed: number): void {
    this.dust.add(x, y, z, n, 7, 3 + speed * 3, size)
    this.chip(x, y, z, n, 2, BY_MAT[0]!.col, 0.12, 7 * speed)
    this.chip(x, y, z, n, 0, BY_MAT[2]!.col, 0.09, 7 * speed)
  }

  private chip(x: number, y: number, z: number, n: number, shape: number, c: { r: number; g: number; b: number }, s: number, speed: number): void {
    for (let k = 0; k < n; k++) {
      const p = this.chips[this.chipHead]!
      this.chipHead = (this.chipHead + 1) % CHIPS
      const a = Math.random() * 6.283, sp = speed * (0.3 + Math.random() * 0.9)
      p.x = x + (Math.random() - 0.5) * 0.7
      p.y = y + (Math.random() - 0.5) * 0.3
      p.z = z + (Math.random() - 0.5) * 0.5
      p.vx = Math.cos(a) * sp
      p.vz = Math.sin(a) * sp
      p.vy = 1.5 + Math.random() * 3.5
      p.q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      p.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      p.w = 6 + Math.random() * 12
      p.s = s * (0.55 + Math.random() * 0.8)
      p.shape = shape
      p.life = 2.2 + Math.random() * 1.6
      const t = 0.8 + Math.random() * 0.35
      p.r = c.r * t
      p.g = c.g * t
      p.b = c.b * t
    }
  }

  /** Abilities and fast fighters throw the rubble that lies in their way (sim/physics/gust.ts). */
  push(list: readonly Gust[]): void {
    const heap = this.heap
    if (list.length === 0 || heap.length === 0) return
    let n = 0
    const p = this.engine
    if (p) this.pushStones(p, list)
    for (let i = 0; i < heap.length; i++) {
      const q = heap[i]!
      if (q.phys && p) {
        if (p.state[IDS.heap + i] === 1) {
          const o = (IDS.heap + i) * 13, a = p.pose
          if (a[o + 7]! ** 2 + a[o + 8]! ** 2 + a[o + 9]! ** 2 > 14) continue
        }
        for (const g of list) {
          if (Math.abs(q.x - g.x) > g.r || Math.abs(q.z - g.z) > g.r) continue
          if (!pushOf(g, q.x, q.y, q.z, Math.min(1, (q.hx + q.hz) * 1.1), this.air)) continue
          const own = 0.7 + Math.random() * 0.6, s = () => (Math.random() - 0.5) * 9
          p.vel(IDS.heap + i, [this.air.x * own, this.air.y * own, this.air.z * own], [s(), s(), s()], g.force >= 8 ? Math.hypot(q.x - g.x, q.z - g.z) / 60 : 0)
          if (++n > 160) return
          break
        }
        continue
      }
      // what flies already, or was thrown in this moment, is left alone
      if (q.v && q.v.x * q.v.x + q.v.y * q.v.y + q.v.z * q.v.z > 6) continue
      for (const g of list) {
        if (Math.abs(q.x - g.x) > g.r || Math.abs(q.z - g.z) > g.r) continue
        if (!pushOf(g, q.x, q.y, q.z, Math.min(1, (q.hx + q.hz) * 1.1), this.air)) continue
        const v = (q.v ??= { x: 0, y: 0, z: 0, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 0 })
        const own = 0.7 + Math.random() * 0.6
        v.x = this.air.x * own
        v.y = this.air.y * own
        v.z = this.air.z * own
        v.w = 4 + Math.random() * 9
        if (++n > 120) return
        break
      }
    }
  }

  /** The stones of the sim are drawn where the engine has them. */
  private pushStones(p: Phys, list: readonly Gust[]): void {
    for (let i = 0; i < LIMITS.debris; i++) {
      const id = IDS.stone + i
      if (p.state[id] === 0) continue
      const o = id * 13, a = p.pose, x = a[o]!, y = a[o + 1]!, z = a[o + 2]!
      if (a[o + 7]! ** 2 + a[o + 8]! ** 2 + a[o + 9]! ** 2 > 14) continue
      for (const g of list) {
        if (Math.abs(x - g.x) > g.r || !pushOf(g, x, y, z, 0.45, this.air)) continue
        p.vel(id, [this.air.x, this.air.y, this.air.z], [Math.random() * 6, Math.random() * 6, Math.random() * 6], g.force >= 8 ? Math.hypot(x - g.x, z - g.z) / 60 : 0)
        break
      }
    }
  }

  /** Boulder calls the stones that lie there: they fly to him and are gone. */
  gather(x: number, y: number, z: number, r: number, tx: number, ty: number, tz: number): void {
    let n = 0, at = -1
    for (const q of this.heap) {
      at++
      if (q.y < -90 || q.v?.end !== undefined || Math.abs(q.y - y) > 5 || (q.x - x) ** 2 + (q.z - z) ** 2 > r * r) continue
      if (q.phys) {
        this.engine?.del(IDS.heap + at)
        q.phys = false
      }
      const T = 0.3 + Math.hypot(tx - q.x, tz - q.z) * 0.03 + Math.random() * 0.2
      q.v = { x: (tx - q.x) / T, y: (ty - q.y) / T, z: (tz - q.z) / T, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 8 + Math.random() * 8, end: T }
      if (++n > 80) return
    }
  }

  /** Rubble that lies: a storm picks it up, and it falls when its floor is gone. */
  private readonly air = { x: 0, y: 0, z: 0 }
  private stir(world: World, dt: number): boolean {
    const heap = this.heap
    if (heap.length === 0 || dt <= 0) return false
    let any = false
    const p = this.engine
    if (p) for (let i = 0; i < heap.length; i++) {
      const q = heap[i]!
      if (!q.phys || p.state[IDS.heap + i] === 0) continue
      const o = (IDS.heap + i) * 13, a = p.pose
      q.x = a[o]!
      q.y = a[o + 1]!
      q.z = a[o + 2]!
      q.q.set(a[o + 3]!, a[o + 4]!, a[o + 5]!, a[o + 6]!)
      if (p.state[IDS.heap + i] === 1) any = true
      if (q.y < -60) {
        p.del(IDS.heap + i)
        q.phys = false
        q.hx = q.hy = q.hz = 0.0001
      }
    }
    const loose = (q: (typeof heap)[number]): NonNullable<(typeof heap)[number]['v']> => (q.v ??= { x: 0, y: 0, z: 0, ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 4 + Math.random() * 8 })
    // the floor under it
    for (let n = Math.min(14, heap.length); n > 0; n--) {
      const q = heap[(this.heapLook = (this.heapLook + 1) % heap.length)]!
      if (!q.phys && !q.v && floorBelow(world, q.x, q.y, q.z) < q.y - q.hy - 0.35) loose(q)
    }
    if (world.zones.some(z => (z.elem === 4 || z.elem === 6) && z.pull > 0 && z.every > 0)) {
      let n = 0
      for (let i = 0; i < heap.length; i++) {
        const q = heap[i]!
        if (q.phys && p) {
          const id = IDS.heap + i, o = id * 13, a = p.pose, v = this.air, lies = p.state[id] === 2
          if (n > 150 || (lies && Math.random() > dt * 6)) continue
          v.x = a[o + 7]!
          v.y = a[o + 8]!
          v.z = a[o + 9]!
          if (!hub().whirl(q.x, q.y, q.z, 0.7 + ((q.hx * 97) % 1) * 0.6, v, dt)) continue
          n++
          p.vel(id, [v.x, v.y + 8 * dt, v.z], lies ? [Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4] : [a[o + 10]!, a[o + 11]!, a[o + 12]!])
          continue
        }
        const was = q.v, v = was ?? this.air
        if (!was) v.x = v.y = v.z = 0
        // not all at once
        if (!was && Math.random() > dt * 6) continue
        if (n > 150 || !hub().whirl(q.x, q.y, q.z, 0.7 + ((q.hx * 97) % 1) * 0.6, v, dt)) continue
        n++
        if (!was) {
          const go = loose(q)
          go.x = v.x
          go.y = v.y
          go.z = v.z
        }
      }
    }
    for (const q of heap) {
      const v = q.v
      if (!v) continue
      any = true
      if (v.end !== undefined) {
        v.end -= dt
        q.x += v.x * dt
        q.y += v.y * dt
        q.z += v.z * dt
        q.q.premultiply(this.q.setFromAxisAngle(v.ax, v.w * dt))
        if (v.end <= 0) {
          q.hx = q.hy = q.hz = 0.0001
          q.y = -99
          delete q.v
        }
        continue
      }
      v.y -= 17 * dt
      q.x += v.x * dt
      q.y += v.y * dt
      q.z += v.z * dt
      q.q.premultiply(this.q.setFromAxisAngle(v.ax, v.w * dt))
      if (v.y > 0) continue
      const g = floorBelow(world, q.x, q.y - v.y * dt, q.z) + q.hy * 0.75
      if (q.y > g) {
        if (q.y < -50) q.hx = q.hy = q.hz = 0.0001
        continue
      }
      q.y = g
      v.x *= 0.5
      v.z *= 0.5
      v.w *= 0.4
      if (v.y < -3) {
        v.y *= -0.3
        continue
      }
      v.y = 0
      this.settle(q.q, dt * 3, q.up)
      if (Math.abs(v.x) + Math.abs(v.z) < 0.4) delete q.v
    }
    return any
  }

  update(world: World, dt: number): void {
    const p = world.phys
    this.shake = p.shake
    if (p !== this.phys) {
      // new match or a rebuilt yard: all chunks are whole again
      this.phys = p
      this.refs.length = this.recs.length = this.spins.length = 0
      this.lastLive = -1
      this.heap.length = this.heapHead = 0
      if (this.engine) for (let i = IDS.heap; i < IDS.bit; i++) this.engine.del(i)
      for (let i = 0; i < p.chunks.length; i++) {
        const c = p.chunks[i]!
        if (!c.alive) continue
        this.refs[i] = c
        this.recs[i] = this.record(world, c, world.tick < 2 || c.hp === c.maxHp)
      }
    }
    // what broke since the last frame: whole roof pieces throw their tiles
    let dirty = this.queue.length > 0 || p.live !== this.lastLive || p.groups.length > 0
    // a part that is broken leaves a slab; a part that is only cut into smaller ones does not
    const broke = new Set<string>()
    for (const e of this.queue) if (e.kind === 'shatter') broke.add(`${e.x}/${e.y}/${e.z}`)
    if (dirty) for (let i = 0; i < this.refs.length; i++) {
      const c = this.refs[i]
      if (!c || (c.alive && p.chunks[i] === c)) continue
      const r = this.recs[i]!
      if (r.whole && (r.kind === 'roof' || r.kind === 'ridge')) this.chip(c.x, c.y + 0.2, c.z, 3, 1, r, 0.13, 2.5)
      if (broke.has(`${c.x}/${c.y}/${c.z}`)) this.slab(c, r)
      this.refs[i] = undefined
    }
    for (const e of this.queue) {
      if (e.kind === 'shatter') {
        const m = e.a | 0
        this.dust.add(e.x, e.y, e.z, 1, m, 1.2, 0.9)
        const l = BY_MAT[m] ?? BY_MAT[0]!
        this.chip(e.x, e.y, e.z, 2, m === 2 ? 0 : m === 1 || m === 3 ? 1 : 2, l.col, m === 2 ? 0.05 : 0.06, 3)
      } else if (e.kind === 'collapse') this.dust.add(e.x, e.y + 0.4, e.z, Math.min(34, 10 + e.a), 7, 6, 2.1)
      else if (e.kind === 'impact' && e.a > 4000) this.dust.add(e.x, e.y, e.z, 3, 7, 2, 0.8)
      else if (e.kind === 'splat' || e.kind === 'groundbounce' || e.kind === 'bodyhit') this.dust.add(e.x, e.y + 0.1, e.z, 5, 7, 3, 0.8)
    }
    this.queue.length = 0
    this.dust.update(dt)

    // debris rotation: spin in the air, settle flat on the ground
    let moving = false
    for (let i = 0; i < p.debris.length; i++) {
      const d = p.debris[i]!
      let s = this.spins[i]
      if (!s || s.ref !== d) {
        s = this.spins[i] = { ref: d, q: new THREE.Quaternion().setFromAxisAngle(UP, Math.random() * 6.28), ax: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 5 + Math.random() * 8, shape: 0, s: 0.8 + Math.random() * 0.5 }
        s.shape = d.mat === 2 ? 0 : d.mat === 1 || d.mat === 3 || d.mat === 4 ? 1 : 2
        moving = true
        const p = this.engine
        if (p && d.alive) {
          // it starts like the stone of the sim, then it meets the other parts
          const R = d.r * s.s, h = s.shape === 0 ? [R * 0.75, R * 0.32, R * 2.3] : [R * 0.78, R * 0.6, R * 0.78]
          p.add(IDS.stone + i, Float32Array.from(h), d.x, d.y, d.z, [s.q.x, s.q.y, s.q.z, s.q.w], [d.vx, d.vy, d.vz], [s.ax.x * s.w, s.ax.y * s.w, s.ax.z * s.w], h[0]! * h[1]! * h[2]! * 8 * (s.shape === 0 ? 0.6 : 2.2), true)
          s.phys = true
        }
      }
      if (s.phys) {
        const p = this.engine, id = IDS.stone + i
        if (!d.alive || !p) {
          p?.del(id)
          s.phys = false
        } else {
          const o = id * 13, a = p.pose
          s.x = a[o]!
          s.y = a[o + 1]!
          s.z = a[o + 2]!
          s.q.set(a[o + 3]!, a[o + 4]!, a[o + 5]!, a[o + 6]!)
          if (p.state[id] === 1) moving = true
        }
        continue
      }
      if (!d.alive || d.sleep >= 45) continue
      moving = true
      if (d.sleep > 0) this.settle(s.q, dt)
      else {
        const sp = Math.min(1, (Math.abs(d.vx) + Math.abs(d.vy) + Math.abs(d.vz)) * 0.25)
        s.q.premultiply(this.q.setFromAxisAngle(s.ax, s.w * sp * dt))
      }
    }
    let chips = this.stir(world, dt)
    for (const c of this.chips) {
      if (c.life <= 0) continue
      chips = true
      c.life -= dt
      c.vy -= 14 * dt
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.z += c.vz * dt
      const g = c.vy < 0 && c.y < 8 ? (terrainAt(world.geo.hf, c.x, c.z)?.h ?? -99) + c.s * 0.4 : -99
      if (c.y < g) {
        c.y = g
        c.vy = c.vy < -2 ? -c.vy * 0.3 : 0
        c.vx *= 0.6
        c.vz *= 0.6
        c.w *= 0.5
        this.settle(c.q, dt * 3)
      } else c.q.premultiply(this.q.setFromAxisAngle(c.ax, c.w * dt))
    }

    // rewrite the instances only when something changed (burning chunks change every frame)
    if (!dirty) for (let i = 0; i < p.chunks.length && !dirty; i++) dirty = p.chunks[i]!.alive && p.chunks[i]!.burn > 0
    this.wait -= 1
    if (!dirty && !moving && !chips && !this.heapNew && this.wait > 0) return
    this.heapNew = false
    this.wait = chips || moving ? 1 : 30
    this.lastLive = p.live
    for (const b of this.all) b.begin()
    for (let i = 0; i < p.chunks.length; i++) {
      const c = p.chunks[i]!
      if (!c.alive) continue
      let r = this.recs[i]
      if (this.refs[i] !== c || !r) {
        this.refs[i] = c
        r = this.recs[i] = this.record(world, c, false)
      }
      this.draw(c, r)
    }
    for (let i = 0; i < p.debris.length; i++) {
      const d = p.debris[i]!
      if (!d.alive) continue
      const s = this.spins[i]!
      const l = BY_MAT[d.mat] ?? BY_MAT[0]!
      const k = 0.75 + 0.3 * s.s
      const R = d.r * s.s
      if (s.phys) {
        if (s.shape === 0) this.box.add(s.x!, s.y!, s.z!, R * 0.75, R * 0.32, R * 2.3, 0.015, s.q, l.col.r * k, l.col.g * k, l.col.b * k, UVM.OWN, L.WOOD, 0, 0, s.s)
        else (s.shape === 1 ? this.tile : this.stone).add(s.x!, s.y!, s.z!, R, R, R, 0, s.q, l.col.r * k, l.col.g * k, l.col.b * k, UVM.OWN, 0, 0, 0, s.s)
        continue
      }
      if (s.shape === 0) this.box.add(d.x, d.y - d.r * 0.55, d.z, R * 0.75, R * 0.32, R * 2.3, 0.015, s.q, l.col.r * k, l.col.g * k, l.col.b * k, UVM.OWN, L.WOOD, 0, 0, s.s)
      else (s.shape === 1 ? this.tile : this.stone).add(d.x, d.y - d.r * 0.25, d.z, R, R, R, 0, s.q, l.col.r * k, l.col.g * k, l.col.b * k, UVM.OWN, 0, 0, 0, s.s)
    }
    for (const c of this.chips) {
      if (c.life <= 0) continue
      const s = c.s * Math.min(1, c.life * 2.5)
      if (c.shape === 0) this.box.add(c.x, c.y, c.z, s * 0.6, s * 0.3, s * 2.4, 0.005, c.q, c.r, c.g, c.b, UVM.OWN, L.WOOD)
      else (c.shape === 1 ? this.tile : this.stone).add(c.x, c.y, c.z, s, s, s, 0, c.q, c.r, c.g, c.b, UVM.OWN, 0)
    }
    for (const c of this.heap) {
      if (c.shape === 0) this.box.add(c.x, c.y, c.z, c.hx, c.hy, c.hz, 0.012, c.q, c.r, c.g, c.b, UVM.OWN, c.layer, 0.35)
      else if (c.shape === 3) {
        this.box.add(c.x, c.y, c.z, c.hx, c.hy, c.hz, 0.02, c.q, RAW_ROOF.col.r * 0.6, RAW_ROOF.col.g * 0.6, RAW_ROOF.col.b * 0.6, UVM.OWN, L.PLANK, 0.35)
        this.v.set(0, c.hy, 0).applyQuaternion(c.q)
        this.panel.add(c.x + this.v.x, c.y + this.v.y, c.z + this.v.z, c.hx, 1, c.hz, 0, c.q, c.r, c.g, c.b, UVM.OWN, 0, 0.2)
      }
      else (c.shape === 1 ? this.tile : this.stone).add(c.x, c.y, c.z, c.hx, c.hy, c.hz, 0, c.q, c.r, c.g, c.b, UVM.OWN, 0)
    }
    for (const b of this.all) b.end()
  }

  /** Turn slowly until the piece lies flat. */
  private settle(q: THREE.Quaternion, dt: number, up = UP): void {
    this.v.set(0, 1, 0).applyQuaternion(q)
    const flat = this.v.y < 0 ? -1 : 1
    this.q.setFromUnitVectors(this.v, UP2.copy(up).multiplyScalar(flat))
    this.q.slerp(Q0, Math.max(0, 1 - dt * 10))
    q.premultiply(this.q)
  }

  private draw(c: Chunk, r: Rec): void {
    const dmg = 1 - Math.max(0, c.hp / c.maxHp)
    const burn = c.burn > 0 ? Math.min(1, c.burn / 192) : 0
    const l = r.look
    if (r.whole) {
      if (r.kind === 'roof') {
        const s = r.part!.slope!
        const cos = 1 / Math.sqrt(1 + s.k * s.k)
        const drop = c.hz * s.k
        // timber under the tiles, then the tile panel on the slope
        const top = c.y + c.hy - drop - 0.05, bot = c.y - c.hy
        this.box.add(c.x, (top + bot) / 2, c.z, c.hx, Math.max(0.03, (top - bot) / 2), c.hz, 0.02, Q0, RAW_ROOF.col.r * 0.6, RAW_ROOF.col.g * 0.6, RAW_ROOF.col.b * 0.6, UVM.X, L.PLANK, dmg, burn, r.seed)
        ;(s.end ? this.panelEnd : this.panel).add(c.x, c.y + c.hy - 0.01, c.z, c.hx, 1, (c.hz / cos) * 1.04, 0, r.q!, r.r, r.g, r.b, UVM.OWN, 0, dmg, burn, r.seed)
        for (const e of [1, 2]) if (r.edge & e) {
          const x = c.x + (e === 1 ? 1 : -1) * (c.hx + 0.03)
          this.box.add(x, c.y + c.hy - 0.1, c.z, 0.05, 0.13, c.hz / cos + 0.03, 0.015, r.q!, 0.2, 0.022, 0.014, UVM.OWN, L.PAINT, dmg, burn, r.seed)
          this.box.add(x, c.y + c.hy + 0.06, c.z, 0.1, 0.05, c.hz / cos + 0.02, 0.03, r.q!, r.r * 0.7, r.g * 0.7, r.b * 0.7, UVM.OWN, L.TILE, dmg, burn, r.seed)
        }
        return
      }
      if (r.kind === 'ridge') {
        this.ridge.add(c.x, c.y + 0.06, c.z, c.hx, 1, 1, 0, Q0, r.r, r.g, r.b, UVM.OWN, 0, dmg, burn, r.seed)
        for (const e of [1, 2]) if (r.edge & e) this.curl.add(c.x + (e === 1 ? c.hx : -c.hx), c.y + 0.12, c.z, 1, 1, 1, 0, e === 1 ? Q0 : QY, 1, 1, 1, UVM.OWN, 0, dmg, burn, r.seed)
        return
      }
      if (r.kind === 'lattice') {
        const x = c.hx > c.hz
        this.win.add(c.x, c.y, c.z, x ? c.hx : c.hz, c.hy, 0.09, 0, x ? Q0 : QX, 1, 1, 1, UVM.OWN, 0, dmg, burn, r.seed)
        return
      }
      if (r.kind === 'cloth') {
        this.cloth.add(c.x, c.y + c.hy, c.z, c.hx, 1, c.hz * 1.03, 0, r.q!, r.r, r.g, r.b, UVM.OWN, 0, dmg, burn, r.seed)
        return
      }
    }
    this.box.add(c.x, c.y, c.z, c.hx, c.hy, c.hz, Math.min(l.bevel, c.hx * 0.4, c.hy * 0.4, c.hz * 0.4), Q0, r.r, r.g, r.b, r.mode, l.layer, dmg, burn, r.seed)
  }
}
const UP2 = new THREE.Vector3()
const QY = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI)
const QX = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2)
