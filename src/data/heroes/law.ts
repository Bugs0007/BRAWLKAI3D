// TRAFALGAR LAW (One Piece). Moves from docs/roster-parts/heroes-packs.md section LAW.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Look from the 2D palette (SUPAFIGH/src/art/onePieceArt.ts, design 'law').
import { dm, px, type Ability, type HeroDef } from './types'
import { hit, mv, type MoveSet } from './moves'

const SHAMBLES: Ability = {
  name: 'SHAMBLES',
  cd: 5.1,
  charges: 2,
  recover: 0.11,
  anim: 'backflip',
  tint: { main: 0x4aa3ff, accent: 0xbfe4ff },
  do: [{ kind: 'blink', range: px(116), behind: true, invuln: 0.14, lock: 0.11 }],
  note: '2D: swap place inside the ROOM, 2 charges, 5.1 s refill, no attack. Min range 26 px not ported. Snaps behind the nearest foe (2D assist 22 px).',
  status: 'approximated',
}
const AMPUTATE: Ability = {
  name: 'ROOM: AMPUTATE',
  cd: 4.8,
  windup: 0.1,
  recover: 0.16,
  anim: 'kick',
  tint: { main: 0x3d8bff, accent: 0xdff0ff },
  do: [{ kind: 'beam', range: px(205), width: px(4), widthMax: px(8), damage: dm(12), damageMax: dm(26), charge: 0.87, time: 0.26, knockback: 6, knockbackMax: 12 }],
  note: 'Hold to widen, release to slice. Charge .27 to .87 s. Does not break wood and glass tiles; no multi-team damage share.',
  status: 'approximated',
}
const COUNTER = (name: string, form: number): Ability => ({
  name,
  cd: 16.65,
  windup: 1.55,
  recover: 0.3,
  anim: 'kick',
  guarded: true,
  minForm: 1,
  tint: form >= 3 ? { main: 0x7a5cff, accent: 0xdff0ff } : { main: 0x3d8bff, accent: 0xffffff },
  do: [{ kind: 'beam', range: px(250), width: px(6 + 1.75 * (form - 1)), damage: dm(24 + 6 * (form - 1)), time: 0.36, knockback: 12 }],
  note: 'Kikoku thrust shockwave through all foes in the path. No crowd damage share.',
  status: 'ported',
})
const TAKT: Ability = {
  name: 'TAKT',
  cd: 6.8,
  windup: 0.1,
  recover: 0.2,
  anim: 'kick',
  tint: { main: 0x5ab0ff, accent: 0xffffff },
  do: [
    {
      kind: 'strikes',
      marked: true,
      reach: px(143),
      time: 0.68,
      hits: [
        { t: 0.26, damage: dm(5), reach: px(143), radius: px(24), knockback: 0, up: 0, stun: 0.24, lift: px(188) },
        { t: 0.47, damage: dm(15), reach: px(143), radius: px(52), knockback: 0, up: 0, stun: 0.32, down: px(385) },
      ],
    },
  ],
  note: 'Marks the nearest foe, lifts it, then slams it down. Slam only hits a foe that stays in the radius.',
  status: 'approximated',
}

// Kikoku: four quick surgical cuts, then a hard finishing slice.
const LAW_MOVES: MoveSet = {
  light: [
    mv('light', { name: 'KIKOKU CUT', style: 'slashH', dur: 0.34, lunge: 2.8, cancels: [{ from: 0.16, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.16, from: [0.9, 1.3, 0.6], to: [-0.7, 1.2, 1.8], r: 0.33, damage: 7, kb: 3, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'BACK CUT', style: 'slashH', dur: 0.37, lunge: 2.8, cancels: [{ from: 0.18, to: 0.37, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.11, t1: 0.18, from: [-0.8, 1.2, 0.6], to: [0.9, 1.3, 1.8], r: 0.33, damage: 7, kb: 3.5, up: 1, limb: 'weapon' })] }),
    mv('light', { name: 'DIAGONAL CUT', style: 'slashV', dur: 0.35, lunge: 2.6, cancels: [{ from: 0.17, to: 0.35, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.1, t1: 0.17, from: [0.6, 2.0, 0.6], to: [-0.2, 0.7, 1.8], r: 0.33, damage: 7, kb: 4, up: 1.5, limb: 'weapon' })] }),
    mv('light', { name: 'SHAMBLES SLICE', style: 'slashH', dur: 0.55, lunge: 4.5, hits: [hit({ t0: 0.19, t1: 0.3, from: [1.3, 1.4, 0.4], to: [-1.2, 1.1, 2.1], r: 0.42, damage: 11, kb: 9.5, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'weapon' })] }),
  ],
  heavy: mv('heavy', { name: 'GAMMA KNIFE THRUST', style: 'thrust', dur: 0.82, lunge: 6, move: 0.15, hits: [hit({ t0: 0.32, t1: 0.44, from: [0.1, 1.3, 0.7], to: [0, 1.3, 2.8], r: 0.42, damage: 20, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  airLight: mv('airLight', { name: 'AIR SLICE', style: 'slashH', dur: 0.33, grav: 0.35, hits: [hit({ t0: 0.09, t1: 0.17, from: [0.9, 1.4, 0.5], to: [-0.8, 1.2, 1.7], r: 0.36, damage: 7, kb: 4, up: 2, limb: 'weapon' })], cancels: [{ from: 0.16, to: 0.33, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'SHAMBLES STEP', style: 'slashH', dur: 0.52, lunge: 10, lungeT: 0.18, hits: [hit({ t0: 0.08, t1: 0.22, from: [1.0, 1.3, 0.6], to: [-0.9, 1.2, 1.9], r: 0.4, damage: 10, kb: 8, up: 3, stop: 0.07, limb: 'weapon' })] }),
  launcher: mv('launcher', { name: 'ROOM LIFT', style: 'slashUp', dur: 0.56, lunge: 2, hits: [hit({ t0: 0.15, t1: 0.26, from: [0.2, 0.4, 1.2], to: [0, 2.5, 1.4], r: 0.4, damage: 9, kb: 3, up: 14.5, stop: 0.07, stun: 0.9, limb: 'weapon' })], cancels: [{ from: 0.26, to: 0.46, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'COUNTER SHOCK', style: 'slashV', dur: 0.54, grav: 0.3, hits: [hit({ t0: 0.15, t1: 0.28, from: [0, 2.3, 0.6], to: [0, 0.3, 1.7], r: 0.42, damage: 12, kb: 6, up: 0, down: true, stop: 0.08, stun: 0.5, heavy: true, limb: 'weapon' })] }),
  counter: mv('counter', { name: 'COUNTER SHOCK GUARD', style: 'slashH', dur: 0.64, armor: 0.28, hits: [hit({ t0: 0.15, t1: 0.28, from: [1.2, 1.3, 0.3], to: [-1.1, 1.2, 2.0], r: 0.5, damage: 14, kb: 10.5, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'weapon' })] }),
}

export const law: HeroDef = {
  id: 'law',
  name: 'TRAFALGAR LAW',
  anime: 'One Piece',
  shift: { kind: 'blink', name: 'SHAMBLES STEP', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 130, attack_speed: 1.2, damage: 1.3, reach: 1, knockback: 1, poise: 0, speed: 1.0 },
  moves: LAW_MOVES,
  kit: {
    e: SHAMBLES,
    f: AMPUTATE,
    ult: [COUNTER('COUNTER SHOCK', 1), COUNTER('GAMMA KNIFE', 2), COUNTER('SHOCK WILLE', 3), COUNTER('PUNCTURE WILLE', 4)],
    q: TAKT,
    forms: [
      { name: "SURGEON'S FOCUS", speed: 1.035, damage: 1.085, knockback: 1.08, reach: 2 },
      { name: 'EXPANDED ROOM', speed: 1.075, damage: 1.17, knockback: 1.17, reach: 4 },
      { name: 'K-ROOM', speed: 1.11, damage: 1.26, knockback: 1.27, reach: 6 },
      { name: 'OPE OPE AWAKENING', speed: 1.15, damage: 1.36, knockback: 1.37, reach: 8 },
    ],
    note: 'Element air is a stand-in for the Shift move (Law has no element in 2D). The ROOM dome is not built; moves fire without it.',
  },
  look: {
    build: 'normal',
    skin: 0xd2a47c, hair: 0x302632, hairTip: 0x302632, top: 0xd2a044, top2: 0x242d43, pants: 0x67829b, shoes: 0x342b37, wrap: 0xede3d3, sash: 0x242d43, glow: 0x4aa3ff,
    eyes: { iris: 0x2a2a30, pupil: 0x101014, brow: 0x302632, angry: 0.5 },
    pantsBaggy: 1.15,
    hairLocks: [
      [0.9, 0.5, 0.1, 0.04, 0.3], [-0.9, 0.5, 0.1, 0.04, 0.3], [1.6, 0.3, 0.1, 0.04, 0.3], [-1.6, 0.3, 0.1, 0.04, 0.3], [2.6, 0.3, 0.12, 0.04, 0.3], [-2.6, 0.3, 0.12, 0.04, 0.3],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.2, sy: 1.15, sz: 0.9, at: [0, 0.07, 0], c: 'top' },
      { k: 'box', bone: 'spine_03', size: [0.14, 0.02, 0.01], at: [0, 0.0, -0.115], rot: [0, 0, 0], c: 'top2', outline: 0 }, // front (was +z: on the back)
      { k: 'torus', bone: 'neck_01', r: 0.08, tube: 0.04, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'wrap' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      // fluffy hat: raised 0.05 so it covers the crown of the real skull (it sat low and the hair stood out of it)
      { k: 'cyl', bone: 'head', rt: 0.175, rb: 0.18, h: 0.12, seg: 12, at: [0, 0.25, 0], c: 'wrap' },
      { k: 'torus', bone: 'head', r: 0.18, tube: 0.02, at: [0, 0.19, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'blob', bone: 'head', r: 0.025, at: [0.07, 0.29, 0.15], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'head', r: 0.025, at: [-0.08, 0.27, 0.15], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'head', r: 0.025, at: [0.0, 0.32, 0.12], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'head', r: 0.04, sx: 0.8, sy: 1.2, sz: 0.7, at: [0, 0.0, 0.17], c: 'hair', outline: 0 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.075, 0.075, 0.075], at: [0.19, 0, 0], c: 'top2', outline: 0 },
      // Kikoku slung on the back, hilt over the left shoulder, resting on the back (was across the chest at -z)
      { k: 'sword', bone: 'spine_03', at: [0, -0.1, 0.15], rot: [0, 0, 0.75], len: 1.3, w: 0.036, c: 0x2b2b33, guard: 0xd2a044, hilt: 0x2b2b33, rest: [0, 0, 1] },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, -0.15], w: 0.1, len: 0.2, rot: [0.05, 0, 0], c: 'top2', stiff: 40, segs: 1 },
    ],
  },
}
