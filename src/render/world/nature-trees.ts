// Trees, bushes, ferns, reeds, lily pads. A crown is a set of round blobs covered with leaf cards. Each card turns to
// the camera in the vertex shader but keeps the normal of its blob, so the crown is lit as one soft puffy mass.
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, cameraWorldMatrix, cos, dot, float, max, mix, normalize, positionLocal, positionWorld, pow, sin, smoothstep, step, texture, varying, vec2, vec3, vec4 } from './nature-tsl'
import type { Atmosphere } from '../atmosphere'
import { marksV, pushV } from './react-field'
import { clock, instances, Mesher, type N, nz, type P3, place, rgb, rng, type Rng, sstep, WIND } from './nature-common'

// ---------------------------------------------------------------- leaf card texture
/** clump of chunky leaves. R = tone of each leaf, A = shape */
function leafTexture(petals: boolean): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'), r = rng(petals ? 5 : 9)
  c.width = c.height = S
  const g = c.getContext('2d')!
  const leaf = (x: number, y: number, a: number, l: number, tone: number): void => {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    const v = Math.round(255 * tone)
    g.fillStyle = `rgb(${v},${v},${v})`
    g.beginPath()
    if (petals) {
      for (let i = 0; i < 5; i++) { const b = (i / 5) * 6.283; g.moveTo(0, 0); g.ellipse(Math.cos(b) * l * 0.33, Math.sin(b) * l * 0.33, l * 0.34, l * 0.25, b, 0, 7) }
      g.fill()
      g.fillStyle = `rgb(${v * 0.6},${v * 0.6},${v * 0.6})`
      g.beginPath(); g.arc(0, 0, l * 0.12, 0, 7); g.fill()
    } else {
      const w = l * 0.36
      g.moveTo(-l * 0.5, 0); g.quadraticCurveTo(-l * 0.1, -w * 1.25, l * 0.55, 0); g.quadraticCurveTo(-l * 0.1, w * 1.25, -l * 0.5, 0)
      g.fill()
      g.fillStyle = `rgba(0,0,0,0.13)`
      g.beginPath(); g.moveTo(-l * 0.5, 0); g.quadraticCurveTo(-l * 0.1, w * 1.25, l * 0.55, 0); g.fill()
    }
    g.restore()
  }
  // a few leaves far out, many near the middle, light ones on top
  const n = petals ? 74 : 92
  for (let i = 0; i < n; i++) {
    const t = i / n, a = r() * 6.283, d = Math.sqrt(1 - t) * S * 0.41 * (0.75 + 0.3 * r())
    leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (r() - 0.5) * 1.9, S * (petals ? 0.15 : 0.165) * (0.8 + r() * 0.45), 0.62 + 0.2 * t + r() * 0.2)
  }
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 4
  return t
}

/** A felled tree turns round its foot. iFell: foot x, y, z and the angle; the way it falls is in iPush. */
function felled(p: N): N {
  const b: N = attribute('iFell', 'vec4'), l: N = attribute('iPush', 'vec2')
  const w = l.div(l.length().max(1e-4)), q = p.sub(b.xyz)
  const f = q.x.mul(w.x).add(q.z.mul(w.y)), c = cos(b.w), s = sin(b.w)
  const f2 = f.mul(c).add(q.y.mul(s)), y2 = q.y.mul(c).sub(f.mul(s))
  const out = vec3(b.x.add(q.x).add(w.x.mul(f2.sub(f))), b.y.add(y2), b.z.add(q.z).add(w.y.mul(f2.sub(f))))
  return mix(p, out, step(1e-4, b.w))
}

function leafMaterial(atm: Atmosphere, petals: boolean): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const map = leafTexture(petals)
  const card: N = attribute('card', 'vec4') // corner x, y in metres, uv
  const p: N = positionLocal // already moved by the instance matrix
  const t = clock
  const gust = sin(t.mul(0.9).sub(p.x.mul(WIND[0]).add(p.z.mul(WIND[1])).mul(0.16))).mul(0.5).add(0.5)
  const flutter = sin(t.mul(2.7).add(p.x.mul(1.9)).add(p.y.mul(2.3)).add(p.z.mul(1.3)))
  const a = flutter.mul(0.1)
  const cx = card.x.mul(cos(a)).sub(card.y.mul(sin(a))), cy = card.x.mul(sin(a)).add(card.y.mul(cos(a)))
  const right: N = (cameraWorldMatrix as N).mul(vec4(1, 0, 0, 0)).xyz, up: N = (cameraWorldMatrix as N).mul(vec4(0, 1, 0, 0)).xyz
  const sway = vec3(WIND[0], 0, WIND[1]).mul(gust.mul(0.16).add(flutter.mul(0.025)))
  // state of this tree: x bare, y charred, z frost, w rustle. push: how far the crown leans, in metres
  const st: N = attribute('iState', 'vec4'), lean: N = attribute('iPush', 'vec2'), raw: N = attribute('position', 'vec3')
  const upright = step((attribute('iFell', 'vec4') as N).w, 1e-4)
  const isCard = card.x.abs().add(card.y.abs()).min(0.01).mul(100)
  const rnd = sin(raw.x.mul(91.7).add(raw.y.mul(47.3)).add(raw.z.mul(71.9))).mul(437.5).fract()
  // a leaf card goes when its number comes up; the dark core goes early
  const left = mix(smoothstep(0.32, 0.12, st.x), smoothstep(st.x.mul(1.12).sub(0.06), st.x.mul(1.12).add(0.02), rnd.mul(0.94).add(0.05)), isCard)
  const jig = sin(t.mul(23).add(rnd.mul(40))).mul(st.w).mul(0.1)
  m.positionNode = felled(p).add(right.mul(cx.mul(left).add(jig))).add(up.mul(cy.mul(left).add(jig.mul(0.6)))).add(sway.mul(st.z.mul(-0.8).add(1))).add(vec3(lean.x, lean.length().mul(-0.18), lean.y).mul(smoothstep(0, 1.6, raw.y)).mul(upright))
  const s: N = texture(map, card.zw)
  const v: N = nz(positionWorld.xz.mul(0.03).add(positionWorld.y.mul(0.021)))
  m.colorNode = vec3(s.r.mul(1.15)).mul(mix(vec3(0.86, 0.94, 1.02), vec3(1.14, 1.06, 0.88), v.r))
  const char: N = varying(st.y), ice: N = varying(st.z), keep: N = varying(left), id: N = varying(rnd.mul(isCard))
  const lit = m.colorNode as N
  const burnt = mix(lit, vec3(0.09, 0.05, 0.035).mul(s.r), smoothstep(0, 0.3, char.sub(id.mul(0.3))))
  m.colorNode = mix(burnt, vec3(0.62, 0.86, 1.05).mul(s.r.mul(0.7).add(0.45)), smoothstep(0.05, 0.75, ice.sub(id.mul(0.25))))
  m.opacityNode = s.a.mul(smoothstep(0.05, 0.4, keep))
  m.alphaTest = 0.42
  m.alphaToCoverage = false
  // light that comes through the crown
  const view = normalize(positionWorld.sub(cameraPosition))
  const col: N = attribute('color', 'vec3')
  m.emissiveNode = col.mul(petals ? vec3(0.9, 0.42, 0.55) : vec3(0.42, 0.55, 0.06)).mul(s.r).mul(pow(max(dot(view, atm.sunDir), 0), 4).mul(0.5).add(petals ? 0.12 : 0.05)).mul(char.oneMinus()).add(vec3(1.7, 0.3, 0.02).mul(smoothstep(0.02, 0.2, char)).mul(smoothstep(0.85, 0.45, char)).mul(smoothstep(0.45, 0.8, s.r)).mul(id))
  return m
}

type Blob = { x: number; y: number; z: number; r: number }
/** colours are neutral (0.55..1.2); the instance colour gives the hue */
function crown(r: Rng, blobs: Blob[], size: number, density: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], card: number[] = [], index: number[] = []
  let y0 = 1e9, y1 = -1e9, cx = 0, cy = 0, cz = 0, vol = 0
  for (const b of blobs) { y0 = Math.min(y0, b.y - b.r); y1 = Math.max(y1, b.y + b.r); const v = b.r ** 3; cx += b.x * v; cy += b.y * v; cz += b.z * v; vol += v }
  cx /= vol; cy /= vol; cz /= vol
  const push = (px: number, py: number, pz: number, nx: number, ny: number, nz_: number, k: number, u: readonly number[]): void => {
    pos.push(px, py, pz); nor.push(nx, ny, nz_); col.push(k * (0.93 + 0.1 * k), k, k * (1.1 - 0.15 * k)); card.push(...u)
  }
  const shade = (x: number, y: number, z: number, ny: number): number => {
    const h = (y - y0) / (y1 - y0)
    return 0.42 + 0.5 * sstep(0, 0.85, h) + 0.2 * Math.max(0, ny) + 0.0 * (x + z)
  }
  for (const b of blobs) {
    const n = Math.round(b.r * b.r * density)
    for (let i = 0; i < n; i++) {
      const fy = 1 - (2 * (i + 0.5)) / n
      if (fy < -0.72) continue
      const a = i * 2.39996 + r() * 0.5, q = Math.sqrt(1 - fy * fy)
      const nx = Math.cos(a) * q, nz_ = Math.sin(a) * q, rr = b.r * (0.84 + r() * 0.24)
      const x = b.x + nx * rr, y = b.y + fy * rr, z = b.z + nz_ * rr
      if (blobs.some(o => o !== b && Math.hypot(x - o.x, y - o.y, z - o.z) < o.r * 0.78)) continue
      let gx = x - cx, gy = y - cy, gz = z - cz
      const gl = Math.hypot(gx, gy, gz) || 1
      gx = nx * 0.72 + (gx / gl) * 0.5; gy = fy * 0.72 + (gy / gl) * 0.5 + 0.1; gz = nz_ * 0.72 + (gz / gl) * 0.5
      const l = Math.hypot(gx, gy, gz), s = size * (0.8 + r() * 0.45), roll = r() * 6.283, c = Math.cos(roll) * s, d = Math.sin(roll) * s
      const k = shade(x, y, z, fy) * (0.88 + r() * 0.22), base = pos.length / 3
      for (const [ux, uy] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
        const ox = ux - 0.5, oy = uy - 0.5
        push(x, y, z, gx / l, gy / l, gz / l, k, [ox * c - oy * d, ox * d + oy * c, ux, uy])
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
    // dark core, so the sky does not shine through
    const g = new THREE.IcosahedronGeometry(b.r * 0.8, 1).getAttribute('position')
    const base = pos.length / 3
    for (let i = 0; i < g.count; i++) {
      const x = g.getX(i), y = g.getY(i), z = g.getZ(i), l = Math.hypot(x, y, z)
      push(b.x + x, b.y + y, b.z + z, x / l, y / l, z / l, shade(b.x + x, b.y + y, b.z + z, y / l) * 0.62, [0, 0, 0.5, 0.5])
      index.push(base + i)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('card', new THREE.Float32BufferAttribute(card, 4))
  g.setIndex(index)
  return g
}

const BARK = rgb(0x6b4630), BARK_D = rgb(0x3f2a26), BARK_L = rgb(0x8d6444)
const mixP = (a: P3, b: P3, t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
function barkMaterial(): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial({ vertexColors: true })
  const p: N = positionWorld
  const n = nz(vec2(p.x.mul(0.33).add(p.z.mul(0.27)), p.y.mul(0.06))), b = nz(vec2(p.x.add(p.z).mul(0.09), p.y.mul(0.05)))
  const st: N = attribute('iState', 'vec4'), lean: N = attribute('iPush', 'vec2'), up: N = attribute('position', 'vec3').y
  const k = smoothstep(0, 5, up)
  m.positionNode = felled(positionLocal as N).add(vec3(lean.x, 0, lean.y).mul(k.mul(k)).mul(step((attribute('iFell', 'vec4') as N).w, 1e-4)))
  const char: N = varying(st.y), ice: N = varying(st.z)
  const c = vec3(mix(float(0.55), float(1.35), smoothstep(0.32, 0.6, n.g))).mul(mix(vec3(0.85, 0.9, 1.05), vec3(1.15, 1.02, 0.85), b.r))
  m.colorNode = mix(mix(c, vec3(0.16, 0.14, 0.15), char.mul(smoothstep(0.35, 0.6, n.g.add(char.mul(0.3))))), vec3(1.9, 2.6, 3.2), ice.mul(smoothstep(0.45, 0.65, b.g)).mul(0.6))
  return m
}

/** trunk that leans, with flared roots and a branch into each blob */
function trunk(r: Rng, h: number, rad: number, blobs: Blob[], roots: number, twist = 0.5): THREE.BufferGeometry {
  const m = new Mesher()
  const bend: P3 = [(r() - 0.5) * twist, 0, (r() - 0.5) * twist]
  const at = (t: number): P3 => [bend[0] * Math.sin(t * 2.6) * h * 0.25, t * h, bend[2] * Math.sin(t * 2.2 + 0.4) * h * 0.25]
  const n = 9, pts: P3[] = [], rs: number[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    pts.push(i === 0 ? [at(0)[0], -0.5, at(0)[2]] : at(t))
    rs.push(rad * (1 - 0.5 * t) * (1 + 0.55 * Math.exp(-t * 11)))
  }
  m.tube(pts, rs, 9, t => mixP(BARK_D, BARK, sstep(0, 0.25, t)), 0.22, r)
  for (const b of blobs) {
    const s = at(0.62 + r() * 0.3), e: P3 = [b.x * 0.9, Math.max(b.y - b.r * 0.15, s[1] + 0.2), b.z * 0.9]
    const mid: P3 = [s[0] + (e[0] - s[0]) * 0.55, s[1] + (e[1] - s[1]) * 0.35, s[2] + (e[2] - s[2]) * 0.55]
    m.tube([s, mid, e], [rad * 0.42, rad * 0.3, rad * 0.12], 6, t => mixP(BARK, BARK_L, t * 0.6), 0.15, r)
  }
  for (let i = 0; i < roots; i++) {
    const a = (i / roots) * 6.283 + r() * 0.5, L = rad * (2.2 + r() * 2.2), c = Math.cos(a), s = Math.sin(a), k = (r() - 0.5) * 0.9
    const q = (d: number, y: number): P3 => [c * d - s * k * d * d * 0.12, y, s * d + c * k * d * d * 0.12]
    m.tube([q(rad * 0.5, rad * 1.7), q(rad * 1.05, rad * 0.62), q(L * 0.62, rad * 0.24), q(L, -0.25)], [rad * 0.42, rad * 0.36, rad * 0.22, rad * 0.1], 6, t => mixP(BARK, BARK_D, t), 0.2, r)
  }
  return m.geometry()
}

/** fir: tiers of drooping boughs, each a folded blade with a light tip */
function pine(r: Rng): THREE.BufferGeometry {
  const m = new Mesher()
  m.tube([[0, -0.5, 0], [0, 2, 0], [0, 7.4, 0]], [0.26, 0.2, 0.05], 7, t => mixP(BARK_D, BARK, t))
  const deep = rgb(0x14402c), tip = rgb(0x4c8a3c), top = rgb(0x6fa445)
  const T = 14
  for (let k = 0; k < T; k++) {
    const t = k / (T - 1), y = 1.2 + t * 6.2, R = 2.1 * (1 - t) ** 0.85 + 0.16, n = Math.round(19 - t * 11)
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) / n) * 6.283 + (r() - 0.5) * 0.25, L = R * (0.82 + r() * 0.36), c = Math.cos(a), s = Math.sin(a)
      const w = (L * 1.9) / n + 0.1, dr = L * (0.34 + r() * 0.12)
      const p = (d: number, side: number, yy: number): P3 => [c * d - s * side, y + yy, s * d + c * side]
      const root = p(0.02, 0, 0.42), ridge = p(L * 0.55, 0, 0.12 - dr * 0.3), end = p(L, 0, -dr), lf = p(L * 0.62, w, -dr * 0.62 - 0.1), rt = p(L * 0.62, -w, -dr * 0.62 - 0.1)
      const e = mixP(tip, top, t * 0.7 + r() * 0.3), dk = mixP(deep, tip, t * 0.25)
      const up = (d: number): P3 => { const q = Math.hypot(c * d, 1, s * d); return [(c * d) / q, 1 / q, (s * d) / q] }
      const nn = [up(0.5), up(0.9), up(1.4)] as const
      m.tri(root, lf, ridge, dk, e, mixP(dk, e, 0.45), nn)
      m.tri(root, ridge, rt, dk, mixP(dk, e, 0.45), e, nn)
      m.tri(ridge, lf, end, mixP(dk, e, 0.45), e, e, nn)
      m.tri(ridge, end, rt, mixP(dk, e, 0.45), e, e, nn)
    }
  }
  return m.geometry()
}

function fern(r: Rng): THREE.BufferGeometry {
  const m = new Mesher(), a = rgb(0x3a7a2c), b = rgb(0xa6d455)
  for (let i = 0; i < 9; i++) {
    const th = (i / 9) * 6.283 + r() * 0.4, L = 0.6 + r() * 0.35, c = Math.cos(th), s = Math.sin(th), H = 0.42 + r() * 0.25
    const p = (t: number, w: number): P3 => [c * L * t - s * w, H * Math.sin(t * 2.5) + 0.03 - (w ? 0.03 : 0), s * L * t + c * w]
    for (let k = 0; k < 6; k++) {
      const t0 = 0.12 + k * 0.145, t1 = t0 + 0.16, w = 0.17 * Math.sin((k + 1.2) * 0.42), n: P3 = [c * 0.3, 0.95, s * 0.3]
      for (const q of [1, -1]) m.tri(p(t0, 0), p(t1, 0), p(t0 + 0.13, w * q), mixP(a, b, t0 * 0.7), mixP(a, b, t1 * 0.8), b, [n, n, n])
    }
  }
  return m.geometry()
}
function reeds(r: Rng): THREE.BufferGeometry {
  const m = new Mesher(), a = rgb(0x2c5a2a), b = rgb(0x9db553), n: P3 = [0, 1, 0]
  for (let i = 0; i < 15; i++) {
    const th = r() * 6.283, d = Math.sqrt(r()) * 0.5, x = Math.cos(th) * d, z = Math.sin(th) * d, h = 0.9 + r() * 0.8, f = r() * 6.283, w = 0.03, lx = Math.cos(f) * 0.35 * r(), lz = Math.sin(f) * 0.35 * r()
    const s: P3 = [Math.cos(f + 1.6) * w, 0, Math.sin(f + 1.6) * w]
    m.tri([x - s[0], -0.3, z - s[2]], [x + s[0], -0.3, z + s[2]], [x + lx * 0.4 + s[0], h * 0.6, z + lz * 0.4 + s[2]], a, a, mixP(a, b, 0.6), [n, n, n])
    m.tri([x - s[0], -0.3, z - s[2]], [x + lx * 0.4 + s[0], h * 0.6, z + lz * 0.4 + s[2]], [x + lx, h, z + lz], a, mixP(a, b, 0.6), b, [n, n, n])
    if (i % 4 === 0) m.tube([[x, 0, z], [x, h + 0.12, z], [x, h + 0.13, z], [x, h + 0.4, z], [x, h + 0.41, z]], [0.012, 0.012, 0.045, 0.045, 0.005], 6, t => (t > 0.3 ? rgb(0x6a3d1f) : a))
  }
  return m.geometry()
}
function lily(r: Rng, bloom: boolean): THREE.BufferGeometry {
  const m = new Mesher(), a = rgb(0x3f8a3a), b = rgb(0x7dbb4a), n: P3 = [0, 1, 0]
  const pad = (x: number, z: number, R: number, rot: number): void => {
    for (let i = 0; i < 13; i++) {
      const p = rot + 0.25 + (i / 13) * 5.78, q = rot + 0.25 + ((i + 1) / 13) * 5.78
      m.tri([x, 0.02, z], [x + Math.cos(q) * R, 0.045, z + Math.sin(q) * R], [x + Math.cos(p) * R, 0.045, z + Math.sin(p) * R], a, b, b, [n, n, n])
    }
  }
  pad(0, 0, 0.42, r() * 6); pad(0.62, 0.25, 0.3, r() * 6); pad(-0.35, 0.6, 0.25, r() * 6)
  if (bloom) for (const [k, R, h] of [[7, 0.24, 0.1], [6, 0.16, 0.19]] as const) for (let i = 0; i < k; i++) {
    const t = (i / k) * 6.283 + R * 9, c = Math.cos(t), s = Math.sin(t), w = 0.075, l = rgb(0xffd3e4), d = rgb(0xf27aae)
    const tip: P3 = [0.05 + c * R, 0.05 + h, s * R], l1: P3 = [0.05 + c * R * 0.55 - s * w, 0.05 + h * 0.4, s * R * 0.55 + c * w], r1: P3 = [0.05 + c * R * 0.55 + s * w, 0.05 + h * 0.4, s * R * 0.55 - c * w]
    m.tri([0.05, 0.05, 0], l1, tip, l, l, d, [n, n, n]); m.tri([0.05, 0.05, 0], tip, r1, l, d, l, [n, n, n])
  }
  return m.geometry()
}
/** small plants: vertex colour, sway by height */
function plantMaterial(sway: number, tree = false): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const p: N = positionLocal, h: N = attribute('position', 'vec3')
  const s = sin(clock.mul(1.5).add(p.x.mul(0.7)).add(p.z.mul(0.9))).mul(h.y.max(0)).mul(sway)
  let f: N, off: N
  if (tree) {
    const st: N = attribute('iState', 'vec4'), lean: N = attribute('iPush', 'vec2'), k = smoothstep(0, 7, h.y)
    f = vec3(smoothstep(0, 0.5, st.y), st.z, 0)
    off = felled(p).sub(p).add(vec3(lean.x, 0, lean.y).mul(k.mul(k).mul(1.6)).mul(step((attribute('iFell', 'vec4') as N).w, 1e-4)))
  } else {
    const g = marksV(p.xz), q = pushV(p.xz)
    f = vec3(smoothstep(0.05, 0.4, g.x), smoothstep(0.08, 0.5, g.y), smoothstep(0.1, 0.5, g.z))
    off = vec3(q.x, q.length().mul(-0.4), q.y).mul(h.y.clamp(0, 1.2).mul(0.8))
    off = off.add(vec3(0, h.y.mul(f.x).mul(-0.6), 0))
  }
  m.positionNode = p.add(vec3(WIND[0], 0, WIND[1]).mul(s).mul(f.y.oneMinus())).add(off)
  const vf: N = varying(f)
  const c = vec3(mix(float(0.8), float(1.2), nz(positionWorld.xz.mul(0.21)).g)).mul(mix(vec3(1), vec3(0.07, 0.05, 0.05), vf.x)).mul(mix(float(1), float(0.6), vf.z))
  m.colorNode = c
  m.emissiveNode = vec3(0.2, 0.36, 0.46).mul(vf.y).mul(smoothstep(0.35, 0.7, nz(positionWorld.xz.mul(0.31).add(positionWorld.y.mul(0.2))).g).mul(0.8).add(0.25))
  void abs; void varying
  return m
}

export type Spot = { x: number; y: number; z: number; s: number; yaw: number; tint?: THREE.Color; pink?: boolean }
export type Planting = { trees: Spot[]; pines: Spot[]; bushes: Spot[]; ferns: Spot[]; reeds: Spot[]; lilies: Spot[]; giant: { x: number; y: number; z: number } }

/** A tree or bush that can shake, burn and freeze. The Reactor moves it; push() copies the state to the GPU. */
export type Plant = {
  x: number; y: number; z: number
  /** crown: height of the middle, radius */
  h: number; r: number
  pine: boolean; bush: boolean; pink: boolean
  tint: [number, number, number]
  blobs: Blob[]; s: number; yaw: number
  /** bare, charred, frost, rustle */
  state: [number, number, number, number]
  lean: [number, number]
  /** 0: it stands. More: the trunk is broken and has turned so far, in radians, the way of `lean` */
  tip: number
  push(): void
}

export function buildPlants(atm: Atmosphere, plan: Planting): { group: THREE.Group; plants: Plant[] } {
  const group = new THREE.Group()
  const plants: Plant[] = []
  /** give a mesh its state per instance. Two meshes (crown and trunk) can share one plant. */
  const live = (m: THREE.InstancedMesh): THREE.InstancedMesh => {
    const n = Math.max(1, m.count)
    for (const [k, w] of [['iState', 4], ['iPush', 2], ['iFell', 4]] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w)
      a.setUsage(THREE.DynamicDrawUsage)
      m.geometry.setAttribute(k, a)
    }
    return m
  }
  const alive = (spots: { x: number; y: number; z: number; s: number; yaw: number; tint?: THREE.Color; pink?: boolean }[], blobs: Blob[], meshes: { m: THREE.InstancedMesh; at: number[] }[], o: { pine?: boolean; bush?: boolean }): void => spots.forEach((p, i) => {
    let h = 0, R = 0
    for (const b of blobs) { h += b.y / blobs.length; R = Math.max(R, Math.hypot(b.x, b.z) + b.r) }
    const t = p.tint ?? new THREE.Color(0x4c8a3c), state: Plant['state'] = [0, 0, 0, 0], lean: Plant['lean'] = [0, 0]
    const plant: Plant = {
      x: p.x, y: p.y, z: p.z, h: h * p.s, r: R * p.s, pine: !!o.pine, bush: !!o.bush, pink: !!p.pink, tint: [t.r, t.g, t.b], blobs, s: p.s, yaw: p.yaw, state, lean, tip: 0,
      push() {
        for (const q of meshes) {
          const k = q.at[i]!
          if (k < 0) continue
          const a = q.m.geometry.getAttribute('iState') as THREE.InstancedBufferAttribute, b = q.m.geometry.getAttribute('iPush') as THREE.InstancedBufferAttribute
          a.setXYZW(k, state[0], state[1], state[2], state[3])
          b.setXY(k, lean[0], lean[1])
          const c = q.m.geometry.getAttribute('iFell') as THREE.InstancedBufferAttribute
          c.setXYZW(k, p.x, p.y + 0.25, p.z, plant.tip)
          a.needsUpdate = b.needsUpdate = c.needsUpdate = true
        }
      },
    }
    plants.push(plant)
  })
  const leaf = leafMaterial(atm, false), petal = leafMaterial(atm, true), bark = barkMaterial()
  const add = (o: THREE.Object3D): void => void group.add(o)
  // cards that face the light would draw hard shadow lines on each other: the blob normals and baked shade do that job
  const soft = (m: THREE.InstancedMesh): THREE.InstancedMesh => { m.receiveShadow = false; return m }
  const list = (s: Spot[], sink = 0): { m: THREE.Matrix4; c?: THREE.Color }[] => s.map(p => ({ m: place(p.x, p.y - sink, p.z, p.yaw, p.s), c: p.tint }))
  const shapes: { h: number; rad: number; blobs: Blob[] }[] = [
    { h: 4.2, rad: 0.3, blobs: [{ x: 0, y: 5.5, z: 0, r: 1.9 }, { x: 1.5, y: 4.7, z: 0.5, r: 1.45 }, { x: -1.35, y: 4.8, z: 0.7, r: 1.5 }, { x: 0.1, y: 4.6, z: -1.5, r: 1.4 }, { x: -0.2, y: 6.6, z: 0.2, r: 1.25 }] },
    { h: 4.9, rad: 0.36, blobs: [{ x: 0.5, y: 6.4, z: 0.2, r: 2.05 }, { x: 2.3, y: 5.2, z: -0.4, r: 1.5 }, { x: -1.6, y: 5.5, z: -0.6, r: 1.75 }, { x: -0.2, y: 5.2, z: 1.9, r: 1.5 }, { x: -2.7, y: 4.4, z: 0.7, r: 1.05 }, { x: 0.6, y: 7.7, z: -0.2, r: 1.2 }] },
    { h: 3.6, rad: 0.24, blobs: [{ x: 0, y: 4.6, z: 0, r: 1.6 }, { x: 0.8, y: 5.8, z: 0.3, r: 1.25 }, { x: -1.0, y: 4.0, z: 0.5, r: 1.15 }, { x: 0.7, y: 3.9, z: -0.9, r: 1.1 }] },
  ]
  shapes.forEach((s, k) => {
    const r = rng(300 + k), all = plan.trees.filter((_, i) => i % 3 === k)
    const c = crown(r, s.blobs, 1.12, 17)
    const green = all.filter(t => !t.pink), pink = all.filter(t => t.pink)
    const set: { m: THREE.InstancedMesh; at: number[] }[] = []
    if (green.length) set.push({ m: live(soft(instances(c, leaf, list(green), true))), at: all.map(t => green.indexOf(t)) })
    if (pink.length) set.push({ m: live(soft(instances(crown(rng(330 + k), s.blobs, 0.98, 20), petal, list(pink), true))), at: all.map(t => pink.indexOf(t)) })
    set.push({ m: live(instances(trunk(r, s.h, s.rad, s.blobs, 5), bark, list(all).map(l => ({ m: l.m })), true)), at: all.map((_, i) => i) })
    for (const q of set) add(q.m)
    alive(all, s.blobs, set, {})
  })
  // the landmark: an old blossom tree with a wide crown
  {
    const r = rng(71), g = plan.giant, blobs: Blob[] = [{ x: 0, y: 11.6, z: 0, r: 3.7 }]
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.3, q = 4.6 + r() * 1.4; blobs.push({ x: Math.cos(a) * q, y: 8.9 + r() * 1.9, z: Math.sin(a) * q, r: 2.35 + r() * 0.8 }) }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 1, q = 2.6; blobs.push({ x: Math.cos(a) * q, y: 13 + r(), z: Math.sin(a) * q, r: 2.2 }) }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 2.2, q = 7.6; blobs.push({ x: Math.cos(a) * q, y: 7.8 + r(), z: Math.sin(a) * q, r: 1.5 }) }
    const m = [{ m: place(g.x, g.y, g.z, 0.6, 1), c: new THREE.Color(0xf4a3c4) }]
    const top = live(soft(instances(crown(r, blobs, 1.3, 15), petal, m, true))), foot = live(instances(trunk(r, 8.6, 1.15, blobs, 9, 0.9), bark, [{ m: m[0]!.m }], true))
    add(top); add(foot)
    alive([{ ...g, s: 1, yaw: 0.6, tint: m[0]!.c, pink: true }], blobs, [{ m: top, at: [0] }, { m: foot, at: [0] }], {})
  }
  const firs = live(instances(pine(rng(12)), plantMaterial(0.012, true), list(plan.pines), true))
  add(firs)
  alive(plan.pines, [{ x: 0, y: 2.4, z: 0, r: 1.7 }, { x: 0, y: 4.6, z: 0, r: 1.1 }], [{ m: firs, at: plan.pines.map((_, i) => i) }], { pine: true })
  const bush = [{ x: 0, y: 0.45, z: 0, r: 0.75 }, { x: 0.75, y: 0.3, z: 0.2, r: 0.55 }, { x: -0.6, y: 0.32, z: 0.35, r: 0.55 }]
  if (plan.bushes.length) {
    const m = live(soft(instances(crown(rng(41), bush, 0.66, 40), leaf, list(plan.bushes), true)))
    add(m)
    alive(plan.bushes, bush, [{ m, at: plan.bushes.map((_, i) => i) }], { bush: true })
  }
  const small = plantMaterial(0.09)
  add(instances(fern(rng(42)), small, list(plan.ferns), false))
  add(instances(reeds(rng(43)), small, list(plan.reeds), false))
  add(instances(lily(rng(44), false), small, list(plan.lilies.filter((_, i) => i % 2 === 0)), false))
  add(instances(lily(rng(45), true), small, list(plan.lilies.filter((_, i) => i % 2 === 1)), false))
  group.name = 'plants' // see.ts
  return { group, plants }
}
