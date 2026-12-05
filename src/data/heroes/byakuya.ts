// BYAKUYA KUCHIKI (Bleach). Moves from docs/roster-parts/heroes-packs.md section BYAKUYA.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Look from the 2D palette (SUPAFIGH/src/art/bleachArt.ts, design 'byakuya').
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const SHUNPO: Ability = {
  name: 'SHUNPO',
  cd: 3.5,
  charges: 2,
  recover: 0.1,
  anim: 'backflip',
  tint: { main: 0xf4d5e8, accent: 0xffffff },
  do: [{ kind: 'blink', range: px(106), behind: true, invuln: 0.19, lock: 0.1 }],
  note: '2 charges, 3.5 s refill. Min range 18 px not ported. Snaps behind the nearest foe (2D assist 37 px).',
  status: 'approximated',
}
const SCATTER: Ability = {
  name: 'SCATTER, SENBONZAKURA',
  cd: 3.1,
  windup: 0.19,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xf59ac8, accent: 0xfff0f7 },
  do: [{ kind: 'projectile', speed: px(365), damage: dm(15), dpf: dm(1.8), radius: px(5), rpf: px(1.25), life: 274 / 365, pierce: 2, knockback: 4, shape: 'leaf', size: 1.4 }],
  note: 'Petal stream, pierces 2 (3 foes). No aim up and down.',
  status: 'ported',
}
const SUPERS: [string, number, number][] = [
  ['PETAL WAVE', 390, 410],
  ['SENBONZAKURA KAGEYOSHI', 360, 445],
  ['SENKEI', 455, 360],
  ['SHUKEI HAKUTEIKEN', 500, 410],
]
const SUPER = ([name, speed, range]: [string, number, number], i: number): Ability => {
  const form = i + 1
  return {
    name,
    cd: 16.65,
    windup: 1.55,
    recover: 0.3,
    anim: 'spin_kick',
    guarded: true,
    minForm: 1,
    tint: form === 4 ? { main: 0xffffff, accent: 0xc9a9e2 } : form === 3 ? { main: 0xcf639f, accent: 0xffcadf } : { main: 0xf59ac8, accent: 0xfff0f7 },
    do: [
      {
        kind: 'projectile',
        speed: px(speed),
        damage: dm(29 + 8 * (form - 1)),
        radius: px(10 + 2.3 * (form - 1)),
        life: range / speed,
        knockback: 10,
        up: 4,
        explode: px(49 + 9 * (form - 1)),
        shape: 'leaf',
        size: 2,
      },
    ],
    note: 'Petal blades burst on the first foe.',
    status: 'ported',
  }
}
const SAKURA: Ability = {
  name: 'SAKURASHIGURE',
  cd: 6.2,
  windup: 0.25,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xff9ccf, accent: 0xffffff },
  do: [{ kind: 'blast', at: 'foe', range: px(148), radius: px(39), damage: dm(7), pulses: 3, every: 0.155, knockback: 4, up: 0, stun: 0.19, shape: 'burst' }],
  note: 'Three petal waves over the marked area (5 / 5 / 9 in 2D, here 7 each: total 21 vs 19). The last wave does not slam down. The mark is not locked at cast.',
  status: 'approximated',
}

// Senbonzakura: four fast precise cuts, thin tight arcs.
const BYAKUYA_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'PRECISE SLASH', style: 'slashH', dur: 0.36, lunge: 2.2, cancels: [{ from: 0.17, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.17, from: [0.7, 1.3, 0.6], to: [-0.5, 1.2, 1.6], r: 0.32, damage: 7, kb: 3, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'RETURN SLASH', style: 'slashH', dur: 0.34, lunge: 2.2, cancels: [{ from: 0.16, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.16, from: [-0.6, 1.2, 0.6], to: [0.7, 1.3, 1.7], r: 0.32, damage: 7, kb: 3.5, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'RISING PETAL', style: 'slashUp', dur: 0.36, lunge: 2, cancels: [{ from: 0.17, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.17, from: [0.3, 0.8, 1.2], to: [0.1, 2.1, 1.4], r: 0.32, damage: 8, kb: 4, up: 2, limb: 'weapon' })] }),
    mv('light', { name: 'SENKEI THRUST', style: 'thrust', dur: 0.5, lunge: 4.5, hits: [hit({ t0: 0.16, t1: 0.26, from: [0.1, 1.3, 0.8], to: [0, 1.3, 2.7], r: 0.34, damage: 10, kb: 9, up: 3.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'SENBONZAKURA SWEEP', style: 'slashH', dur: 0.7, lunge: 5, move: 0.15, hits: [hit({ t0: 0.28, t1: 0.4, from: [1.3, 1.3, 0.4], to: [-1.3, 1.2, 2.2], r: 0.5, damage: 18, kb: 10, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR PETAL', style: 'slashH', dur: 0.34, grav: 0.35, hits: [hit({ t0: 0.09, t1: 0.17, from: [0.8, 1.4, 0.5], to: [-0.7, 1.2, 1.6], r: 0.34, damage: 6, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.16, to: 0.34, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'SHUNPO STRIKE', style: 'thrust', dur: 0.5, lunge: 11, lungeT: 0.15, hits: [hit({ t0: 0.07, t1: 0.2, from: [0.1, 1.3, 0.8], to: [0, 1.3, 2.6], r: 0.36, damage: 10, kb: 8, up: 2, stop: 0.07, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'RISING SCATTER', style: 'slashUp', dur: 0.55, lunge: 2, hits: [hit({ t0: 0.14, t1: 0.25, from: [0.2, 0.4, 1.2], to: [0, 2.5, 1.3], r: 0.38, damage: 8, kb: 2.5, up: 14, stop: 0.07, stun: 0.85, limb: 'weapon' })], cancels: [{ from: 0.25, to: 0.45, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'PETAL DROP', style: 'slashV', dur: 0.5, grav: 0.3, hits: [hit({ t0: 0.14, t1: 0.26, from: [0, 2.2, 0.6], to: [0, 0.3, 1.6], r: 0.4, damage: 11, kb: 5, up: 0, down: true, stop: 0.08, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'KIDO REPRISAL', style: 'slashH', dur: 0.6, armor: 0.25, hits: [hit({ t0: 0.14, t1: 0.26, from: [1.0, 1.3, 0.3], to: [-1.0, 1.2, 1.9], r: 0.45, damage: 13, kb: 10, up: 3, stop: 0.09, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const byakuya: HeroDef = {
  id: 'byakuya',
  name: 'BYAKUYA',
  anime: 'Bleach',
  shift: { kind: 'blink', name: 'SHUNPO', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 122, attack_speed: 1.2, damage: 1.26, reach: 1, knockback: 1, poise: 0, speed: 1.04 },
  moves: BYAKUYA_MOVES,
  kit: {
    e: SHUNPO,
    f: SCATTER,
    ult: SUPERS.map(SUPER),
    q: SAKURA,
    forms: [
      { name: 'SENBONZAKURA', speed: 1.11, damage: 1.11, knockback: 1.09, reach: 2 },
      { name: 'SENBONZAKURA KAGEYOSHI', speed: 1.15, damage: 1.22, knockback: 1.18, reach: 4 },
      { name: 'SENKEI', speed: 1.19, damage: 1.33, knockback: 1.27, reach: 6 },
      { name: 'SHUKEI HAKUTEIKEN', speed: 1.24, damage: 1.47, knockback: 1.4, reach: 10, fly: true },
    ],
    note: 'Element air is a stand-in for the Shift move.',
  },
  look: {
    build: 'slim',
    skin: 0xe8c2ac, hair: 0x262336, hairTip: 0x3a3652, top: 0x282637, top2: 0x54556b, pants: 0x272537, shoes: 0xb5aab5, wrap: 0xdceae8, sash: 0xdceae8, glow: 0xf9acd1,
    eyes: { iris: 0x393c62, pupil: 0x15152a, brow: 0x262336, angry: 0.1 },
    pantsBaggy: 1.2,
    hairLocks: [
      [0.4, 0.2, 0.14, 0.05, 0.3], [-0.4, 0.2, 0.14, 0.05, 0.3], [1.1, 0.0, 0.2, 0.05, 0.3], [-1.1, 0.0, 0.2, 0.05, 0.3],
      [1.9, -0.3, 0.3, 0.055, 0.3], [-1.9, -0.3, 0.3, 0.055, 0.3], [2.6, -0.4, 0.4, 0.06, 0.3], [-2.6, -0.4, 0.4, 0.06, 0.3], [3.1, -0.5, 0.45, 0.06, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.1, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.05, 0.2, 0.01], at: [0.04, 0.0, -0.11], rot: [0, 0, 0.45], c: 'top2', outline: 0 }, // collar V at the front (was +z: on the back)
      { k: 'box', bone: 'spine_03', size: [0.05, 0.2, 0.01], at: [-0.04, 0.0, -0.11], rot: [0, 0, -0.45], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.09, tube: 0.05, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'wrap' },
      { k: 'tail', bone: 'neck_01', at: [0.05, 0, 0.08], w: 0.09, len: 0.5, rot: [-0.2, 0.3, 0], c: 'wrap', stiff: 14, segs: 3 }, // scarf tail falls down the back (was -1.1: stuck out)
      { k: 'cyl', bone: 'pelvis', rt: 0.14, rb: 0.15, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'cyl', bone: 'head', rt: 0.115, rb: 0.115, h: 0.05, seg: 10, at: [0, 0.19, 0.02], c: 0xdad9e4 },
      { k: 'box', bone: 'head', size: [0.04, 0.06, 0.04], at: [0.1, 0.2, 0.1], c: 0xdad9e4, outline: 0 },
      { k: 'box', bone: 'head', size: [0.04, 0.06, 0.04], at: [-0.1, 0.2, 0.1], c: 0xdad9e4, outline: 0 },
      { k: 'box', bone: 'head', size: [0.04, 0.05, 0.04], at: [0.0, 0.22, 0.14], c: 0xdad9e4, outline: 0 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.07, 0.07, 0.07], at: [0.19, 0, 0], c: 'top2', outline: 0 },
      // Senbonzakura sheathed at the left hip, through the sash: hilt forward and up, resting on the hip (was a bar sticking out sideways)
      { k: 'sword', bone: 'pelvis', at: [-0.19, 0.05, -0.02], rot: [-1.12, 0, 0], len: 0.98, w: 0.034, c: 0xc3bbc9, guard: 0x9a8f6a, hilt: 0x54556b, rest: [-1, 0, 0] },
    ],
  },
}
