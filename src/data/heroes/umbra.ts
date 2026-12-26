// UMBRA: shadow, control (Claude's design, Bhagath asked for more elemental fighters on 25 Dec 2026). Long night-violet hair with a
// moon-red inside, a torn coat, golden crescents, claws of shadow. She pulls you in, takes from you, and is not there when you strike.
import type { HeroDef } from './types'
import { UMBRA_FORMS } from './awaken'
import { airString, hit, mv, paced, type MoveSet } from './moves'

const next = (at: number, to: number): { cancels: { from: number; to: number; into: ('light' | 'launcher' | 'heavy')[]; onHit: boolean }[] } => ({ cancels: [{ from: at, to, into: ['light', 'launcher', 'heavy'], onHit: false }] })
const BASE: MoveSet = {
  light: [
    mv('light', { name: 'NIGHT CLAW', style: 'palm', dur: 0.38, lunge: 2.6, chain: 0.4, ...next(0.17, 0.38), hits: [hit({ t0: 0.09, t1: 0.17, from: [0.9, 1.6, 0.7], to: [-0.4, 1.0, 1.9], r: 0.42, damage: 7, kb: 3, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'BACK CLAW', style: 'palm', dur: 0.38, lunge: 2.6, chain: 0.4, ...next(0.17, 0.38), hits: [hit({ t0: 0.09, t1: 0.17, from: [-0.9, 1.6, 0.7], to: [0.4, 1.0, 1.9], r: 0.42, damage: 7, kb: 3, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'CRESCENT HEEL', style: 'kickRound', dur: 0.4, lunge: 2.8, chain: 0.4, ...next(0.19, 0.4), hits: [hit({ t0: 0.1, t1: 0.2, from: [1.0, 1.2, 0.4], to: [-0.8, 1.2, 1.8], base: [0.2, 0.9, 0], r: 0.44, damage: 8, kb: 4, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'VEIL TURN', style: 'spin', dur: 0.4, lunge: 2.6, chain: 0.4, ...next(0.19, 0.4), hits: [hit({ t0: 0.1, t1: 0.2, from: [1.2, 1.2, 0.5], to: [-1.2, 1.2, 1.2], base: [0, 1.0, 0], r: 0.46, damage: 5, kb: 3.5, up: 1.5, limb: 'rh' })] }),
    mv('light', { name: 'GRAVE LIFT', style: 'uppercut', dur: 0.4, lunge: 2.6, chain: 0.4, ...next(0.18, 0.4), hits: [hit({ t0: 0.1, t1: 0.19, from: [0.2, 0.6, 0.8], to: [0, 1.8, 1.6], r: 0.42, damage: 4, kb: 3, up: 2, limb: 'lh' })] }),
    mv('light', { name: 'TWIN MOONS', style: 'palm', dur: 0.55, lunge: 3.2, hits: [hit({ t0: 0.17, t1: 0.3, from: [0, 1.4, 0.7], to: [0, 1.25, 2.2], r: 0.62, damage: 12, kb: 11, up: 4, stop: 0.09, stun: 0.5, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'ECLIPSE PALM', style: 'kiBlast', dur: 0.8, lunge: 3, move: 0.15, hits: [hit({ t0: 0.32, t1: 0.46, from: [0.2, 1.3, 0.8], to: [0, 1.3, 2.4], r: 0.62, damage: 18, kb: 13, up: 3.5, stop: 0.1, stun: 0.6, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'RAVEN CLAW', style: 'palm', dur: 0.36, grav: 0.3, hits: [hit({ t0: 0.09, t1: 0.18, from: [0.7, 1.5, 0.7], to: [-0.2, 1.1, 1.9], r: 0.42, damage: 7, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.17, to: 0.36, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'NIGHTFALL KICK', style: 'dive', dur: 0.54, lunge: 11, lungeT: 0.16, hits: [hit({ t0: 0.08, t1: 0.21, from: [0.2, 1.0, 0.8], to: [0, 1.1, 2.0], base: [0.2, 0.9, 0], r: 0.46, damage: 10, kb: 9, up: 2.5, stop: 0.07, limb: 'rf' })] }),
  launcher: mv('launcher', { name: 'MOONRISE', style: 'uppercut', dur: 0.54, lunge: 2, hits: [hit({ t0: 0.13, t1: 0.23, from: [0.1, 0.3, 1.0], to: [0, 2.5, 1.2], base: [0.2, 0.9, 0], r: 0.44, damage: 9, kb: 2, up: 16, stop: 0.07, stun: 0.9, limb: 'rf' })], cancels: [{ from: 0.23, to: 0.44, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'NEW MOON', style: 'kickAxe', dur: 0.56, grav: 0.3, hits: [hit({ t0: 0.14, t1: 0.27, from: [0, 2.0, 0.6], to: [0, 0.3, 1.4], base: [0.2, 0.9, 0], r: 0.52, damage: 11, kb: 5, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'SHADE ANSWER', style: 'kiBlast', dur: 0.64, armor: 0.25, hits: [hit({ t0: 0.15, t1: 0.27, from: [0.4, 1.3, 0.7], to: [0, 1.3, 2.2], r: 0.7, damage: 13, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}
const MOVES: MoveSet = paced({ ...BASE, air: airString(BASE.airLight, [{ name: 'RAVEN CLAW', style: 'palm', limb: 'lh' }, { name: 'WING HEEL', style: 'kickRound', limb: 'rf' }, { name: 'DUSK LIFT', style: 'uppercut', limb: 'lh' }, { name: 'FALLING STAR', style: 'kickAxe', limb: 'rf', low: true }]) }, 1)

const T = { main: 0x6a2fc8, accent: 0xff5fa8 }
export const umbra: HeroDef = {
  id: 'umbra',
  name: 'UMBRA',
  anime: 'original',
  shift: { kind: 'blink', name: 'SHADE STEP', cooldown: 1.9 },
  status: 'ported',
  stats: { hp: 194, attack_speed: 1.05, damage: 4.95, reach: 1.2, knockback: 1.1, poise: 0 },
  moves: MOVES,
  movement: { base: { run_speed: 8.6, sprint_speed: 11.8, air_control: 0.95, double_jump_vel: 9.4 } },
  kit: {
    a1: { name: 'NIGHT BLADES', cd: 6, windup: 0.4, recover: 0.22, anim: 'kick', tint: T, do: [{ kind: 'projectile', count: 4, spread: 13, speed: 25, damage: 7.2, radius: 0.55, life: 1.5, homing: 0.35, knockback: 4, up: 1.5, stun: 0.25, pierce: 1, slow: 1, elem: 'shadow', shape: 'crescent', size: 1.2 }], note: 'Four crescents that look for the enemy and make him slow.', status: 'ported' },
    a2: { name: 'DEVOUR', cd: 9, windup: 0.34, recover: 0.28, anim: 'spin_kick', tint: T, do: [{ kind: 'dash', speed: 24, time: 0.28, damage: 14, radius: 1.1, knockback: 1, up: 3, stun: 0.55 }, { kind: 'blast', radius: 3.4, damage: 16, knockback: 10, up: 8, stun: 0.5, elem: 'shadow' }], note: 'She passes through him as a shadow, and it closes behind her.', status: 'ported' },
    a3: { name: 'TWIN SHADOW', cd: 12, windup: 0.35, recover: 0.2, anim: 'spin_kick', tint: T, do: [{ kind: 'summon', count: 1, hpFrac: 0.3, life: 8, damage: 0.55 }], note: 'Her shadow stands up and fights for 8 s.', status: 'ported' },
    a4: { name: 'SOUL CHAIN', cd: 8, windup: 0.36, recover: 0.28, anim: 'kick', tint: T, do: [{ kind: 'stretch', range: 20, pull: 'foe', damage: 8, knockback: 0 }, { kind: 'blast', at: 'foe', range: 20, radius: 3.8, damage: 21, knockback: 12, up: 9, stun: 0.55, elem: 'shadow', wait: 0.45 }], note: 'A chain takes the enemy and pulls him in, and the dark bursts.', status: 'ported' },
    q: { name: 'ABYSS DRAGON', cd: 30, windup: 0.9, recover: 0.4, anim: 'spin_kick', guarded: true, tint: T, do: [{ kind: 'dragon', elem: 'shadow', speed: 17.5, life: 5, radius: 1.6, damage: 4.4, tail: 1.8, knockback: 4, up: 3, stun: 0.3, explode: 6.5, boom: 14, slow: 1 }], note: 'A dragon out of the dark. You hit: it bites. You block: it curls around you. It ends in a black sun.', status: 'ported' },
    e: { name: 'GRASP', cd: 6.5, windup: 0.42, recover: 0.25, anim: 'kick', tint: T, do: [{ kind: 'blast', at: 'foe', range: 14, radius: 3.2, damage: 4, pulses: 3, every: 0.2, pull: 9, stun: 0.45, elem: 'shadow', fall: false }, { kind: 'blast', at: 'foe', range: 14, radius: 3.4, wait: 0.5, damage: 10, knockback: 3, up: 11, stun: 0.6, elem: 'shadow' }], note: 'Hands come out of the ground, hold the enemy and throw him up.', status: 'ported' },
    f: { name: 'SINGULARITY', cd: 8.5, windup: 0.55, recover: 0.3, anim: 'kick', tint: T, do: [{ kind: 'blast', grow: { time: 1.1, size: 1.9 }, at: 'aim', range: 9, radius: 3.6, damage: 2.3, pulses: 8, every: 0.28, pull: 10, up: 1, stun: 0.3, elem: 'shadow', knockback: 1 }], note: 'A black hole at the aim point. It pulls everything in. Hold to make it bigger.', status: 'ported' },
    ult: [{ name: 'TOTAL ECLIPSE', cd: 16.65, windup: 1.2, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: T, do: [{ kind: 'blast', at: 'self', radius: 10, damage: 5, dpf: 1.2, pulses: 7, every: 0.24, pull: 9, stun: 0.35, elem: 'shadow', fall: false }, { kind: 'blast', at: 'self', radius: 10.5, damage: 26, knockback: 18, up: 9, stun: 0.7, elem: 'shadow', crater: 1 }], note: 'The sun goes out. Everything falls towards her, and then away from her.', status: 'ported' }, ...UMBRA_FORMS.ult],
    forms: UMBRA_FORMS.forms,
    evo: UMBRA_FORMS.evo,
  },
  look: {
    build: 'slim',
    skin: 0xe6cfd0, hair: 0x2c1f4a, hairTip: 0xd8437e, top: 0x221a36, top2: 0xd9b25a, pants: 0x1c1730, shoes: 0x1a1528, wrap: 0x4a3478, sash: 0x4a3478, glow: 0xc07aff,
    eyes: { iris: 0xb03fd0, brow: 0x1c1430, angry: 0.4, mark: { color: 0xffd98a, side: 1 } },
    coat: { c: 0x221a36, len: 0.45, flare: 0.08, open: 0.5, trim: 'top2' },
    boots: { h: 0.24 },
    hairLocks: [
      [0, 1.9, 0.36, 0.06, 0.4], [0.5, 1.9, 0.34, 0.058, 0.4], [-0.5, 1.9, 0.34, 0.058, 0.4], [1.0, 1.85, 0.3, 0.054, 0.4], [-1.0, 1.85, 0.3, 0.054, 0.4], [1.6, 1.8, 0.22, 0.045, 0.3], [-1.6, 1.8, 0.22, 0.045, 0.3],
      [3.14, 1.2, 0.08, 0.044, 0.2], [2.7, 1.2, 0.08, 0.042, 0.2], [-2.7, 1.2, 0.08, 0.042, 0.2],
    ],
    parts: [{ k: 'cyl', bone: 'pelvis', rt: 0.14, rb: 0.15, h: 0.06, at: [0, 0.08, 0], c: 'top2' }],
  },
}
