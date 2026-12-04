// EMBER: fire, pressure. Style master of the Elementalists (references/heroes/ember).
import type { HeroDef } from './types'

export const ember: HeroDef = {
  id: 'ember',
  name: 'EMBER',
  anime: 'original',
  shift: { kind: 'element', element: 'fire' },
  status: 'ported',
  stats: { hp: 100, attack_speed: 1.2, damage: 1.1, reach: 1, knockback: 1, poise: 0 },
  kit: {
    e: { name: 'PROPEL', cd: 4, windup: 0.08, recover: 0.2, anim: 'backflip', tint: { main: 0xff8a2a, accent: 0xffd35a }, do: [{ kind: 'dash', speed: 22, time: 0.25, back: true, damage: 0, radius: 0, invuln: true }, { kind: 'blast', radius: 3, damage: 6, burn: 1.5, knockback: 6, elem: 'fire', stun: 0.2 }], note: 'Jet backwards with a burst of fire.', status: 'ported' },
    f: { name: 'FIRE RING', cd: 7, windup: 0.2, recover: 0.3, anim: 'kick', tint: { main: 0xff5a1f, accent: 0xffc23a }, do: [{ kind: 'object', what: 'fire-ring', at: 'self', size: 1 }, { kind: 'blast', radius: 4.5, damage: 9, burn: 3, knockback: 8, up: 4, elem: 'fire', stun: 0.3 }], note: 'A ring of fire on the ground. It burns and spreads.', status: 'ported' },
    ult: [{ name: 'SUN FALL', cd: 16.65, windup: 1.2, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0xffb02e, accent: 0xff4a1f }, do: [{ kind: 'projectile', speed: 18, damage: 40, dpf: 8, radius: 1.4, life: 2.5, knockback: 14, up: 6, explode: 8, epf: 1.5, burn: 4, elem: 'fire', crater: 1.2, shape: 'orb', size: 2 }], note: 'A sun thrown where you look. Leaves a crater and fire.', status: 'ported' }],
  },
  look: {
    build: 'normal',
    skin: 0xd99a6c, hair: 0x9c1f1f, hairTip: 0xe0502a, top: 0xb3261e, top2: 0x5a1a1d, pants: 0x3a2628, shoes: 0x2b1d1f, wrap: 0xd8c3a5, sash: 0xe0702a, glow: 0xffa53a,
    eyes: { iris: 0xd0631d, brow: 0x6b1414, angry: 0.45 },
    pantsBaggy: 1.25,
    hairLocks: [
      [0, 0.2, 0.17, 0.05, 0.3], [0.6, 0.5, 0.16, 0.05, 0.3], [-0.6, 0.5, 0.16, 0.05, 0.3], [1.3, 0.9, 0.15, 0.05, 0.3], [-1.3, 0.9, 0.15, 0.05, 0.3],
      [2.2, 1.0, 0.14, 0.05, 0.3], [-2.2, 1.0, 0.14, 0.05, 0.3], [3.1, 0.8, 0.16, 0.055, 0.3], [0, -0.3, 0.13, 0.045, 0.35], [0.4, -0.6, 0.12, 0.04, 0.35],
      [-0.4, -0.6, 0.12, 0.04, 0.35], [2.7, 0.4, 0.15, 0.05, 0.3], [-2.7, 0.4, 0.15, 0.05, 0.3], [1.6, 0.3, 0.12, 0.045, 0.3], [-1.6, 0.3, 0.12, 0.045, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.25, sy: 1.15, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.03, 0.14, 0.01], at: [0, -0.02, -0.12], rot: [0, 0, 0.5], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.075, tube: 0.035, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.08, at: [0, 0.08, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.035, at: [0, 0.07, 0], c: 'sash', outline: 0.006 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.062, rb: 0.062, h: 0.03, seg: 7, at: [0, -0.33, 0], c: 'sash', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.06, rb: 0.06, h: 0.03, seg: 7, at: [0, -0.27, 0], c: 'sash', outline: 0.005 },
      { k: 'blob', bone: 'hand_{s}', r: 0.052, detail: 0, sx: 1.15, sy: 0.95, sz: 1.05, at: [0.045, 0, 0], c: 0x2b1d1f },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.043, rb: 0.043, h: 0.06, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.06, 0.012, 0.012], at: [0.1, 0.02, -0.035], rot: [0, 0, 0.6], c: 'glow', glow: true, outline: 0 },
      { k: 'box', bone: 'upperarm_{s}', size: [0.05, 0.012, 0.012], at: [0.14, 0.03, -0.04], rot: [0, 0, -0.6], c: 'glow', glow: true, outline: 0 },
      { k: 'tail', bone: 'pelvis', at: [0.06, 0.05, -0.15], w: 0.12, len: 0.3, rot: [0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      { k: 'tail', bone: 'pelvis', at: [-0.06, 0.05, -0.15], w: 0.1, len: 0.26, rot: [0.05, 0, 0], c: 0x5a1a1d, stiff: 40, segs: 1 },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, 0.15], w: 0.16, len: 0.3, rot: [-0.05, 0, 0], c: 0x8a1d1a, stiff: 40, segs: 1 },
      { k: 'tail', bone: 'neck_01', at: [0.05, 0, 0.07], w: 0.07, len: 0.42, rot: [-1.1, 0.3, 0], c: 'top2', stiff: 18, segs: 3 },
    ],
  },
}
