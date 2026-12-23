// Things in the air: pollen and petals round the camera, petals that fall from the big tree, mist, light shafts.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraWorldMatrix, cos, dot, float, mix, normalize, pow, sin, smoothstep, varying, vec2, vec3, vec4 } from './nature-tsl'
import { gust, gustR } from './react-air'
import type { Atmosphere } from '../atmosphere'
import type { Tier } from '../quality'
import { clock, type N, nz, type Rng, rng, WIND } from './nature-common'

const quad = (n: number, fill: (i: number, a: Float32Array, b: Float32Array) => void, sphere: THREE.Sphere): THREE.InstancedBufferGeometry => {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) fill(i, a.subarray(i * 4, i * 4 + 4), b.subarray(i * 4, i * 4 + 4))
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(a, 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4))
  g.instanceCount = n
  g.boundingSphere = sphere
  return g
}
const camAxis = (x: number, y: number): N => (cameraWorldMatrix as N).mul(vec4(x, y, 0, 0)).xyz

export type Puff = { x: number; y: number; z: number; size: number; tall?: number; alpha: number; seed: number; drift?: number }
/** soft round clouds that face the camera: mist at the falls, cloud banks in the distance */
export function puffs(list: Puff[], lit: N, shade: N, opts: { fogged?: boolean; hard?: boolean } = {}): THREE.Mesh {
  const g = quad(list.length, (i, a, b) => {
    const p = list[i]!
    a.set([p.x, p.y, p.z, p.size]); b.set([p.tall ?? 0.6, p.alpha, p.seed, p.drift ?? 0])
  }, new THREE.Sphere(new THREE.Vector3(), 2000))
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: opts.fogged ?? true })
  const A: N = attribute('iA', 'vec4'), B: N = attribute('iB', 'vec4'), p: N = attribute('position', 'vec3')
  const t = clock
  const at = A.xyz.add(vec3(WIND[0], 0, WIND[1]).mul(sin(t.mul(0.03).add(B.z.mul(6.28))).mul(B.w)))
  m.positionNode = at.add(camAxis(1, 0).mul(p.x.mul(A.w))).add(vec3(0, 1, 0).mul(p.y.mul(A.w).mul(B.x)))
  const q: N = varying(p.xy), seed: N = varying(B.z)
  const uv = vec2(q.x, q.y.mul(0.62)).mul(0.36).add(vec2(seed.mul(7.3), seed.mul(3.1))).add(vec2(t.mul(0.0035), 0))
  const n = nz(uv), n2 = nz(uv.add(vec2(0.02, -0.035)))
  // flat below, round above: ellipse cut by noise
  const d = vec2(q.x.mul(2), q.y.mul(2)).length()
  const body = float(1).sub(d).add(n.r.sub(0.5).mul(1.05)).add(n.g.sub(0.5).mul(0.28))
  const cut = opts.hard ? smoothstep(0.12, 0.34, body) : smoothstep(0.05, 0.8, body)
  const light = smoothstep(-0.35, 0.4, q.y.mul(1.1).add(n.r.sub(n2.r).mul(4)))
  m.colorNode = mix(shade, lit, light)
  m.opacityNode = cut.mul(smoothstep(1, 0.72, d)).mul(varying(B.y))
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  return mesh
}

const COUNT: Record<Tier, [number, number]> = { high: [420, 260], medium: [240, 160], low: [90, 60] }

export function buildAir(atm: Atmosphere, tier: Tier, giant: { x: number; y: number; z: number }, shafts: { x: number; y: number; z: number; w: number; h: number }[]): THREE.Group {
  const group = new THREE.Group(), r: Rng = rng(808), t = clock
  const [near, petals] = COUNT[tier]
  // pollen and stray petals: a box of points that wraps round the camera
  {
    const g = quad(near, (i, a, b) => { a.set([r(), r(), r(), r()]); b.set([r(), r(), r(), i % 6 === 0 ? 1 : 0]) }, new THREE.Sphere(new THREE.Vector3(), 2000))
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    const A: N = attribute('iA', 'vec4'), B: N = attribute('iB', 'vec4'), p: N = attribute('position', 'vec3')
    const box = vec3(34, 13, 34)
    const move = vec3(t.mul(WIND[0] * 0.75).add(sin(t.mul(0.5).add(A.w.mul(40))).mul(0.8)), sin(t.mul(0.37).add(B.x.mul(40))).mul(0.6).sub(t.mul(mix(float(-0.06), float(0.5), B.w))), t.mul(WIND[1] * 0.75).add(cos(t.mul(0.43).add(B.y.mul(40))).mul(0.8)))
    const rel = A.xyz.add(move.div(box)).sub(cameraPosition.div(box)).add(0.5).fract().sub(0.5).mul(box)
    // a blast throws the pollen outward; it drifts back
    const blow = cameraPosition.add(rel).sub(gust.xyz), bl = blow.length().max(0.5), gt = t.sub(gust.w)
    const kick = smoothstep(gustR.mul(2.2).add(5), 1, bl).mul(smoothstep(bl.mul(0.035), bl.mul(0.035).add(0.12), gt)).mul(smoothstep(3.4, 0.4, gt)).mul(3.6)
    const pos = cameraPosition.add(rel).add(blow.div(bl).mul(kick))
    const dist = rel.length()
    const spin = t.mul(B.z.mul(2).add(1)).add(A.w.mul(20))
    const size = mix(B.x.mul(0.022).add(0.014), float(0.1), B.w)
    const ax = camAxis(1, 0), ay = camAxis(0, 1)
    const px = p.x.mul(cos(spin)).sub(p.y.mul(sin(spin))), py = p.x.mul(sin(spin)).add(p.y.mul(cos(spin))).mul(mix(float(1), sin(spin.mul(1.3)).mul(0.6).add(0.4), B.w))
    m.positionNode = pos.add(ax.mul(px).add(ay.mul(py)).mul(size))
    const k: N = varying(B.w), q: N = varying(p.xy), fade: N = varying(smoothstep(17, 9, dist).mul(smoothstep(0.7, 2, dist)).mul(sin(t.mul(0.9).add(B.y.mul(30))).mul(0.35).add(0.65)))
    m.colorNode = mix(vec3(1.5, 1.25, 0.72), vec3(0.95, 0.42, 0.58), k)
    m.opacityNode = mix(smoothstep(0.5, 0.05, q.length()).mul(0.75), smoothstep(0.5, 0.44, vec2(q.x, q.y.mul(1.5)).length()), k).mul(fade)
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = false
    mesh.renderOrder = 4
    group.add(mesh)
  }
  // petals from the big tree
  {
    const g = quad(petals, (_, a, b) => { const an = r() * 6.283, d = Math.sqrt(r()) * 8.5; a.set([giant.x + Math.cos(an) * d, giant.y + 6.5 + r() * 5, giant.z + Math.sin(an) * d, r()]); b.set([r(), r(), r(), r()]) }, new THREE.Sphere(new THREE.Vector3(giant.x, giant.y + 4, giant.z), 24))
    const m = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide })
    const A: N = attribute('iA', 'vec4'), B: N = attribute('iB', 'vec4'), p: N = attribute('position', 'vec3')
    const life = t.mul(B.x.mul(0.03).add(0.055)).add(A.w).fract()
    const y = A.y.sub(life.mul(14))
    const s = sin(t.mul(1.3).add(B.y.mul(30))), c = cos(t.mul(1.1).add(B.z.mul(30)))
    const at = vec3(A.x.add(life.mul(WIND[0] * 9)).add(s.mul(0.5)), y, A.z.add(life.mul(WIND[1] * 9)).add(c.mul(0.5)))
    const grow = smoothstep(0, 0.06, life).mul(smoothstep(1, 0.9, life)).mul(0.17)
    const e1 = normalize(vec3(c, s.mul(0.6), s)), e2 = normalize(vec3(s.negate(), c.mul(0.7), c))
    m.positionNode = at.add(e1.mul(p.x).add(e2.mul(p.y.mul(0.65))).mul(grow))
    m.colorNode = mix(vec3(0.95, 0.42, 0.6), vec3(1, 0.72, 0.8), varying(B.w))
    m.emissiveNode = vec3(0.16, 0.05, 0.08)
    const mesh = new THREE.Mesh(g, m)
    group.add(mesh)
  }
  // light shafts: tall soft sheets along the sun direction
  if (tier !== 'low' && shafts.length) {
    const g = quad(shafts.length, (i, a, b) => { const s = shafts[i]!; a.set([s.x, s.y, s.z, s.w]); b.set([s.h, r(), 0, 0]) }, new THREE.Sphere(new THREE.Vector3(), 90))
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })
    const A: N = attribute('iA', 'vec4'), B: N = attribute('iB', 'vec4'), p: N = attribute('position', 'vec3'), sun: N = atm.sunDir
    const view = normalize(cameraPosition.sub(A.xyz)), side = normalize(sun.cross(view))
    m.positionNode = A.xyz.add(sun.mul(p.y.add(0.5).mul(B.x))).add(side.mul(p.x.mul(A.w)))
    const q: N = varying(p.xy), id: N = varying(B.y)
    const face: N = varying(smoothstep(0.98, 0.7, dot(view, sun).abs())), near2: N = varying(smoothstep(3, 9, cameraPosition.sub(A.xyz).length()))
    const rays = nz(vec2(q.x.mul(0.22).add(id.mul(5)), t.mul(0.006).add(id))).g
    const k = smoothstep(0.5, 0.1, q.x.abs()).mul(smoothstep(-0.5, -0.25, q.y)).mul(smoothstep(0.5, 0.1, q.y)).mul(pow(rays, 2)).mul(face).mul(near2).mul(0.2)
    m.colorNode = vec3(1, 0.8, 0.5).mul(k)
    const mesh = new THREE.Mesh(g, m)
    mesh.renderOrder = 3
    group.add(mesh)
  }
  return group
}
