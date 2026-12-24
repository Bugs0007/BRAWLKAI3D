// SON GOKU (Dragon Ball). Moves from docs/roster-parts/heroes-core.md section 4.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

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

// Turtle-school martial artist: fast punch and kick string, ki palm finisher.
const GOKU_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'DOUBLE JAB', style: 'jab', dur: 0.36, lunge: 2.4, cancels: [{ from: 0.17, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.17, from: [0.15, 1.3, 0.8], to: [0.1, 1.3, 1.7], r: 0.36, damage: 6, kb: 3.5, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'LEFT HOOK', style: 'hook', dur: 0.37, lunge: 2.4, cancels: [{ from: 0.18, to: 0.37, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.18, from: [-0.8, 1.3, 0.6], to: [0.5, 1.3, 1.5], r: 0.38, damage: 6, kb: 4, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'ROUND KICK', style: 'kickRound', dur: 0.41, lunge: 2.8, cancels: [{ from: 0.2, to: 0.41, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.21, from: [-0.9, 1.0, 0.7], to: [0.8, 1.2, 1.5], base: [0.2, 0.9, 0], r: 0.42, damage: 8, kb: 4.5, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'KAMEHAMEHA PALM', style: 'palm', dur: 0.62, lunge: 3, hits: [hit({ t0: 0.2, t1: 0.3, from: [0.1, 1.3, 0.8], to: [0, 1.3, 2.0], r: 0.5, damage: 12, kb: 10, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'KAIOKEN STRIKE', style: 'kiBlast', dur: 0.78, lunge: 5, move: 0.15, hits: [hit({ t0: 0.3, t1: 0.42, from: [0, 1.3, 0.8], to: [0, 1.3, 2.2], r: 0.55, damage: 19, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'AIR FLURRY', style: 'flurry', dur: 0.34, grav: 0.4, hits: [hit({ t0: 0.08, t1: 0.2, from: [0.2, 1.3, 0.8], to: [0, 1.3, 1.7], r: 0.4, damage: 7, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.16, to: 0.34, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'DRAGON FIST DASH', style: 'jab', dur: 0.55, lunge: 10, lungeT: 0.2, hits: [hit({ t0: 0.08, t1: 0.24, from: [0.1, 1.3, 0.9], to: [0, 1.3, 1.9], r: 0.42, damage: 11, kb: 8.5, up: 3, stop: 0.08, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'RISING KICK', style: 'uppercut', dur: 0.58, lunge: 2, hits: [hit({ t0: 0.15, t1: 0.27, from: [0.2, 0.5, 1.0], to: [0.1, 2.5, 1.0], base: [0.2, 0.9, 0], r: 0.42, damage: 9, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'rf' })], cancels: [{ from: 0.27, to: 0.48, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'DOUBLE HAMMER', style: 'overhead', dur: 0.55, grav: 0.3, hits: [hit({ t0: 0.15, t1: 0.29, from: [0, 2.3, 0.5], to: [0, 0.4, 1.4], r: 0.45, damage: 12, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'body' })] }),
  counter: mv('counter', { name: 'INSTANT COUNTER', style: 'kiBlast', dur: 0.66, armor: 0.28, hits: [hit({ t0: 0.16, t1: 0.28, from: [0, 1.3, 0.8], to: [0, 1.3, 2.1], r: 0.55, damage: 14, kb: 10.5, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}

export const goku: HeroDef = {
  id: 'goku',
  name: 'GOKU',
  anime: 'Dragon Ball',
  shift: { kind: 'flight', name: 'SUPER FLIGHT', cooldown: 1.8 },
  status: 'approximated',
  note: 'Always flies. Air launch (knee + blink + smash) not in the library. Ultra Instinct counter window (blink charge back, damage x1.3) not in the library: only the dodge chance.',
  stats: { hp: 159, attack_speed: 1.2, damage: 2.26, reach: 1, knockback: 1, poise: 0, speed: 1, formHp: 37.5, flies: true },
  moves: GOKU_MOVES,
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
