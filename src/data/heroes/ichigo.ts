// ICHIGO KUROSAKI (Bleach). Moves from docs/roster-parts/heroes-packs.md section ICHIGO.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Look from the 2D palette (SUPAFIGH/src/art/bleachArt.ts, design 'ichigo').
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const SHUNPO: Ability = {
  name: 'SHUNPO',
  cd: 3.4,
  charges: 3,
  recover: 0.08,
  anim: 'backflip',
  tint: { main: 0xe9e6ff, accent: 0xf67a2e },
  do: [{ kind: 'blink', range: px(112), behind: true, invuln: 0.22, lock: 0.08 }],
  note: '3 charges, 3.4 s refill. Min range 22 px and the 1.1 s chain rule are not ported. Snaps behind the nearest foe (2D assist 38 px).',
  status: 'approximated',
}
const GETSUGA: Ability = {
  name: 'GETSUGA TENSHO',
  cd: 2.8,
  windup: 0.23,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0x4ac8ff, accent: 0xe9fbff },
  do: [{ kind: 'projectile', speed: px(540), damage: dm(22), dpf: dm(3.5), radius: px(8), rpf: px(1.5), life: 380 / 540, knockback: 6, shape: 'crescent', size: 1.4 }],
  note: 'Aimed crescent wave, no pierce. Turns black in high forms in 2D (not done).',
  status: 'ported',
}
const SUPERS: [string, number, number, string][] = [
  ['BLACK GETSUGA', 520, 1, 'crescent'],
  ['HOLLOW GETSUGA', 490, 2, 'crescent'],
  ['HOLLOW CERO', 460, 3, 'orb'],
  ['GETSUGA JUJISHO', 590, 4, 'crescent'],
]
const SUPER = ([name, speed, form, shape]: [string, number, number, string]): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form === 3 ? { main: 0xd62a3a, accent: 0xffffff } : form === 4 ? { main: 0xffc94a, accent: 0xffffff } : { main: 0x1a0a22, accent: 0xff3a3a },
  do: [
    {
      kind: 'projectile',
      speed: px(speed),
      damage: dm(28 + 8 * (form - 1)),
      radius: px(9 + 2.3 * (form - 1)),
      life: 490 / speed,
      knockback: 10,
      up: 4,
      explode: px(44 + 8 * (form - 1)),
      shape: shape as 'crescent' | 'orb',
      size: form === 4 ? 2.2 : 1.8,
    },
  ],
  note: form === 4 ? 'Final form is a golden cross in 2D: shown as one big golden wave.' : 'Aimed spirit blast that bursts on the first foe.',
  status: form === 4 ? 'approximated' : 'ported',
})
const SYZYGY: Ability = {
  name: 'SYZYGY',
  cd: 5.3,
  windup: 0.05,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xff8a3a, accent: 0xfff1d0 },
  do: [
    {
      kind: 'strikes',
      lunge: 3,
      time: 0.53,
      hits: [
        { t: 0.15, damage: dm(8), reach: px(37), radius: px(24), knockback: 3, up: 0, stun: 0.25 },
        { t: 0.29, damage: dm(13), reach: px(37), radius: px(30), knockback: 8, up: 4, stun: 0.3, lift: px(260) },
      ],
    },
  ],
  note: 'Low cut, then a second cut that launches the foe. 2D knockdown is approximated with a lift.',
  status: 'approximated',
}

// Zangetsu: heavy wide cuts, three steps, Getsuga finisher.
const ICHIGO_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'ZANGETSU CLEAVE', style: 'slashH', dur: 0.5, lunge: 3, cancels: [{ from: 0.24, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.16, t1: 0.27, from: [1.2, 1.5, 0.4], to: [-1.1, 1.1, 1.9], r: 0.45, damage: 10, kb: 4, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'BACK CLEAVE', style: 'slashH', dur: 0.52, lunge: 3, cancels: [{ from: 0.25, to: 0.52, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.17, t1: 0.28, from: [-1.1, 1.1, 0.5], to: [1.2, 1.4, 1.9], r: 0.45, damage: 11, kb: 4.5, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'GETSUGA TENSHO', style: 'slashV', dur: 0.72, lunge: 4.5, hits: [hit({ t0: 0.26, t1: 0.38, from: [0.2, 2.3, 0.6], to: [0.1, 0.4, 2.1], r: 0.5, damage: 16, kb: 10, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'BANKAI SMASH', style: 'overhead', dur: 0.92, lunge: 5, move: 0.12, hits: [hit({ t0: 0.4, t1: 0.54, from: [0.1, 2.4, 0.7], to: [0, 0.4, 2.3], r: 0.55, damage: 24, kb: 13, up: 3, stop: 0.11, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR CLEAVE', style: 'slashH', dur: 0.42, grav: 0.4, hits: [hit({ t0: 0.12, t1: 0.22, from: [1.1, 1.4, 0.5], to: [-1.0, 1.2, 1.8], r: 0.42, damage: 8, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.2, to: 0.42, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'SHUNPO CUT', style: 'slashH', dur: 0.62, lunge: 10, lungeT: 0.22, hits: [hit({ t0: 0.1, t1: 0.26, from: [1.2, 1.3, 0.6], to: [-1.1, 1.2, 2.0], r: 0.45, damage: 12, kb: 9, up: 3, stop: 0.08, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'RISING CUT', style: 'slashUp', dur: 0.64, lunge: 2, hits: [hit({ t0: 0.18, t1: 0.3, from: [0.2, 0.4, 1.3], to: [0, 2.7, 1.4], r: 0.45, damage: 10, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'weapon' })], cancels: [{ from: 0.3, to: 0.52, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'FALLING CLEAVE', style: 'overhead', dur: 0.62, grav: 0.3, hits: [hit({ t0: 0.18, t1: 0.32, from: [0, 2.4, 0.6], to: [0, 0.3, 1.7], r: 0.5, damage: 13, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'GETSUGA GUARD BREAK', style: 'slashH', dur: 0.72, armor: 0.3, hits: [hit({ t0: 0.18, t1: 0.32, from: [1.3, 1.3, 0.3], to: [-1.2, 1.2, 2.0], r: 0.55, damage: 15, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const ichigo: HeroDef = {
  id: 'ichigo',
  name: 'ICHIGO',
  anime: 'Bleach',
  shift: { kind: 'blink', name: 'SHUNPO', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 106, attack_speed: 1.2, damage: 1.1, reach: 1, knockback: 1, poise: 0, speed: 1.02 },
  moves: ICHIGO_MOVES,
  kit: {
    e: SHUNPO,
    f: GETSUGA,
    ult: SUPERS.map(SUPER),
    q: SYZYGY,
    forms: [
      { name: 'TENSA ZANGETSU', speed: 1.13, damage: 1.11, knockback: 1.1, reach: 2 },
      { name: 'HOLLOW MASK', speed: 1.16, damage: 1.23, knockback: 1.19, reach: 4 },
      { name: 'FULL HOLLOW', speed: 1.2, damage: 1.34, knockback: 1.28, reach: 6, fly: true },
      { name: 'HORN OF SALVATION', speed: 1.24, damage: 1.48, knockback: 1.4, reach: 10, fly: true },
    ],
    note:
      'TODO, not implemented (no key, no library pattern): ZANGETSU RUSH (2D chord PUNCH + KICK, cd 2.5, dash 455 px/s, tap .23 s / hold .56 s, 15 dmg, knock 300, stun .36; a dash pattern exists but the slot is free) ' +
      'and AIR LAUNCH (combo follow-up: launch 6, Shunpo to foe, 3 hits 7/7/13, crash down, air-guard parry). Element air is a stand-in.',
  },
  look: {
    build: 'normal',
    skin: 0xefbd94, hair: 0xf67a2e, hairTip: 0xffa24a, top: 0x282637, top2: 0xece9e9, pants: 0x29273a, shoes: 0xb4a5a5, wrap: 0xece9e9, sash: 0xece9e9, glow: 0x94e2fc,
    eyes: { iris: 0x6d3c2d, pupil: 0x2a1a14, brow: 0xc4561e, angry: 0.75 },
    pantsBaggy: 1.3,
    hairLocks: [
      [0, 0.3, 0.2, 0.055, 0.3], [0.5, 0.5, 0.22, 0.055, 0.3], [-0.5, 0.5, 0.22, 0.055, 0.3], [1.1, 0.7, 0.2, 0.055, 0.3], [-1.1, 0.7, 0.2, 0.055, 0.3],
      [1.8, 0.9, 0.2, 0.055, 0.3], [-1.8, 0.9, 0.2, 0.055, 0.3], [2.6, 0.8, 0.2, 0.055, 0.3], [-2.6, 0.8, 0.2, 0.055, 0.3], [3.1, 0.6, 0.18, 0.05, 0.3],
      [0.3, -0.5, 0.17, 0.045, 0.35], [-0.3, -0.5, 0.17, 0.045, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.25, sy: 1.15, sz: 0.88, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.05, 0.2, 0.01], at: [0.04, 0.0, -0.115], rot: [0, 0, 0.5], c: 'top2', outline: 0 }, // collar V at the front (was +z: on the back)
      { k: 'box', bone: 'spine_03', size: [0.05, 0.2, 0.01], at: [-0.04, 0.0, -0.115], rot: [0, 0, -0.5], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.075, tube: 0.03, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.06, at: [0, 0.08, 0], c: 'sash' },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.085, 0.085, 0.085], at: [0.19, 0, 0], c: 'wrap', outline: 0 },
      { k: 'blob', bone: 'hand_{s}', r: 0.05, detail: 0, at: [0.045, 0, 0], c: 'skin' },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.065, rb: 0.065, h: 0.04, seg: 7, at: [0, -0.3, 0], c: 'sash', outline: 0.005 },
      // Zangetsu on the back, hilt over the right shoulder, resting on the back (was across the chest at -z)
      { k: 'sword', bone: 'spine_03', at: [0, -0.14, 0.16], rot: [0, 0, -0.55], len: 1.2, w: 0.11, t: 0.02, tip: 'flat', hiltLen: 0.22, c: 0x2a2a30, hilt: 'wrap', rest: [0, 0, 1] },
      { k: 'tail', bone: 'spine_03', at: [-0.2, -0.2, -0.15], w: 0.05, len: 0.3, rot: [0.2, 0, 0], c: 'wrap', stiff: 20, segs: 2 },
    ],
  },
}
