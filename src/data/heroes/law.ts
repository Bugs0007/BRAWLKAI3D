// TRAFALGAR LAW (One Piece). Moves from docs/roster-parts/heroes-packs.md section LAW.
// 2D px to 3D m: px(); 2D damage: dm(). Cooldowns in seconds as in 2D.
// Look from the 2D palette (SUPAFIGH/src/art/onePieceArt.ts, design 'law').
import { dm, px, type Ability, type HeroDef } from './types'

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

export const law: HeroDef = {
  id: 'law',
  name: 'TRAFALGAR LAW',
  anime: 'One Piece',
  shift: { kind: 'blink', name: 'SHAMBLES STEP', cooldown: 1.8 },
  status: 'approximated',
  stats: { hp: 130, attack_speed: 1.2, damage: 1.3, reach: 1, knockback: 1, poise: 0, speed: 1.0 },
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
      { k: 'box', bone: 'spine_03', size: [0.14, 0.02, 0.01], at: [0, 0.0, 0.115], rot: [0, 0, 0], c: 'top2', outline: 0 },
      { k: 'torus', bone: 'neck_01', r: 0.08, tube: 0.04, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'wrap' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.07, at: [0, 0.08, 0], c: 'sash' },
      { k: 'cyl', bone: 'head', rt: 0.175, rb: 0.18, h: 0.12, seg: 12, at: [0, 0.2, 0], c: 'wrap' },
      { k: 'torus', bone: 'head', r: 0.18, tube: 0.02, at: [0, 0.14, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'blob', bone: 'head', r: 0.025, at: [0.07, 0.24, 0.15], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'head', r: 0.025, at: [-0.08, 0.22, 0.15], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'head', r: 0.025, at: [0.0, 0.27, 0.12], c: 'top2', outline: 0 },
      { k: 'blob', bone: 'head', r: 0.04, sx: 0.8, sy: 1.2, sz: 0.7, at: [0, 0.0, 0.17], c: 'hair', outline: 0 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.075, 0.075, 0.075], at: [0.19, 0, 0], c: 'top2', outline: 0 },
      { k: 'box', bone: 'spine_03', size: [0.035, 0.95, 0.035], at: [0.1, 0.05, -0.14], rot: [0, 0, -0.75], c: 0x2b2b33 },
      { k: 'box', bone: 'spine_03', size: [0.04, 0.16, 0.04], at: [-0.1, 0.22, -0.14], rot: [0, 0, -0.75], c: 0xd2a044, outline: 0 },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, -0.15], w: 0.1, len: 0.2, rot: [0.05, 0, 0], c: 'top2', stiff: 40, segs: 1 },
    ],
  },
}
