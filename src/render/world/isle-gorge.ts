// GORGE, the south-west island: a green cut between two plateaus. Layered cliffs, a waterfall between two carved guardians,
// a stream, giant bamboo, hanging vines, rope lines with lanterns, mist, fireflies and light shafts.
// The cliffs, the bamboo, the boulders and the fallen trunk stand exactly where the sim has them (BLOCKS in districts.ts).
import * as THREE from 'three/webgpu'
import { normalLocal } from 'three/tsl'
import { BAMBOO, BLOCKS, PADS, type Block } from '../../data/maps/districts'
import { CUT, GORGE, gorgeBed, gorgeStreamX, gorgeWaterY, isleEdge, POOL } from '../../data/maps/isles'
import { heightAt, pathDist } from '../../data/maps/sky-temple-layout'
import type { Batch, P3 } from './arch-kit'
import { charmRope, cord } from './arch-parts'
import { L } from './arch-tex'
import type { Scenery, WorldCtx } from './index'
import { Boom, boomNode } from './arch-boom'
import { Breaks, falling, FREE, glows, Kit, shafts, smallLantern, vapour, type Glow, type Owner } from './isle-kit'
import { puffs } from './nature-air'
import { clamp, clock, GroundMap, lerp, Mesher, type N, nz, rgb, rng, type Rng, sstep, stoneMaterial, WIND } from './nature-common'
import { attribute, cameraPosition, cos, dot, float, max, mix, normalize, positionLocal, positionWorld, pow, reflect, sin, smoothstep, step, texture, transformNormalToView, varying, vec2, vec3 } from './nature-tsl'
import { fallGeometry, fallMaterial } from './nature-water'
import { marks, pushV } from './react-field'

const G = GORGE
const mixP = (a: P3 | readonly number[], b: P3 | readonly number[], t: number): P3 => [lerp(a[0]!, b[0]!, t), lerp(a[1]!, b[1]!, t), lerp(a[2]!, b[2]!, t)]
const CENTRE = new THREE.Vector3(G.x, 5, G.z)

// ---------------------------------------------------------------- rock
/** A box of the sim as a stack of worn layers. The outline stays within a hand's width of the box. */
function strata(m: Mesher, b: Block, seed: number): void {
  const r = rng(seed), n = 18
  const col = Array.from({ length: n }, () => (r() - 0.5) * 0.16)
  const at = (i: number, y: number, k: number, wob: number): P3 => {
    const a = (i / n) * Math.PI * 2 + 0.17, c = Math.cos(a), s = Math.sin(a), e = 0.22
    const px = Math.sign(c) * Math.abs(c) ** e, pz = Math.sign(s) * Math.abs(s) ** e
    return [b.x + px * (b.hx + k + col[i]! + wob * (r() - 0.5)), y, b.z + pz * (b.hz + 0.06 + (k + col[i]!) * 0.4)]
  }
  const ring = (y: number, k: number, wob: number, slope = 0): P3[] => Array.from({ length: n }, (_, i) => at(i, y + slope * Math.sin(i * 1.7 + seed), k, wob))
  const face = (a: P3[], c: P3[], q: P3, dark = 1): void => {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, v = (0.86 + r() * 0.28) * dark, u: P3 = [q[0] * v, q[1] * v, q[2] * v]
      if (r() < 0.5) { m.tri(a[i]!, c[i]!, c[j]!, u); m.tri(a[i]!, c[j]!, a[j]!, u) } else { m.tri(a[i]!, c[i]!, a[j]!, u); m.tri(a[j]!, c[i]!, c[j]!, u) }
    }
  }
  const top = b.y + b.hy
  let y = b.y - b.hy
  let low = ring(y, 0.1, 0.1)
  const tones = [rgb(0x9a8e7c), rgb(0xab9c86), rgb(0x8a8a80), rgb(0xb8a685), rgb(0x7f8a7c)]
  let q = (seed * 3) % 5
  while (y < top - 0.02) {
    let h = 0.55 + r() * 1.15
    if (top - y - h < 0.6) h = top - y
    const wet = 1 - sstep(-1.4, 1.2, y + h * 0.5), k = (r() - 0.55) * 0.26
    const base = mixP(tones[q % 5]!, rgb(0x33403a), wet * 0.6)
    q += 1 + ((r() * 3) | 0)
    const last = y + h >= top - 0.02
    const foot = ring(y + 0.05, k - 0.1, 0.06)
    face(low, foot, base, 0.5) // shadow gap under the ledge
    const mid = ring(y + h * 0.72, k + 0.05, 0.12, last ? 0 : 0.05)
    face(foot, mid, base)
    const up = ring(y + h, last ? -0.12 : k - 0.16, 0.08)
    face(mid, up, mixP(base, rgb(0xb9ab8c), 0.32), 1.12) // worn light edge
    low = up
    y += h
  }
  const c: P3 = [b.x, top + 0.03, b.z], g0 = rgb(0x6f7a4a)
  for (let i = 0; i < n; i++) m.tri(low[(i + 1) % n]!, low[i]!, c, g0)
}

// ---------------------------------------------------------------- bamboo
/** spray of long pointed leaves that hang from a twig */
function leafTexture(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'), r = rng(31)
  c.width = c.height = S
  const g = c.getContext('2d')!
  const leaf = (x: number, y: number, a: number, l: number, v: number): void => {
    g.save(); g.translate(x, y); g.rotate(a)
    const w = l * 0.115
    for (const s of [1, -1]) {
      const k = Math.round(255 * (s > 0 ? v : v * 0.82))
      g.fillStyle = `rgb(${k},${k},${k})`
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.3, s * w * 1.9, l, 0); g.closePath(); g.fill()
    }
    g.restore()
  }
  g.strokeStyle = 'rgb(110,110,110)'
  g.lineWidth = 3
  // three twigs fan out from the left middle, with groups of leaves
  for (let k = 0; k < 4; k++) {
    const a = -0.62 + k * 0.4, L0 = S * 0.62
    g.beginPath(); g.moveTo(4, S * 0.42); g.quadraticCurveTo(S * 0.3, S * 0.42 + Math.sin(a) * L0 * 0.35, S * 0.03 + Math.cos(a) * L0, S * 0.42 + Math.sin(a) * L0 + 12); g.stroke()
    for (let i = 0; i < 7; i++) {
      const t = 0.24 + (i / 7) * 0.8, x = S * 0.03 + Math.cos(a) * L0 * t, y = S * 0.42 + Math.sin(a) * L0 * t * (0.6 + 0.4 * t) + 8 * t
      leaf(x, y, a + (i % 2 ? 0.62 : -0.5) + 0.35 + (r() - 0.5) * 0.4, S * (0.27 + r() * 0.12), 0.6 + 0.35 * r())
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 4
  return t
}

type Clump = { x: number; y: number; z: number; yaw: number; s: number; group: number; tone: number }
const CULMS = [[0, 0, 0.105, 10.4], [0.24, 0.1, 0.08, 9.0], [-0.17, 0.22, 0.085, 9.7], [-0.13, -0.25, 0.07, 8.0], [0.2, -0.2, 0.055, 6.2]] as const

/** the line of a culm: it leans out and hangs over at the tip */
const bow = (x: number, z: number, H: number, y: number): P3 => {
  const t = clamp(y / H, 0, 1), k = 1 + 0.07 * y, o = 1.15 * t * t * t, l = Math.hypot(x, z) || 1
  return [x * k + ((x || 0.05) / l) * o, y - 0.35 * t ** 5, z * k + ((z || 0.03) / l) * o]
}
/** seam: 0 at a joint, 1 at the next one; the shader draws the pale ring */
function culmGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], seam: number[] = [], idx: number[] = [], r = rng(77)
  for (const [x, z, R, H] of CULMS) {
    const skin = mixP(rgb(0x4f8d34), rgb(0x97b048), r() * 0.8), n = R > 0.075 ? 6 : 5
    const put = (y: number, k: number, u: number): void => {
      const p = bow(x, z, H, y), q = R * (1 - 0.66 * clamp(y / H, 0, 1)) * k, v = 0.72 + 0.4 * clamp(y / 5, 0, 1)
      for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832; pos.push(p[0] + Math.cos(a) * q, p[1], p[2] + Math.sin(a) * q); nor.push(Math.cos(a), 0, Math.sin(a)); col.push(skin[0] * v, skin[1] * v, skin[2] * v); seam.push(u) }
    }
    let y = -0.35, seg = 0.4
    while (y < H) {
      const e = Math.min(H, y + seg), base = pos.length / 3
      put(y, 1.08, 0); put(e, 0.97, 1)
      for (let i = 0; i < n; i++) { const a = base + i, c = a + n + 1; idx.push(a, c, a + 1, a + 1, c, c + 1) }
      y = e
      seg = Math.min(0.85, seg * 1.12)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('seam', new THREE.Float32BufferAttribute(seam, 1))
  g.setIndex(idx)
  return g
}
function sprayGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [], r = rng(78)
  for (const [x, z, , H] of CULMS) for (let y = H * 0.5; y < H; y += 0.42) {
    const t = (y / H - 0.5) / 0.5, full = Math.sin(Math.PI * (0.16 + 0.72 * t)), stem = bow(x, z, H, y)
    for (let k = 0; k < (t > 0.8 ? 3 : 2); k++) {
      const a = r() * 6.283, l = (0.75 + 1.25 * full) * (0.75 + r() * 0.5), dip = 0.12 + r() * 0.5, tw = (r() - 0.5) * 1.5
      const dx = Math.cos(a), dz = Math.sin(a), cx = stem[0], cz = stem[2]
      // along: out and down. across: sideways, twisted
      const al = [dx * l, -dip * l, dz * l], w = l * 0.74, ac = [-dz * w * Math.cos(tw), -w * Math.abs(Math.sin(tw)) - 0.1, dx * w * Math.cos(tw)]
      const base = pos.length / 3, sh = 0.5 + 0.5 * t + (r() - 0.5) * 0.24
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const o = v - 0.42
        pos.push(cx + al[0]! * u + ac[0]! * o, y + al[1]! * u * u + ac[1]! * o, cz + al[2]! * u + ac[2]! * o)
        const q = Math.hypot(dx * 0.7, 0.75, dz * 0.7)
        nor.push((dx * 0.7) / q, 0.75 / q, (dz * 0.7) / q)
        uv.push(u, 1 - v)
        const c = mixP(rgb(0x1f5c26), rgb(0x9fc044), clamp(sh * 0.7 + u * 0.22 - 0.12, 0, 1))
        col.push(c[0], c[1], c[2])
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}
/** A clump sways as one, bends in a blast, and falls over when its box breaks. */
function clumpMaterial(br: Breaks, sunDir: N, leaves: boolean): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: leaves ? THREE.DoubleSide : THREE.FrontSide })
  const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), raw: N = attribute('position', 'vec3'), nor: N = attribute('normal', 'vec3')
  const t = clock, c = cos(iA.w), s = sin(iA.w)
  const spin = (v: N): N => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
  const h = raw.y.mul(iB.x)
  let p: N = spin(raw).mul(iB.x)
  const gust = sin(t.mul(0.8).sub(iA.x.mul(WIND[0]).add(iA.z.mul(WIND[1])).mul(0.13))).mul(0.5).add(0.5)
  const bend = h.mul(h).mul(0.0042)
  const push = pushV(iA.xz)
  p = p.add(vec3(WIND[0], 0, WIND[1]).mul(gust.mul(1.1).add(sin(t.mul(1.9).add(iB.w.mul(9))).mul(0.25)).add(0.15).mul(bend)))
  p = p.add(vec3(push.x, 0, push.y).mul(bend.mul(2.2).min(2.4)))
  if (leaves) p = p.add(vec3(sin(t.mul(2.6).add(p.y.mul(1.7)).add(p.x.mul(2)).add(iA.x)), sin(t.mul(3.1).add(p.z.mul(2)).add(iA.z)).mul(0.7), 0).mul(attribute('uv', 'vec2').x.mul(0.07)))
  // fall: about the foot, faster and faster
  const dt = max(br.since(iB.y), 0), ang = dt.mul(dt).mul(1.15).min(1.5), da = iB.w.mul(6.283)
  const d = vec2(cos(da), sin(da)), along = p.x.mul(d.x).add(p.z.mul(d.y)), sa = sin(ang), ca = cos(ang)
  const na = along.mul(ca).add(p.y.mul(sa)), ny = p.y.mul(ca).sub(along.mul(sa))
  p = vec3(p.x.add(d.x.mul(na.sub(along))), ny, p.z.add(d.y.mul(na.sub(along))))
  p = p.mul(smoothstep(4.6, 3.4, dt))
  const n2 = spin(nor), nl = n2.x.mul(d.x).add(n2.z.mul(d.y)), nn = nl.mul(ca).add(n2.y.mul(sa))
  void normalLocal
  m.positionNode = p.add(iA.xyz)
  m.normalNode = transformNormalToView(varying(vec3(n2.x.add(d.x.mul(nn.sub(nl))), n2.y.mul(ca).sub(nl.mul(sa)), n2.z.add(d.y.mul(nn.sub(nl)))))).normalize()
  const tone: N = varying(iB.z), col: N = attribute('color', 'vec3')
  const f = marks(positionWorld.xz), v = nz(positionWorld.xz.mul(0.04).add(positionWorld.y.mul(0.03)))
  let k: N = mix(vec3(0.72, 0.9, 0.86), vec3(1.25, 1.08, 0.72), tone).mul(v.r.mul(0.5).add(0.76))
  if (leaves) {
    const tx: N = texture(leafTexture(), attribute('uv', 'vec2'))
    k = k.mul(tx.r.mul(1.25))
    // a spray right in front of the camera opens up, so it never hides the fight
    m.opacityNode = tx.a.mul(smoothstep(1.4, 4.2, positionWorld.sub(cameraPosition).length().add(nz(attribute('uv', 'vec2').mul(0.7)).g.mul(1.2))))
    m.alphaTest = 0.4
    const view = normalize(positionWorld.sub(cameraPosition))
    m.emissiveNode = col.mul(vec3(0.5, 0.62, 0.08)).mul(tx.r).mul(pow(max(dot(view, sunDir), 0), 4).mul(0.75).add(0.09))
  } else k = k.mul(mix(vec3(1.9, 1.75, 1.7), vec3(1), smoothstep(0.03, 0.09, attribute('seam', 'float'))).mul(smoothstep(0.015, 0.03, attribute('seam', 'float')).mul(0.6).add(0.4))).mul(nz(vec2(positionWorld.x.add(positionWorld.z).mul(0.7), positionWorld.y.mul(0.03))).g.mul(0.5).add(0.75))
  const low = smoothstep(4, 0.5, positionWorld.y.sub(varying(iA.y)))
  k = mix(k, vec3(0.16, 0.13, 0.1), smoothstep(0.15, 0.6, f.x).mul(low).mul(0.9))
  m.colorNode = mix(k, vec3(1.6, 2.1, 3.2), smoothstep(0.15, 0.6, f.y).mul(low).mul(0.5))
  return m
}
function clumps(g: THREE.BufferGeometry, mat: THREE.Material, list: Clump[], shadow: boolean): THREE.Mesh {
  const i = new THREE.InstancedBufferGeometry()
  for (const k of Object.keys(g.attributes)) i.setAttribute(k, g.getAttribute(k))
  if (g.getIndex()) i.setIndex(g.getIndex())
  i.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(c => [c.x, c.y, c.z, c.yaw])), 4))
  i.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((c, k) => [c.s, c.group, c.tone, (k * 0.6180339) % 1])), 4))
  i.instanceCount = list.length
  i.boundingSphere = new THREE.Sphere(CENTRE, 40)
  const mesh = new THREE.Mesh(i, mat)
  mesh.castShadow = shadow
  mesh.receiveShadow = !!shadow
  return mesh
}

// ---------------------------------------------------------------- green things without a collider: ferns, vines, reeds
function greens(floor: (x: number, z: number) => number, cliffs: Block[]): THREE.Mesh {
  const m = new Mesher(), r = rng(4242)
  const d0 = rgb(0x1f5a24), d1 = rgb(0x5f9f2e), d2 = rgb(0xa9cc4c)
  const fern = (x: number, y: number, z: number, s: number): void => {
    const n = 7 + ((r() * 4) | 0), ph = r() * 6
    for (let k = 0; k < n; k++) {
      const a = ph + (k / n) * 6.283 + r() * 0.3, c = Math.cos(a), q = Math.sin(a), l = s * (0.75 + r() * 0.5), up = 0.62 + r() * 0.35
      const p = (t: number, w: number): P3 => [x + c * l * t - q * w, y + l * (up * t * 1.7 - t * t * (up * 1.7 + 0.12)) + 0.02, z + q * l * t + c * w]
      const N0: readonly [P3, P3, P3] = [[c * 0.3, 0.95, q * 0.3], [c * 0.5, 0.85, q * 0.5], [c * 0.5, 0.85, q * 0.5]]
      // a frond: pairs of leaflets that get smaller
      for (let i = 0; i < 6; i++) {
        const t = 0.16 + i * 0.14, w = l * 0.27 * Math.sin(Math.PI * (0.2 + 0.78 * (i / 6))), cc = mixP(mixP(d0, d1, t), d2, r() * 0.35)
        for (const g of [-1, 1]) m.tri(p(t, 0), p(t + 0.1, g * w), p(t + 0.19, 0), mixP(cc, d0, 0.45), cc, cc, N0)
      }
      m.tri(p(0.94, -0.02), p(0.94, 0.02), p(1.08, 0), d1, d1, d2, N0)
    }
  }
  const vine = (x: number, y: number, z: number, nx: number, nzz: number, len: number): void => {
    const px = -nzz, pz = nx
    for (let i = 0; i < len / 0.095; i++) {
      const t = i * 0.095, sw = Math.sin(t * 1.4 + x) * 0.12, cx = x + px * sw + nx * 0.06, cz = z + pz * sw + nzz * 0.06, cy = y - t
      const s = 0.17 * (1.2 - (t / len) * 0.65) * (0.7 + r() * 0.6), g = i % 2 ? 1 : -1, c = mixP(d0, d2, 0.15 + 0.7 * r())
      const N1: readonly [P3, P3, P3] = [[nx * 0.8, 0.6, nzz * 0.8], [nx * 0.8, 0.6, nzz * 0.8], [nx * 0.9, 0.4, nzz * 0.9]]
      m.tri([cx, cy, cz], [cx + px * g * s + nx * 0.08, cy - 0.03, cz + pz * g * s + nzz * 0.08], [cx + px * g * s * 0.6 + nx * 0.1, cy - s * 1.1, cz + pz * g * s * 0.6 + nzz * 0.1], mixP(c, d0, 0.5), c, c, N1)
      m.tri([cx, cy, cz], [cx + px * g * s * 0.6 + nx * 0.1, cy - s * 1.1, cz + pz * g * s * 0.6 + nzz * 0.1], [cx, cy - s * 0.7, cz], mixP(c, d0, 0.5), c, mixP(c, d0, 0.3), N1)
      if (i % 2) { const w = 0.012, dn = 0.2; m.tri([cx - px * w, cy + dn, cz - pz * w], [cx + px * w, cy + dn, cz + pz * w], [cx, cy - dn, cz], d0, d0, d0, N1) }
    }
  }
  const okAt = (x: number, z: number): boolean => isleEdge(G, x, z) > 0.5 && pathDist(x, z) > 1.9 && gorgeBed(x, z) > 0.25
  for (let i = 0, k = 0; i < 900 && k < 150; i++) {
    const a = r() * 6.283, d = 28.5 * Math.sqrt(r()), x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d
    if (!okAt(x, z) || PADS.some(p => Math.hypot(p.x - x, p.z - z) < 2.4)) continue
    k++
    fern(x, floor(x, z), z, 0.55 + r() * 0.6)
  }
  // both banks of the stream
  for (let i = 0; i < 46; i++) {
    const z = G.z - 27 + i * 0.95 + r(), g = i % 2 ? 1 : -1, x = gorgeStreamX(z) + g * (2.35 + r() * 1.6)
    if (z < G.z + 8 && isleEdge(G, x, z) > 0.4) fern(x, floor(x, z), z, 0.45 + r() * 0.45)
  }
  for (const b of cliffs) {
    const side = b.x < G.x ? 1 : -1, back = (b.k ?? 0) >= 26
    const n = back ? 5 : 6
    for (let i = 0; i < n; i++) {
      const u = (r() - 0.5) * 1.8, top = b.y + b.hy
      if (back) { if (Math.abs(b.x - G.x) > 1) vine(b.x + u * b.hx, top, b.z - b.hz - 0.1, 0, -1, 1 + r() * 2.2) } else vine(b.x + side * (b.hx + 0.1), top, b.z + u * b.hz * 0.95, side, 0, 1 + r() * r() * 5.5)
    }
    if (!back) for (let i = 0; i < 2; i++) fern(b.x + (r() - 0.5) * 1.6, b.y + b.hy + 0.02, b.z + (r() - 0.5) * 4.6, 0.5 + r() * 0.4)
  }
  const mat = new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const p: N = positionLocal, u = pushV(p.xz)
  mat.positionNode = p.add(vec3(sin(clock.mul(1.6).add(p.x.mul(0.9)).add(p.y)), 0, cos(clock.mul(1.3).add(p.z.mul(0.8)).add(p.y))).mul(0.035)).add(vec3(u.x, 0, u.y).mul(0.18))
  const f = marks(positionWorld.xz)
  mat.colorNode = mix(mix(vec3(nz(positionWorld.xz.mul(0.05)).r.mul(0.6).add(0.72)), vec3(0.12, 0.09, 0.07), smoothstep(0.1, 0.5, f.x)), vec3(1.8, 1.9, 3.6), smoothstep(0.1, 0.5, f.y).mul(0.6))
  const mesh = new THREE.Mesh(m.geometry(), mat)
  mesh.receiveShadow = true
  mesh.name = 'gorge greens'
  return mesh
}

// ---------------------------------------------------------------- water
function water(atm: WorldCtx['atmosphere'], map: GroundMap): THREE.Mesh {
  const S = 0.5, pos: number[] = [], uv: number[] = [], bank: number[] = [], idx: number[] = [], ids = new Map<string, number>()
  const vert = (i: number, j: number): number => {
    const k = `${i},${j}`, got = ids.get(k)
    if (got !== undefined) return got
    const x = G.x + i * S, z = G.z + j * S
    ids.set(k, pos.length / 3)
    pos.push(x, gorgeWaterY(z) + 0.02, z); uv.push(z, x - gorgeStreamX(z)); bank.push(gorgeBed(x, z))
    return pos.length / 3 - 1
  }
  for (let i = -14; i < 14; i++) for (let j = -68; j < 34; j++) {
    const x = G.x + (i + 0.5) * S, z = G.z + (j + 0.5) * S
    if (gorgeBed(x, z) > 1.15 || isleEdge(G, x, z) < -0.3) continue
    const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1)
    idx.push(a, c, b, d, b, c)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('bank', new THREE.Float32BufferAttribute(bank, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false })
  const w: N = positionWorld, xz = w.xz, t = clock, u: N = attribute('uv', 'vec2')
  const depth = max(w.y.sub(map.node(xz).x), 0)
  const fl = smoothstep(POOL.z - 3, POOL.z - 7, w.z) // 0 in the pool, 1 in the stream
  const away = xz.sub(vec2(G.x, G.z + 15.1)), dist = away.length()
  const a1 = nz(xz.mul(0.05).add(vec2(t.mul(0.009), t.mul(-0.012)))), a2 = nz(xz.mul(0.071).sub(vec2(t.mul(0.007), t.mul(0.01))))
  const s1 = nz(vec2(u.x.mul(0.03).add(t.mul(0.075)), u.y.mul(0.11))), s2 = nz(vec2(u.x.mul(0.055).add(t.mul(0.1)), u.y.mul(0.19).add(0.4)))
  const calm = a1.g.add(a2.g).mul(0.5), run = s1.g.add(s2.g).mul(0.5), h = mix(calm, run, fl)
  let c: N = mix(vec3(0.16, 0.47, 0.36), vec3(0.016, 0.2, 0.2), smoothstep(0.08, 0.9, depth)).mul(mix(float(0.82), float(1.22), h))
  const net = smoothstep(0.05, 0, a1.b.sub(a2.b).abs().add(0.015)).mul(smoothstep(0.02, 0.2, depth))
  c = c.add(vec3(0.26, 0.42, 0.24).mul(net).mul(0.35))
  // rings that run out from the foot of the fall
  const ring = sin(dist.mul(4.2).sub(t.mul(5)).add(calm.mul(3))).mul(smoothstep(6.5, 1, dist)).mul(fl.oneMinus())
  const n = normalize(vec3(a1.r.sub(a2.r).mul(0.34).add(s1.g.sub(0.5).mul(fl).mul(0.3)).add(away.x.div(dist.add(0.1)).mul(ring).mul(0.16)), 1, a1.g.sub(a2.g).mul(0.3).add(s2.g.sub(0.5).mul(fl).mul(0.3)).add(away.y.div(dist.add(0.1)).mul(ring).mul(0.16))))
  const V = normalize(cameraPosition.sub(w)), R = reflect(V.negate(), n)
  c = mix(c, vec3(0.3, 0.48, 0.42), pow(float(1).sub(max(dot(V, n), 0)), 3).mul(0.7).add(0.04))
  const line = smoothstep(0.11, 0.05, depth.add(h.sub(0.5).mul(0.22)))
  const boil = smoothstep(0.95, 0.35, dist.mul(0.32).add(a2.g.mul(0.9)).sub(0.18)).mul(fl.oneMinus())
  const foam = max(max(line, boil), max(smoothstep(0.6, 0.72, run).mul(fl).mul(0.6), smoothstep(0.82, 1, ring).mul(0.5))).clamp(0, 1)
  c = mix(c, vec3(0.78, 0.9, 0.88), foam)
  const ice = smoothstep(0.12, 0.3, marks(xz).y.add(a1.g.sub(0.5).mul(0.2)))
  c = mix(c, vec3(0.55, 0.8, 0.92).mul(a2.r.mul(0.5).add(0.75)), ice.mul(0.9))
  m.colorNode = c
  const sd = max(dot(R, atm.sunDir as unknown as N), 0)
  m.emissiveNode = vec3(1, 0.88, 0.62).mul(pow(sd, 160).mul(2.2).add(pow(sd, 14).mul(step(0.79, nz(xz.mul(0.3).add(t.mul(0.03))).g)).mul(1.3)))
  m.normalNode = transformNormalToView(n)
  m.opacityNode = smoothstep(0, 0.07, depth).mul(smoothstep(1.05, 0.6, attribute('bank', 'float') as N)).mul(max(mix(float(0.62), float(0.94), smoothstep(0.1, 0.7, depth)), foam).max(ice.mul(0.95)))
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  mesh.renderOrder = 1
  mesh.name = 'gorge water'
  return mesh
}

// ---------------------------------------------------------------- carved and hung things
const ST = 0xc2c4a6, ST_D = 0x8e967c, ST_L = 0xe4e2c2, MOSS = 0x5f8f2f
/** A guardian as tall as the cliff, cut into the rock beside the fall. Local z is out of the wall. */
function guardian(b: Batch, s: number): void {
  const st = (h: number, j = 0.06): Batch => b.paint(h, L.STONE, j)
  // niche: a round halo and a base of petals
  st(ST_D).box(0, 3.6, 0.02, 1.62, 3.9, 0.1, 0.06)
  for (let k = 0; k < 11; k++) { const a = (k / 10) * Math.PI; b.paint(k % 2 ? ST_L : ST, L.STONE).box(Math.cos(a) * 1.18, 6.35 + Math.sin(a) * 1.12, 0.14, 0.19, 0.19, 0.09, 0.05) }
  for (let k = -3; k <= 3; k++) st(ST_L).box(k * 0.45, 0.25, 0.42 - Math.abs(k) * 0.03, 0.2, 0.3, 0.2, 0.08, 0.7)
  st(ST).box(0, 0.68, 0.3, 1.5, 0.16, 0.36, 0.05)
  // robe: three layers of folds, wide sleeves
  st(ST).box(0, 1.9, 0.32, 1.02, 1.15, 0.36, 0.16, 0.84)
  for (let k = -3; k <= 3; k++) st(k % 2 ? ST_L : ST_D).box(k * 0.27, 1.8, 0.66 - Math.abs(k) * 0.035, 0.075, 1.0, 0.06, 0.05, 0.85)
  st(ST_L).box(0, 3.35, 0.36, 0.92, 0.6, 0.36, 0.16, 0.92)
  st(0xb98f3a).box(0, 2.95, 0.62, 0.86, 0.13, 0.14, 0.05)
  st(ST).box(0, 4.35, 0.34, 1.12, 0.62, 0.36, 0.22, 0.78)
  for (const e of [-1, 1]) {
    st(ST_L).box(e * 1.18, 4.62, 0.36, 0.36, 0.3, 0.38, 0.14)
    st(ST).box(e * 1.2, 3.75, 0.45, 0.27, 0.72, 0.32, 0.12, 0.9)
    st(ST_D).box(e * 1.02, 3.0, 0.6, 0.36, 0.42, 0.24, 0.12)
    st(ST_L).box(e * 0.24, 3.42, 0.88, 0.2, 0.17, 0.16, 0.08) // hands on the hilt
  }
  // a stone sword, point down
  st(ST_L).box(0, 2.1, 0.86, 0.15, 1.25, 0.07, 0.05)
  st(0xb98f3a).box(0, 3.24, 0.88, 0.42, 0.08, 0.1, 0.04)
  st(ST_D).box(0, 3.62, 0.88, 0.08, 0.32, 0.08, 0.04)
  // head
  st(ST).box(0, 5.15, 0.38, 0.3, 0.2, 0.26, 0.08)
  st(ST_L).box(0, 5.85, 0.44, 0.52, 0.58, 0.44, 0.2, 0.93)
  st(ST).box(0, 6.42, 0.42, 0.56, 0.2, 0.46, 0.1)
  st(ST).box(0, 6.8, 0.4, 0.24, 0.26, 0.24, 0.1, 0.8)
  for (const e of [-1, 1]) {
    st(ST).box(e * 0.56, 5.75, 0.38, 0.1, 0.36, 0.14, 0.05)
    st(ST_D).box(e * 0.22, 6.02, 0.86, 0.19, 0.06, 0.05, 0.02)
    b.paint(0x9dffb0, L.GLOW, 0).bright(1.6).box(e * 0.21, 5.88, 0.87, 0.13, 0.035, 0.02, 0)
  }
  st(ST).box(0, 5.74, 0.92, 0.08, 0.2, 0.09, 0.04)
  st(ST_D).box(0, 5.46, 0.89, 0.2, 0.035, 0.03, 0.01)
  // moss on everything that faces the sky, and drips of it
  b.paint(MOSS, L.PLASTER, 0.2)
  for (const e of [-1, 1]) { b.box(e * 1.18, 4.93, 0.38, 0.32, 0.05, 0.34, 0.04); b.box(e * 1.34, 4.6, 0.72, 0.09, 0.3, 0.05, 0.03) }
  b.box(s * 0.2, 6.62, 0.44, 0.34, 0.05, 0.4, 0.04).box(s * -0.34, 4.94, 0.55, 0.3, 0.05, 0.2, 0.04).box(s * 0.9, 0.86, 0.45, 0.5, 0.05, 0.25, 0.04).box(s * 0.62, 2.4, 0.72, 0.12, 0.6, 0.04, 0.03)
}
/** knee-high roadside figure with a red bib */
function jizo(b: Batch, k: number): void {
  b.paint(ST_D, L.STONE).lathe(0, 0, [[0.27 * k, -0.15], [0.27 * k, 0.1 * k], [0.22 * k, 0.14 * k], [0, 0.14 * k]], 8, true)
  b.paint(ST, L.STONE).lathe(0, 0, [[0.18 * k, 0.12 * k], [0.21 * k, 0.3 * k], [0.17 * k, 0.55 * k], [0.09 * k, 0.66 * k]], 10)
  b.paint(ST_L, L.STONE).lathe(0, 0, [[0.06 * k, 0.62 * k], [0.15 * k, 0.72 * k], [0.165 * k, 0.84 * k], [0.12 * k, 0.96 * k], [0, 1.0 * k]], 10)
  b.paint(0xc0341f, L.CLOTH).lathe(0, 0, [[0.225 * k, 0.4 * k], [0.19 * k, 0.6 * k], [0.12 * k, 0.65 * k]], 10)
  b.paint(MOSS, L.PLASTER).lathe(0, 0, [[0.12 * k, 0.965 * k], [0.07 * k, 1.01 * k], [0, 1.02 * k]], 8)
}

export function buildGorge(ctx: WorldCtx): Scenery {
  const group = new THREE.Group()
  group.name = 'gorge'
  const near = new THREE.Group() // small things, not drawn from far away
  group.add(near)
  const map = GroundMap.current!
  const floor = (x: number, z: number): number => map.at(x, z)
  const br = new Breaks(ctx.world)
  const low = ctx.tier === 'low'
  const mine = BLOCKS.filter(b => b.region === 'gorge')
  const obbs = ctx.level.geo.obbs
  const boxOf = (b: Block): Owner => {
    const i = obbs.findIndex(o => Math.abs(o.c.x - b.x) < 0.001 && Math.abs(o.c.z - b.z) < 0.001 && Math.abs(o.c.y - b.y) < 0.001)
    return i < 0 ? FREE : [{ box: i }]
  }

  // --- rock: cliffs, boulders, stones along the stream
  const rock = new Mesher(), r = rng(99)
  const cliffs = mine.filter(b => b.style === 'cliff')
  cliffs.forEach((b, i) => strata(rock, b, 100 + i * 7))
  // the ground climbs in front of the back wall: three steps of rock hide it
  const step3 = (y0: number, y1: number, face: number, u0: number, u1: number, sd: number): void => strata(rock, { style: 'cliff', region: 'gorge', x: G.x + (u0 + u1) / 2, z: G.z + (face + 17.2) / 2, y: (y0 + y1) / 2, hx: (u1 - u0) / 2, hy: (y1 - y0) / 2, hz: (17.2 - face) / 2, hp: 0 }, sd)
  step3(-4, 0.1, 15.1, -5.6, -1.9, 411); step3(-4, -0.2, 15.15, 1.9, 5.6, 412); step3(-4, -0.9, 15.4, -2.1, 2.1, 413)
  step3(-0.5, 5.9, 15.85, -5.7, -1.7, 414); step3(-0.5, 5.6, 15.85, 1.7, 5.7, 415); step3(-1.2, 3.1, 15.8, -1.9, 1.9, 416); step3(2.8, 6.2, 16.15, -1.9, 1.9, 417)
  for (const b of mine) if (b.style === 'boulder') rock.rock(rng(700 + (b.k ?? 0)), [b.x, b.y, b.z], [b.hx * 1.22, b.hy * 1.12, b.hz * 1.22], rgb(0x7f857c), 2, 9)
  for (let i = 0; i < 70; i++) {
    const z = G.z - 28 + r() * 36, s = r() < 0.5 ? -1 : 1, x = gorgeStreamX(z) + s * (1.5 + r() * 0.9), k = 0.12 + r() * 0.26
    if (isleEdge(G, x, z) > 0.2) rock.rock(r, [x, floor(x, z) + k * 0.2, z], [k * 1.3, k * 0.8, k], mixP(rgb(0x5f6a66), rgb(0x8c8a7a), r()), 1, 7)
  }
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (0.04 + 0.92 * (i / 25)), x = POOL.x + Math.cos(a) * (POOL.r - 0.4), z = POOL.z + Math.sin(a) * (POOL.r - 0.4), k = 0.22 + r() * 0.3
    if (z < G.z + 16.2) rock.rock(r, [x, POOL.y + 0.02, z], [k * 1.4, k * 0.8, k], mixP(rgb(0x55635e), rgb(0x8c8a7a), r()), 1, 7)
  }
  // the lip and the source of the fall
  const lip = CUT.west - 0.4
  for (const [u, v, k] of [[-1.75, 16.8, 0.55], [1.7, 16.9, 0.6], [-1.9, 18.2, 0.7], [1.95, 18.3, 0.75], [0.1, 19.3, 0.5]] as const) rock.rock(r, [G.x + u, lip + k * 0.35, G.z + v], [k * 1.2, k, k], rgb(0x747a6e), 1, 8)
  const stoneMat = stoneMaterial(0.95) as THREE.MeshLambertNodeMaterial
  stoneMat.userData.boom = Boom.current !== null
  stoneMat.positionNode = boomNode(positionLocal as N)
  const stone = new THREE.Mesh(Boom.current ? Boom.current.cut(rock.geometry(), 1.4) : Boom.still(rock.geometry()), stoneMat)
  stone.castShadow = stone.receiveShadow = true
  stone.name = 'gorge rock'
  group.add(stone)

  // --- bamboo: one clump on every box, thin groves along the rim
  const list: Clump[] = BAMBOO.map((b, i) => {
    const o = mine.find(q => q.style === 'bamboo' && q.x === b.x && q.z === b.z)!
    return { x: b.x, y: b.y, z: b.z, yaw: b.seed * 2.4, s: b.h / 10.4, group: br.group(boxOf(o)), tone: ((i * 37) % 17) / 17 }
  })
  for (let i = 0, k = 0; i < 700 && k < (low ? 36 : 74); i++) {
    const a = r() * 6.283, x0 = G.x + Math.cos(a) * 34, z0 = G.z + Math.sin(a) * 34
    let e = 0, x = x0, z = z0
    const want = 0.35 + r() * 1.5
    for (let q = 34; q > 20 && e < want; q -= 0.4) { x = G.x + Math.cos(a) * q; z = G.z + Math.sin(a) * q; e = isleEdge(G, x, z) }
    if (Math.abs(x - G.x) < 6 && z < G.z || pathDist(x, z) < 3 || list.some(c => Math.hypot(c.x - x, c.z - z) < 1.5)) continue
    if (PADS.some(p => { const l = Math.hypot(p.x - p.tx, p.z - p.tz), ux = (p.tx - p.x) / l, uz = (p.tz - p.z) / l; return [0, 4, 8, 12, 16].some(d => Math.hypot(p.x + ux * d - x, p.z + uz * d - z) < 3 || Math.hypot(p.tx - ux * d - x, p.tz - uz * d - z) < 3) })) continue
    k++
    list.push({ x, y: floor(x, z), z, yaw: r() * 6.283, s: 0.62 + r() * 0.42, group: br.group(br.spot(x, floor(x, z) + 1, z)), tone: r() })
  }
  group.add(clumps(culmGeometry(), clumpMaterial(br, ctx.atmosphere.sunDir, false), list, true), clumps(sprayGeometry(), clumpMaterial(br, ctx.atmosphere.sunDir, true), list, ctx.tier === 'high'))
  near.add(greens(floor, cliffs))

  // --- water
  group.add(water(ctx.atmosphere, map))
  let zEnd = G.z - 26
  while (isleEdge(G, gorgeStreamX(zEnd), zEnd) > 0) zEnd -= 0.2
  const falls = new THREE.Mesh(fallGeometry([
    { x: G.x, y: lip + 0.1, z: G.z + 16.75, dx: 0, dz: -1, w: 2.9, drop: lip - POOL.y + 0.5, out: 1.15 },
    { x: G.x - 0.5, y: lip + 0.14, z: G.z + 16.85, dx: 0, dz: -1, w: 1.5, drop: lip - POOL.y + 0.4, out: 1.4 },
    { x: gorgeStreamX(zEnd), y: gorgeWaterY(zEnd) + 0.05, z: zEnd + 0.3, dx: 0, dz: -1, w: 3.3, drop: 26, out: 1.6 },
    { x: G.x - 5.1, y: 5.4, z: G.z - 8.2, dx: 1, dz: 0, w: 0.55, drop: 7.6, out: 0.45 },
    { x: G.x + 5.0, y: 3.2, z: G.z + 3.3, dx: -1, dz: 0, w: 0.7, drop: 5.2, out: 0.4 },
    { x: G.x - 5.05, y: 6.2, z: G.z + 9.4, dx: 1, dz: 0, w: 0.5, drop: 7.4, out: 0.4 },
  ]), fallMaterial())
  falls.renderOrder = 2
  falls.name = 'gorge falls'
  group.add(falls)

  // --- carved, roped and lit things
  const kit = new Kit(br, floor), hang = new Kit(br, floor), glow: Glow[] = []
  for (const s of [-1, 1]) kit.add(FREE, b => guardian(b.at(G.x + s * 3.6, -0.15, G.z + 15.78, Math.PI), s))
  for (const q of mine) if (q.style === 'trunk') {
    const own = boxOf(q), n = 7
    // the trunk in pieces, so it can come down
    const cs = Math.cos(q.yaw ?? 0), sn = Math.sin(q.yaw ?? 0)
    for (let k = 0; k < n; k++) kit.add(own, b => {
      b.at(q.x, q.y, q.z, q.yaw ?? 0)
      const a = -q.hx - 0.7 + (k / n) * (2 * q.hx + 1.4), e = (2 * q.hx + 1.4) / n
      const R = (x: number): number => 0.56 + 0.05 * Math.sin(x * 1.9) + (x < -6 ? 0.18 : 0)
      const P: P3[] = [0, 0.5, 1].map(t => { const x = a + e * t; return [x, 0.04 * Math.sin(x), 0] })
      b.paint(0x5b4534, L.WOOD, 0.12).tube(P, t => R(a + e * t), 11)
      if (k === 0 || k === n - 1) b.paint(0xa9835a, L.PLANK).tube([[a + (k ? e : 0), 0, 0], [a + (k ? e + 0.02 : -0.02), 0, 0]], t => (t < 0.5 ? 0.5 : 0.02), 11)
      b.paint(MOSS, L.PLASTER, 0.25).tube(P.map(p => [p[0], p[1] + 0.17, 0.05 * Math.sin(p[0] * 3)] as P3), t => 0.44 + 0.06 * Math.sin(t * 5 + k), 9)
      if (k % 2) b.paint(0x5b4534, L.WOOD).tube([[a + 0.6, 0.2, 0.2], [a + 0.8, 0.5, 0.8], [a + 1.2, 1.0, 1.05]], t => 0.13 * (1.2 - t), 6)
      if (k === 2 || k === 4) for (let i = 0; i < 4; i++) b.paint(i % 2 ? 0xd98a4a : 0xe9c07a, L.PLASTER).lathe(a + 0.4 + i * 0.22, 0.3 + (i % 2) * 0.12, [[0.03, 0.42], [0.03, 0.56], [0.12, 0.57], [0.1, 0.64], [0, 0.68]], 8)
    }, { power: 0.3 })
    // one rope with lanterns under the trunk
    for (const u of [-3.4, -1.2, 1.5, 3.6]) hang.add(own, b => smallLantern(b, q.x + u * cs, q.y - 0.45, q.z - u * sn, 0.24, u > 0 ? 0xffb347 : 0xff5a2a, u > 0 ? 2.2 : 1.4), { power: 0.1 })
    for (const u of [-3.4, -1.2, 1.5, 3.6]) glow.push({ x: q.x + u * cs, y: q.y - 1, z: q.z - u * sn, s: 2.4, k: 0, hue: 0.6, power: 0.3, group: br.group(own) })
  }
  // rope lines over the cut, from ledge to ledge
  const over = (v: number, y0: number, y1: number, charms: boolean): void => {
    const a: P3 = [G.x - 6.3, y0, G.z + v], c: P3 = [G.x + 6.3, y1, G.z + v + 0.8]
    for (const p of [a, c]) kit.add(FREE, b => {
      const g = floor(p[0], p[2])
      b.at(p[0], g, p[2]).paint(0x6d4a30, L.WOOD).lathe(0, 0, [[0.09, -0.3], [0.075, p[1] - g + 0.15]], 8)
      b.paint(0xe9ad3f, L.GOLD).lathe(0, 0, [[0.09, p[1] - g + 0.13], [0.11, p[1] - g + 0.2], [0, p[1] - g + 0.32]], 8)
    })
    if (charms) return hang.add(FREE, b => charmRope(b, a, c, 0.9, 0.12, 7))
    let line: P3[] = []
    hang.add(FREE, b => void (line = cord(b, a, c, 1.1, 0.018, 16)))
    for (const i of [2, 4, 6, 8, 10, 12, 14]) {
      const p = line[i]!
      hang.add(FREE, b => smallLantern(b, p[0], p[1], p[2], i % 4 ? 0.19 : 0.25, i % 4 ? 0xffc060 : 0xff5a2a, i % 4 ? 2.3 : 1.4))
      glow.push({ x: p[0], y: p[1] - 0.5, z: p[2], s: 2, k: 0, hue: i % 4 ? 1 : 0.2, power: 0.3 })
    }
  }
  const post = (x: number): number => floor(x, G.z)
  void post
  over(-10.5, 9.4, 8.2, false)
  over(5.4, 9.2, 8.0, false)
  over(-25, 9.6, 8.0, false)
  over(13.6, 9.8, 8.8, true)
  // lantern canes along the path
  const poles: [number, number][] = [[17.6, -13.2], [13.2, -7.6], [9.2, 3.4], [15.2, 13.4], [9.6, 19.6], [0.6, 23.4], [-10.2, 18.6], [-12.7, 12.0], [-18.6, 4.4], [-10.8, -4.4]]
  poles.forEach(([u, v], i) => {
    const x = G.x + u, z = G.z + v, y = floor(x, z), a = i * 1.7, own = br.spot(x, y + 1, z), g = br.group(own)
    const tip: P3 = [Math.cos(a) * 0.75, 2.75, Math.sin(a) * 0.75]
    kit.add(own, b => b.at(x, y, z).paint(0x8fa24a, L.PAINT).tube([[0, -0.3, 0], [0.02, 1.5, 0], [tip[0] * 0.3, 2.5, tip[2] * 0.3], tip], t => 0.045 - t * 0.02, 6))
    hang.add(own, b => smallLantern(b, x + tip[0], y + tip[1], z + tip[2], 0.2, i % 3 ? 0xffb347 : 0xff5a2a, i % 3 ? 2.4 : 1.4))
    glow.push({ x: x + tip[0], y: y + 2.25, z: z + tip[2], s: 2.2, k: 0, hue: 0.8, power: 0.34, group: g }, { x: x + tip[0], y: y + 0.12, z: z + tip[2], s: 4.6, k: 2, hue: 0.7, power: 0.16, group: g })
  })
  // roadside figures, alone and in rows
  const row: [number, number, number, number][] = [[11.6, -14.2, 0.8, 0.9], [12.1, -14.9, 1.0, 0.9], [12.6, -15.6, 0.7, 0.9], [15.3, 5.2, 1.0, -1.6], [3.4, 23.3, 0.9, 3.1], [2.6, 23.4, 1.15, 3.1], [1.8, 23.3, 0.8, 3.1], [-17.4, 7.2, 1.0, 1.9], [-17.0, 8.1, 0.75, 1.9]]
  for (const [u, v, k, yaw] of row) kit.add(FREE, b => jizo(b.at(G.x + u, floor(G.x + u, G.z + v), G.z + v, yaw), k))
  near.add(kit.mesh('gorge carved', false), hang.mesh('gorge hanging', true))

  // --- air: fireflies, glow, spray, mist, light shafts, leaves
  const flies = low ? 24 : ctx.tier === 'medium' ? 56 : 90
  for (let i = 0; i < flies; i++) {
    const inCut = i % 2 === 0, z = G.z + (inCut ? -26 + r() * 38 : (r() - 0.5) * 48), x = G.x + (inCut ? (r() - 0.5) * 8 : (r() - 0.5) * 48)
    if (isleEdge(G, x, z) > 1) glow.push({ x, y: floor(x, z) + 0.7 + r() * 2, z, s: 0.17 + r() * 0.1, k: 1, hue: 1.6 + r() * 0.4, power: 1.5 })
  }
  for (const s of [-1, 1]) glow.push({ x: G.x + s * 3.5, y: 5.75, z: G.z + 14.8, s: 1.5, k: 0, hue: 2, power: 0.28 })
  near.add(glows(glow, br, CENTRE, 40))
  near.add(vapour([
    { x: G.x, y: POOL.y + 0.1, z: G.z + 14.8, s: 2.2, rise: 2.0, n: low ? 5 : 12, alpha: 0.26, spread: 3.6 },
    { x: G.x - 4.6, y: -2, z: G.z - 8.2, s: 0.7, rise: 0.8, n: 3, alpha: 0.3, spread: 0.5 },
    { x: G.x + 4.6, y: -1.8, z: G.z + 3.3, s: 0.7, rise: 0.8, n: 3, alpha: 0.3, spread: 0.5 },
  ], vec3(0.86, 0.95, 0.95), CENTRE, 40))
  if (!low) {
    near.add(puffs([
      { x: G.x, y: -1.2, z: G.z + 9.5, size: 8, tall: 0.26, alpha: 0.3, seed: 0.13, drift: 0.8 },
      { x: G.x + 0.6, y: -2.2, z: G.z - 5, size: 9, tall: 0.2, alpha: 0.24, seed: 0.41, drift: 1 },
      { x: G.x - 0.6, y: -2.6, z: G.z - 14, size: 9, tall: 0.22, alpha: 0.26, seed: 0.77, drift: 1 },
      { x: G.x, y: -2.8, z: G.z - 24, size: 10, tall: 0.26, alpha: 0.32, seed: 0.93, drift: 1 },
    ], vec3(0.84, 0.95, 0.88), vec3(0.5, 0.68, 0.66)))
    near.add(shafts(ctx.atmosphere, [[0, 10, 4.4, 15], [1, 1, 3.6, 14], [-1, -7, 4.2, 15], [0, -19, 4.6, 15], [15, 1, 3.6, 13], [-13, 5, 3.6, 13], [9, 13, 3.2, 12]].map(([u, v, w, h]) => ({ x: G.x + u!, y: floor(G.x + u!, G.z + v!) + 0.2, z: G.z + v!, w: w!, h: h! })), 0.42, CENTRE, 40))
    near.add(falling(ctx.tier === 'high' ? 240 : 130, 606, q => { const a = q() * 6.283, d = Math.sqrt(q()) * 25; return [G.x + Math.cos(a) * d - 2, 11 + q() * 5, G.z + Math.sin(a) * d - 2] }, 15, [0.24, 0.075], 0x86b53a, 0xd8cf5c, CENTRE, 40))
  }

  return {
    group,
    update: f => {
      br.update(f.world, f.dt)
      const d = Math.hypot(f.camera.position.x - G.x, f.camera.position.z - G.z)
      near.visible = d < 82
      group.visible = d < 260
    },
  }
}
