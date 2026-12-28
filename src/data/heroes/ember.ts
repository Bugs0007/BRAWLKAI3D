// EMBER: fire, pressure. Style master of the Elementalists (references/heroes/ember).
import type { HeroDef } from './types'
import { EMBER_FORMS } from './awaken'
import { airString, hit, mv, paced, type MoveSet } from './moves'

// Fire style: quick fire-wrapped fists and kicks, four fast steps, finishing with a flaming axe kick.
const EMBER_BASE: MoveSet = {
  light: [
    mv('light', { name: 'FIRE JAB', style: 'jab', dur: 0.34, lunge: 2.4, chain: 0.4, cancels: [{ from: 0.14, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.08, t1: 0.15, from: [0.1, 1.3, 0.8], to: [0.1, 1.3, 1.75], r: 0.36, damage: 7.2, kb: 3, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'FIRE CROSS', style: 'jab', dur: 0.34, lunge: 2.4, chain: 0.4, cancels: [{ from: 0.14, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.08, t1: 0.15, from: [-0.1, 1.25, 0.8], to: [-0.05, 1.25, 1.8], r: 0.36, damage: 7.2, kb: 3.5, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'EMBER HOOK KICK', style: 'kickRound', dur: 0.38, lunge: 2.8, chain: 0.4, cancels: [{ from: 0.16, to: 0.38, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.18, from: [0.9, 1.0, 0.5], to: [-0.5, 1.1, 1.65], base: [0.2, 0.9, 0], r: 0.4, damage: 8.4, kb: 4.5, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'RIB BURNER', style: 'jab', dur: 0.34, lunge: 2.6, chain: 0.4, cancels: [{ from: 0.14, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.08, t1: 0.15, from: [-0.2, 1.0, 0.7], to: [-0.05, 1.2, 1.75], r: 0.38, damage: 3.4, kb: 3.5, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'FLARE ELBOW', style: 'jab', dur: 0.36, lunge: 3, chain: 0.4, cancels: [{ from: 0.15, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.085, t1: 0.16, from: [0.5, 1.3, 0.6], to: [-0.1, 1.35, 1.6], r: 0.42, damage: 4, kb: 3.5, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'FLAME AXE KICK', style: 'kickAxe', dur: 0.5, lunge: 3.5, hits: [hit({ t0: 0.16, t1: 0.26, from: [0.1, 2.0, 0.5], to: [0.1, 0.4, 1.5], base: [0.2, 0.9, 0], r: 0.45, damage: 13.2, kb: 9, up: 3.5, stop: 0.09, stun: 0.45, heavy: true, limb: 'lf' })] }),
  ],
  heavy: mv('heavy', { name: 'BLAZING FIST', style: 'hook', dur: 0.7, lunge: 4.5, move: 0.15, hits: [hit({ t0: 0.28, t1: 0.4, from: [0.8, 1.3, 0.6], to: [-0.2, 1.3, 1.85], r: 0.5, damage: 20.4, kb: 10, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'FIRE FLURRY', style: 'flurry', dur: 0.32, grav: 0.4, hits: [hit({ t0: 0.08, t1: 0.17, from: [0.2, 1.3, 0.8], to: [-0.1, 1.3, 1.75], r: 0.4, damage: 7.2, kb: 3.5, up: 2, limb: 'lh' })], cancels: [{ from: 0.15, to: 0.32, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'COMET FIST', style: 'jab', dur: 0.5, lunge: 10, lungeT: 0.17, hits: [hit({ t0: 0.08, t1: 0.22, from: [0.1, 1.3, 0.8], to: [0.1, 1.25, 1.85], r: 0.45, damage: 12, kb: 8, up: 2, stop: 0.08, limb: 'rh' })] }),
  launcher: mv('launcher', { name: 'RISING FLAME KICK', style: 'uppercut', dur: 0.5, lunge: 2, hits: [hit({ t0: 0.12, t1: 0.22, from: [0.1, 0.3, 1.0], to: [0, 2.4, 1.2], base: [0.2, 0.9, 0], r: 0.42, damage: 9.6, kb: 2.5, up: 14, stop: 0.08, stun: 0.85, limb: 'rf' })], cancels: [{ from: 0.22, to: 0.42, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'METEOR HEEL', style: 'kickAxe', dur: 0.5, grav: 0.3, hits: [hit({ t0: 0.12, t1: 0.24, from: [0, 2.2, 0.5], to: [0, 0.3, 1.5], base: [0.2, 0.9, 0], r: 0.45, damage: 13.2, kb: 5.5, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'FIRE BURST FIST', style: 'uppercut', dur: 0.6, armor: 0.25, hits: [hit({ t0: 0.14, t1: 0.26, from: [0.2, 0.9, 0.7], to: [0.1, 2.2, 1.2], r: 0.5, damage: 15.6, kb: 10, up: 4, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}
const EMBER_MOVES: MoveSet = paced({ ...EMBER_BASE, air: airString(EMBER_BASE.airLight, [{ name: 'FIRE JAB', style: 'jab', limb: 'lh' }, { name: 'RISING EMBER', style: 'uppercut', limb: 'rh' }, { name: 'FLAME WHEEL', style: 'kickRound', limb: 'rf', low: true }, { name: 'SUNSET AXE', style: 'kickAxe', limb: 'rf', low: true }]) }, 1)

export const ember: HeroDef = {
  id: 'ember',
  name: 'EMBER',
  anime: 'original',
  shift: { kind: 'element', element: 'fire' },
  status: 'ported',
  stats: { hp: 230, attack_speed: 1.2, damage: 4.8, reach: 1.08, knockback: 1, poise: 0 },
  moves: EMBER_MOVES,
  kit: {
    e: { name: 'PROPEL', cd: 3.5, windup: 0.08, recover: 0.16, anim: 'backflip', tint: { main: 0xff8a2a, accent: 0xffd35a }, do: [{ kind: 'dash', speed: 26, time: 0.25, hold: 0.8, aimed: true, damage: 6, radius: 1.5, knockback: 4, up: 2, stun: 0.35, invuln: true }, { kind: 'blast', radius: 4.6, damage: 14, burn: 2, knockback: 8, up: 4, elem: 'fire', stun: 0.4 }], note: 'Jet through the enemy, also in the air: nothing can hit you on the way. Ends in a burst of fire.', status: 'ported' },
    f: { name: 'FIRE RING', cd: 6, windup: 0.22, recover: 0.2, anim: 'kick', tint: { main: 0xff5a1f, accent: 0xffc23a }, do: [{ kind: 'object', what: 'fire-ring', at: 'self', size: 1, grow: { time: 0.9, size: 1.6 } }, { kind: 'blast', grows: true, radius: 6, damage: 28, burn: 3, knockback: 9, up: 6, elem: 'fire', stun: 0.6 }], note: 'A ring of fire on the ground. Hold to make it wider.', status: 'ported' },
    ult: [{ name: 'SUN FALL', cd: 16.65, windup: 0.85, recover: 0.3, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0xffb02e, accent: 0xff4a1f }, do: [{ kind: 'projectile', speed: 25, homing: 0.4, damage: 46, dpf: 8, radius: 1.7, life: 2.5, knockback: 14, up: 6, explode: 8, epf: 1.5, burn: 4, elem: 'fire', crater: 1.2, shape: 'orb', size: 2 }], note: 'A sun thrown where you look. Leaves a crater and fire.', status: 'ported' }, ...EMBER_FORMS.ult],
    forms: EMBER_FORMS.forms,
    evo: EMBER_FORMS.evo,
    a1: { name: 'PHOENIX VOLLEY', cd: 6, windup: 0.32, recover: 0.2, anim: 'kick', tint: { main: 0xff7a1f, accent: 0xffe08a }, do: [{ kind: 'projectile', count: 5, spread: 14, speed: 24, damage: 8, radius: 0.55, life: 2, homing: 0.8, knockback: 3, up: 1.5, stun: 0.2, burn: 1, elem: 'fire', shape: 'firebird' }], note: 'Five fire birds spread out and hunt the enemy.', status: 'ported' },
    a2: { name: 'COMET DIVE', cd: 7.5, windup: 0.16, recover: 0.25, anim: 'spin_kick', tint: { main: 0xff5a1f, accent: 0xffd35a }, do: [{ kind: 'dash', speed: 11, time: 0.42, lift: 11, damage: 0, radius: 0 }, { kind: 'blast', radius: 5.4, damage: 30, knockback: 11, up: 7, stun: 0.55, burn: 2, elem: 'fire', crater: 0.5, onLand: true }], note: 'Leap high and crash down as a comet. Leaves a crater and fire.', status: 'ported' },
    a3: { name: 'METEOR RAIN', cd: 8, windup: 0.32, recover: 0.2, anim: 'kick', tint: { main: 0xff6a1a, accent: 0xffd35a }, do: [{ kind: 'projectile', sky: true, count: 7, delay: 0.1, speed: 34, damage: 7, radius: 0.8, life: 2, homing: 0.6, knockback: 4, up: 3, stun: 0.35, explode: 3, burn: 1.5, crater: 0.3, elem: 'fire', shape: 'orb', size: 1.4 }], note: 'Seven burning rocks fall out of the sky on the enemy.', status: 'ported' },
    a4: { name: 'DRAGON BREATH', cd: 7, windup: 0.24, recover: 0.2, anim: 'kick', tint: { main: 0xff5a14, accent: 0xffe08a }, do: [{ kind: 'beam', range: 18, width: 1.6, damage: 42, time: 1, every: 0.1, knockback: 1, stun: 0.3, burn: 2 }], note: 'He breathes a storm of fire that follows the enemy.', status: 'ported' },
    q: { name: 'INFERNO DRAGON', cd: 28, windup: 0.9, recover: 0.4, anim: 'spin_kick', guarded: true, tint: { main: 0xff5a14, accent: 0xffd35a }, do: [{ kind: 'dragon', elem: 'fire', speed: 17, life: 6, radius: 1.7, damage: 10, tail: 3, knockback: 5, up: 4, stun: 0.35, explode: 7, boom: 26, burn: 3, crater: 0.9 }], note: 'A dragon circles you. You hit: it bites. You block: it curls around you. You cast: it breathes fire. It ends in a dive.', status: 'ported' },
  },
  look: {
    build: 'normal',
    idle: 'stand',
    walk: 'clean',
    sprint: 'mocap',
    skin: 0xd99a6c, hair: 0x9c1f1f, hairTip: 0xe0502a, top: 0xb3261e, top2: 0x5a1a1d, pants: 0x3a2628, shoes: 0x2b1d1f, wrap: 0xd8c3a5, sash: 0xe0702a, glow: 0xffa53a,
    eyes: { iris: 0xd0631d, brow: 0x6b1414, angry: 0.45 },
    pantsBaggy: 1.85,
    topShoulder: 0.75,
    // reference: a sleeveless wrap vest with dark edges, hanging just below the sash; wrapped shins
    jacket: { c: 'top', sleeve: 0, trim: 'top2', hem: 0.15, open: 0, fit: true },
    boots: { h: 0.2, wraps: true },
    hairLocks: [
      [0, 0.2, 0.17, 0.05, 0.3], [0.6, 0.5, 0.16, 0.05, 0.3], [-0.6, 0.5, 0.16, 0.05, 0.3], [1.3, 0.9, 0.15, 0.05, 0.3], [-1.3, 0.9, 0.15, 0.05, 0.3],
      [2.2, 1.0, 0.14, 0.05, 0.3], [-2.2, 1.0, 0.14, 0.05, 0.3], [3.1, 0.8, 0.16, 0.055, 0.3], [0, -0.3, 0.13, 0.045, 0.35], [0.4, -0.6, 0.12, 0.04, 0.35],
      [-0.4, -0.6, 0.12, 0.04, 0.35], [2.7, 0.4, 0.15, 0.05, 0.3], [-2.7, 0.4, 0.15, 0.05, 0.3], [1.6, 0.3, 0.12, 0.045, 0.3], [-1.6, 0.3, 0.12, 0.045, 0.3],
    ],
    parts: [
      { k: 'torus', bone: 'neck_01', r: 0.075, tube: 0.035, at: [0, 0, 0], rot: [Math.PI / 2, 0, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.08, at: [0, 0.08, 0], c: 'top2' },
      { k: 'cyl', bone: 'pelvis', rt: 0.155, rb: 0.165, h: 0.035, at: [0, 0.07, 0], c: 'sash', outline: 0.006 },
      { k: 'cyl', bone: 'calf_{s}', rt: 0.062, rb: 0.062, h: 0.026, seg: 7, at: [0, -0.33, 0], c: 'sash', outline: 0.005 },
      { k: 'blob', bone: 'hand_{s}', r: 0.052, detail: 0, sx: 1.15, sy: 0.95, sz: 1.05, at: [0.045, 0, 0], c: 0x2b1d1f },
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.043, rb: 0.043, h: 0.06, seg: 7, at: [0.19, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'box', bone: 'lowerarm_{s}', size: [0.06, 0.012, 0.012], at: [0.1, 0.02, -0.035], rot: [0, 0, 0.6], c: 'glow', glow: true, outline: 0 },
      { k: 'box', bone: 'upperarm_{s}', size: [0.05, 0.012, 0.012], at: [0.14, 0.03, -0.04], rot: [0, 0, -0.6], c: 'glow', glow: true, outline: 0 },
      // loincloth: three soft cloth flaps (4 segments: the 40 draw-call budget; low stiffness), the front two near the middle
      // (over a thigh they wrapped round it when walking), hanging free with almost no curl; collide keeps them out of the legs
      { k: 'tail', bone: 'pelvis', at: [0.03, 0.05, -0.15], w: 0.12, len: 0.3, rot: [0, 0, 0], c: 'sash', stiff: 12, segs: 4, curl: 0.02, collide: true },
      { k: 'tail', bone: 'pelvis', at: [-0.035, 0.05, -0.145], w: 0.1, len: 0.26, rot: [0, 0, 0], c: 0x5a1a1d, stiff: 13, segs: 4, curl: 0.02, collide: true },
      { k: 'tail', bone: 'pelvis', at: [0, 0.05, 0.15], w: 0.16, len: 0.3, rot: [0, 0, 0], c: 0x8a1d1a, stiff: 12, segs: 4, curl: -0.02, collide: true },
      // scarf tail: falls back over the shoulder at rest (was -1.1: stuck out like a rod); motion swings it out behind
      { k: 'tail', bone: 'neck_01', at: [0.05, 0, 0.07], w: 0.07, len: 0.42, rot: [-0.55, 0.3, 0], c: 'top2', stiff: 18, segs: 3 },
    ],
  },
}
