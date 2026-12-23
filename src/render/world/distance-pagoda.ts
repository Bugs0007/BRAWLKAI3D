// Curved eaves for the small far pagodas.
import { type Mesher, type P3 } from './nature-common'

type Place = (a: number, b: number, h: number) => P3
/** four-sided roof: wide eaves, corners that turn up, a concave slope to `top` (part of the width) */
export function distRoof(m: Mesher, P: Place, s: number, y: number, h: number, top: number, col: P3): void {
  const R = [[1.34, 0.0], [0.98, 0.32], [Math.max(top, 0.02) * 0.8 + 0.12 * (top < 0.5 ? 1 : 0), 0.72], [top * 0.8, 1]] as const
  const N = 6
  const at = (l: number, side: number, k: number): P3 => {
    const [w, t] = R[l]!, u = (k / N) * 2 - 1, lift = l === 0 ? Math.abs(u) ** 3 * h * 0.34 : l === 1 ? Math.abs(u) ** 3 * h * 0.08 : 0
    const a = u * w * s, b = w * s, q = y + t * h + lift
    return side === 0 ? P(a, b, q) : side === 1 ? P(b, -a, q) : side === 2 ? P(-a, -b, q) : P(-b, a, q)
  }
  const sh = (k: number): P3 => [col[0] * k, col[1] * k, col[2] * k]
  for (let d = 0; d < 4; d++) for (let k = 0; k < N; k++) {
    for (let l = 0; l < 3; l++) m.quad(at(l, d, k), at(l, d, k + 1), at(l + 1, d, k + 1), at(l + 1, d, k), sh(k % 2 ? 0.86 : 1.08), sh(k % 2 ? 0.86 : 1.08), sh(1.15), sh(1.15))
    // light trim under the eaves, then the dark soffit
    const a = at(0, d, k), b = at(0, d, k + 1), e = 0.09 * s
    m.quad([a[0], a[1] - e, a[2]], [b[0], b[1] - e, b[2]], b, a, [0.75, 0.55, 0.3])
    const i = at(1, d, k), j = at(1, d, k + 1)
    m.quad([i[0], y, i[2]], [j[0], y, j[2]], [b[0], b[1] - e, b[2]], [a[0], a[1] - e, a[2]], [0.12, 0.06, 0.05])
  }
}
