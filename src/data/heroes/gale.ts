// GALE: air, speed (references/heroes/gale). Messy lavender-silver hair, open hooded vest, baggy trousers.
import type { HeroDef } from './types'
import { GALE_FORMS } from './awaken'
import { airString, hit, mv, paced, type MoveSet } from './moves'

// Air style: wind palms and spin kicks. Five fast, light steps and a strong wind finisher.
const GALE_BASE: MoveSet = {
  light: [
    mv('light', { name: 'WIND PALM', style: 'palm', dur: 0.34, lunge: 2.8, chain: 0.38, cancels: [{ from: 0.14, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.08, t1: 0.15, from: [0.2, 1.3, 0.8], to: [0.1, 1.3, 1.85], r: 0.38, damage: 6, kb: 3.5, up: 1, limb: 'rh' })] }),
    mv('light', { name: 'GUST PALM', style: 'palm', dur: 0.33, lunge: 2.8, chain: 0.38, cancels: [{ from: 0.135, to: 0.33, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.075, t1: 0.145, from: [-0.2, 1.25, 0.8], to: [-0.1, 1.3, 1.9], r: 0.38, damage: 6, kb: 3.5, up: 1, limb: 'lh' })] }),
    mv('light', { name: 'BREEZE SPIN KICK', style: 'kickRound', dur: 0.36, lunge: 3, chain: 0.38, cancels: [{ from: 0.16, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.19, from: [1.0, 1.1, 0.4], to: [-0.8, 1.15, 1.7], base: [0.2, 0.9, 0], r: 0.42, damage: 7, kb: 4.5, up: 1.5, limb: 'rf' })] }),
    mv('light', { name: 'ZEPHYR PALM', style: 'palm', dur: 0.34, lunge: 2.8, chain: 0.38, cancels: [{ from: 0.14, to: 0.34, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.08, t1: 0.15, from: [0.0, 1.5, 0.8], to: [0.05, 1.4, 1.9], r: 0.38, damage: 6, kb: 4, up: 1.5, limb: 'rh' })] }),
    mv('light', { name: 'BACK DRAFT KICK', style: 'kickRound', dur: 0.36, lunge: 3, chain: 0.38, cancels: [{ from: 0.16, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.09, t1: 0.19, from: [-1.0, 1.1, 0.4], to: [0.8, 1.15, 1.7], base: [-0.2, 0.9, 0], r: 0.42, damage: 3, kb: 4, up: 1.5, limb: 'lf' })] }),
    mv('light', { name: 'CRANE RISE', style: 'uppercut', dur: 0.36, lunge: 2.8, chain: 0.38, cancels: [{ from: 0.15, to: 0.36, into: ['light', 'launcher', 'heavy'], onHit: false }], hits: [hit({ t0: 0.085, t1: 0.165, from: [0.1, 0.9, 0.8], to: [0.05, 1.7, 1.8], r: 0.4, damage: 3, kb: 3.5, up: 1.5, limb: 'rh' })] }),
    mv('light', { name: 'CYCLONE KICK', style: 'spin', dur: 0.5, lunge: 3.2, hits: [hit({ t0: 0.16, t1: 0.3, from: [1.6, 1.1, 0.6], to: [-1.6, 1.1, 0.9], base: [0, 1.0, 0], r: 0.5, damage: 10, kb: 11, up: 4, stop: 0.09, stun: 0.45, heavy: true, limb: 'lf' })] }),
  ],
  heavy: mv('heavy', { name: 'HURRICANE PALM', style: 'kiBlast', dur: 0.75, lunge: 3, move: 0.15, hits: [hit({ t0: 0.3, t1: 0.44, from: [0.3, 1.3, 0.9], to: [0, 1.3, 2.3], r: 0.6, damage: 16, kb: 14, up: 3.5, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
  airLight: mv('airLight', { name: 'AIR PALM', style: 'palm', dur: 0.32, grav: 0.3, hits: [hit({ t0: 0.08, t1: 0.17, from: [0.3, 1.3, 0.8], to: [0, 1.25, 1.85], r: 0.4, damage: 6, kb: 4, up: 2, limb: 'rh' })], cancels: [{ from: 0.15, to: 0.32, into: ['airLight', 'slam'] }] }),
  dashAtk: mv('dashAtk', { name: 'SLIPSTREAM KICK', style: 'dive', dur: 0.52, lunge: 11, lungeT: 0.15, hits: [hit({ t0: 0.07, t1: 0.2, from: [0.2, 1.0, 0.8], to: [0, 1.1, 1.9], base: [0.2, 0.9, 0], r: 0.45, damage: 9, kb: 9, up: 2.5, stop: 0.07, limb: 'rf' })] }),
  launcher: mv('launcher', { name: 'UPDRAFT KICK', style: 'uppercut', dur: 0.52, lunge: 2, hits: [hit({ t0: 0.12, t1: 0.22, from: [0.1, 0.3, 1.0], to: [0, 2.5, 1.2], base: [0.2, 0.9, 0], r: 0.42, damage: 8, kb: 2, up: 16, stop: 0.07, stun: 0.9, limb: 'lf' })], cancels: [{ from: 0.22, to: 0.42, into: ['airLight'] }] }),
  slam: mv('slam', { name: 'DOWNBURST', style: 'stomp', dur: 0.55, grav: 0.3, hits: [hit({ t0: 0.13, t1: 0.26, from: [0, 2.0, 0.6], to: [0, 0.3, 1.4], base: [0.2, 0.9, 0], r: 0.5, damage: 10, kb: 5, up: 0, down: true, stop: 0.09, stun: 0.5, heavy: true, limb: 'rf' })] }),
  counter: mv('counter', { name: 'WIND SHELL BLAST', style: 'kiBlast', dur: 0.62, armor: 0.25, hits: [hit({ t0: 0.14, t1: 0.26, from: [0.5, 1.3, 0.7], to: [0, 1.3, 2.1], r: 0.7, damage: 12, kb: 12, up: 3, stop: 0.1, stun: 0.5, heavy: true, limb: 'rh' })] }),
}
const GALE_MOVES: MoveSet = paced({ ...GALE_BASE, air: airString(GALE_BASE.airLight, [{ name: 'AIR PALM', style: 'palm', limb: 'lh' }, { name: 'RISING CRANE', style: 'uppercut', limb: 'rh' }, { name: 'GUST WHEEL', style: 'kickRound', limb: 'lf', low: true }, { name: 'CYCLONE HEEL', style: 'spin', limb: 'rf', low: true }]) }, 1)

export const gale: HeroDef = {
  id: 'gale',
  name: 'GALE',
  anime: 'original',
  shift: { kind: 'element', element: 'air' },
  status: 'ported',
  stats: { hp: 212, attack_speed: 1.2, damage: 6.4, reach: 1.1, knockback: 1.4, poise: 0 },
  moves: GALE_MOVES,
  movement: { base: { run_speed: 9.0, sprint_speed: 12.2, air_control: 1.0, double_jump_vel: 10.0 } },
  kit: {
    a1: { name: 'WIND BLADES', cd: 6, windup: 0.5, recover: 0.2, anim: 'kick', tint: { main: 0xbfeef8, accent: 0xffffff }, do: [{ kind: 'projectile', count: 3, spread: 16, speed: 26, damage: 9.5, radius: 0.6, life: 1.1, knockback: 5, up: 2, stun: 0.2, pierce: 3, elem: 'air', shape: 'windblade', size: 1.3 }], note: 'Three wind blades cut through everyone in front.', status: 'ported' },
    a2: { name: 'SKY PIERCER', cd: 9, windup: 0.28, recover: 0.25, anim: 'spin_kick', tint: { main: 0x9fe0f0, accent: 0xffffff }, do: [{ kind: 'dash', speed: 24, time: 0.26, damage: 25, radius: 0.9, knockback: 3, up: 12, stun: 0.5 }], note: 'Fly forward as a drill of wind and throw the enemy up.', status: 'ported' },
    a3: { name: 'HUNDRED CUTS', cd: 8, windup: 0.28, recover: 0.25, anim: 'spin_kick', tint: { main: 0xbfeef8, accent: 0xffffff }, do: [{ kind: 'blink', range: 15 }, { kind: 'flurry', range: 2.8, time: 0.62, every: 0.08, damage: 3, last: 3.4, knockback: 0.6, lastKnockback: 14, stun: 0.25, step: 3 }], note: 'He is behind the enemy at once, and the wind cuts from all sides.', status: 'ported' },
    a4: { name: 'SKY DROP', cd: 9, windup: 0.34, recover: 0.3, anim: 'spin_kick', tint: { main: 0x9fe0f0, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 15, radius: 3, damage: 6, knockback: 0.5, up: 17, stun: 1, elem: 'air' }, { kind: 'dash', speed: 11, time: 0.4, lift: 15, damage: 0, radius: 0 }, { kind: 'blast', radius: 4.4, damage: 22, knockback: 12, up: 4, stun: 0.5, elem: 'air', crater: 0.4, onLand: true }], note: 'The wind throws the enemy into the sky. Gale is already above him.', status: 'ported' },
    q: { name: 'STORM DRAGON', cd: 30, windup: 0.9, recover: 0.4, anim: 'spin_kick', guarded: true, tint: { main: 0xa8e6f4, accent: 0xffffff }, do: [{ kind: 'dragon', elem: 'air', speed: 19, life: 4.5, radius: 1.5, damage: 3.4, tail: 1.3, knockback: 4, up: 6, stun: 0.25, explode: 6, boom: 8 }], note: 'A dragon circles you. You hit: it bites. You block: it curls around you. You cast: it breathes storm wind. It ends in a dive.', status: 'ported' },
    e: { name: 'AIR CANNON', cd: 5, charges: 2, windup: 0.26, recover: 0.2, anim: 'kick', tint: { main: 0xbfe3ee, accent: 0xffffff }, do: [{ kind: 'projectile', speed: 38, damage: 16, radius: 0.9, life: 1, homing: 0.3, knockback: 20, up: 5, stun: 0.4, explode: 2.6, elem: 'air', shape: 'orb', size: 1.7 }], note: 'A ball of pressed air. It throws the enemy across the island. Two shots.', status: 'ported' },
    f: { name: 'TORNADO', cd: 8, windup: 0.58, recover: 0.3, anim: 'kick', tint: { main: 0x9fd6e6, accent: 0xffffff }, do: [{ kind: 'blast', grow: { time: 1.1, size: 1.9 }, at: 'aim', range: 9, radius: 3.5, damage: 2.3, pulses: 8, every: 0.3, pull: 5, up: 5, stun: 0.3, elem: 'air', knockback: 2 }], note: 'A tornado at the aim point. It pulls and lifts. Hold to make it bigger.', status: 'approximated' },
    ult: [{ name: 'TORNADO FIELD', cd: 16.65, windup: 1.2, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, tint: { main: 0xd8f1ff, accent: 0x7fc0d8 }, do: [{ kind: 'blast', at: 'self', radius: 10, damage: 5, dpf: 1.5, pulses: 10, every: 0.3, pull: 8, up: 6, stun: 0.3, elem: 'air', knockback: 2 }], note: 'A field of wind around you for 3 s.', status: 'approximated' }, ...GALE_FORMS.ult],
    forms: GALE_FORMS.forms,
    evo: GALE_FORMS.evo,
  },
  look: {
    build: 'slim',
    // references/heroes/gale: lavender-silver messy hair; open sleeveless hooded cream vest with sky-blue trim that
    // flares to the knees, over a navy top; wide navy sash with long tails; very baggy grey trousers wrapped at the
    // shins; navy fingerless gloves; wrapped forearms; wind mark on the right cheek
    skin: 0xf2c9a8, hair: 0xc9c3dd, hairTip: 0xe6e2f2, top: 0x26355f, top2: 0x4f86c6, pants: 0xa3a1ab, shoes: 0x23283c, wrap: 0xeef0f2, sash: 0x26355f, glow: 0x7fe0ff,
    eyes: { iris: 0x3d5f9e, brow: 0x9b98ad, angry: 0.35, mark: { color: 0x5fd0ff, side: 1 } },
    pantsBaggy: 1.2, // user: the legs looked too thick at 1.7
    // the vest: no sleeves, open at the front, sky-blue trim; its skirt (coat) flares to the knees and is open at the front
    jacket: { c: 0xeceae4, sleeve: 0, hem: 0.06, open: 0.09, trim: 'top2' },
    coat: { c: 0xeceae4, len: 0.42, flare: 0.07, open: 0.6, trim: 'top2' },
    boots: { h: 0.12, wraps: true },
    // messy, full, rounded (references/heroes/gale): many short spikes of different lengths out and up all round,
    // a spiky fringe that stops at the hairline, locks over the ears, short spikes at the nape. No ponytail.
    // [yaw (0 = back, pi = front), pitch (0 = up, + tilts out and down), length, radius, tip fraction]
    hairLocks: [
      // crown: up and a little out, uneven
      [0, 0.35, 0.095, 0.05, 0.3], [0.9, 0.45, 0.105, 0.05, 0.3], [-0.9, 0.5, 0.09, 0.05, 0.3], [1.9, 0.5, 0.1, 0.05, 0.3], [-1.9, 0.45, 0.1, 0.05, 0.3],
      [2.8, 0.4, 0.085, 0.048, 0.3], [-2.8, 0.5, 0.09, 0.048, 0.3], [0.4, 0.15, 0.08, 0.05, 0.3],
      // middle ring: out to the sides, tips falling a little
      [0, 1.05, 0.11, 0.05, 0.3], [0.7, 1.15, 0.1, 0.048, 0.3], [-0.7, 1.1, 0.105, 0.048, 0.3], [1.4, 1.2, 0.095, 0.047, 0.3], [-1.4, 1.25, 0.1, 0.047, 0.3],
      [2.1, 1.1, 0.09, 0.045, 0.3], [-2.1, 1.15, 0.085, 0.045, 0.3], [1.05, 0.8, 0.09, 0.046, 0.3], [-1.05, 0.85, 0.095, 0.046, 0.3],
      // nape: short spikes down and back
      [0, 1.8, 0.085, 0.046, 0.25], [0.55, 1.75, 0.08, 0.044, 0.25], [-0.55, 1.8, 0.08, 0.044, 0.25], [0.3, 2.15, 0.06, 0.04, 0.25], [-0.3, 2.1, 0.06, 0.04, 0.25],
      // over the tops of the ears
      [1.55, 1.7, 0.07, 0.042, 0.25], [-1.55, 1.75, 0.07, 0.042, 0.25],
      // fringe: short spiky locks up and forward over the forehead (the hairline fit stops them above the brows)
      // (pitch near 1.5 points flat forward and the hairline fit pressed those into a visor: these rise, then fall)
      [3.14, 0.95, 0.07, 0.042, 0.2], [2.8, 1.0, 0.065, 0.04, 0.2], [-2.8, 1.05, 0.065, 0.04, 0.2], [2.45, 1.1, 0.06, 0.038, 0.2], [-2.45, 1.1, 0.06, 0.038, 0.2],
    ],
    parts: [
      { k: 'blob', bone: 'spine_02', r: 0.14, sx: 1.15, sy: 1.15, sz: 0.85, at: [0, 0.07, 0], c: 'top' },
      // hood down on the back of the vest, with a sky-blue lining rim
      { k: 'blob', bone: 'neck_01', r: 0.11, sx: 1.35, sy: 0.62, sz: 1.0, at: [0, -0.01, 0.085], c: 0xeceae4 },
      { k: 'torus', bone: 'neck_01', r: 0.085, tube: 0.014, seg: 14, at: [0, 0.01, 0.03], rot: [Math.PI / 2 + 0.35, 0, 0], c: 'top2', outline: 0.004 },
      // wide navy sash; two long tails at the front, in the opening of the vest skirt (a tail at the hip or the back
      // hung under the skirt and poked through it)
      { k: 'cyl', bone: 'pelvis', rt: 0.15, rb: 0.16, h: 0.09, at: [0, 0.08, 0], c: 'sash' },
      { k: 'tail', bone: 'pelvis', at: [0.01, 0.05, -0.15], w: 0.09, len: 0.5, rot: [0.05, 0, 0.03], c: 'sash', stiff: 12, segs: 4, curl: 0.08, collide: true },
      { k: 'tail', bone: 'pelvis', at: [0.05, 0.05, -0.145], w: 0.07, len: 0.42, rot: [0.05, 0, 0.06], c: 'top2', stiff: 12, segs: 4, curl: 0.08, collide: true },
      // wrapped forearms and navy fingerless gloves
      { k: 'cyl', bone: 'lowerarm_{s}', rt: 0.046, rb: 0.04, h: 0.14, seg: 8, at: [0.13, 0, 0], rot: [0, 0, Math.PI / 2], c: 'wrap', outline: 0.005 },
      { k: 'blob', bone: 'hand_{s}', r: 0.048, detail: 0, sx: 1.15, sy: 0.95, sz: 1.05, at: [0.045, 0, 0], c: 0x22263a },
    ],
  },
}
