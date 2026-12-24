// ASH KETCHUM (Pokemon). A trainer. Approximation: his moves are the Charmander line partner moves
// (Charmeleon, Charizard, Mega Charizard X). Numbers from docs/roster-parts/heroes-pokemon.md (budget tiers).
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'EMBER / FLAMETHROWER',
  cd: 0.85,
  windup: 0.15,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0xff6a1f, accent: 0xffd35a },
  // form 1 = Charmeleon Flamethrower (budget 14, range 260). Later forms grow the beam (dpf, wpf) toward 21 and 32.
  do: [{ kind: 'beam', range: px(260), width: px(7), wpf: px(3), damage: dm(14), dpf: dm(9), time: 0.3, every: 0.05, knockback: 1.2 }],
  note: 'Partner ranged move: Flamethrower stream. Grows with form (Ember bolt of stage 0 and the Blue Flamethrower colour are not separate).',
  status: 'approximated',
}
const F: Ability = {
  name: 'FLAME CHARGE / DRAGON CLAW',
  cd: 1.2,
  windup: 0.13,
  recover: 0.26,
  anim: 'kick',
  tint: { main: 0xe8501a, accent: 0xffe08a },
  do: [{ kind: 'strikes', lunge: px(34), hits: [{ t: 0.0, damage: dm(18), reach: px(24), radius: px(16), knockback: 6.2, up: 2.4, stun: 0.16 }] }],
  note: 'Partner heavy strike. Runs in and hits. Damage tier 1 (18); tiers 2 and 3 (25, 35) come from the form damage multiplier only.',
  status: 'approximated',
}
const Q: Ability = {
  name: 'PARTNER PUNCH',
  cd: 2.4,
  windup: 0.1,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xff7a2a, accent: 0xffd35a },
  do: [{ kind: 'strikes', hits: [
    { t: 0.0, damage: dm(11), reach: px(16), radius: px(14), knockback: 3.8, stun: 0.1 },
    { t: 0.3, damage: dm(11), reach: px(16), radius: px(14), knockback: 3.8, stun: 0.1 },
    { t: 0.6, damage: dm(14), reach: px(16), radius: px(14), knockback: 14.5, up: 5, stun: 0.24 },
  ] }],
  note: 'Stands in for the 3-hit partner punch combo. Not the real Poke Ball release or recall.',
  status: 'approximated',
}
const FIRE_SPIN: Ability = {
  name: 'FIRE SPIN',
  cd: 16.65,
  windup: 1.55,
  recover: 0.28,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: { main: 0xff5a1a, accent: 0xffd35a },
  do: [{ kind: 'projectile', speed: px(300), damage: dm(37), radius: px(10), life: 420 / 300, knockback: 7, explode: px(30), burn: 0.5, shape: 'orb', size: 1.4 }],
  note: 'Charmeleon Fire Spin spiral. Budget 37.',
  status: 'approximated',
}
const TOSS: Ability = {
  name: 'SEISMIC TOSS',
  cd: 16.65,
  windup: 1.55,
  recover: 0.28,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: { main: 0xd06a2a, accent: 0xfff0c0 },
  do: [{ kind: 'strikes', lunge: px(75), hits: [{ t: 0.0, damage: dm(46), reach: px(84), radius: px(18), knockback: 5.5, up: 12, stun: 0.35, down: 8, lift: 6 }] }],
  note: 'Charizard grab, lift and slam. The library has no grab: this is a heavy hit that lifts and slams down.',
  status: 'approximated',
}
const BLAST_BURN: Ability = {
  name: 'BLAST BURN',
  cd: 16.65,
  windup: 1.55,
  recover: 0.28,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: { main: 0x3a8cff, accent: 0xe8f4ff },
  do: [{ kind: 'blast', at: 'aim', range: px(150), radius: px(27), damage: dm(65), pulses: 5, every: 0.09, burn: 0.6, knockback: 5, up: 3, shape: 'column' }],
  note: 'Mega Charizard X eruption line. 2D hits each foe once for 65 over 5 pulses; here the 65 is split over pulses.',
  status: 'approximated',
}

// Charmander line partner style: claws, tail and Ember. Three quick steps, a tail sweep finisher.
const TAIL: [number, number, number] = [0, 0.7, -0.1]
const ASH_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'SCRATCH', style: 'hook', dur: 0.36, lunge: 2.2, cancels: [{ from: 0.16, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.17, from: [0.9, 1.3, 0.5], to: [-0.2, 1.2, 1.5], r: 0.4, damage: 8, kb: 3.5, up: 1, stop: 0.04, limb: 'rh' })] }),
    mv('light', { name: 'DRAGON CLAW', style: 'jab', dur: 0.37, lunge: 2.2, cancels: [{ from: 0.17, to: 0.37, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.18, from: [-0.5, 1.3, 0.7], to: [0.2, 1.2, 1.7], r: 0.4, damage: 8, kb: 4, up: 1, stop: 0.04, limb: 'lh' })] }),
    mv('light', { name: 'TAIL WHIP', style: 'kickSweep', dur: 0.52, lunge: 3, hits: [hit({ t0: 0.16, t1: 0.27, from: [1.2, 0.4, 0.6], to: [-1.2, 0.4, 1.0], base: TAIL, r: 0.45, damage: 12, kb: 9, up: 3.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'body' })] }),
  ],
  heavy: mv('heavy', { name: 'EMBER BURST', style: 'kiBlast', dur: 0.8, move: 0.15, hits: [hit({ t0: 0.3, t1: 0.44, from: [0, 1.2, 1.0], to: [0, 1.2, 2.4], r: 0.55, damage: 17, kb: 10, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'AIR SCRATCH', style: 'hook', dur: 0.33, grav: 0.4, hits: [hit({ t0: 0.09, t1: 0.17, from: [0.9, 1.3, 0.5], to: [-0.2, 1.2, 1.5], r: 0.4, damage: 6, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.15, to: 0.33, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'QUICK ATTACK CLAW', style: 'jab', dur: 0.52, lunge: 10, lungeT: 0.2, hits: [hit({ t0: 0.08, t1: 0.22, from: [0.1, 1.2, 1.0], to: [0, 1.2, 1.8], r: 0.45, damage: 10, kb: 8, up: 2, stop: 0.08, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'TAIL FLICK', style: 'uppercut', dur: 0.56, lunge: 1.5, hits: [hit({ t0: 0.14, t1: 0.26, from: [0.1, 0.3, 1.0], to: [0, 2.2, 1.3], r: 0.42, damage: 9, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'rh' })], cancels: [{ from: 0.26, to: 0.44, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'METAL CLAW SMASH', style: 'overhead', dur: 0.56, grav: 0.3, hits: [hit({ t0: 0.15, t1: 0.28, from: [0, 2.3, 0.5], to: [0, 0.3, 1.5], r: 0.45, damage: 11, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rh' })] }),
  counter: mv('counter', { name: 'TAIL SWEEP', style: 'spin', dur: 0.66, armor: 0.3, hits: [hit({ t0: 0.15, t1: 0.3, from: [1.5, 0.5, 0.4], to: [-1.5, 0.5, 0.7], base: TAIL, r: 0.5, damage: 13, kb: 10.5, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'body' })] }),
}

export const ash: HeroDef = {
  id: 'ash',
  name: 'ASH KETCHUM',
  anime: 'Pokemon',
  shift: { kind: 'dash', name: 'QUICK ATTACK', cooldown: 1.2 },
  status: 'approximated',
  note:
    'NOT ported: the 7 other species (squirtle, bulbasaur, pikachu, froakie, treecko, riolu, gible), ball cycling and Poke Ball release, ' +
    'mounting a partner, partner HP and the damage shield it gives Ash, recall, the 18 s faint lock, evolution by orb (here a form level stands for the stage), ' +
    'orb dash, and the stage 0 Charmander. Ash is a trainer with weak punches; his moves are the Charmander line partner moves as library patterns.',
  stats: { hp: 255, attack_speed: 1.2, damage: 2.34, reach: 1, knockback: 1, poise: 0, speed: 1.06 },
  moves: ASH_MOVES,
  kit: {
    e: E,
    f: F,
    q: Q,
    ult: [FIRE_SPIN, TOSS, BLAST_BURN],
    forms: [
      { name: 'CHARMELEON', speed: 1.04, damage: 1.1 },
      { name: 'CHARIZARD', speed: 1.08, damage: 1.25, fly: true },
      { name: 'MEGA CHARIZARD X', speed: 1.12, damage: 1.45, fly: true },
    ],
    note: 'Approximation of the partner system. See hero note.',
  },
  look: {
    build: 'normal',
    skin: 0xeec193, hair: 0x211b2c, hairTip: 0x2e2640, top: 0x2f5db3, top2: 0xedf0e2, pants: 0x527ab3, shoes: 0x354152, wrap: 0x376547, sash: 0xf6d264, glow: 0xff8a3a,
    eyes: { iris: 0x322533, pupil: 0x141018, brow: 0x211b2c, angry: 0.3 },
    pantsBaggy: 1.1,
    hairLocks: [
      [0.7, 0.3, 0.13, 0.05, 0.3], [-0.7, 0.3, 0.13, 0.05, 0.3], [1.5, 0.5, 0.12, 0.05, 0.3], [-1.5, 0.5, 0.12, 0.05, 0.3], [2.6, 0.4, 0.13, 0.05, 0.3], [-2.6, 0.4, 0.13, 0.05, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.04, 0.2, 0.01], at: [0, 0, -0.12], c: 'top2', outline: 0 }, // jacket front (was +z: on the back)
      { k: 'box', bone: 'spine_03', size: [0.14, 0.2, 0.01], at: [0.07, 0, -0.12], c: 0x292832, outline: 0 },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.06, at: [0, 0.08, 0], c: 'sash' },
      // cap, worn backwards (his battle look): band above the brows, a rounded crown and a button, bill and logo at the back.
      // Was a band over the eyes with no crown, so the hair stood out of the top.
      { k: 'cyl', bone: 'head', rt: 0.16, rb: 0.168, h: 0.08, at: [0, 0.2, 0.01], c: 0xcc3a41 },
      { k: 'cyl', bone: 'head', rt: 0.1, rb: 0.16, h: 0.09, at: [0, 0.285, 0.01], c: 0xcc3a41 },
      { k: 'blob', bone: 'head', r: 0.022, detail: 0, at: [0, 0.335, 0.01], c: 0xcc3a41, outline: 0 },
      { k: 'box', bone: 'head', size: [0.16, 0.02, 0.12], at: [0, 0.17, 0.2], rot: [0.15, 0, 0], c: 0xcc3a41 },
      { k: 'blob', bone: 'head', r: 0.03, detail: 0, at: [0, 0.22, 0.175], c: 0xf6efdd, outline: 0 },
      { k: 'blob', bone: 'hand_{s}', r: 0.055, detail: 0, at: [0.045, 0, 0], c: 'wrap' },
      { k: 'blob', bone: 'pelvis', r: 0.045, detail: 0, at: [0.16, 0.0, 0.06], c: 0xcc3a41 },
    ],
  },
}
