// JIREN (Dragon Ball Super). Moves from docs/roster-parts/heroes-core.md section 6.
// 2D px to 3D m: px(); 2D damage: dm(). Knockback: 2D knock / 40.
// stats.damage 2.2: 2D combo is 22/25/32/48. The higher choice is used (hit 1 / 10). Needs Bhagath's approval (D112 buff).
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: "JIREN'S EYE FORCE",
  cd: 2.6,
  windup: 0.2,
  recover: 0.3,
  anim: 'idle',
  tint: { main: 0xff2a2a, accent: 0xffd0c8 },
  do: [{ kind: 'blast', at: 'self', radius: px(30), damage: dm(18), knockback: 6.75, up: 1.75, stun: 0.34, shape: 'ring', fall: false }],
  note: 'Stands still, one shockwave pushes close rivals once. 2D brake and no turn not ported.',
  status: 'approximated',
}
const F: Ability = {
  name: 'POWER IMPACT',
  cd: 4.2,
  windup: 0.2,
  recover: 0.25,
  anim: 'kick',
  tint: { main: 0xe01818, accent: 0xff8a7a },
  do: [{ kind: 'beam', range: px(270), width: px(6), widthMax: px(10), damage: dm(40), damageMax: dm(70), charge: 0.9, time: 0.28, knockback: 5.25, knockbackMax: 9.5, stun: 0.4 }],
  note: 'Hold to charge 0.2 to 0.9 s. Red sphere as a hitscan beam, damage 40 to 70.',
  status: 'ported',
}
const WAVE = (name: string, form: number, dmg: number, half: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0xff2020, accent: 0xffffff } : { main: 0xc43040, accent: 0xffe2dc },
  do: [{ kind: 'beam', range: px(300), width: px(half), damage: dm(dmg), time: 0.66, every: 0.22, knockback: 8.25, stun: 0.5 }],
  note: 'Huge red wave, one palm forward. 2D grow 0.24 s plus hold 0.42 s. Glass and wood breaking not ported.',
  status: 'approximated',
})
const Q: Ability = {
  name: 'PRIDE STRIKE',
  cd: 5.2,
  windup: 0.2,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xe01818, accent: 0xf4f4f8 },
  do: [{ kind: 'strikes', lunge: px(40), hits: [{ t: 0.2, damage: dm(13), reach: px(18), radius: px(25), knockback: 5.9, up: 2.25, stun: 0.26 }] }],
  note: 'One heavy straight punch.',
  status: 'ported',
}

// Pride Trooper: few slow, crushing strikes. Small motion, very heavy.
const JIREN_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'CRUSHING PUNCH', style: 'jab', dur: 0.6, lunge: 2, cancels: [{ from: 0.33, to: 0.6, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.24, t1: 0.33, from: [0.1, 1.3, 0.8], to: [0.05, 1.3, 1.7], r: 0.46, damage: 12, kb: 5, up: 1.5, stop: 0.08, stun: 0.4, limb: 'rh' })] }),
    mv('light', { name: 'POWER IMPACT', style: 'palm', dur: 0.65, lunge: 2.4, hits: [hit({ t0: 0.28, t1: 0.38, from: [0, 1.3, 0.8], to: [0, 1.3, 1.9], r: 0.55, damage: 16, kb: 10, up: 4, stop: 0.09, stun: 0.5, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'MEDITATION SMASH', style: 'overhead', dur: 0.98, move: 0.1, lunge: 3, hits: [hit({ t0: 0.46, t1: 0.6, from: [0, 2.3, 0.6], to: [0, 0.6, 1.7], r: 0.6, damage: 25, kb: 13.5, up: 3, stop: 0.12, stun: 0.6, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'AIR STRIKE', style: 'hook', dur: 0.46, grav: 0.5, hits: [hit({ t0: 0.16, t1: 0.26, from: [-0.6, 1.3, 0.7], to: [0.4, 1.3, 1.6], r: 0.46, damage: 8.5, kb: 4, up: 2, limb: 'lh' })], cancels: [{ from: 0.24, to: 0.46, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'CHARGING PUNCH', style: 'jab', dur: 0.62, lunge: 8.5, lungeT: 0.24, hits: [hit({ t0: 0.14, t1: 0.3, from: [0.1, 1.3, 0.9], to: [0, 1.3, 1.9], r: 0.5, damage: 13, kb: 10, up: 3, stop: 0.1, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'RISING FIST', style: 'uppercut', dur: 0.7, lunge: 1.5, hits: [hit({ t0: 0.22, t1: 0.34, from: [0.1, 0.5, 1.0], to: [0, 2.4, 1.0], r: 0.48, damage: 11, kb: 3, up: 16, stop: 0.09, stun: 1.0, limb: 'rh' })], cancels: [{ from: 0.34, to: 0.58, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'METEOR DROP', style: 'stomp', dur: 0.66, grav: 0.3, hits: [hit({ t0: 0.2, t1: 0.36, from: [0, 1.6, 0.6], to: [0, 0.2, 1.4], base: [0.2, 0.9, 0], r: 0.55, damage: 15, kb: 7, up: 0, down: true, stop: 0.1, stun: 0.55, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'IRON GUARD BREAK', style: 'palm', dur: 0.8, armor: 0.4, hits: [hit({ t0: 0.22, t1: 0.36, from: [0, 1.3, 0.8], to: [0, 1.3, 1.9], r: 0.6, damage: 16, kb: 12, up: 3, stop: 0.12, stun: 0.55, heavy: true, limb: 'rh' })] }),
}

export const jiren: HeroDef = {
  id: 'jiren',
  name: 'JIREN',
  anime: 'Dragon Ball Super',
  shift: { kind: 'flight', name: 'PRIDE FLIGHT', cooldown: 2 },
  status: 'approximated',
  stats: { hp: 226, attack_speed: 1.2, damage: 4.53, reach: 1, knockback: 1, poise: 0, speed: 1.05 },
  moves: JIREN_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [
      WAVE('FULL POWER ENERGY WAVE', 1, 43, 8),
      WAVE('FULL POWER ENERGY WAVE II', 2, 49, 10),
      WAVE('FULL POWER ENERGY WAVE III', 3, 55, 12),
      WAVE('FULL POWER ENERGY WAVE: LIMIT BREAK', 4, 61, 14),
    ],
    q: Q,
    forms: [
      { name: 'MEDITATION', speed: 1.06, damage: 1.15, knockback: 1.1, reach: 1, tint: { main: 0x9c98b4, accent: 0xf2f0fa } },
      { name: 'POWER RELEASE', speed: 1.12, damage: 1.27, knockback: 1.2, reach: 2, tint: { main: 0xc43040, accent: 0xffe2dc } },
      { name: 'FULL POWER', speed: 1.18, damage: 1.4, knockback: 1.3, reach: 3, tint: { main: 0xe02828, accent: 0xffd8d0 } },
      { name: 'FULL POWER BURST', speed: 1.24, damage: 1.55, knockback: 1.42, reach: 4, tint: { main: 0xff2020, accent: 0xffffff } },
    ],
  },
  look: {
    build: 'heavy',
    skin: 0xd9d2e0, hair: 0x1c1a22, hairTip: 0x1c1a22, top: 0xe01818, top2: 0x1c1a22, pants: 0x1c1a22, shoes: 0x2c2834, wrap: 0xf4f4f8, sash: 0x34303e, glow: 0xff2a2a,
    eyes: { iris: 0x1a1620, pupil: 0x1a1620, brow: 0x241e2c, angry: 1 },
    bald: true,
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.15, sx: 1.25, sy: 1.15, sz: 0.9, at: [0, 0.07, 0], c: 'top2' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.24, 0.02], at: [0.1, 0.0, 0.14], c: 'top', outline: 0.005 },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.24, 0.02], at: [-0.1, 0.0, 0.14], c: 'top', outline: 0.005 },
      { k: 'box', bone: 'spine_03', size: [0.3, 0.05, 0.2], at: [0, 0.14, -0.02], c: 'top', outline: 0.005 },
      { k: 'box', bone: 'spine_03', size: [0.3, 0.2, 0.02], at: [0, 0.0, -0.13], c: 'top', outline: 0.005 },
      { k: 'cyl', bone: 'pelvis', rt: 0.16, rb: 0.17, h: 0.07, at: [0, 0.08, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.165, rb: 0.17, h: 0.03, at: [0, 0.06, 0], c: 'top', outline: 0.005 },
      { k: 'blob', bone: 'hand_{s}', r: 0.065, detail: 0, at: [0.05, 0, 0], c: 'wrap' },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.052, rb: 0.056, h: 0.09, seg: 8, at: [0.2, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.075, rb: 0.08, h: 0.2, seg: 8, at: [0, -0.28, 0], c: 'shoes', outline: 0.006 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.082, rb: 0.082, h: 0.03, seg: 8, at: [0, -0.18, 0], c: 'top', outline: 0.005 },
      { k: 'torus', bone: 'neck_01', r: 0.085, tube: 0.03, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
    ],
  },
}
