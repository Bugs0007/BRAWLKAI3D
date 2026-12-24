// SASUKE UCHIHA (Naruto Shippuden). Moves from docs/roster-parts/heroes-core.md section 1.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'CHIDORI',
  cd: 2.8,
  charges: 3,
  windup: 0.18,
  recover: 0.18,
  anim: 'kick',
  tint: { main: 0x8fd0ff, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(720), time: 0.25, hold: 0.85, damage: dm(18), radius: px(10), knockback: 6, up: 2, stun: 1, arcs: 2, arcRange: px(54) }],
  note: 'Lightning dash. Hold to keep going. Stuns. Arcs to 2 more foes.',
  status: 'approximated',
}
const FIREBALL: Ability = {
  name: 'FIRE STYLE: FIREBALL',
  cd: 3,
  windup: 0.18,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xff7a2a, accent: 0xffd35a },
  do: [{ kind: 'projectile', speed: px(330), damage: dm(24), dpf: dm(2), radius: px(9), life: 300 / 330, knockback: 5, explode: px(44), epf: px(6), burn: 2.5, shape: 'orb', size: 1.2 }],
  note: 'Fireball that bursts and ignites.',
  status: 'approximated',
}
const AMATERASU: Ability = {
  name: 'AMATERASU',
  cd: 4.2,
  windup: 0.05,
  recover: 0.18,
  anim: 'kick',
  tint: { main: 0x1a1020, accent: 0x8a3cff },
  do: [{ kind: 'blast', at: 'foe', range: px(360), radius: px(14), damage: dm(8), burn: 3, knockback: 0, up: 0, stun: 0.2 }],
  note: 'Black flames on the nearest foe. Burns for 3 s.',
  status: 'approximated',
}
const SPEAR = (name: string, form: number, dmg: number, r: number, speed: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0x9a63ff, accent: 0xff4a6a } : { main: 0x9fd8ff, accent: 0xffffff },
  do: [{ kind: 'projectile', speed: px(speed), damage: dm(dmg), radius: px(8), life: form >= 3 ? 3.2 : 1.3, knockback: 10, up: 4, explode: px(r), shape: form >= 3 ? 'arrow' : 'spear', size: 1.4 }],
  note: form >= 3 ? 'Giant Susanoo shoots an arrow across the map.' : 'Lightning spear that bursts.',
  status: form >= 3 ? 'approximated' : 'ported',
})
const Q: Ability = {
  name: 'KIRIN',
  cd: 6,
  windup: 0.24,
  recover: 0.25,
  anim: 'kick',
  tint: { main: 0xcfe6ff, accent: 0xffffff },
  do: [{ kind: 'blast', at: 'foe', range: px(360), radius: px(18), rpf: px(6), damage: dm(22), knockback: 0, up: 0, stun: 1.5, fall: false, shape: 'column' }],
  note: 'Lightning from above on the marked spot. Stuns 1.5 s.',
  status: 'ported',
}

// Ninja: fast sword and taijutsu mix, Chidori palm in the dash attack.
const SASUKE_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'KUSANAGI SLASH', style: 'slashH', dur: 0.38, lunge: 2.8, cancels: [{ from: 0.17, to: 0.38, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.19, from: [1.0, 1.3, 0.6], to: [-0.9, 1.2, 1.9], r: 0.36, damage: 8, kb: 3.5, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'BACK SLASH', style: 'slashH', dur: 0.38, lunge: 2.8, cancels: [{ from: 0.17, to: 0.38, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.19, from: [-1.0, 1.2, 0.6], to: [0.9, 1.3, 1.9], r: 0.36, damage: 8, kb: 3.5, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'SWORD THRUST', style: 'thrust', dur: 0.42, lunge: 3.5, cancels: [{ from: 0.19, to: 0.42, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.21, from: [0.1, 1.3, 0.8], to: [0, 1.3, 2.6], r: 0.34, damage: 8, kb: 4, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'LIONS BARRAGE KICK', style: 'kickRound', dur: 0.6, lunge: 3.5, hits: [hit({ t0: 0.18, t1: 0.29, from: [1.2, 1.4, 0.7], to: [-0.8, 1.1, 1.9], base: [0.2, 0.9, 0], r: 0.45, damage: 12, kb: 9, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'rf' })] }),
  ],
  heavy: mv('heavy', { name: 'FIRE STYLE SWORD CUT', style: 'slashV', dur: 0.8, lunge: 5, move: 0.15, hits: [hit({ t0: 0.3, t1: 0.42, from: [0.2, 2.2, 0.8], to: [0, 0.4, 2.3], r: 0.45, damage: 19, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR SLASH', style: 'slashH', dur: 0.34, grav: 0.4, hits: [hit({ t0: 0.09, t1: 0.18, from: [0.9, 1.3, 0.6], to: [-0.9, 1.2, 1.8], r: 0.38, damage: 6, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.16, to: 0.34, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'CHIDORI', style: 'palm', dur: 0.58, lunge: 10.5, lungeT: 0.2, hits: [hit({ t0: 0.1, t1: 0.24, from: [0.1, 1.2, 1.0], to: [0, 1.2, 1.9], r: 0.5, damage: 12, kb: 9, up: 2, stop: 0.09, stun: 0.6, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'RISING BLADE', style: 'slashUp', dur: 0.6, lunge: 2, hits: [hit({ t0: 0.15, t1: 0.27, from: [0.2, 0.4, 1.2], to: [0, 2.6, 1.3], r: 0.4, damage: 9, kb: 3, up: 15, stop: 0.08, stun: 0.9, limb: 'weapon' })], cancels: [{ from: 0.27, to: 0.48, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'FALLING BLADE', style: 'slashV', dur: 0.56, grav: 0.3, hits: [hit({ t0: 0.15, t1: 0.28, from: [0, 2.4, 0.6], to: [0, 0.3, 1.6], r: 0.42, damage: 12, kb: 6, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'LIGHTNING GUARD BREAK', style: 'spin', dur: 0.68, armor: 0.3, hits: [hit({ t0: 0.16, t1: 0.3, from: [1.4, 1.2, 0.5], to: [-1.4, 1.2, 0.9], base: [0, 1.2, 0], r: 0.5, damage: 13, kb: 10.5, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const sasuke: HeroDef = {
  id: 'sasuke',
  name: 'SASUKE',
  anime: 'Naruto',
  shift: { kind: 'blink', name: 'SHUNSHIN STEP', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 138, attack_speed: 1.2, damage: 1.41, reach: 1, knockback: 1, poise: 0, speed: 1.04 },
  moves: SASUKE_MOVES,
  kit: {
    e: E,
    f: FIREBALL,
    fForm: { from: 3, ability: AMATERASU },
    ult: [SPEAR('CHIDORI SHARP SPEAR', 1, 37, 54, 430), SPEAR('ONYX CHIDORI SPEAR', 2, 50, 64, 430), SPEAR('SUSANOO ARROW', 3, 63, 74, 774), SPEAR("INDRA'S ARROW", 4, 76, 84, 774)],
    q: Q,
    forms: [
      { name: 'SHARINGAN', speed: 1.12, damage: 1.15, knockback: 1.1, reach: 1 },
      { name: 'CURSE MARK', speed: 1.17, damage: 1.3, knockback: 1.2, reach: 2 },
      { name: 'MANGEKYO SHARINGAN', speed: 1.2, damage: 1.35, knockback: 1.3, reach: 14, giant: 'susanoo' },
      { name: 'RINNEGAN / PERFECT SUSANOO', speed: 1.25, damage: 1.5, knockback: 1.4, reach: 22, fly: true, giant: 'perfect-susanoo' },
    ],
  },
  look: {
    build: 'slim',
    skin: 0xf0c9a8, hair: 0x14141c, hairTip: 0x23232e, top: 0x2b3a6b, top2: 0xe8e8f0, pants: 0xeeeeee, shoes: 0x1a1a24, wrap: 0xd9d4c4, sash: 0x6b4fa8, glow: 0x8fd0ff,
    eyes: { iris: 0x181818, pupil: 0x181818, brow: 0x14141c, angry: 0.6 },
    pantsBaggy: 1.1,
    hairLocks: [
      [0, 0.2, 0.17, 0.05, 0.3], [0.6, 0.45, 0.16, 0.05, 0.3], [-0.6, 0.45, 0.16, 0.05, 0.3], [1.3, 0.8, 0.14, 0.05, 0.3], [-1.3, 0.8, 0.14, 0.05, 0.3],
      [3.1, 0.9, 0.2, 0.055, 0.3], [2.5, 0.6, 0.17, 0.05, 0.3], [-2.5, 0.6, 0.17, 0.05, 0.3], [0, -0.4, 0.12, 0.04, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.12, 0.2, 0.01], at: [0, 0.0, -0.11], c: 'top2', outline: 0 }, // open collar at the front (was +z: on the back)
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.08, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, 0.15], w: 0.16, len: 0.3, rot: [-0.05, 0, 0], c: 'sash', stiff: 40, segs: 1 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.07, 0.07, 0.07], at: [0.19, 0, 0], c: 'wrap', outline: 0 },
    ],
  },
}
