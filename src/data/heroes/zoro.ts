// RORONOA ZORO (One Piece). Moves from docs/roster-parts/heroes-packs.md.
// 2D px to 3D m: px(); 2D damage: dm(). Knockback: 2D knock / 40.
// stats.damage 1.5 = 2D hit 1 (6) / 4. Element is a guess (air: wind slashes).
import { dm, px, type Ability, type HeroDef } from './types'

const E: Ability = {
  name: 'ONI GIRI',
  cd: 2.65,
  windup: 0.19,
  recover: 0.21,
  anim: 'kick',
  tint: { main: 0xcfe8d0, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(660), time: 0.17, hold: 0.32, damage: dm(23), radius: px(12), knockback: 9.5, up: 2, stun: 0.3 }],
  note: 'Dash cut through the foe. Tap 0.17 s, hold to 0.32 s.',
  status: 'ported',
}
const F: Ability = {
  name: '108 POUND PHOENIX',
  cd: 3.9,
  windup: 0.29,
  recover: 0.24,
  anim: 'kick',
  tint: { main: 0x79e0a0, accent: 0xe8ffe0 },
  do: [{ kind: 'projectile', speed: px(450), damage: dm(17), dpf: dm(2), radius: px(12), life: 290 / 450, knockback: 4, pierce: 2, shape: 'crescent', size: 1.3 }],
  note: 'Crescent slash, pierces 2 extra foes. Size 4 + 0.6 per level in 2D: hit radius is a guess.',
  status: 'approximated',
}
const DRAGON = (name: string, form: number, dmg: number, r: number): Ability => ({
  name,
  cd: 16.65,
  windup: 0.1,
  recover: 0.35,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 4 ? { main: 0xed81cb, accent: 0xffd0f0 } : form === 3 ? { main: 0xa4e879, accent: 0xffffff } : form === 2 ? { main: 0x8752bc, accent: 0xdab3ff } : { main: 0x50896c, accent: 0xc4f9a6 },
  do: [{ kind: 'blast', at: 'self', radius: px(r), damage: dm(dmg), knockback: 10.5 + (form - 1), up: 3, stun: 0.4, shape: 'burst' }],
  note: 'Instant cut around Zoro (2D: centered, no charge). Guarded for 0.1 s.',
  status: 'ported',
})
const Q: Ability = {
  name: "LION'S SONG",
  cd: 5.7,
  windup: 0.22,
  recover: 0.14,
  anim: 'kick',
  tint: { main: 0xe8ddd4, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(680), time: 0.16, damage: dm(21), radius: px(14), knockback: 2.1, up: 0.75, stun: 0.34 }],
  note: 'Sheathe, then a fast draw dash. 2D hits every foe on the line: the dash stops at the first foe here.',
  status: 'approximated',
}

export const zoro: HeroDef = {
  id: 'zoro',
  name: 'RORONOA ZORO',
  anime: 'One Piece',
  shift: { kind: 'dash', name: 'ONI CHARGE', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 104, attack_speed: 1.2, damage: 1.5, reach: 1, knockback: 1, poise: 0, speed: 0.98 },
  kit: {
    e: E,
    f: F,
    ult: [DRAGON('DRAGON TWISTER', 1, 38, 51), DRAGON('BLACK ROPE DRAGON TWISTER', 2, 46, 63), DRAGON('KING OF HELL: DRAGON DAMNATION', 3, 54, 75), DRAGON("ASURA: DEAD MAN'S GAME", 4, 62, 87)],
    q: Q,
    forms: [
      { name: 'ARMAMENT HAKI', speed: 1.035, damage: 1.1, knockback: 1.12, reach: 2, tint: { main: 0x50896c, accent: 0xc4f9a6 } },
      { name: 'ENMA UNLEASHED', speed: 1.07, damage: 1.2, knockback: 1.21, reach: 4, tint: { main: 0x8058ad, accent: 0xdab3ff } },
      { name: 'KING OF HELL', speed: 1.105, damage: 1.3, knockback: 1.32, reach: 6, tint: { main: 0x37a572, accent: 0xc4fc8c } },
      { name: 'NINE SWORD STYLE: ASURA', speed: 1.15, damage: 1.4, knockback: 1.44, reach: 8, tint: { main: 0x934583, accent: 0xffb9ed } },
    ],
  },
  look: {
    build: 'normal',
    skin: 0xe7ac80, hair: 0x79c64f, hairTip: 0xa0e070, top: 0x3e813f, top2: 0x9e503f, pants: 0x293b35, shoes: 0x232032, wrap: 0x333145, sash: 0xb4364a, glow: 0xc4f9a6,
    eyes: { iris: 0x2a2020, pupil: 0x2a2020, brow: 0x4a7a30, angry: 0.8, mark: { color: 0x9e503f, side: 1 } },
    pantsBaggy: 1.2,
    hairLocks: [
      [0, 0.3, 0.12, 0.05, 0.3], [0.6, 0.5, 0.12, 0.05, 0.3], [-0.6, 0.5, 0.12, 0.05, 0.3], [1.3, 0.7, 0.11, 0.05, 0.3], [-1.3, 0.7, 0.11, 0.05, 0.3],
      [2.2, 0.8, 0.11, 0.05, 0.3], [-2.2, 0.8, 0.11, 0.05, 0.3], [3.1, 0.7, 0.12, 0.05, 0.3], [0.2, 1.1, 0.14, 0.045, 0.35], [-0.3, 1.1, 0.13, 0.045, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.2, 0.01], at: [0, 0.0, 0.12], c: 'skin', outline: 0 },
      { k: 'box', bone: 'spine_03', size: [0.03, 0.12, 0.012], at: [0.02, 0.0, 0.126], rot: [0, 0, 0.5], c: 'top2', outline: 0 },
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'pelvis', at: [0.12, 0.05, 0.1], w: 0.08, len: 0.3, rot: [-0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      { k: 'box', bone: 'pelvis', size: [0.035, 0.035, 0.5], at: [-0.17, 0.1, 0.08], rot: [0.9, 0.25, 0], c: 0xe8ddd4, outline: 0.005 },
      { k: 'box', bone: 'pelvis', size: [0.035, 0.035, 0.5], at: [-0.17, 0.08, 0.08], rot: [0.8, 0.25, 0], c: 0xaf4338, outline: 0.005 },
      { k: 'box', bone: 'pelvis', size: [0.035, 0.035, 0.5], at: [-0.17, 0.06, 0.08], rot: [0.7, 0.25, 0], c: 0x494559, outline: 0.005 },
      { k: 'box', bone: 'pelvis', size: [0.04, 0.04, 0.05], at: [-0.17, 0.1, -0.12], c: 0xe1b35f, outline: 0 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.05, rb: 0.05, h: 0.06, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.065, rb: 0.07, h: 0.1, seg: 7, at: [0, -0.3, 0], c: 'shoes', outline: 0.005 },
      { k: 'blob', bone: 'head', r: 0.015, detail: 0, at: [0.17, 0.0, 0.0], c: 0xe7bf60 },
      { k: 'blob', bone: 'head', r: 0.015, detail: 0, at: [0.17, -0.04, 0.0], c: 0xe7bf60 },
      { k: 'blob', bone: 'head', r: 0.015, detail: 0, at: [0.17, -0.08, 0.0], c: 0xe7bf60 },
    ],
  },
}
