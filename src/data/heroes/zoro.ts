// RORONOA ZORO (One Piece). Moves from docs/roster-parts/heroes-packs.md.
// 2D px to 3D m: px(); 2D damage: dm(). Knockback: 2D knock / 40.
// stats.damage 1.5 = 2D hit 1 (6) / 4. Element is a guess (air: wind slashes).
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'ONI GIRI',
  cd: 2.65,
  windup: 0.19,
  recover: 0.21,
  anim: 'kick',
  tint: { main: 0xcfe8d0, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(660), time: 0.17, hold: 0.32, damage: dm(23), radius: px(12), knockback: 9.5, up: 2, stun: 0.3 }],
  note: 'Dash cut through the foe. Tap 0.17 s, hold to 0.32 s.',
  status: 'ported',
}
const F: Ability = {
  name: '108 POUND PHOENIX',
  cd: 3.9,
  windup: 0.29,
  recover: 0.24,
  anim: 'kick',
  tint: { main: 0x79e0a0, accent: 0xe8ffe0 },
  do: [{ kind: 'projectile', speed: px(450), damage: dm(17), dpf: dm(2), radius: px(12), life: 290 / 450, knockback: 4, pierce: 2, shape: 'crescent', size: 1.3 }],
  note: 'Crescent slash, pierces 2 extra foes. Size 4 + 0.6 per level in 2D: hit radius is a guess.',
  status: 'approximated',
}
const DRAGON = (name: string, form: number, dmg: number, r: number): Ability => ({
  name,
  cd: 16.65,
  windup: 0.1,
  recover: 0.35,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 4 ? { main: 0xed81cb, accent: 0xffd0f0 } : form === 3 ? { main: 0xa4e879, accent: 0xffffff } : form === 2 ? { main: 0x8752bc, accent: 0xdab3ff } : { main: 0x50896c, accent: 0xc4f9a6 },
  do: [{ kind: 'blast', at: 'self', radius: px(r), damage: dm(dmg), knockback: 10.5 + (form - 1), up: 3, stun: 0.4, shape: 'burst' }],
  note: 'Instant cut around Zoro (2D: centered, no charge). Guarded for 0.1 s.',
  status: 'ported',
})
const Q: Ability = {
  name: "LION'S SONG",
  cd: 5.7,
  windup: 0.22,
  recover: 0.14,
  anim: 'kick',
  tint: { main: 0xe8ddd4, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(680), time: 0.16, damage: dm(21), radius: px(14), knockback: 2.1, up: 0.75, stun: 0.34 }],
  note: 'Sheathe, then a fast draw dash. 2D hits every foe on the line: the dash stops at the first foe here.',
  status: 'approximated',
}


// Three-sword style: sword arcs from the right hip, wide reach, slow heavy finishers.
// Fighter space: x right, y up, z forward. The sword tip sweeps from `from` to `to`.
const ZORO_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'TATSU MAKI', style: 'slashH', dur: 0.46, lunge: 2.6, cancels: [{ from: 0.2, to: 0.46, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.13, t1: 0.22, from: [1.0, 1.35, 0.5], to: [-0.9, 1.25, 1.7], r: 0.38, damage: 8, kb: 4, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'REVERSE ARC', style: 'slashH', dur: 0.44, lunge: 2.6, cancels: [{ from: 0.19, to: 0.44, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.21, from: [-1.0, 1.25, 0.5], to: [0.9, 1.3, 1.7], r: 0.38, damage: 8, kb: 4.5, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'ONI SLASH', style: 'slashV', dur: 0.62, lunge: 4, hits: [hit({ t0: 0.2, t1: 0.3, from: [0.2, 2.2, 0.6], to: [0.1, 0.5, 1.9], r: 0.42, damage: 13, kb: 9, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'SANBYAKU PDF', style: 'thrust', dur: 0.8, lunge: 6, move: 0.15, hits: [hit({ t0: 0.3, t1: 0.42, from: [0.1, 1.3, 0.7], to: [0, 1.3, 2.8], r: 0.4, damage: 20, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR CUT', style: 'slashH', dur: 0.4, grav: 0.4, hits: [hit({ t0: 0.1, t1: 0.2, from: [0.9, 1.4, 0.5], to: [-0.9, 1.2, 1.6], r: 0.4, damage: 7, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.18, to: 0.4, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'ONI CHARGE CUT', style: 'slashH', dur: 0.6, lunge: 9, lungeT: 0.2, hits: [hit({ t0: 0.1, t1: 0.26, from: [1.1, 1.3, 0.6], to: [-1.0, 1.2, 1.8], r: 0.42, damage: 11, kb: 9, up: 3, stop: 0.08, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'RISING TIGER', style: 'slashUp', dur: 0.62, lunge: 2, hits: [hit({ t0: 0.16, t1: 0.28, from: [0.2, 0.4, 1.2], to: [0, 2.6, 1.3], r: 0.42, damage: 9, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'weapon' })], cancels: [{ from: 0.28, to: 0.5, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'DOWN CUT', style: 'overhead', dur: 0.6, grav: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [0, 2.3, 0.6], to: [0, 0.3, 1.5], r: 0.45, damage: 12, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'THREE SWORD GUARD BREAK', style: 'spin', dur: 0.7, armor: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [1.3, 1.2, 0.9], to: [-1.3, 1.2, 1.0], base: [0, 1.2, 0], r: 0.55, damage: 14, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const zoro: HeroDef = {
  id: 'zoro',
  name: 'RORONOA ZORO',
  anime: 'One Piece',
  shift: { kind: 'dash', name: 'ONI CHARGE', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 184, attack_speed: 1.2, damage: 2.65, reach: 1, knockback: 1, poise: 0, speed: 0.98 },
  moves: ZORO_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [DRAGON('DRAGON TWISTER', 1, 38, 51), DRAGON('BLACK ROPE DRAGON TWISTER', 2, 46, 63), DRAGON('KING OF HELL: DRAGON DAMNATION', 3, 54, 75), DRAGON("ASURA: DEAD MAN'S GAME", 4, 62, 87)],
    q: Q,
    forms: [
      { name: 'ARMAMENT HAKI', speed: 1.035, damage: 1.1, knockback: 1.12, reach: 2, tint: { main: 0x50896c, accent: 0xc4f9a6 } },
      { name: 'ENMA UNLEASHED', speed: 1.07, damage: 1.2, knockback: 1.21, reach: 4, tint: { main: 0x8058ad, accent: 0xdab3ff } },
      { name: 'KING OF HELL', speed: 1.105, damage: 1.3, knockback: 1.32, reach: 6, tint: { main: 0x37a572, accent: 0xc4fc8c } },
      { name: 'NINE SWORD STYLE: ASURA', speed: 1.15, damage: 1.4, knockback: 1.44, reach: 8, tint: { main: 0x934583, accent: 0xffb9ed } },
    ],
  },
  look: {
    build: 'normal',
    skin: 0xe7ac80, hair: 0x79c64f, hairTip: 0xa0e070, top: 0x3e813f, top2: 0x9e503f, pants: 0x293b35, shoes: 0x232032, wrap: 0x333145, sash: 0xb4364a, glow: 0xc4f9a6,
    eyes: { iris: 0x2a2020, pupil: 0x2a2020, brow: 0x4a7a30, angry: 0.8, mark: { color: 0x9e503f, side: 1 } },
    pantsBaggy: 1.2,
    hairLocks: [
      [0, 0.3, 0.12, 0.05, 0.3], [0.6, 0.5, 0.12, 0.05, 0.3], [-0.6, 0.5, 0.12, 0.05, 0.3], [1.3, 0.7, 0.11, 0.05, 0.3], [-1.3, 0.7, 0.11, 0.05, 0.3],
      [2.2, 0.8, 0.11, 0.05, 0.3], [-2.2, 0.8, 0.11, 0.05, 0.3], [3.1, 0.7, 0.12, 0.05, 0.3], [0.2, 1.1, 0.14, 0.045, 0.35], [-0.3, 1.1, 0.13, 0.045, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.1, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.1, 0.2, 0.01], at: [0, 0.0, -0.12], c: 'skin', outline: 0 }, // open neck at the front (was +z: on the back)
      { k: 'box', bone: 'spine_03', size: [0.03, 0.12, 0.012], at: [0.02, 0.0, -0.126], rot: [0, 0, 0.5], c: 'top2', outline: 0 },
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'pelvis', at: [0.12, 0.05, 0.1], w: 0.08, len: 0.3, rot: [-0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      // three swords at the left hip, fanned, hilts forward and up, resting on the hip one over the other (were bars floating off the hip)
      { k: 'sword', bone: 'pelvis', at: [-0.19, 0.08, -0.02], rot: [-1.0, 0, 0], len: 0.98, w: 0.032, c: 0xe8ddd4, guard: 0xe1b35f, hilt: 0xf2ece6, rest: [-1, 0, 0] },
      { k: 'sword', bone: 'pelvis', at: [-0.19, 0.06, 0.0], rot: [-1.16, 0, 0], len: 0.98, w: 0.032, c: 0xaf4338, guard: 0xe1b35f, hilt: 0x3b2428, rest: [-1, 0, 0], restGap: 0.068 },
      { k: 'sword', bone: 'pelvis', at: [-0.19, 0.04, 0.02], rot: [-1.32, 0, 0], len: 0.98, w: 0.032, c: 0x2a2630, guard: 0xe1b35f, hilt: 0x6a1a24, rest: [-1, 0, 0], restGap: 0.1 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.05, rb: 0.05, h: 0.06, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.065, rb: 0.07, h: 0.1, seg: 7, at: [0, -0.3, 0], c: 'shoes', outline: 0.005 },
      { k: 'blob', bone: 'head', r: 0.015, detail: 0, at: [-0.135, 0.1, 0.0], c: 0xe7bf60 },
      { k: 'blob', bone: 'head', r: 0.015, detail: 0, at: [-0.135, 0.07, 0.0], c: 0xe7bf60 },
      { k: 'blob', bone: 'head', r: 0.015, detail: 0, at: [-0.135, 0.04, 0.0], c: 0xe7bf60 },
    ],
  },
}
