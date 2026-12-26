// EMBER in his four forms. 1 KINDLED: the hair is fire. 2 WILDFIRE: black-red plates shaped like flames.
// 3 PHOENIX: layered fire wings and three tail feathers. 4 SUN EMPEROR: white gold, sun disc, crown, mane, six blades.
import { both, turnX, turnZ, type FormBuilder, type Kit, type V } from './form-look'
import { hairdo } from './form-hair'
import { realWing, type WingSpec } from './form-wing'

const RED = 0xc81a08, ORANGE = 0xff5a0a, AMBER = 0xff9a1c, YELLOW = 0xffd24a, WHITE = 0xfff3c8
const COAL = 0x3a0f12, BLOOD = 0x8a1a14, CRIMSON = 0xa81c18, GOLD = 0xe8a02a, PALE = 0xffe9a0

const fireHair = (k: Kit, from: number, to: number, c: readonly number[], size: number): void => hairdo(k, { from, to, c, size, kind: 'fire', prof: 'flame', flutter: 0.05, erode: 0.42 })

/** A plate with a glowing edge: a thin bright blade inside a thick dark one, so it reads from both sides. */
function scale(k: Kit, o: { at: V; dir: V; face: V; len: number; w: number; bend?: number; sweep?: number; prof?: 'flame' | 'scale' }): void {
  k.leaf({ ...o, thick: 0.06, prof: o.prof ?? 'flame', c: [ORANGE, AMBER, YELLOW], kind: 'glow' })
  k.leaf({ ...o, len: o.len * 0.87, w: o.w * 0.78, thick: 0.34, prof: o.prof ?? 'flame', c: [COAL, CRIMSON, CRIMSON, BLOOD] })
}
const lick = (k: Kit, at: V, dir: V, face: V, len: number, w: number): void => k.leaf({ at, dir, face, len, w, thick: 0.2, prof: 'flame', c: [AMBER, ORANGE, RED], kind: 'fire', flutter: 0.02, erode: 0.35 })

function armour(k: Kit): void {
  both((x, s) => {
    // shoulders: three curved plates that lie over the shoulder like the tiles of a roof, each with an edge that glows
    k.piece({ bone: `clavicle_${s}`, at: [0.12 * x, 1.27, 0.01], from: 2, delay: 0.05 })
    for (const [n, dx, dy, r, len] of [[0, 0.115, -0.035, 0.088, 0.115], [1, 0.07, -0.008, 0.098, 0.115], [2, 0.015, 0.012, 0.103, 0.12]] as const) {
      const c = n === 2 ? [BLOOD, CRIMSON] : [CRIMSON, BLOOD]
      k.plate({ at: [dx * x, dy, 0], dir: [x, -0.35, 0], out: [0.35 * x, 1, 0], r: [r, r * 0.93], len, arc: 215, thick: 0.016, c, prof: [0.62, 0.86, 1, 0.98, 0.9] })
      k.plate({ at: [(dx + len * 0.86) * x, dy - len * 0.30, 0], dir: [x, -0.35, 0], out: [0.35 * x, 1, 0], r: [r * 0.95, r * 0.96], len: 0.02, arc: 208, thick: 0.02, c: AMBER, kind: 'glow', prof: [0.96, 0.96] })
    }
    // one flame crest on the top plate
    scale(k, { at: [0.02 * x, 0.10, 0.01], dir: [0.42 * x, 0.9, 0.34], face: [-0.9 * x, 0.42, 0], len: 0.22, w: 0.13, bend: -0.1 })
    lick(k, [0.03 * x, 0.09, 0.05], [0.35 * x, 1, 0.6], [-x, 0.4, 0], 0.27, 0.11)
    // forearm: a shell and three fins that sweep back over the elbow
    k.piece({ bone: `lowerarm_${s}`, at: [0.36 * x, 1.245, 0], from: 2, delay: 0.16 })
    k.plate({ at: [0.185 * x, 0, 0], dir: [-x, 0, 0], out: [0, 1, 0], r: [0.05, 0.074], len: 0.21, arc: 250, thick: 0.018, c: [CRIMSON, COAL, CRIMSON], prof: [0.6, 0.95, 1, 0.8, 0.35] })
    k.plate({ at: [0.2 * x, 0, 0], dir: [-x, 0, 0], out: [0, 1, 0], r: [0.052, 0.056], len: 0.03, arc: 250, thick: 0.022, c: AMBER, kind: 'glow', prof: [1, 1] })
    ;[-1, 0, 1].forEach(i => scale(k, { at: [(0.15 - Math.abs(i) * 0.02) * x, 0.05, i * 0.045], dir: [-x, 0.32, i * 0.35], face: [0.3 * x, 0.7, i * 0.9], len: i ? 0.13 : 0.17, w: 0.10, bend: 0.12 }))
    lick(k, [0.05 * x, 0.055, 0], [-0.7 * x, 1, 0.1], [0, 0, 1], 0.17, 0.10)
    // shin: knee flame, shell, a fin of fire at the calf
    k.piece({ bone: `calf_${s}`, at: [0.098 * x, 0.43, -0.006], from: 2, delay: 0.22 })
    k.plate({ at: [0, -0.33, -0.005], dir: [0, 1, 0], out: [0.25 * x, 0, -1], r: [0.066, 0.095], len: 0.33, arc: 230, thick: 0.018, c: [CRIMSON, COAL, CRIMSON], prof: [0.55, 0.8, 0.95, 1, 0.45] })
    k.plate({ at: [0, -0.335, -0.005], dir: [0, 1, 0], out: [0.25 * x, 0, -1], r: [0.07, 0.072], len: 0.03, arc: 250, thick: 0.02, c: AMBER, kind: 'glow', prof: [1, 1] })
    scale(k, { at: [0.02 * x, -0.08, -0.1], dir: [0.12 * x, 1, -0.32], face: [0.2 * x, 0.2, -1], len: 0.20, w: 0.14, bend: 0.05 })
    scale(k, { at: [0.075 * x, -0.2, 0], dir: [0.4 * x, 1, 0.12], face: [x, -0.3, 0], len: 0.19, w: 0.10, bend: 0.1 })
    lick(k, [0.05 * x, -0.26, 0.05], [0.35 * x, 1, 0.8], [x, 0, -0.6], 0.4, 0.15)
  })
  // the scarf burns: two long flames from the knot
  ;[0, 1].forEach(i => {
    const c = k.chain({ bone: 'neck_01', at: [0.05 - i * 0.04, 1.318 - i * 0.02, 0.1], dir: [0.4 - i * 0.55, -0.1 - i * 0.15, 1], len: 0.82 - i * 0.2, n: 5, from: 2, to: 3, stiff: 0.3, grav: -0.6, wave: 0.55, level: 0.7 })
    k.leaf({ dir: c.dir, face: [0.15, 1, 0.1], len: c.len, w: 0.15 - i * 0.03, thick: 0.18, prof: [0.35, 0.6, 0.85, 1, 0.95, 0.7, 0.35, 0], c: [RED, ORANGE, AMBER, YELLOW], kind: 'fire', flutter: 0.03, erode: 0.7, on: c })
  })
}

function phoenix(k: Kit): void {
  realWing(k, {
    from: 3, to: 3, len: 1.22, w: 0.21, count: [9, 8, 3], beat: 36, flesh: 0x7a1408,
    hand: { c: [0xc02a08, 0xe8480c, 0xff7a14, YELLOW, PALE], kind: 'fire', vane: 'flame', erode: 0.42, flutter: 0.014, shaft: YELLOW },
    mid: { c: [0xb02408, 0xe04a0c, 0xff7a14, AMBER], kind: 'fire', vane: 'flame', erode: 0.36, flutter: 0.010 },
    cover: [
      { c: [0xc83408, 0xf0560c, AMBER], kind: 'fire', erode: 0.12, flutter: 0.003 },
      { c: [0xa01c08, 0xd83a0a, 0xf8641a] },
      { c: [0x7a1408, 0xb82808, 0xe04a10] },
    ],
  })
  // three tail feathers with an eye at the end
  ;[-1, 0, 1].forEach(i => {
    const len = i ? 0.95 : 1.2
    const c = k.chain({ bone: 'pelvis', at: [i * 0.05, 0.88, 0.12], dir: [i * 0.32, -0.38, 1], len, n: 5, from: 3, to: 3, stiff: 0.26, grav: 1.2, wave: 0.35, level: 0.45 })
    k.leaf({ dir: c.dir, face: [0, 1, 0.35], len, w: 0.19, thick: 0.12, prof: [0.25, 0.3, 0.32, 0.36, 0.5, 0.95, 1, 0], c: [RED, ORANGE, AMBER, YELLOW], kind: 'fire', flutter: 0.02, erode: 0.45, on: c, segs: 12 })
  })
}

function emperor(k: Kit): void {
  // a small sun behind his head: a golden hoop, rays that turn slowly
  const at: V = [0, 1.55, 0.21]
  const bob = (s: { t: number }): number => Math.sin(s.t * 1.6) * 0.012
  k.piece({ bone: 'Head', at, from: 4, upright: 0.7, move: (o, s) => {
    o.p.y = bob(s)
    turnZ(o, s.t * 0.3)
  } })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, d: V = [Math.cos(a), Math.sin(a), 0], long = i % 2 === 0
    k.leaf({ at: [d[0] * 0.285, d[1] * 0.285, 0], dir: d, face: [0, 0, 1], len: long ? 0.17 : 0.09, w: long ? 0.055 : 0.045, thick: 0.4, prof: 'spike', c: long ? [GOLD, YELLOW, WHITE] : [GOLD, YELLOW], kind: 'glow', segs: 3 })
  }
  k.piece({ bone: 'Head', at, from: 4, upright: 0.7, delay: 0.08, move: (o, s) => void (o.p.y = bob(s)) })
  k.ring({ axis: [0, 0, 1], r: 0.27, tube: 0.02, c: GOLD, squash: 0.7 })
  k.ring({ axis: [0, 0, 1], r: 0.235, tube: 0.007, c: WHITE, kind: 'glow' })
  k.card({ face: [0, 0, 1], size: 1.0, c: 0xffa030, power: 0.4 })
  // crown
  k.piece({ bone: 'Head', at: [0, 1.6, -0.005], from: 4, delay: 0.12 })
  k.ring({ axis: [0, 1, -0.25], r: 0.118, tube: 0.014, c: GOLD, squash: 1.6 })
  for (let i = -2; i <= 2; i++) {
    const a = i * 0.62, d: V = [Math.sin(a), 0, -Math.cos(a)]
    k.leaf({ at: [d[0] * 0.118, 0.025 - d[2] * -0.028, d[2] * 0.118], dir: [d[0] * 0.38, 1, d[2] * 0.38], face: d, len: i === 0 ? 0.21 : 0.17 - Math.abs(i) * 0.025, w: 0.056, thick: 0.45, prof: 'shard', c: [GOLD, PALE], flat: true, segs: 3 })
  }
  k.crystal({ at: [0, 0.02, -0.135], dir: [0, 1, -0.2], len: 0.07, r: 0.018, c: [0xff3010, 0xff8030], sides: 4 })
  // mane: long white fire
  ;[-2, -1, 0, 1, 2].forEach(i => {
    const len = 1.05 - Math.abs(i) * 0.14
    const c = k.chain({ bone: 'Head', at: [i * 0.045, 1.6 - Math.abs(i) * 0.03, 0.07], dir: [i * 0.2, 0.42 - Math.abs(i) * 0.12, 1], len, n: 5, from: 4, stiff: 0.24, grav: -0.8, wave: 0.42, level: 0.7 })
    k.leaf({ dir: c.dir, face: [i * 0.3, 1, -0.4], len, w: 0.2, thick: 0.3, prof: [0.6, 0.9, 1, 0.95, 0.8, 0.58, 0.3, 0], c: [WHITE, PALE, YELLOW, AMBER], kind: 'fire', flutter: 0.03, erode: 0.45, on: c })
  })
  // four wings of white gold, their long feathers burn. The lower pair is small and follows the upper one
  const sun: Pick<WingSpec, 'hand' | 'mid' | 'cover' | 'tuft' | 'flesh'> = {
    flesh: 0xb87818,
    hand: { c: [0xe89020, YELLOW, WHITE, YELLOW, ORANGE], kind: 'fire', vane: 'flame', erode: 0.36, flutter: 0.012, shaft: WHITE },
    mid: { c: [0xe08818, 0xffc040, PALE, AMBER], kind: 'fire', vane: 'flame', erode: 0.3, flutter: 0.008 },
    cover: [{ c: [0xe09020, 0xffc650, 0xffe08c] }, { c: [0xc87c18, 0xffbe48, 0xffd878] }, { c: [0xb87010, GOLD, 0xffdc80] }],
  }
  realWing(k, { ...sun, from: 4, len: 1.42, w: 0.22, count: [9, 8, 3], arm: [0.27, 0.42, 0.24], open: [60, 38, 20], fan: [38, -62], beat: 32, delay: 0.1 })
  realWing(k, { ...sun, from: 4, at: [0.07, 1.05, 0.11], len: 0.85, w: 0.16, count: [6, 4, 1], arm: [0.15, 0.22, 0.12], open: [2, -14, -30], shut: [-20, -52, -78], back: [34, 18, 26], tuck: [58, 40, 34], fan: [14, -40], inner: 0.55, beat: 24, delay: 0.2, cover: sun.cover.slice(1) })
}

export const emberForm: FormBuilder = {
  tint: [
    { hair: 0xff6a12, hairMix: 0.85, eye: 0xffc040, glow: 0xff8a20 },
    { hair: 0xff5a0a, hairMix: 0.9, eye: 0xffd050, glow: 0xff7a10 },
    { hair: 0xff7a18, hairMix: 0.95, eye: 0xffe070, glow: 0xffa030 },
    { hair: 0xffe39a, eye: 0xffffff, glow: 0xffe08a, skin: 0xffd8a0, skinMix: 0.18 },
  ],
  build: k => {
    fireHair(k, 1, 2, [0xff6a12, AMBER, ORANGE, RED], 0.92)
    fireHair(k, 3, 3, [0xff7a18, YELLOW, AMBER, RED], 1.06)
    fireHair(k, 4, 4, [PALE, WHITE, YELLOW, ORANGE], 1.0)
    armour(k)
    phoenix(k)
    emperor(k)
  },
}
