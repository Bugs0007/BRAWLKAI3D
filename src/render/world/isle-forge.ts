// FORGE, the north-east island: a volcano with a lake and a river of lava, basalt columns, the great anvil, the chimney,
// chains, and sparks, smoke and ash in the air. Big shapes stand only where districts.ts has a box. Reads the sim, never writes.
import * as THREE from 'three/webgpu'
import { D_FLOATS } from '../../data/maps/districts'
import { FORGE, isleEdge, lavaDist, lavaY, LAKE_Y, RIVER, RIVER_W, VOLCANO } from '../../data/maps/isles'
import { heightAt } from '../../data/maps/sky-temple-layout'
import { Batch, reseed, rnd, type P3 } from './arch-kit'
import { L } from './arch-tex'
import type { Scenery, WorldCtx } from './index'
import { Breaks, glows } from './isle-kit'
import { bake, boomMesh, boxesOf, isleCentre, isleStone, join, Lava, nearOnly, Prisms, ring, skin, skinMaterial, smokes, sparks, weather, type Smoke, type Spark } from './isle-rock'
import { clock, instances, nz, rng, sstep } from './nature-common'
import { abs, float, mix, smoothstep, vec2, vec3 } from './nature-tsl'

const IRON = 0x3b3a44, STEEL = 0x6d6c7c, BASALT = 0x4b4654, BRICK = 0x7d4a3a, COAL = 0x1d1a20

/** the river as points every half metre: place, metres from the start, direction */
function riverLine(): { x: number; z: number; s: number; dx: number; dz: number }[] {
  const pts: [number, number][] = []
  for (let k = 0; k + 1 < RIVER.length; k++) {
    const a = RIVER[k]!, b = RIVER[k + 1]!, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5)
    for (let i = 0; i < n; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])
  }
  // round the corners a little; the bed is wider than the melt
  for (let q = 0; q < 6; q++) for (let i = 1; i + 1 < pts.length; i++) pts[i] = [(pts[i - 1]![0] + pts[i]![0] * 2 + pts[i + 1]![0]) / 4, (pts[i - 1]![1] + pts[i]![1] * 2 + pts[i + 1]![1]) / 4]
  let s = 0
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    if (i) s += Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1])
    return { x: p[0], z: p[1], s, dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }
  })
}

export function buildForge(ctx: WorldCtx): Scenery {
  const group = new THREE.Group(), centre = isleCentre('forge'), br = new Breaks(ctx.world), r = rng(909), k = { high: 1, medium: 0.7, low: 0.35 }[ctx.tier]
  group.name = 'forge'
  reseed(404)
  const rock = new Prisms(), b = new Batch(), gy = FORGE.y

  // ------------------------------------------------ ground: black ash, old lava, embers near the melt
  const ground = skin('forge', skinMaterial(vec3(0.05, 0.035, 0.04), 0.3, ({ w, zone, road, nrm, mid, fine, big }) => {
    const near = zone.x.add(mid.g.sub(0.5).mul(1.3)).add(fine.g.sub(0.5).mul(0.4))
    const plates = nz(w.xz.mul(0.036).add(0.2)), rope = nz(vec2(w.x.mul(0.05).add(plates.r.mul(0.5)), w.z.mul(0.21)))
    let c = mix(vec3(0.052, 0.046, 0.056), vec3(0.135, 0.115, 0.12), mid.r)
    c = mix(c, vec3(0.2, 0.165, 0.155), smoothstep(0.52, 0.8, big.r.add(fine.g.sub(0.5).mul(0.3))).mul(0.75)) // grey ash
    c = c.mul(mix(float(0.7), float(1.2), rope.g))
    c = c.mul(smoothstep(0.03, 0.0, abs(plates.g.sub(0.5))).mul(-0.55).add(1))
    // the road: rust sand and cinders
    const way = smoothstep(1.9, 1.35, road.add(big.g.sub(0.5).mul(1.2)).add(fine.g.sub(0.5).mul(0.35)))
    c = mix(c, mix(vec3(0.21, 0.105, 0.065), vec3(0.32, 0.18, 0.115), mid.r).mul(mix(float(0.75), float(1.15), fine.r)), way.mul(0.9))
    c = mix(c, vec3(0.35, 0.3, 0.27), smoothstep(0.2, 0.13, nz(w.xz.mul(0.23)).b).mul(way).mul(0.5))
    // steep ground: layers of rock with rust
    const steep = smoothstep(0.84, 0.7, nrm.y.add(mid.g.sub(0.5).mul(0.2))), lay = nz(vec2(w.x.add(w.z).mul(0.045), w.y.mul(0.36)))
    c = mix(c, mix(vec3(0.05, 0.042, 0.055), vec3(0.24, 0.13, 0.095), lay.r).mul(mix(float(0.7), float(1.25), fine.g)), steep.mul(0.85))
    // hot cracks round the melt, black crust at the bank
    c = mix(c, vec3(0.022, 0.016, 0.018), smoothstep(1.7, 0.2, near).mul(0.9))
    const vein = smoothstep(0.045, 0.0, abs(plates.g.sub(0.5))).add(smoothstep(0.025, 0.0, abs(mid.g.sub(0.52))).mul(0.8)), beat = nz(w.xz.mul(0.02).add(clock.mul(0.025))).g.add(0.35)
    const glow = vec3(1.3, 0.24, 0.002).mul(vein).mul(beat).mul(smoothstep(3.4, 0.5, near)).add(vec3(0.2, 0.032, 0.003).mul(smoothstep(3.6, 0, zone.x)))
      .add(vec3(1.3, 0.24, 0.002).mul(smoothstep(0.018, 0, abs(plates.g.sub(0.5)))).mul(beat.sub(0.45).max(0)).mul(zone.y))
    return { c, glow }
  }), (x, z) => [lavaDist(x, z), sstep(16, 9, Math.hypot(x - VOLCANO.x, z - VOLCANO.z)), 0, 0])
  group.add(ground.mesh)

  // ------------------------------------------------ lava: lake, river, the fall at the rim, the crucible
  const lava = new Lava(), line = riverLine(), HW = RIVER_W + 0.42
  lava.disc(VOLCANO.x, LAKE_Y + 0.14, VOLCANO.z, 5.3, 1.05, 0.1)
  const start = line.findIndex(p => Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) > 4.3), end = line.findIndex(p => isleEdge(FORGE, p.x, p.z) < 0.1)
  const run = line.slice(start, end < 0 ? undefined : end + 1)
  const top = run.map(p => Math.max(lavaY(p.x, p.z), heightAt(p.x, p.z) + 0.2))
  top[0] = LAKE_Y + 0.15
  for (let q = 0; q < 4; q++) for (let i = 1; i + 1 < top.length; i++) top[i] = Math.max((top[i - 1]! + top[i]! * 2 + top[i + 1]!) / 4, heightAt(run[i]!.x, run[i]!.z) + 0.16)
  // it runs fast where it is steep; the crust closes where it is slow
  const fall = (i: number): number => sstep(0.05, 0.5, (top[Math.max(0, i - 1)]! - top[Math.min(top.length - 1, i + 1)]!))
  lava.sheet(8, run.length - 1, (i, j) => {
    const p = run[j]!, c = (i / 8 - 0.5) * 2, w = HW * (1 + 0.1 * Math.sin(p.s * 0.9))
    return { p: [p.x - p.dz * c * w, top[j]! + (1 - c * c) * 0.09, p.z + p.dx * c * w], s: p.s, c: c * w, heat: (1 - Math.abs(c) ** 2.4) * (0.72 + 0.4 * fall(j)), v: 0.55 + 1.3 * fall(j) }
  })
  const lip = run[run.length - 1]!, ly = top[top.length - 1]!
  lava.sheet(8, 26, (i, j) => {
    const t = j / 26, c = (i / 8 - 0.5) * 2, d = 46 * t * t, out = 1.5 * (1 - (1 - Math.min(1, t * 2.6)) ** 2) + t * 1.4, w = HW * (0.95 - 0.45 * t + 0.1 * Math.sin(t * 19)), bow = (1 - c * c) * 0.5
    return { p: [lip.x + lip.dx * (out + bow) - lip.dz * c * w, ly - d + (1 - c * c) * 0.09, lip.z + lip.dz * (out + bow) + lip.dx * c * w], s: lip.s + d * 0.75 + t * 3, c: c * w, heat: (1 - Math.abs(c) ** 2) * (1.02 - t * 0.62), v: 3.6 }
  })
  const pot = boxesOf(ctx, 'forge', 'crucible')[0]
  if (pot) lava.disc(pot.o.c.x, pot.o.c.y + pot.o.half.y - 0.14, pot.o.c.z, 1.22, 1.35, 0.08)
  group.add(lava.mesh())

  // ------------------------------------------------ basalt: every box is a bundle of seven six-sided columns
  for (const { o, b: q } of boxesOf(ctx, 'forge', 'basalt')) {
    const s = rng((q.k ?? 0) * 71 + 5), h = o.half.y * 2, R = 0.345
    for (let c = 0; c < 7; c++) {
      const a = (c / 6) * Math.PI * 2 + Math.PI / 6, d = c === 6 ? 0 : R * 1.74
      const high = h - (c === 6 ? 0 : 0.05 + s() ** 2 * Math.min(0.9, h * 0.13)), cx = Math.cos(a) * d, cz = Math.sin(a) * d
      rock.at(o.c.x, o.c.y - o.half.y, o.c.z, q.yaw ?? 0)
      let y = 0
      while (y < high - 0.05) {
        let len = 0.75 + s() * 1.1
        if (high - y - len < 0.5) len = high - y
        rock.paint(BASALT, L.STONE, (0.72 + s() * 0.5) * (y < 0.7 ? 0.75 : 1))
        const jut = 1 + (s() - 0.5) * 0.05, last = y + len >= high - 0.05, bev = 0.045, t: [number, number] = last ? [(s() - 0.5) * 0.35, (s() - 0.5) * 0.35] : [0, 0]
        const put = (rr: number, yy: number, tl: [number, number] = [0, 0]): P3[] => ring(6, rr * jut, yy, 0, () => 1, tl).map(p => [p[0] + cx, p[1], p[2] + cz] as P3)
        rock.loft([put(R - bev * 0.7, y), put(R, y + bev), put(R, y + len - bev, t), put(R - bev * 0.8, y + len, t)], i => (i === 0 ? 0.55 : i === 3 ? 1.25 : 1))
        y += len
      }
    }
    // broken stumps at the foot, low enough to step over
    for (let c = 0; c < 5; c++) {
      const a = s() * 6.28, d = 1.0 + s() * 0.35, x = o.c.x + Math.cos(a) * d, z = o.c.z + Math.sin(a) * d, y = heightAt(x, z)
      if (y < -20 || lavaDist(x, z) < 0.3) continue
      const hh = 0.14 + s() * 0.3
      rock.at(x, y - 0.15, z, s() * 3, (s() - 0.5) * 0.3).paint(BASALT, L.STONE, 0.8 + s() * 0.3).loft([ring(6, 0.27, 0), ring(6, 0.27, hh + 0.1), ring(6, 0.23, hh + 0.15)])
    }
  }
  // flat boulders, half in the ash of the slope
  for (let i = 0; i < 90; i++) {
    const a = r() * 6.283, d = 6.5 + r() * 12, x = VOLCANO.x + Math.cos(a) * d, z = VOLCANO.z + Math.sin(a) * d
    if (lavaDist(x, z) < 1 || isleEdge(FORGE, x, z) < 1) continue
    const w = 0.35 + r() * r() * 1.1, y = heightAt(x, z), sx = heightAt(x + 0.5, z) - heightAt(x - 0.5, z), sz = heightAt(x, z + 0.5) - heightAt(x, z - 0.5)
    rock.at(x, y - 0.12, z).paint(0x443a44, L.STONE, 0.7 + r() * 0.5)
    const f = Array.from({ length: 7 }, () => 0.7 + r() * 0.5), t: [number, number] = [sx, sz], hh = 0.16 + w * 0.26
    rock.loft([ring(7, w * 1.1, -0.1, a, j => f[j]!, t), ring(7, w, hh * 0.7, a, j => f[j]!, t), ring(7, w * 0.6, hh, a + 0.2, j => f[j]!, t)], j => [0.6, 1, 1.25][j]!)
  }
  // teeth on the lip of the crater, and slabs of cold crust along the river
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * 6.283, d = 5.2 + r() * 0.5, x = VOLCANO.x + Math.cos(a) * d, z = VOLCANO.z + Math.sin(a) * d
    if (lavaDist(x, z) < 0.5) continue
    rock.at(x, heightAt(x, z) - 0.25, z, r() * 6, 0.25 - r() * 0.5, 0.25 - r() * 0.5).paint(0x3a3340, L.STONE, 0.8 + r() * 0.4)
    const w = 0.34 + r() * 0.3
    rock.loft([ring(5, w, 0, 0, () => 0.8 + r() * 0.4), ring(5, w * 0.85, 0.35 + r() * 0.2, 0.2, () => 0.8 + r() * 0.4), ring(5, w * 0.4, 0.6 + r() * 0.25, 0.3)])
  }
  for (let i = 3; i < run.length - 1; i += 1) for (const s of [-1, 1]) {
    if (r() < 0.42) continue
    const p = run[i]!, e = HW + 0.05 + r() * 0.45, x = p.x - p.dz * s * e, z = p.z + p.dx * s * e
    rock.at(x, heightAt(x, z) - 0.08, z, r() * 6, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5).paint(0x2c2630, L.STONE, 0.7 + r() * 0.5)
    const w = 0.2 + r() * 0.32
    rock.loft([ring(6, w, -0.05, 0, () => 0.75 + r() * 0.5), ring(6, w * 0.92, 0.1 + r() * 0.12, 0, () => 0.8 + r() * 0.4)])
  }
  // black needles under the rim, round the island: they hide the cut and make the outline
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * 6.283 + r() * 0.06, e = FORGE.r - 0.4, x0 = FORGE.x + Math.cos(a) * e, z0 = FORGE.z + Math.sin(a) * e, d = e + isleEdge(FORGE, x0, z0) - 0.35 + r() * 0.5
    const x = FORGE.x + Math.cos(a) * d, z = FORGE.z + Math.sin(a) * d, y = heightAt(FORGE.x + Math.cos(a) * (d - 2), FORGE.z + Math.sin(a) * (d - 2))
    if (Math.hypot(x - lip.x, z - lip.z) < 2.6) continue
    for (let c = 0; c < 2; c++) {
      const w = 0.55 + r() * 0.5, h = 3.5 + r() * 8
      rock.at(x + (r() - 0.5) * 1.8, y - 0.55 - r() * r() * 1.6 - h, z + (r() - 0.5) * 1.8, r()).paint(BASALT, L.STONE, 0.65 + r() * 0.35)
      rock.loft([ring(6, w * 0.55, 0), ring(6, w, h * 0.35), ring(6, w, h - 0.08), ring(6, w * 0.92, h)], i => [0.45, 0.7, 1, 1.15][i]!)
    }
  }

  // ------------------------------------------------ the great anvil
  const [foot, waist, face] = boxesOf(ctx, 'forge', 'anvil')
  if (foot && waist && face) {
    const { c, half: h } = foot.o
    b.at(c.x, c.y - h.y, c.z).ao(gy, 1e9, 0.8)
    b.paint(BASALT, L.BLOCK, 0.04).box(0, 0.36, 0, h.x + 0.12, 0.42, h.z + 0.12, 0.09)
    b.paint(IRON, L.GOLD, 0.03).box(0, 0.98, 0, h.x, 0.27, h.z, 0.1)
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      b.paint(STEEL, L.GOLD).box(s * (h.x - 0.28), 1.27, t * (h.z - 0.26), 0.15, 0.06, 0.15, 0.04)
      b.paint(IRON, L.GOLD).box(s * (h.x - 0.1), 0.62, t * (h.z - 0.1), 0.26, 0.62, 0.26, 0.05)
    }
    const w = waist.o, W = w.half
    b.at(w.c.x, w.c.y - W.y, w.c.z).ao(w.c.y - W.y, w.c.y + W.y + 0.2, 0.6, 0.6)
    // pinched waist with two flares
    b.paint(IRON, L.GOLD, 0.03).box(0, 0.16, 0, W.x + 0.42, 0.18, W.z + 0.3, 0.08, 0.84)
    b.box(0, 0.75, 0, W.x * 0.86, 0.5, W.z * 0.82, 0.12)
    b.box(0, 1.3, 0, W.x + 0.2, 0.2, W.z + 0.1, 0.1)
    b.noAO()
    for (const s of [-1, 1]) {
      // the seal of the smiths: a glowing hammer in a ring
      b.at(w.c.x, w.c.y + 0.02, w.c.z + s * W.z * 0.82, s > 0 ? 0 : Math.PI, Math.PI / 2)
      b.paint(0xb5793a, L.GOLD).lathe(0, 0, [[0.44, 0], [0.44, 0.07], [0.35, 0.09], [0.35, 0]], 20)
      b.at(w.c.x, w.c.y + 0.02, w.c.z + s * (W.z * 0.82 + 0.03), s > 0 ? 0 : Math.PI)
      b.paint(0xff7a24, L.GLOW, 0).bright(2.6).box(0, 0.1, 0, 0.2, 0.075, 0.03, 0.01).box(0, -0.09, 0, 0.035, 0.17, 0.03, 0.01)
    }
    const t = face.o, T = t.half
    b.at(t.c.x, t.c.y, t.c.z)
    // body, a bright worn face plate, the round horn and the square heel. All inside the box.
    b.paint(IRON, L.GOLD, 0.02).box(0.1, -0.12, 0, 1.55, T.y - 0.14, T.z - 0.12, 0.12).box(1.95, 0.12, 0, 1.0, T.y - 0.36, T.z - 0.2, 0.1)
    b.at(t.c.x + 1.55, t.c.y - 0.2, t.c.z, 0).box(0.35, 0, 0, 0.5, 0.2, T.z - 0.3, 0.1, 1)
    b.at(t.c.x, t.c.y, t.c.z)
    b.paint(0x8d8c9c, L.GOLD, 0.02).box(0.85, T.y - 0.1, 0, T.x - 0.87, 0.1, T.z - 0.03, 0.05)
    // the horn: a long cone that bends up to its point
    b.paint(STEEL, L.GOLD, 0.02).tube(Array.from({ length: 11 }, (_, i) => [-1.3 - i * 0.168, -0.02 + (i / 10) ** 1.7 * 0.42, 0] as P3), q => 0.56 * (1 - q) ** 0.62 + 0.03, 16)
    b.paint(COAL, L.STONE).box(T.x - 0.45, T.y + 0.004, 0.5, 0.13, 0.01, 0.13, 0.004)
    b.paint(0xb5793a, L.GOLD)
    for (const s of [-1, 1]) {
      b.box(0.1, -0.12, s * (T.z - 0.11), 1.45, 0.035, 0.03, 0.01)
      for (let i = 0; i < 7; i++) b.box(-1.15 + i * 0.42, -0.12, s * (T.z - 0.1), 0.075, 0.075, 0.05, 0.03)
    }
    // a sword blank, straight from the fire
    b.at(t.c.x + 0.3, t.c.y + T.y + 0.05, t.c.z - 0.15, 0.24)
    b.paint(0xffb040, L.GLOW, 0).bright(3.4).box(0, 0, 0, 1.35, 0.045, 0.12, 0.03)
    b.paint(0xff4a10, L.GLOW, 0).bright(1.9).box(-1.62, 0, 0, 0.3, 0.04, 0.09, 0.02)
    b.paint(COAL, L.GOLD).box(-2.05, 0, 0, 0.2, 0.035, 0.05, 0.01)
  }

  // ------------------------------------------------ chimney, pylon, crucible, stepping stones
  const smoke: Smoke[] = [{ x: VOLCANO.x, y: LAKE_Y + 2.2, z: VOLCANO.z, size: 8, rise: 34, n: Math.round(34 * k), spread: 4, fire: 1 }]
  for (const { o, b: q } of boxesOf(ctx, 'forge', 'chimney')) {
    const h = o.half, H = h.y * 2, y0 = o.c.y - h.y, up = q.k === 1
    b.at(o.c.x, y0, o.c.z).ao(up ? -1e9 : gy, 1e9, 1.4)
    if (up) b.noAO()
    const rows = Math.round(H / 0.42), rh = H / rows
    for (let j = 0; j < rows; j++) {
      const s = up ? 1 - 0.1 * (j / rows) : 1.0 - 0.13 * (j / rows), w = h.x * s
      const band = up ? j === rows - 1 || j === rows - 2 : j === 0 || j === 1 || j === rows - 1
      if (band) { b.paint(IRON, L.GOLD, 0.03).box(0, (j + 0.5) * rh, 0, w + 0.05, rh / 2 - 0.01, w + 0.05, 0.05); continue }
      b.paint(0x241c20, L.STONE, 0).box(0, (j + 0.5) * rh, 0, w - 0.09, rh / 2, w - 0.09, 0)
      for (let f = 0; f < 4; f++) {
        b.at(o.c.x, y0, o.c.z, (f * Math.PI) / 2)
        const n = up ? 3 : 4, bw = (w * 2) / n, off = j % 2 ? bw / 2 : 0
        for (let i = 0; i < n + (off ? 1 : 0); i++) {
          const a = Math.max(-w, -w + i * bw - off), e = Math.min(w - 0.12, -w + (i + 1) * bw - off)
          if (e - a < 0.1) continue
          b.paint(BRICK, L.STONE, 0.22).box((a + e) / 2, (j + 0.5) * rh, w - 0.08 + (rnd() - 0.5) * 0.03, (e - a) / 2 - 0.015, rh / 2 - 0.015, 0.1, 0.035)
        }
      }
      b.at(o.c.x, y0, o.c.z)
    }
    if (up) {
      b.paint(COAL, L.STONE, 0).box(0, H - 0.02, 0, h.x * 0.72, 0.04, h.z * 0.72, 0)
      b.paint(0xff6a1a, L.GLOW, 0).bright(1.8).box(0, H + 0.01, 0, h.x * 0.55, 0.02, h.z * 0.55, 0)
      smoke.push({ x: o.c.x, y: o.c.y + h.y, z: o.c.z, size: 2.3, rise: 13, n: Math.round(20 * k), spread: 0.4, fire: 0.6 })
    } else for (const f of [0, 1, 2, 3]) {
      // the mouths of the furnace, behind iron bars
      b.at(o.c.x, y0, o.c.z, (f * Math.PI) / 2).noAO()
      const z = h.z * 0.985
      b.paint(IRON, L.GOLD).box(0, 2.0, z, 0.82, 0.66, 0.09, 0.05)
      b.paint(0xff8a28, L.GLOW, 0).bright(3.2).box(0, 2.0, z + 0.07, 0.62, 0.46, 0.04, 0)
      b.paint(COAL, L.GOLD)
      for (const s of [-0.4, -0.13, 0.13, 0.4]) b.box(s, 2.0, z + 0.13, 0.035, 0.48, 0.03, 0.01)
      b.paint(IRON, L.GOLD).box(0, 1.28, z + 0.12, 0.92, 0.07, 0.2, 0.03)
    }
  }
  const pylon = boxesOf(ctx, 'forge', 'pylon')[0]
  if (pylon) {
    const { c, half: h } = pylon.o
    b.at(c.x, c.y - h.y, c.z).ao(c.y - h.y + 0.7, 1e9, 0.8)
    b.paint(BASALT, L.BLOCK).box(0, 0.75, 0, 0.55, 0.35, 0.55, 0.08)
    b.noAO().paint(IRON, L.GOLD).box(0, h.y + 0.3, 0, h.x, h.y - 0.3, h.z, 0.05, 0.85)
    for (const y of [1.5, 2.5, 3.5]) b.paint(0xb5793a, L.GOLD).box(0, y, 0, h.x + 0.05, 0.07, h.z + 0.05, 0.02)
    b.at(c.x, c.y + h.y - 0.25, c.z, 0, Math.PI / 2).paint(STEEL, L.GOLD).lathe(0, 0, [[0.36, -0.08], [0.46, 0], [0.36, 0.08], [0.26, 0], [0.36, -0.08]], 16)
  }
  if (pot) {
    const { c, half: h } = pot.o
    b.at(c.x, c.y - h.y, c.z).ao(gy, 1e9, 0.9)
    b.paint(IRON, L.GOLD, 0.02).lathe(0, 0, [[0.7, 0.22], [1.12, 0.42], [1.4, 0.95], [1.47, 1.6], [1.42, 2.06], [1.56, 2.12], [1.56, 2.3], [1.3, 2.3], [1.22, 2.1]], 22)
    b.paint(0xb5793a, L.GOLD).lathe(0, 0, [[1.46, 1.36], [1.53, 1.4], [1.53, 1.52], [1.46, 1.56]], 22)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.785
      b.at(c.x + Math.cos(a) * 1.28, c.y - h.y, c.z + Math.sin(a) * 1.28, -a).paint(IRON, L.GOLD).box(0, 0.75, 0, 0.13, 0.78, 0.17, 0.04, 0.8).box(0.06, 0.09, 0, 0.26, 0.12, 0.24, 0.04)
    }
    b.noAO().at(c.x, c.y, c.z).paint(0xff5a14, L.GLOW, 0).bright(1.5).lathe(0, 0, [[1.3, -0.62], [1.43, -0.56], [1.43, -0.5], [1.3, -0.44]], 22)
  }
  for (const { o, b: q } of boxesOf(ctx, 'forge', 'ford')) {
    const { c, half: h } = o, s = rng(33 + (q.k ?? 0))
    for (let i = 0; i < 4; i++) {
      const w = h.x / 4
      rock.at(c.x - h.x + w * (2 * i + 1), c.y - h.y, c.z, (s() - 0.5) * 0.05).paint(0x5a5262, L.STONE, 0.85 + s() * 0.3)
      const f = [0, 1, 2, 3, 4, 5, 6, 7].map(() => 0.93 + s() * 0.09), sq = (k2: number, y: number): P3[] => ring(8, 1, y, Math.PI / 8, j => f[j]!).map(p => [Math.max(-0.96, Math.min(0.96, p[0] * 1.12)) * w * k2, p[1], Math.max(-0.98, Math.min(0.98, p[2] * 1.12)) * h.z * k2] as P3)
      rock.loft([sq(0.9, 0), sq(1, 0.3), sq(1, h.y * 2 - 0.08), sq(0.95, h.y * 2 - (i % 2) * 0.02)], j => (j === 3 ? 1.2 : j === 0 ? 0.6 : 1))
    }
  }

  // ------------------------------------------------ small things of the yard: ingots, coal, a hammer, all lower than a step
  const ingots = (x: number, z: number, yaw: number, hot: number): void => {
    for (let y = 0; y < 3; y++) for (let i = 0; i < 3 - y; i++) {
      b.at(x, gy + heightAt(x, z) - gy + 0.07 + y * 0.13, z, yaw).noAO()
      const g = y * 3 + i < hot
      b.paint(g ? 0xff7a20 : STEEL, g ? L.GLOW : L.GOLD, 0.1).bright(g ? 2.2 : 1).box(0, 0, (i - (2 - y) / 2) * 0.27, 0.34, 0.06, 0.12, 0.03, 0.85)
    }
  }
  ingots(FORGE.x + 8.6, FORGE.z + 15.0, 0.3, 2)
  ingots(FORGE.x + 8.3, FORGE.z + 16.1, 0.15, 0)
  ingots(FORGE.x - 18.4, FORGE.z + 2.6, 1.3, 1)
  for (const [u, v] of [[-19.0, -4.2], [13.8, 13.3], [-11.9, 5.2]] as const) for (let i = 0; i < 26; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.85, x = FORGE.x + u + Math.cos(a) * d, z = FORGE.z + v + Math.sin(a) * d, w = 0.08 + r() * 0.11
    rock.at(x, heightAt(x, z) + (0.85 - d) * 0.32 - 0.04, z, r() * 6, r(), r()).paint(COAL, L.STONE, 0.8 + r() * 0.9).loft([ring(5, w * 0.7, -w * 0.6), ring(5, w, 0, 0.4), ring(5, w * 0.6, w * 0.7, 0.2)])
  }
  { // the hammer of the giant smith leans on the foot of the anvil
    const x = FORGE.x - 12.9, z = FORGE.z + 4.5
    b.at(x + 0.15, gy + 0.02, z, 0.4).ao(gy, 1e9, 0.4).paint(IRON, L.GOLD).box(0, 0.3, 0, 0.36, 0.24, 0.26, 0.06).paint(0xb5793a, L.GOLD).box(0, 0.3, 0, 0.09, 0.27, 0.29, 0.02)
    b.at(x + 0.15, gy + 0.32, z, 0.4, 1.32).noAO().paint(0x5b3a26, L.WOOD).lathe(0, 0, [[0.055, 0.1], [0.06, 1.8], [0.08, 1.86], [0, 1.9]], 8)
  }

  const warmAt = (x: number, y: number, z: number): number => {
    const d = lavaDist(x, z), g = Math.max(-3, heightAt(x, z)), l = sstep(4.2, 0.2, d) * sstep(4.5, 0.2, y - g)
    return Math.max(l, pot ? sstep(3.2, 1.4, Math.hypot(x - pot.o.c.x, y - pot.o.c.y, z - pot.o.c.z)) * 0.35 : 0)
  }
  const stone = boomMesh(bake(join([rock.geometry(), b.geometry()]), 'warm', warmAt), isleStone('hot'), 'forge stone')
  group.add(stone)

  // ------------------------------------------------ chains: from the crater to the stones in the sky
  const link = new THREE.TorusGeometry(0.3, 0.085, 6, 12)
  link.scale(1, 1.55, 1)
  const links: { m: THREE.Matrix4 }[] = [], up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion()
  const chain = (a: P3, e: P3, sag: number, s = 1): void => {
    const f = (t: number): THREE.Vector3 => new THREE.Vector3(a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (e[2] - a[2]) * t)
    let p = f(0), i = 0
    for (let t = 0; t < 1; ) {
      let u = t + 0.001
      while (u < 1 && f(u).distanceTo(p) < 0.74 * s) u += 0.0015
      const q = f(Math.min(1, u))
      dir.subVectors(q, p).normalize()
      Qa.setFromUnitVectors(up, dir).multiply(Qb.setFromAxisAngle(up, i++ % 2 ? Math.PI / 2 : 0))
      links.push({ m: new THREE.Matrix4().compose(p.clone().lerp(q, 0.5), Qa, new THREE.Vector3(s, s, s)) })
      p = q
      t = u
    }
  }
  const lipAt = (a: number): P3 => { const x = VOLCANO.x + Math.cos(a) * 5.3, z = VOLCANO.z + Math.sin(a) * 5.3; return [x, heightAt(x, z) + 0.1, z] }
  // three rocks behind the island, out of reach, hold the mountain
  const holds: P3[] = [[FORGE.x + 41, 21, FORGE.z - 21], [FORGE.x + 17, 25, FORGE.z - 43], [FORGE.x + 44, 14, FORGE.z + 6]]
  const back = new Prisms(), bs = rng(66)
  holds.forEach((h, i) => {
    chain(lipAt([-0.45, -1.25, 0.35][i]!), [h[0], h[1], h[2]], 3.2, 1.5)
    for (let c = 0; c < 19; c++) {
      const w = 0.8 + bs() * 0.7, a = c * 2.4, d = Math.sqrt(c) * 1.05, y1 = 2.6 + bs() * 2.2 - d * 0.75, y0 = -5.5 - bs() * 6 + d * 1.6
      back.at(h[0] + Math.cos(a) * d, h[1], h[2] + Math.sin(a) * d, bs()).paint(BASALT, L.STONE, 0.7 + bs() * 0.4)
      back.loft([ring(6, w * 0.35, y0), ring(6, w, y0 * 0.35), ring(6, w, y1 - 0.12), ring(6, w * 0.9, y1)], q => [0.5, 0.8, 1, 1.2][q]!)
    }
  })
  const near = D_FLOATS.filter(f => f.bob === 0 && Math.hypot(f.x - FORGE.x, f.z - FORGE.z) < 46 && f.z < -70)[0]
  if (near) chain(lipAt(2.75), [near.x, near.y - 0.5, near.z], 2.5, 1.1)
  const chainMat = new THREE.MeshStandardMaterial({ color: 0x47434e, roughness: 0.5, metalness: 0.35 })
  const chains = instances(link, chainMat, links, true)
  chains.name = 'chains'
  const far = new THREE.Mesh(bake(back.geometry(), 'warm', () => 0), stone.material)
  far.geometry.setAttribute('piece', new THREE.BufferAttribute(new Float32Array(far.geometry.getAttribute('position').count), 1))
  far.name = 'hold rocks'
  far.castShadow = false
  group.add(chains, far)

  // ------------------------------------------------ air: smoke, sparks, ash with embers, glow over the melt
  const air: THREE.Object3D[] = []
  const sm = smokes(smoke, ctx.atmosphere.sunDir as never, centre, 60)
  const sp: Spark[] = [{ x: VOLCANO.x, y: LAKE_Y + 0.3, z: VOLCANO.z, n: Math.round(70 * k), spread: 3.8, rise: 9, size: 0.13 }]
  for (let i = 6; i < run.length; i += 7) sp.push({ x: run[i]!.x, y: top[i]! + 0.1, z: run[i]!.z, n: Math.round(7 * k), spread: 1.5, rise: 3, size: 0.075 })
  if (pot) sp.push({ x: pot.o.c.x, y: pot.o.c.y + pot.o.half.y, z: pot.o.c.z, n: Math.round(26 * k), spread: 0.9, rise: 3.4, size: 0.07 })
  if (face) sp.push({ x: face.o.c.x + 0.3, y: face.o.c.y + face.o.half.y + 0.1, z: face.o.c.z, n: Math.round(16 * k), spread: 0.8, rise: 1.5, size: 0.05 })
  sp.push({ x: FORGE.x - 21.4, y: gy + 12.5, z: FORGE.z - 9, n: Math.round(16 * k), spread: 0.6, rise: 5, size: 0.09 })
  // halos: warm light that hangs over the melt
  const halo = [{ x: VOLCANO.x, y: LAKE_Y + 1.4, z: VOLCANO.z, s: 17, k: 0 as const, hue: 0.35, power: 0.2 }, ...run.filter((_, i) => i % 9 === 4).map(p => ({ x: p.x, y: lavaY(p.x, p.z) + 0.6, z: p.z, s: 6.5, k: 0 as const, hue: 0.2, power: 0.09 }))]
  if (pot) halo.push({ x: pot.o.c.x, y: pot.o.c.y + pot.o.half.y + 0.4, z: pot.o.c.z, s: 5.5, k: 0, hue: 0.6, power: 0.45 })
  halo.push({ x: lip.x + lip.dx * 2, y: ly - 5, z: lip.z + lip.dz * 2, s: 12, k: 0, hue: 0.2, power: 0.28 })
  air.push(sparks(sp, centre, 40), weather('ash', Math.round(420 * k), 'forge'))
  group.add(sm, glows(halo, br, centre, 45), ...air)
  const cull = nearOnly('forge', air, 62)
  return {
    group,
    update(f) {
      br.update(f.world, f.dt)
      cull(f.camera.position)
      stone.castShadow = Math.hypot(f.camera.position.x - FORGE.x, f.camera.position.z - FORGE.z) < 75
    },
    terrainChanged: ground.sync,
  }
}
