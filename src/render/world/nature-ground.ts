// The walkable surface: meadow, paths, stream bed, and the stone court with its emblem. Vertices are the sim's own.
import * as THREE from 'three/webgpu'
import { abs, atan, attribute, cameraPosition, clamp as sclamp, cos, float, floor, fract, hash, max, min, mix, positionWorld, sin, smoothstep, step, texture, transformNormalToView, uniform, vec2, vec3 } from './nature-tsl'
import { COURT, edgeDist, paved, SIZE, TERRACE } from '../../data/maps/sky-temple-layout'
import { ARENA, RING, SQUARE } from '../../data/maps/isles'
import type { Heightfield } from '../../sim/physics/geom'
import { marks } from './react-field'
import { reactSurface } from './react-look'
import { biome, clock, GroundMap, isleAt, ISLES, meadow, type N, nz, rimPoint, zoneNode, type Zones } from './nature-common'

/** Emblem radius in metres. Ring stones go on to RINGS. */
const EMBLEM = 4.3
const RINGS = 9.4

/** Original motif: four element swirls that chase each other inside a ring. R = light inlay, G = dark inlay, B = quarter tint. */
function emblemTexture(): THREE.CanvasTexture {
  const S = 1024, c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, S, S)
  g.translate(S / 2, S / 2)
  const R = S / 2
  g.lineCap = g.lineJoin = 'round'
  // each quarter keeps its tint in blue: 60, 120, 180, 240
  for (let q = 0; q < 4; q++) {
    g.save()
    g.rotate((q * Math.PI) / 2)
    const tint = 60 * (q + 1)
    // big comma swirl: fat head near the rim, tail wraps to the centre
    const body = (grow: number, fill: string): void => {
      const pts: [number, number][] = []
      const back: [number, number][] = []
      for (let i = 0; i <= 60; i++) {
        const t = i / 60
        const a = -0.35 + t * 2.5
        const r = R * (0.66 - 0.55 * t ** 0.85)
        const w = R * (0.155 * Math.sin(Math.PI * Math.min(1, t * 0.82 + 0.18)) ** 0.8) * (1 - t * 0.55) + grow
        pts.push([Math.cos(a) * (r + w), Math.sin(a) * (r + w)])
        back.push([Math.cos(a) * (r - w), Math.sin(a) * (r - w)])
      }
      g.beginPath()
      for (const p of pts) g.lineTo(...p)
      for (const p of back.reverse()) g.lineTo(...p)
      g.closePath()
      g.fillStyle = fill
      g.fill()
      g.beginPath()
      g.arc(Math.cos(-0.35) * R * 0.66, Math.sin(-0.35) * R * 0.66, R * 0.125 + grow, 0, 7)
      g.fill()
    }
    body(9, 'rgb(255,0,0)')
    body(0, `rgb(0,255,${tint})`)
    // element mark in the head
    const hx = Math.cos(-0.35) * R * 0.66, hy = Math.sin(-0.35) * R * 0.66
    g.translate(hx, hy)
    g.rotate(-0.35 + Math.PI / 2)
    g.strokeStyle = g.fillStyle = 'rgb(255,0,0)'
    g.lineWidth = 11
    const k = R * 0.075
    g.beginPath()
    if (q === 0) { // flame
      g.moveTo(0, -k * 1.15); g.bezierCurveTo(k * 1.1, -k * 0.1, k * 0.9, k, 0, k); g.bezierCurveTo(-k * 0.9, k, -k * 0.9, 0, -k * 0.2, -k * 0.25); g.closePath(); g.fill()
    } else if (q === 1) { // wave
      for (const o of [-0.5, 0.35]) { g.moveTo(-k, k * o); g.bezierCurveTo(-k * 0.4, k * (o - 0.9), k * 0.1, k * (o + 0.9), k, k * o) }
      g.stroke()
    } else if (q === 2) { // stone
      g.moveTo(-k, k * 0.8); g.lineTo(-k * 0.35, -k * 0.7); g.lineTo(k * 0.2, k * 0.05); g.lineTo(k * 0.5, -k * 0.4); g.lineTo(k, k * 0.8); g.closePath(); g.fill()
    } else { // wind
      for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 8.5; g.lineTo(Math.cos(a) * k * (1.05 - t * 0.9), Math.sin(a) * k * (1.05 - t * 0.9)) }
      g.stroke()
    }
    g.restore()
  }
  // rims, compass points, beads
  g.strokeStyle = 'rgb(255,0,0)'
  g.lineWidth = 15
  for (const r of [0.96, 0.845]) { g.beginPath(); g.arc(0, 0, R * r, 0, 7); g.stroke() }
  g.fillStyle = 'rgb(255,0,0)'
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, major = i % 6 === 0
    g.save(); g.rotate(a); g.translate(R * 0.902, 0)
    g.beginPath()
    if (major) { g.moveTo(R * 0.036, 0); g.lineTo(0, R * 0.03); g.lineTo(-R * 0.036, 0); g.lineTo(0, -R * 0.03) } else g.arc(0, 0, R * 0.009, 0, 7)
    g.fill(); g.restore()
  }
  g.beginPath(); g.arc(0, 0, R * 0.062, 0, 7); g.fill()
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = 8
  return t
}

type Stone = { edge: N; id: N; dir: N }
/** rows of flagstones with uneven lengths. edge = metres to the joint */
function flags(p: N, rowH: number, len: number): Stone {
  const wob = nz(p.mul(0.05)).rg.sub(0.5).mul(0.16)
  const q = p.add(wob)
  const row = floor(q.y.div(rowH))
  const fy = q.y.sub(row.mul(rowH))
  const u = q.x.div(len).add(hash(row.add(91)).mul(7))
  const k = floor(u)
  const cut = (i: N): N => i.add(hash(i.add(row.mul(57)).add(1000)).sub(0.5).mul(0.55))
  const a = cut(k), b = cut(k.add(1))
  const under = step(u, a), over = step(b, u)
  const kk = k.sub(under).add(over)
  const lo = cut(kk), hi = cut(kk.add(1))
  const dl = u.sub(lo).mul(len), dh = hi.sub(u).mul(len), dy0 = fy, dy1 = float(rowH).sub(fy)
  const ex = min(dl, dh), ey = min(dy0, dy1)
  const dir = mix(vec2(0, step(dy1, dy0).mul(2).sub(1)), vec2(step(dh, dl).mul(2).sub(1), 0), step(ex, ey))
  return { edge: min(ex, ey), id: hash(kk.mul(13).add(row.mul(131)).add(5000)), dir }
}
/** stones in rings around the emblem */
function ringStones(p: N): Stone {
  const r = p.length(), w = (RINGS - EMBLEM) / 4
  const ring = floor(r.sub(EMBLEM).div(w))
  const fr = r.sub(EMBLEM).sub(ring.mul(w))
  const n = floor(ring.mul(w).add(EMBLEM + w / 2).mul(6.2832 / 2.1))
  const a = atan(p.y, p.x).div(6.28318).add(0.5).add(hash(ring.add(7)).mul(0.13)).mul(n)
  const i = floor(a), fa = fract(a)
  const arc = r.mul(6.28318).div(n)
  const e1 = min(fa, fa.oneMinus()).mul(arc), e2 = min(fr, float(w).sub(fr))
  const rad = p.div(max(r, 0.01)), tan = vec2(rad.y.negate(), rad.x)
  const dir = mix(rad.mul(step(w / 2, fr).mul(2).sub(1)), tan.mul(step(0.5, fa).mul(2).sub(1)), step(e1, e2))
  return { edge: min(e1, e2), id: hash(i.mod(n).add(ring.mul(61)).add(900)), dir }
}

type Paved = { x: number; z: number; hx: number; hz: number; emblem?: boolean; round?: boolean; /** the pavement ends in the meadow, not at a wall */ soft?: boolean }
function courtMaterial(B: Paved): THREE.Material {
  const emblem = B.emblem === true
  const m = new THREE.MeshLambertNodeMaterial()
  const w: N = positionWorld
  const p: N = vec2(w.x.sub(B.x), w.z.sub(B.z))
  const r = p.length()
  const lowF = nz(p.mul(0.021)), mid = nz(p.mul(0.11).add(0.3)), fine = nz(p.mul(0.6))
  // border of long kerb slabs
  const toEdge = B.round ? float(B.hx).sub(r) : min(float(B.hx).sub(abs(p.x)), float(B.hz).sub(abs(p.y)))
  const side = step(float(B.hx).sub(abs(p.x)), float(B.hz).sub(abs(p.y)))
  const along = B.round ? atan(p.y, p.x).mul(B.hx) : mix(p.x, p.y, side)
  const kerb = flags(vec2(along, toEdge), 1.15, 3.1)
  const body = flags(emblem ? vec2(p.x.add(0.6), p.y.add(0.55)) : p.yx, 1.55, 2.25)
  const inKerb = step(toEdge, B.round ? 1.1 : 1.15)
  let edge: N = mix(body.edge, kerb.edge, inKerb), id: N = mix(body.id, kerb.id.add(0.13), inKerb)
  let dir: N = mix(body.dir, vec2(0, 0), inKerb)
  let inlay: N = vec3(0), inEmblem: N = float(0), inRing: N = float(0)
  if (emblem) {
    const ring = ringStones(p)
    inRing = step(r, RINGS)
    edge = mix(min(edge, r.sub(RINGS).abs()), ring.edge, inRing)
    id = mix(id, ring.id, inRing)
    dir = mix(dir, ring.dir, inRing)
    inEmblem = step(r, EMBLEM)
    inlay = (texture(emblemTexture(), p.div(EMBLEM * 2).add(0.5)) as N).rgb.mul(inEmblem)
    edge = mix(edge, float(EMBLEM).sub(r), inEmblem)
    id = mix(id, 0.55, inEmblem)
    dir = mix(dir, vec2(0), inEmblem)
  }
  const worn = fine.g.sub(0.5).mul(0.05).add(mid.g.sub(0.5).mul(0.05))
  const e = edge.add(worn)
  const joint = smoothstep(0.045, 0.02, e)
  const lip = smoothstep(0.14, 0.05, e)
  // stone colour: warm sand to cool grey, each slab its own tone, soft stains
  let c: N = mix(vec3(0.4, 0.335, 0.25), vec3(0.34, 0.32, 0.3), smoothstep(0.35, 0.75, lowF.r))
  c = mix(c, vec3(0.5, 0.4, 0.27), step(0.78, id).mul(0.55))
  c = mix(c, vec3(0.27, 0.28, 0.31), step(id, 0.2).mul(0.6))
  c = c.mul(float(0.83).add(hash(id.mul(977)).mul(0.32)))
  if (emblem) c = mix(c, c.mul(vec3(0.86, 0.9, 1.02)), inRing.mul(inEmblem.oneMinus()).mul(step(fract(r.sub(EMBLEM).div((RINGS - EMBLEM) / 2)), 0.5)))
  c = c.mul(mix(float(0.84), float(1.13), mid.r)).mul(mix(float(0.95), float(1.05), fine.g))
  const crack = smoothstep(0.022, 0.0, abs(mid.g.sub(0.5))).mul(smoothstep(0.62, 0.75, lowF.g)).mul(0.35)
  c = c.mul(float(1).sub(crack))
  c = mix(c, c.mul(1.28), lip.mul(joint.oneMinus()).mul(0.55)) // worn light edge
  if (emblem) {
    // four tints of glazed stone with a pale gold inlay
    const b = inlay.b.mul(255 / 60)
    const tint = mix(mix(vec3(0.42, 0.1, 0.045), vec3(0.05, 0.2, 0.36), step(1.5, b)), mix(vec3(0.16, 0.26, 0.09), vec3(0.42, 0.44, 0.42), step(3.5, b)), step(2.5, b))
    const wear = smoothstep(0.25, 0.75, mid.r.mul(0.6).add(fine.g.mul(0.5)))
    c = mix(c, vec3(0.2, 0.185, 0.2).mul(mix(float(0.85), float(1.2), mid.r)), inEmblem.mul(step(r, EMBLEM * 0.96)).mul(0.82))
    c = mix(c, tint.mul(mix(float(0.8), float(1.25), mid.g)), inlay.g.mul(float(0.95).sub(wear.mul(0.3))))
    c = mix(c, vec3(0.72, 0.52, 0.22).mul(mix(float(0.75), float(1.15), fine.g)), inlay.r.mul(float(0.98).sub(wear.mul(0.35))))
  }
  // joints: earth, and moss and grass near the border
  const lush = smoothstep(6.5, 0.4, toEdge.add(mid.r.sub(0.5).mul(7)))
  c = mix(c, mix(vec3(0.115, 0.09, 0.07), meadow(w.xz).mul(0.75), lush), joint)
  c = mix(c, meadow(w.xz).mul(0.9), smoothstep(0.62, 0.8, mid.g.add(lush.mul(0.32)).add(joint.mul(0.1))).mul(lush).mul(0.7))
  if (B.soft) c = mix(c, meadow(w.xz).mul(mix(float(0.7), float(1), fine.g)), smoothstep(0.02, -0.12, toEdge.add(fine.g.sub(0.5).mul(0.3))))
  // crater: broken slab, then soil
  const dig = attribute('dig', 'float') as N
  const rs = reactSurface(c, marks(w.xz), w.xz, mid, fine, { puddle: true, crack: true })
  c = soil(rs.c, dig, w, mid, fine)
  m.colorNode = c
  m.emissiveNode = rs.glow
  const nrm: N = attribute('normal', 'vec3')
  const tilt = vec2(hash(id.mul(311)).sub(0.5), hash(id.mul(733)).sub(0.5)).mul(0.05)
  const flat = vec3(dir.x.mul(lip).mul(0.45).add(tilt.x).add(fine.r.sub(0.5).mul(0.1)), 1, dir.y.mul(lip).mul(0.45).add(tilt.y).add(fine.g.sub(0.5).mul(0.1)))
  m.normalNode = transformNormalToView(mix(mix(flat, vec3(0, 1, 0), rs.flat), nrm, smoothstep(0.02, 0.15, dig)).normalize())
  return m
}

/** exposed earth where the ground was dug, with a burnt rim */
function soil(c: N, dig: N, w: N, mid: N, fine: N): N {
  const d = dig.add(mid.g.sub(0.5).mul(0.14))
  const st = nz(w.xz.mul(0.35))
  const earth = mix(vec3(0.17, 0.085, 0.04), vec3(0.3, 0.165, 0.08), mid.r).mul(mix(float(0.75), float(1.2), fine.g)).mul(mix(float(1.35), float(0.95), smoothstep(0.12, 0.28, st.b)))
  const rim = smoothstep(0.01, 0.06, dig).mul(smoothstep(0.2, 0.05, d))
  return mix(c.mul(float(1).sub(rim.mul(0.45))), earth, smoothstep(0.07, 0.13, d).mul(step(0.015, dig)))
}

function landMaterial(zones: Zones): THREE.Material {
  const m = new THREE.MeshLambertNodeMaterial()
  const w: N = positionWorld, xz = w.xz
  const mid = nz(xz.mul(0.11).add(0.3)), fine = nz(xz.mul(0.53)), big = nz(xz.mul(0.035))
  const s = zoneNode(zones, xz)
  const nrm: N = attribute('normal', 'vec3')
  const warp = big.r.sub(0.5).mul(1.1).add(mid.g.sub(0.5).mul(0.7)).add(fine.g.sub(0.5).mul(0.22))
  const path = s.x.add(warp), bed = s.y.add(warp.mul(0.55))
  const hot = biome(xz, float(0), float(0), float(0), float(1), float(0), float(0)), cold = biome(xz, float(0), float(0), float(0), float(0), float(1), float(0))
  // meadow floor: strokes that read as short grass between the blades
  const stroke = nz(vec2(xz.x.add(xz.y.mul(0.3)).mul(1.9), xz.y.mul(0.55)))
  let c: N = meadow(xz).mul(mix(float(0.62), float(1.02), stroke.g)).mul(mix(float(0.85), float(1.1), mid.r))
  // dirt path: warm, trodden lighter in the middle, stones and a dark soft border
  const peb = nz(xz.mul(0.19)), chips = nz(xz.mul(0.47).add(0.21))
  let dirt: N = mix(vec3(0.33, 0.175, 0.08), vec3(0.5, 0.3, 0.145), mid.r.mul(0.6).add(smoothstep(1.6, 0.2, path).mul(0.45)))
  dirt = dirt.mul(mix(float(0.86), float(1.1), fine.g))
  const stoneK = smoothstep(0.3, 0.24, peb.b).mul(step(0.74, peb.a))
  dirt = mix(dirt.mul(float(1).sub(smoothstep(0.42, 0.3, peb.b).mul(step(0.74, peb.a)).mul(0.35))), mix(vec3(0.42, 0.36, 0.3), vec3(0.3, 0.3, 0.34), chips.a).mul(mix(float(0.8), float(1.2), fine.r)), stoneK)
  dirt = mix(dirt, dirt.mul(1.25), smoothstep(0.22, 0.12, chips.b).mul(step(0.7, chips.a)))
  dirt = biome(xz, dirt, dirt.mul(vec3(0.62, 0.78, 0.7)), dirt, dirt.mul(vec3(0.42, 0.38, 0.4)), dirt.r.mul(vec3(0.75, 0.95, 1.25)), dirt.mul(vec3(1.15, 1.1, 1)))
  c = mix(c, vec3(0.13, 0.095, 0.04), smoothstep(2.25, 1.75, path).mul(cold.mul(-0.6).add(0.6)))
  c = mix(c, dirt, smoothstep(1.78, 1.58, path))
  // bank and stream bed: wet earth, then round river stones
  let river: N = mix(vec3(0.2, 0.15, 0.09), vec3(0.34, 0.27, 0.17), mid.r)
  const rs = nz(xz.mul(0.145).add(0.6))
  river = mix(river.mul(0.62), mix(vec3(0.24, 0.26, 0.29), vec3(0.42, 0.37, 0.3), rs.a).mul(mix(float(0.8), float(1.15), fine.r)), smoothstep(0.44, 0.34, rs.b))
  // forge: black crust beside the lava, with glowing cracks
  const crust = nz(xz.mul(0.085).add(0.1)), seam = smoothstep(0.035, 0.0, abs(crust.g.sub(0.5)))
  river = mix(river, mix(vec3(0.022, 0.018, 0.02), vec3(0.09, 0.07, 0.066), fine.r), hot)
  // crystal shrine: a frozen lake. Deep clear ice, white frost, long cracks
  const crackA = smoothstep(0.012, 0.0, abs(big.g.sub(0.5))), crackB = smoothstep(0.02, 0.0, abs(mid.r.sub(0.52)))
  let ice: N = mix(vec3(0.035, 0.16, 0.27), vec3(0.11, 0.36, 0.5), mid.g)
  ice = mix(ice, vec3(0.62, 0.8, 0.9), smoothstep(0.52, 0.78, big.r.mul(0.7).add(fine.r.mul(0.35))).mul(0.8))
  ice = mix(ice, vec3(0.8, 0.95, 1), crackA.max(crackB.mul(0.5)).mul(0.75))
  river = mix(river, ice, cold)
  c = mix(c, biome(xz, vec3(0.16, 0.115, 0.055), vec3(0.09, 0.09, 0.05), vec3(0.16, 0.115, 0.055), vec3(0.03, 0.022, 0.022), vec3(0.6, 0.72, 0.84), vec3(0.16, 0.115, 0.055)), smoothstep(mix(float(0.95), float(2.6), hot), 0.5, bed))
  c = mix(c, river, smoothstep(0.4, 0.05, bed))
  // steep ground shows layered rock
  const steep = smoothstep(0.78, 0.66, nrm.y.add(mid.g.sub(0.5).mul(0.12)))
  const lay = nz(vec2(w.x.add(w.z).mul(0.05), w.y.mul(0.42)))
  const rock = mix(vec3(0.2, 0.18, 0.19), vec3(0.42, 0.35, 0.28), lay.r).mul(mix(float(0.75), float(1.15), fine.g))
  c = mix(c, biome(xz, rock, rock.mul(vec3(0.62, 0.78, 0.66)), rock, rock.mul(vec3(0.4, 0.33, 0.35)), rock.r.mul(vec3(1.0, 1.35, 1.9)), rock), steep)
  const re = reactSurface(c, marks(xz), xz, mid, fine, { puddle: false, crack: true })
  c = soil(re.c, attribute('dig', 'float') as N, w, mid, fine)
  m.colorNode = c
  const near = smoothstep(3.4, 0.2, s.y).mul(hot), beat = sin(clock.mul(0.9).add(crust.r.mul(9))).mul(0.25).add(0.75)
  const eye = cameraPosition.sub(w).normalize().y, sheen = float(1).sub(eye).max(0).pow(4).mul(smoothstep(0.25, -0.1, bed)).mul(cold)
  m.emissiveNode = re.glow.add(vec3(2.6, 0.5, 0.05).mul(seam).mul(near).mul(near).mul(beat)).add(vec3(0.5, 0.08, 0.01).mul(smoothstep(1.4, 0.0, s.y)).mul(hot).mul(0.5)).add(vec3(0.42, 0.55, 0.68).mul(sheen))
  const bump = vec3(fine.g.sub(0.5), 0, fine.r.sub(0.5)).mul(mix(float(0.18), float(0.42), smoothstep(1.8, 1.4, path)))
  m.normalNode = transformNormalToView(nrm.add(bump).normalize())
  void clock; void cos; void sin; void sclamp; void uniform
  return m
}

export type GroundMesh = { mesh: THREE.Mesh; sync(): void }

export function buildGround(hf: Heightfield, map: GroundMap, zones: Zones): GroundMesh {
  const w = map.w, n = w * w
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), dig = new Float32Array(n)
  const solid = (q: number): boolean => hf.h[q]! > -20
  const moved = new Uint8Array(n)
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const q = j * w + i
    let x = hf.ox + i, z = hf.oz + j
    if (!solid(q)) {
      moved[q] = 1
      ;[x, z] = rimPoint(x, z, 0.3)
    }
    pos[q * 3] = x
    pos[q * 3 + 2] = z
  }
  const lands = new Map(ISLES.map(i => [i.id, [] as number[]])), court: number[] = [], terrace: number[] = [], square: number[] = [], ring: number[] = []
  for (let j = 0; j + 1 < w; j++) for (let i = 0; i + 1 < w; i++) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1
    if (!solid(a) && !solid(b) && !solid(c) && !solid(d)) continue
    const x = hf.ox + i + 0.5, z = hf.oz + j + 0.5
    const id = isleAt(x, z).id
    const out = id === 'market' && paved(x, z) < 0.75 ? square : id === 'arena' && paved(x, z) < 0.75 ? ring : Math.abs(x) < COURT.hx && Math.abs(z) < COURT.hz ? court : Math.abs(x) < TERRACE.hx - 1 && Math.abs(z - TERRACE.z) < TERRACE.hz - 1 ? terrace : lands.get(id)!
    out.push(a, c, b, d, b, c)
  }
  void SIZE; void edgeDist
  const P = new THREE.BufferAttribute(pos, 3), Nn = new THREE.BufferAttribute(nor, 3), D = new THREE.BufferAttribute(dig, 1)
  const make = (index: number[], mat: THREE.Material, at: { x: number; z: number; r: number } = ISLES[0]!): THREE.Mesh => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', P)
    g.setAttribute('normal', Nn)
    g.setAttribute('dig', D)
    g.setIndex(index)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(at.x, 4, at.z), at.r + 14)
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = true
    return m
  }
  const landMat = landMaterial(zones)
  const mesh = make(lands.get('main')!, landMat)
  mesh.name = 'terrain'
  const kids = [make(court, courtMaterial({ ...COURT, emblem: true })), make(terrace, courtMaterial(TERRACE)), make(square, courtMaterial({ ...SQUARE, soft: true }), { ...SQUARE, r: 14 }), make(ring, courtMaterial({ x: ARENA.x, z: ARENA.z, hx: RING.r, hz: RING.r, emblem: true, round: true, soft: true }), ARENA)]
  for (const i of ISLES) if (i.id !== 'main') kids.push(make(lands.get(i.id)!, landMat, i))
  for (const k of kids) {
    k.raycast = () => {}
    mesh.add(k)
  }
  // The camera asks this mesh three times per frame. Walk the height map instead of testing 37,000 triangles.
  const p = new THREE.Vector3()
  mesh.raycast = (ray, hits) => {
    const { origin, direction } = ray.ray, end = Math.min(ray.far, 60)
    let prev = ray.near
    for (let t = ray.near; ; t = Math.min(end, t + 0.35)) {
      ray.ray.at(t, p)
      if (p.y < map.at(p.x, p.z) && p.y > map.at(p.x, p.z) - 3 && edgeDist(p.x, p.z) > 0.3) {
        let lo = prev, hi = t
        for (let k = 0; k < 8; k++) {
          const mdl = (lo + hi) / 2
          p.copy(direction).multiplyScalar(mdl).add(origin)
          if (p.y < map.at(p.x, p.z)) hi = mdl
          else lo = mdl
        }
        p.copy(direction).multiplyScalar(hi).add(origin)
        hits.push({ distance: hi, point: p.clone(), object: mesh, face: null } as THREE.Intersection)
        return
      }
      if (t >= end) return
      prev = t
    }
  }
  const sync = (): void => {
    const h = map.h
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      const q = j * w + i
      pos[q * 3 + 1] = h[q]! - (moved[q] ? 0.12 : 0)
      dig[q] = Math.max(0, map.base[q]! - h[q]!)
      const dx = h[j * w + Math.min(w - 1, i + 1)]! - h[j * w + Math.max(0, i - 1)]!, dz = h[Math.min(w - 1, j + 1) * w + i]! - h[Math.max(0, j - 1) * w + i]!
      const l = Math.hypot(dx, 2, dz)
      nor[q * 3] = -dx / l
      nor[q * 3 + 1] = 2 / l
      nor[q * 3 + 2] = -dz / l
    }
    P.needsUpdate = Nn.needsUpdate = D.needsUpdate = true
  }
  sync()
  return { mesh, sync }
}
