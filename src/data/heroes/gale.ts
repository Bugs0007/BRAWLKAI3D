// GALE: air, speed (references/heroes/gale). Swept-back silver hair, low tail, sky-blue tips.
import type { HeroDef } from './types'

export const gale: HeroDef = {
  id: 'gale',
  name: 'GALE',
  anime: 'original',
  shift: { kind: 'element', element: 'air' },
  status: 'ported',
  stats: { hp: 140, attack_speed: 1.2, damage: 1.5, reach: 1.1, knockback: 1.4, poise: 0 },
  movement: { base: { run_speed: 9.0, sprint_speed: 12.2, air_control: 1.0, double_jump_vel: 10.0 }, flow: { air_dashes: 2 } },
  kit: {
    e: { name: 'WIND GUARD', cd: 6, windup: 0.1, recover: 0.2, anim: 'backflip', tint: { main: 0xbfe3ee, accent: 0xffffff }, do: [{ kind: 'object', what: 'ward', at: 'self', size: 0.8, life: 3 }], note: 'A wind shell that catches shots and throws them back.', status: 'ported' },
    f: { name: 'TORNADO', cd: 8, windup: 0.2, recover: 0.3, anim: 'kick', tint: { main: 0x9fd6e6, accent: 0xffffff }, do: [{ kind: 'blast', at: 'aim', range: 9, radius: 3.5, damage: 4, pulses: 8, every: 0.3, pull: 5, up: 5, stun: 0.3, elem: 'air', knockback: 2 }], note: 'A tornado at the aim point. It pulls and lifts.', status: 'approximated' },
    ult: [{ name: 'TORNADO FIELD', cd: 16.65, windup: 1.2, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0xd8f1ff, accent: 0x7fc0d8 }, do: [{ kind: 'blast', at: 'self', radius: 10, damage: 5, dpf: 1.5, pulses: 10, every: 0.3, pull: 8, up: 6, stun: 0.3, elem: 'air', knockback: 2 }], note: 'A field of wind around you for 3 s.', status: 'approximated' }],
  },
  look: {
    build: 'slim',
    skin: 0xf2c9a8, hair: 0xd9d7e6, hairTip: 0x9fd2f0, top: 0xeceae4, top2: 0x2b3f73, pants: 0xa9a7b0, shoes: 0x22263a, wrap: 0xeef0f2, sash: 0x3b6fb3, glow: 0x7fe0ff,
    eyes: { iris: 0x3d5f9e, brow: 0x9b98ad, angry: 0.35, mark: { color: 0x5fd0ff, side: 1 } },
    pantsBaggy: 1.35,
    hairLocks: [
      [0, 0.6, 0.15, 0.05, 0], [0.5, 0.9, 0.15, 0.05, 0], [-0.5, 0.9, 0.15, 0.05, 0], [1.2, 1.3, 0.16, 0.05, 0.25], [-1.2, 1.3, 0.16, 0.05, 0.25],
      [2.2, 1.6, 0.18, 0.05, 0.3], [-2.2, 1.6, 0.18, 0.05, 0.3], [3.0, 1.7, 0.2, 0.055, 0.3], [0.3, -0.4, 0.1, 0.04, 0], [-0.3, -0.4, 0.1, 0.04, 0],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.15, sz: 0.85, at: [0, 0.07, 0], c: 'top2' },
      { k: 'blob', bone: 'spine_02', r: 0.15, sx: 1.25, sy: 1.15, sz: 0.88, at: [0, 0.08, 0.01], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.2, 0.02], at: [0, -0.05, -0.135], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'neck_01', r: 0.12, sx: 1.4, sy: 0.7, sz: 1.1, at: [0, 0, 0.07], c: 'top' },
      { k: 'cyl', bone: 'pelvis', rt: 0.14, rb: 0.15, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.042, rb: 0.038, h: 0.13, seg: 7, at: [0.12, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'torus', bone: 'lowerarm_{s}', r: 0.03, tube: 0.006, seg: 10, at: [0.13, 0, -0.04], c: 'glow', glow: true, outline: 0 },
      { k: 'blob', bone: 'hand_{s}', r: 0.048, detail: 0, sx: 1.15, sy: 0.95, sz: 1.05, at: [0.045, 0, 0], c: 0x22263a },
      { k: 'tail', bone: 'pelvis', at: [0.07, 0.07, -0.14], w: 0.09, len: 0.5, rot: [0.05, 0, 0.05], c: 'sash', stiff: 30, segs: 3 },
      { k: 'tail', bone: 'pelvis', at: [-0.08, 0.07, -0.13], w: 0.08, len: 0.45, rot: [0.05, 0, -0.05], c: 'top2', stiff: 30, segs: 3 },
      { k: 'tail', bone: 'pelvis', at: [0.08, 0.07, 0.13], w: 0.08, len: 0.48, rot: [-0.05, 0, 0.05], c: 'sash', stiff: 30, segs: 3 },
      { k: 'tail', bone: 'head', at: [0, 0.06, 0.15], w: 0.06, len: 0.3, rot: [0.35, 0, 0], c: 'hair', stiff: 20, segs: 2 },
      { k: 'spike', bone: 'head', r: 0.03, len: 0.08, at: [0, -0.25, 0.27], rot: [Math.PI + 0.35, 0, 0], c: 'hairTip', outline: 0.006 },
    ],
  },
}
