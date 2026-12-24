// ARENA, the south island: an old round duelling ring. Broken arcade, carved floor, a sword as tall as a house, fires, banners,
// a gong, and two stone guardians that stand in the sky behind the south wall. Reads the sim, never writes.
import * as THREE from 'three/webgpu'
import { ARENA, isleEdge, RING } from '../../data/maps/isles'
import { heightAt, pathDist } from '../../data/maps/sky-temple-layout'
import { Boom } from './arch-boom'
import { buildBanners, type Banner } from './arch-cloth'
import { Batch, reseed, type P3 } from './arch-kit'
import { archMaterial, L } from './arch-tex'
import type { Scenery, WorldCtx } from './index'
import { Breaks, glows, type Glow } from './isle-kit'
import { bake, boomMesh, boxesOf, fires, isleCentre, isleStone, join, nearOnly, Prisms, ring, skin, skinMaterial, sparks, type Fire, type Spark } from './isle-rock'
import { clamp, type N, rng, sstep } from './nature-common'
import { float, mix, smoothstep, texture, vec2, vec3 } from './nature-tsl'
import { field } from './react-field'

const STONE = 0xb8a88f, DARK = 0x8d7f72, LIGHT = 0xd8c9ad, GOLD = 0xc98f3a, BRONZE = 0x9a6a34

/** The floor, seen from above. R: gold inlay. G: grooves and joints. B: tone of the slab. Own design: a sun of blades in four seals. */
function floorTexture(): THREE.CanvasTexture {
  const S = 1024, c = document.createElement('canvas'), r = rng(88)
  c.width = c.height = S
  const g = c.getContext('2d')!, M = S / 2 / (RING.r + 0.9) // pixels per metre
  g.fillStyle = 'rgb(0,0,128)'
  g.fillRect(0, 0, S, S)
  g.translate(S / 2, S / 2)
  g.lineJoin = g.lineCap = 'round'
  const arc = (r0: number, r1: number, a0: number, a1: number): void => { g.beginPath(); g.arc(0, 0, r1 * M, a0, a1); g.arc(0, 0, r0 * M, a1, a0, true); g.closePath() }
  // slabs in rings
  const rows = [0.9, 2.3, 3.6, 4.9, 6.2, 7.5, 8.7, 9.7, 10.6, 11.6]
  for (let i = 0; i + 1 < rows.length; i++) {
    const a = rows[i]!, b = rows[i + 1]!, n = Math.round(((a + b) * Math.PI) / 1.75), t = r()
    for (let k = 0; k < n; k++) {
      arc(a, b, ((k + t) / n) * 6.2832, ((k + 1 + t) / n) * 6.2832)
      g.fillStyle = `rgb(0,0,${70 + ((r() * 130) | 0)})`
      g.fill()
      g.strokeStyle = 'rgb(0,235,60)'
      g.lineWidth = 0.055 * M
      g.stroke()
    }
  }
  const gold = 'rgb(255,0,150)', dig = 'rgb(0,255,90)'
  const line = (w: number, col: string): void => { g.strokeStyle = col; g.lineWidth = w * M; g.stroke() }
  // three gold rings with a running key pattern between two of them
  for (const [q, w] of [[9.7, 0.1], [8.7, 0.1], [4.9, 0.12], [2.3, 0.09]] as const) { g.beginPath(); g.arc(0, 0, q * M, 0, 7); line(w + 0.09, dig); line(w, gold) }
  for (let k = 0; k < 40; k++) {
    const at = (u: number, v: number): [number, number] => { const a = ((k + u) / 40) * 6.2832, q = (8.88 + v * 0.64) * M; return [Math.cos(a) * q, Math.sin(a) * q] }
    g.beginPath()
    ;([[0.05, 0], [0.05, 1], [0.8, 1], [0.8, 0.3], [0.42, 0.3], [0.42, 0.62]] as const).forEach(([u, v], i) => (i ? g.lineTo(...at(u, v)) : g.moveTo(...at(u, v))))
    line(0.13, dig)
    line(0.07, gold)
  }
  // sixteen blades from the middle, long and short
  for (let k = 0; k < 16; k++) {
    g.save()
    g.rotate((k / 16) * 6.2832)
    const long = k % 2 === 0, e = long ? 8.35 : 4.55, w = long ? 0.42 : 0.2
    const blade = (o: number): void => { g.beginPath(); g.moveTo(2.55 * M, 0); g.lineTo((2.55 + (e - 2.55) * 0.2) * M, (w + o) * M); g.lineTo((e + o * 2) * M, 0); g.lineTo((2.55 + (e - 2.55) * 0.2) * M, -(w + o) * M); g.closePath() }
    blade(0.05); g.fillStyle = dig; g.fill()
    blade(0); g.fillStyle = long ? 'rgb(0,0,225)' : gold; g.fill()
    if (long) { g.beginPath(); g.moveTo(2.8 * M, 0); g.lineTo((e - 0.3) * M, 0); line(0.05, gold); blade(-0.06); line(0.045, gold) }
    g.restore()
  }
  // four seals between the long blades: fire, water, stone, wind
  for (let q = 0; q < 4; q++) {
    g.save()
    g.rotate((q * Math.PI) / 2 + Math.PI / 8)
    g.translate(6.9 * M, 0)
    g.rotate(Math.PI / 2)
    g.beginPath(); g.arc(0, 0, 1.02 * M, 0, 7); g.fillStyle = 'rgb(0,0,45)'; g.fill(); line(0.17, dig); line(0.1, gold)
    const k = 0.62 * M
    g.beginPath()
    if (q === 0) { g.moveTo(0, -k * 1.1); g.bezierCurveTo(k * 1.2, 0, k * 0.8, k, 0, k); g.bezierCurveTo(-k * 0.9, k, -k, 0, -k * 0.2, -k * 0.2); g.closePath(); g.fillStyle = gold; g.fill() }
    else if (q === 1) { for (const o of [-0.45, 0.1, 0.65]) { g.moveTo(-k, k * o); g.bezierCurveTo(-k * 0.4, k * (o - 0.75), k * 0.3, k * (o + 0.75), k, k * o) } line(0.12, gold) }
    else if (q === 2) { g.moveTo(-k, k * 0.75); g.lineTo(-k * 0.3, -k * 0.8); g.lineTo(k * 0.2, k * 0.05); g.lineTo(k * 0.5, -k * 0.35); g.lineTo(k, k * 0.75); g.closePath(); g.fillStyle = gold; g.fill() }
    else { for (let i = 0; i <= 44; i++) { const a = i * 0.21, d = k * (1.1 - i * 0.022); g.lineTo(Math.cos(a) * d, Math.sin(a) * d) } line(0.12, gold) }
    g.restore()
  }
  g.beginPath(); g.arc(0, 0, 0.88 * M, 0, 7); g.fillStyle = 'rgb(0,0,40)'; g.fill(); line(0.16, dig); line(0.1, gold)
  g.beginPath(); for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.2832, d = (k % 2 ? 0.26 : 0.7) * M; g.lineTo(Math.cos(a) * d, Math.sin(a) * d) } g.closePath(); g.fillStyle = gold; g.fill()
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 8
  return t
}

export function buildArena(ctx: WorldCtx): Scenery {
  const group = new THREE.Group(), centre = isleCentre('arena'), br = new Breaks(ctx.world), r = rng(1212), k = { high: 1, medium: 0.7, low: 0.35 }[ctx.tier]
  group.name = 'arena'
  reseed(77)
  const { x: X, z: Z, y: Y } = ARENA, y0 = Y + 0.9
  const p = new Prisms(), b = new Batch(), flame: Fire[] = [], halo: Glow[] = [], spark: Spark[] = [], banners: Banner[] = []

  // ------------------------------------------------ carved floor
  const tex = floorTexture()
  const ground = skin('arena', skinMaterial(vec3(0.2, 0.13, 0.085), 0.12, ({ w, mid, fine, big }) => {
    const q = w.xz.sub(vec2(X, Z)), t: N = texture(tex, q.div((RING.r + 0.9) * 2).add(0.5)), rr = q.length()
    const wear = smoothstep(0.35, 0.75, mid.r.mul(0.6).add(fine.g.mul(0.45)))
    let c: N = mix(vec3(0.25, 0.215, 0.19), vec3(0.52, 0.435, 0.33), t.b)
    c = c.mul(mix(float(0.8), float(1.12), mid.g)).mul(mix(float(0.92), float(1.06), fine.r)).mul(mix(float(0.86), float(1.08), big.r))
    // trodden pale in the middle, damp and mossy at the wall
    c = mix(c, c.mul(vec3(1.16, 1.12, 1.05)), smoothstep(7, 1, rr).mul(0.7))
    c = mix(c, vec3(0.72, 0.43, 0.13).mul(mix(float(0.7), float(1.25), fine.g)), t.r.mul(float(1).sub(wear.mul(0.45))))
    c = mix(c, vec3(0.085, 0.07, 0.065), t.g.mul(0.85))
    const moss = smoothstep(0.5, 0.72, mid.g.mul(0.6).add(t.g.mul(0.22)).add(smoothstep(5.5, 10.8, rr).mul(0.34)))
    c = mix(c, vec3(0.13, 0.2, 0.05).mul(fine.g.add(0.6)), moss.mul(0.75))
    return { c, glow: vec3(0.5, 0.24, 0.05).mul(t.r).mul(0.16), n: vec3(t.g.sub(0.5).mul(0.05).add(fine.g.sub(0.5).mul(0.12)), 0, fine.r.sub(0.5).mul(0.12)) }
  }), () => [0, 0, 0, 0], (x, z) => Math.hypot(x - X, z - Z) < RING.r + 0.55)
  group.add(ground.mesh)

  // ------------------------------------------------ helpers: a cut stone with chipped corners, and a wedge from an outline
  const stone = (cx: number, y: number, cz: number, hx: number, h: number, hz: number, col = STONE, slope: [number, number] = [0, 0], tone = 1): void => {
    p.paint(col, L.STONE, tone * (0.84 + r() * 0.3))
    const ch = Math.min(0.13, hx * 0.3, hz * 0.3), q = (g: number, yy: number, t: [number, number] = [0, 0]): P3[] => ([[1, 1, 0], [1, 1, 1], [-1, 1, 1], [-1, 1, 0], [-1, -1, 0], [-1, -1, 1], [1, -1, 1], [1, -1, 0]] as const).map(([a, c, along]) => {
      const x = a * (hx * g - (along ? ch : 0)), z = c * (hz * g - (along ? 0 : ch))
      return [cx + x, yy + x * t[0] + z * t[1], cz + z] as P3
    })
    p.loft([q(0.95, y), q(1, y + 0.05), q(1, y + h - 0.05, slope), q(0.95, y + h, slope)], i => [0.62, 1, 1, 1.18][i]!)
  }
  const wedge = (pts: [number, number][], z: number, d: number, col: number, tone: number): void => {
    p.paint(col, L.STONE, tone)
    p.loft([pts.map(q => [q[0], q[1], z - d] as P3), pts.map(q => [q[0], q[1], z + d] as P3)])
  }
  const bowl = (x: number, y: number, z: number, s: number, group2: number): void => {
    b.at(x, y, z).noAO().paint(BRONZE, L.GOLD).lathe(0, 0, [[0.1 * s, 0], [0.28 * s, 0.03], [0.16 * s, 0.14 * s], [0.4 * s, 0.3 * s], [0.62 * s, 0.56 * s], [0.66 * s, 0.68 * s], [0.56 * s, 0.68 * s], [0.4 * s, 0.5 * s], [0, 0.46 * s]], 14)
    b.paint(0xff6a18, L.GLOW, 0).bright(1.5).lathe(0, 0, [[0.5 * s, 0.57 * s], [0.3 * s, 0.64 * s], [0, 0.68 * s]], 9)
    for (let q = 0; q < 2; q++) flame.push({ x: x + (q - 0.5) * 0.16 * s, y: y + 0.5 * s, z: z + (q - 0.5) * 0.1 * s, w: (1.15 - q * 0.35) * s, h: (1.75 - q * 0.6) * s, group: group2 })
    halo.push({ x, y: y + 1.0 * s, z, s: 4.6 * s, k: 0, hue: 0.45, power: 0.34, group: group2 })
    spark.push({ x, y: y + 0.8 * s, z, n: Math.round(9 * k), spread: 0.3 * s, rise: 2.4 * s, size: 0.055 })
  }

  // ------------------------------------------------ arcade
  const piers = boxesOf(ctx, 'arena', 'pier')
  piers.forEach(({ i, o, b: q }, n) => {
    const { c, half: h } = o, foot = c.y - h.y, top = c.y + h.y, tall = q.k === 0, own = br.group([{ box: i }])
    p.at(c.x, foot, c.z, q.yaw ?? 0)
    stone(0, 0, 0, h.x + 0.2, 0.62, h.z + 0.16, DARK)
    stone(0, 0.62, 0, h.x + 0.1, 0.26, h.z + 0.08, LIGHT)
    const H = top - foot, end = tall ? H - 0.86 : H, rows = Math.max(1, Math.round((end - 0.88) / 0.74)), rh = (end - 0.88) / rows
    for (let j = 0; j < rows; j++) {
      const y = 0.88 + j * rh, last = !tall && j === rows - 1, sl: [number, number] = last ? [(r() - 0.5) * 0.5, (r() - 0.5) * 0.4] : [0, 0]
      // two stones in every other row
      if (j % 2 && !last) { const u = (r() - 0.5) * 0.3; stone((u - h.x) / 2, y, 0, (u + h.x) / 2 - 0.006, rh, h.z - 0.03 * r()); stone((u + h.x) / 2, y, 0, (h.x - u) / 2 - 0.006, rh, h.z - 0.03 * r()) }
      else stone(0, y, 0, h.x - 0.02 * r(), rh, h.z - 0.02 * r(), STONE, sl)
      // half columns on the inner and the outer face
      if (tall && j > 0) for (const s of [-1, 1]) {
        p.paint(LIGHT, L.STONE, 0.86 + r() * 0.2)
        p.loft([y, y + 0.03, y + rh - 0.03, y + rh].map((yy, m) => Array.from({ length: 8 }, (_, a) => [Math.cos((a / 7) * Math.PI) * 0.31 * (m % 3 ? 1 : 0.95), yy, s * (h.z - 0.03 + Math.sin((a / 7) * Math.PI) * 0.25 * (m % 3 ? 1 : 0.94))] as P3)), a => (a % 3 ? 1 : 0.8))
      }
    }
    if (tall) {
      // capital: steps that grow, with a bronze ring below
      stone(0, end, 0, h.x + 0.05, 0.26, h.z + 0.12, LIGHT)
      stone(0, end + 0.26, 0, h.x + 0.14, 0.28, h.z + 0.24, STONE)
      stone(0, end + 0.54, 0, h.x + 0.05, 0.32, h.z + 0.1, DARK)
      b.at(c.x, foot + end - 0.12, c.z, q.yaw ?? 0).noAO().paint(BRONZE, L.GOLD).box(0, 0, 0, h.x + 0.045, 0.075, h.z + 0.045, 0.03)
      // torch on the inner face
      const a = q.yaw ?? 0, dx = -Math.sin(a), dz = -Math.cos(a)
      if (n % 2 === 0) {
        const tx = c.x + dx * (h.z + 0.62), tz = c.z + dz * (h.z + 0.62), ty = y0 + 3.0
        b.at(c.x + dx * h.z, ty, c.z + dz * h.z, a + Math.PI).paint(BRONZE, L.GOLD).box(0, 0.02, 0.33, 0.05, 0.05, 0.34, 0.02).box(0, -0.25, 0.06, 0.12, 0.42, 0.05, 0.02)
        bowl(tx, ty + 0.05, tz, 0.52, own)
      } else if (H > 9) banners.push({ p: [c.x + dx * (h.z + 0.42), y0 + 9.4, c.z + dz * (h.z + 0.42)], dir: [Math.cos(a), -Math.sin(a)], w: 1.15, h: 4.9, kind: n % 4, loose: 0.22 })
      if (n % 2 && H > 9) b.at(c.x + dx * (h.z + 0.42), y0 + 9.45, c.z + dz * (h.z + 0.42), a).paint(0x4b2f22, L.WOOD).box(0, 0, 0, 0.72, 0.05, 0.05, 0.02).box(0, 0, 0.2, 0.05, 0.04, 0.26, 0.01)
    } else {
      // broken top: loose chips, or a bowl of fire
      if (H < 4.0 && n % 2 === 0) { stone(0, H - 0.02, 0, 0.5, 0.16, 0.5, DARK); bowl(c.x, top + 0.12, c.z, 0.95, own) }
      for (let j = 0; j < 7; j++) {
        const a = r() * 6.28, d = 1.05 + r() * 1.0, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d, s = 0.09 + r() * 0.17, y = heightAt(x, z)
        if (y < -20) continue
        p.at(x, y - 0.06, z, r() * 6, r() * 0.7, r() * 0.7)
        stone(0, 0, 0, s * 1.4, s * 1.5, s)
      }
    }
  })
  let gongAt: { x: number; y: number; z: number; yaw: number; box: number } | null = null
  boxesOf(ctx, 'arena', 'lintel').forEach(({ i, o, b: q }) => {
    const { c, half: h } = o, low = (q.k ?? 0) < 8
    p.at(c.x, c.y, c.z, q.yaw ?? 0)
    // three long stones and a cornice
    const in0 = h.x - 0.1
    for (let j = 0; j < 3; j++) stone(-in0 + (in0 * (2 * j + 1)) / 3, -h.y, 0, in0 / 3 - 0.008, h.y * 2 - 0.24, h.z - 0.05, j === 1 ? LIGHT : STONE)
    for (let j = 0; j < 4; j++) stone(-in0 + (in0 * (2 * j + 1)) / 4, h.y - 0.24, 0, in0 / 4 - 0.006, 0.24, h.z + 0.14 - 0.03 * r(), LIGHT)
    // arch below: nine wedge stones, and the filling above them
    const rx = in0 - 0.62, ry = 1.25, base = -h.y - ry - 0.36, m = 9, th = 0.36
    for (let j = 0; j < m; j++) {
      const a0 = Math.PI - (j / m) * Math.PI + (-0.012), a1 = Math.PI - ((j + 1) / m) * Math.PI + 0.012, f = (a: number, e: number): [number, number] => [Math.cos(a) * (rx + (e ? 0 : -0.3)), base + Math.sin(a) * (ry + (e ? th : 0))]
      const key = j === 4
      wedge([f(a0, 0), f(a1, 0), f(a1, 1), f(a0, 1)], 0, h.z - (key ? 0 : 0.1), key ? GOLD : j % 2 ? LIGHT : STONE, 0.85 + r() * 0.25)
    }
    for (const s of [-1, 1]) for (let j = 0; j < 3; j++) {
      const a0 = (j / 6) * Math.PI, a1 = ((j + 1) / 6) * Math.PI, x0 = Math.cos(a0) * rx, x1 = Math.cos(a1) * rx
      if (x0 - x1 > 0.01) wedge([[s * x0, base + Math.sin(a0) * (ry + th)], [s * x1, base + Math.sin(a1) * (ry + th)], [s * x1, -h.y], [s * x0, -h.y]], 0, h.z - 0.2, DARK, 0.75 + r() * 0.15)
    }
    if (low && !gongAt) gongAt = { x: c.x, y: c.y + base + ry, z: c.z, yaw: q.yaw ?? 0, box: i }
    // long banners in the high arches
    if (!low) { const a = q.yaw ?? 0; banners.push({ p: [c.x, c.y + base + ry - 0.05, c.z], dir: [Math.cos(a), -Math.sin(a)], w: 1.5, h: 2.7, kind: (banners.length * 3) % 4, loose: 0.3 }) }
    // grass and stones on top
    if (r() < 0.8) for (let j = 0; j < 3; j++) stone((r() - 0.5) * 2.6, h.y, (r() - 0.5) * 0.7, 0.12 + r() * 0.22, 0.1 + r() * 0.2, 0.12 + r() * 0.16, DARK)
  })

  // ------------------------------------------------ two steps from the floor to the outer walk
  for (const [d, y, n] of [[11.0, 0.32, 44], [11.55, 0.66, 46]] as const) for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * 6.2832, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d
    if (pathDist(x, z) < 1.2) continue
    p.at(x, Y, z, Math.PI / 2 - a)
    stone(0, y - 0.4, 0, (d * Math.PI) / n - 0.012, 0.4 + (r() - 0.5) * 0.05, 0.31, i % 3 ? STONE : LIGHT, [(r() - 0.5) * 0.03, 0])
  }
  // kerb stones at the rim
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.2832 + r() * 0.05, e = 16 + isleEdge(ARENA, X + Math.cos(a) * 16, Z + Math.sin(a) * 16) - 0.5, x = X + Math.cos(a) * e, z = Z + Math.sin(a) * e
    if (r() < 0.3 || pathDist(x, z) < 2.2) continue
    p.at(x, heightAt(x, z) - 0.35, z, Math.PI / 2 - a, (r() - 0.5) * 0.2)
    stone(0, 0, 0, 0.6 + r() * 0.35, 0.5 + r() * 0.25, 0.34, DARK, [(r() - 0.5) * 0.3, 0])
  }

  // ------------------------------------------------ the giant sword
  const blade = boxesOf(ctx, 'arena', 'blade')[0], hilt = boxesOf(ctx, 'arena', 'hilt')[0]
  if (blade && hilt) {
    const { c, half: h } = blade.o, q = blade.b, n = 9
    p.at(c.x, c.y, c.z, q.yaw ?? 0, q.pitch ?? 0)
    const cut = (t: number, w0: number, w1: number): P3[] => { const y = -h.y + t * h.y * 2, f = 0.42, z = h.z * (0.8 + 0.2 * (1 - t)); return [[h.x * w0, y, 0], [h.x * f, y, z], [0, y, z * 0.62], [-h.x * f, y, z], [-h.x * w1, y, 0], [-h.x * f, y, -z], [0, y, -z * 0.62], [h.x * f, y, -z]] }
    const chip = Array.from({ length: n + 1 }, (_, i) => [i === n ? 1 : r() < 0.3 ? 0.86 : 0.97 + r() * 0.03, i === n ? 1 : r() < 0.3 ? 0.87 : 0.97 + r() * 0.03] as const)
    for (let i = 0; i < n; i++) {
      p.paint(0xb2b8c4, L.STONE, 0.95 + r() * 0.14)
      const m = (i + 0.5) / n
      p.loft([cut(i / n, chip[i]![0], chip[i]![1]), cut(m, 1, 0.985), cut((i + 1) / n, chip[i + 1]![0], chip[i + 1]![1])])
    }
    // letters of light in the groove
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      b.at(c.x, c.y, c.z, q.yaw ?? 0, q.pitch ?? 0).noAO().paint(0xffb648, L.GLOW, 0).bright(2.1)
      const y = -2.6 + i * 1.35, z = s * h.z * 0.62
      b.box(0, y, z, 0.035, 0.38, 0.03, 0.01).box(0.13 * (i % 2 ? 1 : -1), y + 0.14, z, 0.13, 0.03, 0.03, 0.01).box(0.1 * (i % 3 ? 1 : -1), y - 0.18, z, 0.1, 0.03, 0.03, 0.01)
    }
    const H = hilt.o, w = H.half, yaw = hilt.b.yaw ?? 0, pit = hilt.b.pitch ?? 0
    b.at(H.c.x, H.c.y, H.c.z, yaw, pit).noAO()
    b.paint(GOLD, L.GOLD, 0.02).box(0, -w.y + 0.36, 0, 0.62, 0.34, w.z, 0.1)
    for (const s of [-1, 1]) b.tube(Array.from({ length: 8 }, (_, i) => [s * (0.5 + i * 0.185), -w.y + 0.34 + Math.sin(i * 0.42) * 0.12 - (i > 5 ? 0.12 : 0), 0] as P3), t => 0.25 - t * 0.13, 10)
    b.paint(0x2f8f86, L.GOLD).at(H.c.x, H.c.y, H.c.z, yaw, pit)
    for (const s of [-1, 1]) b.box(0, -w.y + 0.36, s * (w.z + 0.01), 0.2, 0.2, 0.04, 0.03)
    b.paint(0x5d2a22, L.CLOTH).lathe(0, 0, [[0.2, -w.y + 0.66], [0.23, -0.3], [0.2, 0.86]], 12)
    b.paint(0x8a3a2a, L.CLOTH)
    for (let i = 0; i < 9; i++) b.lathe(0, 0, [[0.2, -0.78 + i * 0.18], [0.26, -0.72 + i * 0.18], [0.2, -0.64 + i * 0.18]], 12)
    b.paint(GOLD, L.GOLD).lathe(0, 0, [[0.2, 0.84], [0.32, 0.92], [0.3, 1.02], [0.36, 1.18], [0.3, 1.38], [0.12, 1.5], [0, 1.5]], 14)
    // the ground that it split
    const fx = 3.6 + 0.9 * 0.2, fz = Z + 7.6 - 0.8
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.28, d = 1.0 + r() * 1.5, x = fx + Math.cos(a) * d * 1.25, z = fz + Math.sin(a) * d * 0.8, s = 0.42 * (1.35 - d * 0.42) + r() * 0.12
      p.at(x, heightAt(x, z) - 0.12, z, Math.PI / 2 - a, 0.5 + r() * 0.35)
      stone(0, 0, 0, Math.max(0.1, s * 0.8), Math.max(0.16, s), 0.1 + r() * 0.08, i % 3 ? DARK : STONE)
    }
  }

  // ------------------------------------------------ the guardians: two silent judges on their own rocks, out of reach
  for (const s of [-1, 1]) {
    const a = Math.PI / 2 + s * 0.86, gx = X + Math.cos(a) * 25, gz = Z + Math.sin(a) * 25, gy = Y + 1.2, yaw = -Math.PI / 2 - a, whole = s > 0
    const at = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0): void => {
      const c = Math.cos(yaw), e = Math.sin(yaw)
      p.at(gx + c * x + e * z, gy + y, gz - e * x + c * z, yaw + ry, rx, rz)
      b.at(gx + c * x + e * z, gy + y, gz - e * x + c * z, yaw + ry, rx).noAO()
    }
    const el = (n: number, rx: number, rz: number, y: number, z = 0, fold = 0, turn = 0): P3[] => ring(n, 1, y, turn, i => 1 - (i % 2) * fold).map(v => [v[0] * rx, v[1], v[2] * rz + z] as P3)
    const put = (col: number, tone: number, rings: P3[][], sh?: (i: number) => number, lay: number = L.STONE): void => { p.paint(col, lay, tone); p.loft(rings, sh) }
    // the rock that carries it
    at()
    for (let i = 0; i < 12; i++) {
      const q = i * 2.4, d = i ? 1.2 * Math.sqrt(i) : 0, w = 1.7 + r() * 0.9
      at(Math.cos(q) * d, 0, Math.sin(q) * d, r() * 6)
      const f = Array.from({ length: 7 }, () => 0.8 + r() * 0.35), rr = (g: number, y: number): P3[] => ring(7, w * g, y, 0, j => f[j]!)
      put(0x8f7f74, 0.75 + r() * 0.3, [rr(0.2, -11 - r() * 6 + d), rr(0.75, -5 + d * 0.5), rr(1.1, -1.4), rr(1, -0.25), rr(0.8, 0.05)], j => [0.45, 0.65, 0.9, 1, 1.12][j]!)
    }
    at()
    put(DARK, 0.95, [el(12, 4.0, 3.3, -0.3), el(12, 4.0, 3.3, 0.45), el(12, 3.8, 3.1, 0.6)])
    put(LIGHT, 0.95, [el(12, 3.5, 2.8, 0.6), el(12, 3.4, 2.7, 1.0)])
    // robe with deep folds, a sash, plates of armour over the hips
    put(STONE, 1, [el(20, 3.0, 2.3, 1.0, 0, 0.13), el(20, 2.6, 1.95, 3.4, 0, 0.12), el(20, 2.15, 1.55, 5.8, 0, 0.08), el(20, 1.95, 1.35, 7.2, 0, 0.03)], i => [0.72, 0.95, 1, 0.85][i]!)
    for (const [y, rx, rz, tilt] of [[6.6, 2.35, 1.75, 0.2], [5.7, 2.6, 1.98, 0.22]] as const) for (let i = 0; i < 9; i++) {
      const q = (i / 9) * 6.283 + 0.35
      if (Math.sin(q) > 0.8) continue
      at(Math.cos(q) * rx * 0.94, y, Math.sin(q) * rz * 0.94, Math.PI / 2 - q, -tilt)
      put(i % 2 ? LIGHT : STONE, 0.95, [[[-0.72, -0.62, -0.1], [0.72, -0.62, -0.1], [0.72, -0.62, 0.12], [-0.72, -0.62, 0.12]], [[-0.6, 0.6, -0.1], [0.6, 0.6, -0.1], [0.6, 0.6, 0.1], [-0.6, 0.6, 0.1]]])
    }
    at()
    put(GOLD, 0.9, [el(16, 2.12, 1.52, 7.1), el(16, 2.2, 1.6, 7.25), el(16, 2.2, 1.6, 7.55), el(16, 2.1, 1.5, 7.7)], undefined, L.GOLD)
    b.paint(GOLD, L.GOLD).box(0, 6.0, 2.02, 0.42, 1.25, 0.09, 0.05)
    b.paint(0xffc060, L.GLOW, 0).bright(1.5).box(0, 6.4, 2.12, 0.12, 0.3, 0.03, 0.02).box(0, 5.55, 2.12, 0.12, 0.12, 0.03, 0.02)
    // chest, collar
    put(STONE, 1, [el(12, 1.95, 1.35, 7.65), el(12, 2.35, 1.55, 9.0), el(12, 2.45, 1.45, 10.1), el(12, 1.35, 1.05, 10.75)], i => [0.8, 1, 1.05, 1.1][i]!)
    put(LIGHT, 0.95, [el(10, 1.35, 1.12, 10.5), el(10, 1.6, 1.4, 11.0), el(10, 1.35, 1.2, 11.05)])
    for (const e of [-1, 1]) {
      // shoulder plates, three that overlap
      for (let i = 0; i < 3; i++) { at(e * (2.35 + i * 0.42), 10.25 - i * 0.55, 0, 0, 0, -e * (0.42 + i * 0.26)); put(i === 0 ? GOLD : i % 2 ? LIGHT : STONE, 0.95, [el(10, 1.05 - i * 0.05, 1.25 - i * 0.05, -0.22), el(10, 1.05 - i * 0.05, 1.25 - i * 0.05, 0.02), el(10, 0.75, 0.95, 0.3)], undefined, i === 0 ? L.GOLD : L.STONE) }
      at()
      // arms down to the grip
      b.paint(STONE, L.STONE, 0.02).tube([[e * 2.75, 9.6, 0.1], [e * 3.0, 8.4, 0.75], [e * 2.4, 7.5, 1.7], [e * 1.2, 7.35, 2.55], [e * 0.35, 7.45, 2.95]], t => 0.78 - t * 0.28, 12)
      b.paint(GOLD, L.GOLD).tube([[e * 1.75, 7.42, 2.15], [e * 1.0, 7.38, 2.66]], 0.66, 12)
      b.paint(LIGHT, L.STONE).box(e * 0.32, 7.45 + e * 0.32, 3.0, 0.42, 0.34, 0.46, 0.14)
    }
    // the sword of judgement stands before it
    at(0, 0, 3.0)
    put(0x9aa0aa, 1, [el(6, 0.12, 0.05, 0.8), el(6, 0.62, 0.14, 1.9), el(6, 0.7, 0.16, 6.3)], undefined, L.GOLD)
    b.paint(GOLD, L.GOLD).box(0, 6.45, 0, 1.5, 0.17, 0.26, 0.08).box(0, 6.45, 0, 0.42, 0.34, 0.32, 0.1).lathe(0, 0, [[0.16, 6.6], [0.16, 8.25], [0.34, 8.4], [0.34, 8.7], [0, 8.95]], 10)
    b.paint(0xffc060, L.GLOW, 0).bright(1.6).box(0, 4.2, 0.16, 0.05, 1.7, 0.02, 0.01)
    // head: a helm with a plain mask. Only the eyes are alive
    at()
    put(DARK, 0.85, [el(8, 0.75, 0.75, 10.8), el(8, 0.8, 0.8, 11.4)])
    put(STONE, 1.05, [el(10, 0.95, 0.98, 11.1, 0.05), el(10, 1.12, 1.15, 12.0, 0.05), el(10, 1.08, 1.12, 12.7, 0), el(10, 0.65, 0.72, 13.4, -0.1), el(10, 0.12, 0.14, 13.65, -0.15)], i => [0.8, 1, 1.05, 1.1, 1.1][i]!)
    put(LIGHT, 1.08, [[[-0.42, 10.95, 1.0], [0.42, 10.95, 1.0], [0.3, 10.95, 1.32], [-0.3, 10.95, 1.32]], [[-0.78, 11.7, 0.85], [0.78, 11.7, 0.85], [0.5, 11.7, 1.42], [-0.5, 11.7, 1.42]], [[-0.8, 12.5, 0.8], [0.8, 12.5, 0.8], [0.5, 12.5, 1.36], [-0.5, 12.5, 1.36]]])
    b.paint(GOLD, L.GOLD).box(0, 12.58, 1.1, 0.92, 0.13, 0.38, 0.05).box(0, 11.95, 1.44, 0.07, 0.5, 0.07, 0.03).box(0, 13.0, 1.05, 0.2, 0.42, 0.14, 0.05, 0.4)
    for (const e of [-1, 1]) {
      b.paint(0xffb040, L.GLOW, 0).bright(3).box(e * 0.33, 12.14, 1.4, 0.2, 0.055, 0.05, 0.02)
      if (whole || e > 0) b.paint(GOLD, L.GOLD).tube([[e * 0.9, 12.6, 0.4], [e * 1.6, 12.8, 0.3], [e * 2.1, 13.5, 0.1], [e * 2.15, 14.5, -0.1]], t => 0.27 * (1 - t) + 0.03, 8)
    }
    // halo behind the head, broken on one of them
    for (let i = 0; i < 24; i++) {
      if (!whole && i > 14 && i < 20) continue
      const q = (i / 24) * 6.283, q1 = ((i + 0.94) / 24) * 6.283, f = (v: number, d: number): [number, number] => [Math.cos(v) * d, 12.2 + Math.sin(v) * d]
      p.paint(GOLD, L.GOLD, 0.85 + r() * 0.2)
      const pts = [f(q, 2.55), f(q1, 2.55), f(q1, 3.0), f(q, 3.0)]
      p.loft([pts.map(v => [v[0], v[1], -0.95] as P3), pts.map(v => [v[0], v[1], -0.7] as P3)])
      if (i % 2 === 0) { const m = (q + q1) / 2, w = 0.07, tip = f(m, i % 4 ? 3.5 : 4.0), l0 = f(m - w, 3.0), l1 = f(m + w, 3.0), pp = [l0, l1, [tip[0] + 0.02, tip[1]], [tip[0] - 0.02, tip[1]]] as [number, number][]; p.loft([pp.map(v => [v[0], v[1], -0.9] as P3), pp.map(v => [v[0], v[1], -0.75] as P3)]) }
    }
    halo.push({ x: gx, y: gy + 12.1, z: gz, s: 8, k: 0, hue: 0.7, power: 0.16 })
  }

  const mesh = boomMesh(bake(join([p.geometry(), b.geometry()]), 'warm', () => 0), isleStone('old'), 'arena stone')
  group.add(mesh)
  if (banners.length) group.add(buildBanners(banners))

  // ------------------------------------------------ the gong: it hangs in the first arch and swings in the wind
  const gong = new THREE.Group()
  const G = gongAt as { x: number; y: number; z: number; yaw: number; box: number } | null
  if (G) {
    const q = new Batch(), R = 1.0, d = 1.55
    q.at(0, -d, 0, 0, Math.PI / 2)
    q.paint(0xb9823a, L.GOLD, 0.01).lathe(0, 0, [[0, 0.16], [0.26, 0.14], [0.3, 0.07], [0.82, 0.05], [R, -0.02], [R + 0.03, -0.12], [R - 0.05, -0.13], [R - 0.07, -0.04], [0, 0]], 32)
    q.paint(0x7c4a20, L.GOLD).lathe(0, 0, [[0.7, 0.055], [0.68, 0.085], [0.62, 0.085], [0.6, 0.055]], 32).lathe(0, 0, [[0.42, 0.06], [0.4, 0.085], [0.36, 0.085], [0.34, 0.06]], 28)
    q.at(0, 0, 0).paint(0x8a2f22, L.CLOTH)
    for (const s of [-1, 1]) q.tube([[s * 0.62, 0.35, 0], [s * 0.66, -0.4, 0], [s * 0.68, -d + 0.74, 0]], 0.035, 6)
    const m = new THREE.Mesh(Boom.still(q.geometry()), archMaterial())
    m.castShadow = true
    m.name = 'gong'
    gong.add(m)
    gong.position.set(G.x, G.y, G.z)
    gong.rotation.order = 'YXZ'
    gong.rotation.y = G.yaw
    group.add(gong)
  }

  // ------------------------------------------------ fire and light
  const air = [sparks(spark, centre, 26)]
  group.add(fires(flame, br, centre, 26), glows(halo, br, centre, 34), ...air)
  const cull = nearOnly('arena', air, 48), push = { x: 0, z: 0 }
  let swing = 0, vel = 0, time = 0
  return {
    group,
    update(f) {
      br.update(f.world, f.dt)
      cull(f.camera.position)
      mesh.castShadow = Math.hypot(f.camera.position.x - X, f.camera.position.z - Z) < 62
      if (!G) return
      gong.visible = (f.world.living.solid.hp[G.box] ?? 1) > 0
      if (!gong.visible) return
      const dt = Math.min(0.05, f.dt)
      time += dt
      field().pushAt(G.x, G.z, push)
      vel += ((push.x * Math.sin(G.yaw) + push.z * Math.cos(G.yaw)) * 9 - swing * 7 - vel * 0.5) * dt
      swing = clamp(swing + vel * dt, -0.9, 0.9)
      gong.rotation.x = -swing + Math.sin(time * 1.1) * 0.03
    },
    terrainChanged: ground.sync,
  }
}
void sstep
