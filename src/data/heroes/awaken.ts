// The power-up forms of the four Elementalists: stats, the super of each form (key R),
// and the skills that change with the form. How a form looks: src/render/char/form-look.ts.
// Level 1 changes the glow, 2 adds armour, 3 adds wings or a crown, 4 is the full power.
import type { Ability, Form } from './types'

type Awaken = { forms: Form[]; ult: Ability[]; evo: { slot: number; from: number; ability: Ability }[] }
const R = { cd: 16.65, recover: 0.4, anim: 'spin_kick', guarded: true, minForm: 1, status: 'ported' } as const

export const EMBER_FORMS: Awaken = {
  forms: [
    { name: 'KINDLED', speed: 1.08, damage: 1.18, tint: { main: 0xff8a2a, accent: 0xffd35a }, note: 'The hair burns.' },
    { name: 'WILDFIRE', speed: 1.14, damage: 1.34, regen: 1, tint: { main: 0xff5a14, accent: 0xffc23a }, note: 'Fire armour on arms and legs.' },
    { name: 'PHOENIX', speed: 1.2, damage: 1.48, regen: 1.8, fly: true, tint: { main: 0xff7a1f, accent: 0xfff0a0 }, note: 'Wings of fire. Jump again in the air to fly.' },
    { name: 'SUN EMPEROR', speed: 1.28, damage: 1.62, regen: 2.6, fly: true, reduce: 0.1, scale: 1.08, tint: { main: 0xffc23a, accent: 0xffffff }, note: 'White fire and a sun crown.' },
  ],
  ult: [
    { ...R, name: 'PHOENIX DIVE', windup: 0.65, tint: { main: 0xff7a1f, accent: 0xfff0a0 }, do: [{ kind: 'dash', speed: 9, time: 0.6, lift: 16, damage: 0, radius: 0, invuln: true }, { kind: 'blast', radius: 10, damage: 62, knockback: 16, up: 8, stun: 0.7, burn: 3, elem: 'fire', crater: 1.3, onLand: true }], note: 'Rise as a phoenix and crash down.' },
    { ...R, name: 'SOLAR FLARE', windup: 0.7, tint: { main: 0xffb02e, accent: 0xffffff }, do: [{ kind: 'beam', range: 45, width: 1.4, widthMax: 2.6, damage: 60, damageMax: 90, charge: 1, time: 1.3, every: 0.13, knockback: 4, knockbackMax: 16, stun: 0.3 }], note: 'A beam of sunlight. Hold to charge.' },
    { ...R, name: 'SUPERNOVA', windup: 1.1, tint: { main: 0xffffff, accent: 0xffb02e }, do: [{ kind: 'blast', radius: 13, damage: 5, pulses: 6, every: 0.18, pull: 9, stun: 0.35, burn: 1, elem: 'fire', fall: false }, { kind: 'blast', radius: 16, damage: 60, knockback: 24, up: 11, stun: 0.9, burn: 5, elem: 'fire', crater: 2.2 }], note: 'A star is born and dies. Houses do not stay.' },
  ],
  evo: [
    { slot: 4, from: 2, ability: { name: 'PHOENIX FLOCK', cd: 7, windup: 0.18, recover: 0.25, anim: 'kick', tint: { main: 0xff7a1f, accent: 0xffe08a }, do: [{ kind: 'projectile', count: 9, spread: 11, speed: 25, damage: 7, radius: 0.6, life: 2.2, homing: 0.75, knockback: 3, up: 1.5, stun: 0.2, burn: 1, elem: 'fire', shape: 'firebird' }], note: 'Nine fire birds.', status: 'ported' } },
    { slot: 5, from: 3, ability: { name: 'SUN DIVE', cd: 9, windup: 0.12, recover: 0.35, anim: 'spin_kick', tint: { main: 0xffb02e, accent: 0xffffff }, do: [{ kind: 'dash', speed: 13, time: 0.45, lift: 13, damage: 0, radius: 0 }, { kind: 'blast', radius: 7.2, damage: 36, knockback: 13, up: 8, stun: 0.6, burn: 4, elem: 'fire', crater: 1, onLand: true }], note: 'A bigger comet.', status: 'ported' } },
    { slot: 6, from: 2, ability: { name: 'STAR FALL', cd: 9, windup: 0.4, recover: 0.25, anim: 'kick', tint: { main: 0xff6a1a, accent: 0xffe08a }, do: [{ kind: 'projectile', sky: true, count: 12, delay: 0.08, speed: 35, damage: 7, radius: 0.9, life: 2, homing: 0.6, knockback: 4, up: 3, stun: 0.35, explode: 3.4, burn: 2, crater: 0.4, elem: 'fire', shape: 'orb', size: 1.7 }], note: 'Twelve stars fall.', status: 'ported' } },
    { slot: 7, from: 3, ability: { name: 'SUN BREATH', cd: 8, windup: 0.3, recover: 0.25, anim: 'kick', tint: { main: 0xffb02e, accent: 0xffffff }, do: [{ kind: 'beam', range: 24, width: 2.1, damage: 50, time: 1.1, every: 0.1, knockback: 1, stun: 0.3, burn: 4 }], note: 'White fire, wider and longer.', status: 'ported' } },
  ],
}

export const TIDE_FORMS: Awaken = {
  forms: [
    { name: 'RISING TIDE', speed: 1.06, damage: 1.14, regen: 0.8, tint: { main: 0x3aa8f0, accent: 0xbfe9ff }, note: 'Water flows around her.' },
    { name: 'FROSTGUARD', speed: 1.1, damage: 1.26, reduce: 0.12, regen: 1.2, tint: { main: 0x8fd6ff, accent: 0xffffff }, note: 'Ice armour.' },
    { name: 'ICE EMPRESS', speed: 1.16, damage: 1.38, reduce: 0.15, regen: 1.8, fly: true, tint: { main: 0xbfe9ff, accent: 0xffffff }, note: 'Ice crown and wings. Jump again in the air to fly.' },
    { name: 'LEVIATHAN', speed: 1.22, damage: 1.54, reduce: 0.2, regen: 2.6, fly: true, scale: 1.08, tint: { main: 0x2a8ae0, accent: 0xdff6ff }, note: 'The whole sea fights with her.' },
  ],
  ult: [
    { ...R, name: 'GLACIER', windup: 0.9, tint: { main: 0x9fe0ff, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 18, radius: 6.5, damage: 62, knockback: 6, up: 13, stun: 1, elem: 'water', crater: 0.6 }, { kind: 'object', what: 'frost-pool', at: 'foe', range: 18, size: 1.4, life: 8 }], note: 'A mountain of ice breaks out under the enemy.' },
    { ...R, name: 'DEEP FREEZE', windup: 1, tint: { main: 0xdff6ff, accent: 0xffffff }, do: [{ kind: 'object', what: 'frost-pool', at: 'self', size: 2.6, life: 9 }, { kind: 'blast', radius: 13, damage: 6, pulses: 5, every: 0.22, pull: 6, stun: 0.4, elem: 'water', fall: false }, { kind: 'blast', radius: 14, damage: 48, knockback: 18, up: 8, stun: 0.9, elem: 'water' }], note: 'Everything near freezes, then shatters.' },
    { ...R, name: 'SEA GODDESS', windup: 1.1, tint: { main: 0x2a8ae0, accent: 0xffffff }, do: [{ kind: 'dragon', elem: 'water', speed: 18, life: 6, radius: 1.8, damage: 7, tail: 3, knockback: 4, up: 3, stun: 0.35, explode: 7, boom: 22, slow: 2 }, { kind: 'projectile', count: 5, spread: 26, speed: 17, damage: 30, radius: 2.1, life: 2, knockback: 17, up: 8, stun: 0.5, pierce: 8, ground: true, elem: 'water', shape: 'wave', size: 2.1 }], note: 'A dragon and five giant waves.' },
  ],
  evo: [
    { slot: 4, from: 2, ability: { name: 'LANCE STORM', cd: 6, windup: 0.16, recover: 0.22, anim: 'kick', tint: { main: 0x9fe0ff, accent: 0xffffff }, do: [{ kind: 'projectile', count: 6, delay: 0.07, speed: 32, damage: 8, radius: 0.4, life: 1.5, knockback: 4, up: 1, stun: 0.3, slow: 1.6, pierce: 1, homing: 0.1, elem: 'water', shape: 'icelance' }], note: 'Six ice lances.', status: 'ported' } },
    { slot: 5, from: 3, ability: { name: 'TSUNAMI', cd: 9, windup: 0.3, recover: 0.3, anim: 'kick', tint: { main: 0x2a86d8, accent: 0xdff6ff }, do: [{ kind: 'projectile', count: 3, spread: 24, speed: 16, damage: 22, radius: 1.9, life: 1.7, knockback: 14, up: 7, stun: 0.45, pierce: 8, ground: true, elem: 'water', shape: 'wave', size: 1.9 }], note: 'Three tall waves.', status: 'ported' } },
    { slot: 6, from: 2, ability: { name: 'FIVE SPRINGS', cd: 8, windup: 0.35, recover: 0.25, anim: 'kick', tint: { main: 0x5ab8f0, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 18, radius: 3.2, damage: 8, knockback: 1, up: 8, stun: 0.5, elem: 'water', shape: 'column' }, { kind: 'blast', at: 'foe', range: 18, radius: 3.2, damage: 8, knockback: 1, up: 8, stun: 0.5, elem: 'water', shape: 'column', wait: 0.24 }, { kind: 'blast', at: 'foe', range: 18, radius: 3.2, damage: 8, knockback: 1, up: 8, stun: 0.5, elem: 'water', shape: 'column', wait: 0.24 }, { kind: 'blast', at: 'foe', range: 18, radius: 3.2, damage: 8, knockback: 1, up: 8, stun: 0.5, elem: 'water', shape: 'column', wait: 0.24 }, { kind: 'blast', at: 'foe', range: 18, radius: 4.4, damage: 15, knockback: 8, up: 14, stun: 0.5, elem: 'water', shape: 'column', wait: 0.28 }], note: 'Five springs, and the last one is a tower.', status: 'ported' } },
    { slot: 7, from: 3, ability: { name: 'ABYSS JET', cd: 8, windup: 0.3, recover: 0.25, anim: 'kick', tint: { main: 0x2a8ae0, accent: 0xffffff }, do: [{ kind: 'beam', range: 36, width: 1, damage: 46, time: 0.95, every: 0.08, knockback: 2, stun: 0.25 }], note: 'The pressure of the deepest sea.', status: 'ported' } },
  ],
}

export const GALE_FORMS: Awaken = {
  forms: [
    { name: 'TAILWIND', speed: 1.12, damage: 1.14, tint: { main: 0xbfeef8, accent: 0xffffff }, note: 'Wind lifts the coat.' },
    { name: 'STORMCALLER', speed: 1.2, damage: 1.26, dodge: 0.08, tint: { main: 0x8fb4ff, accent: 0xf0f4ff }, note: 'Lightning on the arms.' },
    { name: 'SKYWING', speed: 1.28, damage: 1.38, dodge: 0.12, fly: true, tint: { main: 0xa8e6f4, accent: 0xffffff }, note: 'Wings of wind. Jump again in the air to fly.' },
    { name: 'TEMPEST KING', speed: 1.36, damage: 1.52, dodge: 0.18, regen: 1.5, fly: true, scale: 1.05, tint: { main: 0x9a8cff, accent: 0xffffff }, note: 'The storm itself.' },
  ],
  ult: [
    { ...R, name: 'STORM SPEAR', windup: 0.8, tint: { main: 0x8fb4ff, accent: 0xffffff }, do: [{ kind: 'projectile', speed: 42, damage: 78, radius: 1, life: 1.8, knockback: 18, up: 6, stun: 0.7, explode: 6.5, elem: 'air', shape: 'spear', size: 2.4, crater: 0.8, homing: 0.1 }], note: 'One spear of lightning.' },
    { ...R, name: 'HEAVEN CUTTER', windup: 0.8, tint: { main: 0xa8e6f4, accent: 0xffffff }, do: [{ kind: 'projectile', count: 9, spread: 9, speed: 30, damage: 15, radius: 1, life: 1.6, knockback: 9, up: 5, stun: 0.35, pierce: 5, homing: 0.35, elem: 'air', shape: 'windblade', size: 2.2 }], note: 'Nine giant wind blades.' },
    { ...R, name: 'EYE OF THE STORM', windup: 1.1, tint: { main: 0x9a8cff, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 20, radius: 11, damage: 7, pulses: 12, every: 0.2, pull: 10, up: 6, stun: 0.35, elem: 'air', knockback: 2 }, { kind: 'blast', at: 'foe', range: 20, radius: 11, damage: 34, knockback: 22, up: 13, stun: 0.8, elem: 'air', crater: 1 }], note: 'A storm that takes everything into the sky.' },
  ],
  evo: [
    { slot: 4, from: 2, ability: { name: 'BLADE GALE', cd: 6, windup: 0.12, recover: 0.2, anim: 'kick', tint: { main: 0x8fb4ff, accent: 0xffffff }, do: [{ kind: 'projectile', count: 6, spread: 12, speed: 28, damage: 7.5, radius: 0.7, life: 1.2, knockback: 5, up: 2, stun: 0.2, pierce: 3, elem: 'air', shape: 'windblade', size: 1.6 }], note: 'Six wind blades.', status: 'ported' } },
    { slot: 5, from: 3, ability: { name: 'THUNDER PIERCER', cd: 9, windup: 0.08, recover: 0.25, anim: 'spin_kick', tint: { main: 0x9a8cff, accent: 0xffffff }, do: [{ kind: 'dash', speed: 30, time: 0.32, damage: 17, radius: 1.3, knockback: 3, up: 12, stun: 0.5 }, { kind: 'blast', radius: 4, damage: 17, knockback: 5, up: 12, stun: 0.5, elem: 'air' }], note: 'A longer drill that ends in a thunder clap.', status: 'ported' } },
    { slot: 6, from: 2, ability: { name: 'THOUSAND CUTS', cd: 8, windup: 0.2, recover: 0.25, anim: 'spin_kick', tint: { main: 0x8fb4ff, accent: 0xffffff }, do: [{ kind: 'blink', range: 18 }, { kind: 'flurry', range: 3.4, time: 0.9, every: 0.07, damage: 3.2, last: 5, knockback: 0.6, lastKnockback: 17, stun: 0.25, step: 3 }], note: 'He cuts so fast that only the wind is seen.', status: 'ported' } },
    { slot: 7, from: 3, ability: { name: 'HEAVEN DROP', cd: 9, windup: 0.24, recover: 0.3, anim: 'spin_kick', tint: { main: 0x9a8cff, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 18, radius: 4, damage: 8, knockback: 0.5, up: 20, stun: 1.1, elem: 'air' }, { kind: 'dash', speed: 12, time: 0.42, lift: 17, damage: 0, radius: 0 }, { kind: 'blast', radius: 6.4, damage: 25, knockback: 15, up: 6, stun: 0.6, elem: 'air', crater: 1, onLand: true }], note: 'Higher, and the whole sky comes down with him.', status: 'ported' } },
  ],
}

export const BOULDER_FORMS: Awaken = {
  forms: [
    { name: 'STONEHIDE', speed: 1.06, damage: 1.18, reduce: 0.16, regen: 1, poise: 26, scale: 1.04, tint: { main: 0x9a7a58, accent: 0xb8ff4a }, note: 'Stone on arms and shoulders.' },
    { name: 'CRYSTAL CORE', speed: 1.12, damage: 1.34, reduce: 0.24, regen: 1.6, poise: 34, scale: 1.1, tint: { main: 0x6adf8a, accent: 0xe0ffe0 }, note: 'Crystals grow on the back.' },
    { name: 'MAGMA HEART', speed: 1.18, damage: 1.48, reduce: 0.3, poise: 42, regen: 2.2, scale: 1.18, tint: { main: 0xff6a1f, accent: 0xffd35a }, note: 'Lava runs through the stone.' },
    { name: 'MOUNTAIN KING', speed: 1.24, damage: 1.66, knockback: 1.5, reduce: 0.36, poise: 60, regen: 3, scale: 1.32, tint: { main: 0xffa03a, accent: 0xfff0a0 }, note: 'A walking volcano.' },
  ],
  ult: [
    { ...R, name: 'EARTH RIPPER', windup: 0.8, tint: { main: 0x86603f, accent: 0xb8ff4a }, do: [{ kind: 'projectile', count: 5, spread: 14, speed: 20, damage: 46, radius: 1.6, life: 1.6, knockback: 6, up: 14, stun: 0.8, pierce: 8, ground: true, elem: 'earth', shape: 'spikes', size: 2.1 }], note: 'Five lines of rock spikes.' },
    { ...R, name: 'ERUPTION', windup: 0.9, tint: { main: 0xff5a14, accent: 0xffd35a }, do: [{ kind: 'blast', at: 'foe', range: 16, radius: 7, damage: 7, pulses: 4, every: 0.22, pull: 5, stun: 0.45, burn: 1, elem: 'fire', fall: false }, { kind: 'blast', at: 'foe', range: 16, radius: 8.5, damage: 40, knockback: 14, up: 15, stun: 0.9, burn: 3, elem: 'fire', crater: 1.8 }], note: 'A volcano opens under the enemy.' },
    { ...R, name: 'WORLD BREAKER', windup: 1, recover: 0.5, tint: { main: 0xffa03a, accent: 0xffffff }, do: [{ kind: 'dash', speed: 11, time: 0.7, lift: 19, damage: 0, radius: 0, invuln: true }, { kind: 'blast', radius: 16, damage: 74, knockback: 24, up: 13, stun: 1, elem: 'earth', crater: 2.6, onLand: true }], note: 'He jumps. The island feels it.' },
  ],
  evo: [
    { slot: 4, from: 2, ability: { name: 'BOULDER BARRAGE', cd: 7, windup: 0.3, recover: 0.3, anim: 'kick', tint: { main: 0x9a7a58, accent: 0xe8d0a8 }, do: [{ kind: 'projectile', count: 3, delay: 0.16, speed: 24, damage: 17, radius: 0.9, life: 2, gravity: 10, knockback: 11, up: 4, stun: 0.45, explode: 2.8, crater: 0.4, elem: 'earth', shape: 'rock', size: 1.7 }], note: 'Three rocks.', status: 'ported' } },
    { slot: 5, from: 3, ability: { name: 'MAGMA LINE', cd: 9, windup: 0.3, recover: 0.35, anim: 'spin_kick', tint: { main: 0xff6a1f, accent: 0xffd35a }, do: [{ kind: 'projectile', count: 3, spread: 18, speed: 19, damage: 19, radius: 1.3, life: 1.4, knockback: 4, up: 13, stun: 0.6, pierce: 8, ground: true, burn: 2, elem: 'earth', shape: 'spikes', size: 1.7 }], note: 'Three lines of burning rock.', status: 'ported' } },
    { slot: 6, from: 2, ability: { name: 'FOUR HANDS', cd: 8, windup: 0.4, recover: 0.3, anim: 'kick', tint: { main: 0x6adf8a, accent: 0xe0ffe0 }, do: [{ kind: 'projectile', count: 4, delay: 0.2, speed: 30, damage: 13, radius: 1.2, life: 1.5, homing: 0.35, knockback: 12, up: 5, stun: 0.5, explode: 2.6, elem: 'earth', shape: 'giantfist', size: 1.9 }], note: 'Four fists of crystal stone.', status: 'ported' } },
    { slot: 7, from: 3, ability: { name: 'MOUNTAIN TOMB', cd: 9, windup: 0.4, recover: 0.3, anim: 'spin_kick', tint: { main: 0xff6a1f, accent: 0xffd35a }, do: [{ kind: 'blast', at: 'foe', range: 18, radius: 4, damage: 5, pulses: 3, every: 0.22, pull: 9, stun: 0.5, elem: 'earth', fall: false }, { kind: 'projectile', sky: true, count: 3, delay: 0.16, speed: 36, damage: 17, radius: 1.5, life: 2, homing: 0.6, knockback: 10, up: 9, stun: 0.7, explode: 4.4, burn: 2, crater: 1, elem: 'earth', shape: 'rock', size: 3.2 }], note: 'Three burning mountains.', status: 'ported' } },
  ],
}

export const VOLT_FORMS: Awaken = {
  forms: [
    { name: 'CHARGED', speed: 1.1, damage: 1.14, tint: { main: 0xf0b41a, accent: 0xfff3a0 }, note: 'Arcs run over his arms.' },
    { name: 'OVERLOAD', speed: 1.18, damage: 1.27, dodge: 0.06, tint: { main: 0xffd23a, accent: 0xffffff }, note: 'Coils on the shoulders, eyes full of light.' },
    { name: 'THUNDERBIRD', speed: 1.26, damage: 1.4, dodge: 0.1, fly: true, tint: { main: 0xffc21a, accent: 0xdff6ff }, note: 'Wings of lightning. Jump again in the air to fly.' },
    { name: 'STORM GOD', speed: 1.34, damage: 1.54, dodge: 0.14, regen: 1.4, fly: true, scale: 1.05, tint: { main: 0xffc83a, accent: 0xffffff }, note: 'Golden thunder and a ring of drums.' },
  ],
  ult: [
    { ...R, name: 'RAILGUN', windup: 0.75, tint: { main: 0xffd23a, accent: 0xffffff }, do: [{ kind: 'beam', range: 48, width: 0.9, widthMax: 1.7, damage: 58, damageMax: 84, charge: 1, time: 1.1, every: 0.11, knockback: 5, knockbackMax: 17, stun: 0.35 }], note: 'A straight line of light. Hold to charge.' },
    { ...R, name: 'THOUSAND BOLTS', windup: 0.9, tint: { main: 0xffc21a, accent: 0xdff6ff }, do: [{ kind: 'projectile', count: 10, delay: 0.09, speed: 38, damage: 12, radius: 0.9, life: 1.6, homing: 0.4, knockback: 6, up: 3, stun: 0.3, explode: 2.6, sky: true, elem: 'lightning', shape: 'bolt', size: 1.8, crater: 0.4 }], note: 'Ten bolts out of the sky, one after the other.' },
    { ...R, name: 'JUDGEMENT', windup: 1.1, tint: { main: 0xffc83a, accent: 0xffffff }, do: [{ kind: 'blast', at: 'foe', range: 20, radius: 10, damage: 6, pulses: 8, every: 0.16, pull: 7, stun: 0.35, elem: 'lightning', fall: false }, { kind: 'blast', at: 'foe', range: 20, radius: 13, damage: 52, knockback: 23, up: 12, stun: 0.9, elem: 'lightning', crater: 2.2 }], note: 'The storm holds its breath, and then it falls.' },
  ],
  evo: [
    { slot: 4, from: 2, ability: { name: 'BALL STORM', cd: 6, windup: 0.2, recover: 0.2, anim: 'kick', tint: { main: 0xffd23a, accent: 0xffffff }, do: [{ kind: 'projectile', count: 6, delay: 0.06, speed: 38, damage: 7.5, radius: 0.55, life: 1.5, homing: 0.36, knockback: 5, up: 1.5, stun: 0.3, explode: 1.8, elem: 'lightning', shape: 'orb', size: 1.35 }], note: 'Six balls of lightning.', status: 'ported' } },
    { slot: 5, from: 3, ability: { name: 'LIGHT SPEED', cd: 8, windup: 0.1, recover: 0.22, anim: 'spin_kick', tint: { main: 0xffc21a, accent: 0xdff6ff }, do: [{ kind: 'dash', speed: 42, time: 0.28, damage: 26, radius: 1.3, knockback: 7, up: 8, stun: 0.5, arcs: 3, arcRange: 9 }, { kind: 'blast', radius: 4, damage: 16, knockback: 7, up: 8, stun: 0.4, elem: 'lightning', crater: 0.5 }], note: 'One line of light across the island.', status: 'ported' } },
    { slot: 6, from: 2, ability: { name: 'GOD SPEED', cd: 8, windup: 0.14, recover: 0.22, anim: 'spin_kick', tint: { main: 0xffd23a, accent: 0xffffff }, do: [{ kind: 'blink', range: 20 }, { kind: 'strikes', hits: [{ t: 0.04, damage: 9, reach: 1.2, radius: 2, knockback: 1, up: 2, stun: 0.45 }] }, { kind: 'blink', range: 20 }, { kind: 'strikes', hits: [{ t: 0.04, damage: 9, reach: 1.2, radius: 2, knockback: 1, up: 2, stun: 0.45 }] }, { kind: 'blink', range: 20 }, { kind: 'strikes', hits: [{ t: 0.04, damage: 9, reach: 1.2, radius: 2, knockback: 1, up: 2, stun: 0.45 }] }, { kind: 'blink', range: 20 }, { kind: 'strikes', hits: [{ t: 0.04, damage: 9, reach: 1.2, radius: 2, knockback: 1, up: 2, stun: 0.45 }] }, { kind: 'blink', range: 20 }, { kind: 'strikes', hits: [{ t: 0.04, damage: 18, reach: 1.2, radius: 2.8, knockback: 15, up: 8, stun: 0.45 }] }], note: 'Five steps of light.', status: 'ported' } },
    { slot: 7, from: 3, ability: { name: 'SPEAR OF THE STORM', cd: 8, windup: 0.38, recover: 0.25, anim: 'kick', tint: { main: 0xffc21a, accent: 0xdff6ff }, do: [{ kind: 'projectile', count: 3, spread: 10, speed: 58, damage: 19, radius: 0.9, life: 1.3, homing: 0.35, knockback: 9, up: 5, stun: 0.8, explode: 3.6, elem: 'lightning', shape: 'spear', size: 2, crater: 0.6 }], note: 'Three spears at once.', status: 'ported' } },
  ],
}

export const UMBRA_FORMS: Awaken = {
  forms: [
    { name: 'DUSK', speed: 1.06, damage: 1.14, regen: 0.8, tint: { main: 0x6a2fc8, accent: 0xff5fa8 }, note: 'Shadow rises from her like smoke.' },
    { name: 'NIGHTSHADE', speed: 1.12, damage: 1.27, regen: 1.2, dodge: 0.05, tint: { main: 0x8a2fd0, accent: 0xff7ac0 }, note: 'Claws and thorns of shadow.' },
    { name: 'MOONWING', speed: 1.18, damage: 1.4, regen: 1.6, dodge: 0.08, fly: true, tint: { main: 0x5a3ae0, accent: 0xffd98a }, note: 'Raven wings. Jump again in the air to fly.' },
    { name: 'ECLIPSE QUEEN', speed: 1.24, damage: 1.55, regen: 2.4, reduce: 0.12, fly: true, scale: 1.06, tint: { main: 0x2a1050, accent: 0xffc85a }, note: 'A black sun stands behind her.' },
  ],
  ult: [
    { ...R, name: 'CRIMSON MOON', windup: 0.85, tint: { main: 0xc0285a, accent: 0xffb0c8 }, do: [{ kind: 'projectile', speed: 19, damage: 66, radius: 1.8, life: 2.6, homing: 0.3, knockback: 16, up: 8, stun: 0.7, explode: 7, elem: 'shadow', shape: 'orb', size: 2.4, crater: 1 }], note: 'A red moon that follows the enemy.' },
    { ...R, name: 'RAVEN SWARM', windup: 0.8, tint: { main: 0x5a3ae0, accent: 0xffd98a }, do: [{ kind: 'projectile', count: 12, delay: 0.06, spread: 7, speed: 26, damage: 9.5, radius: 0.7, life: 2.2, homing: 0.6, knockback: 4, up: 2, stun: 0.25, pierce: 2, slow: 1, elem: 'shadow', shape: 'crescent', size: 1.7 }], note: 'Twelve wings of shadow.' },
    { ...R, name: 'BLACK SUN', windup: 1.1, tint: { main: 0x2a1050, accent: 0xffc85a }, do: [{ kind: 'blast', at: 'foe', range: 20, radius: 12, damage: 6, pulses: 9, every: 0.18, pull: 12, stun: 0.35, elem: 'shadow', fall: false }, { kind: 'blast', at: 'foe', range: 20, radius: 13, damage: 48, knockback: 24, up: 12, stun: 0.9, elem: 'shadow', crater: 2.2 }], note: 'It pulls the whole island together, and lets go.' },
  ],
  evo: [
    { slot: 4, from: 2, ability: { name: 'NIGHT GARDEN', cd: 6, windup: 0.2, recover: 0.22, anim: 'kick', tint: { main: 0x8a2fd0, accent: 0xff7ac0 }, do: [{ kind: 'projectile', count: 7, spread: 11, speed: 27, damage: 7, radius: 0.6, life: 1.6, homing: 0.45, knockback: 4, up: 1.5, stun: 0.25, pierce: 1, slow: 1, elem: 'shadow', shape: 'crescent', size: 1.4 }], note: 'Seven crescents.', status: 'ported' } },
    { slot: 5, from: 3, ability: { name: 'SOUL REAPER', cd: 9, windup: 0.14, recover: 0.28, anim: 'spin_kick', tint: { main: 0x5a3ae0, accent: 0xffd98a }, do: [{ kind: 'dash', speed: 32, time: 0.3, damage: 17, radius: 1.4, knockback: 1, up: 4, stun: 0.6 }, { kind: 'blast', radius: 5, damage: 17, knockback: 12, up: 10, stun: 0.5, elem: 'shadow', crater: 0.6 }], note: 'Through him, and the night falls shut.', status: 'ported' } },
    { slot: 6, from: 2, ability: { name: 'THREE SHADOWS', cd: 12, windup: 0.3, recover: 0.2, anim: 'spin_kick', tint: { main: 0x8a2fd0, accent: 0xff7ac0 }, do: [{ kind: 'summon', count: 3, hpFrac: 0.3, life: 8, damage: 0.5 }], note: 'Three shadows stand up.', status: 'ported' } },
    { slot: 7, from: 3, ability: { name: 'SOUL HARVEST', cd: 8, windup: 0.26, recover: 0.28, anim: 'kick', tint: { main: 0x5a3ae0, accent: 0xffd98a }, do: [{ kind: 'stretch', range: 26, pull: 'foe', damage: 11, knockback: 0 }, { kind: 'blast', at: 'foe', range: 26, radius: 5.4, damage: 26, knockback: 15, up: 11, stun: 0.6, elem: 'shadow', crater: 0.6, wait: 0.45 }, { kind: 'buff', time: 1, heal: 6 }], note: 'The chain takes a part of his life for her.', status: 'ported' } },
  ],
}
