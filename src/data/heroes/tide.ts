// TIDE: water, control (references/heroes/tide).
import type { Look } from './look'
import type { HeroDef } from './types'
import { TIDE_FORMS } from './awaken'
import { airString, hit, mv, paced, type MoveSet } from './moves'

// Water style: long flowing whip-like arm sweeps with extra reach. Four wide, slow-flowing steps.
const TIDE_BASE: MoveSet = {
  light: [
    mv('light', { name: 'WATER WHIP', style: 'hook', dur: 0.5, lunge: 2.2, chain: 0.5, cancels: [{ from: 0.18, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.24, from: [1.6, 1.3, 1.2], to: [-1.2, 1.3, 2.6], r: 0.42, damage: 8.8, kb: 3.5, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'TIDAL LASH', style: 'hook', dur: 0.5, lunge: 2.2, chain: 0.5, cancels: [{ from: 0.18, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.24, from: [-1.6, 1.2, 1.2], to: [1.3, 1.35, 2.7], r: 0.42, damage: 8.8, kb: 4, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'FLOW SWEEP', style: 'kickSweep', dur: 0.52, lunge: 2.6, chain: 0.5, cancels: [{ from: 0.2, to: 0.52, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.27, from: [1.5, 0.3, 0.8], to: [-1.5, 0.35, 1.9], base: [0.1, 0.8, 0], r: 0.45, damage: 9.9, kb: 4.5, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'RIPTIDE', style: 'hook', dur: 0.5, lunge: 2.4, chain: 0.5, cancels: [{ from: 0.18, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.24, from: [1.6, 1.5, 1.1], to: [-1.2, 1.1, 2.6], r: 0.42, damage: 3.8, kb: 3.5, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'WHIRLPOOL', style: 'spin', dur: 0.52, lunge: 2.4, chain: 0.5, cancels: [{ from: 0.2, to: 0.52, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.27, from: [-1.7, 1.2, 0.9], to: [1.6, 1.25, 2.3], r: 0.48, damage: 4.4, kb: 4, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'CRASHING WAVE', style: 'overhead', dur: 0.66, lunge: 3.8, hits: [hit({ t0: 0.24, t1: 0.38, from: [0, 2.5, 1.0], to: [0, 0.6, 3.2], r: 0.55, damage: 15.8, kb: 9.5, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'TSUNAMI ARM', style: 'overhead', dur: 0.9, lunge: 4, move: 0.12, hits: [hit({ t0: 0.4, t1: 0.56, from: [0.2, 2.4, 1.0], to: [0, 0.8, 3.5], r: 0.6, damage: 19.8, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'DRIFT WHIP', style: 'hook', dur: 0.44, grav: 0.35, hits: [hit({ t0: 0.12, t1: 0.24, from: [1.4, 1.3, 1.0], to: [-1.1, 1.2, 2.4], r: 0.42, damage: 7.2, kb: 3.5, up: 2, limb: 'rh' })], cancels: [{ from: 0.22, to: 0.44, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'RIPTIDE LASH', style: 'hook', dur: 0.62, lunge: 8.5, lungeT: 0.22, hits: [hit({ t0: 0.1, t1: 0.3, from: [1.5, 1.3, 1.2], to: [-1.3, 1.25, 2.8], r: 0.5, damage: 11, kb: 8, up: 3, stop: 0.08, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'GEYSER RISE', style: 'uppercut', dur: 0.62, lunge: 1.8, hits: [hit({ t0: 0.2, t1: 0.34, from: [0.2, 0.2, 1.4], to: [0, 3.0, 1.8], r: 0.5, damage: 9.4, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'lh' })], cancels: [{ from: 0.34, to: 0.55, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'WATERFALL DROP', style: 'overhead', dur: 0.6, grav: 0.3, hits: [hit({ t0: 0.18, t1: 0.34, from: [0, 2.6, 0.8], to: [0, 0.3, 2.2], r: 0.55, damage: 12.1, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rh' })] }),
  counter: mv('counter', { name: 'RETURNING TIDE', style: 'spin', dur: 0.76, armor: 0.3, hits: [hit({ t0: 0.2, t1: 0.38, from: [2.2, 1.3, 0.8], to: [-2.2, 1.3, 1.0], base: [0, 1.2, 0], r: 0.55, damage: 14.3, kb: 10, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}
const TIDE_MOVES: MoveSet = paced({ ...TIDE_BASE, air: airString(TIDE_BASE.airLight, [{ name: 'DRIFT WHIP', style: 'hook', limb: 'rh' }, { name: 'RETURN WHIP', style: 'hook', limb: 'lh' }, { name: 'WHIRLPOOL KICK', style: 'kickSweep', limb: 'rf', low: true }, { name: 'BREAKING WAVE', style: 'overhead', limb: 'body' }]) }, 0.75)

export const tide: HeroDef = {
  id: 'tide',
  name: 'TIDE',
  anime: 'original',
  shift: { kind: 'element', element: 'water' },
  status: 'ported',
  stats: { hp: 244, attack_speed: 1.15, damage: 5.2, reach: 1.3, knockback: 1.1, poise: 0 },
  moves: TIDE_MOVES,
  movement: { base: { ground_accel: 80, air_control: 0.85 } },
  kit: {
    a1: { name: 'ICE LANCES', cd: 6, windup: 0.58, recover: 0.22, anim: 'kick', tint: { main: 0x9fe0ff, accent: 0xffffff }, do: [{ kind: 'projectile', count: 3, delay: 0.1, speed: 30, damage: 10.5, radius: 0.35, life: 1.4, knockback: 4, up: 1, stun: 0.3, slow: 1.6, pierce: 1, elem: 'water', shape: 'icelance' }], note: 'Three fast ice lances. A hit makes the enemy slow.', status: 'ported' },
    a2: { name: 'TIDAL WAVE', cd: 9, windup: 0.7, recover: 0.3, anim: 'kick', tint: { main: 0x2a86d8, accent: 0xdff6ff }, do: [{ kind: 'projectile', speed: 15, damage: 24.7, radius: 1.7, life: 1.5, knockback: 13, up: 6, stun: 0.45, pierce: 8, ground: true, elem: 'water', shape: 'wave', size: 1.6 }], note: 'A tall wave runs along the ground and carries everyone away. It puts out fire.', status: 'ported' },
    a3: { name: 'GEYSERS', cd: 8, windup: 0.45, recover: 0.25, anim: 'kick', tint: { main: 0x5ab8f0, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 16, radius: 2.8, damage: 8, knockback: 1, up: 8, stun: 0.45, elem: 'water', shape: 'column' }, { kind: 'blast', at: 'foe', range: 16, radius: 2.8, damage: 8, knockback: 1, up: 8, stun: 0.45, elem: 'water', shape: 'column', wait: 0.3 }, { kind: 'blast', at: 'foe', range: 16, radius: 3.6, damage: 12, knockback: 6, up: 13, stun: 0.6, elem: 'water', shape: 'column', wait: 0.32 }], note: 'Three hot springs break open under the enemy, one after the other.', status: 'ported' },
    a4: { name: 'WATER CUTTER', cd: 8, windup: 0.4, recover: 0.25, anim: 'kick', tint: { main: 0x4aa8f0, accent: 0xffffff }, do: [{ kind: 'beam', range: 28, width: 0.55, damage: 38, time: 0.8, every: 0.08, knockback: 2, stun: 0.25 }], note: 'A thin jet of water with the pressure of the deep sea. It cuts stone.', status: 'ported' },
    q: { name: 'SEA DRAGON', cd: 28, windup: 0.9, recover: 0.4, anim: 'spin_kick', guarded: true, tint: { main: 0x2a8ae0, accent: 0xdff6ff }, do: [{ kind: 'dragon', elem: 'water', speed: 16, life: 5.5, radius: 1.6, damage: 6, tail: 2.5, knockback: 4, up: 3, stun: 0.35, explode: 6, boom: 16, slow: 2 }], note: 'A dragon circles you. You hit: it bites. You block: it curls around you. You cast: it breathes water. It ends in a dive.', status: 'ported' },
    e: { name: 'ICE WALL', cd: 6, windup: 0.42, recover: 0.25, anim: 'kick', tint: { main: 0xbfe9ff, accent: 0x6ac4ff }, do: [{ kind: 'object', what: 'ice-wall', at: 'aim', range: 4, under: 13, hp: 30, life: 8, grow: { time: 1, size: 2.2 } }], note: 'An ice wall breaks out of the ground under the enemy and throws him up. Hold to make it bigger. Fire melts it, heavy earth shatters it.', status: 'approximated' },
    f: { name: 'FROST POOL', cd: 8, windup: 0.45, recover: 0.3, anim: 'kick', tint: { main: 0x8fd6ff, accent: 0xffffff }, do: [{ kind: 'object', what: 'frost-pool', at: 'foe', range: 9, size: 1, life: 10, grow: { time: 1, size: 1.9 } }, { kind: 'blast', at: 'foe', range: 13, radius: 4.2, damage: 13, knockback: 2, up: 6, stun: 0.8, elem: 'water' }], note: 'The ground under the enemy freezes, and ice bursts out of it. The pool slows everyone inside and puts out fire. Hold to make it wider.', status: 'ported' },
    ult: [{ name: 'KRAKEN', cd: 16.65, windup: 1.2, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0x2a7ac0, accent: 0xbfe9ff }, do: [{ kind: 'blast', at: 'foe', range: 14, radius: 5, damage: 6, dpf: 2, pulses: 6, every: 0.25, pull: 7, up: 1, stun: 0.5, elem: 'water' }], note: 'Water arms grab and hold foes (pulls, stuns).', status: 'approximated' }, ...TIDE_FORMS.ult],
    forms: TIDE_FORMS.forms,
    evo: TIDE_FORMS.evo,
  },
  // wrap-jacket look (user brief, 2026-12-05). The look before it is TIDE_ORIGINAL_LOOK (lab outfit "Original").
  // Hair: high ponytail in curved strands + soft side locks, all springs; ponytail and sash tails collide with the body.
  // Face: same eyes, softer brows, mouth, lip tint and nose marks ('soft'). Fitted navy wrap jacket with teal trim and
  // elbow sleeves; wide teal sash with two short tails; slate trousers tucked into shin wraps; snug ice forearm guards.
  // Removed: the floating wrist rings, the flat sleeve slabs and the long panel skirt.
  look: {
    build: 'slim',
    skin: 0xf0c7a5, hair: 0x1f4a4f, hairTip: 0xc9f1f5, top: 0x1d2647, top2: 0x33a39d, pants: 0x56616f, shoes: 0x7a828c, wrap: 0xbfeaf5, sash: 0x22706d, glow: 0x9fe8ff,
    sex: 'female',
    eyes: { iris: 0x2a9a9a, brow: 0x2a4f53, angry: 0.05, lash: true },
    face: 'soft',
    pantsBaggy: 1.35,
    jacket: { c: 'top', sleeve: 0.5, hem: 0.1, open: 0, trim: 'top2', fit: true },
    boots: { h: 0.2, wraps: true },
    hairLocks: [[0.25, 0.25, 0.1, 0.06, 0], [-0.25, 0.25, 0.1, 0.06, 0], [0.6, 0.9, 0.08, 0.06, 0], [-0.6, 0.9, 0.08, 0.06, 0]],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.15, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      // wide cloth sash and two short tails at the right hip
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.09, at: [0, 0.07, 0], c: 'sash', outline: 0.005 },
      { k: 'tail', bone: 'pelvis', at: [0.08, 0.04, -0.15], w: 0.06, len: 0.22, rot: [0.05, 0, 0], c: 'sash', stiff: 26, segs: 2, collide: true },
      { k: 'tail', bone: 'pelvis', at: [0.12, 0.04, -0.12], w: 0.05, len: 0.18, rot: [0.05, 0, 0.1], c: 'sash', stiff: 30, segs: 2, collide: true },
      // snug ice forearm guards (no rings)
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.06, rb: 0.055, h: 0.13, seg: 7, at: [0.15, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', alpha: 0.8, outline: 0.004 },
      // soft side locks beside the face (springs): one light, one dark
      { k: 'tail', bone: 'head', at: [0.14, 0.2, -0.06], w: 0.045, len: 0.21, rot: [0.29, 0, -0.12], c: 'hairTip', stiff: 40, segs: 2, curl: -0.08, strand: true },
      { k: 'tail', bone: 'head', at: [-0.14, 0.2, -0.06], w: 0.045, len: 0.22, rot: [0.29, 0, 0.12], c: 'hair', stiff: 40, segs: 2, curl: -0.08, strand: true },
      // hair tie and a high ponytail in four curved strands
      { k: 'blob', bone: 'head', r: 0.045, detail: 0, at: [0, 0.31, 0.08], c: 'hair' },
      { k: 'tail', bone: 'head', at: [0, 0.33, 0.1], w: 0.09, len: 0.44, rot: [-0.55, 0, 0], c: 'hair', stiff: 14, segs: 3, curl: 0.14, collide: true, strand: true },
      { k: 'tail', bone: 'head', at: [0.02, 0.32, 0.1], w: 0.065, len: 0.4, rot: [-0.5, 0, -0.16], c: 'hair', stiff: 15, segs: 3, curl: 0.18, collide: true, strand: true },
      { k: 'tail', bone: 'head', at: [-0.02, 0.32, 0.1], w: 0.065, len: 0.4, rot: [-0.5, 0, 0.16], c: 'hair', stiff: 15, segs: 3, curl: 0.18, collide: true, strand: true },
      { k: 'tail', bone: 'head', at: [0, 0.31, 0.11], w: 0.06, len: 0.34, rot: [-0.7, 0, 0.04], c: 'hair', stiff: 16, segs: 3, curl: 0.24, collide: true, strand: true },
    ],
  },
}

/** Tide's look before the wrap-jacket redesign: kept as a selectable variant (lab outfit "Original"). */
export const TIDE_ORIGINAL_LOOK: Look = {
  build: 'slim',
  skin: 0xf0c7a5, hair: 0x1f4a4f, hairTip: 0xc9f1f5, top: 0x1d2647, top2: 0xdfe8ee, pants: 0x55606e, shoes: 0x6c7480, wrap: 0xbfeaf5, sash: 0x1d2647, glow: 0x9fe8ff,
  sex: 'female',
  eyes: { iris: 0x2a9a9a, brow: 0x1f4a4f, angry: 0.2, lash: true },
  pantsBaggy: 1.1,
  hairLocks: [[0.25, 0.25, 0.1, 0.06, 0], [-0.25, 0.25, 0.1, 0.06, 0], [0.6, 0.9, 0.08, 0.06, 0], [-0.6, 0.9, 0.08, 0.06, 0]],
  parts: [
    { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.15, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
    { k: 'cyl', bone: 'neck_01', rt: 0.07, rb: 0.08, h: 0.07, open: true, at: [0, 0.02, 0], c: 'top' },
    { k: 'box', bone: 'spine_03', size: [0.015, 0.28, 0.01], at: [0.03, -0.12, -0.12], rot: [0, 0, 0.15], c: 'top2', outline: 0 },
    { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.24, h: 0.5, open: true, at: [0, -0.17, 0], c: 'top' },
    { k: 'cyl', bone: 'pelvis', rt: 0.242, rb: 0.242, h: 0.025, open: true, at: [0, -0.41, 0], c: 'top2', outline: 0 },
    { k: 'limb', bone: 'upperarm_{s}', to: 'lowerarm_{s}', r0: 0.058, r1: 0.052, at: [0, 0, 0], c: 'top' },
    { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.06, rb: 0.055, h: 0.13, seg: 7, at: [0.13, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', alpha: 0.75, outline: 0.004 },
    { k: 'torus', bone: 'lowerarm_{s}', r: 0.075, tube: 0.005, seg: 12, at: [0.16, 0, 0], rot: [0, Math.PI / 2, 0], c: 'glow', glow: true, outline: 0 },
    { k: 'cyl', bone: 'calf_{s}', rt: 0.06, rb: 0.055, h: 0.18, seg: 7, at: [0, -0.27, 0], c: 'shoes', outline: 0.005 },
    // front locks hang beside the face to the jaw (reference), not over the eyes: one light, one dark
    { k: 'spike', bone: 'head', r: 0.032, len: 0.21, at: [0.14, 0.2, -0.06], rot: [-2.85, 0, 0.12], c: 'hairTip', outline: 0.006 },
    { k: 'spike', bone: 'head', r: 0.036, len: 0.22, at: [-0.14, 0.2, -0.06], rot: [-2.85, 0, -0.12], c: 'hair' },
    { k: 'blob', bone: 'head', r: 0.045, detail: 0, at: [0, 0.31, 0.08], c: 'hair' },
    // ponytail from the crown, falling behind (rest angle was +0.4: it hung down her front)
    { k: 'tail', bone: 'head', at: [0, 0.32, 0.1], w: 0.09, len: 0.42, rot: [-0.5, 0, 0], c: 'hair', stiff: 14, segs: 3 },
  ],
}
