// RUKIA KUCHIKI (Bleach). Moves from docs/roster-parts/heroes-packs.md section RUKIA.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Look from the 2D palette (SUPAFIGH/src/art/bleachArt.ts, design 'rukia').
import { dm, px, type Ability, type HeroDef } from './types'

const SHIRAFUNE: Ability = {
  name: 'SHIRAFUNE',
  cd: 3.25,
  charges: 2,
  windup: 0.12,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0xbfeaff, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(430), time: 0.16, hold: 0.31, damage: dm(10), radius: px(5), knockback: 5, up: 1, stun: 0.54 }],
  note: 'Short ice lunge. Tap .16 s, hold .31 s. Long stun .54 s. 2 charges, 3.25 s refill.',
  status: 'ported',
}
const HAKUREN: Ability = {
  name: 'TSUGI NO MAI, HAKUREN',
  cd: 3.35,
  windup: 0.2,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0x8fe0ff, accent: 0xf5ffff },
  do: [{ kind: 'beam', range: px(205), width: px(2), widthMax: px(8), damage: dm(13), damageMax: dm(24), charge: 0.76, time: 0.38, knockback: 5, knockbackMax: 10 }],
  note: 'Narrow frost stream, hold for a wide wave. No aim up and down; no multi-team share.',
  status: 'approximated',
}
const SOME = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 0.1,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0xe8fbff, accent: 0x9fd0ff } : { main: 0x7fd8ff, accent: 0xffffff },
  do: [{ kind: 'blast', at: 'self', radius: px(45 + 9 * (form - 1)), damage: dm(30 + 8 * (form - 1)), knockback: 10, up: 4, shape: 'column' }],
  note: 'Ice erupts at once around Rukia. Fires after .1 s (2D: same tick) and she is guarded.',
  status: 'ported',
})
const SNARE: Ability = {
  name: 'WHITE RIBBON SNARE',
  cd: 6.1,
  windup: 0.1,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xcfefff, accent: 0xffffff },
  do: [
    {
      kind: 'strikes',
      marked: true,
      reach: px(126),
      time: 0.75,
      hits: [
        { t: 0.37, damage: dm(4), reach: px(126), radius: px(26), knockback: 0, up: 0, stun: 0.23 },
        { t: 0.53, damage: dm(16), reach: px(126), radius: px(26), knockback: 0, up: 0, stun: 0.28, lift: px(242) },
      ],
    },
  ],
  note: 'Bind, then an ice column. The 85% slow of the bind is not ported; the column lifts the foe.',
  status: 'approximated',
}

export const rukia: HeroDef = {
  id: 'rukia',
  name: 'RUKIA',
  anime: 'Bleach',
  shift: { kind: 'blink', name: 'SHUNPO STEP', cooldown: 1 },
  status: 'approximated',
  stats: { hp: 125, attack_speed: 1.2, damage: 1.2, reach: 1, knockback: 1, poise: 0, speed: 1.05 },
  kit: {
    e: SHIRAFUNE,
    f: HAKUREN,
    ult: [SOME('SOME NO MAI, TSUKISHIRO', 1), SOME('WHITE HAZE', 2), SOME('ABSOLUTE ZERO', 3), SOME('HAKKA NO TOGAME', 4)],
    q: SNARE,
    forms: [
      { name: 'SODE NO SHIRAYUKI', speed: 1.12, damage: 1.1, knockback: 1.09, reach: 2 },
      { name: 'WHITE HAZE', speed: 1.16, damage: 1.21, knockback: 1.17, reach: 4 },
      { name: 'ABSOLUTE ZERO', speed: 1.19, damage: 1.32, knockback: 1.25, reach: 6 },
      { name: 'HAKKA NO TOGAME', speed: 1.23, damage: 1.46, knockback: 1.37, reach: 8, fly: true },
    ],
  },
  look: {
    build: 'slim',
    skin: 0xf0ccba, hair: 0x23243d, hairTip: 0x3a3d63, top: 0x2c2a42, top2: 0xf0eff7, pants: 0x24283b, shoes: 0xb6abb6, wrap: 0xf0eff7, sash: 0xf0eff7, glow: 0xbfeaff,
    eyes: { iris: 0x524d83, pupil: 0x1a1830, brow: 0x23243d, angry: 0.35, lash: true },
    pantsBaggy: 1.2,
    hairLocks: [
      [0.5, 0.15, 0.12, 0.05, 0.3], [-0.5, 0.15, 0.12, 0.05, 0.3], [1.2, 0.0, 0.14, 0.05, 0.3], [-1.2, 0.0, 0.14, 0.05, 0.3],
      [1.9, -0.1, 0.13, 0.05, 0.3], [-1.9, -0.1, 0.13, 0.05, 0.3], [2.7, 0.0, 0.14, 0.05, 0.3], [-2.7, 0.0, 0.14, 0.05, 0.3], [3.1, 0.2, 0.15, 0.055, 0.3],
      [0, 0.1, 0.19, 0.03, 0.4],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.1, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.05, 0.18, 0.01], at: [0.03, 0.0, 0.11], rot: [0, 0, 0.5], c: 'top2', outline: 0 },
      { k: 'box', bone: 'spine_03', size: [0.05, 0.18, 0.01], at: [-0.03, 0.0, 0.11], rot: [0, 0, -0.5], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.07, tube: 0.025, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.14, rb: 0.15, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, -0.15], w: 0.12, len: 0.32, rot: [0.05, 0, 0], c: 'sash', stiff: 40, segs: 2 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.07, 0.07, 0.07], at: [0.19, 0, 0], c: 'top2', outline: 0 },
      { k: 'box', bone: 'hand_{s}', size: [0.04, 0.02, 0.04], at: [0.1, 0, 0], c: 'wrap', outline: 0 },
      { k: 'box', bone: 'pelvis', size: [0.02, 0.5, 0.03], at: [0.17, 0.1, 0.0], rot: [0, 0, 1.45], c: 'wrap' },
      { k: 'tail', bone: 'pelvis', at: [0.28, 0.1, 0.0], w: 0.05, len: 0.35, rot: [0, 0, 0], c: 'glow', stiff: 14, segs: 3, glow: true },
    ],
  },
}
