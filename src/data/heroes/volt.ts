// VOLT: lightning, tempo (Claude's design, Bhagath asked for more elemental fighters on 25 Dec 2026). Blond hair like a discharge,
// a short racing jacket, goggles on the forehead, coils on the arms. Many fast blows and short steps; every third one bites.
import type { HeroDef } from './types'
import { VOLT_FORMS } from './awaken'
import { airString, hit, mv, paced, type MoveSet } from './moves'

const next = (at: number, to: number): { cancels: { from: number; to: number; into: ('light' | 'launcher' | 'heavy')[]; onHit: boolean }[] } => ({ cancels: [{ from: at, to, into: ['light', 'launcher', 'heavy'], onHit: false }] })
const BASE: MoveSet = {
  light: [
    mv('light', { name: 'SPARK JAB', style: 'jab', dur: 0.32, lunge: 2.8, chain: 0.38, ...next(0.13, 0.32), hits: [hit({ t0: 0.07, t1: 0.14, from: [0.2, 1.35, 0.7], to: [0.05, 1.35, 1.8], r: 0.36, damage: 6, kb: 3, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'SPARK CROSS', style: 'jab', dur: 0.32, lunge: 2.8, chain: 0.38, ...next(0.13, 0.32), hits: [hit({ t0: 0.07, t1: 0.14, from: [-0.2, 1.35, 0.7], to: [-0.05, 1.35, 1.85], r: 0.36, damage: 6, kb: 3, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'SHORT CIRCUIT', style: 'kickFront', dur: 0.34, lunge: 3, chain: 0.38, ...next(0.15, 0.34), hits: [hit({ t0: 0.08, t1: 0.16, from: [0.1, 0.8, 0.5], to: [0, 1.25, 1.4], base: [0.1, 0.9, 0], r: 0.44, damage: 7, kb: 3, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'STATIC HOOK', style: 'hook', dur: 0.32, lunge: 2.8, chain: 0.38, ...next(0.13, 0.32), hits: [hit({ t0: 0.07, t1: 0.15, from: [0.8, 1.35, 0.6], to: [-0.3, 1.35, 1.6], r: 0.38, damage: 6, kb: 3.5, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'LIVE WIRE KICK', style: 'kickRound', dur: 0.36, lunge: 3, chain: 0.38, ...next(0.16, 0.36), hits: [hit({ t0: 0.09, t1: 0.18, from: [1.0, 1.1, 0.4], to: [-0.8, 1.2, 1.7], base: [0.2, 0.9, 0], r: 0.42, damage: 4, kb: 4, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'RISING AMP', style: 'uppercut', dur: 0.36, lunge: 2.8, chain: 0.38, ...next(0.15, 0.36), hits: [hit({ t0: 0.085, t1: 0.165, from: [0.1, 0.9, 0.7], to: [0.05, 1.75, 1.6], r: 0.4, damage: 3, kb: 3.5, up: 1.5, limb: 'rh' })] }),
    mv('light', { name: 'OVERCHARGE', style: 'jab', dur: 0.5, lunge: 4, hits: [hit({ t0: 0.14, t1: 0.26, from: [-0.3, 1.3, 0.6], to: [0, 1.3, 2.1], r: 0.52, damage: 10, kb: 11, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'rh' })] }),
  ],
  heavy: mv('heavy', { name: 'THUNDERCLAP', style: 'hook', dur: 0.72, lunge: 4, move: 0.15, hits: [hit({ t0: 0.28, t1: 0.42, from: [0.5, 1.4, 0.6], to: [0, 1.3, 2.2], r: 0.58, damage: 16, kb: 14, up: 3.5, stop: 0.1, stun: 0.55, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'ARC FIST', style: 'jab', dur: 0.31, grav: 0.3, hits: [hit({ t0: 0.07, t1: 0.16, from: [0.3, 1.3, 0.7], to: [0, 1.25, 1.8], r: 0.4, damage: 6, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.14, to: 0.31, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'BOLT TACKLE', style: 'dive', dur: 0.5, lunge: 12, lungeT: 0.15, hits: [hit({ t0: 0.06, t1: 0.19, from: [0.2, 1.0, 0.8], to: [0, 1.1, 1.9], base: [0.2, 0.9, 0], r: 0.45, damage: 9, kb: 9, up: 2.5, stop: 0.07, limb: 'rf' })] }),
  launcher: mv('launcher', { name: 'GROUND FAULT', style: 'uppercut', dur: 0.5, lunge: 2, hits: [hit({ t0: 0.11, t1: 0.21, from: [0.2, 0.4, 0.9], to: [0, 2.4, 1.1], base: [0.2, 0.9, 0], r: 0.42, damage: 8, kb: 2, up: 16, stop: 0.07, stun: 0.9, limb: 'rh' })], cancels: [{ from: 0.21, to: 0.42, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'STRIKE DOWN', style: 'kickAxe', dur: 0.54, grav: 0.3, hits: [hit({ t0: 0.13, t1: 0.26, from: [0, 2.0, 0.6], to: [0, 0.3, 1.4], base: [0.2, 0.9, 0], r: 0.5, damage: 10, kb: 5, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'KICKBACK', style: 'jab', dur: 0.6, armor: 0.25, hits: [hit({ t0: 0.13, t1: 0.25, from: [0.4, 1.3, 0.6], to: [0, 1.3, 2.0], r: 0.65, damage: 12, kb: 12, up: 3, stop: 0.1, stun: 0.55, heavy: true, limb: 'rh' })] }),
}
const MOVES: MoveSet = paced({ ...BASE, air: airString(BASE.airLight, [{ name: 'ARC FIST', style: 'jab', limb: 'lh' }, { name: 'SKY KNEE', style: 'kickFront', limb: 'rf' }, { name: 'SPIN CIRCUIT', style: 'kickRound', limb: 'lf', low: true }, { name: 'DROP CURRENT', style: 'kickAxe', limb: 'rf', low: true }]) }, 1)

const T = { main: 0xf0b41a, accent: 0xfff3a0 }
export const volt: HeroDef = {
  id: 'volt',
  name: 'VOLT',
  anime: 'original',
  shift: { kind: 'blink', name: 'FLASH STEP', cooldown: 1.6 },
  status: 'ported',
  stats: { hp: 204, attack_speed: 1.25, damage: 4.65, reach: 1.05, knockback: 1.1, poise: 0 },
  moves: MOVES,
  movement: { base: { run_speed: 9.0, sprint_speed: 12.4, air_control: 0.95, double_jump_vel: 9.6 } },
  kit: {
    a1: { name: 'BALL LIGHTNING', cd: 6, windup: 0.34, recover: 0.2, anim: 'kick', tint: T, do: [{ kind: 'projectile', count: 3, delay: 0.09, speed: 34, damage: 9.5, radius: 0.5, life: 1.5, homing: 0.28, knockback: 5, up: 1.5, stun: 0.35, explode: 1.6, elem: 'lightning', shape: 'orb', size: 1.2 }], note: 'Three charged balls that bend towards the enemy.', status: 'ported' },
    a2: { name: 'CHAIN RUSH', cd: 8, windup: 0.26, recover: 0.25, anim: 'spin_kick', tint: T, do: [{ kind: 'dash', speed: 32, time: 0.24, damage: 26, radius: 1.0, knockback: 6, up: 7, stun: 0.5, arcs: 2, arcRange: 7 }], note: 'Runs straight through the enemy as a bolt. It jumps to the ones near him.', status: 'ported' },
    a3: { name: 'FLASH STEPS', cd: 8, windup: 0.22, recover: 0.22, anim: 'spin_kick', tint: T, do: [{ kind: 'blink', range: 16 }, { kind: 'strikes', hits: [{ t: 0.05, damage: 9, reach: 1.2, radius: 1.8, knockback: 1, up: 2, stun: 0.45 }] }, { kind: 'blink', range: 16 }, { kind: 'strikes', hits: [{ t: 0.05, damage: 9, reach: 1.2, radius: 1.8, knockback: 1, up: 2, stun: 0.45 }] }, { kind: 'blink', range: 16 }, { kind: 'strikes', hits: [{ t: 0.05, damage: 13, reach: 1.2, radius: 2.2, knockback: 13, up: 7, stun: 0.5 }] }], note: 'Three steps of light, and a blow at the end of each one.', status: 'ported' },
    a4: { name: 'THUNDER SPEAR', cd: 8, windup: 0.5, recover: 0.25, anim: 'kick', tint: T, do: [{ kind: 'projectile', speed: 54, damage: 27, radius: 0.8, life: 1.2, homing: 0.2, knockback: 9, up: 5, stun: 0.8, explode: 3, elem: 'lightning', shape: 'spear', size: 1.6, crater: 0.4 }], note: 'A spear of lightning, faster than anything else that flies here.', status: 'ported' },
    q: { name: 'THUNDER DRAGON', cd: 30, windup: 0.9, recover: 0.4, anim: 'spin_kick', guarded: true, tint: T, do: [{ kind: 'dragon', elem: 'lightning', speed: 21, life: 4.5, radius: 1.4, damage: 4, tail: 1.6, knockback: 4, up: 4, stun: 0.35, explode: 6, boom: 13 }], note: 'A dragon of lightning. You hit: it bites. You block: it curls around you. It ends in a thunderclap.', status: 'ported' },
    e: { name: 'THUNDER CALL', cd: 6, windup: 0.5, recover: 0.25, anim: 'kick', tint: T, do: [{ kind: 'blast', at: 'foe', range: 17, radius: 3, damage: 21, knockback: 5, up: 9, stun: 0.6, elem: 'lightning', shape: 'column', crater: 0.4 }], note: 'He points, and the sky answers: a bolt falls on the enemy.', status: 'ported' },
    f: { name: 'TESLA FIELD', cd: 8, windup: 0.45, recover: 0.3, anim: 'kick', tint: T, do: [{ kind: 'blast', grow: { time: 1.1, size: 1.8 }, at: 'aim', range: 9, radius: 3.2, damage: 2.6, pulses: 8, every: 0.25, pull: 3, stun: 0.35, elem: 'lightning', knockback: 1.5 }], note: 'A field of arcs at the aim point. Who stands in it can hardly move. Hold to make it bigger.', status: 'ported' },
    ult: [{ name: 'HEAVEN FALL', cd: 16.65, windup: 1.1, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: T, do: [{ kind: 'blast', at: 'foe', range: 20, radius: 6, damage: 7, pulses: 4, every: 0.16, stun: 0.4, elem: 'lightning', fall: false }, { kind: 'blast', at: 'foe', range: 20, radius: 7.5, damage: 38, knockback: 15, up: 10, stun: 0.8, elem: 'lightning', crater: 1.3 }], note: 'Four bolts, and then the whole storm in one.', status: 'ported' }, ...VOLT_FORMS.ult],
    forms: VOLT_FORMS.forms,
    evo: VOLT_FORMS.evo,
  },
  look: {
    build: 'slim',
    skin: 0xd9a07a, hair: 0xe7a512, hairTip: 0xfff3b0, top: 0x1f2233, top2: 0xf2b51e, pants: 0x2b3046, shoes: 0x23273c, wrap: 0x9fe6ff, sash: 0xd99a14, glow: 0x8fe0ff,
    eyes: { iris: 0x2f7fe0, brow: 0x5a3a08, angry: 0.75, mark: { color: 0x9fe6ff, side: 1 } },
    jacket: { c: 0x1f2233, sleeve: 0.5, hem: 0.0, open: 0.09, trim: 'top2' },
    boots: { h: 0.2 },
    hairLocks: [
      [0, 0.35, 0.16, 0.055, 0.35], [0.9, 0.5, 0.15, 0.052, 0.35], [-0.9, 0.5, 0.15, 0.052, 0.35], [1.9, 0.5, 0.13, 0.05, 0.35], [-1.9, 0.5, 0.13, 0.05, 0.35],
      [0.4, 0.1, 0.18, 0.055, 0.4], [0, 1.05, 0.14, 0.05, 0.3], [0.8, 1.1, 0.12, 0.048, 0.3], [-0.8, 1.1, 0.12, 0.048, 0.3], [3.14, 0.9, 0.08, 0.042, 0.2], [2.7, 1.0, 0.07, 0.04, 0.2], [-2.7, 1.0, 0.07, 0.04, 0.2],
    ],
    parts: [{ k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.155, h: 0.06, at: [0, 0.08, 0], c: 'sash' }],
  },
}
