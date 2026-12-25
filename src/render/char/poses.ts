// What each animation state looks like: a base clip (or none), the clip time,
// and procedural layers on top. Poses without a clip are built from layers on
// the idle frame. Render only.
import { fwd, out, R, roll, swing, yaw, type Layer } from './layers'
import type { AnimState } from './machine'
import type { ClipName } from './anim'
import { attackLayers } from './attacks'
import type { AtkStyle } from '../../data/heroes/moves'

/** Smoothed inputs for building one frame's pose. */
export type P = {
  t: number // seconds in the state
  hs: number // ground speed m/s
  vy: number
  turn: number // smoothed yaw rate, rad/s (left +)
  accel: number // smoothed forward acceleration m/s2
  flyLean: number // body pitch for flight, rad
  slope: number // pitch of the Shift move direction, rad (up +)
  wallSide: number // +1 wall on the right, -1 on the left
  charge: number // 0..1
  kind: string // cast pattern kind
  castT: number // seconds since the cast began
  wind: number // windup seconds of the cast
  u: number // 0..1 progress for timed states
  clock: number
  rate: number // locomotion rate (for arm swing scale)
  react?: { dir: number; h: number } // direction (0 front, 1 right, 2 back, 3 left) and height (0 low, 1 mid, 2 high) of the last hit
  atk?: { style: AtkStyle; side: number; hu: number; hu2: number } // running move (M4)
}

export type Def = {
  clip: ClipName | null
  alt?: ClipName // used when `clip` was not baked
  loop: boolean
  blend: number // seconds to fade in from the previous state
  dur?: number // seconds for timed states (u = t / dur)
  /** clip time in seconds; default = state time */
  time?: (p: P) => number
  layers?: (p: P) => Layer[]
  /** extra pelvis height in leg lengths */
  hip?: (p: P) => number
  /** ground the feet (pelvis drop + foot IK) */
  ground: boolean
  /** the layers only replace a missing clip: skip them when the clip is baked */
  fallbackOnly?: boolean
  status: 'done' | 'approximated' | 'todo'
  note: string
}

const L = Math.PI
const sat = (x: number): number => Math.max(0, Math.min(1, x))
const ease = (x: number): number => x * x * (3 - 2 * x)
const bump = (x: number): number => Math.sin(sat(x) * L)

/** Knees bent, torso forward: k = 0 stand, 1 deep crouch. */
export function crouch(k: number): Layer[] {
  return [
    swing('thigh_l', 1.0 * k), swing('thigh_r', 1.0 * k),
    R('calf_l', -1.7 * k), R('calf_r', -1.7 * k),
    R('foot_l', 0.7 * k), R('foot_r', 0.7 * k),
    fwd('spine_01', 0.3 * k), fwd('head', -0.2 * k),
  ]
}
/** Lying on the back: k = 1. */
function lying(k: number, prone = false): Layer[] {
  if (prone) return [R('pelvis', -1.45 * k), swing('upperarm_l', 2.6 * k), swing('upperarm_r', 2.4 * k), swing('thigh_l', -0.2 * k), swing('thigh_r', -0.3 * k), fwd('head', 0.3 * k)]
  return [
    R('pelvis', 1.45 * k), // rotate back (about x, positive moves up toward +z)
    out('upperarm_l', 0.7 * k), out('upperarm_r', 0.7 * k),
    swing('thigh_l', 0.5 * k), swing('thigh_r', 0.2 * k), R('calf_l', -0.7 * k), R('calf_r', -0.3 * k),
  ]
}
const armsUp = (a: number): Layer[] => [swing('upperarm_l', a), swing('upperarm_r', a)]
const fists = (a: number, b: number): Layer[] => [swing('upperarm_l', a), swing('upperarm_r', a), swing('lowerarm_l', b), swing('lowerarm_r', b)]

/** Strike timing: 0..u1 windup, u1..u2 strike, rest follow-through. Returns anticipation and follow bumps. */
function attackFeel(u: number, hit: number, mag: number): Layer[] {
  const ant = bump(u / Math.max(0.05, hit)) * (u < hit ? 1 : 0)
  const fol = u >= hit ? Math.exp(-(u - hit) * 5) * sat((u - hit) / 0.08) : 0
  return [
    fwd('spine_01', -0.22 * ant * mag + 0.32 * fol * mag),
    yaw('spine_01', 0.4 * ant * mag - 0.45 * fol * mag),
    fwd('head', 0.05 * fol),
  ]
}

const loop = true
const MIN_BLEND = 0.12 // below this a far-apart pose change shows as a snap
const D = (d: Partial<Def> & { clip: ClipName | null; blend: number; status: Def['status']; note: string }): Def => ({ loop: false, ground: true, ...d, blend: Math.max(MIN_BLEND, d.blend) })

export const HIT_U = [0.39, 0.4, 0.32] // fraction of the hit where the strike lands (light 1..3)

export const DEFS: Record<AnimState, Def> = {
  // --- locomotion: clip time comes from the locomotion phase in the animator
  idle: D({ clip: 'idle', loop, blend: 0.22, status: 'done', note: 'CMU standing. Breath and weight shift come from the clip.' }),
  walk: D({ clip: 'walk', alt: 'run', loop, blend: 0.2, status: 'done', note: 'CMU walk, speed matched to the planted foot, phase locked to run and sprint.' }),
  run: D({
    clip: 'run', loop, blend: 0.18, status: 'done', note: 'CMU run. Leans in a little more as it nears sprint speed. Lean into turns and acceleration.',
    layers: p => [fwd('spine_01', 0.12 + 0.2 * sat((p.hs - 5) / 3)), fwd('spine_02', 0.05 + 0.08 * sat((p.hs - 5) / 3)), fwd('head', -0.1 - 0.22 * sat((p.hs - 5) / 3))],
  }),
  sprint: D({
    clip: 'sprint', loop, blend: 0.22, status: 'done', note: 'Human sprint: forward lean about 16 degrees, head level, arms pump front to back with the legs (no fixed sweep). Legs follow the sprinter IK gait (high hip, forefoot strike, heel lift, long flight).',
    layers: p => {
      const k = sat((p.hs - 5) / 3)
      return [fwd('spine_01', 0.2 * k), fwd('spine_02', 0.08 * k), fwd('head', -0.22 * k)]
    },
  }),
  flowsprint: D({
    clip: 'sprint', loop, blend: 0.25, status: 'done', note: 'Flow sprint: lean about 24 degrees, arms swept far back, head level. Same IK gait with the longest stride.',
    layers: p => {
      const k = sat((p.hs - 9) / 4)
      return [fwd('spine_01', 0.2 + 0.1 * k), fwd('spine_02', 0.08 + 0.04 * k), fwd('head', -0.22 - 0.08 * k), swing('upperarm_l', -0.4 - 0.25 * k), swing('upperarm_r', -0.4 - 0.25 * k), swing('lowerarm_l', 0.25), swing('lowerarm_r', 0.25)]
    },
  }),
  // --- crouch and slide
  crouch_enter: D({ clip: 'crouch_idle', alt: 'idle', blend: 0.1, dur: 0.18, status: 'approximated', note: 'Idle clip with crouch layers ramped in.', layers: p => crouch(ease(sat(p.t / 0.18)) * 0.85) }),
  crouch_idle: D({ clip: 'crouch_idle', alt: 'idle', loop, blend: 0.12, status: 'approximated', note: 'Idle clip with crouch layers (breath from the clip).', layers: () => crouch(0.85) }),
  crouch_walk: D({ clip: 'crouch_walk', alt: 'walk', loop, blend: 0.15, status: 'approximated', note: 'Walk clip with crouch layers.', layers: () => crouch(0.75) }),
  crouch_exit: D({ clip: 'idle', blend: 0.08, dur: 0.2, status: 'approximated', note: 'Crouch layers ramped out.', layers: p => crouch((1 - ease(sat(p.t / 0.2))) * 0.85) }),
  slide_in: D({
    clip: 'idle', blend: 0.08, dur: 0.14, status: 'approximated', note: 'Sit low, lead leg out, lean back; ramped in.',
    layers: p => slide(ease(sat(p.t / 0.14))),
  }),
  slide: D({ clip: 'idle', loop, blend: 0.1, status: 'approximated', note: 'Low sitting slide, lead leg out, arms out for balance.', layers: p => slide(1, p.turn) }),
  slide_out: D({ clip: 'idle', blend: 0.08, dur: 0.22, status: 'approximated', note: 'Stand up out of the slide.', layers: p => slide(1 - ease(sat(p.t / 0.22))) }),
  // --- air
  jump: D({ clip: 'jump', blend: 0.08, status: 'done', note: 'CMU jump. Time follows the air time.', time: p => 0.03 + p.t * 0.9 }),
  jump2: D({
    clip: 'jump', blend: 0.05, dur: 0.4, status: 'approximated', note: 'Jump clip restarted with a tuck and a flip of the knees.', time: p => 0.2 + p.t * 0.6,
    layers: p => [swing('thigh_l', 1.1 * bump(p.t / 0.4)), swing('thigh_r', 1.1 * bump(p.t / 0.4)), R('calf_l', -1.3 * bump(p.t / 0.4)), R('calf_r', -1.3 * bump(p.t / 0.4)), fwd('spine_01', 0.3 * bump(p.t / 0.4))],
  }),
  fall: D({
    clip: 'fall', alt: 'jump', loop, blend: 0.2, status: 'done', note: 'Fall clip, or the jump clip held at the descent with arms and legs flailing.', time: p => p.t,
    layers: p => [out('upperarm_l', 0.9 + 0.15 * Math.sin(p.clock * 9)), out('upperarm_r', 0.9 + 0.15 * Math.sin(p.clock * 9 + 1)), swing('thigh_l', 0.3 * Math.sin(p.clock * 7)), swing('thigh_r', -0.3 * Math.sin(p.clock * 7)), R('calf_l', -0.5), R('calf_r', -0.5)],
  }),
  land_soft: D({ clip: 'land', blend: 0.05, dur: 0.16, status: 'done', note: 'CMU landing crouch, short.', time: p => 0.02 + sat(p.t / 0.16) * 0.2 }),
  land_hard: D({
    clip: 'hard_land', alt: 'land', blend: 0.04, dur: 0.42, status: 'approximated', note: 'Heavy landing: deep crouch, one hand down, then rise.',
    time: p => 0.1 + sat(p.t / 0.42) * 0.3,
    layers: p => [...crouch(0.8 * (1 - ease(sat((p.t - 0.12) / 0.3)))), swing('upperarm_r', 0.4 * bump(p.t / 0.42)), fwd('spine_01', 0.2 * bump(p.t / 0.3))],
  }),
  land_roll: D({
    clip: 'roll', blend: 0.05, dur: 0.5, status: 'approximated', note: 'Forward roll: tucked body turns once about the hips (clip when baked).',
    layers: p => {
      const u = sat(p.t / 0.5)
      return [...crouch(0.95 * bump(u * 1.05)), R('pelvis', -2 * L * ease(u)), fwd('spine_01', 0.5 * bump(u)), fwd('head', 0.3 * bump(u)), ...armsUp(0.5 * bump(u))]
    },
  }),
  airdash: D({
    clip: 'jump_fwd', blend: 0.06, status: 'approximated', note: 'Air dash: forward jump clip with a flat dive lean.',
    layers: () => [R('pelvis', -0.5), ...armsUp(-0.6), R('calf_l', -0.4), R('calf_r', -0.4)], ground: false,
  }),
  pound_start: D({
    clip: 'jump', blend: 0.05, dur: 0.18, status: 'approximated', note: 'Tuck and raise both fists.', time: () => 0.5,
    layers: p => [...crouch(0.6 * ease(sat(p.t / 0.18))), ...armsUp(2.8 * ease(sat(p.t / 0.18)))],
  }),
  pound_fall: D({
    clip: 'jump', blend: 0.04, loop, status: 'approximated', note: 'Fists first, legs together, falling fast.', time: () => 0.5,
    layers: () => [R('pelvis', -0.35), ...armsUp(2.9), R('upperarm_l', 0, 0, 0.3), R('upperarm_r', 0, 0, -0.3), swing('thigh_l', -0.1), swing('thigh_r', -0.1), R('calf_l', -0.3), R('calf_r', -0.3)],
  }),
  pound_impact: D({
    clip: 'land', blend: 0.03, dur: 0.42, status: 'approximated', note: 'Deep crouch, fist on the ground, rise.', time: () => 0.1,
    layers: p => [...crouch(1 - ease(sat((p.t - 0.1) / 0.32))), swing('upperarm_r', 0.9 * (1 - ease(sat((p.t - 0.1) / 0.32)))), fwd('spine_01', 0.3)],
  }),
  // --- wall
  wall_cling: D({
    clip: 'idle', loop, blend: 0.12, status: 'approximated', note: 'Hand on the wall, body leaning in, one knee up on the wall.',
    layers: p => wallPose(p, 0.5), ground: false,
  }),
  wall_run: D({
    clip: 'run', loop, blend: 0.1, status: 'approximated', note: 'Run clip, wall-side hand flat on the wall, body leaning in.',
    layers: p => wallPose(p, 1), ground: false,
  }),
  wall_run_up: D({
    clip: 'run', loop, blend: 0.1, status: 'approximated', note: 'Faces the wall, hands up on it, feet pedal on it.',
    layers: () => [fwd('spine_01', 0.2), ...armsUp(2.35), out('upperarm_l', -0.7), out('upperarm_r', -0.7), R('lowerarm_l', 0.25), R('lowerarm_r', 0.25)], ground: false,
  }),
  wall_kick: D({
    clip: 'jump', blend: 0.04, dur: 0.38, status: 'approximated', note: 'Push off with both legs, then spin once.', time: () => 0.5,
    layers: p => {
      const u = sat(p.t / 0.38)
      return [R('pelvis', 0, -p.wallSide * 2 * L * ease(u), 0), swing('thigh_l', 0.9 * (1 - u)), swing('thigh_r', 0.9 * (1 - u)), R('calf_l', -0.4 - 0.8 * u), R('calf_r', -0.4 - 0.8 * u), out('upperarm_l', 1.0), out('upperarm_r', 1.0)]
    },
    ground: false,
  }),
  ledge: D({ clip: 'idle', loop, blend: 0.1, status: 'approximated', note: 'Hangs by both hands, legs dangle.', layers: p => [...armsUp(3.0), R('lowerarm_l', 0.2), R('lowerarm_r', 0.2), swing('thigh_l', 0.05 * Math.sin(p.clock * 2)), fwd('spine_01', -0.05)], ground: false }),
  // --- flight
  hover: D({
    clip: 'idle', loop, blend: 0.25, status: 'done', note: 'Upright, arms out, legs hanging, slow bob.', ground: false,
    layers: p => [out('upperarm_l', 0.55), out('upperarm_r', 0.55), swing('thigh_l', 0.12), swing('thigh_r', -0.05), R('calf_l', -0.35), R('calf_r', -0.5), fwd('spine_01', 0.06 + 0.03 * Math.sin(p.clock * 1.6))],
    hip: p => 0.02 * Math.sin(p.clock * 1.6),
  }),
  fly: D({
    clip: 'idle', loop, blend: 0.22, status: 'done', note: 'Body pitch follows the velocity. One arm forward, legs trailing.', ground: false,
    layers: p => [R('pelvis', -p.flyLean), ...bank(p), swing('upperarm_r', 1.7), swing('upperarm_l', 0.4), swing('thigh_l', -0.12), swing('thigh_r', -0.2), R('calf_l', -0.25), R('calf_r', -0.15), fwd('head', -0.3 * sat(p.flyLean))],
  }),
  fly_fast: D({
    clip: 'idle', loop, blend: 0.18, status: 'done', note: 'Streamlined: both arms forward, legs together, head up.', ground: false,
    layers: p => [R('pelvis', -p.flyLean), ...bank(p), ...armsUp(2.95), swing('thigh_l', -0.15), swing('thigh_r', -0.15), R('calf_l', -0.1), R('calf_r', -0.1), R('foot_l', 0.5), R('foot_r', 0.5), fwd('head', -0.5)],
  }),
  fly_boost: D({
    clip: 'idle', loop, blend: 0.06, status: 'done', note: 'Arms swept back at the sides, fully flat, burst of speed.', ground: false,
    layers: p => [R('pelvis', -Math.max(p.flyLean, 1.35)), ...bank(p), swing('upperarm_l', -0.5), swing('upperarm_r', -0.5), swing('lowerarm_l', 0.3), swing('lowerarm_r', 0.3), swing('thigh_l', -0.2), swing('thigh_r', -0.2), R('foot_l', 0.7), R('foot_r', 0.7), fwd('head', -0.6)],
  }),
  fly_stop: D({
    clip: 'idle', blend: 0.08, dur: 0.3, status: 'done', note: 'Flare: lean back, arms spread forward to brake.', ground: false,
    layers: p => [fwd('pelvis', -0.3 * bump(p.t / 0.3)), swing('upperarm_l', 1.1), swing('upperarm_r', 1.1), out('upperarm_l', 0.5), out('upperarm_r', 0.5), swing('thigh_l', 0.3), swing('thigh_r', 0.2), R('calf_l', -0.5), R('calf_r', -0.4)],
  }),
  fly_land: D({
    clip: 'land', blend: 0.08, dur: 0.32, status: 'done', note: 'Soft landing with arms out.', time: p => 0.02 + sat(p.t / 0.32) * 0.18,
    layers: () => [out('upperarm_l', 0.7), out('upperarm_r', 0.7)],
  }),
  // --- shift moves
  firedash: D({
    clip: 'idle', loop, blend: 0.08, status: 'done', note: 'Dive pose: pitch follows the aim up or down, arms swept back, legs trailing.', ground: false,
    layers: p => [R('pelvis', -(1.0 - p.slope * 0.9)), swing('upperarm_l', -0.5), swing('upperarm_r', -0.5), swing('thigh_l', -0.25), swing('thigh_r', -0.3), R('calf_l', -0.5), R('calf_r', -0.4), fwd('head', -0.5)],
  }),
  icesurf: D({
    clip: 'idle', loop, blend: 0.1, status: 'done', note: 'Surf stance, sideways, knees bent, arms out; tilts with the aim.',
    layers: p => [...crouch(0.5), R('pelvis', 0, -0.95, 0), ...bank({ ...p, turn: p.turn * 1.4 }), out('upperarm_l', 1.1), out('upperarm_r', 1.25), fwd('spine_01', -p.slope * 0.4)], ground: true,
  }),
  earthride: D({
    clip: 'idle', loop, blend: 0.1, status: 'done', note: 'Low wide stance on the slab, arms out low.',
    layers: p => [...crouch(0.55), R('thigh_l', 0, 0, -0.18), R('thigh_r', 0, 0, 0.18), out('upperarm_l', 0.8), out('upperarm_r', 0.8), fwd('spine_01', 0.1 - p.slope * 0.3)], ground: true,
  }),
  airball: D({
    clip: 'idle', loop, blend: 0.08, status: 'done', note: 'Curled ball, arms hugging the knees, rolling.', ground: false,
    layers: p => [R('pelvis', -p.clock * 7), fwd('spine_01', 0.7), fwd('spine_02', 0.5), fwd('head', 0.5), swing('thigh_l', 1.9), swing('thigh_r', 1.9), R('calf_l', -2.3), R('calf_r', -2.3), swing('upperarm_l', 1.1), swing('upperarm_r', 1.1), swing('lowerarm_l', 1.0), swing('lowerarm_r', 1.0)],
  }),
  rush: D({
    clip: 'sprint', loop, blend: 0.08, status: 'done', note: 'Shoulder charge: body low and forward, lead shoulder down, trailing arm cocked, head up.',
    layers: p => [fwd('pelvis', 0.55), fwd('spine_01', 0.3), fwd('head', -0.5), yaw('spine_02', -0.35), swing('upperarm_l', 0.9), swing('lowerarm_l', 1.4), swing('upperarm_r', -0.7), swing('lowerarm_r', 0.8)], ground: true,
  }),
  blinkstep: D({
    clip: 'idle', loop, blend: 0.05, status: 'approximated', note: 'Stretched step: body leaning far forward, arms swept back, legs trailing. Pitch follows the aim.',
    layers: p => [R('pelvis', -(0.95 - p.slope * 0.8)), swing('upperarm_l', -0.9), swing('upperarm_r', -0.9), swing('thigh_l', -0.7), swing('thigh_r', 0.45), R('calf_l', -0.6), R('calf_r', -0.2), fwd('head', -0.6)], ground: false,
  }),
  // --- combat
  light1: D({
    clip: 'punch1', alt: 'kick', blend: 0.05, status: 'done', note: 'Punch with anticipation, a strike, follow-through. Time warped so the strike meets the sim hit.',
    layers: p => attackFeel(p.u, HIT_U[0]!, 1),
  }),
  light2: D({
    clip: 'punch2', alt: 'spin_kick', blend: 0.05, status: 'done', note: 'Second punch (other hand).', layers: p => attackFeel(p.u, HIT_U[1]!, 1),
  }),
  light3: D({
    clip: 'kick', blend: 0.05, status: 'done', note: 'Heavy third hit: kick with a big wind-up and a long follow-through.', layers: p => attackFeel(p.u, HIT_U[2]!, 1.6),
  }),
  attack: D({
    clip: 'idle', blend: 0.05, status: 'done', note: 'Basic move: wind-up, strike and follow-through from the move timeline; the pose style and side come from the hero move data.',
    layers: p => (p.atk ? attackLayers(p.atk.style, p.atk.side, p.u, p.atk.hu, p.atk.hu2, p.clock) : []),
  }),
  attack_b: D({
    clip: 'idle', blend: 0.05, status: 'done', note: 'Same as attack. The machine flips between the two so a chained move restarts its pose.',
    layers: p => (p.atk ? attackLayers(p.atk.style, p.atk.side, p.u, p.atk.hu, p.atk.hu2, p.clock) : []),
  }),
  charge: D({
    clip: 'idle', loop, blend: 0.1, status: 'done', note: 'Crouch, fists drawn back, shaking more as the charge grows.',
    layers: p => [...crouch(0.45 + 0.3 * p.charge), swing('upperarm_r', -0.7 * p.charge - 0.3), swing('upperarm_l', -0.2), swing('lowerarm_r', 1.4), yaw('spine_01', -0.35 * p.charge), R('spine_02', 0.015 * Math.sin(p.clock * 60) * p.charge, 0, 0.02 * Math.sin(p.clock * 53) * p.charge)],
  }),
  release: D({
    clip: 'kick', blend: 0.04, dur: 0.5, status: 'done', note: 'Heavy thrust: lunge forward, both arms driven out.', time: p => 0.28 + sat(p.t / 0.5) * 0.4,
    layers: p => [fwd('spine_01', 0.4 * bump(p.t / 0.45)), swing('upperarm_l', 1.4 * bump(p.t / 0.4)), swing('upperarm_r', 1.5 * bump(p.t / 0.4))],
  }),
  guard_in: D({
    clip: 'idle', blend: 0.05, dur: 0.12, status: 'done', note: 'Fists up fast.', layers: p => guard(ease(sat(p.t / 0.12))),
  }),
  guard: D({ clip: 'idle', loop, blend: 0.05, status: 'done', note: 'Crouched stance, fists up in front of the face, slight sway.', layers: p => [...guard(1), fwd('spine_01', 0.02 * Math.sin(p.clock * 3))] }),
  grab: D({ clip: 'idle', loop, blend: 0.08, status: 'approximated', note: 'Both arms out to somebody. Heroes with a finished model: grab-poses.ts.', layers: () => [swing('upperarm_l', 1.4), swing('upperarm_r', 1.4), fwd('spine_01', 0.2)] }),
  held: D({ clip: 'idle', loop, blend: 0.08, status: 'approximated', note: 'Hangs in the hands of another one.', layers: p => [out('upperarm_l', 0.8), out('upperarm_r', 0.8), fwd('spine_01', 0.1 * Math.sin(p.clock * 9)), fwd('head', -0.3)] }),
  guard_break: D({
    clip: 'hit', alt: 'land', blend: 0.03, status: 'done', note: 'Arms flung open, body thrown back.', time: p => 0.05 + Math.min(0.3, p.t * 0.5),
    layers: p => [fwd('pelvis', -0.15), fwd('spine_01', -0.5 * bump(p.t / 0.6 + 0.3)), out('upperarm_l', 1.2), out('upperarm_r', 1.2), fwd('head', -0.3)],
  }),
  stagger: D({
    clip: 'idle', loop, blend: 0.03, status: 'done', note: 'Hit reaction: a loose body. Spring joints (floppy.ts) throw the head, arms and spine by the direction of the hit; knees give; no guard pose.',
    layers: p => {
      const d = p.react?.dir ?? 0
      const h = p.react?.h ?? 1
      const k = Math.exp(-p.t * 3.5)
      // the torso goes with the push: from the front it folds back, from behind it arches, from a side it leans away
      const push = d === 0 ? -1 : d === 2 ? 1 : 0 // + = body pushed forward
      const side = d === 1 ? 1 : d === 3 ? -1 : 0 // + = pushed left
      return [
        ...crouch(0.18 * k + (h === 0 ? 0.2 * k : 0)),
        fwd('pelvis', -0.12 * push * k),
        roll('pelvis', 0.15 * side * k),
        fwd('spine_01', (push >= 0 ? -0.1 : 0.2) * k * (h === 0 ? 1.5 : 1)),
      ]
    },
  }),
  knock_fly: D({
    clip: 'idle', loop, blend: 0.04, status: 'approximated', note: 'Thrown back: body tilts onto the back, limbs spread. Tilt follows the velocity direction.', ground: false,
    layers: p => {
      // thrown from the front: onto the back, feet first; from behind: face down, hands first
      const d = p.react?.dir ?? 0
      const dirF = d === 2 ? -1 : 1
      const side = d === 1 ? 1 : d === 3 ? -1 : 0
      const tilt = dirF * (d === 1 || d === 3 ? 0.25 : 0.9 + 0.3 * sat(-p.vy / 8))
      return [R('pelvis', tilt, 0, 0.7 * side), out('upperarm_l', 0.5), out('upperarm_r', 0.5)]
    },
  }),
  knocked_down: D({
    clip: 'idle', loop, blend: 0.08, dur: 0.5, status: 'approximated', note: 'Lying on the back.', layers: p => lying(1, p.react?.dir === 2), hip: () => -0.95, ground: false,
  }),
  getup: D({
    clip: 'getup', alt: 'idle', blend: 0.06, dur: 0.85, status: 'approximated', note: 'Roll the lying pose into a crouch, then stand (clip when baked).',
    fallbackOnly: true, ground: false,
    layers: p => {
      const u = sat(p.t / 0.85)
      return [...lying(Math.max(0, 1 - ease(u * 1.6))), ...crouch(0.8 * bump(u * 1.1) * (1 - u * 0.3))]
    },
    hip: p => -0.95 * (1 - ease(sat(p.t / 0.6))),
  }),
  ko: D({
    clip: 'ko', alt: 'idle', blend: 0.05, status: 'approximated', note: 'CMU rug-pull fall, ends lying down (procedural fall when the clip is missing).', time: p => p.t,
    fallbackOnly: true, ground: false, hip: p => -0.95 * ease(sat(p.t / 0.5)),
    layers: p => lying(ease(sat(p.t / 0.5))),
  }),
  respawn: D({
    clip: 'idle', blend: 0.06, dur: 0.7, status: 'approximated', note: 'Rises from a crouch with arms thrown wide.',
    layers: p => [...crouch(0.9 * (1 - ease(sat(p.t / 0.5)))), out('upperarm_l', 1.2 * bump(p.t / 0.7)), out('upperarm_r', 1.2 * bump(p.t / 0.7))],
  }),
  victory: D({
    clip: 'victory', alt: 'idle', loop, blend: 0.2, status: 'approximated', note: 'Fists pumped overhead (clip when baked). Lab only: the sim has no round end yet.',
    layers: p => [swing('upperarm_l', 2.9 + 0.2 * Math.sin(p.clock * 6)), swing('upperarm_r', 2.9 + 0.2 * Math.sin(p.clock * 6 + 3)), fwd('head', -0.2)],
  }),
  // --- abilities: pose by pattern kind (castPose)
  cast_wind: D({ clip: null, loop, blend: 0.06, status: 'approximated', note: 'Windup pose by ability kind.', layers: p => castPose(p, 'wind') }),
  cast: D({ clip: null, loop, blend: 0.04, status: 'approximated', note: 'Release pose by ability kind.', layers: p => castPose(p, 'act') }),
  cast_recover: D({ clip: null, loop, blend: 0.08, status: 'approximated', note: 'Release pose relaxing to idle.', layers: p => castPose(p, 'rec') }),
}

function slide(k: number, turn = 0): Layer[] {
  return [
    swing('thigh_l', 1.35 * k), R('calf_l', -0.15 * k), swing('thigh_r', 0.55 * k), R('calf_r', -2.0 * k), R('foot_l', 0.4 * k),
    fwd('spine_01', -0.35 * k), out('upperarm_l', 0.8 * k), out('upperarm_r', 0.8 * k), roll('spine_01', turn * 0.15 * k),
  ]
}
function bank(p: P): Layer[] {
  return [roll('pelvis', Math.max(-0.7, Math.min(0.7, p.turn * 0.18)))]
}
function wallPose(p: P, w: number): Layer[] {
  const s = p.wallSide
  const side = (b: 'upperarm' | 'lowerarm', a: number): Layer => (s > 0 ? [`${b}_r`, 0, 0, a] : [`${b}_l`, 0, 0, -a]) as Layer
  return [
    roll('spine_01', -s * 0.3 * w),
    side('upperarm', 1.45 * w),
    side('lowerarm', 0.1 * w),
    s > 0 ? swing('thigh_r', 0.6 * w) : swing('thigh_l', 0.6 * w),
    s > 0 ? R('calf_r', -0.9 * w) : R('calf_l', -0.9 * w),
  ]
}
function guard(k: number): Layer[] {
  return [
    ...crouch(0.3 * k),
    swing('upperarm_l', 1.2 * k), swing('upperarm_r', 1.2 * k), swing('lowerarm_l', 1.6 * k), swing('lowerarm_r', 1.6 * k),
    yaw('upperarm_l', -0.5 * k), yaw('upperarm_r', 0.5 * k), fwd('spine_01', 0.12 * k), fwd('head', 0.1 * k),
  ]
}

/** Ability pose by pattern kind. phase: wind (before the effect), act (the effect), rec (after). */
function castPose(p: P, phase: 'wind' | 'act' | 'rec'): Layer[] {
  const k = p.kind
  const w = phase === 'wind' ? ease(sat(p.castT / Math.max(0.08, p.wind))) : phase === 'act' ? 1 : Math.max(0, 1 - p.t / 0.28)
  const a = phase === 'wind' ? 0 : 1 // 1 once the effect starts
  const tr = Math.sin(p.clock * 55) * 0.02
  switch (k) {
    case 'projectile':
    case 'stretch':
      return [
        yaw('spine_01', (-0.55 * (1 - a) + 0.5 * a) * w), fwd('spine_01', (-0.2 * (1 - a) + 0.35 * a) * w),
        swing('upperarm_r', (-0.9 * (1 - a) + 1.55 * a) * w), swing('lowerarm_r', (1.2 * (1 - a) + 0.1 * a) * w), swing('upperarm_l', 0.6 * a * w),
      ]
    case 'beam':
      return [...crouch(0.3 * w), swing('upperarm_l', (-0.3 * (1 - a) + 1.55 * a) * w), swing('upperarm_r', (-0.3 * (1 - a) + 1.55 * a) * w), swing('lowerarm_l', 1.0 * (1 - a) * w), swing('lowerarm_r', 1.0 * (1 - a) * w), fwd('spine_01', 0.12 * a * w), R('spine_02', tr * a, 0, tr * a)]
    case 'blast':
      return [...crouch(0.6 * (1 - a) * w), out('upperarm_l', 1.5 * a * w), out('upperarm_r', 1.5 * a * w), swing('upperarm_l', 1.0 * (1 - a) * w), swing('upperarm_r', 1.0 * (1 - a) * w), fwd('spine_01', -0.22 * a * w), fwd('head', -0.3 * a * w)]
    case 'dash':
      return [fwd('spine_01', 0.5 * w), swing('upperarm_r', 1.5 * w), swing('upperarm_l', -0.6 * w), swing('thigh_r', 0.5 * w), swing('thigh_l', -0.3 * w)]
    case 'blink':
      return [...crouch(0.5 * w * (1 - a * 0.5)), yaw('spine_01', 0.8 * w), swing('upperarm_l', 1.3 * w), swing('upperarm_r', 1.3 * w), yaw('upperarm_l', -0.8 * w), yaw('upperarm_r', 0.8 * w)]
    case 'buff':
      return [...crouch(0.2 * w), out('upperarm_l', 0.45 * w), out('upperarm_r', 0.45 * w), swing('lowerarm_l', 1.2 * w), swing('lowerarm_r', 1.2 * w), fwd('head', -0.35 * w), R('spine_02', tr * w, 0, tr * w)]
    case 'summon':
      return [swing('upperarm_l', 1.0 * w), swing('upperarm_r', 1.0 * w), swing('lowerarm_l', 1.5 * w), swing('lowerarm_r', 1.5 * w), yaw('upperarm_l', -0.7 * w), yaw('upperarm_r', 0.7 * w), fwd('head', 0.25 * w)]
    case 'transform':
      return [out('upperarm_l', 1.4 * w), out('upperarm_r', 1.4 * w), fwd('spine_01', -0.2 * w), fwd('head', -0.5 * w), R('spine_02', tr * w, 0, tr * w)]
    case 'object':
      return [...crouch(0.4 * (1 - a) * w), swing('upperarm_l', (0.7 + 0.3 * a) * w), swing('upperarm_r', (0.7 + 0.3 * a) * w), swing('lowerarm_l', 0.4 * w), swing('lowerarm_r', 0.4 * w), fwd('spine_01', 0.2 * w)]
    case 'flurry':
    case 'strikes': {
      const s = Math.sin(p.clock * 22)
      return [swing('upperarm_r', 1.5 * Math.max(0, s) * w), swing('upperarm_l', 1.5 * Math.max(0, -s) * w), yaw('spine_01', 0.4 * s * w), fwd('spine_01', 0.25 * w), ...crouch(0.2 * w)]
    }
  }
  return [swing('upperarm_r', 1.0 * w), fwd('spine_01', 0.15 * w)]
}
