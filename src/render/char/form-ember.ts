// EMBER in his four forms. 1 KINDLED: the hair is fire. 2 WILDFIRE: black-red plates shaped like flames.
// 3 PHOENIX: layered fire wings and three tail feathers. 4 SUN EMPEROR: white gold, sun disc, crown, mane, six blades.
import { both, turnX, turnZ, type FormBuilder, type Kit, type V } from './form-look'

const RED = 0xc81a08, ORANGE = 0xff5a0a, AMBER = 0xff9a1c, YELLOW = 0xffd24a, WHITE = 0xfff3c8
const COAL = 0x3a0f12, BLOOD = 0x8a1a14, CRIMSON = 0xa81c18, GOLD = 0xe8a02a, PALE = 0xffe9a0

/** Tongues of fire on the scalp: [x, y, z, direction, length, width]. */
const LOCKS: [V, V, number, number][] = [
  [[0, 0.22, -0.01], [0.08, 1, 0.3], 0.5, 0.27],
  [[0.06, 0.21, -0.03], [0.5, 1, 0.1], 0.38, 0.21],
  [[-0.06, 0.21, -0.03], [-0.5, 1, 0.1], 0.41, 0.21],
  [[0, 0.2, 0.06], [-0.12, 0.95, 0.7], 0.52, 0.27],
  [[0.085, 0.16, 0.02], [0.95, 0.85, 0.3], 0.34, 0.2],
  [[-0.085, 0.16, 0.02], [-0.95, 0.85, 0.3], 0.34, 0.2],
  [[0.06, 0.14, 0.08], [0.62, 0.55, 1], 0.42, 0.22],
  [[-0.06, 0.14, 0.08], [-0.62, 0.55, 1], 0.42, 0.22],
  [[0, 0.09, 0.1], [0, 0.22, 1], 0.38, 0.23],
  [[0.1, 0.09, 0.04], [1, 0.25, 0.6], 0.24, 0.16],
  [[-0.1, 0.09, 0.04], [-1, 0.25, 0.6], 0.24, 0.16],
]

function hair(k: Kit, from: number, to: number, c: readonly number[], size: number): void {
  k.piece({ bone: 'Head', at: [0, 1.4, 0], from, to, move: (o, s) => turnX(o, s.run * 0.35 + s.wind * -0.2) })
  for (const [at, dir, len, w] of LOCKS) {
    const l = Math.hypot(...dir)
    k.leaf({ at: [at[0] * 1.02, at[1], at[2]], dir, face: [dir[0] * 0.2, -dir[2] / l, dir[1] / l], len: len * size, w: w * size, thick: 0.42, prof: 'flame', bend: -0.14, sweep: at[0] * -1.5, c, kind: 'fire', flutter: 0.045, erode: 0.35, segs: 6 })
  }
}

/** A plate with a glowing edge: a thin bright blade inside a thick dark one, so it reads from both sides. */
function scale(k: Kit, o: { at: V; dir: V; face: V; len: number; w: number; bend?: number; sweep?: number; prof?: 'flame' | 'scale' }): void {
  k.leaf({ ...o, thick: 0.06, prof: o.prof ?? 'flame', c: [ORANGE, AMBER, YELLOW], kind: 'glow' })
  k.leaf({ ...o, len: o.len * 0.87, w: o.w * 0.78, thick: 0.34, prof: o.prof ?? 'flame', c: [COAL, CRIMSON, CRIMSON, BLOOD] })
}
const lick = (k: Kit, at: V, dir: V, face: V, len: number, w: number): void => k.leaf({ at, dir, face, len, w, thick: 0.2, prof: 'flame', c: [AMBER, ORANGE, RED], kind: 'fire', flutter: 0.02, erode: 0.35 })

function armour(k: Kit): void {
  both((x, s) => {
    // shoulders: three flame scales, one over the other, the points up and out
    k.piece({ bone: `clavicle_${s}`, at: [0.12 * x, 1.27, 0.01], from: 2, delay: 0.05 })
    lick(k, [0.03 * x, 0.03, 0.05], [0.6 * x, 1, 0.45], [-x, 0.6, 0], 0.36, 0.15)
    scale(k, { at: [-0.05 * x, 0.045, 0.02], dir: [0.55 * x, 0.9, 0.12], face: [-0.9 * x, 0.55, 0.1], len: 0.4, w: 0.26, bend: -0.16 })
    scale(k, { at: [-0.03 * x, 0.04, 0.01], dir: [0.9 * x, 0.42, 0.1], face: [-0.42 * x, 0.9, 0.1], len: 0.39, w: 0.27, bend: -0.12, prof: 'scale' })
    scale(k, { at: [0, 0.02, 0], dir: [x, -0.05, 0.08], face: [0.05 * x, 1, 0], len: 0.31, w: 0.27, bend: -0.2, prof: 'scale' })
    // forearm: a shell and three fins that sweep back over the elbow
    k.piece({ bone: `lowerarm_${s}`, at: [0.36 * x, 1.245, 0], from: 2, delay: 0.16 })
    k.plate({ at: [0.185 * x, 0, 0], dir: [-x, 0, 0], out: [0, 1, 0], r: [0.05, 0.074], len: 0.21, arc: 250, thick: 0.018, c: [CRIMSON, COAL, CRIMSON], prof: [0.6, 0.95, 1, 0.8, 0.35] })
    k.plate({ at: [0.2 * x, 0, 0], dir: [-x, 0, 0], out: [0, 1, 0], r: [0.052, 0.056], len: 0.03, arc: 250, thick: 0.022, c: AMBER, kind: 'glow', prof: [1, 1] })
    ;[-1, 0, 1].forEach(i => scale(k, { at: [(0.15 - Math.abs(i) * 0.02) * x, 0.05, i * 0.045], dir: [-x, 0.45, i * 0.5], face: [0.3 * x, 0.7, i * 0.9], len: i ? 0.26 : 0.35, w: 0.14, bend: 0.1 }))
    lick(k, [0.03 * x, 0.06, 0], [-x, 0.8, 0.1], [0, 0, 1], 0.32, 0.12)
    // shin: knee flame, shell, a fin of fire at the calf
    k.piece({ bone: `calf_${s}`, at: [0.098 * x, 0.43, -0.006], from: 2, delay: 0.22 })
    k.plate({ at: [0, -0.33, -0.005], dir: [0, 1, 0], out: [0.25 * x, 0, -1], r: [0.066, 0.095], len: 0.33, arc: 230, thick: 0.018, c: [CRIMSON, COAL, CRIMSON], prof: [0.55, 0.8, 0.95, 1, 0.45] })
    k.plate({ at: [0, -0.335, -0.005], dir: [0, 1, 0], out: [0.25 * x, 0, -1], r: [0.07, 0.072], len: 0.03, arc: 250, thick: 0.02, c: AMBER, kind: 'glow', prof: [1, 1] })
    scale(k, { at: [0.02 * x, -0.08, -0.1], dir: [0.12 * x, 1, -0.32], face: [0.2 * x, 0.2, -1], len: 0.29, w: 0.17, bend: 0.05 })
    scale(k, { at: [0.075 * x, -0.2, 0], dir: [0.4 * x, 1, 0.12], face: [x, -0.3, 0], len: 0.27, w: 0.14, bend: 0.1 })
    lick(k, [0.05 * x, -0.26, 0.05], [0.35 * x, 1, 0.8], [x, 0, -0.6], 0.4, 0.15)
  })
  // the scarf burns: two long flames from the knot
  ;[0, 1].forEach(i => {
    const c = k.chain({ bone: 'neck_01', at: [0.05 - i * 0.04, 1.318 - i * 0.02, 0.1], dir: [0.4 - i * 0.55, -0.1 - i * 0.15, 1], len: 0.82 - i * 0.2, n: 5, from: 2, to: 3, stiff: 0.3, grav: -0.6, wave: 0.55, level: 0.7 })
    k.leaf({ dir: c.dir, face: [0.15, 1, 0.1], len: c.len, w: 0.15 - i * 0.03, thick: 0.18, prof: [0.35, 0.6, 0.85, 1, 0.95, 0.7, 0.35, 0], c: [RED, ORANGE, AMBER, YELLOW], kind: 'fire', flutter: 0.03, erode: 0.7, on: c })
  })
}

function phoenix(k: Kit): void {
  type F = [on: 0 | 1 | 2, u: number, open: number, shut: number, len: number, w: number, z: number]
  const f: F[] = []
  // flight feathers: a fan at the tip, then a row along the arm
  for (let i = 0; i < 7; i++) f.push([2, 0, 66 - i * 14.5, -52 - i * 6, [0.7, 0.82, 0.86, 0.84, 0.78, 0.7, 0.62][i]!, 0.15, 0.012])
  for (let i = 0; i < 5; i++) f.push([i < 3 ? 1 : 0, i < 3 ? 0.78 - i * 0.32 : 0.9 - (i - 3) * 0.45, -34 - i * 10, -84 - i * 2.5, 0.56 - i * 0.05, 0.15, 0.02])
  // short bright cover feathers on top
  for (let i = 0; i < 4; i++) f.push([2, 0, 56 - i * 22, -50 - i * 12, 0.4 - i * 0.02, 0.13, 0.05])
  for (let i = 0; i < 4; i++) f.push([i < 2 ? 1 : 0, i < 2 ? 0.62 - i * 0.45 : 0.8 - (i - 2) * 0.45, -22 - i * 12, -80, 0.31 - i * 0.02, 0.13, 0.055])
  k.wing({
    at: [0.065, 1.19, 0.12], from: 3, to: 3, arm: [0.24, 0.3], open: [38, 16], shut: [68, -18], small: 0.8, back: [14, 38], beat: 36,
    bones: (part, x) => {
      const len = part ? 0.32 : 0.27
      k.leaf({ dir: [x, 0, 0], face: [0, 0, 1], len, w: 0.1, thick: 0.6, prof: [0.6, 0.9, 1, 1, 0.9, 0.7], c: [ORANGE, AMBER], kind: 'fire', erode: 0 })
      // the leading edge: small upright flames
      for (let i = 0; i < 2; i++) k.leaf({ at: [(0.06 + i * 0.12) * x, 0.03, 0.01], dir: [0.5 * x, 1, 0.1], face: [0, 0, 1], len: 0.17, w: 0.08, prof: 'flame', c: [AMBER, YELLOW], kind: 'fire', flutter: 0.015, erode: 0.4 })
    },
    feathers: f.map(([on, u, open, shut, len, w, z], i) => ({
      on, u, open, shut, z,
      draw: (x: 1 | -1) => {
        const top = i >= 12
        k.leaf({ dir: [x, 0, 0], face: [0, 0, 1], len, w, thick: 0.12, prof: 'feather', bend: 0.09, sweep: -0.13, c: top ? [YELLOW, AMBER, AMBER] : [ORANGE, 0xf23a08, RED, RED], kind: 'fire', flutter: top ? 0.004 : 0.014, erode: 0.5, segs: 6 })
      },
    })),
  })
  // three tail feathers with an eye at the end
  ;[-1, 0, 1].forEach(i => {
    const len = i ? 0.95 : 1.2
    const c = k.chain({ bone: 'pelvis', at: [i * 0.05, 0.88, 0.12], dir: [i * 0.32, -0.38, 1], len, n: 5, from: 3, to: 3, stiff: 0.26, grav: 1.2, wave: 0.35, level: 0.45 })
    k.leaf({ dir: c.dir, face: [0, 1, 0.35], len, w: 0.19, thick: 0.12, prof: [0.25, 0.3, 0.32, 0.36, 0.5, 0.95, 1, 0], c: [RED, ORANGE, AMBER, YELLOW], kind: 'fire', flutter: 0.02, erode: 0.45, on: c, segs: 12 })
  })
}

function emperor(k: Kit): void {
  // the sun behind his back
  const at: V = [0, 1.36, 0.27]
  const bob = (s: { t: number }): number => Math.sin(s.t * 1.6) * 0.012
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.6, move: (o, s) => {
    o.p.y = bob(s)
    turnZ(o, s.t * 0.35)
  } })
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, d: V = [Math.cos(a), Math.sin(a), 0]
    const long = i % 2 === 0
    k.leaf({ at: [d[0] * 0.4, d[1] * 0.4, 0], dir: d, face: [0, 0, 1], len: long ? 0.36 : 0.18, w: long ? 0.13 : 0.1, thick: 0.3, prof: 'flame', sweep: 0.14, c: long ? [GOLD, YELLOW, WHITE] : [AMBER, YELLOW], kind: 'glow', segs: 4 })
  }
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.6, delay: 0.08, move: (o, s) => {
    o.p.y = bob(s)
    turnZ(o, -s.t * 0.2)
  } })
  k.ring({ axis: [0, 0, 1], r: 0.375, tube: 0.034, c: GOLD, squash: 0.7 })
  k.ring({ axis: [0, 0, 1], r: 0.27, tube: 0.014, c: WHITE, kind: 'glow' })
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    k.leaf({ at: [Math.cos(a) * 0.265, Math.sin(a) * 0.265, 0], dir: [Math.cos(a), Math.sin(a), 0], face: [0, 0, 1], len: 0.1, w: 0.04, thick: 0.5, c: [GOLD, PALE], segs: 2 })
  }
  k.card({ face: [0, 0, 1], size: 1.3, c: 0xffa030, power: 0.5 })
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
  // six blades of light instead of wings
  k.wing({
    at: [0.1, 1.2, 0.17], from: 4, arm: [0.16, 0.02], open: [20, 0], shut: [20, 0], small: 0.86, back: [16, 32], beat: 26, delay: 0.1,
    feathers: ([[48, 28, 1.15, 0.03], [8, -22, 1.3, 0.015], [-34, -62, 1.0, 0]] as const).map(([open, shut, len, z]) => ({
      on: 1 as const, u: 0.5, open, shut, z,
      draw: (x: 1 | -1) => {
        k.leaf({ at: [0.1 * x, 0, 0], dir: [x, 0, 0], face: [0, 0, 1], len, w: 0.27, thick: 0.12, prof: [0.15, 0.55, 0.95, 1, 0.85, 0.6, 0.3, 0], bend: 0.08, sweep: -0.16, c: [0xf23a08, ORANGE, AMBER, YELLOW, PALE], kind: 'fire', erode: 0.3, flutter: 0.01, segs: 7 })
        k.leaf({ at: [0.08 * x, 0, 0.012], dir: [x, 0, 0], face: [0, 0, 1], len: len * 0.55, w: 0.12, thick: 0.4, prof: 'shard', bend: 0.05, sweep: -0.05, c: [GOLD, PALE], flat: true })
      },
    })),
  })
}

export const emberForm: FormBuilder = {
  tint: [
    { hair: 0xff6a12, hairMix: 0.85, eye: 0xffc040, glow: 0xff8a20 },
    { hair: 0xff5a0a, hairMix: 0.9, eye: 0xffd050, glow: 0xff7a10 },
    { hair: 0xff7a18, hairMix: 0.95, eye: 0xffe070, glow: 0xffa030 },
    { hair: 0xffe39a, eye: 0xffffff, glow: 0xffe08a, skin: 0xffd8a0, skinMix: 0.18 },
  ],
  build: k => {
    hair(k, 1, 2, [AMBER, ORANGE, 0xf23a08, RED], 0.95)
    hair(k, 3, 3, [YELLOW, AMBER, ORANGE, RED], 1.08)
    hair(k, 4, 4, [WHITE, PALE, YELLOW, AMBER], 0.9)
    armour(k)
    phoenix(k)
    emperor(k)
  },
}
