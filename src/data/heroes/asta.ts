// ASTA (Black Clover). Moves from docs/roster-parts/heroes-packs.md. Anti-magic swords, black bull robe.
import { dm, px, type Ability, type HeroDef } from './types'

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

export const asta: HeroDef = {
  id: 'asta',
  name: 'ASTA',
  anime: 'Black Clover',
  shift: { kind: 'dash', name: 'BLACK BULL CHARGE', cooldown: 2 },
  status: 'approximated',
  stats: { hp: 106, attack_speed: 1.2, damage: 1.1, reach: 1, knockback: 1, poise: 0, speed: 1.01 },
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
      { k: 'box', bone: 'spine_03', size: [0.1, 0.2, 0.01], at: [0, 0.0, 0.12], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.075, tube: 0.03, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.08, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'spine_03', at: [0, 0.05, -0.13], w: 0.3, len: 0.6, rot: [0.05, 0, 0], c: 'top', stiff: 30, segs: 2 },
      { k: 'tail', bone: 'neck_01', at: [0, 0.02, 0.08], w: 0.07, len: 0.4, rot: [-1.2, 0, 0], c: 0xe8e8ee, stiff: 18, segs: 3 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.05, rb: 0.05, h: 0.07, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'box', bone: 'hand_{s}', size: [0.05, 0.05, 0.05], at: [0.05, 0, 0], c: 0x1c1a26, outline: 0 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.062, rb: 0.062, h: 0.04, seg: 7, at: [0, -0.3, 0], c: 'wrap', outline: 0.005 },
      { k: 'box', bone: 'spine_03', size: [0.3, 0.03, 0.01], at: [0, 0.14, -0.02], rot: [0, 0, 0.2], c: 'sash', outline: 0 },
    ],
  },
}
