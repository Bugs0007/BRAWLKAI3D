// UMBRA in her four forms. 1 DUSK: tails of shadow rise from her back and hands. 2 NIGHTSHADE: claws, thorns, a rose of the night.
// 3 MOONWING: raven wings with a rose rim, a golden crescent over the head. 4 ECLIPSE QUEEN: a black sun with a burning rim behind her,
// a crown of horns, a train of night.
import { both, turnZ, type FormBuilder, type Kit, type V } from './form-look'

const BLACK = 0x0e0a18, NIGHT = 0x1d1236, PLUM = 0x3e2070, VIOLET = 0x7a3ae0, ROSE = 0xff5fa8, BLUSH = 0xffc0da, GOLD = 0xe9c26a, SUN = 0xffc85a, EMBER = 0xff7a3a

/** A tail of living shadow: dark body, thin hot rim behind it. */
function tail(k: Kit, bone: 'spine_03' | 'pelvis' | 'Head', at: V, dir: V, len: number, w: number, from: number, to: number, rim: number): void {
  const c = k.chain({ bone, at, dir, len, n: 5, from, to, stiff: 0.26, grav: -1.5, wave: 0.7, level: 0.55 })
  const face: V = [dir[2], 0.4, -dir[0]]
  k.leaf({ dir: c.dir, face, len: len * 1.03, w: w * 1.3, thick: 0.05, prof: 'flame', c: [PLUM, VIOLET, rim, BLUSH], kind: 'glow', ink: false, flutter: 0.03, on: c })
  k.leaf({ dir: c.dir, face, len: len * 0.94, w, thick: 0.3, prof: 'flame', c: [BLACK, NIGHT, PLUM, VIOLET], flutter: 0.03, on: c })
}

function dusk(k: Kit): void {
  both((x, s) => {
    tail(k, 'spine_03', [0.09 * x, 1.24, 0.1], [0.55 * x, 0.75, 1], 0.72, 0.15, 1, 2, ROSE)
    tail(k, 'pelvis', [0.1 * x, 0.95, 0.1], [0.75 * x, 0.1, 1], 0.62, 0.14, 1, 2, VIOLET)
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

function moonwing(k: Kit): void {
  const list = [[2, 0.2, 78, -34, 0.78], [2, 0.1, 58, -44, 1.0], [2, 0, 38, -53, 1.1], [2, 0, 19, -62, 1.04], [1, 0.7, 1, -69, 0.9], [1, 0.35, -16, -76, 0.76], [1, 0, -33, -83, 0.6]] as const
  k.wing({
    at: [0.075, 1.2, 0.13], from: 3, to: 4, arm: [0.22, 0.18], open: [44, 22], shut: [58, 0], small: 0.8, back: [14, 34], beat: 34,
    bones: (part, x) => {
      k.leaf({ dir: [x, 0, 0], face: [0, 0, 1], len: part ? 0.23 : 0.26, w: 0.09, thick: 0.6, prof: 'shard', c: [BLACK, NIGHT, PLUM], flat: true })
      // small feathers that cover the arm
      for (let i = 0; i < 3; i++) k.leaf({ at: [(0.03 + i * 0.07) * x, -0.01, -0.012], dir: [0.55 * x, -1, 0], face: [0, 0, -1], len: 0.25, w: 0.1, thick: 0.16, prof: 'feather', c: [NIGHT, PLUM, VIOLET], segs: 4 })
    },
    feathers: list.map(([on, u, open, shut, len], i) => ({
      on, u, open, shut, z: 0.012 * i,
      draw: (x: 1 | -1) => {
        k.leaf({ at: [0.02 * x, 0, 0.006], dir: [x, 0, 0], face: [0, 0, 1], len: len * 1.04, w: 0.18, thick: 0.05, prof: 'feather', bend: 0.08, sweep: -0.12, c: [VIOLET, ROSE, ROSE, BLUSH], kind: 'glow', ink: false })
        k.leaf({ at: [0.02 * x, 0, 0], dir: [x, 0, 0], face: [0, 0, 1], len, w: 0.155, thick: 0.16, prof: 'feather', bend: 0.08, sweep: -0.12, c: [BLACK, NIGHT, NIGHT, PLUM] })
      },
    })),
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
  const at: V = [0, 1.45, 0.36]
  // the black sun: a dark disc, a burning rim, a crown of rays that turns
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.8, move: (o, s) => turnZ(o, -s.t * (0.25 + s.hit * 1.6 + s.wind * 2.4)) })
  k.card({ face: [0, 0, 1], size: 2.1, c: 0xff8a3a, power: 0.45 })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, d: V = [Math.cos(a), Math.sin(a), 0], long = i % 2 === 0
    k.leaf({ at: [d[0] * 0.42, d[1] * 0.42, 0.015], dir: d, face: [0, 0, 1], len: long ? 0.34 : 0.17, w: long ? 0.1 : 0.08, thick: 0.25, prof: 'flame', sweep: 0.2, c: [SUN, EMBER, ROSE, PLUM], kind: 'glow', ink: false, segs: 5 })
  }
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.8, delay: 0.06, move: (o, s) => o.s.setScalar(1 + Math.sin(s.t * 2.2) * 0.02 + s.wind * 0.12) })
  k.chunk({ size: [0.42, 0.42, 0.03], rough: 0, detail: 2, flat: false, c: [BLACK, BLACK, NIGHT] })
  k.ring({ axis: [0, 0, 1], r: 0.425, tube: 0.02, c: 0xfff0c0, kind: 'glow' })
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
    k.leaf({ dir: c.dir, face: [i * 0.2, 1, 0.35], len: len * 1.04, w: 0.25, thick: 0.04, prof: 'band', c: [PLUM, VIOLET, EMBER, SUN], kind: 'glow', ink: false, on: c })
    k.leaf({ dir: c.dir, face: [i * 0.2, 1, 0.35], len, w: 0.215, thick: 0.12, prof: 'band', c: [BLACK, NIGHT, NIGHT, PLUM], on: c })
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
    moonwing(k)
    eclipse(k)
  },
}
