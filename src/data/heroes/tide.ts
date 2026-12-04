// TIDE: water, control (references/heroes/tide).
import type { HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

// Water style: long flowing whip-like arm sweeps with extra reach. Four wide, slow-flowing steps.
const TIDE_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'WATER WHIP', style: 'hook', dur: 0.5, lunge: 2.2, chain: 0.5, cancels: [{ from: 0.28, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.14, t1: 0.27, from: [1.6, 1.3, 1.2], to: [-1.2, 1.3, 2.6], r: 0.42, damage: 8.8, kb: 3.5, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'TIDAL LASH', style: 'hook', dur: 0.5, lunge: 2.2, chain: 0.5, cancels: [{ from: 0.28, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.14, t1: 0.27, from: [-1.6, 1.2, 1.2], to: [1.3, 1.35, 2.7], r: 0.42, damage: 8.8, kb: 4, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'FLOW SWEEP', style: 'kickSweep', dur: 0.52, lunge: 2.6, chain: 0.5, cancels: [{ from: 0.3, to: 0.52, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.15, t1: 0.3, from: [1.5, 0.3, 0.8], to: [-1.5, 0.35, 1.9], base: [0.1, 0.8, 0], r: 0.45, damage: 9.9, kb: 4.5, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'CRASHING WAVE', style: 'overhead', dur: 0.66, lunge: 3.8, hits: [hit({ t0: 0.24, t1: 0.38, from: [0, 2.5, 1.0], to: [0, 0.6, 3.2], r: 0.55, damage: 15.4, kb: 9.5, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'TSUNAMI ARM', style: 'overhead', dur: 0.9, lunge: 4, move: 0.12, hits: [hit({ t0: 0.4, t1: 0.56, from: [0.2, 2.4, 1.0], to: [0, 0.8, 3.5], r: 0.6, damage: 19.8, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'DRIFT WHIP', style: 'hook', dur: 0.44, grav: 0.35, hits: [hit({ t0: 0.12, t1: 0.24, from: [1.4, 1.3, 1.0], to: [-1.1, 1.2, 2.4], r: 0.42, damage: 7.2, kb: 3.5, up: 2, limb: 'rh' })], cancels: [{ from: 0.22, to: 0.44, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'RIPTIDE LASH', style: 'hook', dur: 0.62, lunge: 8.5, lungeT: 0.22, hits: [hit({ t0: 0.1, t1: 0.3, from: [1.5, 1.3, 1.2], to: [-1.3, 1.25, 2.8], r: 0.5, damage: 11, kb: 8, up: 3, stop: 0.08, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'GEYSER RISE', style: 'uppercut', dur: 0.62, lunge: 1.8, hits: [hit({ t0: 0.2, t1: 0.34, from: [0.2, 0.2, 1.4], to: [0, 3.0, 1.8], r: 0.5, damage: 9.4, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'lh' })], cancels: [{ from: 0.34, to: 0.55, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'WATERFALL DROP', style: 'overhead', dur: 0.6, grav: 0.3, hits: [hit({ t0: 0.18, t1: 0.34, from: [0, 2.6, 0.8], to: [0, 0.3, 2.2], r: 0.55, damage: 12.1, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rh' })] }),
  counter: mv('counter', { name: 'RETURNING TIDE', style: 'spin', dur: 0.76, armor: 0.3, hits: [hit({ t0: 0.2, t1: 0.38, from: [2.2, 1.3, 0.8], to: [-2.2, 1.3, 1.0], base: [0, 1.2, 0], r: 0.55, damage: 14.3, kb: 10, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}

export const tide: HeroDef = {
  id: 'tide',
  name: 'TIDE',
  anime: 'original',
  shift: { kind: 'element', element: 'water' },
  status: 'ported',
  stats: { hp: 130, attack_speed: 1.15, damage: 1.35, reach: 1.3, knockback: 1.1, poise: 0 },
  moves: TIDE_MOVES,
  movement: { base: { ground_accel: 80, air_control: 0.85 } },
  kit: {
    e: { name: 'ICE WALL', cd: 6, windup: 0.2, recover: 0.25, anim: 'kick', tint: { main: 0xbfe9ff, accent: 0x6ac4ff }, do: [{ kind: 'object', what: 'ice-wall', at: 'aim', range: 4, hp: 30, life: 8 }], note: 'Raises an ice wall. Fire melts it, heavy earth shatters it.', status: 'approximated' },
    f: { name: 'FROST POOL', cd: 8, windup: 0.2, recover: 0.3, anim: 'kick', tint: { main: 0x8fd6ff, accent: 0xffffff }, do: [{ kind: 'object', what: 'frost-pool', at: 'aim', range: 6, size: 1, life: 10 }], note: 'A pool that slows everyone inside and puts out fire.', status: 'ported' },
    ult: [{ name: 'KRAKEN', cd: 16.65, windup: 1.2, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0x2a7ac0, accent: 0xbfe9ff }, do: [{ kind: 'blast', at: 'foe', range: 14, radius: 5, damage: 6, dpf: 2, pulses: 6, every: 0.25, pull: 7, up: 1, stun: 0.5, elem: 'water' }], note: 'Water arms grab and hold foes (pulls, stuns).', status: 'approximated' }],
  },
  look: {
    build: 'slim',
    skin: 0xf0c7a5, hair: 0x1f4a4f, hairTip: 0xc9f1f5, top: 0x1d2647, top2: 0xdfe8ee, pants: 0x55606e, shoes: 0x6c7480, wrap: 0xbfeaf5, sash: 0x1d2647, glow: 0x9fe8ff,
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
      { k: 'spike', bone: 'head', r: 0.04, len: 0.2, at: [0.09, 0.2, -0.13], rot: [-2.7, 0, 0.25], c: 'hairTip', outline: 0.006 },
      { k: 'spike', bone: 'head', r: 0.045, len: 0.22, at: [-0.1, 0.2, -0.12], rot: [-2.7, 0, -0.25], c: 'hair' },
      { k: 'blob', bone: 'head', r: 0.045, detail: 0, at: [0, 0.31, 0.08], c: 'hair' },
      { k: 'tail', bone: 'head', at: [0, 0.32, 0.1], w: 0.09, len: 0.42, rot: [0.4, 0, 0], c: 'hair', stiff: 14, segs: 3 },
    ],
  },
}
