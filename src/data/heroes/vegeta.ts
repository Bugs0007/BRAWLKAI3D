// VEGETA (Dragon Ball). Moves from docs/roster-parts/heroes-core.md section 5.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Knockback: 2D knock / 40 (same ratio as Sasuke's spear: 420 -> 10).
// stats.damage 1.5 = 2D hit 1 (6) / 4. Element is a guess (air: he always flies).
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'SUPER DASH',
  cd: 2.4,
  windup: 0.14,
  recover: 0.24,
  anim: 'kick',
  tint: { main: 0xf2c84a, accent: 0xfff6c0 },
  do: [{ kind: 'dash', speed: px(310), time: 0.19, hold: 0.44, damage: dm(14), radius: px(7), knockback: 6, up: 2, stun: 0.32 }],
  note: 'Shoulder dash. Tap 0.19 s, hold to 0.44 s. Stun 0.32 s. 2D orb clash and armour not ported.',
  status: 'approximated',
}
const F: Ability = {
  name: 'BIG BANG ATTACK',
  cd: 3.9,
  windup: 0.31,
  recover: 0.24,
  anim: 'kick',
  tint: { main: 0x7a5cff, accent: 0xd9ccff },
  do: [{ kind: 'projectile', speed: px(340), damage: dm(14), dpf: dm(1), radius: px(20), rpf: px(3), life: 216 / 340, knockback: 5, explode: px(40), epf: px(3), shape: 'orb', size: 1.6 }],
  note: 'Fast ki sphere that bursts. Blast radius 40 px is a guess (2D says 45% blast). Does not burn.',
  status: 'approximated',
}
const FLASH = (name: string, form: number, dmg: number, half: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0x4aa8ff, accent: 0xe0f4ff } : form === 2 ? { main: 0xffe060, accent: 0xffffff } : { main: 0xffb42a, accent: 0xfff2b0 },
  do: [{ kind: 'beam', range: px(295), width: px(half), damage: dm(dmg), time: 0.64, every: 0.16, knockback: 8, stun: 0.5 }],
  note: 'Heavy beam on the aim line. 2D grow 0.24 s plus hold 0.40 s. Glass and wood breaking not ported.',
  status: 'approximated',
})
const Q: Ability = {
  name: 'ROYAL KNUCKLE',
  cd: 5.8,
  windup: 0.17,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xffd23a, accent: 0xffffff },
  do: [{
    kind: 'strikes',
    lunge: px(60),
    hits: [
      { t: 0.17, damage: dm(7), reach: px(17), radius: px(20), knockback: 0.8, up: 0.5, stun: 0.23 },
      { t: 0.36, damage: dm(15), reach: px(31), radius: px(30), knockback: 5.5, up: 2.4, stun: 0.26 },
    ],
  }],
  note: 'Close strike, then a ki burst at the impact. 2D skips the burst if the strike missed: here it fires anyway.',
  status: 'approximated',
}

// Saiyan prince: hard precise punches and knees, ki blast finisher.
const VEGETA_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'PRECISE JAB', style: 'jab', dur: 0.42, lunge: 2.2, cancels: [{ from: 0.22, to: 0.42, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.14, t1: 0.21, from: [0.2, 1.35, 0.8], to: [0.15, 1.35, 1.8], r: 0.34, damage: 8, kb: 4, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'KNEE STRIKE', style: 'kickFront', dur: 0.46, lunge: 2.6, cancels: [{ from: 0.24, to: 0.46, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.15, t1: 0.24, from: [0.2, 0.9, 0.7], to: [0.15, 1.2, 1.5], base: [0.2, 0.9, 0], r: 0.4, damage: 9, kb: 4.5, up: 2, limb: 'rf' })] }),
    mv('light', { name: 'GALICK BLAST', style: 'kiBlast', dur: 0.66, lunge: 2.5, hits: [hit({ t0: 0.24, t1: 0.34, from: [0, 1.3, 0.9], to: [0, 1.3, 2.1], r: 0.52, damage: 13, kb: 9, up: 3.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'BIG BANG PUNCH', style: 'jab', dur: 0.84, lunge: 5.5, move: 0.12, hits: [hit({ t0: 0.34, t1: 0.46, from: [0.1, 1.3, 0.9], to: [0, 1.3, 1.9], r: 0.5, damage: 21, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'AIR STRIKE', style: 'hook', dur: 0.37, grav: 0.35, hits: [hit({ t0: 0.1, t1: 0.2, from: [-0.7, 1.3, 0.7], to: [0.5, 1.3, 1.6], r: 0.4, damage: 7.5, kb: 4, up: 2, limb: 'lh' })], cancels: [{ from: 0.18, to: 0.37, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'SHOULDER RUSH', style: 'dive', dur: 0.58, lunge: 9.5, lungeT: 0.22, hits: [hit({ t0: 0.1, t1: 0.26, from: [0.2, 1.3, 0.9], to: [0, 1.2, 1.8], r: 0.45, damage: 12, kb: 9, up: 3, stop: 0.08, limb: 'body' })] }),
  launcher: mv('launcher', { name: 'RISING KNEE', style: 'uppercut', dur: 0.6, lunge: 2, hits: [hit({ t0: 0.17, t1: 0.29, from: [0.2, 0.6, 1.0], to: [0.1, 2.4, 1.1], base: [0.2, 0.9, 0], r: 0.42, damage: 10, kb: 3, up: 14.5, stop: 0.08, stun: 0.9, limb: 'rf' })], cancels: [{ from: 0.29, to: 0.5, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'ELBOW DROP', style: 'overhead', dur: 0.58, grav: 0.3, hits: [hit({ t0: 0.17, t1: 0.31, from: [0, 2.2, 0.5], to: [0, 0.4, 1.4], r: 0.45, damage: 13, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'body' })] }),
  counter: mv('counter', { name: 'FINAL FLASH POINT', style: 'kiBlast', dur: 0.72, armor: 0.3, hits: [hit({ t0: 0.18, t1: 0.3, from: [0, 1.3, 0.9], to: [0, 1.3, 2.2], r: 0.55, damage: 15, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}

export const vegeta: HeroDef = {
  id: 'vegeta',
  name: 'VEGETA',
  anime: 'Dragon Ball',
  shift: { kind: 'flight', name: 'PRINCE FLIGHT', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 175, attack_speed: 1.2, damage: 2.65, reach: 1, knockback: 1, poise: 0, speed: 1.02, flies: true },
  moves: VEGETA_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [FLASH('GALICK GUN', 1, 39, 7), FLASH('FINAL FLASH', 2, 45, 9), FLASH('GOD FINAL FLASH', 3, 51, 11), FLASH('FINAL FLASH EVOLUTION', 4, 57, 13)],
    q: Q,
    forms: [
      { name: 'SUPER SAIYAN', speed: 1.08, damage: 1.12, knockback: 1.06, reach: 1, tint: { main: 0xf5ce4f, accent: 0xfff3b4 } },
      { name: 'SUPER SAIYAN 2', speed: 1.13, damage: 1.2, knockback: 1.13, reach: 1, tint: { main: 0xfff077, accent: 0xffffff } },
      { name: 'SUPER SAIYAN BLUE', speed: 1.19, damage: 1.28, knockback: 1.2, reach: 2, tint: { main: 0x41c8ef, accent: 0xd6fcff } },
      { name: 'BLUE EVOLUTION', speed: 1.24, damage: 1.38, knockback: 1.29, reach: 3, tint: { main: 0x356afa, accent: 0x9fcfff } },
    ],
    note: 'Hair colour does not change with the form: the look data has one hair colour. Aura tints only.',
  },
  look: {
    build: 'normal',
    skin: 0xe7b588, hair: 0x201928, hairTip: 0x3a2e48, top: 0x284b94, top2: 0xe8e7ee, pants: 0x244286, shoes: 0xe8e7ee, wrap: 0xf4f4f8, sash: 0xe3b969, glow: 0xf5ce4f,
    eyes: { iris: 0x2b2135, pupil: 0x2b2135, brow: 0x201928, angry: 0.9 },
    pantsBaggy: 1,
    hairLocks: [
      [0, 1.2, 0.3, 0.06, 0.3], [0.5, 1.25, 0.27, 0.055, 0.3], [-0.5, 1.25, 0.27, 0.055, 0.3], [1.1, 1.2, 0.25, 0.055, 0.3], [-1.1, 1.2, 0.25, 0.055, 0.3],
      [1.8, 1.1, 0.22, 0.05, 0.3], [-1.8, 1.1, 0.22, 0.05, 0.3], [2.6, 1.0, 0.22, 0.05, 0.3], [-2.6, 1.0, 0.22, 0.05, 0.3], [3.1, 0.9, 0.2, 0.05, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.3, 0.2, 0.2], at: [0, 0.0, 0], c: 'top2', outline: 0.006 },
      { k: 'box', bone: 'spine_03', size: [0.07, 0.06, 0.2], at: [0.17, 0.1, 0], c: 'sash', outline: 0.005 },
      { k: 'box', bone: 'spine_03', size: [0.07, 0.06, 0.2], at: [-0.17, 0.1, 0], c: 'sash', outline: 0.005 },
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.06, at: [0, 0.08, 0], c: 'sash' },
      { k: 'blob', bone: 'hand_{s}', r: 0.058, detail: 0, at: [0.045, 0, 0], c: 'wrap' },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.05, rb: 0.052, h: 0.08, seg: 8, at: [0.2, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.07, rb: 0.075, h: 0.2, seg: 8, at: [0, -0.28, 0], c: 'shoes', outline: 0.006 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.078, rb: 0.078, h: 0.03, seg: 8, at: [0, -0.18, 0], c: 'sash', outline: 0.005 },
      { k: 'torus', bone: 'neck_01', r: 0.075, tube: 0.03, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
    ],
  },
}
