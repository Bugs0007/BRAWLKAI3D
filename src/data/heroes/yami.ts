// YAMI SUKEHIRO (Black Clover). Moves from docs/roster-parts/heroes-packs.md. Black Bulls captain, dark katana.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'DARK CLOAKED IAI SLASH',
  cd: 3.4,
  windup: 0.15,
  recover: 0.24,
  anim: 'kick',
  tint: { main: 0x2a1a3a, accent: 0xb68ad2 },
  do: [{ kind: 'dash', speed: px(460), time: 0.15, hold: 0.33, damage: dm(18), radius: px(8), knockback: 5.9, up: 1.9, stun: 0.38 }],
  note: 'Katana draw dash. Hold to go further.',
  status: 'ported',
}
const F: Ability = {
  name: 'DARK CLOAKED DEATH THRUST',
  cd: 3.9,
  windup: 0.12,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0x3a2050, accent: 0xdfbaff },
  do: [{ kind: 'beam', range: px(122), width: px(3), widthMax: px(7), damage: dm(17), damageMax: dm(25), charge: 0.4, time: 0.28, knockback: 5.1, knockbackMax: 9.2, stun: 0.25 }],
  note: 'Hold to compress, release to thrust. Short range.',
  status: 'approximated',
}
const DIMENSION = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0x4a2377, accent: 0xdfbaff } : { main: 0x583363, accent: 0xc69ae7 },
  do: [{ kind: 'projectile', speed: px(550), damage: dm(33 + 8 * (form - 1)), radius: px(8 + 2.5 * (form - 1)), life: 460 / 550, knockback: 9, up: 3, explode: px(29 + 7 * (form - 1)), shape: 'crescent', size: 1.5 }],
  note: 'Long dark crescent. Bursts on impact.',
  status: 'ported',
})
const Q: Ability = {
  name: 'BLACK MOON',
  cd: 6.2,
  windup: 0.15,
  recover: 0.22,
  anim: 'kick',
  tint: { main: 0x1a1024, accent: 0x9374bc },
  do: [{ kind: 'strikes', absorb: px(34), hits: [{ t: 0.27, damage: dm(21), reach: px(48), radius: px(34), knockback: 3.4, up: 1.1, stun: 0.32 }] }],
  note: 'Dark field deletes shots, then a slash. 2D deletes all shot kinds for 0.27 s; absorb here follows the library rule.',
  status: 'approximated',
}

// Black Bulls captain: dark-magic sword, wide slashes, brawling finish.
const YAMI_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'WIDE SLASH', style: 'slashH', dur: 0.5, lunge: 2.6, cancels: [{ from: 0.27, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.17, t1: 0.27, from: [1.2, 1.4, 0.6], to: [-1.1, 1.3, 1.8], r: 0.5, damage: 10.8, kb: 4, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'BACK SLASH', style: 'slashH', dur: 0.5, lunge: 2.6, cancels: [{ from: 0.27, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.17, t1: 0.27, from: [-1.2, 1.3, 0.6], to: [1.1, 1.4, 1.8], r: 0.5, damage: 12, kb: 4.5, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'DIMENSION SLASH', style: 'slashV', dur: 0.66, lunge: 4, hits: [hit({ t0: 0.24, t1: 0.35, from: [0.2, 2.3, 0.6], to: [0.1, 0.4, 2.2], r: 0.55, damage: 16.8, kb: 10, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'DARK CLEAVE', style: 'slashV', dur: 0.88, lunge: 5, move: 0.12, hits: [hit({ t0: 0.36, t1: 0.5, from: [0.1, 2.4, 0.6], to: [0, 0.4, 2.4], r: 0.55, damage: 26.4, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR SLASH', style: 'slashH', dur: 0.42, grav: 0.45, hits: [hit({ t0: 0.12, t1: 0.22, from: [1.0, 1.4, 0.6], to: [-1.0, 1.2, 1.7], r: 0.5, damage: 9, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.2, to: 0.42, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'BULL CHARGE', style: 'thrust', dur: 0.6, lunge: 9, lungeT: 0.21, hits: [hit({ t0: 0.11, t1: 0.27, from: [0.1, 1.3, 0.8], to: [0, 1.3, 2.6], r: 0.45, damage: 13.8, kb: 9, up: 3, stop: 0.08, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'RISING SLASH', style: 'slashUp', dur: 0.64, lunge: 2, hits: [hit({ t0: 0.17, t1: 0.29, from: [0.2, 0.4, 1.3], to: [0, 2.7, 1.4], r: 0.5, damage: 12, kb: 3, up: 14, stop: 0.08, stun: 0.9, limb: 'weapon' })], cancels: [{ from: 0.29, to: 0.52, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'DOWN SLASH', style: 'overhead', dur: 0.6, grav: 0.3, hits: [hit({ t0: 0.17, t1: 0.31, from: [0, 2.4, 0.6], to: [0, 0.3, 1.7], r: 0.5, damage: 15.6, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'BLACK GUARD BREAK', style: 'spin', dur: 0.74, armor: 0.35, hits: [hit({ t0: 0.18, t1: 0.32, from: [1.5, 1.3, 0.8], to: [-1.5, 1.3, 1.0], base: [0, 1.2, 0], r: 0.6, damage: 18, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const yami: HeroDef = {
  id: 'yami',
  name: 'YAMI SUKEHIRO',
  anime: 'Black Clover',
  shift: { kind: 'dash', name: 'DARK CHARGE', cooldown: 2 },
  status: 'approximated',
  stats: { hp: 187, attack_speed: 1.2, damage: 1.87, reach: 1, knockback: 1, poise: 6, speed: 0.98 },
  moves: YAMI_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [DIMENSION('DIMENSION SLASH', 1), DIMENSION('DIMENSION SLASH', 2), DIMENSION('DIMENSION SLASH: EQUINOX', 3), DIMENSION('EQUINOX', 4)],
    q: Q,
    forms: [
      { name: 'DARK CLOAK', speed: 1.06, damage: 1.14, knockback: 1.1, reach: 2 },
      { name: 'MANA ZONE', speed: 1.11, damage: 1.24, knockback: 1.2, reach: 4 },
      { name: 'BLACK MOON', speed: 1.14, damage: 1.34, knockback: 1.28, reach: 7, reflect: 0.15 },
      { name: 'SURPASS YOUR LIMITS', speed: 1.18, damage: 1.46, knockback: 1.38, reach: 11, reflect: 0.2 },
    ],
  },
  look: {
    build: 'heavy',
    skin: 0xd9a075, hair: 0x292437, hairTip: 0x3a3450, top: 0x252031, top2: 0xe1d8bf, pants: 0x3b3a51, shoes: 0x382733, wrap: 0xb6915b, sash: 0x252235, glow: 0xb68ad2,
    eyes: { iris: 0x4e494d, pupil: 0x141014, brow: 0x292437, angry: 0.8 },
    pantsBaggy: 1.2,
    hairLocks: [
      [0, 0.15, 0.18, 0.05, 0.3], [0.5, 0.4, 0.17, 0.05, 0.3], [-0.5, 0.4, 0.17, 0.05, 0.3], [1.2, 0.6, 0.16, 0.05, 0.3], [-1.2, 0.6, 0.16, 0.05, 0.3],
      [2.2, 0.7, 0.16, 0.05, 0.3], [-2.2, 0.7, 0.16, 0.05, 0.3], [3.1, 0.6, 0.17, 0.05, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.3, sy: 1.1, sz: 0.9, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.18, 0.2, 0.01], at: [0, 0, -0.13], c: 'top2', outline: 0 }, // front (was +z: on the back)
      { k: 'tail', bone: 'spine_03', at: [0, 0.1, 0.14], w: 0.36, len: 0.65, rot: [-0.05, 0, 0], c: 'top', stiff: 30, segs: 2 }, // Black Bull robe on the back (was -z: hung in front)
      { k: 'torus', bone: 'neck_01', r: 0.08, tube: 0.035, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'box', bone: 'head', size: [0.1, 0.03, 0.02], at: [0, -0.1, 0.12], c: 'hair', outline: 0 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.052, rb: 0.052, h: 0.07, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      // katana sheathed at the left hip: hilt forward and up, resting on the hip (was a thin bar on the right)
      { k: 'sword', bone: 'pelvis', at: [-0.2, 0.05, -0.02], rot: [-1.15, 0, 0], len: 1.0, w: 0.034, c: 0x14101a, guard: 0x3a3020, hilt: 0x2a2430, rest: [-1, 0, 0] },
    ],
  },
}
