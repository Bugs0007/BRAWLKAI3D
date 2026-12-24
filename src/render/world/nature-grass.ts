// Living meadow: instanced grass tufts and flowers in chunks. The CPU picks how many tufts of a chunk to draw,
// the vertex shader does the rest: ground height, wind, bending away from fighters, craters, fade with distance.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, clamp as sclamp, cos, dot, float, max, mix, normalize, pow, sin, smoothstep, transformNormalToView, uniform, uniformArray, varying, vec2, vec3 } from './nature-tsl'
import { SIZE, VILLAGE } from '../../data/maps/sky-temple-layout'
import type { Tier } from '../quality'
import type { FrameInfo, WorldCtx } from './index'
import { marksV, pushV } from './react-field'
import { clamp, clock, isleAt, ISLES, type GroundMap, lerp, meadow, type N, nzv, rgb, rng, type Rng, sstep, WIND, type Zones } from './nature-common'

const SPEC: Record<Tier, { density: number; far: number; full: number; flowers: number }> = {
  high: { density: 15, far: 62, full: 13, flowers: 1 },
  medium: { density: 9, far: 44, full: 9, flowers: 0.6 },
  low: { density: 4.5, far: 28, full: 6, flowers: 0.35 },
}
const CHUNKS = 23
/** tufts per island, 1 = the full meadow */
const THICK: Record<string, number> = { main: 1, gorge: 1, market: 0.7, forge: 0.13, crystal: 0, arena: 0.75 }
const PUSH = 6

/** one tuft: blades fan out, each a bent tapered strip. position.y is 0..1 along the blade */
function tuft(r: Rng, blades: number): THREE.BufferGeometry {
  const pos: number[] = [], side: number[] = [], index: number[] = []
  for (let b = 0; b < blades; b++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d
    const face = r() * 6.283, fx = Math.cos(face), fz = Math.sin(face)
    const h = 0.6 + r() * 0.55, lean = 0.1 + r() * 0.34, w = 0.022 + r() * 0.014
    const base = pos.length / 3
    for (const [t, k] of [[0, 1], [0.45, 0.92], [1, 0]] as const) {
      const off = lean * t * t
      const y = h * t * (1 - lean * 0.25 * t)
      for (const s of k ? [-1, 1] : [0]) {
        pos.push(x + fz * off, y, z - fx * off)
        side.push(fx * w * k * s, fz * w * k * s, b / blades)
      }
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3, base + 2, base + 3, base + 4)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 3))
  g.setIndex(index)
  return g
}

/** daisy: stem, two leaves, a ring of petals that looks up, and a bright heart. colour in `kind`: 0 stem, 1 petal, 2 heart */
function flower(): THREE.BufferGeometry {
  const pos: number[] = [], kind: number[] = []
  const v = (x: number, y: number, z: number, k: number): void => { pos.push(x, y, z); kind.push(k) }
  v(-0.007, 0, 0, 0); v(0.007, 0, 0, 0); v(0, 1, 0, 0)
  v(0, 0, -0.007, 0); v(0, 0, 0.007, 0); v(0, 1, 0, 0)
  const R = 0.075
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283, b = a + 0.5, c = a - 0.5
    v(0, 1, 0, 1)
    v(Math.cos(c) * R * 0.8, 1.025, Math.sin(c) * R * 0.8, 1); v(Math.cos(a) * R * 1.12, 1.01, Math.sin(a) * R * 1.12, 1)
    v(0, 1, 0, 1)
    v(Math.cos(a) * R * 1.12, 1.01, Math.sin(a) * R * 1.12, 1); v(Math.cos(b) * R * 0.8, 1.025, Math.sin(b) * R * 0.8, 1)
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283, b = ((i + 1) / 5) * 6.283, h = R * 0.36
    v(0, 1.06, 0, 2); v(Math.cos(b) * h, 1.028, Math.sin(b) * h, 2); v(Math.cos(a) * h, 1.028, Math.sin(a) * h, 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1))
  return g
}

export type Meadow = { group: THREE.Group; update(f: FrameInfo): void }

export function buildGrass(ctx: WorldCtx, map: GroundMap, zones: Zones): Meadow {
  const spec = SPEC[ctx.tier]
  const group = new THREE.Group()
  const r = rng(4242)
  const push = Array.from({ length: PUSH }, () => new THREE.Vector4(0, -99, 0, 0))
  const pushU = uniformArray(push, 'vec4') as N
  const far = uniform(spec.far), full = uniform(spec.full)

  /** shared vertex work: [world position, bend 0..1, keep 0..1] */
  const plant = (at: N, local: N, y01: N, rank: N, bendy: number): { p: N; g: N; gust: N; dist: N; f: N; burnt: N; laid: N } => {
    const g = map.node(at)
    // what the attacks did here: burn, frost, wet. Burnt grass is stubble, and it grows back as the mark fades
    const f = marksV(at), shove = pushV(at)
    const burnt = smoothstep(0.03, 0.36, f.x).mul(smoothstep(1.0, 0.95, f.x))
    const stiff = smoothstep(0.1, 0.5, f.y), heavy = smoothstep(0.1, 0.6, f.z)
    const root = vec3(at.x, g.x, at.y)
    const dist = root.sub(cameraPosition).length()
    // a tuft goes down into the ground before the CPU drops it
    const keep = sclamp(full.div(max(dist, 0.1)).pow(1.35), 0, 1).mul(smoothstep(far, far.mul(0.75), dist))
    const grow = smoothstep(0, 0.12, keep.sub(rank)).mul(smoothstep(0.1, 0.03, g.y))
    const t = clock
    const gust = nzv(at.mul(0.017).sub(vec2(WIND[0], WIND[1]).mul(t.mul(0.034)))).r
    const flut = sin(t.mul(3.1).add(at.x.mul(1.7)).add(at.y.mul(2.3))).mul(0.5).add(0.5)
    const bend = gust.sub(0.22).mul(0.62).add(flut.mul(0.07)).mul(bendy).mul(stiff.oneMinus())
    let off: N = vec3(WIND[0], 0, WIND[1]).mul(bend).add(vec3(shove.x, 0, shove.y).mul(stiff.mul(-0.7).add(1.25)))
    let press: N = smoothstep(0.35, 1.2, shove.length()).mul(0.9).add(heavy.mul(0.4)).min(1)
    for (let i = 0; i < PUSH; i++) {
      const f = pushU.element(i)
      const d = at.sub(f.xz), l = max(d.length(), 0.05)
      const k = smoothstep(1.05, 0.25, l).mul(smoothstep(1.4, 0.2, g.x.sub(f.y).abs()))
      off = off.add(vec3(d.x.div(l), 0, d.y.div(l)).mul(k.mul(0.5)))
      press = max(press, k)
    }
    const yy = y01.mul(y01)
    const tall = grow.mul(press.mul(-0.55).add(1)).mul(burnt.mul(-0.8).add(1))
    const p = root.add(local.mul(vec3(1, tall, 1))).add(off.mul(yy).mul(grow).mul(0.62).mul(burnt.mul(-0.75).add(1)))
    return { p: vec3(p.x, p.y.sub(yy.mul(bend.abs()).mul(0.12)).sub(grow.oneMinus().mul(0.05)), p.z), g, gust, dist, f, burnt, laid: smoothstep(0.25, 1.1, shove.length()) }
  }

  // ---- grass
  const mat = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })
  {
    const d: N = attribute('iData', 'vec4'), e: N = attribute('iTone', 'vec2'), side: N = attribute('side', 'vec3'), pos: N = attribute('position', 'vec3')
    const c = cos(d.z), s = sin(d.z), h = d.w
    const at = d.xy
    const camD = vec3(at.x, 0, at.y).sub(cameraPosition).xz.length()
    const wide = camD.mul(0.034).add(1).min(3.2)
    const lx = pos.x.add(side.x.mul(wide)), lz = pos.z.add(side.y.mul(wide))
    const local = vec3(lx.mul(c).sub(lz.mul(s)), pos.y.mul(h), lx.mul(s).add(lz.mul(c)))
    const q = plant(at, local, pos.y, e.x, 1)
    mat.positionNode = q.p
    const v: N = varying(pos.y), hue: N = varying(side.z.mul(0.5).add(e.y.mul(0.5)))
    const base: N = varying(meadow(at, nzv))
    const root = base.mul(vec3(0.42, 0.5, 0.5)), tip = mix(base.mul(vec3(1.5, 1.42, 1.1)), vec3(0.46, 0.52, 0.09), hue.mul(hue).mul(0.42))
    const gust: N = varying(q.gust)
    const f: N = varying(q.f), burnt: N = varying(q.burnt)
    const charK = smoothstep(0.2, 0.5, f.x).mul(smoothstep(0.98, 0.94, f.x).mul(0.2).add(0.8)), young = smoothstep(0.03, 0.12, f.x).mul(smoothstep(0.4, 0.22, f.x))
    let col: N = mix(root, tip, smoothstep(0, 0.95, v)).mul(mix(float(0.86), float(1.22), smoothstep(0.42, 0.78, gust).mul(v)))
    col = mix(col, mix(vec3(0.08, 0.3, 0.02), vec3(0.4, 0.72, 0.09), v), young.mul(0.7)) // new shoots
    col = mix(col, col.mul(1.25).add(vec3(0.1, 0.12, 0.05).mul(v)), varying(q.laid).mul(0.75)) // laid grass shows its pale back
    col = mix(col, mix(vec3(0.01, 0.008, 0.008), vec3(0.05, 0.036, 0.03), v), charK)
    col = col.mul(mix(vec3(1), vec3(0.42, 0.55, 0.62), smoothstep(0.08, 0.5, f.z)))
    const ice = smoothstep(0.06, 0.4, f.y.add(hue.sub(0.5).mul(0.2)))
    col = mix(col, mix(vec3(0.16, 0.36, 0.5), vec3(0.82, 0.95, 1), smoothstep(0.1, 0.8, v)), ice.mul(0.92))
    mat.colorNode = col
    // sun through the blades when you look toward the sun
    const view = normalize(q.p.sub(cameraPosition))
    const back: N = varying(pow(max(dot(view, ctx.atmosphere.sunDir), 0), 3))
    mat.emissiveNode = tip.mul(vec3(1.0, 0.9, 0.35)).mul(back.mul(v).mul(0.55)).mul(charK.oneMinus())
      .add(vec3(2.1, 0.32, 0.015).mul(smoothstep(0.9, 0.985, f.x)).mul(smoothstep(0.35, 1, v)).mul(smoothstep(0.25, 0.9, hue))) // glowing blades
      .add(vec3(0.5, 0.62, 0.7).mul(smoothstep(0.2, 0.6, f.z)).mul(smoothstep(0.75, 0.95, v)).mul(smoothstep(0.55, 0.9, hue)).mul(0.55)) // wet tips catch the sky
      .add(vec3(0.12, 0.24, 0.32).mul(ice).mul(v))
    void burnt
    mat.normalNode = transformNormalToView(varying(vec3(q.g.z, 1, q.g.w).add(vec3(side.x, 0, side.y).mul(9)).normalize()))
  }
  const base = tuft(r, 7)
  const cs = SIZE / CHUNKS
  type Chunk = { geo: THREE.InstancedBufferGeometry; mesh: THREE.Mesh; x: number; z: number; n: number }
  const chunks: Chunk[] = []
  for (let cj = 0; cj < CHUNKS; cj++) for (let ci = 0; ci < CHUNKS; ci++) {
    const x0 = ci * cs - SIZE / 2, z0 = cj * cs - SIZE / 2
    const land = isleAt(x0 + cs / 2, z0 + cs / 2)
    if (Math.hypot(x0 + cs / 2 - land.x, z0 + cs / 2 - land.z) > land.r + 11) continue
    const list: number[] = []
    const want = Math.round(cs * cs * spec.density * THICK[land.id]!)
    for (let k = 0; k < want; k++) {
      const x = x0 + r() * cs, z = z0 + r() * cs
      const e = zones.edge(x, z)
      if (e < 0.3) continue
      if (land.id === 'forge' && zones.bed(x, z) < 2.4 + r()) continue
      const p = zones.path(x, z) - 1.75 + (r() - 0.5) * 0.8, b = zones.bed(x, z) - 0.55 + (r() - 0.5) * 0.5, q = zones.court(x, z) - 0.05
      const room = Math.min(p, b, q * 1.6)
      if (room < 0) continue
      const vil = Math.abs(x - VILLAGE.x) < VILLAGE.hx - 1 && Math.abs(z - VILLAGE.z) < VILLAGE.hz - 1
      const patch = 0.5 + 0.5 * Math.sin(x * 0.21 + 1.3 * Math.sin(z * 0.17)) * Math.cos(z * 0.19 + x * 0.05)
      let h = lerp(0.2, 0.4 + 0.2 * patch, sstep(0, 1.3, room)) * (0.8 + 0.4 * r())
      if (vil) h *= 0.62
      list.push(x, z, r() * 6.283, h)
    }
    const n = list.length / 4
    if (n < 12) continue
    const geo = new THREE.InstancedBufferGeometry()
    geo.setIndex(base.getIndex())
    geo.setAttribute('position', base.getAttribute('position'))
    geo.setAttribute('side', base.getAttribute('side'))
    geo.setAttribute('iData', new THREE.InstancedBufferAttribute(new Float32Array(list), 4))
    const tone = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { tone[i * 2] = i / n; tone[i * 2 + 1] = r() }
    geo.setAttribute('iTone', new THREE.InstancedBufferAttribute(tone, 2))
    geo.instanceCount = n
    const cx = x0 + cs / 2, cz = z0 + cs / 2, y = map.at(cx, cz)
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, y, cz), cs * 0.72 + 2)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    group.add(mesh)
    chunks.push({ geo, mesh, x: cx, z: cz, n })
  }

  // ---- flowers: drifts of one colour, and a few loners. One mesh per island
  const petals = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })
  for (const [id, some] of [['main', 1], ['gorge', 0.3], ['market', 0.22]] as const) {
    const land = ISLES.find(i => i.id === id)!, wide = land.r / 55
    const cols = [rgb(0xe8402c), rgb(0xfff6ea), rgb(0x3f63e8), rgb(0xffc62e), rgb(0xf58ab8)]
    const at: number[] = [], tint: number[] = []
    const add = (x: number, z: number, c: number): void => {
      if (zones.path(x, z) < 1.9 || zones.bed(x, z) < 0.8 || zones.court(x, z) < 0.25 || zones.edge(x, z) < 0.6) return
      const k = 0.85 + 0.3 * r()
      at.push(x, z, r() * 6.283, 0.34 + r() * 0.24)
      tint.push(cols[c]![0] * k, cols[c]![1] * k, cols[c]![2] * k)
    }
    for (let d = 0; d < 135 * spec.flowers * some; d++) {
      const a = r() * 6.283, q = (14 + Math.sqrt(r()) * 41) * wide, x = land.x + Math.cos(a) * q, z = land.z + Math.sin(a) * q, c = (r() * 5) | 0, R = 1.2 + r() * 2.8
      for (let i = 0; i < 24; i++) { const b = r() * 6.283, l = R * Math.sqrt(r()) * (0.6 + r()); add(x + Math.cos(b) * l, z + Math.sin(b) * l, r() < 0.86 ? c : (r() * 5) | 0) }
    }
    for (let i = 0; i < 700 * spec.flowers * some; i++) add(land.x + (r() - 0.5) * 110 * wide, land.z + (r() - 0.5) * 110 * wide, (r() * 5) | 0)
    const f = flower(), geo = new THREE.InstancedBufferGeometry(), n = at.length / 4
    geo.setAttribute('position', f.getAttribute('position'))
    geo.setAttribute('kind', f.getAttribute('kind'))
    geo.setAttribute('iData', new THREE.InstancedBufferAttribute(new Float32Array(at), 4))
    geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array(tint), 3))
    geo.instanceCount = n
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(land.x, land.y, land.z), land.r + 7)
    const mesh = new THREE.Mesh(geo, petals)
    mesh.receiveShadow = true
    group.add(mesh)
    if (id !== 'main') continue
    const m = petals
    const d: N = attribute('iData', 'vec4'), pos: N = attribute('position', 'vec3'), kind: N = attribute('kind', 'float')
    const c = cos(d.z), s = sin(d.z)
    const camD = vec3(d.x, 0, d.y).sub(cameraPosition).xz.length()
    const big = camD.mul(0.022).add(1).min(2)
    // the head leans a little to one side
    const head = smoothstep(0.98, 0.99, pos.y)
    const px = pos.x.mul(big).mul(1.15), pz = pos.z.mul(big).mul(1.15)
    const local = vec3(px.mul(c).sub(pz.mul(s)), pos.y.mul(d.w).add(px.mul(head).mul(0.35)), px.mul(s).add(pz.mul(c)))
    const q = plant(d.xy, local, pos.y.min(1), float(-1), 0.8)
    m.positionNode = q.p
    const k: N = varying(kind)
    m.colorNode = mix(mix(vec3(0.05, 0.16, 0.03), varying(attribute('iTint', 'vec3') as N), smoothstep(0.4, 0.6, k)), vec3(0.9, 0.5, 0.06), smoothstep(1.4, 1.6, k))
    const ff: N = varying(q.f)
    m.colorNode = mix(mix(m.colorNode as N, vec3(0.02, 0.015, 0.015), smoothstep(0.15, 0.45, ff.x)), vec3(0.75, 0.9, 1), smoothstep(0.08, 0.4, ff.y).mul(0.85)).mul(mix(float(1), float(0.6), smoothstep(0.1, 0.5, ff.z)))
    m.emissiveNode = varying(attribute('iTint', 'vec3') as N).mul(smoothstep(0.4, 0.6, k)).mul(0.1).mul(smoothstep(0.4, 0.1, ff.x)).add(vec3(3, 0.7, 0.08).mul(smoothstep(0.92, 0.99, ff.x)))
    m.normalNode = transformNormalToView(vec3(0, 1, 0))
  }

  return {
    group,
    update(f) {
      const cx = f.camera.position.x, cz = f.camera.position.z
      for (const c of chunks) {
        const dx = Math.max(0, Math.abs(c.x - cx) - cs / 2), dz = Math.max(0, Math.abs(c.z - cz) - cs / 2), d = Math.hypot(dx, dz)
        const keep = d > spec.far ? 0 : clamp((spec.full / Math.max(d, 0.1)) ** 1.35, 0, 1)
        c.mesh.visible = keep > 0.004
        c.geo.instanceCount = Math.max(1, Math.ceil(c.n * keep))
      }
      const fs = f.world.fighters
      for (let i = 0; i < PUSH; i++) {
        const q = fs[i]
        if (q) push[i]!.set(q.pos.x, q.pos.y, q.pos.z, 0)
        else push[i]!.y = -99
      }
    },
  }
}
