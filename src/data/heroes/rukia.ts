// RUKIA KUCHIKI (Bleach). Moves from docs/roster-parts/heroes-packs.md section RUKIA.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Look from the 2D palette (SUPAFIGH/src/art/bleachArt.ts, design 'rukia').
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const SHIRAFUNE: Ability = {
  name: 'SHIRAFUNE',
  cd: 3.25,
  charges: 2,
  windup: 0.12,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0xbfeaff, accent: 0xffffff },
  do: [{ kind: 'dash', speed: px(430), time: 0.16, hold: 0.31, damage: dm(10), radius: px(5), knockback: 5, up: 1, stun: 0.54 }],
  note: 'Short ice lunge. Tap .16 s, hold .31 s. Long stun .54 s. 2 charges, 3.25 s refill.',
  status: 'ported',
}
const HAKUREN: Ability = {
  name: 'TSUGI NO MAI, HAKUREN',
  cd: 3.35,
  windup: 0.2,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0x8fe0ff, accent: 0xf5ffff },
  do: [{ kind: 'beam', range: px(205), width: px(2), widthMax: px(8), damage: dm(13), damageMax: dm(24), charge: 0.76, time: 0.38, knockback: 5, knockbackMax: 10 }],
  note: 'Narrow frost stream, hold for a wide wave. No aim up and down; no multi-team share.',
  status: 'approximated',
}
const SOME = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 0.1,
  recover: 0.3,
  anim: 'spin_kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0xe8fbff, accent: 0x9fd0ff } : { main: 0x7fd8ff, accent: 0xffffff },
  do: [{ kind: 'blast', at: 'self', radius: px(45 + 9 * (form - 1)), damage: dm(30 + 8 * (form - 1)), knockback: 10, up: 4, shape: 'column' }],
  note: 'Ice erupts at once around Rukia. Fires after .1 s (2D: same tick) and she is guarded.',
  status: 'ported',
})
const SNARE: Ability = {
  name: 'WHITE RIBBON SNARE',
  cd: 6.1,
  windup: 0.1,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0xcfefff, accent: 0xffffff },
  do: [
    {
      kind: 'strikes',
      marked: true,
      reach: px(126),
      time: 0.75,
      hits: [
        { t: 0.37, damage: dm(4), reach: px(126), radius: px(26), knockback: 0, up: 0, stun: 0.23 },
        { t: 0.53, damage: dm(16), reach: px(126), radius: px(26), knockback: 0, up: 0, stun: 0.28, lift: px(242) },
      ],
    },
  ],
  note: 'Bind, then an ice column. The 85% slow of the bind is not ported; the column lifts the foe.',
  status: 'approximated',
}

// Sode no Shirayuki: five flowing dance steps, white blade arcs.
const RUKIA_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'FIRST DANCE', style: 'slashH', dur: 0.38, lunge: 2.4, cancels: [{ from: 0.18, to: 0.38, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.18, from: [0.8, 1.3, 0.5], to: [-0.6, 1.2, 1.7], r: 0.34, damage: 7, kb: 3, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'SECOND DANCE', style: 'slashUp', dur: 0.36, lunge: 2.2, cancels: [{ from: 0.17, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.17, from: [-0.5, 0.7, 1.0], to: [0.3, 2.0, 1.5], r: 0.34, damage: 7, kb: 3.5, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'THIRD DANCE', style: 'slashH', dur: 0.38, lunge: 2.4, cancels: [{ from: 0.18, to: 0.38, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.18, from: [-0.8, 1.2, 0.5], to: [0.7, 1.3, 1.7], r: 0.34, damage: 7, kb: 3.5, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'FOURTH DANCE', style: 'spin', dur: 0.4, lunge: 2.4, cancels: [{ from: 0.19, to: 0.4, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.12, t1: 0.2, from: [1.2, 1.2, 0.3], to: [-1.2, 1.2, 1.2], base: [0, 1.2, 0], r: 0.4, damage: 8, kb: 4, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'WHITE RIPPLE', style: 'thrust', dur: 0.55, lunge: 5, hits: [hit({ t0: 0.2, t1: 0.3, from: [0.1, 1.3, 0.8], to: [0, 1.4, 2.6], r: 0.4, damage: 11, kb: 9, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'TSUKISHIRO', style: 'overhead', dur: 0.8, lunge: 4, move: 0.15, hits: [hit({ t0: 0.34, t1: 0.46, from: [0.1, 2.3, 0.7], to: [0, 0.4, 2.2], r: 0.5, damage: 19, kb: 11, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR SWIRL', style: 'slashH', dur: 0.36, grav: 0.35, hits: [hit({ t0: 0.1, t1: 0.18, from: [0.9, 1.4, 0.5], to: [-0.8, 1.2, 1.6], r: 0.36, damage: 7, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.17, to: 0.36, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'GLIDING CUT', style: 'slashH', dur: 0.55, lunge: 9, lungeT: 0.2, hits: [hit({ t0: 0.09, t1: 0.24, from: [1.0, 1.3, 0.5], to: [-0.9, 1.2, 1.8], r: 0.38, damage: 10, kb: 8, up: 3, stop: 0.07, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'SNOW LIFT', style: 'slashUp', dur: 0.58, lunge: 2, hits: [hit({ t0: 0.15, t1: 0.27, from: [0.2, 0.4, 1.2], to: [0, 2.5, 1.4], r: 0.4, damage: 8, kb: 2.5, up: 14, stop: 0.07, stun: 0.9, limb: 'weapon' })], cancels: [{ from: 0.27, to: 0.48, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'FROST DROP', style: 'slashV', dur: 0.55, grav: 0.3, hits: [hit({ t0: 0.15, t1: 0.28, from: [0, 2.2, 0.6], to: [0, 0.3, 1.6], r: 0.42, damage: 11, kb: 5, up: 0, down: true, stop: 0.08, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'ICE GUARD DANCE', style: 'spin', dur: 0.66, armor: 0.25, hits: [hit({ t0: 0.15, t1: 0.29, from: [1.3, 1.2, 0.9], to: [-1.3, 1.2, 1.0], base: [0, 1.2, 0], r: 0.5, damage: 13, kb: 10, up: 3, stop: 0.09, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const rukia: HeroDef = {
  id: 'rukia',
  name: 'RUKIA',
  anime: 'Bleach',
  shift: { kind: 'blink', name: 'SHUNPO STEP', cooldown: 1 },
  status: 'approximated',
  stats: { hp: 209, attack_speed: 1.2, damage: 2.01, reach: 1, knockback: 1, poise: 0, speed: 1.05 },
  moves: RUKIA_MOVES,
  kit: {
    e: SHIRAFUNE,
    f: HAKUREN,
    ult: [SOME('SOME NO MAI, TSUKISHIRO', 1), SOME('WHITE HAZE', 2), SOME('ABSOLUTE ZERO', 3), SOME('HAKKA NO TOGAME', 4)],
    q: SNARE,
    forms: [
      { name: 'SODE NO SHIRAYUKI', speed: 1.12, damage: 1.1, knockback: 1.09, reach: 2 },
      { name: 'WHITE HAZE', speed: 1.16, damage: 1.21, knockback: 1.17, reach: 4 },
      { name: 'ABSOLUTE ZERO', speed: 1.19, damage: 1.32, knockback: 1.25, reach: 6 },
      { name: 'HAKKA NO TOGAME', speed: 1.23, damage: 1.46, knockback: 1.37, reach: 8, fly: true },
    ],
  },
  look: {
    build: 'slim',
    skin: 0xf0ccba, hair: 0x23243d, hairTip: 0x3a3d63, top: 0x2c2a42, top2: 0xf0eff7, pants: 0x24283b, shoes: 0xb6abb6, wrap: 0xf0eff7, sash: 0xf0eff7, glow: 0xbfeaff,
    sex: 'female',
    eyes: { iris: 0x524d83, pupil: 0x1a1830, brow: 0x23243d, angry: 0.35, lash: true },
    pantsBaggy: 1.2,
    hairLocks: [
      [0.5, 0.15, 0.12, 0.05, 0.3], [-0.5, 0.15, 0.12, 0.05, 0.3], [1.2, 0.0, 0.14, 0.05, 0.3], [-1.2, 0.0, 0.14, 0.05, 0.3],
      [1.9, -0.1, 0.13, 0.05, 0.3], [-1.9, -0.1, 0.13, 0.05, 0.3], [2.7, 0.0, 0.14, 0.05, 0.3], [-2.7, 0.0, 0.14, 0.05, 0.3], [3.1, 0.2, 0.15, 0.055, 0.3],
      [0, 0.1, 0.19, 0.03, 0.4],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.1, sy: 1.1, sz: 0.8, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.05, 0.18, 0.01], at: [0.03, 0.0, -0.11], rot: [0, 0, 0.5], c: 'top2', outline: 0 }, // collar V at the front (was +z: on the back)
      { k: 'box', bone: 'spine_03', size: [0.05, 0.18, 0.01], at: [-0.03, 0.0, -0.11], rot: [0, 0, -0.5], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.07, tube: 0.025, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.14, rb: 0.15, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, -0.15], w: 0.12, len: 0.32, rot: [0.05, 0, 0], c: 'sash', stiff: 40, segs: 2 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.07, 0.07, 0.07], at: [0.19, 0, 0], c: 'top2', outline: 0 },
      { k: 'box', bone: 'hand_{s}', size: [0.04, 0.02, 0.04], at: [0.1, 0, 0], c: 'wrap', outline: 0 },
      // Sode no Shirayuki sheathed at the left hip: hilt forward and up, resting on the hip (was a bar sticking out sideways); ribbon from the pommel
      { k: 'sword', bone: 'pelvis', at: [-0.19, 0.06, -0.02], rot: [-1.12, 0, 0], len: 0.92, w: 0.032, c: 'wrap', guard: 0xc8c8d4, hilt: 0x3a3550, rest: [-1, 0, 0], group: 'sword' },
      { k: 'tail', bone: 'pelvis', group: 'sword', at: [-0.2, 0.27, -0.42], w: 0.05, len: 0.35, rot: [0, 0, 0], c: 'glow', stiff: 14, segs: 3, glow: true },
    ],
  },
}
