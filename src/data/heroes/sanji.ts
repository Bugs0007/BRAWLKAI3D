// SANJI (One Piece). Moves from docs/roster-parts/heroes-packs.md.
// 2D px to 3D m: px(); 2D damage: dm(). Knockback: 2D knock / 40.
// stats.damage 1.25 = 2D hit 1 (5) / 4. Forms 2 to 4 fly (2D stamina meter not ported).
import { dm, px, type Ability, type HeroDef } from './types'

const E: Ability = {
  name: 'COLLIER STRIKE',
  cd: 2.45,
  windup: 0.115,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xf7b550, accent: 0xfff0c0 },
  do: [{ kind: 'dash', speed: px(590), time: 0.155, hold: 0.34, damage: dm(17), radius: px(10), knockback: 6.9, up: 3.5, stun: 0.32 }],
  note: 'Kick dash. Tap 0.155 s, hold to 0.34 s. 8 directions come from the movement keys.',
  status: 'ported',
}
const F: Ability = {
  name: 'CONCASSE BARRAGE',
  cd: 3.65,
  windup: 0.1,
  recover: 0.2,
  anim: 'spin_kick',
  tint: { main: 0xe07832, accent: 0xffd58c },
  do: [{ kind: 'flurry', range: px(28), time: 0.55, every: 0.09, damage: dm(3), last: 2, knockback: 2.1, lastKnockback: 10.5, stun: 0.18, step: px(30) }],
  note: 'Close kick chain, last hit x2 and knocks down. 2D multi-target x0.78 damage not ported.',
  status: 'approximated',
}
const BOEUF = (name: string, form: number, dmg: number, r: number): Ability => ({
  name,
  cd: 16.65,
  windup: 0.1,
  recover: 0.35,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 4 ? { main: 0x4385ea, accent: 0xbdfcff } : form === 3 ? { main: 0xd26d4b, accent: 0xffe0a4 } : form === 2 ? { main: 0xc8323c, accent: 0xffad56 } : { main: 0xdd6632, accent: 0xffd98c },
  do: [{ kind: 'blast', at: 'self', radius: px(r), damage: dm(dmg), knockback: 10.5 + (form - 1), up: 3, stun: 0.4, shape: 'burst', burn: form >= 2 ? 1.5 : 0 }],
  note: 'Instant heel sweep (2D: centered, no charge). Burn is added for flame forms; 2D has no burn. Guarded for 0.1 s.',
  status: 'approximated',
})
const Q: Ability = {
  name: 'PARTY TABLE KICK COURSE',
  cd: 5.7,
  windup: 0.13,
  recover: 0.25,
  anim: 'spin_kick',
  tint: { main: 0xf2b076, accent: 0xffffff },
  do: [{
    kind: 'strikes',
    lunge: px(124),
    hits: [
      { t: 0.13, damage: dm(5), reach: px(30), radius: px(27), knockback: 0.5, up: 0.3, stun: 0.16 },
      { t: 0.25, damage: dm(5), reach: px(40), radius: px(27), knockback: 0.5, up: 0.3, stun: 0.16 },
      { t: 0.39, damage: dm(9), reach: px(52), radius: px(27), knockback: 2.75, up: 6.75, stun: 0.3 },
    ],
  }],
  note: 'Three kicks while moving forward. Final kick throws the foe up.',
  status: 'approximated',
}

export const sanji: HeroDef = {
  id: 'sanji',
  name: 'SANJI',
  anime: 'One Piece',
  shift: { kind: 'flight', name: 'SKY WALK', cooldown: 1.2 },
  status: 'approximated',
  stats: { hp: 96, attack_speed: 1.2, damage: 1.25, reach: 1, knockback: 1, poise: 0, speed: 1.08 },
  kit: {
    e: E,
    f: F,
    ult: [BOEUF('FLAMBAGE SHOT', 1, 33, 38), BOEUF('HELL MEMORIES', 2, 41, 47), BOEUF('BOEUF BURST', 3, 49, 56), BOEUF('IFRIT JAMBE: BOEUF BURST', 4, 57, 65)],
    q: Q,
    forms: [
      { name: 'DIABLE JAMBE', speed: 1.05, damage: 1.09, knockback: 1.07, reach: 1, tint: { main: 0xe77a3e, accent: 0xffd580 } },
      { name: 'HELL MEMORIES', speed: 1.105, damage: 1.19, knockback: 1.17, reach: 3, fly: true, tint: { main: 0xc74332, accent: 0xffad56 } },
      { name: 'AWAKENED EXOSKELETON', speed: 1.15, damage: 1.28, knockback: 1.26, reach: 4, fly: true, tint: { main: 0xd26d4b, accent: 0xffe0a4 } },
      { name: 'IFRIT JAMBE', speed: 1.2, damage: 1.36, knockback: 1.36, reach: 6, fly: true, tint: { main: 0x3f80d8, accent: 0xbbf9ff } },
    ],
    note: 'Flight has no stamina meter here (2D has one).',
  },
  look: {
    build: 'slim',
    skin: 0xe9b88d, hair: 0xefca62, hairTip: 0xf7dc8a, top: 0x29293b, top2: 0x3a3a52, pants: 0x2c2a3b, shoes: 0x212031, wrap: 0xf0f0f4, sash: 0xc68f47, glow: 0xe77a3e,
    eyes: { iris: 0x2a3a5a, pupil: 0x181820, brow: 0xc9a540, angry: 0.3 },
    pantsBaggy: 1,
    hairLocks: [
      [0, 0.25, 0.19, 0.05, 0.3], [0.5, 0.5, 0.17, 0.05, 0.3], [-0.5, 0.5, 0.17, 0.05, 0.3], [1.2, 0.8, 0.15, 0.05, 0.3], [-1.2, 0.8, 0.15, 0.05, 0.3],
      [2.2, 0.9, 0.15, 0.05, 0.3], [-2.2, 0.9, 0.15, 0.05, 0.3], [3.1, 0.8, 0.16, 0.05, 0.3], [0.9, 0.0, 0.21, 0.055, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.1, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.22, 0.01], at: [0, 0.0, 0.11], c: 'wrap', outline: 0 },
      { k: 'box', bone: 'spine_03', size: [0.025, 0.2, 0.012], at: [0, -0.02, 0.118], c: 'sash', outline: 0 },
      { k: 'tail', bone: 'neck_01', at: [0, -0.02, 0.07], w: 0.05, len: 0.2, rot: [0.1, 0, 0], c: 0x2a2a3a, stiff: 30, segs: 1 },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.05, at: [0, 0.08, 0], c: 'pants' },
      { k: 'blob', bone: 'hand_{s}', r: 0.05, detail: 0, at: [0.045, 0, 0], c: 'wrap' },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.062, rb: 0.07, h: 0.14, seg: 8, at: [0, -0.3, 0], c: 'shoes', outline: 0.005 },
      { k: 'box', bone: 'calf_{s}', size: [0.09, 0.05, 0.16], at: [0, -0.41, 0.06], c: 'shoes', outline: 0.005 },
      { k: 'box', bone: 'head', size: [0.07, 0.015, 0.012], at: [0.05, -0.03, 0.17], c: 0x4a3a28, outline: 0 },
    ],
  },
}
