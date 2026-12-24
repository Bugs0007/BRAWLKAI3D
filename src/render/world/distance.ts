// DISTANCE: floating islands in depth layers, bridges, far falls, birds, mountains and a sea of clouds.
// Nobody reaches these, so all solids share one mesh and one material.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cos, float, max, mix, normalize, positionWorld, sin, smoothstep, varying, vec2, vec3 } from './nature-tsl'
import { distRoof } from './distance-pagoda'
import type { Scenery, WorldCtx } from './index'
import { underside } from './nature-cliff'
import { type Puff, puffs } from './nature-air'
import { clock, lerp, Mesher, type N, nz, type P3, rgb, rng, type Rng, stoneMaterial } from './nature-common'
import { fallGeometry, fallMaterial } from './nature-water'

type Isle = { x: number; y: number; z: number; r: number; seed: number; pagoda?: number; fall?: number; trees: number }
// placed for the view from the court: some near and low, some far and high, open sky between
const ISLES: Isle[] = [
  { x: -58, y: 6, z: -92, r: 15, seed: 1, pagoda: 3, fall: 0.9, trees: 12 },
  { x: 72, y: 15, z: -108, r: 19, seed: 2, pagoda: 5, fall: 2.3, trees: 15 },
  { x: 8, y: 24, z: -190, r: 26, seed: 3, pagoda: 4, fall: 1.4, trees: 20 },
  { x: -150, y: 26, z: -150, r: 28, seed: 4, pagoda: 5, fall: 0.6, trees: 22 },
  { x: 168, y: 34, z: -190, r: 30, seed: 5, pagoda: 3, trees: 24 },
  { x: -110, y: -8, z: 34, r: 18, seed: 6, pagoda: 3, fall: 0.2, trees: 14 },
  { x: -96, y: -4, z: -26, r: 10, seed: 7, trees: 8 },
  { x: 116, y: 4, z: 24, r: 20, seed: 8, pagoda: 3, fall: 3.0, trees: 15 },
  { x: 92, y: -10, z: 82, r: 13, seed: 9, trees: 10 },
  { x: -70, y: 10, z: 112, r: 17, seed: 10, pagoda: 4, trees: 13 },
  { x: 30, y: -6, z: 124, r: 14, seed: 11, pagoda: 2, fall: 4.6, trees: 11 },
  { x: -250, y: 52, z: -20, r: 38, seed: 12, pagoda: 5, fall: 0.1, trees: 24 },
  { x: 270, y: 44, z: -60, r: 36, seed: 13, pagoda: 5, fall: 2.9, trees: 24 },
  { x: -90, y: 70, z: -330, r: 44, seed: 14, pagoda: 5, fall: 1.4, trees: 26 },
  { x: 130, y: 58, z: -370, r: 40, seed: 15, pagoda: 4, fall: 1.8, trees: 26 },
  { x: 40, y: 48, z: 330, r: 44, seed: 16, pagoda: 5, trees: 24 },
  { x: -330, y: 84, z: -300, r: 52, seed: 17, trees: 24 },
  { x: 34, y: 14, z: -96, r: 7, seed: 18, trees: 5 },
  { x: -24, y: 13, z: -128, r: 8, seed: 19, trees: 6 },
]
// the outer islands of the map need room: near ones move out and grow a little
for (const i of ISLES) {
  const d = Math.hypot(i.x, i.z), k = d < 200 ? 1.85 : 1.25
  i.x *= k
  i.z *= k
  i.y = i.y * k - (d < 150 ? 6 : 0)
  i.r *= d < 200 ? 1.45 : 1.2
}
const LINKS: [number, number][] = [[0, 18], [18, 2], [1, 17], [5, 6], [7, 8]]

const mixP = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
const wob = (i: Isle, a: number): number => i.r * (1 + 0.13 * Math.sin(a * 2 + i.seed) + 0.09 * Math.sin(a * 3 + i.seed * 2.3) + 0.04 * Math.sin(a * 7 + i.seed * 5))
const topY = (i: Isle, d: number, a: number): number => i.y + i.r * 0.07 * (1 - d * d) + i.r * 0.035 * Math.sin(a * 2 + i.seed * 3 + d * 4) * d

function isle(m: Mesher, i: Isle): void {
  const r: Rng = rng(900 + i.seed), far = Math.hypot(i.x, i.z) > 330, segs = far ? 22 : 34
  const g0 = rgb(0x4d8a2c), g1 = rgb(0x8db83c), g2 = rgb(0x37702f)
  const ring = (a: number): P3 => { const R = wob(i, a); return [i.x + Math.cos(a) * R, topY(i, 1, a) - i.r * 0.02, i.z + Math.sin(a) * R] }
  underside(m, i.seed, segs, ring, i.r * (1.5 + r() * 0.7), rgb(0x957b69), rgb(0x5a5478), 0.45)
  // grass top with a thick lip that hangs over the rock
  const L = [0, 0.4, 0.75, 0.97, 1.045]
  const pt = (l: number, k: number): P3 => {
    const a = (k / segs) * Math.PI * 2, d = L[l]!, R = wob(i, a) * d
    return [i.x + Math.cos(a) * R, topY(i, Math.min(1, d), a) - (l === 4 ? i.r * (0.05 + 0.05 * Math.sin(k * 2.7 + i.seed)) + 0.2 : 0), i.z + Math.sin(a) * R]
  }
  for (let l = 0; l < 4; l++) for (let k = 0; k < segs; k++) {
    const c = mixP(mixP(g0, g1, r() * 0.8), g2, l === 3 ? 0.55 : r() * 0.3)
    if (l > 0) m.tri(pt(l, k), pt(l, k + 1), pt(l + 1, k), c)
    m.tri(pt(l, k + 1), pt(l + 1, k + 1), pt(l + 1, k), c)
  }
  // crags on one side
  for (let k = 0; k < 4; k++) {
    const a = i.seed + k * 0.6, d = 0.62 + r() * 0.25, R = wob(i, a) * d, s = i.r * (0.1 + r() * 0.12)
    m.rock(r, [i.x + Math.cos(a) * R, topY(i, d, a) + s * 0.3, i.z + Math.sin(a) * R], [s, s * (1 + r()), s], rgb(0x8b7b74), 1, 9)
  }
  if (i.pagoda) pagoda(m, i.x, topY(i, 0, 0) - 0.2, i.z, i.r * (0.15 + (i.seed % 3) * 0.03), i.pagoda, i.seed)
  for (let k = 0; k < i.trees; k++) {
    const a = r() * 6.283, d = Math.sqrt(0.18 + r() * 0.68), R = wob(i, a) * d, x = i.x + Math.cos(a) * R, z = i.z + Math.sin(a) * R, y = topY(i, d, a), s = Math.min(3.2, i.r * 0.1) * (0.8 + r() * 0.6)
    if (r() < 0.42) for (let q = 0; q < 3; q++) cone(m, x, y + s * (0.5 + q * 0.75), z, s * (0.85 - q * 0.22), s * 1.25, mixP(rgb(0x1f5538), rgb(0x3f7d3a), q / 2))
    else {
      const pink = r() < 0.3, c = pink ? rgb(0xf0a0be) : mixP(rgb(0x4c8c2e), rgb(0x9ab53a), r())
      cone(m, x, y - 0.3, z, s * 0.16, s * 2.2, rgb(0x5a3c2c))
      m.rock(r, [x, y + s * 1.75, z], [s * 1.05, s * 0.85, s * 1.05], c, 1, 5)
      m.rock(r, [x + s * 0.6, y + s * 1.4, z + s * 0.3], [s * 0.7, s * 0.6, s * 0.7], mixP(c, [0, 0, 0], 0.12), 1, 5)
      m.rock(r, [x - s * 0.55, y + s * 1.45, z - s * 0.35], [s * 0.72, s * 0.6, s * 0.72], mixP(c, [1, 1, 0.8], 0.08), 1, 5)
    }
  }
}
function cone(m: Mesher, x: number, y: number, z: number, r: number, h: number, c: P3): void {
  const n = 7, top: P3 = [x, y + h, z], dk = mixP(c, [0, 0, 0], 0.35)
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832
    m.tri([x + Math.cos(b) * r, y, z + Math.sin(b) * r], [x + Math.cos(a) * r, y, z + Math.sin(a) * r], top, dk, dk, c)
  }
}
function pagoda(m: Mesher, x: number, y: number, z: number, w: number, tiers: number, seed: number): void {
  const wall = rgb(0xf0dcc0), red = rgb(0xb8402c), roof = seed % 3 === 0 ? rgb(0x2f7f7a) : seed % 3 === 1 ? rgb(0x345a8c) : rgb(0xa8442e), yaw = seed * 0.7
  const P = (a: number, b: number, h: number): P3 => [x + a * Math.cos(yaw) + b * Math.sin(yaw), y + h, z - a * Math.sin(yaw) + b * Math.cos(yaw)]
  const box = (s: number, y0: number, y1: number, c: P3): void => {
    const q: [number, number][] = [[-s, -s], [-s, s], [s, s], [s, -s]]
    for (let k = 0; k < 4; k++) { const a = q[k]!, b = q[(k + 1) % 4]!; m.quad(P(a[0], a[1], y0), P(b[0], b[1], y0), P(b[0], b[1], y1), P(a[0], a[1], y1), mixP(c, [0, 0, 0], 0.18), mixP(c, [0, 0, 0], 0.18), c, c) }
    m.quad(P(-s, -s, y1), P(-s, s, y1), P(s, s, y1), P(s, -s, y1), c)
  }
  box(w * 1.3, -w, w * 0.18, rgb(0xa39a92))
  let h = w * 0.18
  for (let t = 0; t < tiers; t++) {
    const s = w * (1 - t * 0.135), H = w * (0.8 - t * 0.05)
    box(s * 0.8, h, h + H, wall)
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      const c = 0.8 * s, e = s * 0.07, q = P(a * c, b * c, h)
      for (let k = 0; k < 4; k++) { const u = [[-e, -e], [-e, e], [e, e], [e, -e]] as const, v = u[k]!, o = u[(k + 1) % 4]!; m.quad([q[0] + v[0], q[1], q[2] + v[1]], [q[0] + o[0], q[1], q[2] + o[1]], [q[0] + o[0], q[1] + H, q[2] + o[1]], [q[0] + v[0], q[1] + H, q[2] + v[1]], red) }
    }
    distRoof(m, P, s, h + H, t === tiers - 1 ? w * 0.85 : w * 0.42, t === tiers - 1 ? 0.03 : 0.72, roof)
    h += H + w * 0.32
  }
  cone(m, x, y + h, z, w * 0.09, w * 1.1, rgb(0xe0b050))
}
/** rope bridge or chain between two islands */
function link(m: Mesher, a: Isle, b: Isle, chain: boolean): void {
  const d = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d
  const an = Math.atan2(uz, ux), bn = Math.atan2(-uz, -ux), ra = wob(a, an) * 0.93, rb = wob(b, bn) * 0.93
  const s: P3 = [a.x + ux * ra, topY(a, 0.9, an) + 0.3, a.z + uz * ra], e: P3 = [b.x - ux * rb, topY(b, 0.9, bn) + 0.3, b.z - uz * rb]
  const L = Math.hypot(e[0] - s[0], e[2] - s[2]), at = (t: number, o: number, y = 0): P3 => [lerp(s[0], e[0], t) - uz * o, lerp(s[1], e[1], t) - Math.sin(t * Math.PI) * L * 0.09 + y, lerp(s[2], e[2], t) + ux * o]
  const wood = rgb(0x8a5a34), rope = rgb(0xc8a878), iron = rgb(0x4c4a58), n = Math.round(L / 1.1)
  if (chain) {
    for (let k = 0; k < n; k++) { const c = at((k + 0.5) / n, 0), v = k % 2; m.rock(rng(k), c, [v ? 0.75 : 0.35, 0.3, v ? 0.35 : 0.75], iron, 0, 2) }
    return
  }
  for (let k = 0; k < n; k++) {
    const t = k / n, u = (k + 0.78) / n, c = mixP(wood, rgb(0x5f3d28), (k * 7 % 5) / 5)
    m.quad(at(t, -1.1), at(u, -1.1), at(u, 1.1), at(t, 1.1), c); m.quad(at(t, 1.1, -0.14), at(u, 1.1, -0.14), at(u, -1.1, -0.14), at(t, -1.1, -0.14), mixP(c, [0, 0, 0], 0.4))
  }
  for (const o of [-1.15, 1.15]) {
    m.tube(Array.from({ length: 17 }, (_, k) => at(k / 16, o, 1.15)), Array(17).fill(0.09), 4, () => rope)
    for (let k = 0; k <= n; k += 2) m.tube([at(k / n, o), at(k / n, o, 1.15)], [0.05, 0.05], 3, () => rope)
    for (const t of [0, 1]) m.tube([at(t, o, -0.4), at(t, o, 1.6)], [0.2, 0.17], 6, () => rgb(0xb8402c))
  }
}

function mountains(ctx: WorldCtx): THREE.Mesh {
  const pos: number[] = [], h: number[] = [], layer: number[] = [], index: number[] = [], r = rng(321)
  ;[[1150, 210, 0], [960, 145, 1], [800, 85, 2]].forEach(([R, H, l]) => {
    const n = 220, base = pos.length / 3, ph = r() * 9
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2
      let y = 0
      for (const [f, w] of [[3, 0.5], [7, 0.34], [13, 0.24], [29, 0.13], [61, 0.06]] as const) y += w * (1 - Math.abs(Math.sin(a * f * 0.5 + ph * f)) * 2) // sharp peaks
      const top = H! * Math.max(0.1, 0.42 + y * 0.8)
      for (const [yy, t] of [[-150, 0], [top, 1]] as const) { pos.push(Math.cos(a) * R!, yy, Math.sin(a) * R!); h.push(t); layer.push(l!) }
      if (k < n) { const q = base + k * 2; index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('hh', new THREE.Float32BufferAttribute(h, 1))
  g.setAttribute('layer', new THREE.Float32BufferAttribute(layer, 1))
  g.setIndex(index)
  const m = new THREE.MeshBasicNodeMaterial({ fog: false, side: THREE.DoubleSide })
  const mood = ctx.atmosphere.mood, hz = new THREE.Color(mood.horizon), mid = new THREE.Color(mood.mid)
  const H: N = vec3(hz.r, hz.g, hz.b), M: N = vec3(mid.r, mid.g, mid.b)
  const l: N = attribute('layer', 'float'), y = positionWorld.y
  const blue = mix(M.mul(vec3(0.92, 0.86, 1.02)), M.mul(vec3(0.6, 0.62, 0.86)), l.div(2))
  const ang = nz(vec2(positionWorld.x.add(positionWorld.z).mul(0.0016), y.mul(0.0035)))
  const col = mix(blue, H, smoothstep(170, -35, y.add(l.mul(25))).mul(0.85)).mul(mix(float(0.95), float(1.06), smoothstep(0.45, 0.55, ang.r)))
  const s = max(normalize(positionWorld.sub(cameraPosition)).dot(ctx.atmosphere.sunDir), 0)
  m.colorNode = mix(col, H, s.mul(s).mul(0.4))
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  return mesh
}

function cloudSea(ctx: WorldCtx): THREE.Mesh {
  const g = new THREE.RingGeometry(12, 1240, 96, 44)
  g.rotateX(-Math.PI / 2)
  const p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), k = (d / 1240) ** 1.1; p.setXYZ(i, x * k, 0, z * k) }
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false })
  const t = clock, mood = ctx.atmosphere.mood
  const xz: N = attribute('position', 'vec3').xz as N
  const flow = vec2(t.mul(0.0011), t.mul(0.0006))
  const big = (q: N): N => nz(q.mul(0.0019).add(flow)).r
  const hv: N = (nzv2(xz.mul(0.0019).add(flow)) as N).r
  m.positionNode = vec3(xz.x, float(-78).add(hv.sub(0.5).mul(62)).add(xz.length().mul(0.028)), xz.y)
  const lo = new THREE.Color(mood.cloudShade), hi = new THREE.Color(mood.cloudLit), hz = new THREE.Color(mood.horizon)
  const v = (c: THREE.Color, k = 1): N => vec3(c.r * k, c.g * k, c.b * k)
  const sd: N = ctx.atmosphere.sunDir.xz
  const a = big(xz), b = big(xz.add(sd.mul(26))), fa = nz(xz.mul(0.0072).add(flow.mul(2.5))), fb = nz(xz.mul(0.0072).add(flow.mul(2.5)).add(sd.mul(0.045)))
  const lit = a.sub(b).mul(2.6).add(fa.r.sub(fb.r).mul(0.85)).add(a.sub(0.5).mul(0.9)).add(0.5)
  let c: N = mix(mix(v(lo, 1.02), v(hz), 0.25), v(hi, 1.0), smoothstep(-0.05, 1.0, lit))
  c = mix(c, c.mul(vec3(1.05, 0.97, 0.94)), smoothstep(0.5, 0.9, a))
  const d = xz.length()
  c = mix(c, v(hz), smoothstep(260, 1100, d).mul(0.92))
  m.colorNode = c
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  return mesh
}
import { nzv as nzv2 } from './nature-common'

function birds(): THREE.Mesh {
  const n = 22, r = rng(64), g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.35, -1, 0, -0.12, 0, 0, -0.35, 0, 0, 0.35, 1, 0, -0.12, 0, 0, 0.5, -0.12, 0, -0.1, 0.12, 0, -0.1, 0, 0, -0.65, 0.12, 0, -0.1, -0.12, 0, -0.1], 3))
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const f = i < 9 ? 0 : i < 16 ? 1 : 2, base = [[95, 34, 0.05], [150, 52, 2.6], [70, 22, 4.4]][f]!, k = f === 0 ? i : f === 1 ? i - 9 : i - 16
    a.set([base[0]! + (k % 2 ? 1 : -1) * k * 1.3 + r(), base[1]! + r() * 3, base[2]! - k * 0.028, 0.9 + r() * 0.4], i * 4)
    b.set([r(), f % 2 ? -1 : 1, 0.05 - f * 0.008, 0], i * 4)
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4))
  g.instanceCount = n
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })
  const A: N = attribute('iA', 'vec4'), B: N = attribute('iB', 'vec4'), p: N = attribute('position', 'vec3'), t = clock
  const th = A.z.add(t.mul(B.z).mul(B.y)), c = cos(th), s = sin(th)
  // beat, then glide
  const flap = sin(t.mul(B.x.mul(2).add(7)).add(B.x.mul(20))).mul(smoothstep(-0.3, 0.4, sin(t.mul(0.5).add(B.x.mul(9))))).mul(0.55).add(0.18)
  const lx = p.x.mul(A.w).mul(1.25), ly = p.x.abs().mul(flap).mul(A.w), lz = p.z.mul(A.w).mul(B.y)
  m.positionNode = vec3(c.mul(A.x.add(lx)).sub(s.mul(lz)), A.y.add(ly).add(sin(t.mul(0.4).add(A.z.mul(3)))), s.mul(A.x.add(lx)).add(c.mul(lz)))
  m.colorNode = mix(vec3(0.95, 0.93, 0.95), vec3(0.2, 0.2, 0.3), varying(smoothstep(0.55, 0.95, p.x.abs())))
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  return mesh
}

export function buildDistance(ctx: WorldCtx): Scenery {
  const group = new THREE.Group()
  group.name = 'distance'
  const m = new Mesher(), falls: Parameters<typeof fallGeometry>[0] = [], puff: Puff[] = [], r = rng(1717)
  for (const i of ISLES) {
    isle(m, i)
    if (i.fall !== undefined) {
      const a = i.fall, R = wob(i, a) * 1.03, w = i.r * 0.16
      falls.push({ x: i.x + Math.cos(a) * R, y: topY(i, 1, a) + 0.25, z: i.z + Math.sin(a) * R, dx: Math.cos(a), dz: Math.sin(a), w, drop: i.r * 2.6, out: i.r * 0.06 })
      for (let k = 0; k < 3; k++) puff.push({ x: i.x + Math.cos(a) * (R + 1), y: i.y - i.r * (1.7 + k * 0.4), z: i.z + Math.sin(a) * (R + 1), size: i.r * (0.7 + k * 0.3), tall: 0.8, alpha: 0.5, seed: r(), drift: 1 })
    }
    // a cloud bank hangs on most islands
    for (let k = 0; k < 2; k++) { const a = r() * 6.283; puff.push({ x: i.x + Math.cos(a) * i.r, y: i.y - i.r * (0.7 + r() * 0.8), z: i.z + Math.sin(a) * i.r, size: i.r * (1.5 + r() * 1.3), tall: 0.42, alpha: 0.75, seed: r(), drift: 5 }) }
  }
  LINKS.forEach(([a, b], k) => link(m, ISLES[a]!, ISLES[b]!, k % 3 === 2))
  const solid = new THREE.Mesh(m.geometry(), stoneMaterial(0))
  solid.frustumCulled = false
  const curtain = new THREE.Mesh(fallGeometry(falls), fallMaterial())
  curtain.frustumCulled = false
  curtain.renderOrder = 1
  // cloud banks in the gap between our island and the sea of clouds, and low on the horizon
  for (let k = 0; k < 40; k++) {
    const a = r() * 6.283, d = 150 + r() * r() * 560
    puff.push({ x: Math.cos(a) * d, y: -44 + r() * 26 + d * 0.035, z: Math.sin(a) * d, size: 34 + d * 0.22 + r() * 40, tall: 0.36 + r() * 0.14, alpha: 0.85, seed: r(), drift: 14 })
  }
  // far to near, so the blending is right from the middle of the island
  puff.sort((p, q) => Math.hypot(q.x, q.z) - Math.hypot(p.x, p.z))
  const c = (h: number, k = 1): N => { const q = new THREE.Color(h); return vec3(q.r * k, q.g * k, q.b * k) }
  group.add(mountains(ctx), cloudSea(ctx), solid, curtain, puffs(puff, c(ctx.atmosphere.mood.cloudLit, 1.02), c(ctx.atmosphere.mood.cloudShade, 1.0), { hard: true }), birds())
  return { group, update() {} }
}
