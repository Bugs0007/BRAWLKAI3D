// The side of the island: a rock mass that tapers to hanging points, big boulders along the rim, a grass lip,
// roots and vines. It hides the place where the sim's ground drops into the void.
import * as THREE from 'three/webgpu'
import { attribute, float, mix, positionLocal, positionWorld, sin, vec3 } from './nature-tsl'
import { heightAt, streamDist } from '../../data/maps/sky-temple-layout'
import { clock, instances, type Isle, ISLES, lerp, Mesher, type N, nz, type P3, place, rgb, rimPoint, rng, stoneMaterial } from './nature-common'

const mixP = (a: P3, b: P3, t: number): P3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]

/** underside loft, shared with the far islands. ring(a) gives the rim point; depth in metres */
export function underside(m: Mesher, seed: number, segs: number, ring: (a: number) => P3, depth: number, c0: P3, c1: P3, spikes = 0.32): void {
  const r = rng(seed)
  // profile: a lip, an overhang, then ledges to a broken point
  const prof: [number, number][] = [[0, 0.985], [0.012, 1.012], [0.05, 1.03], [0.085, 0.985], [0.14, 0.955], [0.2, 0.86], [0.29, 0.79], [0.38, 0.63], [0.5, 0.52], [0.62, 0.36], [0.76, 0.24], [0.9, 0.11], [1, 0.02]]
  const cols = Array.from({ length: segs }, () => ({ d: 1 + (r() - 0.5) * spikes * 2, j: r() }))
  let mx = 0, mz = 0, my = 0
  for (let i = 0; i < segs; i++) { const p = ring((i / segs) * Math.PI * 2); mx += p[0] / segs; my += p[1] / segs; mz += p[2] / segs }
  const pts = prof.map(([t, k], l) => cols.map((c, i) => {
    const p = ring((i / segs) * Math.PI * 2)
    const q = l < 2 ? 0 : (r() - 0.5) * (0.05 + 0.1 * t), kk = k * (1 + q + (l > 1 ? (c.j - 0.5) * 0.09 : 0))
    const y = l === 0 ? p[1] : lerp(p[1], my, Math.min(1, t * 4)) - depth * t * (t > 0.3 ? c.d : 1) + (l > 1 ? (r() - 0.5) * depth * 0.025 : 0)
    return [mx + (p[0] - mx) * kk, y, mz + (p[2] - mz) * kk] as P3
  }))
  for (let l = 0; l + 1 < pts.length; l++) for (let i = 0; i < segs; i++) {
    const k = (i + 1) % segs, a = pts[l]![i]!, b = pts[l]![k]!, c = pts[l + 1]![k]!, d = pts[l + 1]![i]!
    const t = l / pts.length, s = (0.82 + r() * 0.3) * (l % 3 === 1 ? 0.85 : 1), col = mixP(c0, c1, t), q: P3 = [col[0] * s, col[1] * s, col[2] * s]
    if ((i + l) % 2) { m.tri(a, b, c, q); m.tri(a, c, d, q) } else { m.tri(a, b, d, q); m.tri(b, c, d, q) }
  }
}

let greenMat: THREE.Material | null = null
function lipMaterial(): THREE.Material {
  if (greenMat) return greenMat
  const green = (greenMat = new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  const lp: N = positionLocal, raw: N = attribute('position', 'vec3')
  green.positionNode = lp.add(vec3(0.6, 0, 0.4).mul(sin(clock.mul(1.2).add(lp.x.mul(0.5)).add(lp.z.mul(0.6))).mul(raw.y.min(0).mul(-0.09))))
  green.colorNode = vec3(mix(float(0.75), float(1.25), nz(positionWorld.xz.mul(0.05)).r))
  return green
}

/** look of the side of an island. top: what lies on the upper faces. lip: blades that hang over the edge, root and tip colour (none: bare rock). vines, roots: number for the main island's length of rim */
type Side = { warm: number; cool: number; k: P3; moss: number; top?: P3; lip?: [number, number]; vines: number; roots: number; depth: number }
const SIDES: Record<Isle['id'], Side> = {
  main: { warm: 0x8f7a68, cool: 0x5a5570, k: [1, 1, 1], moss: 0.9, lip: [0x2f6a1e, 0x8fbf3c], vines: 46, roots: 30, depth: 44 },
  gorge: { warm: 0x6f7264, cool: 0x44525a, k: [0.78, 0.9, 0.8], moss: 1.1, lip: [0x1d5230, 0x5fa04a], vines: 90, roots: 40, depth: 38 },
  market: { warm: 0x98806a, cool: 0x5f5470, k: [1.08, 1, 0.92], moss: 0.75, lip: [0x2f6a1e, 0x8fbf3c], vines: 40, roots: 20, depth: 32 },
  forge: { warm: 0x4a3c3e, cool: 0x2c2632, k: [0.42, 0.36, 0.38], moss: 0, vines: 0, roots: 0, depth: 40 },
  crystal: { warm: 0x8fa6c4, cool: 0x56689a, k: [0.92, 1.08, 1.35], moss: 1.2, top: [1.15, 1.3, 1.45], lip: [0xb9d4ee, 0xf2f8ff], vines: 0, roots: 0, depth: 40 },
  arena: { warm: 0xa08a6c, cool: 0x64586e, k: [1.1, 1.02, 0.88], moss: 0.5, lip: [0x6a6420, 0xc8b04a], vines: 24, roots: 16, depth: 24 },
}

export function buildCliff(): THREE.Group {
  const group = new THREE.Group()
  for (const i of ISLES) group.add(side(i))
  return group
}

function side(isle: Isle): THREE.Group {
  const look = SIDES[isle.id], main = isle.id === 'main', K = isle.r / 55 // share of the main rim
  const group = new THREE.Group(), r = rng(6006 + ISLES.indexOf(isle) * 31)
  const warm = rgb(look.warm), cool = rgb(look.cool), num = (n: number): number => Math.round(n * K)
  const rim = (a: number, e: number): P3 => {
    const x = isle.x + Math.cos(a) * 10, z = isle.z + Math.sin(a) * 10, p = rimPoint(x, z, e, isle), q = rimPoint(x, z, 1.2, isle)
    return [p[0], heightAt(q[0], q[1]) - 0.2, p[1]]
  }
  const stone = stoneMaterial(look.moss, false, look.top)
  const loft = new Mesher()
  underside(loft, 17 + ISLES.indexOf(isle), main ? 150 : num(150) + 14, a => rim(a, 0.35), look.depth, warm, cool)
  const body = new THREE.Mesh(loft.geometry(), stone)
  body.receiveShadow = true
  group.add(body)

  // boulders: a row that shows at the lip, bigger rows below
  const shape = (seed: number): THREE.BufferGeometry => { const m = new Mesher(); m.rock(rng(seed), [0, 0, 0], [1, 1, 1], [1, 1, 1], 1, 9); return m.geometry() }
  const kinds = [shape(1), shape(2), shape(3)]
  const lists: { m: THREE.Matrix4; c: THREE.Color }[][] = [[], [], []]
  const put = (a: number, e: number, dy: number, s: number, tall: number): void => {
    const p = rim(a, e), k = 0.34 + r() * 0.13, warmK = r()
    lists[(r() * 3) | 0]!.push({ m: place(p[0], p[1] + dy, p[2], r() * 6.28, s * (0.85 + r() * 0.4), s * tall, s * (0.85 + r() * 0.4), (r() - 0.5) * 0.35, (r() - 0.5) * 0.35), c: new THREE.Color(k * (1 + warmK * 0.14) * look.k[0], k * 0.98 * look.k[1], k * (1.14 - warmK * 0.2) * look.k[2]) })
  }
  for (let i = 0; i < num(120); i++) {
    const a = (i / num(120)) * 6.2832 + r() * 0.03, p = rim(a, 1)
    const wet = streamDist(p[0], p[2]) < 3.2
    put(a, wet ? -0.6 : -0.25 - r() * 0.4, wet ? -2.6 : -1.25 - r() * 0.8, 1.3 + r() * 1.0, 1.0)
    if (!wet && r() < 0.24) put(a, 0.6 + r() * 0.8, 0.05, 0.45 + r() * 0.6, 0.8) // a few stand on the grass at the edge
  }
  for (let i = 0; i < num(74); i++) put((i / num(74)) * 6.2832 + r() * 0.05, 0.2 + r(), -4.8 - r() * 2.5, 2.6 + r() * 1.9, 1.15)
  for (let i = 0; i < num(40); i++) put((i / num(40)) * 6.2832 + r() * 0.1, main ? 4 + r() * 3 : 2.5 + r() * 2, -10.5 - r() * 4, main ? 3.6 + r() * 2.6 : 2.8 + r() * 1.8, 1.4)
  kinds.forEach((g, k) => group.add(instances(g, stone, lists[k]!, false)))

  // grass that hangs over the lip
  if (!look.lip) return group
  const lip = new Mesher(), n0 = rgb(look.lip[0]), n1 = rgb(look.lip[1])
  for (let i = 0; i < 26; i++) {
    const x = (i / 25 - 0.5) * 1.9 + (r() - 0.5) * 0.12, L = 0.35 + r() * 0.75, o = 0.25 + r() * 0.28, w = 0.05 + r() * 0.03, up = 0.1 + r() * 0.14
    const nn: readonly [P3, P3, P3] = [[0, 0.95, 0.3], [0, 0.8, 0.6], [0, 0.6, 0.8]]
    lip.tri([x - w, -0.06, -0.3], [x + w, -0.06, -0.3], [x + w * 0.9, up, o * 0.55], n0, n0, mixP(n0, n1, 0.6), nn)
    lip.tri([x - w, -0.06, -0.3], [x + w * 0.9, up, o * 0.55], [x - w * 0.9, up, o * 0.55], n0, mixP(n0, n1, 0.6), mixP(n0, n1, 0.6), nn)
    lip.tri([x - w * 0.9, up, o * 0.55], [x + w * 0.9, up, o * 0.55], [x + (r() - 0.5) * 0.2, up - L, o + 0.12], mixP(n0, n1, 0.6), mixP(n0, n1, 0.6), n1, nn)
  }
  const green = lipMaterial()
  const lips: { m: THREE.Matrix4 }[] = []
  for (let i = 0; i < num(215); i++) {
    const a = (i / num(215)) * 6.2832, p = rim(a, 0.55)
    if (streamDist(p[0], p[2]) < 1.9) continue
    lips.push({ m: place(p[0], p[1] + 0.12, p[2], Math.PI / 2 - a, 0.9 + r() * 0.35) })
  }
  group.add(instances(lip.geometry(), green, lips, false))

  // vines with leaves, and bare roots
  const vine = (seed: number, root: boolean): THREE.BufferGeometry => {
    const m = new Mesher(), q = rng(seed)
    for (let v = 0; v < 4; v++) {
      const L = (root ? 2.4 : 3) + q() * 4, x = (q() - 0.5) * 2.4, pts: P3[] = [[x, 0.1, -0.7]]
      for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push([x + Math.sin(t * 5 + v) * (root ? 0.35 : 0.14), 0.12 - L * t, 0.35 + 0.35 * Math.sin(t * 2.5) - (root ? 0.8 * t * t : 0)]) }
      m.tube(pts, pts.map((_, i) => (root ? 0.1 : 0.028) * (1 - i / 11)), 5, () => (root ? rgb(0x5a4030) : rgb(0x3c5a24)), 0.3, q)
      if (!root) for (let i = 0; i < 26; i++) {
        const t = i / 26, y = 0.05 - L * t, px = x + Math.sin(t * 5 + v) * 0.14, pz = 0.38 + 0.35 * Math.sin(t * 2.5), a = q() * 6.28, s = 0.2 * (1.1 - t * 0.5), dx = Math.cos(a) * s, dz = Math.abs(Math.sin(a)) * s, c = mixP(n0, n1, 0.25 + q() * 0.7)
        m.tri([px, y, pz], [px + dx - dz * 0.4, y - 0.09, pz + dz + 0.03], [px + dx * 0.4, y - 0.26, pz + dz * 0.6], c, c, c, [[0, 0.7, 0.7], [0, 0.7, 0.7], [0, 0.5, 0.8]])
        m.tri([px, y, pz], [px + dx * 0.4, y - 0.26, pz + dz * 0.6], [px - dx * 0.5 + dz * 0.4, y - 0.12, pz + dz * 0.7], c, c, c, [[0, 0.7, 0.7], [0, 0.5, 0.8], [0, 0.7, 0.7]])
      }
    }
    return m.geometry()
  }
  const spots = (n: number): { m: THREE.Matrix4 }[] => Array.from({ length: n }, () => {
    const a = r() * 6.2832, p = rim(a, 0.1)
    return { m: place(p[0], p[1], p[2], Math.PI / 2 - a, 0.8 + r() * 0.5) }
  })
  if (look.vines) group.add(instances(vine(3, false), green, spots(num(look.vines)), false), instances(vine(4, true), stoneMaterial(0), spots(num(look.roots)), false))
  return group
}
