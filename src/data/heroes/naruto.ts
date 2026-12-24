// NARUTO UZUMAKI (Naruto Shippuden). Moves from docs/roster-parts/heroes-core.md section 2.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'RASENGAN',
  cd: 3.2,
  windup: 0.14,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0x4fb0ff, accent: 0xeaf8ff },
  do: [{ kind: 'dash', speed: px(330), time: 0.3, hold: 1.6, damage: dm(13), radius: px(8), knockback: 6, up: 3, stun: 0.35 }],
  note: 'Dash with a chakra orb. Hold up to 1.6 s. Stun 0.35. The orb clash rule of 2D is not in the library.',
  status: 'approximated',
}
const F: Ability = {
  name: 'SHADOW CLONES',
  cd: 6,
  anim: 'idle',
  windup: 0.1,
  recover: 0.15,
  tint: { main: 0xf0f0f0, accent: 0xffb040 },
  do: [{ kind: 'summon', count: 2, cpf: 1, hpFrac: 0.15, life: 20, damage: 0.4 }],
  note: 'Clones with 15% of his hp that only know Rasengan. 2D count: base 2, form 1 3, form 2 4, form 3 5. Form 4: 2 clones with his full hp, damage 0.5 (the library has no per-form override: cpf gives 6 in form 4). The 2D clone damage falls with form (0.333, 0.25, 0.2). Recall and cooldown start after all clones die: not in the library.',
  status: 'approximated',
}
const Q: Ability = {
  name: 'CLONE SLINGSHOT',
  cd: 6,
  windup: 0.6,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xffa02a, accent: 0xfff0c0 },
  do: [{ kind: 'dash', speed: px(1040), time: 0.3, damage: dm(22), radius: px(30), knockback: 5.5, up: 2.5, stun: 0.3 }],
  note: 'A clone swings him at the target. 2D: chain of 3 slings, clone must be near, Up held = power orb. Only the contact fast dash is here.',
  status: 'approximated',
}
// Ultimate per form: bomb with a blast. 2D: damage 27 + 13 x (n-1), radius 56 + 10 x (n-1), speed, range.
const BOMB = (name: string, form: number, dmg: number, r: number, speed: number, range: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form === 1 ? { main: 0x6fd0ff, accent: 0xffffff } : form === 4 ? { main: 0xffd84a, accent: 0xfff8c0 } : { main: 0x1a1a22, accent: 0xff4a4a },
  do: [{ kind: 'projectile', speed: px(speed), damage: dm(dmg), radius: px(5 + 1.5 * (form - 1)), life: range / speed, knockback: 11 + form, up: 4, explode: px(r), shape: form === 1 ? 'shuriken' : 'orb', size: 1.6 + 0.6 * (form - 1) }],
  note:
    form === 4
      ? 'Kurama Bijudama. Flies the whole map (range 4000). The Kurama giant (form.giant) fires it from its mouth. The lock-on of 90 degrees is not in the library.'
      : form === 1
        ? 'Chakra shuriken that bursts.'
        : 'Tailed beast bomb that bursts.',
  status: form === 4 ? 'approximated' : 'ported',
})

// Brawler: open palms and kicks, a Rasengan palm in the heavy, Uzumaki Barrage finisher.
const NARUTO_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'PALM STRIKE', style: 'palm', dur: 0.46, lunge: 2.4, cancels: [{ from: 0.2, to: 0.46, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.13, t1: 0.23, from: [0.25, 1.25, 0.9], to: [0.1, 1.25, 1.7], r: 0.42, damage: 12, kb: 4, up: 1.5, limb: 'rh' })] }),
    mv('light', { name: 'LEFT PALM THRUST', style: 'palm', dur: 0.46, lunge: 2.4, cancels: [{ from: 0.2, to: 0.46, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.22, from: [-0.25, 1.2, 0.9], to: [-0.1, 1.2, 1.7], r: 0.42, damage: 12, kb: 4, up: 1.5, limb: 'lh' })] }),
    mv('light', { name: 'SPINNING HEEL', style: 'kickRound', dur: 0.5, lunge: 2.6, cancels: [{ from: 0.23, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.15, t1: 0.26, from: [1.0, 1.1, 0.6], to: [-0.8, 1.2, 1.7], base: [0.2, 0.9, 0], r: 0.42, damage: 13.5, kb: 4.5, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'UZUMAKI BARRAGE', style: 'uppercut', dur: 0.68, lunge: 3.5, hits: [hit({ t0: 0.22, t1: 0.34, from: [0.1, 0.6, 1.0], to: [0, 2.2, 1.3], r: 0.45, damage: 19.4, kb: 9, up: 4.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'RASENGAN', style: 'palm', dur: 0.85, lunge: 5, move: 0.12, hits: [hit({ t0: 0.34, t1: 0.48, from: [0.1, 1.2, 1.0], to: [0, 1.2, 1.9], r: 0.6, damage: 32.9, kb: 13, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'AIR PALM', style: 'palm', dur: 0.38, grav: 0.4, hits: [hit({ t0: 0.1, t1: 0.2, from: [0.2, 1.2, 0.9], to: [0, 1.1, 1.7], r: 0.42, damage: 10.5, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.18, to: 0.38, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'SHADOW STEP STRIKE', style: 'kickFront', dur: 0.58, lunge: 9, lungeT: 0.2, hits: [hit({ t0: 0.1, t1: 0.24, from: [0.1, 1.0, 1.0], to: [0.1, 1.3, 1.9], base: [0.2, 0.9, 0], r: 0.45, damage: 14.9, kb: 8, up: 2.5, stop: 0.08, limb: 'rf' })] }),
  launcher: mv('launcher', { name: 'UZUMAKI RISING KICK', style: 'kickFront', dur: 0.62, lunge: 2, hits: [hit({ t0: 0.16, t1: 0.28, from: [-0.1, 0.4, 1.2], to: [0, 2.3, 1.3], base: [-0.2, 0.9, 0], r: 0.42, damage: 13.5, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'lf' })], cancels: [{ from: 0.28, to: 0.5, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'NARUTO AXE KICK', style: 'kickAxe', dur: 0.6, grav: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [0, 2.3, 0.6], to: [0, 0.2, 1.4], base: [0.2, 0.9, 0], r: 0.45, damage: 16.4, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'SHADOW CLONE SUBSTITUTE STRIKE', style: 'palm', dur: 0.7, armor: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [0.3, 1.2, 1.0], to: [0, 1.2, 2.0], r: 0.55, damage: 19.4, kb: 10.5, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'lh' })] }),
}

export const naruto: HeroDef = {
  id: 'naruto',
  name: 'NARUTO',
  anime: 'Naruto',
  shift: { kind: 'blink', name: 'SHADOW STEP', cooldown: 1.8 },
  status: 'approximated',
  note: 'Wall walk is a movement matter, not in this data. Air launch with a clone is not in the library.',
  stats: { hp: 155, attack_speed: 1.2, damage: 1.75, reach: 1, knockback: 1, poise: 0, speed: 1.03 },
  moves: NARUTO_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [BOMB('RASENSHURIKEN', 1, 27, 56, 380, 320), BOMB('TAILED BEAST BOMB', 2, 40, 66, 500, 440), BOMB('TAILED BEAST BOMB', 3, 53, 76, 630, 580), BOMB('KURAMA BIJUDAMA', 4, 66, 86, 774, 4000)],
    q: Q,
    forms: [
      { name: 'THREE-TAIL CLOAK', speed: 1.1, damage: 1.12, knockback: 1.1, reach: 2, tint: { main: 0xff3a2a, accent: 0xff9a60 } },
      { name: 'FOUR-TAIL CLOAK', speed: 1.15, damage: 1.15, knockback: 1.2, reach: 4, tint: { main: 0xbc1633, accent: 0xff6254 } },
      { name: 'SIX-TAIL FORM', speed: 1.2, damage: 1.45, knockback: 1.3, reach: 10, tint: { main: 0x7a1a2a, accent: 0xe83a3a } },
      { name: 'KURAMA MODE', speed: 1.28, damage: 1.6, knockback: 1.4, reach: 18, fly: true, giant: 'kurama', tint: { main: 0xffd84a, accent: 0xfff8c0 }, note: 'Gold cloak, no tails. Kurama giant with 9 tails shows in the ultimate.' },
    ],
  },
  look: {
    build: 'normal',
    skin: 0xf0c8a0, hair: 0xf8d040, hairTip: 0xfce680, top: 0xf08a28, top2: 0x22202c, pants: 0xe07a22, shoes: 0x2f4a9a, wrap: 0xe8e4d4, sash: 0x20222e, glow: 0xff9a30,
    eyes: { iris: 0x4b98db, pupil: 0x15304f, brow: 0xc8a020, angry: 0.35 },
    pantsBaggy: 1.15,
    hairLocks: [
      [0, 0.2, 0.19, 0.05, 0.3], [0.6, 0.5, 0.18, 0.05, 0.3], [-0.6, 0.5, 0.18, 0.05, 0.3], [1.3, 0.9, 0.17, 0.05, 0.3], [-1.3, 0.9, 0.17, 0.05, 0.3],
      [2.2, 1.0, 0.16, 0.05, 0.3], [-2.2, 1.0, 0.16, 0.05, 0.3], [3.1, 0.8, 0.17, 0.055, 0.3], [0, -0.3, 0.15, 0.045, 0.35], [0.4, -0.7, 0.14, 0.04, 0.35],
      [-0.4, -0.7, 0.14, 0.04, 0.35], [2.7, 0.4, 0.16, 0.05, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.22, 0.01], at: [0, 0, -0.11], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'neck_01', r: 0.1, sx: 1.2, sy: 0.6, sz: 1, at: [0, 0, 0.02], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'top2' },
      { k: 'cyl', bone: 'head', rt: 0.168, rb: 0.168, h: 0.05, seg: 9, open: true, at: [0, 0.2, 0], c: 'sash', outline: 0.006 },
      { k: 'box', bone: 'head', size: [0.1, 0.035, 0.01], at: [0, 0.2, -0.165], c: 0xb8c0cc, outline: 0 },
      { k: 'tail', bone: 'head', at: [0.05, 0.2, 0.16], w: 0.04, len: 0.28, rot: [-0.9, 0.3, 0], c: 'sash', stiff: 16, segs: 2 },
      { k: 'tail', bone: 'head', at: [-0.03, 0.2, 0.16], w: 0.04, len: 0.24, rot: [-0.7, -0.2, 0], c: 'sash', stiff: 16, segs: 2 },
      { k: 'box', bone: 'head', size: [0.05, 0.007, 0.006], at: [0.11, 0.125, -0.138], rot: [0, -0.5, 0.25], c: 0x5a3a20, outline: 0 },
      { k: 'box', bone: 'head', size: [0.05, 0.007, 0.006], at: [0.11, 0.1, -0.138], rot: [0, -0.5, 0], c: 0x5a3a20, outline: 0 },
      { k: 'box', bone: 'head', size: [0.05, 0.007, 0.006], at: [0.11, 0.075, -0.138], rot: [0, -0.5, -0.25], c: 0x5a3a20, outline: 0 },
      { k: 'box', bone: 'head', size: [0.05, 0.007, 0.006], at: [-0.11, 0.125, -0.138], rot: [0, 0.5, -0.25], c: 0x5a3a20, outline: 0 },
      { k: 'box', bone: 'head', size: [0.05, 0.007, 0.006], at: [-0.11, 0.1, -0.138], rot: [0, 0.5, 0], c: 0x5a3a20, outline: 0 },
      { k: 'box', bone: 'head', size: [0.05, 0.007, 0.006], at: [-0.11, 0.075, -0.138], rot: [0, 0.5, 0.25], c: 0x5a3a20, outline: 0 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.07, 0.07, 0.07], at: [0.19, 0, 0], c: 'wrap', outline: 0 },
      { k: 'box', bone: 'calf_{s}', size: [0.09, 0.09, 0.09], at: [0, -0.3, 0], c: 'wrap', outline: 0 },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, 0.15], w: 0.1, len: 0.2, rot: [-0.05, 0, 0], c: 'top2', stiff: 40, segs: 1 },
    ],
  },
}
