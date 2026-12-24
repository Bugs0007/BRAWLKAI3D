// CRYSTAL, the north-west island: great crystals with light inside, snow, a frozen lake, frozen falls on the terraces and at
// the rim, the ice steps and the peak, shards that hang in the air, and an aurora. Big shapes stand only where the map has a box.
// Reads the sim, never writes.
import * as THREE from 'three/webgpu'
import { BLOCKS, D_ROOFS, PEAK } from '../../data/maps/districts'
import { CRYSTAL, ICE, iceDist, isleEdge } from '../../data/maps/isles'
import { heightAt, pathDist } from '../../data/maps/sky-temple-layout'
import { roofH, STYLE } from '../../data/maps/sky-temple'
import type { P3 } from './arch-kit'
import type { Scenery, WorldCtx } from './index'
import { bake, boomMesh, boxesOf, crystal, crystalMaterial, isleCentre, isleStone, nearOnly, Prisms, quads, ring, skin, skinMaterial, weather } from './isle-rock'
import { clock, type N, nz, rng, sstep } from './nature-common'
import { abs, attribute, cameraPosition, cos, cross, float, fract, max, mix, normalize, positionLocal, pow, sin, smoothstep, step, varying, vec2, vec3 } from './nature-tsl'

const TINT = [0x2fb8ff, 0x5a8cff, 0x36e0e8, 0x8f7bff, 0x49c8ff]
/** far = metres toward the outer corner, side = metres across */
const FAR = [-0.755, -0.656] as const
const place = (far: number, side: number): [number, number] => [CRYSTAL.x + FAR[0] * far - FAR[1] * side, CRYSTAL.z + FAR[1] * far + FAR[0] * side]

export function buildCrystal(ctx: WorldCtx): Scenery {
  const group = new THREE.Group(), centre = isleCentre('crystal'), k = { high: 1, medium: 0.7, low: 0.35 }[ctx.tier]
  group.name = 'crystal'

  // light that the big crystals throw on the snow: strength and hue at a place
  const feet = BLOCKS.filter(b => b.style === 'crystal').map(b => ({ x: b.x - Math.sin(b.yaw ?? 0) * Math.sin(b.pitch ?? 0) * b.hy, z: b.z - Math.cos(b.yaw ?? 0) * Math.sin(b.pitch ?? 0) * b.hy, w: 2.6 + b.hy * 0.32, hue: ((b.k ?? 0) * 7) % 5 === 3 ? 1 : ((b.k ?? 0) * 7) % 5 === 2 ? 0 : 0.45 }))
  const cast = (x: number, z: number): [number, number] => {
    let s = 0, h = 0
    for (const f of feet) { const q = sstep(f.w, 0.3, Math.hypot(x - f.x, z - f.z)); s += q; h += q * f.hue }
    return [Math.min(1, s), s > 0 ? h / s : 0]
  }

  // ------------------------------------------------ ground: snow, the clear ice of the lake, trodden path
  const ground = skin('crystal', skinMaterial(vec3(0.24, 0.42, 0.6), 0.16, ({ w, zone, road, nrm, mid, fine, big }) => {
    const V = normalize(cameraPosition.sub(w)), lake = zone.x.add(mid.g.sub(0.5).mul(0.9)).add(fine.g.sub(0.5).mul(0.25))
    // snow: wind ripples, blue hollows, warm where the sun is
    const drift = nz(vec2(w.x.mul(0.045).add(w.z.mul(0.02)), w.z.mul(0.16).sub(w.x.mul(0.07))))
    let c: N = mix(vec3(0.5, 0.62, 0.85), vec3(0.86, 0.91, 0.98), smoothstep(0.32, 0.66, drift.r.mul(0.7).add(big.r.mul(0.36))))
    c = c.mul(mix(float(0.93), float(1.04), fine.r))
    const steep = smoothstep(0.86, 0.72, nrm.y.add(mid.g.sub(0.5).mul(0.24)))
    c = mix(c, mix(vec3(0.2, 0.28, 0.42), vec3(0.5, 0.62, 0.78), nz(vec2(w.x.add(w.z).mul(0.05), w.y.mul(0.3))).r).mul(mix(float(0.75), float(1.2), fine.g)), steep.mul(0.75))
    const way = smoothstep(1.8, 1.2, road.add(big.g.sub(0.5).mul(1.3)).add(fine.g.sub(0.5).mul(0.4)))
    c = mix(c, mix(vec3(0.38, 0.43, 0.55), vec3(0.62, 0.68, 0.78), fine.g.mul(0.7).add(mid.r.mul(0.4))), way.mul(0.75))
    // wind crust: long curved ridges with a blue lee side, and spots where old blue ice looks through
    const wave = nz(vec2(w.x.mul(0.021).add(w.z.mul(0.034)), w.z.mul(0.012).sub(w.x.mul(0.008)))), ridge = fract(wave.r.mul(9).add(mid.g.mul(0.35)))
    c = mix(c, vec3(0.42, 0.56, 0.84), smoothstep(0.55, 0.97, ridge).mul(smoothstep(1, 0.97, ridge)).mul(0.6).mul(steep.oneMinus()))
    c = mix(c, vec3(0.97, 0.99, 1.02), smoothstep(0.14, 0.02, ridge).mul(0.6))
    const bare = smoothstep(0.62, 0.7, big.g.mul(0.6).add(mid.r.mul(0.42)))
    c = mix(c, mix(vec3(0.2, 0.5, 0.74), vec3(0.62, 0.85, 0.96), smoothstep(0.05, 0, abs(mid.g.sub(0.5))).add(fine.g.mul(0.4)).min(1)), bare.mul(0.8))
    // glitter
    const spark = nz(w.xz.mul(1.7)), eye = nz(w.xz.mul(0.9).add(V.xz.mul(0.8)))
    let glow: N = vec3(1.5, 1.7, 2.0).mul(step(0.965, spark.a.mul(0.5).add(eye.a.mul(0.5)))).mul(step(spark.b, 0.16))
    const hue = mix(vec3(0.02, 0.5, 0.52), vec3(0.3, 0.16, 0.75), zone.z), beam = zone.y.mul(zone.y)
    c = mix(c, c.mul(mix(vec3(0.55, 1.05, 1.08), vec3(0.86, 0.72, 1.12), zone.z)), zone.y.mul(0.8))
    glow = glow.add(hue.mul(beam).mul(mix(float(0.35), float(1), drift.r)).mul(sin(clock.mul(0.7).add(w.x.mul(0.2))).mul(0.15).add(0.62)))
    // lake: dark clear ice, cracks at two depths that shift with the eye, snow blown over it
    const on = smoothstep(0.25, -0.25, lake), p = w.xz, at = (d: number): N => p.sub(V.xz.div(V.y.max(0.25)).mul(d))
    const line = (q: N, s: number, wd: number): N => smoothstep(wd, 0, abs(nz(q.mul(s)).g.sub(0.5)))
    const top = max(line(p, 0.03, 0.007), line(p.add(9), 0.052, 0.008).mul(0.7)), low = max(line(at(0.5).add(4), 0.036, 0.022), line(at(0.9), 0.06, 0.018).mul(0.6))
    const bub = nz(at(0.35).mul(0.12)), white = smoothstep(0.2, 0.05, bub.b).mul(step(0.5, bub.a))
    const fres = pow(float(1).sub(max(V.y, 0)), 3)
    let ice: N = mix(vec3(0.015, 0.11, 0.24), vec3(0.06, 0.34, 0.5), nz(at(1.4).mul(0.05)).r)
    ice = ice.add(vec3(0.1, 0.32, 0.42).mul(low)).add(vec3(0.2, 0.36, 0.42).mul(white).mul(0.6))
    ice = mix(ice, vec3(0.5, 0.66, 0.86), fres.mul(0.75))
    ice = mix(ice, vec3(0.88, 0.97, 1.03), top.mul(0.85))
    const dust = smoothstep(0.56, 0.72, drift.r.mul(0.65).add(big.g.mul(0.35)).add(smoothstep(-2.6, 0, lake).mul(0.22)))
    ice = mix(ice, vec3(0.74, 0.83, 0.96), dust.mul(0.85))
    c = mix(c, ice, on)
    // a cold light deep in the lake, below the peak
    glow = glow.mul(on.oneMinus()).add(vec3(0.02, 0.26, 0.42).mul(smoothstep(9, 0, w.xz.sub(vec2(ICE.x, ICE.z)).length())).mul(on).mul(dust.mul(0.8).oneMinus()).mul(sin(clock.mul(0.6)).mul(0.25).add(0.8)))
    return { c, glow, n: vec3(fine.g.sub(0.5).add(drift.r.sub(0.5)), 0, fine.r.sub(0.5).add(drift.g.sub(0.5))).mul(mix(float(0.24), float(0.03), on)) }
  }), (x, z) => [iceDist(x, z), ...cast(x, z), 0])
  group.add(ground.mesh)

  // ------------------------------------------------ the crystals of the map, each with small ones at its foot
  const p = new Prisms(), r = rng(3131)
  for (const { o, b } of boxesOf(ctx, 'crystal', 'crystal')) {
    const i = b.k ?? 0, h = o.half.y * 2 - 0.5, w = o.half.x / 0.84, tint = TINT[(i * 7) % 5]!
    // the box starts 0.7 to 1.2 m under the snow
    const fx = o.c.x - o.ay.x * (o.half.y - 0.5), fy = o.c.y - o.ay.y * (o.half.y - 0.5), fz = o.c.z - o.ay.z * (o.half.y - 0.5)
    p.at(fx, fy, fz, b.yaw ?? 0, b.pitch ?? 0).paint(tint)
    crystal(p, h, w, 0.6, i + 1)
    // a second blade that grows out of the big one, inside its box
    if (h > 7) { p.at(fx, fy, fz, (b.yaw ?? 0) + 0.3, (b.pitch ?? 0) + 0.035).paint(TINT[(i * 7 + 2) % 5]!); p.at(fx + o.ax.x * w * 0.45, fy, fz + o.ax.z * w * 0.45, b.yaw ?? 0, b.pitch ?? 0); crystal(p, h * 0.62, w * 0.62, 0.6, i + 40) }
    const n = 4 + ((r() * 3) | 0)
    for (let c = 0; c < n; c++) {
      const a = (c / n) * 6.283 + r() * 0.8, d = w * (0.95 + r() * 0.45), x = fx + Math.cos(a) * d, z = fz + Math.sin(a) * d, y = heightAt(x, z)
      if (y < -20) continue
      p.at(x, y - 0.15, z, Math.PI / 2 - a, 0.35 + r() * 0.4).paint(TINT[(i * 7 + c) % 5]!)
      crystal(p, 0.55 + r() * 0.75, 0.15 + r() * 0.13, 0.2, i * 13 + c, 5)
    }
  }
  // seedlings in the snow, never higher than a knee
  for (let i = 0, n = 0; i < 900 && n < 74; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 28, x = CRYSTAL.x + Math.cos(a) * d, z = CRYSTAL.z + Math.sin(a) * d
    if (isleEdge(CRYSTAL, x, z) < 1 || iceDist(x, z) < 0.6 || pathDist(x, z) < 2) continue
    const m = 3 + ((r() * 5) | 0)
    for (let c = 0; c < m; c++) {
      const q = r() * 6.283, e = c * 0.12
      p.at(x + Math.cos(q) * e, heightAt(x, z) - 0.1, z + Math.sin(q) * e, q, 0.15 + r() * 0.5).paint(TINT[(n + c) % 5]!)
      crystal(p, 0.25 + r() * 0.4, 0.07 + r() * 0.07, 0.1, n * 7 + c, 5)
    }
    n++
  }

  // the lake breaks at some places: slabs of ice stand up along a line, lower than a step
  for (const [u, v, dir, len] of [[-3.5, -4.5, 0.5, 6], [5, 3.5, 2.2, 5], [-1.5, 6.5, -0.4, 4.5]] as const) for (let i = 0; i < 15; i++) {
    const t = (i / 14 - 0.5) * len, x = ICE.x + u + Math.cos(dir) * t + (r() - 0.5) * 0.5 + Math.sin(t) * 0.4, z = ICE.z + v + Math.sin(dir) * t + (r() - 0.5) * 0.5, w = 0.22 + r() * 0.34
    if (iceDist(x, z) > -0.6) continue
    p.at(x, heightAt(x, z) - 0.05, z, dir + (r() < 0.5 ? 0 : Math.PI) + (r() - 0.5) * 0.7, 0.75 + r() * 0.5).paint(i % 3 ? 0x7fd8ff : 0x4fb0f4)
    p.seed = r()
    const f = Array.from({ length: 5 }, () => 0.7 + r() * 0.5)
    p.loft([ring(5, w, -0.06, 0, j => f[j]!), ring(5, w, 0.05, 0, j => f[j]!)].map(q => q.map(s => [s[0], s[2], s[1]] as P3)))
  }

  // ------------------------------------------------ frozen falls: columns of ice down the terraces and off the rim
  const spike = (x: number, y: number, z: number, len: number, w: number, tint: number): void => {
    p.at(x, y, z, r() * 6).paint(tint)
    p.seed = r()
    const m = 0.55 + r() * 0.2
    p.loft([ring(5, 0.012, -len), ring(5, w * 0.5, -len * m, 0.3, () => 0.8 + r() * 0.4), ring(5, w, -len * 0.12, 0.1, () => 0.85 + r() * 0.3), ring(5, w * 0.92, 0.12)], q => [1.3, 1.1, 1, 1.1][q]!)
  }
  for (const [f0, f1, sw] of [[15.4, 12.0, 4.6], [22.4, 18.9, 3.4]] as const) for (let i = 0; i < 26; i++) {
    // half columns that lie on the slope, thick at the foot
    const s = ((i + r() * 0.7) / 26 - 0.5) * 2 * sw, w = 0.2 + r() * 0.2, pts: P3[] = []
    for (let q = 0; q <= 5; q++) {
      const f = f0 + (f1 - r() * 0.5 - f0) * (q / 5), [x, z] = place(f, s + (r() - 0.5) * 0.12)
      pts.push([x, heightAt(x, z), z])
    }
    p.at(0, 0, 0).paint(i % 3 ? 0x7fd0ff : 0x4aa8f0)
    p.seed = r()
    const sx = -FAR[1], sz = FAR[0]
    p.loft(pts.map((c, q) => {
      const g = w * (0.8 + 0.5 * Math.sin((q / 5) * 2.6)) * (1 + (r() - 0.5) * 0.2), e = q === 0 || q === 5 ? 0.35 : 1
      return [[-1, -0.3], [-0.72, 0.62], [0, 1], [0.72, 0.62], [1, -0.3]].map(([a, u]) => [c[0] + sx * a! * g, c[1] + u! * g * 0.95 * e, c[2] + sz * a! * g] as P3)
    }))
  }
  const rim = (a: number, e: number): P3 => {
    const c = Math.cos(a), s = Math.sin(a), d = 29 + isleEdge(CRYSTAL, CRYSTAL.x + c * 29, CRYSTAL.z + s * 29)
    return [CRYSTAL.x + c * (d - e), heightAt(CRYSTAL.x + c * (d - 1.2), CRYSTAL.z + s * (d - 1.2)), CRYSTAL.z + s * (d - e)]
  }
  // the rim: icicles all round, and three great curtains
  const falls = [Math.atan2(FAR[1], FAR[0]), 0.15, 2.05]
  for (let i = 0; i < 250; i++) {
    const a = (i / 250) * 6.283 + r() * 0.015, c = rim(a, -0.1 - r() * 0.45), near = Math.min(...falls.map(f => Math.abs(Math.atan2(Math.sin(a - f), Math.cos(a - f)))))
    const big = sstep(0.17, 0.05, near)
    if (big < 0.1 && r() < 0.35) continue
    spike(c[0], c[1] - 0.4 - r() * 0.4, c[2], 1.2 + r() * 2.6 + big * (7 + r() * 9), 0.2 + r() * 0.24 + big * 0.36, r() < 0.5 ? 0x7fd0ff : 0x3f9cf0)
  }

  // ------------------------------------------------ icicles under the eaves of the shrine
  for (const f of D_ROOFS) if (f.region === 'crystal') for (let side = 0; side < 4; side++) {
    const x = side < 2, sg = side % 2 ? -1 : 1, n = Math.round((x ? f.hx : f.hz) * 5)
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * 2 - 1, e = Math.max(0, Math.abs(t) - 0.35) / 0.65, up = f.up * e * e * e
      if (r() < 0.25) continue
      spike(f.x + (x ? t * f.hx : sg * (f.hx - 0.06)), f.y + roofH(f, 0) + up - 0.14, f.z + (x ? sg * (f.hz - 0.06) : t * f.hz), 0.18 + r() * r() * 0.75, 0.045 + r() * 0.035, 0xbfe8ff)
    }
  }

  // ------------------------------------------------ the ice steps and the peak
  const snow = new Prisms(), obbs = ctx.level.geo.obbs
  STYLE.forEach((s, i) => {
    if (s !== 'icefloat') return
    const o = obbs[i]!, q = o.half.x, hy = o.half.y, big = q > 2.5, n = 8
    const sq = (g: number, y: number, jit = 0): P3[] => ring(n, 1, y, Math.PI / 8).map(v => [Math.max(-1, Math.min(1, v[0] * 1.1)) * g * (1 - r() * jit), v[1], Math.max(-1, Math.min(1, v[2] * 1.1)) * g * (1 - r() * jit)] as P3)
    p.at(o.c.x, o.c.y, o.c.z).paint(big ? 0x35b4ff : TINT[i % 5]!)
    p.seed = r()
    p.loft([sq(q * 0.8, -hy - 0.25, 0.12), sq(q * 1.0, -hy * 0.4, 0.05), sq(q * 0.99, hy - 0.1), sq(q * 0.93, hy - 0.015)])
    // roots of crystal below
    const m = big ? 15 : 6
    for (let c = 0; c < m; c++) {
      const a = c * 2.4, d = c ? q * 0.72 * Math.sqrt(c / m) : 0, len = (big ? 7.5 : 2.6) * (1.15 - d / q) * (0.7 + r() * 0.5)
      p.at(o.c.x + Math.cos(a) * d, o.c.y - hy + 0.1, o.c.z + Math.sin(a) * d, Math.PI / 2 - a, Math.PI - (d / q) * 0.42).paint(TINT[(i + c) % 5]!)
      crystal(p, len, (big ? 0.85 : 0.42) * (1 - (d / q) * 0.35), 0.15, i * 31 + c)
    }
    // a crown of low blades on the corners of the peak; the middle stays free
    if (big) for (let c = 0; c < 20; c++) {
      const a = Math.PI / 4 + Math.floor(c / 5) * (Math.PI / 2) + (c % 5 - 2) * 0.09, d = q * (1.16 + 0.06 * (c % 2))
      p.at(o.c.x + Math.cos(a) * d, o.c.y + hy - 0.35, o.c.z + Math.sin(a) * d, Math.PI / 2 - a, 0.3 + r() * 0.3).paint(TINT[c % 5]!)
      crystal(p, 0.75 + r() * 0.55, 0.16 + r() * 0.1, 0.2, i * 57 + c, 5)
    }
    snow.at(o.c.x, o.c.y + hy - 0.03, o.c.z).paint(0xe6f0ff, 5)
    snow.loft([sq(q * 0.97, -0.05, 0.1), sq(q * 0.9, 0.035, 0.1)])
  })
  const ice = boomMesh(p.geometry(true), crystalMaterial(), 'crystals', 1.1)
  group.add(ice)

  // ------------------------------------------------ rocks with snow: the lake shore and the rim
  for (let i = 0; i < 74; i++) {
    const a = (i / 74) * 6.283 + r() * 0.06, shore = i % 3 === 0
    let x: number, z: number, w: number
    if (shore) {
      let d = 9
      while (d < 16 && iceDist(ICE.x + Math.cos(a) * d, ICE.z + Math.sin(a) * d) < 0.7) d += 0.25
      x = ICE.x + Math.cos(a) * d; z = ICE.z + Math.sin(a) * d; w = 0.22 + r() * 0.35
      if (pathDist(x, z) < 2) continue
    } else { const c = rim(a, 0.35 + r() * 0.5); x = c[0]; z = c[2]; w = 0.5 + r() * 0.7 }
    const f = Array.from({ length: 7 }, () => 0.75 + r() * 0.45), y = heightAt(x, z)
    if (y < -20) continue
    snow.at(x, y - 0.1, z, r() * 6).paint(0x7a88a8, 5, 0.75 + r() * 0.4)
    const hh = shore ? w * 0.8 : 0.3 + r() * 0.3, deep = shore ? 0.2 : 1.6 + r()
    snow.loft([ring(7, w * 0.8, -deep, 0, j => f[j]!), ring(7, w * 1.1, -0.05, 0, j => f[j]!), ring(7, w * 0.95, hh * 0.65, 0.1, j => f[j]!), ring(7, w * 0.55, hh, 0.25, j => f[j]!)], j => [0.5, 0.85, 1, 1.15][j]!)
  }
  // drifts: long low waves of snow, steep on the lee side
  for (let i = 0, n = 0; i < 600 && n < 64; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 27, x = CRYSTAL.x + Math.cos(a) * d, z = CRYSTAL.z + Math.sin(a) * d
    if (isleEdge(CRYSTAL, x, z) < 1.8 || iceDist(x, z) < 1.2 || pathDist(x, z) < 1.8) continue
    const l = 1.1 + r() * 1.7, w = 0.45 + r() * 0.55, h = 0.12 + r() * 0.13, yaw = -0.6 + (r() - 0.5) * 0.7, c = Math.cos(yaw), s = Math.sin(yaw), rows: P3[][] = []
    for (let q = 0; q <= 6; q++) {
      const t = (q / 6) * 2 - 1, g = Math.max(0.03, 1 - t * t), bow = t * t * w * 0.3
      rows.push([[-2.0, -0.1], [-0.9, 0.55], [0.1, 1], [0.6, 0.62], [1.15, -0.1]].map(([k2, y]) => { const e = k2! * w * g ** 0.6 + bow, X = x + c * t * l + s * e, Z = z - s * t * l + c * e; return [X, heightAt(X, Z) + (y! > 0 ? y! * h * g : -0.1), Z] as P3 }))
    }
    snow.at(0, 0, 0).paint(0xdfe9fb, 5, 1.05)
    snow.loft(rows)
    n++
  }
  group.add(boomMesh(bake(snow.geometry(), 'warm', () => 0), isleStone('snow'), 'snow stone', 0.3))

  // ------------------------------------------------ shards that hang and turn round the peak
  {
    const s = new Prisms()
    s.at(0, 0, 0).paint(0xffffff)
    s.seed = 0.4
    s.loft([ring(5, 0.02, -1), ring(5, 0.27, -0.15, 0, j => 0.8 + (j % 3) * 0.15), ring(5, 0.24, 0.25, 0.2, j => 1 - (j % 2) * 0.15), ring(5, 0.02, 0.85)])
    const src = s.geometry(true), g = new THREE.InstancedBufferGeometry(), n = Math.round(130 * k)
    for (const a of ['position', 'normal', 'color', 'info']) g.setAttribute(a, src.getAttribute(a))
    g.setIndex(src.getIndex())
    const A = new Float32Array(n * 4), B = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      // most of them make a slow ring round the peak, some hang over the terraces
      const halo = i % 4 > 0, a = r() * 6.283, d = halo ? 5.2 + r() * r() * 9 : 9 + r() * 20
      A.set([halo ? PEAK.x : CRYSTAL.x, (halo ? PEAK.y + 1.5 + (r() - 0.5) * 7 : CRYSTAL.y + 6 + r() * 12), halo ? PEAK.z : CRYSTAL.z, 0.25 + r() ** 3 * 1.25], i * 4)
      B.set([a, d, (halo ? 0.05 : 0.012) * (0.7 + r() * 0.6), r()], i * 4)
    }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4))
    g.instanceCount = n
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(PEAK.x, PEAK.y, PEAK.z), 34)
    const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), t = clock, an = iB.x.add(t.mul(iB.z)), sp = t.mul(iB.w.mul(0.5).add(0.2)).add(iB.w.mul(40))
    const ax = normalize(vec3(iB.w.sub(0.5), 1.4, fract(iB.w.mul(7)).sub(0.5))), v = positionLocal.mul(iA.w)
    const turned = v.mul(cos(sp)).add(cross(ax, v).mul(sin(sp))).add(ax.mul(ax.dot(v)).mul(cos(sp).oneMinus()))
    const at = iA.xyz.add(vec3(cos(an).mul(iB.y), sin(t.mul(0.5).add(iB.w.mul(30))).mul(0.5), sin(an).mul(iB.y)))
    const m = crystalMaterial(at.add(turned))
    // the light inside takes its colour from the place in the ring
    const hue: N = varying(iB.w)
    m.colorNode = (m.colorNode as N).mul(mix(vec3(0.3, 0.75, 1.1), vec3(0.6, 0.55, 1.15), hue))
    m.emissiveNode = (m.emissiveNode as N).mul(mix(vec3(0.15, 0.7, 1.1), vec3(0.5, 0.4, 1.2), hue)).add(vec3(0.03, 0.1, 0.16))
    const mesh = new THREE.Mesh(g, m)
    mesh.name = 'shards'
    group.add(mesh)
  }

  // ------------------------------------------------ aurora: three curtains high over the peak
  {
    const pos: number[] = [], uv: number[] = [], id: number[] = [], idx: number[] = [], NX = 72, NY = 5
    for (let q = 0; q < 3; q++) for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
      const t = i / NX, a = -2.6 + t * (3.6 - q * 0.5) + q * 1.25, d = 15 + q * 7 + 5 * Math.sin(t * 7 + q * 2)
      pos.push(PEAK.x + Math.cos(a) * d, PEAK.y + 5 + q * 4 + 3.5 * Math.sin(t * 5 + q) + (j / NY) * (13 + q * 3), PEAK.z + Math.sin(a) * d)
      uv.push(t, j / NY)
      id.push(q)
      if (i < NX && j < NY) { const b = q * (NX + 1) * (NY + 1) + i * (NY + 1) + j; idx.push(b, b + 1, b + NY + 1, b + 1, b + NY + 2, b + NY + 1) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setAttribute('band', new THREE.Float32BufferAttribute(id, 1))
    g.setIndex(idx)
    g.computeBoundingSphere()
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })
    const u: N = attribute('uv', 'vec2'), q: N = attribute('band', 'float'), t = clock
    const wv = sin(u.x.mul(16).add(t.mul(0.35)).add(q.mul(2))).add(sin(u.x.mul(29).sub(t.mul(0.5))).mul(0.5))
    m.positionNode = positionLocal.add(vec3(wv.mul(0.9), sin(u.x.mul(9).add(t.mul(0.25))).mul(1.1), wv.mul(-0.7)))
    const s = u.x.mul(1.5).add(q.mul(0.37)), ray = nz(vec2(s.add(t.mul(0.006)), 0.13)).g.mul(0.6).add(nz(vec2(s.mul(2.7).sub(t.mul(0.011)), 0.57)).g.mul(0.4)), soft = nz(vec2(s.mul(0.4).add(t.mul(0.004)), u.y.mul(0.05))).r
    const y = u.y.sub(soft.sub(0.5).mul(0.16)), body = smoothstep(0.0, 0.1, y).mul(pow(float(1).sub(y).max(0), 1.7)), ends = smoothstep(0, 0.16, u.x).mul(smoothstep(1, 0.84, u.x))
    m.colorNode = mix(mix(vec3(0.12, 1.25, 0.72), vec3(0.1, 0.75, 1.25), smoothstep(0.05, 0.4, y)), vec3(0.75, 0.3, 1.2), smoothstep(0.35, 0.8, y)).mul(ray.mul(0.8).add(0.65))
    m.opacityNode = body.mul(ends).mul(smoothstep(0.3, 0.62, ray).mul(0.7).add(0.3)).mul(smoothstep(0.2, 0.5, soft)).mul(0.95)
    const mesh = new THREE.Mesh(g, m)
    mesh.name = 'aurora'
    mesh.renderOrder = 1
    group.add(mesh)
  }

  // ------------------------------------------------ air: flakes, and thin veils of snow that run over the ground
  const veil = (() => {
    const n = Math.round(34 * k), a: number[] = [], b: number[] = []
    for (let i = 0; i < n; i++) {
      const q = r() * 6.283, d = Math.sqrt(r()) * 25, x = CRYSTAL.x + Math.cos(q) * d, z = CRYSTAL.z + Math.sin(q) * d
      a.push(x, heightAt(x, z) + 0.55, z, 5 + r() * 5); b.push(r(), r(), r(), 0)
    }
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const A: N = attribute('iA', 'vec4'), B: N = attribute('iB', 'vec4'), c: N = attribute('position', 'vec3'), life = fract(clock.mul(B.x.mul(0.05).add(0.09)).add(B.y)), run = life.sub(0.5).mul(9)
    const to = cameraPosition.xz.sub(A.xz), sd = normalize(vec3(to.y, 0, to.x.negate()))
    m.positionNode = A.xyz.add(vec3(run.mul(0.83), 0, run.mul(0.56))).add(sd.mul(c.x.mul(A.w))).add(vec3(0, c.y.mul(1.5), 0))
    const q: N = varying(c.xy), o: N = varying(sin(life.mul(3.1416)).mul(smoothstep(2, 6, to.length()))), e: N = varying(B.z)
    const f = nz(vec2(q.x.mul(0.5).add(e.mul(7)).sub(clock.mul(0.05)), q.y.mul(0.12).add(e)))
    m.colorNode = vec3(0.92, 0.97, 1.05)
    m.opacityNode = smoothstep(0.42, 0.75, f.r).mul(smoothstep(0.5, 0.15, abs(q.x))).mul(smoothstep(0.5, 0.1, abs(q.y))).mul(o).mul(0.5)
    const mesh = new THREE.Mesh(quads(a, b, centre, 40), m)
    mesh.name = 'veil'
    mesh.renderOrder = 3
    return mesh
  })()
  const air = [weather('snow', Math.round(900 * k), 'crystal'), veil]
  group.add(...air)
  const cull = nearOnly('crystal', air, 60)
  return {
    group,
    update(f) {
      cull(f.camera.position)
      ice.castShadow = Math.hypot(f.camera.position.x - CRYSTAL.x, f.camera.position.z - CRYSTAL.z) < 75
    },
    terrainChanged: ground.sync,
  }
}
