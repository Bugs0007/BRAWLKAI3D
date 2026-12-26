// Hair of the power-up forms: locks in rows from the brow to the nape, so that the head is one shape from every side.
import { turnX, type Kit, type Kind, type Leaf, type V } from './form-look'

/** [height angle, side angle, length, width]. 0 = the top, 90 = straight back, 122 = the nape. The inner ones stand, the outer ones lie. */
const LOCKS: [number, number, number, number][] = [
  [-14, 0, 0.30, 0.13], [-6, 26, 0.27, 0.12], [-6, -27, 0.28, 0.12],
  [16, 0, 0.46, 0.16], [14, 34, 0.38, 0.14], [14, -35, 0.40, 0.14],
  [40, 14, 0.50, 0.17], [40, -15, 0.47, 0.17], [38, 52, 0.36, 0.14], [38, -53, 0.35, 0.14],
  [66, 0, 0.50, 0.18], [66, 34, 0.42, 0.16], [66, -35, 0.43, 0.16], [70, 68, 0.28, 0.13], [70, -68, 0.29, 0.13],
  [94, 17, 0.40, 0.17], [94, -18, 0.38, 0.17], [96, 50, 0.29, 0.14], [96, -50, 0.30, 0.14],
  [122, 0, 0.27, 0.16], [120, 32, 0.24, 0.14], [120, -33, 0.24, 0.14],
]
export type Hairdo = {
  from: number
  to?: number
  /** root to tip */
  c: readonly number[]
  size?: number
  /** width */
  wide?: number
  kind?: Kind
  prof?: Leaf['prof']
  /** how much it stands up, and how much it is blown to the back */
  up?: number
  back?: number
  thick?: number
  bend?: number
  flutter?: number
  erode?: number
  /** leave out the row at the brow */
  brow?: boolean
}
export function hairdo(k: Kit, h: Hairdo): void {
  const up = h.up ?? 0.55, back = h.back ?? 0.22, size = h.size ?? 1
  // two pieces: the crown and the back, so that the wind takes them one after the other
  for (const low of [false, true]) {
    k.piece({ bone: 'Head', at: [0, 1.475, 0.005], from: h.from, to: h.to, delay: low ? 0.06 : 0, move: (o, s) => turnX(o, (s.run * 0.22 + s.wind * -0.2 + 0.03 * Math.sin(s.t * (low ? 5.1 : 6.3))) * (low ? 0.6 : 1)) })
    LOCKS.forEach(([e, a, len, w], i) => {
      if (e > 60 !== low || (h.brow === false && i < 3)) return
      const H = (e * Math.PI) / 180, A = (a * Math.PI) / 180
      // the place on the skull, and a direction that is swept up from it
      const n: V = [Math.sin(A) * Math.max(0.35, Math.sin(Math.abs(H))), Math.cos(H) * Math.cos(A * 0.5), Math.sin(H) * Math.cos(A)]
      const l = Math.hypot(...n), at: V = [(n[0] / l) * 0.135, (n[1] / l) * 0.155, (n[2] / l) * 0.135]
      k.leaf({ at, dir: [n[0] * 0.8, n[1] * 0.75 + up, n[2] * 0.85 + back], face: [n[0], n[1] - 0.6, n[2]], len: len * size, w: w * size * (h.wide ?? 1), thick: h.thick ?? 0.5, prof: h.prof ?? 'lock', bend: h.bend ?? -0.16, sweep: Math.sin(A) * 0.12, c: h.c, kind: h.kind ?? 'toon', flutter: h.flutter ?? 0.012, erode: h.erode, segs: 6 })
    })
  }
}
