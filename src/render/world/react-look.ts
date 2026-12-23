// How burnt, frozen, wet and broken surfaces look. Shared by meadow, court, walls and columns.
import { abs, cameraPosition, dot, float, max, mix, type N, normalize, pow, positionWorld, smoothstep, step, uniform, vec2, vec3 } from './nature-tsl'
import { clock, nz } from './nature-common'
import * as THREE from 'three/webgpu'

/** sky colours for puddles; set from the mood at load */
export const skyHigh = uniform(new THREE.Color(0x74a9e6)) as N
export const skyLow = uniform(new THREE.Color(0xffdcb4)) as N

/** f: burn frost wet broken at this place. n1, n2: noise samples of the surface. uv: metres on the surface. */
export function reactSurface(c: N, f: N, uv: N, n1: N, n2: N, opts: { puddle: boolean; crack: boolean }): { c: N; glow: N; flat: N } {
  // scorch: soot with ragged rim, red veins while it is fresh
  const soot = smoothstep(0.12, 0.5, f.x.add(n1.g.sub(0.5).mul(0.55)).add(n2.g.sub(0.5).mul(0.2))).mul(step(0.02, f.x))
  const black = mix(vec3(0.014, 0.011, 0.012), vec3(0.055, 0.045, 0.045), n2.r)
  let col = mix(c, black, soot.mul(mix(float(0.55), float(0.94), smoothstep(0.1, 0.6, f.x))))
  const vein = smoothstep(0.045, 0.0, abs(n1.g.sub(0.5))).add(smoothstep(0.62, 0.75, n2.g).mul(0.35))
  const pulse = nz(uv.mul(0.05).add(clock.mul(0.05))).g
  let glow = vec3(2.6, 0.55, 0.06).mul(smoothstep(0.86, 0.99, f.x)).mul(vein).mul(pulse.add(0.35))
  // broken: thin cracks that branch, pale dust round them
  if (opts.crack) {
    const k = smoothstep(0.12, 0.6, f.w)
    // straight splits: the borders between the cells of the noise, a second finer set where the hit was hard
    const q = uv.mul(0.05).add(n1.rg.sub(0.5).mul(0.016)), a = nz(q).a, wide = float(0.0016)
    const big = smoothstep(0.03, 0.14, abs(a.sub(nz(q.add(vec2(wide, 0))).a)).add(abs(a.sub(nz(q.add(vec2(0, wide))).a))))
    const thin = smoothstep(0.02, 0.004, abs(nz(uv.mul(0.082).add(0.7)).g.sub(0.48))).mul(smoothstep(0.4, 0.75, f.w))
    const line = max(big, thin.mul(0.8))
    col = mix(col, vec3(0.5, 0.42, 0.33), k.mul(smoothstep(0.35, 0.75, n1.r)).mul(0.45))
    col = mix(col, vec3(0.03, 0.022, 0.02), line.mul(k).mul(0.92))
  }
  // wet: dark, then a still mirror in the low spots
  const damp = smoothstep(0.04, 0.4, f.z.add(n1.r.sub(0.5).mul(0.2)))
  col = col.mul(mix(vec3(1), vec3(0.5, 0.54, 0.62), damp))
  const V = normalize(cameraPosition.sub(positionWorld))
  let flat = float(0)
  if (opts.puddle) {
    const pool = smoothstep(0.62, 0.72, f.z.mul(0.75).add(n1.r.mul(0.5)))
    const fres = pow(float(1).sub(max(V.y, 0)), 2.5)
    const ring = smoothstep(0.62, 0.66, f.z.mul(0.75).add(n1.r.mul(0.5))).sub(pool)
    const mirror = mix(vec3(0.05, 0.1, 0.13), mix(skyHigh, skyLow, fres), fres.mul(0.8).add(0.16))
    col = mix(col, mirror.mul(0.75), pool.mul(0.9)).add(ring.max(0).mul(0.12))
    glow = glow.add(mix(skyHigh, skyLow, fres).mul(pool).mul(fres).mul(0.4))
    flat = pool
  }
  // frost: feathers of ice that grow in from the noise, with a cold sheen
  const fr = smoothstep(0.1, 0.42, f.y.add(n1.g.sub(0.5).mul(0.42)).add(n2.r.sub(0.5).mul(0.15))).mul(step(0.02, f.y))
  const cell = nz(uv.mul(0.13).add(0.4))
  const plume = smoothstep(0.03, 0.0, abs(n2.g.sub(0.5))).mul(0.5).add(smoothstep(0.2, 0.7, cell.b).mul(0.35))
  col = mix(col, mix(vec3(0.3, 0.52, 0.74), vec3(0.85, 0.95, 1), plume.add(n1.r.mul(0.35)).min(1)), fr.mul(0.86))
  const face = pow(float(1).sub(max(dot(V, vec3(0, 1, 0)), 0)), 3)
  glow = glow.add(vec3(0.16, 0.34, 0.5).mul(fr).mul(face.mul(0.9).add(0.06))).add(vec3(1.4, 1.7, 2).mul(step(0.93, cell.a)).mul(step(cell.b, 0.12)).mul(fr))
  return { c: col, glow, flat: max(flat, fr.mul(0.4)) }
}
