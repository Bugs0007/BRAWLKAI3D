// BOULDER: earth, weight (references/heroes/boulder). Heavy build, rock plates, headband.
import type { HeroDef } from './types'

export const boulder: HeroDef = {
  id: 'boulder',
  name: 'BOULDER',
  anime: 'original',
  shift: { kind: 'element', element: 'earth' },
  status: 'ported',
  stats: { hp: 150, attack_speed: 0.9, damage: 1.4, reach: 1, knockback: 1.1, poise: 20 },
  movement: { base: { run_speed: 8.0, sprint_speed: 10.8, jump_vel: 10.0, double_jump_vel: 9.0, air_control: 0.65 }, flow: { ground_pound_shock_radius: 4, wall_kick_up: 13 } },
  kit: {
    e: { name: 'STONE PILLAR', cd: 5, windup: 0.25, recover: 0.3, anim: 'kick', tint: { main: 0xa07a4a, accent: 0xd8c3a5 }, do: [{ kind: 'object', what: 'pillar', at: 'foe', range: 12, hp: 40, life: 6 }], note: 'A pillar rises under the target and lifts it.', status: 'ported' },
    f: { name: 'WALL OF STONE', cd: 7, windup: 0.25, recover: 0.3, anim: 'kick', tint: { main: 0x8a7a68, accent: 0xd8c3a5 }, do: [{ kind: 'object', what: 'stone-wall', at: 'aim', range: 4, hp: 60, life: 10 }], note: 'A wide stone wall in front of you.', status: 'ported' },
    ult: [{ name: 'METEOR SLAM', cd: 16.65, windup: 0.8, recover: 0.5, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0x9a6a3a, accent: 0xffd35a }, do: [{ kind: 'dash', speed: 8, time: 0.55, lift: 14, damage: 0, radius: 0 }, { kind: 'blast', radius: 8, damage: 32, dpf: 6, knockback: 16, up: 8, stun: 0.7, elem: 'earth', crater: 2.2, onLand: true }], note: 'Leap, slam down, crater and debris.', status: 'approximated' }],
  },
  look: {
    build: 'heavy',
    skin: 0xc98458, hair: 0x4a2c1a, hairTip: 0x5e3a22, top: 0x55702c, top2: 0x3e5420, pants: 0xb08a5a, shoes: 0x3a2a1e, wrap: 0x4a3426, sash: 0x5d7a30, glow: 0xb8ff4a,
    eyes: { iris: 0x6a3f1f, brow: 0x3a2214, angry: 0.5 },
    pantsBaggy: 1.2,
    bare: true,
    hairLocks: [
      [0, 0.3, 0.11, 0.055, 0], [0.8, 0.7, 0.1, 0.055, 0], [-0.8, 0.7, 0.1, 0.055, 0], [1.8, 1.0, 0.1, 0.055, 0], [-1.8, 1.0, 0.1, 0.055, 0],
      [2.8, 0.7, 0.11, 0.06, 0], [-2.8, 0.7, 0.11, 0.06, 0], [3.14, 0.3, 0.1, 0.06, 0], [0.4, -0.2, 0.1, 0.05, 0], [-0.4, -0.2, 0.1, 0.05, 0],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.625, sy: 1.15, sz: 1.0625, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.06, 0.06, 0.01], at: [0, -0.04, -0.1625], rot: [0, 0, Math.PI / 4], c: 'glow', glow: true, outline: 0 },
      { k: 'cyl', bone: 'pelvis', rt: 0.2125, rb: 0.225, h: 0.06, at: [0, 0.07, 0], c: 0x6b4a2a },
      { k: 'box', bone: 'pelvis', size: [0.06, 0.05, 0.02], at: [0, 0.07, -0.225], c: 0xc9a24a, outline: 0.005 },
      { k: 'blob', bone: 'upperarm_l', r: 0.085, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 3, at: [-0.02, 0.06, 0], c: 0x8a7d74 },
      { k: 'blob', bone: 'upperarm_l', r: 0.075, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 4, at: [-0.08, 0.02, 0.06], c: 0x8a7d74 },
      { k: 'blob', bone: 'upperarm_l', r: 0.065, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 5, at: [-0.05, 0.03, -0.07], c: 0x8a7d74 },
      { k: 'blob', bone: 'calf_{s}', r: 0.1, detail: 0, sx: 0.9, sy: 1.2, sz: 0.8, jit: 0.03, seed: 7, at: [0, -0.08, -0.04], c: 0x8a7d74 },
      { k: 'blob', bone: 'calf_{s}', r: 0.08, detail: 0, sx: 0.9, sy: 1.1, sz: 0.8, jit: 0.025, seed: 11, at: [0, -0.24, -0.04], c: 0x8a7d74 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.0754, rb: 0.0715, h: 0.1, seg: 7, at: [0.15, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'tail', bone: 'pelvis', at: [0, 0.04, -0.18], w: 0.18, len: 0.32, rot: [0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      { k: 'tail', bone: 'pelvis', at: [0, 0.04, 0.18], w: 0.2, len: 0.3, rot: [-0.05, 0, 0], c: 'top2', stiff: 40, segs: 1 },
      { k: 'cyl', bone: 'head', rt: 0.168, rb: 0.168, h: 0.04, seg: 9, open: true, at: [0, 0.2, 0], c: 'sash', outline: 0.006 },
      { k: 'tail', bone: 'head', at: [0.05, 0.2, 0.16], w: 0.04, len: 0.26, rot: [-0.9, 0.3, 0], c: 'sash', stiff: 16, segs: 2 },
      { k: 'tail', bone: 'head', at: [-0.03, 0.2, 0.16], w: 0.04, len: 0.22, rot: [-0.7, -0.2, 0], c: 'sash', stiff: 16, segs: 2 },
    ],
  },
}
