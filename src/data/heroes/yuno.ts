// YUNO (Black Clover). Moves from docs/roster-parts/heroes-packs.md. Wind mage, green clover mantle.
import { dm, px, type Ability, type HeroDef } from './types'

const E: Ability = {
  name: 'GALE STEP',
  cd: 3.2,
  charges: 2,
  windup: 0.085,
  recover: 0.14,
  anim: 'kick',
  tint: { main: 0x6fe39a, accent: 0xefffe0 },
  do: [{ kind: 'dash', speed: px(560), time: 0.16, hold: 0.3, damage: dm(8), radius: px(6), knockback: 3.7, up: 2.2, stun: 0.22 }],
  note: 'Air dash. 2 charges.',
  status: 'ported',
}
const F: Ability = {
  name: 'TORNADO FANG',
  cd: 3,
  windup: 0.17,
  recover: 0.18,
  anim: 'kick',
  tint: { main: 0x3cbf77, accent: 0xd5ffc2 },
  do: [{ kind: 'projectile', speed: px(430), damage: dm(13), dpf: dm(1.4), radius: px(5), life: 290 / 430, knockback: 4, pierce: 3, shape: 'crescent', size: 1.2 }],
  note: 'Wind vortex. Passes through 4 targets.',
  status: 'ported',
}
const STORM = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0xc7fba5, accent: 0xfff6ac } : { main: 0x3cbf77, accent: 0xd5ffc2 },
  do: [{ kind: 'beam', range: px(270), width: px(8 + 2 * (form - 1)), damage: dm(27 + 6 * (form - 1)), time: 0.52, knockback: 9.4, stun: 0.3 }],
  note: 'Long wind lance.',
  status: 'ported',
})
const Q: Ability = {
  name: 'GALE VORTEX',
  cd: 6.7,
  windup: 0.22,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0x46bd8c, accent: 0xcefff0 },
  do: [
    { kind: 'blast', at: 'foe', range: px(133), radius: px(42), damage: dm(4), pulses: 2, every: 0.17, pull: 5, stun: 0.18, shape: 'column' },
    { kind: 'blast', at: 'foe', range: px(133), radius: px(34), damage: dm(11), knockback: 4, up: 6, stun: 0.32, shape: 'burst' },
  ],
  note: 'Two pulls, then a launch on a marked spot. 2D locks the mark at cast; here it follows the nearest foe.',
  status: 'approximated',
}

export const yuno: HeroDef = {
  id: 'yuno',
  name: 'YUNO',
  anime: 'Black Clover',
  shift: { kind: 'flight', name: 'SYLPH FLIGHT', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 96, attack_speed: 1.2, damage: 1.1, reach: 1, knockback: 1, poise: 0, speed: 1.06, flies: true },
  kit: {
    e: E,
    f: F,
    ult: [STORM('SPIRIT STORM', 1), STORM('SPIRIT STORM', 2), STORM('BOREAS: SPIRIT STORM', 3), STORM('STAR MAGIC: SPIRIT STORM', 4)],
    q: Q,
    forms: [
      { name: 'SPIRIT DIVE', speed: 1.1, damage: 1.1, knockback: 1.06, reach: 2, fly: true },
      { name: 'SPIRIT OF ZEPHYR', speed: 1.15, damage: 1.19, knockback: 1.13, reach: 4, fly: true },
      { name: 'SPIRIT OF BOREAS', speed: 1.2, damage: 1.28, knockback: 1.19, reach: 6, fly: true },
      { name: 'STAR MAGIC', speed: 1.24, damage: 1.39, knockback: 1.26, reach: 8, fly: true },
    ],
  },
  look: {
    build: 'slim',
    skin: 0xedca9e, hair: 0x2e2637, hairTip: 0x3e3550, top: 0x302c3f, top2: 0x4bba75, pants: 0x343042, shoes: 0x6e523a, wrap: 0xd4bb70, sash: 0xd7bd63, glow: 0x6fe39a,
    eyes: { iris: 0xa27228, pupil: 0x2a1c08, brow: 0x2e2637, angry: 0.4 },
    pantsBaggy: 1.1,
    hairLocks: [
      [0, 0.2, 0.16, 0.05, 0.3], [0.7, 0.45, 0.17, 0.05, 0.3], [-0.7, 0.45, 0.17, 0.05, 0.3], [1.4, 0.7, 0.16, 0.05, 0.3], [-1.4, 0.7, 0.16, 0.05, 0.3],
      [2.4, 0.7, 0.15, 0.05, 0.3], [-2.4, 0.7, 0.15, 0.05, 0.3], [3.1, 0.6, 0.16, 0.05, 0.3],
      [0.45, 0.1, 0.2, 0.045, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.03, 0.2, 0.01], at: [0, 0, 0.11], c: 'sash', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.085, tube: 0.04, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'tail', bone: 'spine_03', at: [0, 0.1, -0.12], w: 0.3, len: 0.55, rot: [0.05, 0, 0], c: 'top2', stiff: 30, segs: 2 },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'box', bone: 'upperarm_{s}', size: [0.04, 0.06, 0.02], at: [0.12, 0.03, 0], c: 'top2', outline: 0 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.045, rb: 0.045, h: 0.05, seg: 7, at: [0.18, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'blob', bone: 'hand_{s}', r: 0.045, detail: 0, at: [0.04, 0, 0], c: 'glow', glow: true, alpha: 0.5 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.06, rb: 0.06, h: 0.03, seg: 7, at: [0, -0.3, 0], c: 'wrap', outline: 0.005 },
    ],
  },
}
