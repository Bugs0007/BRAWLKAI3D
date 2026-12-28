// The hand of the artist. A plain texture under a plain light looks flat, like a cheap toy. This file puts three things on every stone,
// beam and floor of the world, as in a drawn film:
//   paint   broad brush strokes: the colour goes a little warm and light, a little cool and dark, with soft hard edges
//   pencil  hatched lines in the shade, a second layer of crossed lines where it is darkest
//   ink     dark lines at the outer edges and in the corners, light worn lines on the edges that stick out (post.ts draws them, `ink`
//           in userData says how strong)
// The strokes hang on the world, not on the screen, so nothing swims when the camera moves.
import * as THREE from 'three/webgpu'
import { diffuseColor, output, positionView, select as pick } from 'three/tsl'
import { nz } from './nature-common'
import { abs, dot, float, floor, max, mix, type N, normalWorldGeometry, positionWorld, smoothstep, vec2, vec3, vec4 } from './nature-tsl'

const select = pick as unknown as (...a: N[]) => N
const LUM = vec3(0.2126, 0.7152, 0.0722) as N
const done = new WeakSet<THREE.Material>()

/** place on the surface, metres on the map: the plane that the face looks along */
const onFace = (): N => {
  const w = positionWorld, n = abs(normalWorldGeometry)
  return select(n.y.greaterThan(0.62), w.xz, select(n.x.greaterThan(n.z), w.zy, w.xy)) as N
}

export type Hand = { ink?: number; paint?: number; hatch?: number }

/** Give one material the drawn look. Only for solid things: no leaves, no grass, no water. */
export function pencil(m: THREE.Material, { ink = 1, paint = 1, hatch = 1 }: Hand = {}): void {
  if (done.has(m)) return
  done.add(m)
  m.userData.ink = ink
  const q = m as THREE.MeshStandardNodeMaterial
  if (q.outputNode) return
  const at = onFace()
  const far = (positionView.z as N).negate().toVar() as N
  // --- brush: long strokes that lie across each other, edge soft on one side
  const a = nz(vec2(at.x.mul(0.10).add(at.y.mul(0.045)), at.y.mul(0.30).sub(at.x.mul(0.13)))), b = nz(vec2(at.x.mul(0.36).sub(at.y.mul(0.15)), at.y.mul(0.85).add(at.x.mul(0.35))))
  const broad = smoothstep(0.44, 0.52, a.r.add(b.g.sub(0.5).mul(0.22))) as N
  const small = smoothstep(0.50, 0.56, b.r) as N
  const near = smoothstep(60, 14, far) as N
  let tone = mix(vec3(0.89, 0.90, 0.96), vec3(1.12, 1.07, 0.97), broad) as N
  tone = tone.mul(mix(float(0.94), float(1.07), mix(float(0.5), small, near))) as N
  tone = mix(vec3(1), tone, smoothstep(170, 70, far).mul(paint)) as N
  // --- pencil: how much of the light arrives here
  const o = output as N, alb = max(dot((diffuseColor as N).rgb, LUM), 0.012) as N
  const light = dot(o.rgb, LUM).div(alb).toVar() as N
  // lines keep their width on the screen: two sizes, mixed by the distance
  const lod = max(far.div(7), 1).log2().toVar() as N, l0 = floor(lod) as N, f = lod.sub(l0) as N
  const wave = (dir: N, l: N, wide: number): N => {
    const k = float(9).div(l.exp2()) as N
    const wob = nz(at.mul(0.06)).g.mul(0.55) as N
    const s = abs(dir.mul(k).add(wob.mul(2)).fract().sub(0.5)).mul(2) as N
    return smoothstep(wide + 0.14, wide - 0.14, s) as N
  }
  const lines = (dir: N, wide: number): N => mix(wave(dir, l0, wide), wave(dir, l0.add(1), wide), smoothstep(0.25, 0.75, f)) as N
  const d1 = at.x.add(at.y.mul(0.82)) as N, d2 = at.x.mul(0.9).sub(at.y) as N
  const shade = smoothstep(0.50, 0.26, light) as N, deep = smoothstep(0.27, 0.13, light) as N
  // a pencil presses harder here and there
  const press = nz(at.mul(0.42).add(0.7)).r.mul(0.9).add(0.35) as N
  const pen = lines(d1, 0.34).mul(shade).add(lines(d2, 0.30).mul(deep).mul(0.8)).mul(press).mul(smoothstep(75, 26, far)).mul(hatch).min(1) as N
  const drawn = mix(o.rgb.mul(tone), o.rgb.mul(vec3(0.50, 0.42, 0.60)), pen.mul(0.52)) as N
  q.outputNode = vec4(drawn, o.a) as never
}

/** All solid materials under a group. */
export function pencilAll(root: THREE.Object3D): void {
  root.traverse(q => {
    const l = (q as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined
    if (!l) return
    for (const m of Array.isArray(l) ? l : [l]) {
      const kind = m.type
      if ((kind !== 'MeshStandardNodeMaterial' && kind !== 'MeshLambertNodeMaterial') || m.transparent || m.alphaTest > 0 || m.side === THREE.DoubleSide || m.userData.ink === 0) continue
      pencil(m)
    }
  })
}
