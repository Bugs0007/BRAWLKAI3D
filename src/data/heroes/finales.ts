// The supers (key R): six scenes. The first blow has to land. If it does, both fighters belong to the scene: this file says where
// they are in every tick, when the blows land and how much each one takes. The sim reads it (combat/finale.ts), and the picture
// reads the same clock (render/finale): so the scene is the same on every device in an online match.
// Places: [forward, up, side] in metres from the point where the first blow landed. Forward is the way from him to his enemy.
import type { Ability, Tint } from './types'

/** tick, forward, up, side, and how he gets there from the key before: s soft, l straight, o fast and then slow, i slow and then fast, j at once */
export type Mark = readonly [t: number, fwd: number, up: number, side: number, way?: 's' | 'l' | 'o' | 'i' | 'j']
export type Finale = {
  /** ticks of the whole scene */
  len: number
  /** the enemy meets the ground: the last and strongest blow */
  fall: number
  /** the blows before it: tick and share of the damage */
  hits: readonly (readonly [number, number])[]
  /** the one who strikes, and the enemy */
  a: readonly Mark[]
  t: readonly Mark[]
  /** element number, radius of the last explosion, and how deep it digs */
  elem: number
  r: number
  dig: number
}
/** how high the middle part plays, metres: above all roofs and trees */
export const SKY = 54

export const FINALES: Record<string, Finale> = {
  // an uppercut, seven blows out of the fire, and then a sun that grows over his hands and buries the enemy
  ember: {
    len: 400, fall: 322, elem: 1, r: 13, dig: 2.4,
    hits: [[0, 0.05], [72, 0.035], [82, 0.035], [92, 0.035], [101, 0.035], [110, 0.035], [118, 0.035], [130, 0.06], [268, 0.13]],
    t: [[0, 0, 0, 0], [12, 0, 0.1, 0, 's'], [56, 0, SKY, 0, 'o'], [72, 0, SKY, 0, 's'], [82, 0.3, SKY + 0.2, 0.3, 'o'], [92, -0.2, SKY + 0.4, -0.3, 'o'], [101, 0.2, SKY + 0.6, 0.3, 'o'], [110, -0.3, SKY + 0.8, -0.2, 'o'], [118, 0, SKY + 1, 0, 'o'], [130, 0, SKY + 1.2, 0, 'l'], [150, 3, SKY + 3, 0, 'o'], [262, 3.4, SKY - 1, 0, 's'], [272, 3.4, SKY - 2, 0, 'l'], [322, 0, 0, 0, 'i']],
    a: [[0, -1.05, 0, 0], [12, -0.95, 0.1, 0, 's'], [24, -0.9, 0.6, 0, 's'], [60, -1.5, SKY, 0, 'o'], [66, -5, SKY + 0.6, 2, 'o'], [72, -1.05, SKY, 0.2, 'i'], [77, 3.4, SKY + 1, -2, 'o'], [82, 1.25, SKY + 0.2, 0.2, 'i'], [87, -2, SKY - 1.4, -3.2, 'o'], [92, -0.6, SKY + 0.3, -1.25, 'i'], [96, 2.4, SKY + 2.4, 2.4, 'o'], [101, 0.6, SKY + 0.9, 1.25, 'i'], [105, -3.2, SKY + 1.8, 1, 'o'], [110, -1.3, SKY + 0.8, -0.2, 'i'], [114, 2, SKY - 0.6, -2.4, 'o'], [118, 0.9, SKY + 0.9, -0.8, 'i'], [124, -2.6, SKY + 2.2, 0, 'o'], [130, -1.05, SKY + 1.2, 0, 'i'], [140, -1.6, SKY + 1.6, 0, 'o'], [178, -11, SKY + 15, 0, 's'], [250, -11, SKY + 16.5, 0, 's'], [262, -10.2, SKY + 16, 0, 'o'], [300, -10.5, SKY + 15, 0, 's'], [301, -13, 30, 3, 'j'], [334, -13, 0, 3, 'i'], [400, -13, 0, 3, 'l']],
  },
  // a palm, a ball of the sea, the leviathan goes round and through him, everything freezes, a snap of her fingers
  tide: {
    len: 404, fall: 326, elem: 2, r: 12.5, dig: 1.8,
    hits: [[0, 0.05], [118, 0.09], [150, 0.09], [186, 0.12], [278, 0.17]],
    t: [[0, 0, 0, 0], [14, 0, 0.2, 0, 's'], [72, 0, SKY, 0, 's'], [118, 0, SKY, 0, 's'], [128, 1.4, SKY + 1, -1, 'o'], [150, 0, SKY + 0.6, 0, 's'], [160, -1, SKY + 2, 1.2, 'o'], [186, 0, SKY + 1.6, 0, 's'], [200, 0, SKY + 3, 0, 'o'], [278, 0, SKY + 3, 0, 'l'], [290, 0, SKY + 2, 0, 's'], [326, 0, 0, 0, 'i']],
    a: [[0, -1.05, 0, 0], [20, -1.15, 0, 0, 's'], [84, -9, SKY - 1, 0, 's'], [200, -9, SKY + 1.5, 0, 's'], [240, -6.2, SKY + 2.8, 0, 's'], [300, -6.2, SKY + 2.8, 0, 's'], [301, -9, 22, -2, 'j'], [344, -9, 0, -2, 's'], [404, -9, 0, -2, 'l']],
  },
  // a headbutt, a pillar out of the ground, two hands of a mountain, a planet of rocks, and the fist that sends it home
  boulder: {
    len: 398, fall: 322, elem: 3, r: 14, dig: 3,
    hits: [[0, 0.06], [20, 0.05], [126, 0.13], [264, 0.17]],
    t: [[0, 0, 0, 0], [18, 0.6, 0, 0, 'o'], [64, 0.6, SKY, 0, 'o'], [126, 0, SKY, 0, 's'], [250, 0, SKY + 1, 0, 's'], [264, 0, SKY + 1, 0, 'l'], [322, 0, 0, 0, 'i']],
    a: [[0, -1.0, 0, 0], [16, -0.9, 0, 0, 's'], [36, -1.6, 0, 0, 's'], [82, -8.5, SKY - 0.5, 0, 'o'], [186, -8.5, SKY + 0.5, 0, 's'], [226, -1.4, SKY + 13, 0, 's'], [250, -1.4, SKY + 14, 0, 's'], [264, -0.4, SKY + 9.5, 0, 'i'], [300, -0.4, SKY + 8, 0, 's'], [301, -11, 26, 2.5, 'j'], [330, -11, 0, 2.5, 'i'], [398, -11, 0, 2.5, 'l']],
  },
  // the wind takes both up. Eight cuts that nobody sees, a breath, then they all open at once, and the sky is cut in two
  gale: {
    len: 392, fall: 314, elem: 4, r: 12, dig: 1.8,
    hits: [[0, 0.05], [96, 0.025], [106, 0.025], [115, 0.025], [123, 0.025], [130, 0.025], [136, 0.025], [142, 0.025], [150, 0.04], [226, 0.16], [274, 0.13]],
    t: [[0, 0, 0, 0], [12, 0.2, 0.3, 0, 's'], [62, 0, SKY, 0, 's'], [96, 0, SKY, 0, 's'], [150, 0, SKY + 0.5, 0, 's'], [226, 0, SKY + 0.5, 0, 'l'], [240, 1, SKY + 2.6, 0, 'o'], [274, 1, SKY + 2.4, 0, 's'], [280, 1, SKY + 1, 0, 'l'], [314, 0, 0, 0, 'i']],
    a: [[0, -1.0, 0, 0], [14, -1.6, 0.2, 0, 's'], [66, -9, SKY, 0, 's'], [91, -9, SKY, 0, 'l'], [96, 9, SKY, 0.8, 'l'], [101, 9, SKY + 2, -2, 's'], [106, -7, SKY - 2, 5, 'l'], [110, -7, SKY - 3, 4, 's'], [115, 5, SKY + 4, -7, 'l'], [119, 4, SKY + 5, -7, 's'], [123, -2, SKY - 4, 7.5, 'l'], [126, -4, SKY - 4, 7, 's'], [130, 6, SKY + 3, -5.5, 'l'], [133, 7, SKY + 1, -4, 's'], [136, -8, SKY + 0.5, 3, 'l'], [139, -7, SKY + 5, 1, 's'], [142, 6, SKY - 4, -2, 'l'], [145, 8, SKY, 0, 's'], [150, -9, SKY + 0.6, -0.9, 'l'], [240, -9.4, SKY + 0.6, -0.9, 's'], [262, -2.5, SKY + 15, 0, 's'], [272, -2.5, SKY + 15.4, 0, 's'], [280, -2.2, SKY + 9, 0, 'i'], [300, -2.2, SKY + 7, 0, 'o'], [301, -9, 20, 2, 'j'], [336, -9, 0, 2, 's'], [392, -9, 0, 2, 'l']],
  },
  // faster than the eye: nine corners in the sky, then he is the storm, and the storm comes down
  volt: {
    len: 376, fall: 292, elem: 5, r: 13, dig: 2.2,
    hits: [[0, 0.05], [30, 0.035], [40, 0.035], [50, 0.035], [59, 0.035], [68, 0.035], [76, 0.035], [84, 0.035], [91, 0.035], [98, 0.045], [270, 0.12]],
    t: [[0, 0, 0, 0], [10, 0.4, 0.4, 0, 's'], [30, 7, 18, 5, 'l'], [40, -8, 27, 7, 'l'], [50, 6, 35, -9, 'l'], [59, 11, 43, 3, 'l'], [68, -7, 47, 8, 'l'], [76, -9, 53, -6, 'l'], [84, 8, 56, -7, 'l'], [91, 6, 60, 6, 'l'], [98, -5, 62, 2, 'l'], [112, 0, SKY, 0, 's'], [262, 0, SKY + 0.6, 0, 's'], [272, 0, SKY, 0, 'l'], [292, 0, 0, 0, 'l']],
    a: [[0, -1.0, 0, 0], [12, -1, 0.1, 0, 's'], [25, -3, 9, 2, 'i'], [30, 8, 18.6, 6, 'l'], [40, -9, 27.6, 8, 'l'], [50, 7, 35.6, -10, 'l'], [59, 12, 43.6, 3.4, 'l'], [68, -8, 47.6, 9, 'l'], [76, -10, 53.6, -7, 'l'], [84, 9, 56.6, -8, 'l'], [91, 7, 60.8, 7, 'l'], [98, -5, 63.3, 2, 'l'], [124, -6, SKY + 20, 0, 's'], [250, -3, SKY + 23, 0, 's'], [262, -2, SKY + 24, 0, 'o'], [270, 0, SKY + 1.6, 0, 'i'], [292, 0, 1.4, 0, 'l'], [294, -2.4, 0, 0, 's'], [376, -2.4, 0, 0, 'l']],
  },
  // a claw, the floor is a night, the red moon looks at him. Three claws as high as a tower. Then the moon shuts its eye
  umbra: {
    len: 404, fall: 326, elem: 6, r: 13, dig: 2,
    hits: [[0, 0.05], [96, 0.075], [118, 0.075], [142, 0.1], [276, 0.17]],
    t: [[0, 0, 0, 0], [20, 0, 0, 0, 'l'], [44, 0, -1.9, 0, 'i'], [45, 0, SKY + 6, 0, 'j'], [84, 0, SKY, 0, 'o'], [96, 0, SKY, 0, 's'], [106, 1.5, SKY + 0.6, -1.2, 'o'], [118, 0.8, SKY + 0.4, -0.6, 's'], [130, -0.8, SKY + 0.8, 1.4, 'o'], [142, 0, SKY + 0.6, 0.6, 's'], [156, 0, SKY + 2.4, 0, 'o'], [262, 0, SKY + 2, 0, 's'], [276, 0, SKY + 2, 0, 'l'], [286, 0, SKY + 1.4, 0, 's'], [326, 0, 0, 0, 'i']],
    a: [[0, -1.0, 0, 0], [30, -1.3, 0, 0, 's'], [44, -1.3, 0, 0, 'l'], [45, -8, SKY + 1, 0, 'j'], [88, -8, SKY + 1, 0, 's'], [160, -8, SKY + 2, 0, 's'], [200, -9, SKY + 8, 0, 's'], [262, -9, SKY + 8.5, 0, 's'], [300, -9, SKY + 8.5, 0, 's'], [301, -10, 0, -2.5, 'j'], [404, -10, 0, -2.5, 'l']],
  },
}

/** Where a mark list is at a tick. Only plain arithmetic: it must give the same numbers on every device. */
export function markAt(l: readonly Mark[], T: number, out: [number, number, number]): [number, number, number] {
  let i = 0
  while (i + 1 < l.length && l[i + 1]![0] <= T) i++
  const p = l[i]!, q = l[i + 1]
  if (!q || T <= p[0]) {
    out[0] = p[1]
    out[1] = p[2]
    out[2] = p[3]
    return out
  }
  const u = (T - p[0]) / (q[0] - p[0]), way = q[4] ?? 's'
  const k = way === 'j' ? 0 : way === 'l' ? u : way === 'o' ? 1 - (1 - u) * (1 - u) * (1 - u) : way === 'i' ? u * u * u : u * u * (3 - 2 * u)
  out[0] = p[1] + (q[1] - p[1]) * k
  out[1] = p[2] + (q[2] - p[2]) * k
  out[2] = p[3] + (q[3] - p[3]) * k
  return out
}

/** One super for each form: the same scene, stronger. damage: health points of the whole scene. */
export function finale(name: string, tint: Tint, damage: readonly [number, number, number, number], note: string): Ability[] {
  return damage.map(d => ({
    name, cd: 16.65, windup: 0.55, recover: 0.55, anim: 'spin_kick' as const, guarded: true, minForm: 1, tint,
    do: [{ kind: 'finale' as const, speed: 31, time: 0.55, radius: 2.1, damage: d }], note, status: 'ported' as const,
  }))
}
