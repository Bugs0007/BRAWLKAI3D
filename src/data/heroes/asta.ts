// ASTA (Black Clover). Moves from docs/roster-parts/heroes-packs.md. Anti-magic swords, black bull robe.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'DEMON-SLAYER RUSH',
  cd: 3.1,
  windup: 0.19,
  recover: 0.21,
  anim: 'kick',
  tint: { main: 0x1a1a22, accent: 0xe8e8ee },
  do: [{ kind: 'dash', speed: px(460), time: 0.2, hold: 0.58, damage: dm(17), radius: px(8), knockback: 6, up: 2.4, stun: 0.34 }],
  note: 'Sword rush. Hold to go further.',
  status: 'ported',
}
const F: Ability = {
  name: 'BLACK SLASH',
  cd: 3.6,
  windup: 0.2,
  recover: 0.23,
  anim: 'kick',
  tint: { main: 0x14141a, accent: 0x7a3cd0 },
  do: [{ kind: 'projectile', speed: px(390), damage: dm(15), dpf: dm(1.5), radius: px(6), life: 240 / 390, knockback: 4, pierce: 2, shape: 'crescent', size: 1.1 }],
  note: 'Anti-magic crescent. Passes through 3 targets.',
  status: 'ported',
}
const DIVIDER = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 0.1,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0x4a0a14, accent: 0xff4a4a } : { main: 0x14141a, accent: 0xe8e8ee },
  do: [{ kind: 'blast', at: 'self', radius: px(53 + 10 * (form - 1)), damage: dm(34 + 8 * (form - 1)), knockback: 8.4 + 0.8 * (form - 1), up: 3, shape: 'ring' }],
  note: 'Instant cleave around Asta with the huge sword.',
  status: 'ported',
})
const Q: Ability = {
  name: 'CAUSALITY BREAK',
  cd: 5.6,
  windup: 0.16,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0x14141a, accent: 0xb0b0c0 },
  do: [{ kind: 'strikes', absorb: px(38), hits: [{ t: 0.0, damage: dm(16), reach: px(43), radius: px(23), knockback: 3, up: 0.8, stun: 0.29 }] }],
  note: 'Cut forward. Removes energy shots near him. 2D also clears his own burning (not ported).',
  status: 'approximated',
}

// Anti-magic black sword: two brutal wild swings.
const ASTA_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'WILD SWING', style: 'slashH', dur: 0.6, lunge: 3.5, cancels: [{ from: 0.3, to: 0.6, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.22, t1: 0.36, from: [1.3, 1.5, 0.3], to: [-1.2, 1.0, 2.0], r: 0.5, damage: 17.2, kb: 4.5, up: 2, stop: 0.08, limb: 'weapon' })] }),
    mv('light', { name: 'BLACK SLASH', style: 'slashV', dur: 0.72, lunge: 5, hits: [hit({ t0: 0.3, t1: 0.44, from: [0.2, 2.4, 0.5], to: [0.1, 0.3, 2.2], r: 0.55, damage: 24.4, kb: 11, up: 4, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'DEMON SLAYER CHOP', style: 'overhead', dur: 0.95, lunge: 5.5, move: 0.1, hits: [hit({ t0: 0.45, t1: 0.6, from: [0.1, 2.5, 0.7], to: [0, 0.3, 2.4], r: 0.6, damage: 35.9, kb: 14, up: 3, stop: 0.12, stun: 0.55, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR HACK', style: 'slashH', dur: 0.46, grav: 0.45, hits: [hit({ t0: 0.14, t1: 0.26, from: [1.2, 1.4, 0.4], to: [-1.1, 1.1, 1.9], r: 0.46, damage: 11.5, kb: 4.5, up: 2, limb: 'weapon' })], cancels: [{ from: 0.24, to: 0.46, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'FIVE LEAF CHARGE', style: 'thrust', dur: 0.65, lunge: 8.5, lungeT: 0.25, hits: [hit({ t0: 0.12, t1: 0.3, from: [0.1, 1.3, 0.8], to: [0, 1.2, 2.8], r: 0.5, damage: 17.2, kb: 10, up: 3, stop: 0.09, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'UPWARD HEAVE', style: 'slashUp', dur: 0.7, lunge: 2.5, hits: [hit({ t0: 0.22, t1: 0.36, from: [0.3, 0.3, 1.2], to: [0, 2.8, 1.4], r: 0.5, damage: 15.9, kb: 3.5, up: 16, stop: 0.09, stun: 1.0, limb: 'weapon' })], cancels: [{ from: 0.36, to: 0.58, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'ANTI-MAGIC SMASH', style: 'overhead', dur: 0.66, grav: 0.3, hits: [hit({ t0: 0.2, t1: 0.35, from: [0, 2.5, 0.6], to: [0, 0.3, 1.8], r: 0.55, damage: 20.1, kb: 7, up: 0, down: true, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'BLACK GUARD BREAK', style: 'slashH', dur: 0.76, armor: 0.4, hits: [hit({ t0: 0.2, t1: 0.36, from: [1.3, 1.3, 0.3], to: [-1.3, 1.1, 2.1], r: 0.58, damage: 23, kb: 12, up: 3, stop: 0.11, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const asta: HeroDef = {
  id: 'asta',
  name: 'ASTA',
  anime: 'Black Clover',
  shift: { kind: 'dash', name: 'BLACK BULL CHARGE', cooldown: 2 },
  status: 'approximated',
  stats: { hp: 205, attack_speed: 1.2, damage: 2.15, reach: 1, knockback: 1, poise: 0, speed: 1.01 },
  moves: ASTA_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [DIVIDER('BLACK DIVIDER', 1), DIVIDER('BLACK DIVIDER', 2), DIVIDER('UNION: BLACK DIVIDER', 3), DIVIDER('TRUE UNION: BLACK DIVIDER', 4)],
    q: Q,
    forms: [
      { name: 'ANTI-MAGIC AWAKENING', speed: 1.08, damage: 1.13, knockback: 1.12, reach: 2, reflect: 0.1 },
      { name: 'BLACK ASTA', speed: 1.15, damage: 1.23, knockback: 1.18, reach: 4, fly: true, reflect: 0.1 },
      { name: 'DEVIL UNION', speed: 1.19, damage: 1.32, knockback: 1.27, reach: 6, fly: true, reflect: 0.15 },
      { name: 'TRUE DEVIL UNION', speed: 1.23, damage: 1.44, knockback: 1.36, reach: 9, fly: true, reflect: 0.2 },
    ],
  },
  look: {
    build: 'normal',
    skin: 0xefbd91, hair: 0xe6e2c8, hairTip: 0xc2c8c2, top: 0x1c1a26, top2: 0xe1d7b9, pants: 0x4f5c76, shoes: 0x69372d, wrap: 0x292438, sash: 0x34414f, glow: 0xcc3a40,
    eyes: { iris: 0x3e8e57, pupil: 0x101810, brow: 0xc2c8c2, angry: 0.7 },
    pantsBaggy: 1.15,
    hairLocks: [
      [0, 0.15, 0.19, 0.055, 0.3], [0.5, 0.4, 0.2, 0.055, 0.3], [-0.5, 0.4, 0.2, 0.055, 0.3], [1.1, 0.6, 0.18, 0.05, 0.3], [-1.1, 0.6, 0.18, 0.05, 0.3],
      [1.8, 0.8, 0.17, 0.05, 0.3], [-1.8, 0.8, 0.17, 0.05, 0.3], [2.6, 0.7, 0.17, 0.05, 0.3], [-2.6, 0.7, 0.17, 0.05, 0.3], [3.1, 0.6, 0.18, 0.05, 0.3],
      [0.25, -0.3, 0.17, 0.05, 0.3], [-0.25, -0.3, 0.17, 0.05, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.2, 0.01], at: [0, 0.0, -0.12], c: 'top2', outline: 0 }, // front opening (was at +z: on the back)
      { k: 'torus', bone: 'neck_01', r: 0.075, tube: 0.03, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.08, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'spine_03', at: [0, 0.05, 0.13], w: 0.3, len: 0.6, rot: [-0.05, 0, 0], c: 'top', stiff: 30, segs: 2 }, // Black Bull robe on the back (was at -z: hung in front)
      { k: 'tail', bone: 'neck_01', at: [0, 0.02, 0.08], w: 0.07, len: 0.4, rot: [-0.2, 0, 0], c: 0xe8e8ee, stiff: 18, segs: 3 }, // falls down the back (was -1.2: stuck out like a rod)
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.05, rb: 0.05, h: 0.07, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'box', bone: 'hand_{s}', size: [0.05, 0.05, 0.05], at: [0.05, 0, 0], c: 0x1c1a26, outline: 0 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.062, rb: 0.062, h: 0.04, seg: 7, at: [0, -0.3, 0], c: 'wrap', outline: 0.005 },
      { k: 'box', bone: 'spine_03', size: [0.3, 0.03, 0.01], at: [0, 0.14, -0.02], rot: [0, 0, 0.2], c: 'sash', outline: 0 },
    ],
  },
}
