// SON GOKU (Dragon Ball). Moves from docs/roster-parts/heroes-core.md section 4.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
import { dm, px, type Ability, type HeroDef } from './types'

const E: Ability = {
  name: 'INSTANT TRANSMISSION',
  cd: 3.6,
  charges: 3,
  recover: 0.08,
  anim: 'idle',
  tint: { main: 0xcff4ff, accent: 0xffffff },
  do: [{ kind: 'blink', range: px(120), behind: true, invuln: 0.26 }],
  note: 'Teleport in the aim direction. With a foe on the line he lands behind the foe. 2D: 8 directions, min range 24 px, jump refresh. 2D charge gap 0.22 s.',
  status: 'approximated',
}
const F: Ability = {
  name: 'KAMEHAMEHA',
  cd: 3.8,
  windup: 0.16,
  recover: 0.2,
  anim: 'idle',
  tint: { main: 0x4fc8ff, accent: 0xffffff },
  do: [{ kind: 'beam', range: px(280), width: px(5), widthMax: px(8), damage: dm(16), damageMax: dm(30), charge: 0.8, time: 0.24, knockback: 3.3, knockbackMax: 6.5 }],
  note: 'Charge 0.16 to 0.8 s. Full charge throws the foe at 640 px/s in 2D (knockbackMax is a near value).',
  status: 'ported',
}
const Q: Ability = {
  name: 'VANISH STRIKE',
  cd: 6,
  windup: 0.24,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xfff0a0, accent: 0xffffff },
  do: [
    { kind: 'blink', range: px(360), behind: true, invuln: 0.3 },
    { kind: 'strikes', hits: [{ t: 0.1, damage: dm(7), reach: px(14), radius: px(14), knockback: 4.4, up: 2.7, stun: 0.3 }, { t: 0.3, damage: dm(22), reach: px(30), radius: px(30), knockback: 5.5, up: 2.5, stun: 0.3 }] },
  ],
  note: 'Teleport behind the target at 360 px, an arrival strike (7) then the contact hit (22).',
  status: 'approximated',
}
// Spirit Bomb: gathered overhead (the windup), then thrown. 2D: speed 260, range 520, radius 60 + 16 x (n-1).
const BOMB = (name: string, form: number, dmg: number, r: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.4,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form === 4 ? { main: 0xd6dde8, accent: 0xffffff } : form === 3 ? { main: 0x3fc0f8, accent: 0xe8fbff } : { main: 0x9fd8ff, accent: 0xffffff },
  do: [{ kind: 'projectile', speed: px(260), damage: dm(dmg), radius: px(18 + 8 * (form - 1)) * 0.5, life: 2, knockback: 10 + form, up: 4, explode: px(r), shape: 'orb', size: 2.5 + form }],
  note: 'Gather overhead then throw. The 2D bomb bursts on the first foe touched and the blast is the whole hit. The gather phase (the bomb grows over his head) is only the windup here.',
  status: 'approximated',
})

export const goku: HeroDef = {
  id: 'goku',
  name: 'GOKU',
  anime: 'Dragon Ball',
  shift: { kind: 'flight', name: 'SUPER FLIGHT', cooldown: 1.8 },
  status: 'approximated',
  note: 'Always flies. Air launch (knee + blink + smash) not in the library. Ultra Instinct counter window (blink charge back, damage x1.3) not in the library: only the dodge chance.',
  stats: { hp: 95, attack_speed: 1.2, damage: 1.35, reach: 1, knockback: 1, poise: 0, speed: 1, formHp: 37.5, flies: true },
  kit: {
    e: E,
    f: F,
    ult: [BOMB('SPIRIT BOMB', 1, 32, 60), BOMB('SUPER SPIRIT BOMB', 2, 54.3, 76), BOMB('UNIVERSAL SPIRIT BOMB', 3, 71.7, 92), BOMB('SILVER SPIRIT BOMB', 4, 89, 108)],
    q: Q,
    forms: [
      { name: 'SUPER SAIYAN', speed: 1.15, damage: 1.05, knockback: 1.25, reach: 3, fly: true, tint: { main: 0xf8e040, accent: 0xfff8c0 } },
      { name: 'SUPER SAIYAN 2', speed: 1.2, damage: 1.15, knockback: 1.35, reach: 5, fly: true, tint: { main: 0xfff060, accent: 0xffffff } },
      { name: 'SUPER SAIYAN BLUE', speed: 1.3, damage: 1.5, knockback: 1.55, reach: 12, fly: true, tint: { main: 0x3fc0f8, accent: 0xe8fbff } },
      { name: 'ULTRA INSTINCT', speed: 1.4, damage: 1.55, knockback: 1.6, reach: 14, fly: true, dodge: 0.62, tint: { main: 0xc9d3e6, accent: 0xffffff }, note: 'Auto dodge 62%, silver hair.' },
    ],
  },
  look: {
    build: 'normal',
    skin: 0xf0c8a0, hair: 0x1a1420, hairTip: 0x2c2434, top: 0xf07a22, top2: 0x2f4ab8, pants: 0xf07a22, shoes: 0x2f4ab8, wrap: 0x2f4ab8, sash: 0x2f4ab8, glow: 0xf8e040,
    eyes: { iris: 0x1a1420, pupil: 0x1a1420, brow: 0x1a1420, angry: 0.5 },
    pantsBaggy: 1.2,
    hairLocks: [
      [0, 0.2, 0.2, 0.06, 0.35], [0.5, 0.45, 0.22, 0.06, 0.35], [-0.5, 0.45, 0.22, 0.06, 0.35], [1.2, 0.8, 0.2, 0.06, 0.35], [-1.2, 0.8, 0.2, 0.06, 0.35],
      [2.1, 1.0, 0.2, 0.06, 0.35], [-2.1, 1.0, 0.2, 0.06, 0.35], [3.1, 0.9, 0.22, 0.06, 0.35], [0, -0.4, 0.16, 0.05, 0.35], [0.3, 0.1, 0.24, 0.055, 0.35],
      [-0.3, 0.1, 0.24, 0.055, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      // blue undershirt at the neck and chest opening
      { k: 'blob', bone: 'neck_01', r: 0.1, sx: 1.2, sy: 0.65, sz: 1, at: [0, 0, 0.0], c: 'top2' },
      { k: 'box', bone: 'spine_03', size: [0.09, 0.2, 0.01], at: [0, 0, -0.11], c: 'top2', outline: 0 },
      // blue belt sash and its tails
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.06, at: [0, 0.08, 0], c: 'sash', outline: 0.006 },
      { k: 'tail', bone: 'pelvis', at: [0.05, 0.05, 0.15], w: 0.07, len: 0.3, rot: [-0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      { k: 'tail', bone: 'pelvis', at: [-0.05, 0.05, 0.15], w: 0.07, len: 0.26, rot: [-0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      // blue wristbands
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.05, rb: 0.05, h: 0.07, seg: 8, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      // sleeves cut at the shoulder: bare upper arm is the skin colour
      { k: 'blob', bone: 'upperarm_{s}', r: 0.055, sx: 1.1, at: [0.1, 0, 0], c: 'skin' },
      // blue boots with turned tops
      { k: 'cyl', bone: 'calf_{s}', rt: 0.06, rb: 0.066, h: 0.2, seg: 8, at: [0, -0.2, 0], c: 'shoes', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.07, rb: 0.07, h: 0.03, seg: 8, at: [0, -0.1, 0], c: 0xe8d060, outline: 0.004 },
    ],
  },
}
