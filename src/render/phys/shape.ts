// The outer points of a shape. The physics engine makes a tight body around them.
export const DIRS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]] as const

export function outer(p: ArrayLike<number>, k = 1): Float32Array {
  const out = new Float32Array(DIRS.length * 3)
  DIRS.forEach((D, d) => {
    let best = -1e9
    for (let i = 0; i + 2 < p.length; i += 3) {
      const s = p[i]! * D[0] + p[i + 1]! * D[1] + p[i + 2]! * D[2]
      if (s <= best) continue
      best = s
      out[d * 3] = p[i]! * k
      out[d * 3 + 1] = p[i + 1]! * k
      out[d * 3 + 2] = p[i + 2]! * k
    }
  })
  return out
}
