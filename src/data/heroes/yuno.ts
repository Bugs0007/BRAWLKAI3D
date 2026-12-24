// YUNO (Black Clover). Moves from docs/roster-parts/heroes-packs.md. Wind mage, green clover mantle.
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const E: Ability = {
  name: 'GALE STEP',
  cd: 3.2,
  charges: 2,
  windup: 0.085,
  recover: 0.14,
  anim: 'kick',
  tint: { main: 0x6fe39a, accent: 0xefffe0 },
  do: [{ kind: 'dash', speed: px(560), time: 0.16, hold: 0.3, damage: dm(8), radius: px(6), knockback: 3.7, up: 2.2, stun: 0.22 }],
  note: 'Air dash. 2 charges.',
  status: 'ported',
}
const F: Ability = {
  name: 'TORNADO FANG',
  cd: 3,
  windup: 0.17,
  recover: 0.18,
  anim: 'kick',
  tint: { main: 0x3cbf77, accent: 0xd5ffc2 },
  do: [{ kind: 'projectile', speed: px(430), damage: dm(13), dpf: dm(1.4), radius: px(5), life: 290 / 430, knockback: 4, pierce: 3, shape: 'crescent', size: 1.2 }],
  note: 'Wind vortex. Passes through 4 targets.',
  status: 'ported',
}
const STORM = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0xc7fba5, accent: 0xfff6ac } : { main: 0x3cbf77, accent: 0xd5ffc2 },
  do: [{ kind: 'beam', range: px(270), width: px(8 + 2 * (form - 1)), damage: dm(27 + 6 * (form - 1)), time: 0.52, knockback: 9.4, stun: 0.3 }],
  note: 'Long wind lance.',
  status: 'ported',
})
const Q: Ability = {
  name: 'GALE VORTEX',
  cd: 6.7,
  windup: 0.22,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0x46bd8c, accent: 0xcefff0 },
  do: [
    { kind: 'blast', at: 'foe', range: px(133), radius: px(42), damage: dm(4), pulses: 2, every: 0.17, pull: 5, stun: 0.18, shape: 'column' },
    { kind: 'blast', at: 'foe', range: px(133), radius: px(34), damage: dm(11), knockback: 4, up: 6, stun: 0.32, shape: 'burst' },
  ],
  note: 'Two pulls, then a launch on a marked spot. 2D locks the mark at cast; here it follows the nearest foe.',
  status: 'approximated',
}

// Wind magic, four-leaf grimoire: light wind blades, palm pushes, floating style.
const YUNO_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'WIND BLADE', style: 'slashH', dur: 0.34, lunge: 2.2, cancels: [{ from: 0.16, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.16, from: [0.8, 1.3, 0.6], to: [-0.7, 1.3, 1.6], r: 0.38, damage: 7.8, kb: 3, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'WIND BLADE II', style: 'slashH', dur: 0.35, lunge: 2.2, cancels: [{ from: 0.17, to: 0.35, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.17, from: [-0.8, 1.3, 0.6], to: [0.7, 1.3, 1.6], r: 0.38, damage: 7.8, kb: 3.5, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'GALE KICK', style: 'kickFront', dur: 0.37, lunge: 2.4, cancels: [{ from: 0.18, to: 0.37, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.19, from: [0.2, 1.0, 0.8], to: [0.1, 1.3, 1.7], base: [0.2, 0.9, 0], r: 0.4, damage: 9.1, kb: 4, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'WIND PALM', style: 'palm', dur: 0.56, lunge: 2.5, hits: [hit({ t0: 0.2, t1: 0.3, from: [0.1, 1.3, 0.8], to: [0, 1.3, 2.0], r: 0.5, damage: 14.3, kb: 9.5, up: 3.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'SPIRIT STORM', style: 'kiBlast', dur: 0.72, move: 0.15, hits: [hit({ t0: 0.3, t1: 0.42, from: [0, 1.3, 0.8], to: [0, 1.3, 2.3], r: 0.55, damage: 22.1, kb: 10, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'FLOATING BLADE', style: 'slashH', dur: 0.33, grav: 0.35, hits: [hit({ t0: 0.08, t1: 0.18, from: [0.9, 1.4, 0.6], to: [-0.8, 1.2, 1.6], r: 0.42, damage: 8.5, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.15, to: 0.33, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'WIND RUSH', style: 'dive', dur: 0.52, lunge: 10.5, lungeT: 0.18, hits: [hit({ t0: 0.08, t1: 0.22, from: [0.2, 1.3, 0.9], to: [0, 1.2, 1.9], r: 0.42, damage: 13, kb: 8, up: 3, stop: 0.08, limb: 'body' })] }),
  launcher: mv('launcher', { name: 'UPDRAFT', style: 'palm', dur: 0.56, lunge: 1.5, hits: [hit({ t0: 0.14, t1: 0.25, from: [0.1, 0.5, 1.1], to: [0, 2.4, 1.2], r: 0.45, damage: 11.1, kb: 2.5, up: 16, stop: 0.08, stun: 1.0, limb: 'rh' })], cancels: [{ from: 0.25, to: 0.46, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'WIND HAMMER', style: 'overhead', dur: 0.52, grav: 0.3, hits: [hit({ t0: 0.14, t1: 0.27, from: [0, 2.3, 0.5], to: [0, 0.4, 1.5], r: 0.45, damage: 14.3, kb: 5.5, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rh' })] }),
  counter: mv('counter', { name: 'WIND SHIELD BURST', style: 'kiBlast', dur: 0.62, armor: 0.25, hits: [hit({ t0: 0.15, t1: 0.27, from: [0, 1.3, 0.8], to: [0, 1.3, 2.0], r: 0.6, damage: 16.9, kb: 9.5, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}

export const yuno: HeroDef = {
  id: 'yuno',
  name: 'YUNO',
  anime: 'Black Clover',
  shift: { kind: 'flight', name: 'SYLPH FLIGHT', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 147, attack_speed: 1.2, damage: 1.69, reach: 1, knockback: 1, poise: 0, speed: 1.06, flies: true },
  moves: YUNO_MOVES,
  kit: {
    e: E,
    f: F,
    ult: [STORM('SPIRIT STORM', 1), STORM('SPIRIT STORM', 2), STORM('BOREAS: SPIRIT STORM', 3), STORM('STAR MAGIC: SPIRIT STORM', 4)],
    q: Q,
    forms: [
      { name: 'SPIRIT DIVE', speed: 1.1, damage: 1.1, knockback: 1.06, reach: 2, fly: true },
      { name: 'SPIRIT OF ZEPHYR', speed: 1.15, damage: 1.19, knockback: 1.13, reach: 4, fly: true },
      { name: 'SPIRIT OF BOREAS', speed: 1.2, damage: 1.28, knockback: 1.19, reach: 6, fly: true },
      { name: 'STAR MAGIC', speed: 1.24, damage: 1.39, knockback: 1.26, reach: 8, fly: true },
    ],
  },
  look: {
    build: 'slim',
    skin: 0xedca9e, hair: 0x2e2637, hairTip: 0x3e3550, top: 0x302c3f, top2: 0x4bba75, pants: 0x343042, shoes: 0x6e523a, wrap: 0xd4bb70, sash: 0xd7bd63, glow: 0x6fe39a,
    eyes: { iris: 0xa27228, pupil: 0x2a1c08, brow: 0x2e2637, angry: 0.4 },
    pantsBaggy: 1.1,
    hairLocks: [
      [0, 0.2, 0.16, 0.05, 0.3], [0.7, 0.45, 0.17, 0.05, 0.3], [-0.7, 0.45, 0.17, 0.05, 0.3], [1.4, 0.7, 0.16, 0.05, 0.3], [-1.4, 0.7, 0.16, 0.05, 0.3],
      [2.4, 0.7, 0.15, 0.05, 0.3], [-2.4, 0.7, 0.15, 0.05, 0.3], [3.1, 0.6, 0.16, 0.05, 0.3],
      [0.45, 0.1, 0.2, 0.045, 0.35],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.03, 0.2, 0.01], at: [0, 0, -0.11], c: 'sash', outline: 0 }, // front (was +z: on the back)
      { k: 'torus', bone: 'neck_01', r: 0.085, tube: 0.04, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'tail', bone: 'spine_03', at: [0, 0.1, 0.12], w: 0.3, len: 0.55, rot: [-0.05, 0, 0], c: 'top2', stiff: 30, segs: 2 }, // robe on the back (was -z: hung in front)
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'box', bone: 'upperarm_{s}', size: [0.04, 0.06, 0.02], at: [0.12, 0.03, 0], c: 'top2', outline: 0 },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.045, rb: 0.045, h: 0.05, seg: 7, at: [0.18, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'blob', bone: 'hand_{s}', r: 0.045, detail: 0, at: [0.04, 0, 0], c: 'glow', glow: true, alpha: 0.5 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.06, rb: 0.06, h: 0.03, seg: 7, at: [0, -0.3, 0], c: 'wrap', outline: 0.005 },
    ],
  },
}
