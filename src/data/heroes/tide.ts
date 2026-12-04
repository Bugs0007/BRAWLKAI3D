// TIDE: water, control (references/heroes/tide).
import type { HeroDef } from './types'

export const tide: HeroDef = {
  id: 'tide',
  name: 'TIDE',
  anime: 'original',
  shift: { kind: 'element', element: 'water' },
  status: 'ported',
  stats: { hp: 130, attack_speed: 1.15, damage: 1.35, reach: 1.3, knockback: 1.1, poise: 0 },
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
