// UMBRA in her four forms. 1 DUSK: tails of shadow rise from her back and hands. 2 NIGHTSHADE: claws, thorns, a rose of the night.
// 3 MOONWING: raven wings with a rose rim, a golden crescent over the head. 4 ECLIPSE QUEEN: a black sun with a burning rim behind her,
// a crown of horns, a train of night.
import { both, turnZ, type FormBuilder, type Kit, type V } from './form-look'
import { realWing } from './form-wing'

const BLACK = 0x0e0a18, NIGHT = 0x1d1236, PLUM = 0x3e2070, VIOLET = 0x7a3ae0, ROSE = 0xff5fa8, BLUSH = 0xffc0da, GOLD = 0xe9c26a, SUN = 0xffc85a, EMBER = 0xff7a3a

/** A tail of living shadow: dark body, thin hot rim behind it. */
function tail(k: Kit, bone: 'spine_03' | 'pelvis' | 'Head', at: V, dir: V, len: number, w: number, from: number, to: number, rim: number): void {
  const c = k.chain({ bone, at, dir, len, n: 5, from, to, stiff: 0.26, grav: -1.5, wave: 0.7, level: 0.55 })
  const face: V = [dir[2], 0.4, -dir[0]]
  k.leaf({ dir: c.dir, face, len, w: w * 1.1, thick: 0.24, prof: 'lock', c: [BLACK, NIGHT, PLUM, VIOLET, rim, BLUSH], flutter: 0.03, on: c, segs: 12 })
}

function dusk(k: Kit): void {
  both((x, s) => {
    // long smoke from the shoulders, close to the back
    tail(k, 'spine_03', [0.085 * x, 1.25, 0.09], [0.5 * x, -0.25, 1], 0.95, 0.12, 1, 1, ROSE)
    tail(k, 'spine_03', [0.05 * x, 1.17, 0.10], [0.2 * x, -0.6, 1], 0.85, 0.12, 1, 1, VIOLET)
    k.piece({ bone: `hand_${s}`, at: [0.56 * x, 1.245, 0], from: 1, to: 4, delay: 0.05 })
    for (let i = 0; i < 3; i++) k.leaf({ at: [0.02 * x, 0.02, (i - 1) * 0.035], dir: [-x, 0.75, (i - 1) * 0.5], face: [0, 0.3, 1], len: 0.2, w: 0.06, thick: 0.3, prof: 'flame', c: [NIGHT, VIOLET, ROSE], kind: 'glow', flutter: 0.03, ink: false })
  })
}

function nightshade(k: Kit): void {
  both((x, s) => {
    // long claws over the fingers
    k.piece({ bone: `hand_${s}`, at: [0.6 * x, 1.245, 0], from: 2, delay: 0.08 })
    for (let i = 0; i < 4; i++) k.leaf({ at: [0.05 * x, 0, -0.045 + i * 0.03], dir: [x, -0.12, -0.16 + i * 0.11], face: [0, 1, 0], len: 0.27 - Math.abs(i - 1.5) * 0.03, w: 0.034, thick: 0.7, prof: 'spike', bend: -0.22, c: [BLACK, PLUM, ROSE, BLUSH], flat: true })
    // thorns on the shoulder and on the forearm
    k.piece({ bone: `upperarm_${s}`, at: [0.17 * x, 1.265, 0], from: 2, delay: 0.05 })
    ;[-1, 0, 1].forEach(i => k.leaf({ at: [0, 0.035, i * 0.035], dir: [0.7 * x, 1, i * 0.7], face: [0, -0.4, 1], len: 0.29 - Math.abs(i) * 0.08, w: 0.07, thick: 0.6, prof: 'spike', bend: 0.2, c: [BLACK, NIGHT, VIOLET, ROSE], flat: true }))
    k.piece({ bone: `lowerarm_${s}`, at: [0.46 * x, 1.245, 0], from: 2, delay: 0.1 })
    k.plate({ dir: [x, 0, 0], out: [0, 1, 0], r: [0.066, 0.056], len: 0.13, arc: 220, thick: 0.02, c: [BLACK, PLUM], flat: true })
    ;[0, 1].forEach(i => k.leaf({ at: [(-0.03 + i * 0.06) * x, 0.05, 0.01], dir: [-0.9 * x, 1, 0.1], face: [0, 0, 1], len: 0.17 - i * 0.03, w: 0.05, thick: 0.5, prof: 'spike', c: [BLACK, VIOLET, ROSE], flat: true }))
  })
  // the rose at the hip: three rows of petals
  k.piece({ bone: 'pelvis', at: [0.13, 0.93, -0.09], from: 2, delay: 0.16 })
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r * 0.6, up = 0.5 + r * 0.6, d: V = [Math.cos(a) + 0.5 * up, Math.sin(a), -up]
    k.leaf({ dir: d, face: [-Math.cos(a), -Math.sin(a), -0.5], len: 0.115 - r * 0.025, w: 0.1 - r * 0.02, thick: 0.16, prof: 'scale', bend: 0.25, c: r === 2 ? [ROSE, BLUSH] : [PLUM, r ? ROSE : VIOLET], flat: true, segs: 3 })
  }
}

/** The first small wings: they are folded, and open in a blow and in the air. */
function buds(k: Kit): void {
  realWing(k, {
    from: 2, to: 2, len: 0.72, w: 0.15, count: [6, 4, 1], arm: [0.14, 0.22, 0.12], fan: [34, -60], beat: 26, flesh: BLACK,
    hand: { c: [NIGHT, BLACK, 0x1a1030, PLUM, ROSE], shaft: PLUM },
    mid: { c: [NIGHT, BLACK, 0x1c1234, PLUM] },
    cover: [{ c: [BLACK, NIGHT, 0x46288a] }, { c: [BLACK, PLUM, VIOLET] }],
  })
}

function moonwing(k: Kit): void {
  // a raven: broad, black with a violet shine, the ends of the long feathers glow like coal
  realWing(k, {
    from: 3, to: 4, len: 1.32, w: 0.235, count: [9, 8, 3], open: [58, 34, 14], fan: [38, -66], beat: 32, flesh: BLACK,
    hand: { c: [NIGHT, BLACK, 0x1a1030, PLUM, VIOLET, ROSE], shaft: PLUM },
    mid: { c: [NIGHT, BLACK, 0x1c1234, PLUM, VIOLET] },
    cover: [{ c: [BLACK, NIGHT, 0x46288a] }, { c: [BLACK, 0x2a1850, 0x5a34a8] }, { c: [BLACK, PLUM, VIOLET] }],
  })
  // a golden moon behind her head
  k.piece({ bone: 'Head', at: [0, 1.52, 0.2], from: 3, to: 3, upright: 0.7, move: (o, s) => {
    o.p.y = Math.sin(s.t * 1.6) * 0.02
    turnZ(o, Math.sin(s.t * 0.8) * 0.2 + 0.4)
  } })
  k.ring({ axis: [0, 0, 1], r: 0.27, tube: 0.028, from: 200, to: 440, squash: 0.5, c: [SUN, GOLD, SUN], kind: 'glow' })
  k.ring({ axis: [0, 0, 1], r: 0.255, tube: 0.034, from: 235, to: 405, squash: 0.5, c: GOLD })
}

function eclipse(k: Kit): void {
  const at: V = [0, 1.93, 0.14]
  // the black sun: a dark disc, a burning rim, a crown of rays that turns
  k.piece({ bone: 'Head', at, from: 4, upright: 0.8, move: (o, s) => turnZ(o, -s.t * (0.25 + s.hit * 1.6 + s.wind * 2.4)) })
  k.card({ face: [0, 0, 1], size: 1.05, c: 0xff8a3a, power: 0.45 })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, d: V = [Math.cos(a), Math.sin(a), 0], long = i % 2 === 0
    k.leaf({ at: [d[0] * 0.203, d[1] * 0.203, 0.012], dir: d, face: [0, 0, 1], len: long ? 0.19 : 0.09, w: long ? 0.052 : 0.042, thick: 0.25, prof: 'flame', sweep: 0.2, c: [SUN, EMBER, ROSE, PLUM], kind: 'glow', ink: false, segs: 5 })
  }
  k.piece({ bone: 'Head', at, from: 4, upright: 0.8, delay: 0.06, move: (o, s) => o.s.setScalar(1 + Math.sin(s.t * 2.2) * 0.02 + s.wind * 0.12) })
  k.chunk({ size: [0.205, 0.205, 0.018], rough: 0, detail: 2, flat: false, c: [BLACK, BLACK, NIGHT] })
  k.ring({ axis: [0, 0, 1], r: 0.207, tube: 0.011, c: 0xfff0c0, kind: 'glow' })
  // horns and a high crown
  k.piece({ bone: 'Head', at: [0, 1.56, 0], from: 4, delay: 0.1 })
  both(x => {
    k.leaf({ at: [0.085 * x, 0.03, -0.02], dir: [0.8 * x, 0.9, 0.3], face: [0.5 * x, -0.6, 0], len: 0.44, w: 0.07, thick: 0.8, prof: 'spike', bend: -0.42, c: [BLACK, PLUM, GOLD], flat: true })
    k.leaf({ at: [0.05 * x, 0.07, -0.07], dir: [0.25 * x, 1, -0.05], face: [0, 0, 1], len: 0.16, w: 0.05, thick: 0.6, prof: 'spike', c: [GOLD, SUN], flat: true })
  })
  k.leaf({ at: [0, 0.075, -0.08], dir: [0, 1, -0.05], face: [0, 0, 1], len: 0.23, w: 0.06, thick: 0.6, prof: 'spike', c: [GOLD, SUN, 0xfff0c0], flat: true })
  // the train: five long ribbons of night with a burning hem
  ;[-2, -1, 0, 1, 2].forEach(i => {
    const len = 1.35 - Math.abs(i) * 0.14
    const c = k.chain({ bone: 'pelvis', at: [i * 0.065, 0.95, 0.1], dir: [i * 0.28, -0.35, 1], len, n: 5, from: 4, stiff: 0.24, grav: 3, wave: 0.4, level: 0.3 })
    k.leaf({ dir: c.dir, face: [i * 0.2, 1, 0.35], len, w: 0.215, thick: 0.12, prof: 'lock', c: [BLACK, NIGHT, NIGHT, PLUM, ROSE, EMBER, SUN], on: c, segs: 12 })
  })
}

export const umbraForm: FormBuilder = {
  tint: [
    { hair: 0x5a34a8, hairMix: 0.35, eye: 0xff7ac0, glow: 0xd08aff },
    { hair: 0x7a3ad0, hairMix: 0.5, eye: 0xff5fa8, glow: 0xff7ac0 },
    { hair: 0x4a3ab0, hairMix: 0.6, eye: 0xffd98a, glow: 0xffd98a },
    { hair: 0xe8dcff, hairMix: 0.85, eye: 0xffc85a, glow: 0xffb04a },
  ],
  build: k => {
    dusk(k)
    nightshade(k)
    buds(k)
    moonwing(k)
    eclipse(k)
  },
}
