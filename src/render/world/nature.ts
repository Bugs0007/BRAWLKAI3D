// NATURE: ground, meadow, trees, rocks, water and the rim of the island. The parts live in nature-*.ts.
// This file decides where things stand and passes the frame on.
import * as THREE from 'three/webgpu'
import { HILL, heightAt, POND, WATER_Y } from '../../data/maps/sky-temple-layout'
import type { Ground, WorldCtx } from './index'
import { buildAir, puffs } from './nature-air'
import { buildCliff } from './nature-cliff'
import { bakeZones, clock, GroundMap, instances, Mesher, place, rimPoint, rng, stoneMaterial, type Zones } from './nature-common'
import { buildGrass } from './nature-grass'
import { buildGround } from './nature-ground'
import { buildPlants, type Planting, type Spot } from './nature-trees'
import { buildWater, fallGeometry, fallMaterial, waterY } from './nature-water'
import { vec3 } from './nature-tsl'

const GIANT = { x: 44, z: -14 }

function planting(map: GroundMap, zones: Zones): Planting {
  const r = rng(2026)
  const taken: [number, number, number][] = [[GIANT.x, GIANT.z, 6]]
  const free = (x: number, z: number, gap: number, keep: boolean): boolean => {
    if (taken.some(t => Math.hypot(t[0] - x, t[1] - z) < gap + t[2])) return false
    if (keep) taken.push([x, z, gap])
    return true
  }
  const spot = (x: number, z: number, s: number): Spot => ({ x, z, y: map.at(x, z), s, yaw: r() * 6.283 })
  const clear = (x: number, z: number, m: number): boolean => zones.path(x, z) > 1.7 + m && zones.bed(x, z) > m && zones.court(x, z) > m
  const greens = [0x5f9c2c, 0x4a8a2e, 0x86ad2e, 0x3f7d3a, 0xa9b534]
  const p: Planting = { trees: [], pines: [], bushes: [], ferns: [], reeds: [], lilies: [], giant: { x: GIANT.x, z: GIANT.z, y: heightAt(GIANT.x, GIANT.z) } }
  const tree = (x: number, z: number, s: number, pink = r() < 0.16): void => {
    if (!clear(x, z, 1.2) || zones.edge(x, z) < 1.6 || !free(x, z, 2.1 * s, true)) return
    const c = new THREE.Color(pink ? 0xf2a5c3 : greens[(r() * greens.length) | 0]!)
    c.multiplyScalar(0.9 + r() * 0.2)
    p.trees.push({ ...spot(x, z, s), tint: c, pink })
  }
  // framed on purpose: beside the pond, on the hill flank, at both sides of the village gate
  for (const [x, z, s, k] of [[-46.5, -1.5, 1.2, 0], [-27.5, 16.5, 1.15, 1], [-44, 15.5, 1.05, 0], [-24.5, -12, 1.1, 0], [-22.5, 24, 1.2, 0], [27, 20.5, 1.2, 0], [24.5, -20.5, 1.1, 1], [-22, -27, 1.05, 1], [27.5, 10.5, 1, 1]] as const) tree(x, z, s, k === 1)
  for (let i = 0; i < 900 && p.trees.length < 46; i++) {
    const a = r() * 6.283, q = 26 + Math.sqrt(r()) * 28, x = Math.cos(a) * q, z = Math.sin(a) * q
    if (zones.edge(x, z) > 15 || (Math.abs(x) < 27 && z > 24 && z < 47)) continue
    if (Math.hypot(x - HILL.x, z - HILL.z) < HILL.top + 3) continue
    tree(x, z, 0.8 + r() * 0.5)
  }
  for (let i = 0; i < 700 && p.pines.length < 44; i++) {
    const a = r() * 6.283, q = rimPoint(Math.cos(a) * 50, Math.sin(a) * 50, 1.5 + r() * 5)
    if (!clear(q[0], q[1], 1) || !free(q[0], q[1], 1.1, true)) continue
    p.pines.push(spot(q[0], q[1], 0.7 + r() * 0.75))
  }
  for (let i = 0; i < 900 && p.bushes.length < 95; i++) {
    const a = r() * 6.283, q = 22 + Math.sqrt(r()) * 32, x = Math.cos(a) * q, z = Math.sin(a) * q
    if (!clear(x, z, 0.7) || zones.edge(x, z) < 1 || (Math.abs(x) < 25 && z > 26 && z < 50) || !free(x, z, 0.1, false)) continue
    const c = new THREE.Color(greens[(r() * greens.length) | 0]!).multiplyScalar(0.85)
    p.bushes.push({ ...spot(x, z, 0.7 + r() * 0.8), tint: c })
  }
  for (let i = 0; i < 900 && p.ferns.length < 170; i++) {
    const t = p.trees[(r() * p.trees.length) | 0]!, a = r() * 6.283, d = 0.7 + r() * 2.6, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d
    if (clear(x, z, 0.3) && zones.edge(x, z) > 0.8) p.ferns.push(spot(x, z, 0.7 + r() * 0.7))
  }
  for (let i = 0; i < 2500 && p.reeds.length < 64; i++) {
    const x = -50 + r() * 28, z = -44 + r() * 64, b = zones.bed(x, z)
    if (b < -0.55 || b > 0.35 || (z < -5 && r() < 0.75) || zones.path(x, z) < 3 || zones.edge(x, z) < 2 || Math.sin(x * 0.8) + Math.cos(z * 0.9) < 0.35) continue
    p.reeds.push({ ...spot(x, z, 0.65 + r() * 0.5) })
  }
  for (let i = 0; i < 400 && p.lilies.length < 26; i++) {
    const a = r() * 6.283, d = 0.35 + r() * 0.5, x = POND.x + Math.cos(a) * POND.rx * d, z = POND.z + Math.sin(a) * POND.rz * d
    if (map.at(x, z) > WATER_Y - 0.15 || !free(x, z, 0.75, true)) continue
    p.lilies.push({ x, z, y: WATER_Y, s: 0.85 + r() * 0.6, yaw: r() * 6.283 })
  }
  return p
}

function rocks(map: GroundMap, zones: Zones): THREE.Group {
  const g = new THREE.Group(), r = rng(515)
  const shape = (seed: number): THREE.BufferGeometry => { const m = new Mesher(); m.rock(rng(seed), [0, 0, 0], [1, 1, 1], [1, 1, 1], 1, 10); return m.geometry() }
  const big: { m: THREE.Matrix4; c: THREE.Color }[][] = [[], []], pebbles: { m: THREE.Matrix4; c: THREE.Color }[] = []
  const col = (): THREE.Color => { const k = 0.3 + r() * 0.14, w = r(); return new THREE.Color(k * (1 + w * 0.12), k, k * (1.14 - w * 0.2)) }
  const cluster = (x: number, z: number, s: number, n: number): void => {
    for (let i = 0; i < n; i++) {
      const q = i ? s * (0.35 + r() * 0.35) : s, a = r() * 6.283, d = i ? s * (0.9 + r() * 0.8) : 0, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d
      big[i % 2]!.push({ m: place(X, map.at(X, Z) + q * 0.12, Z, r() * 6.28, q * (0.9 + r() * 0.4), q * (0.6 + r() * 0.35), q * (0.8 + r() * 0.3), (r() - 0.5) * 0.4, (r() - 0.5) * 0.4), c: col() })
    }
  }
  // outer meadow only: a stone you can walk through must not stand where people fight
  for (let i = 0, k = 0; i < 500 && k < 20; i++) {
    const a = r() * 6.283, q = 30 + r() * 24, x = Math.cos(a) * q, z = Math.sin(a) * q
    if (zones.edge(x, z) < 1.2 || zones.edge(x, z) > 9 || zones.path(x, z) < 3 || zones.bed(x, z) < 0.6 || zones.court(x, z) < 2) continue
    cluster(x, z, 0.6 + r() * 0.8, 2 + ((r() * 3) | 0))
    k++
  }
  for (let i = 0, k = 0; i < 4000 && k < 90; i++) { // bank stones, small
    const x = -54 + r() * 34, z = -46 + r() * 64, b = zones.bed(x, z)
    if (b < -0.6 || b > 0.5 || zones.edge(x, z) < 1.5 || zones.path(x, z) < 1.4) continue
    const s = 0.16 + r() * r() * 0.5
    big[k % 2]!.push({ m: place(x, map.at(x, z) + s * 0.15, z, r() * 6.28, s * 1.2, s * 0.75, s, 0, 0), c: col() })
    k++
  }
  for (let i = 0, k = 0; i < 14000 && k < 620; i++) { // pebbles where the path meets the grass
    const x = (r() - 0.5) * 212, z = (r() - 0.5) * 212, p = zones.path(x, z)
    if (p < 0.9 || p > 2.1 || zones.court(x, z) < 0.3 || zones.bed(x, z) < 0.5 || zones.edge(x, z) < 1) continue
    const s = 0.05 + r() * r() * 0.12
    pebbles.push({ m: place(x, map.at(x, z) + s * 0.2, z, r() * 6.28, s * 1.2, s * 0.8, s), c: col().multiplyScalar(1.2) })
    k++
  }
  const mat = stoneMaterial(0.85), plain = stoneMaterial(0)
  g.add(instances(shape(21), mat, big[0]!, true), instances(shape(22), mat, big[1]!, true))
  const m = new Mesher(); m.rock(rng(5), [0, 0, 0], [1, 1, 1], [1, 1, 1], 0, 5)
  g.add(instances(m.geometry(), plain, pebbles, false))
  return g
}

export function buildNature(ctx: WorldCtx): Ground {
  const group = new THREE.Group()
  group.name = 'nature'
  const hf = ctx.level.geo.hf
  const zones = bakeZones()
  const map = new GroundMap(hf)
  const ground = buildGround(hf, map, zones)
  const meadow = buildGrass(ctx, map, zones)
  const plan = planting(map, zones)
  const nearRock = rocks(map, zones)
  const flora = buildPlants(ctx.atmosphere, plan), water = buildWater(map, ctx.atmosphere)
  group.add(ground.mesh, meadow.group, flora.group, nearRock, buildCliff(), water.mesh)
  // the two ends of the stream fall off the island
  const ends = [[-33.8, -45.5], [-56.2, 9.3]] as const
  const falls = ends.map(([x, z]) => { const p = rimPoint(x, z, 0.25), d = Math.hypot(x, z); return { x: p[0], z: p[1], y: waterY(p[0], p[1]) + 0.02, dx: x / d, dz: z / d, w: 3.4, drop: 52, out: 1.7 } })
  const curtain = new THREE.Mesh(fallGeometry(falls), fallMaterial())
  curtain.frustumCulled = false
  curtain.renderOrder = 2
  const r = rng(99)
  const mist = falls.flatMap(f => Array.from({ length: 9 }, (_, i) => ({ x: f.x + f.dx * 3 + (r() - 0.5) * 6, z: f.z + f.dz * 3 + (r() - 0.5) * 6, y: f.y - (i < 2 ? 2 : 14 + i * 4.5), size: i < 2 ? 4 : 9 + i * 1.6, tall: 0.8, alpha: i < 2 ? 0.16 : 0.4, seed: r(), drift: 1 })))
  group.add(curtain, puffs(mist, vec3(0.95, 0.98, 1.02), vec3(0.62, 0.74, 0.9)))
  const near = plan.trees.filter(t => Math.hypot(t.x, t.z) < 42).slice(0, 9)
  group.add(buildAir(ctx.atmosphere, ctx.tier, plan.giant, near.map(t => ({ x: t.x + 1.5, y: t.y - 1, z: t.z + 1.5, w: 5 * t.s, h: 15 }))))
  return {
    group,
    terrain: ground.mesh,
    live: { map, zones, plants: flora.plants, waves: water.waves },
    update(f) {
      clock.value += f.dt
      meadow.update(f)
    },
    terrainChanged() {
      map.sync()
      ground.sync()
    },
  }
}
