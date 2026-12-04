// Attack poses (M4). One key pose pair (A = wind-up, B = strike) per attack style,
// written for the right side and mirrored for the left. The pose runs wind-up,
// strike, follow-through on the sim's move timeline: u is the move progress,
// hu..hu2 the active frames of the hit keyframes. Render only.
import { fwd, out, R, roll, swing, yaw, type Layer } from './layers'
import type { AtkStyle } from '../../data/heroes/moves'
import type { BoneName } from './rig'

const sat = (x: number): number => Math.max(0, Math.min(1, x))
const ease = (x: number): number => x * x * (3 - 2 * x)

type Key = { A: Layer[]; B: Layer[] }
const guardL: Layer[] = [swing('upperarm_l', 0.7), swing('lowerarm_l', 1.5)]
const stance: Layer[] = [swing('thigh_l', 0.25), swing('thigh_r', -0.1), R('calf_l', -0.4), R('calf_r', -0.15)]

export const STYLE_KEYS: Record<AtkStyle, Key> = {
  jab: {
    A: [yaw('spine_01', 0.4), swing('upperarm_r', -0.6), swing('lowerarm_r', 1.6), ...guardL, ...stance],
    B: [yaw('spine_01', -0.5), swing('upperarm_r', 1.5), swing('lowerarm_r', 0.1), fwd('spine_01', 0.15), ...guardL, ...stance, swing('thigh_l', 0.45)],
  },
  hook: {
    A: [yaw('spine_01', 0.7), out('upperarm_r', 1.2), swing('lowerarm_r', 1.5), ...guardL, ...stance],
    B: [yaw('spine_01', -0.9), out('upperarm_r', 0.9), swing('upperarm_r', 1.2), swing('lowerarm_r', 1.3), roll('spine_01', 0.12), ...guardL, ...stance],
  },
  uppercut: {
    A: [swing('thigh_l', 0.6), swing('thigh_r', 0.4), R('calf_l', -1.0), R('calf_r', -0.8), fwd('spine_01', 0.2), swing('upperarm_r', -0.5), swing('lowerarm_r', 1.8), ...guardL],
    B: [swing('thigh_l', 0.2), swing('thigh_r', 0.1), fwd('spine_01', -0.25), yaw('spine_01', -0.4), swing('upperarm_r', 2.2), swing('lowerarm_r', 0.6), ...guardL],
  },
  overhead: {
    A: [swing('upperarm_l', 2.7), swing('upperarm_r', 2.7), swing('lowerarm_l', 0.4), swing('lowerarm_r', 0.4), fwd('spine_01', -0.3), ...stance],
    B: [swing('upperarm_l', 1.1), swing('upperarm_r', 1.1), swing('lowerarm_l', 0.1), swing('lowerarm_r', 0.1), fwd('spine_01', 0.6), fwd('spine_02', 0.2), swing('thigh_l', 0.6), swing('thigh_r', 0.1), R('calf_l', -0.7)],
  },
  kickFront: {
    A: [swing('thigh_r', 0.4), R('calf_r', -1.6), fwd('spine_01', -0.1), swing('upperarm_l', 0.4), swing('upperarm_r', -0.2), swing('lowerarm_l', 1.3), swing('lowerarm_r', 1.3), R('calf_l', -0.3)],
    B: [swing('thigh_r', 1.5), R('calf_r', -0.1), fwd('spine_01', -0.3), swing('upperarm_l', 0.8), swing('upperarm_r', -0.3), swing('lowerarm_l', 1.2), swing('lowerarm_r', 1.0), R('calf_l', -0.3)],
  },
  kickRound: {
    A: [yaw('spine_01', 0.6), swing('thigh_r', 0.5), R('calf_r', -1.5), swing('lowerarm_l', 1.3), swing('lowerarm_r', 1.3), swing('upperarm_l', 0.5), swing('upperarm_r', 0.5), R('calf_l', -0.3)],
    B: [yaw('spine_01', -0.9), swing('thigh_r', 1.4), out('thigh_r', 0.45), R('calf_r', -0.2), roll('spine_01', 0.22), swing('upperarm_l', 0.3), out('upperarm_r', 0.9), swing('lowerarm_l', 1.2), R('calf_l', -0.3)],
  },
  kickAxe: {
    A: [swing('thigh_r', 2.2), R('calf_r', -0.3), fwd('spine_01', -0.4), swing('upperarm_l', 0.5), out('upperarm_r', 0.8), R('calf_l', -0.2)],
    B: [swing('thigh_r', 0.5), R('calf_r', -0.1), fwd('spine_01', 0.3), swing('upperarm_l', 0.2), out('upperarm_r', 0.5), swing('thigh_l', 0.5), R('calf_l', -0.8)],
  },
  kickSweep: {
    A: [swing('thigh_l', 1.2), R('calf_l', -2.0), swing('thigh_r', -0.3), yaw('spine_01', 0.5), fwd('spine_01', 0.3), out('upperarm_l', 0.7), out('upperarm_r', 0.9)],
    B: [swing('thigh_l', 1.3), R('calf_l', -2.0), swing('thigh_r', 1.3), out('thigh_r', 0.8), R('calf_r', -0.2), yaw('spine_01', -1.2), fwd('spine_01', 0.25), out('upperarm_l', 0.7), out('upperarm_r', 0.9)],
  },
  slashH: {
    A: [yaw('spine_01', 1.0), swing('upperarm_r', -0.4), out('upperarm_r', 1.0), swing('lowerarm_r', 0.8), swing('upperarm_l', 0.4), swing('lowerarm_l', 1.0), ...stance],
    B: [yaw('spine_01', -1.1), swing('upperarm_r', 1.4), out('upperarm_r', 0.35), swing('lowerarm_r', 0.2), swing('upperarm_l', 0.9), swing('lowerarm_l', 0.5), fwd('spine_01', 0.12), ...stance, swing('thigh_l', 0.5)],
  },
  slashV: {
    A: [swing('upperarm_l', 2.5), swing('upperarm_r', 2.5), swing('lowerarm_r', 0.5), swing('lowerarm_l', 0.6), fwd('spine_01', -0.3), ...stance],
    B: [swing('upperarm_l', 0.9), swing('upperarm_r', 0.9), swing('lowerarm_r', 0.2), swing('lowerarm_l', 0.3), fwd('spine_01', 0.7), fwd('spine_02', 0.15), swing('thigh_l', 0.7), R('calf_l', -0.8), swing('thigh_r', -0.3)],
  },
  slashUp: {
    A: [fwd('spine_01', 0.4), swing('upperarm_r', -0.5), swing('lowerarm_r', 0.5), swing('upperarm_l', 0.2), swing('thigh_l', 0.7), R('calf_l', -0.9), swing('thigh_r', -0.3)],
    B: [fwd('spine_01', -0.4), yaw('spine_01', -0.5), swing('upperarm_r', 2.6), swing('lowerarm_r', 0.1), swing('upperarm_l', 1.7), swing('thigh_l', 0.2), swing('thigh_r', 0.1)],
  },
  thrust: {
    A: [yaw('spine_01', 0.5), swing('upperarm_r', -0.3), swing('lowerarm_r', 2.0), swing('upperarm_l', 0.7), swing('lowerarm_l', 1.2), ...stance],
    B: [yaw('spine_01', -0.4), swing('upperarm_r', 1.5), swing('lowerarm_r', 0.1), swing('upperarm_l', 1.2), swing('lowerarm_l', 0.4), fwd('spine_01', 0.35), swing('thigh_l', 0.9), R('calf_l', -1.0), swing('thigh_r', -0.4)],
  },
  spin: {
    A: [yaw('pelvis', 0.9), yaw('spine_01', 1.0), out('upperarm_l', 1.2), out('upperarm_r', 1.2), ...stance],
    B: [yaw('pelvis', -1.4), yaw('spine_01', -1.5), out('upperarm_l', 1.4), out('upperarm_r', 1.4), swing('upperarm_r', 0.5), ...stance],
  },
  palm: {
    A: [yaw('spine_01', 0.4), swing('upperarm_r', -0.4), swing('lowerarm_r', 1.7), ...guardL, ...stance],
    B: [yaw('spine_01', -0.5), swing('upperarm_r', 1.5), swing('lowerarm_r', 0.2), fwd('spine_01', 0.25), swing('upperarm_l', 0.3), swing('lowerarm_l', 1.8), ...stance, swing('thigh_l', 0.5)],
  },
  kiBlast: {
    A: [swing('upperarm_l', 0.4), swing('upperarm_r', 0.4), swing('lowerarm_l', 1.8), swing('lowerarm_r', 1.8), fwd('spine_01', -0.15), ...stance],
    B: [swing('upperarm_l', 1.55), swing('upperarm_r', 1.55), swing('lowerarm_l', 0.1), swing('lowerarm_r', 0.1), fwd('spine_01', 0.3), ...stance, swing('thigh_l', 0.5)],
  },
  stomp: {
    A: [swing('thigh_r', 1.9), R('calf_r', -1.2), fwd('spine_01', -0.2), swing('upperarm_l', 0.8), swing('upperarm_r', 0.8), R('calf_l', -0.3)],
    B: [swing('thigh_r', 0.3), R('calf_r', -0.1), fwd('spine_01', 0.5), swing('upperarm_l', 0.2), swing('upperarm_r', 0.2), swing('thigh_l', 0.6), R('calf_l', -0.9)],
  },
  flurry: {
    A: [yaw('spine_01', 0.3), swing('upperarm_r', -0.3), swing('lowerarm_r', 1.5), swing('upperarm_l', 1.0), swing('lowerarm_l', 0.6), ...stance],
    B: [yaw('spine_01', -0.4), swing('upperarm_r', 1.5), swing('lowerarm_r', 0.1), swing('upperarm_l', -0.2), swing('lowerarm_l', 1.6), fwd('spine_01', 0.2), ...stance],
  },
  dive: {
    A: [fwd('spine_01', 0.2), swing('upperarm_l', 0.5), swing('upperarm_r', 0.5), swing('thigh_l', 0.5), swing('thigh_r', 0.5), R('calf_l', -1.0), R('calf_r', -1.0)],
    B: [fwd('pelvis', 1.0), swing('upperarm_l', 2.8), swing('upperarm_r', 2.8), swing('thigh_l', -0.4), swing('thigh_r', -0.4), R('calf_l', -0.2), R('calf_r', -0.2), fwd('head', -0.6)],
  },
}

/** Mirror a right-handed layer list to the left side (swap l and r, flip turns and rolls). */
export function mirror(ls: readonly Layer[]): Layer[] {
  return ls.map(([b, x, y, z]) => {
    const nb = (b.endsWith('_l') ? b.slice(0, -2) + '_r' : b.endsWith('_r') ? b.slice(0, -2) + '_l' : b) as BoneName
    return [nb, x, -y, -z] as const
  })
}

function lerpLayers(a: readonly Layer[], b: readonly Layer[], k: number): Layer[] {
  const m = new Map<string, [number, number, number, number, number, number]>()
  for (const [bn, x, y, z] of a) {
    const c = m.get(bn) ?? [0, 0, 0, 0, 0, 0]
    c[0] += x
    c[1] += y
    c[2] += z
    m.set(bn, c)
  }
  for (const [bn, x, y, z] of b) {
    const c = m.get(bn) ?? [0, 0, 0, 0, 0, 0]
    c[3] += x
    c[4] += y
    c[5] += z
    m.set(bn, c)
  }
  const res: Layer[] = []
  for (const [bn, c] of m) res.push([bn as BoneName, c[0] + (c[3] - c[0]) * k, c[1] + (c[4] - c[1]) * k, c[2] + (c[5] - c[2]) * k])
  return res
}

const scaleLayers = (ls: readonly Layer[], k: number): Layer[] => ls.map(([b, x, y, z]) => [b, x * k, y * k, z * k] as const)

/** The layers of an attack at progress u (0..1 of the move), hit window hu..hu2, side +1 right, -1 left. */
export function attackLayers(style: AtkStyle, side: number, u: number, hu: number, hu2: number, clock = 0): Layer[] {
  const key = STYLE_KEYS[style] ?? STYLE_KEYS.jab
  let A = key.A
  let B = key.B
  if (style === 'flurry') {
    // quick alternating punches while the hit window is open
    if (Math.floor(clock * 14) % 2 === 1) {
      A = mirror(A)
      B = mirror(B)
    }
  }
  if (side < 0) {
    A = mirror(A)
    B = mirror(B)
  }
  const hit = Math.max(0.04, hu)
  const strikeEnd = hit + Math.max(0.04, (hu2 - hu) * 0.6)
  if (u < hit) return scaleLayers(A, ease(sat(u / hit)))
  if (u < strikeEnd) return lerpLayers(A, B, ease(sat((u - hit) / (strikeEnd - hit))))
  const hold = Math.max(0.03, (hu2 - strikeEnd) * 0.5)
  const r = sat((u - hu2 - hold) / Math.max(0.1, 1 - hu2 - hold))
  return scaleLayers(B, 1 - ease(r))
}
