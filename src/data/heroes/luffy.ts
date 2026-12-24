// MONKEY D. LUFFY (One Piece). Moves from docs/roster-parts/heroes-core.md section 3.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'GUM-GUM PISTOL',
  cd: 2,
  charges: 3,
  windup: 0.05,
  recover: 0.1,
  anim: 'kick',
  tint: { main: 0xffd2a8, accent: 0xffffff },
  do: [{ kind: 'stretch', range: px(560), pull: 'self', damage: 0, knockback: 4, time: 0.27 }],
  note: 'Arm grapple that pulls him to the target. 2D: tap 125 px, hold up to 560 px, ceiling swing, ladder climb. The library has only a plain stretch pull: no tap or hold range, no swing. 2D charge gap 0.25 s.',
  status: 'approximated',
}
const F: Ability = {
  name: 'GUM-GUM GATLING',
  cd: 2.8,
  windup: 0.05,
  recover: 0.15,
  anim: 'kick',
  tint: { main: 0xffe0b0, accent: 0xff7a40 },
  do: [{ kind: 'flurry', range: px(84), time: 0.7, every: 0.06, damage: dm(3.2), last: dm(6.4), knockback: 0.5, lastKnockback: 7.6, stun: 0.18, step: 0.2 }],
  note: 'Fast punches that keep the foe close, a heavy last punch. 2D reach grows by 2 px per form reach (not scaled here).',
  status: 'ported',
}
const Q: Ability = {
  name: 'JET BAZOOKA',
  cd: 6,
  windup: 0.32,
  recover: 0.25,
  anim: 'kick',
  tint: { main: 0xff8a5a, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(900), time: 0.4, damage: dm(30), radius: px(24), knockback: 7.2, up: 2.5, stun: 0.3 }],
  note: 'Rubber sling flight into the target. 2D: under 42 px he grabs and kicks for 40 damage and throws; chain of 3. Only the dash hit is here.',
  status: 'approximated',
}
// Giant fist ultimate. 2D: damage 28 + 10 x (n-1), fist radius 5 x 2^(n-1) px, range round(150 x 1.6^(n-1)), shockwave 38 + 12 x (n-1).
const FIST = (name: string, form: number, dmg: number, fistR: number, range: number, wave: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.6,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form === 4 ? { main: 0xfafaf6, accent: 0xffe890 } : form === 3 ? { main: 0x2a2230, accent: 0xf08030 } : { main: 0xf4a0a0, accent: 0xffffff },
  do: [{ kind: 'projectile', speed: px(range) / 0.26, damage: dm(dmg), radius: px(fistR), life: 0.26, knockback: 8.4, up: 3.6, pierce: 8, explode: px(wave), shape: 'giantfist', size: 1.5 + 0.8 * (form - 1) }],
  note: 'Giant fist hits all it sweeps; a shockwave blast at the end. The wave damage (38 + 12 per form) is not split from the fist damage and a rubber guard bounce is not in the library. The explode radius is a guess (the 2D data gives only the wave damage).',
  status: 'approximated',
})

// Rubber style: three long stretching punches (reach up to 4 m), a whip kick as the counter.
const LUFFY_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'GUM-GUM PISTOL', style: 'jab', dur: 0.5, lunge: 1.5, cancels: [{ from: 0.22, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.14, t1: 0.26, from: [0.1, 1.3, 1.4], to: [0.1, 1.3, 3.6], r: 0.38, damage: 9, kb: 4, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'GUM-GUM SCREW', style: 'hook', dur: 0.5, lunge: 1.5, cancels: [{ from: 0.22, to: 0.5, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.15, t1: 0.27, from: [-1.6, 1.3, 1.2], to: [0.2, 1.3, 3.4], base: [-0.2, 1.2, 0.1], r: 0.4, damage: 10, kb: 4.5, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'GUM-GUM BULLET', style: 'jab', dur: 0.66, lunge: 2.5, hits: [hit({ t0: 0.22, t1: 0.36, from: [0, 1.3, 1.5], to: [0, 1.3, 3.9], r: 0.5, damage: 13, kb: 9.5, up: 3.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'GUM-GUM BAZOOKA', style: 'kiBlast', dur: 0.9, lunge: 3, move: 0.12, hits: [hit({ t0: 0.34, t1: 0.48, from: [0, 1.3, 1.6], to: [0, 1.3, 4.0], r: 0.6, damage: 21, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'GUM-GUM RAIN', style: 'flurry', dur: 0.38, grav: 0.4, hits: [hit({ t0: 0.1, t1: 0.2, from: [0.2, 1.2, 1.3], to: [0, 1.0, 3.0], r: 0.4, damage: 7, kb: 4, up: 2, limb: 'lh' })], cancels: [{ from: 0.18, to: 0.38, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'GUM-GUM JET PISTOL', style: 'jab', dur: 0.6, lunge: 9.5, lungeT: 0.2, hits: [hit({ t0: 0.1, t1: 0.24, from: [0.1, 1.3, 1.5], to: [0.1, 1.3, 3.8], r: 0.45, damage: 11, kb: 8.5, up: 2, stop: 0.08, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'GUM-GUM JET UPPERCUT', style: 'uppercut', dur: 0.62, lunge: 1.5, hits: [hit({ t0: 0.16, t1: 0.28, from: [0.1, 0.4, 1.3], to: [0, 3.2, 1.6], r: 0.42, damage: 9, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'rh' })], cancels: [{ from: 0.28, to: 0.5, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'GUM-GUM AXE', style: 'kickAxe', dur: 0.6, grav: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [0, 3.2, 0.5], to: [0, 0.2, 1.6], base: [0.2, 0.9, 0], r: 0.5, damage: 12, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'GUM-GUM WHIP', style: 'kickRound', dur: 0.7, armor: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [1.8, 1.0, 0.8], to: [-1.8, 1.0, 2.6], base: [0.2, 0.9, 0], r: 0.5, damage: 14, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rf' })] }),
}

export const luffy: HeroDef = {
  id: 'luffy',
  name: 'LUFFY',
  anime: 'One Piece',
  shift: { kind: 'dash', name: 'GUM RUSH', cooldown: 2 },
  status: 'approximated',
  note: 'Rubber guard reflect: forms[].reflect (base form 2D: first 0.3 s of the guard, keeps 50%). Stretch combo reach is a combo matter. Air launch (Jet Uppercut) not in the library.',
  stats: { hp: 141, attack_speed: 1.2, damage: 1.11, reach: 1, knockback: 1, poise: 0, speed: 1.05 },
  moves: LUFFY_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [FIST('JET PISTOL', 1, 28, 5, 150, 38), FIST('ELEPHANT GUN', 2, 38, 10, 240, 50), FIST('KING KONG GUN', 3, 48, 20, 384, 62), FIST('BAJRANG GUN', 4, 58, 40, 614, 74)],
    q: Q,
    forms: [
      { name: 'GEAR SECOND', speed: 1.25, damage: 1.3, knockback: 1.15, reach: 4, reflect: 0.5, tint: { main: 0xff9ad0, accent: 0xffffff } },
      { name: 'GEAR THIRD', speed: 1.15, damage: 1.4, knockback: 1.35, reach: 8, reflect: 0.4, tint: { main: 0xff7a7a, accent: 0xffffff } },
      { name: 'GEAR FOURTH', speed: 1.25, damage: 1.75, knockback: 1.45, reach: 12, fly: true, reflect: 0.25, tint: { main: 0x2a2230, accent: 0xf08030 }, note: 'Boundman: black Haki arms. Flight in 2D uses stamina (not in the library).' },
      { name: 'GEAR FIFTH', speed: 1.3, damage: 1.95, knockback: 1.6, reach: 16, fly: true, reflect: 0.1, tint: { main: 0xffffff, accent: 0xffe890 }, note: 'Sun God Nika: white hair and clothes, free flight.' },
    ],
  },
  look: {
    build: 'normal',
    skin: 0xe8b890, hair: 0x1e1614, hairTip: 0x2e221e, top: 0xc82a2a, top2: 0xe8b890, pants: 0x2f5ab8, shoes: 0xa0703a, wrap: 0xe8c060, sash: 0xe8e0c8, glow: 0xff9ad0,
    eyes: { iris: 0x1a1210, pupil: 0x1a1210, brow: 0x1e1614, angry: 0.2 },
    pantsBaggy: 1.2,
    hairLocks: [
      [0, 0.2, 0.15, 0.05, 0.3], [0.6, 0.5, 0.14, 0.05, 0.3], [-0.6, 0.5, 0.14, 0.05, 0.3], [1.3, 0.9, 0.13, 0.05, 0.3], [-1.3, 0.9, 0.13, 0.05, 0.3],
      [2.2, 1.0, 0.13, 0.05, 0.3], [-2.2, 1.0, 0.13, 0.05, 0.3], [3.1, 0.8, 0.14, 0.055, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.05, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.05, 0.22, 0.01], at: [0, 0, -0.115], c: 'top2', outline: 0 },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      // straw hat: wide brim, low crown, red band
      { k: 'cyl', bone: 'head', rt: 0.3, rb: 0.3, h: 0.02, seg: 12, at: [0, 0.2, 0], c: 'wrap', outline: 0.006 },
      { k: 'cyl', bone: 'head', rt: 0.15, rb: 0.2, h: 0.11, seg: 12, at: [0, 0.27, 0], c: 'wrap', outline: 0.006 },
      { k: 'cyl', bone: 'head', rt: 0.202, rb: 0.205, h: 0.03, seg: 12, at: [0, 0.225, 0], c: 'top', outline: 0.004 },
      // scar under his left eye (the character's left is -x; it was on the right)
      { k: 'box', bone: 'head', size: [0.04, 0.012, 0.008], at: [-0.07, 0.06, -0.17], c: 0x9a4a40, outline: 0 },
      // short pants hems and sandals
      { k: 'cyl', bone: 'calf_{s}', rt: 0.07, rb: 0.07, h: 0.03, seg: 7, at: [0, 0.05, 0], c: 'pants', outline: 0.004 },
      { k: 'blob', bone: 'hand_{s}', r: 0.05, detail: 0, at: [0.04, 0, 0], c: 'skin' },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, 0.15], w: 0.12, len: 0.22, rot: [-0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
    ],
  },
}
