// BOULDER: earth, weight (references/heroes/boulder). Heavy build, rock plates, headband.
import type { HeroDef } from './types'
import { BOULDER_FORMS } from './awaken'
import { airString, hit, mv, paced, type MoveSet } from './moves'

// Earth style: slow, heavy stone fists. Two step string, very heavy hits, hard crater finishers.
const BOULDER_BASE: MoveSet = {
  light: [
    mv('light', { name: 'STONE FIST', style: 'hook', dur: 0.62, lunge: 1.8, chain: 0.55, cancels: [{ from: 0.25, to: 0.62, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.17, t1: 0.29, from: [0.9, 1.3, 0.5], to: [-0.2, 1.25, 1.8], r: 0.52, damage: 21.1, kb: 5, up: 1.5, stop: 0.08, limb: 'rh' })] }),
    mv('light', { name: 'GRANITE HOOK', style: 'hook', dur: 0.6, lunge: 2, chain: 0.55, cancels: [{ from: 0.24, to: 0.6, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.16, t1: 0.28, from: [-0.9, 1.3, 0.5], to: [0.2, 1.25, 1.8], r: 0.52, damage: 9, kb: 4.5, up: 1, stop: 0.07, limb: 'lh' })] }),
    mv('light', { name: 'QUARRY SHOULDER', style: 'dive', dur: 0.6, lunge: 3, chain: 0.55, cancels: [{ from: 0.25, to: 0.6, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.17, t1: 0.29, from: [0.2, 1.1, 0.4], to: [0, 1.1, 1.7], r: 0.6, damage: 9, kb: 4.5, up: 1, stop: 0.07, limb: 'body' })] }),
    mv('light', { name: 'QUAKE SMASH', style: 'overhead', dur: 0.8, lunge: 2.6, hits: [hit({ t0: 0.32, t1: 0.46, from: [0, 2.3, 0.4], to: [0, 0.4, 1.7], r: 0.6, damage: 35.1, kb: 11, up: 4.5, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'MOUNTAIN CRUSH', style: 'overhead', dur: 1.0, lunge: 2.5, move: 0.1, hits: [hit({ t0: 0.5, t1: 0.66, from: [0, 2.4, 0.5], to: [0, 0.3, 1.9], r: 0.65, damage: 45.6, kb: 13, up: 3, stop: 0.12, stun: 0.6, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'BOULDER DROP', style: 'hook', dur: 0.5, grav: 0.55, hits: [hit({ t0: 0.16, t1: 0.28, from: [0.8, 1.3, 0.6], to: [-0.2, 1.2, 1.8], r: 0.5, damage: 15.9, kb: 4, up: 1.5, limb: 'rh' })], cancels: [{ from: 0.26, to: 0.5, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'AVALANCHE SHOULDER', style: 'dive', dur: 0.7, lunge: 8, lungeT: 0.25, hits: [hit({ t0: 0.12, t1: 0.32, from: [0.3, 1.2, 0.8], to: [0, 1.2, 1.7], r: 0.6, damage: 22.9, kb: 10, up: 2.5, stop: 0.1, limb: 'body' })] }),
  launcher: mv('launcher', { name: 'ROCK UPPERCUT', style: 'uppercut', dur: 0.72, lunge: 1.5, hits: [hit({ t0: 0.22, t1: 0.36, from: [0.2, 0.4, 1.1], to: [0, 2.5, 1.3], r: 0.55, damage: 19.4, kb: 4, up: 17, stop: 0.1, stun: 1.0, limb: 'rh' })], cancels: [{ from: 0.36, to: 0.62, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'METEOR FIST', style: 'overhead', dur: 0.7, grav: 0.3, hits: [hit({ t0: 0.2, t1: 0.36, from: [0, 2.4, 0.5], to: [0, 0.3, 1.6], r: 0.65, damage: 26.3, kb: 7, up: 0, down: true, stop: 0.11, stun: 0.6, heavy: true, limb: 'rh' })] }),
  counter: mv('counter', { name: 'STONE SKIN SMASH', style: 'hook', dur: 0.8, armor: 0.4, hits: [hit({ t0: 0.22, t1: 0.36, from: [1.0, 1.3, 0.4], to: [-0.3, 1.25, 1.85], r: 0.6, damage: 28.1, kb: 12, up: 3, stop: 0.11, stun: 0.55, heavy: true, limb: 'lh' })] }),
}
const BOULDER_MOVES: MoveSet = paced({ ...BOULDER_BASE, air: airString(BOULDER_BASE.airLight, [{ name: 'BOULDER DROP', style: 'hook', limb: 'rh' }, { name: 'ROCK BACKHAND', style: 'hook', limb: 'lh' }, { name: 'KNEE OF STONE', style: 'kickFront', limb: 'rf', low: true }, { name: 'HAMMER FALL', style: 'overhead', limb: 'body' }]) }, 0.55)

export const boulder: HeroDef = {
  id: 'boulder',
  name: 'BOULDER',
  anime: 'original',
  shift: { kind: 'element', element: 'earth' },
  rocks: true,
  status: 'ported',
  stats: { hp: 204, attack_speed: 0.9, damage: 5, reach: 1.1, knockback: 1.1, poise: 66 },
  moves: BOULDER_MOVES,
  movement: { base: { run_speed: 8.0, sprint_speed: 10.8, jump_vel: 10.0, double_jump_vel: 9.0, air_control: 0.65 }, flow: { ground_pound_shock_radius: 4, wall_kick_up: 13 } },
  kit: {
    a1: { name: 'BOULDER TOSS', cd: 7, windup: 0.78, recover: 0.3, anim: 'kick', tint: { main: 0x9a7a58, accent: 0xe8d0a8 }, do: [{ kind: 'projectile', speed: 22, damage: 31.3, radius: 0.9, life: 2, gravity: 10, knockback: 13, up: 4, stun: 0.45, explode: 2.6, crater: 0.4, elem: 'earth', shape: 'rock', size: 1.6 }], note: 'Rip a rock out of the ground and throw it. It breaks walls.', status: 'ported' },
    a2: { name: 'FAULT LINE', cd: 9, windup: 0.62, recover: 0.35, anim: 'spin_kick', tint: { main: 0x86603f, accent: 0x8cf05a }, do: [{ kind: 'projectile', speed: 17, damage: 29, radius: 1.2, life: 1.2, knockback: 4, up: 12, stun: 0.6, pierce: 8, ground: true, elem: 'earth', shape: 'spikes', size: 1.4 }], note: 'Rock spikes race along the ground and throw enemies into the air.', status: 'ported' },
    a3: { name: 'TITAN FISTS', cd: 8, windup: 0.5, recover: 0.3, anim: 'kick', tint: { main: 0x9a7a58, accent: 0x8cf05a }, do: [{ kind: 'projectile', count: 2, delay: 0.28, speed: 28, damage: 15, radius: 1.1, life: 1.4, homing: 0.3, knockback: 12, up: 5, stun: 0.5, explode: 2.2, elem: 'earth', shape: 'giantfist', size: 1.6 }], note: 'Two fists of stone, as big as he is, fly at the enemy.', status: 'ported' },
    a4: { name: 'STONE TOMB', cd: 9, windup: 0.5, recover: 0.3, anim: 'spin_kick', tint: { main: 0x86603f, accent: 0x8cf05a }, do: [{ kind: 'blast', at: 'foe', range: 15, radius: 3, damage: 4, pulses: 3, every: 0.22, pull: 8, stun: 0.5, elem: 'earth', fall: false }, { kind: 'projectile', sky: true, speed: 34, damage: 20, radius: 1.3, life: 2, homing: 0.6, knockback: 10, up: 9, stun: 0.7, explode: 3.6, crater: 0.8, elem: 'earth', shape: 'rock', size: 2.8 }], note: 'The ground holds the enemy, and a rock as big as a house closes the tomb.', status: 'ported' },
    q: { name: 'STONE DRAGON', cd: 28, windup: 1, recover: 0.4, anim: 'spin_kick', guarded: true, tint: { main: 0x8a6a48, accent: 0x8cf05a }, do: [{ kind: 'dragon', elem: 'earth', speed: 14, life: 5.5, radius: 1.8, damage: 8, tail: 3, knockback: 7, up: 7, stun: 0.4, explode: 7, boom: 21, crater: 1.6 }], note: 'A dragon circles you. You hit: it bites. You block: it curls around you. You cast: it breathes rocks. It ends in a dive.', status: 'ported' },
    e: { name: 'STONE PILLAR', cd: 5, windup: 0.45, recover: 0.3, anim: 'kick', tint: { main: 0xa07a4a, accent: 0xd8c3a5 }, do: [{ kind: 'object', what: 'pillar', at: 'self', size: 0.85, hp: 40, life: 6, twin: 12, grow: { time: 1.1, size: 2.4 } }], note: 'A pillar lifts you up, a second one throws the target into the air. Hold to grow them. Punch a pillar to shoot it.', status: 'ported' },
    f: { name: 'WALL OF STONE', cd: 7, windup: 0.45, recover: 0.3, anim: 'kick', tint: { main: 0x8a7a68, accent: 0xd8c3a5 }, do: [{ kind: 'object', what: 'stone-wall', at: 'aim', range: 4, hp: 60, life: 10, grow: { time: 1.1, size: 2.3 } }], note: 'A wide stone wall in front of you. Hold to grow it. Punch it to shoot the stones.', status: 'ported' },
    ult: [{ name: 'METEOR SLAM', cd: 16.65, windup: 0.8, recover: 0.5, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0x9a6a3a, accent: 0xffd35a }, do: [{ kind: 'dash', speed: 8, time: 0.55, lift: 14, damage: 0, radius: 0 }, { kind: 'blast', radius: 8, damage: 32, dpf: 6, knockback: 16, up: 8, stun: 0.7, elem: 'earth', crater: 2.2, onLand: true }], note: 'Leap, slam down, crater and debris.', status: 'approximated' }, ...BOULDER_FORMS.ult],
    forms: BOULDER_FORMS.forms,
    evo: BOULDER_FORMS.evo,
  },
  look: {
    build: 'heavy',
    skin: 0xc98458, hair: 0x4a2c1a, hairTip: 0x5e3a22, top: 0x55702c, top2: 0x3e5420, pants: 0xb08a5a, shoes: 0x3a2a1e, wrap: 0x4a3426, sash: 0x5d7a30, glow: 0xb8ff4a,
    eyes: { iris: 0x6a3f1f, brow: 0x3a2214, angry: 0.5 },
    pantsBaggy: 1.45,
    bare: true,
    // references/heroes/boulder: messy brown hair, green headband with tails, green sleeveless top with a glowing
    // rune, wide leather belt with a big buckle, ragged green cloth panels over the baggy tan trousers, rock plates
    // on the right shoulder, the knees and the shins, dark forearm and ankle wraps, bare feet
    hairLocks: [
      [0, 0.3, 0.11, 0.055, 0], [0.8, 0.65, 0.105, 0.055, 0], [-0.8, 0.7, 0.1, 0.055, 0], [1.8, 1.0, 0.1, 0.055, 0], [-1.8, 0.95, 0.105, 0.055, 0],
      [2.8, 0.7, 0.11, 0.06, 0], [-2.8, 0.75, 0.1, 0.06, 0], [3.14, 0.3, 0.1, 0.06, 0], [0.4, -0.2, 0.1, 0.05, 0], [-0.4, -0.15, 0.095, 0.05, 0],
      [1.3, 0.35, 0.09, 0.05, 0], [-1.3, 0.4, 0.095, 0.05, 0], [0, 1.3, 0.1, 0.055, 0], [0.7, 1.4, 0.09, 0.05, 0], [-0.7, 1.35, 0.09, 0.05, 0],
      [2.3, 1.2, 0.085, 0.05, 0], [-2.3, 1.25, 0.085, 0.05, 0],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.625, sy: 1.15, sz: 1.0625, at: [0, 0.07, 0], c: 'top' },
      // glowing earth rune on the chest
      { k: 'box', bone: 'spine_03', size: [0.08, 0.08, 0.008], at: [0, -0.05, -0.2], rot: [0, 0, Math.PI / 4], c: 'glow', glow: true, outline: 0 },
      // wide leather belt and a big buckle
      { k: 'cyl', bone: 'pelvis', rt: 0.2125, rb: 0.225, h: 0.085, at: [0, 0.07, 0], c: 0x6b4a2a },
      { k: 'box', bone: 'pelvis', size: [0.1, 0.075, 0.025], at: [0, 0.07, -0.2], c: 0xc9a24a, outline: 0.005 },
      { k: 'box', bone: 'pelvis', size: [0.06, 0.04, 0.028], at: [0, 0.07, -0.202], c: 0x6b4a2a, outline: 0 },
      // cloth panels: green front and back over a wider dark under-layer; segmented, they swing and stay off the legs
      // (3 panels, 8 segments: each segment is a draw call, the hero budget is 40)
      { k: 'tail', bone: 'pelvis', at: [0, 0.03, -0.2], w: 0.17, len: 0.36, rot: [0.05, 0, 0], c: 'sash', stiff: 12, segs: 3, curl: 0.08, collide: true },
      { k: 'tail', bone: 'pelvis', at: [0.02, 0.035, -0.19], w: 0.28, len: 0.3, rot: [0.04, 0, 0], c: 0x4a3426, stiff: 12, segs: 2, curl: 0.08, collide: true },
      { k: 'tail', bone: 'pelvis', at: [0, 0.03, 0.2], w: 0.22, len: 0.36, rot: [-0.16, 0, 0], c: 'sash', stiff: 12, segs: 3, curl: 0.02, collide: true }, // tilted out over the seat (close in, the trousers showed through)
      // rock plates on the right shoulder
      { k: 'blob', bone: 'upperarm_r', r: 0.09, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 3, at: [0.02, 0.07, 0], c: 0x8a7d74 },
      { k: 'blob', bone: 'upperarm_r', r: 0.08, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 4, at: [0.08, 0.04, 0.06], c: 0x8a7d74 },
      { k: 'blob', bone: 'upperarm_r', r: 0.07, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 5, at: [0.06, 0.04, -0.07], c: 0x8a7d74 },
      { k: 'blob', bone: 'upperarm_r', r: 0.065, detail: 0, sx: 1.1, sy: 0.9, jit: 0.025, seed: 6, at: [0.13, 0.05, 0], c: 0x7a6e66 },
      // rock knee and shin plates
      { k: 'blob', bone: 'calf_{s}', r: 0.095, detail: 0, sx: 1.0, sy: 0.9, sz: 0.8, jit: 0.03, seed: 7, at: [0, 0.0, -0.06], c: 0x8a7d74 },
      { k: 'blob', bone: 'calf_{s}', r: 0.09, detail: 0, sx: 0.95, sy: 1.15, sz: 0.75, jit: 0.03, seed: 11, at: [0, -0.15, -0.05], c: 0x8a7d74 },
      { k: 'blob', bone: 'calf_{s}', r: 0.075, detail: 0, sx: 0.95, sy: 1.1, sz: 0.75, jit: 0.025, seed: 13, at: [0, -0.27, -0.045], c: 0x7a6e66 },
      // dark forearm bracers and ankle wraps
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.0754, rb: 0.0715, h: 0.1, seg: 7, at: [0.15, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.062, rb: 0.066, h: 0.07, seg: 8, at: [0, -0.37, 0], c: 'wrap', outline: 0.005 },
      // headband with two tails
      { k: 'cyl', bone: 'head', rt: 0.168, rb: 0.168, h: 0.04, seg: 9, open: true, at: [0, 0.2, 0], c: 'sash', outline: 0.006 },
      { k: 'tail', bone: 'head', at: [0.05, 0.2, 0.16], w: 0.04, len: 0.28, rot: [-0.9, 0.3, 0], c: 'sash', stiff: 14, segs: 2 },
      { k: 'tail', bone: 'head', at: [-0.03, 0.2, 0.16], w: 0.04, len: 0.24, rot: [-0.7, -0.2, 0], c: 'sash', stiff: 14, segs: 2 },
    ],
  },
}
