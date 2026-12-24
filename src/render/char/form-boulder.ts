// The body of BOULDER in his four power-up forms: stone plates, green crystals, lava armour with horns, and the walking volcano.
// How pieces work: form-look.ts. The shapes: form-geo.ts. Rest space of public/models/boulder.glb.
import { Shape, type P3 } from './form-geo'
import { turnX, turnY, turnZ, type FormBuilder, type FormState, type Live, type Move } from './form-look'

const ROCK = 0x5d5146, SAND = 0xa89478, MOSS = 0x86d63a, LIME = 0xc8ff6a
const JADE = 0x04663a, GEM = 0x2ee07c, MINT = 0x8affb4, LEAF = 0x35d873
const COAL = 0x1d1719, ASH = 0x4c403e, LAVA = 0xff3206, HOT = 0xff8a1c
const TAU = Math.PI * 2

const size = (k: number): Move => (o, s) => void o.s.multiplyScalar(s.level >= 4 ? k : 1)
const LAVA_CORE = ['lava', LAVA, HOT] as ['lava', number, number]

export const boulderForm: FormBuilder = {
  tint: [
    { glow: 0xb8ff4a, glowMix: 1, eye: 0xc8ff6a, eyeMix: 0.8 },
    { hair: 0x2f9a5a, hairMix: 0.3, glow: 0x5cf09a, glowMix: 1, eye: 0x7dffb0, eyeMix: 1 },
    { hair: 0x2a1512, hairMix: 0.8, glow: 0xff7a1f, glowMix: 1, eye: 0xffb23a, eyeMix: 1, skin: 0x6a4238, skinMix: 0.35 },
    { hair: 0xff5a14, hairMix: 0.85, glow: 0xffa03a, glowMix: 1, eye: 0xffe08a, eyeMix: 1, skin: 0x4c302c, skinMix: 0.6 },
  ],
  build: k => {
    const s = new Shape(k)
    stonehide(s)
    crystals(s)
    magma(s)
    king(s)
    s.flush()
  },
}

// ---- 1 and 2: plates of brown stone ----------------------------------------------
function stonehide(s: Shape): void {
  const sh: P3 = [0.225, 1.265, 0]
  s.pair('s_cap_r', { bone: 'upperarm_r', at: sh, from: 1, to: 2 }).pair('s_arm_r', { bone: 'lowerarm_r', at: [0.45, 1.265, 0], from: 1, to: 2, delay: 0.05 })
  s.pair('s_hand_r', { bone: 'hand_r', at: [0.665, 1.265, -0.008], from: 1, to: 2, delay: 0.1 }).pair('s_shin_r', { bone: 'calf_r', at: [0.135, 0.44, -0.006], from: 1, to: 2, delay: 0.1 })
  const core = { crack: 0.04, core: ['glow', MOSS, LIME] as ['glow', number, number] }
  s.piece('s_back', { bone: 'spine_03', at: [0, 1.2, 0.12], from: 1, to: 1, delay: 0.05 })
  // a ridge of three slabs between the shoulder blades
  s.on('s_back').seed(3).paint('cloth', ROCK, SAND, 0.14).stone([0, 1.24, 0.135], [0.15, 0.1, 0.07], 13, core).stone([0, 1.1, 0.14], [0.11, 0.08, 0.055], 11, { ...core, rot: [0.1, 0, 0] })
  s.both((g, side) => {
    g.seed(side > 0 ? 5 : 9)
    // shoulder: one big cracked stone and a smaller one under it (in the rest pose up is out)
    g.on('s_cap_r').paint('cloth', ROCK, SAND, 0.14)
    g.stone([0.232, 1.36, 0.01], [0.16, 0.115, 0.16], 15, { ...core, rot: [0, 0, 0.25] })
    g.stone([0.37, 1.345, 0.005], [0.085, 0.06, 0.115], 11, { rot: [0, 0, -0.1] })
    // forearm: a gauntlet of four stones round the arm
    g.on('s_arm_r')
    g.stone([0.565, 1.335, 0], [0.115, 0.055, 0.088], 13, { ...core, rot: [0, 0, 0.12] })
    g.stone([0.555, 1.275, -0.078], [0.1, 0.07, 0.042], 11)
    g.stone([0.56, 1.275, 0.078], [0.1, 0.07, 0.042], 11)
    g.stone([0.468, 1.345, 0.02], [0.05, 0.06, 0.06], 9, { rot: [0, 0, 0.7] })
    g.on('s_hand_r').stone([0.725, 1.305, -0.01], [0.055, 0.03, 0.06], 10)
    // shin: a tall stone, a knee stone, a small one beside it
    g.on('s_shin_r')
    g.stone([0.135, 0.29, -0.09], [0.075, 0.14, 0.05], 13, core)
    g.stone([0.137, 0.452, -0.1], [0.07, 0.062, 0.055], 11)
    g.stone([0.215, 0.25, 0.0], [0.04, 0.11, 0.06], 10)
  })
}

// ---- 2: crystals from the back, the shoulders and the arms ------------------------------
function crystals(s: Shape): void {
  s.piece('c_back', { bone: 'spine_03', at: [0, 1.2, 0.12], from: 2, to: 2 })
  s.piece('c_core', { bone: 'spine_03', at: [0, 1.16, -0.14], from: 2, to: 2, move: (o, f) => void o.s.multiplyScalar(1 + 0.05 * Math.sin(f.t * 5)) })
  s.pair('c_cap_r', { bone: 'clavicle_r', at: [0.2, 1.3, 0.02], from: 2, to: 2, delay: 0.08 }).pair('c_arm_r', { bone: 'lowerarm_r', at: [0.45, 1.265, 0], from: 2, to: 2, delay: 0.12 })
  s.on('c_back').seed(14).paint('ice', JADE, LEAF, 0.22)
  // a fan of seven: the middle one is the biggest
  s.crystal([0.0, 1.16, 0.12], [0.03, 1, 0.62], 0.74, 0.092)
  for (const m of [1, -1]) {
    s.crystal([m * 0.09, 1.18, 0.12], [m * 0.52, 1, 0.6], 0.6 - (m < 0 ? 0.06 : 0), 0.076)
    s.crystal([m * 0.14, 1.12, 0.12], [m * 1.05, 0.72, 0.62], 0.47 + (m < 0 ? 0.05 : 0), 0.064)
    s.crystal([m * 0.09, 1.04, 0.13], [m * 0.7, 0.05, 0.9], 0.27, 0.048)
  }
  s.crystal([0.03, 1.0, 0.13], [0.1, 0.25, 1], 0.24, 0.05)
  s.paint('cloth', ROCK, SAND, 0.14).stone([0, 1.13, 0.13], [0.19, 0.15, 0.06], 15)
  // the core: a cut gem in a ring of stone
  s.on('c_core').paint('glow', GEM, MINT, 0.12).crystal([0, 1.12, -0.15], [0, 1, -0.05], 0.13, 0.05, { sides: 6, tip: 0.45, flat: 0.7 })
  s.paint('cloth', ROCK, SAND, 0.14)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5
    s.stone([Math.sin(a) * 0.088, 1.155 + Math.cos(a) * 0.092, -0.138], [0.045, 0.034, 0.03], 8, { rot: [0, 0, -a] })
  }
  s.both(g => {
    g.on('c_cap_r').seed(33).paint('ice', JADE, LEAF, 0.22)
    g.crystal([0.2, 1.31, 0.02], [0.55, 1, 0.12], 0.37, 0.058)
    g.crystal([0.25, 1.3, 0.05], [1.2, 0.8, 0.35], 0.27, 0.047)
    g.crystal([0.16, 1.31, 0.05], [0.12, 1, 0.42], 0.25, 0.042)
    g.on('c_arm_r')
    g.crystal([0.56, 1.36, 0.01], [-0.75, 1, 0.1], 0.23, 0.036)
    g.crystal([0.5, 1.36, 0.03], [-1, 0.9, 0.25], 0.17, 0.03)
    g.crystal([0.61, 1.35, -0.01], [-0.5, 1, -0.05], 0.14, 0.027)
  })
}

// ---- 3 and 4: black rock with lava in the cracks -------------------------------------------
function magma(s: Shape): void {
  s.pair('m_cap_r', { bone: 'upperarm_r', at: [0.225, 1.265, 0], from: 3, to: 3 }).pair('m_arm_r', { bone: 'lowerarm_r', at: [0.45, 1.265, 0], from: 3, delay: 0.05, move: size(1.2) })
  s.pair('m_hand_r', { bone: 'hand_r', at: [0.665, 1.265, -0.008], from: 3, delay: 0.1, move: size(1.2) }).pair('m_shin_r', { bone: 'calf_r', at: [0.135, 0.44, -0.006], from: 3, delay: 0.08, move: size(1.18) })
  s.pair('m_thigh_r', { bone: 'thigh_r', at: [0.135, 0.8, 0], from: 3, delay: 0.12, move: size(1.1) })
  s.piece('m_chest', { bone: 'spine_03', at: [0, 1.16, -0.12], from: 3, move: size(1.1) })
  s.piece('m_core', { bone: 'spine_03', at: [0, 1.17, -0.15], from: 3, move: (o, f) => (size(1.25)(o, f), o.s.multiplyScalar(1 + 0.09 * Math.max(0, Math.sin(f.t * 4.4)) ** 3)) })
  s.piece('m_back', { bone: 'spine_03', at: [0, 1.16, 0.12], from: 3, move: size(0.86) })
  s.piece('m_horn', { bone: 'Head', at: [0, 1.56, 0], from: 3, delay: 0.15, move: size(1.3) })
  s.both((g, side) => {
    g.seed(side > 0 ? 51 : 57)
    const hot = { crack: 0.05, lift: 0.13, core: LAVA_CORE }
    g.on('m_cap_r').paint('cloth', COAL, ASH, 0.2)
    g.stone([0.24, 1.36, 0], [0.165, 0.115, 0.165], 16, { ...hot, rot: [0, 0, 0.25] })
    g.stone([0.385, 1.345, 0], [0.085, 0.055, 0.115], 11, { rot: [0, 0, -0.1] })
    // two chimneys on the shoulder: smoke comes out here
    g.ring([0.2, 1.44, 0.03], [-0.35, 1, 0.3], [{ r: 0.06, h: 0 }, { r: 0.04, h: 0.1 }, { r: 0.022, h: 0.095 }], 7, { jag: 0.12 })
    g.on('m_arm_r')
    g.stone([0.565, 1.345, 0], [0.135, 0.07, 0.105], 14, { ...hot, rot: [0, 0, 0.12] })
    g.stone([0.56, 1.27, -0.09], [0.115, 0.082, 0.05], 12, hot)
    g.stone([0.565, 1.27, 0.09], [0.115, 0.082, 0.05], 12, hot)
    g.blade([0.5, 1.38, 0.02], [-1, 0.62, 0.15], [0.6, 1, 0], 0.22, t => 0.05 * (1 - t) ** 0.8 + 0.002, { thick: 0.7, n: 3, bend: 0.05 })
    g.on('m_hand_r').stone([0.725, 1.31, -0.01], [0.065, 0.04, 0.072], 11, hot)
    g.on('m_shin_r')
    g.stone([0.135, 0.28, -0.085], [0.09, 0.155, 0.065], 14, hot)
    g.stone([0.137, 0.462, -0.105], [0.08, 0.075, 0.065], 11)
    g.stone([0.222, 0.25, 0.0], [0.045, 0.125, 0.075], 10)
    g.blade([0.137, 0.5, -0.13], [0.05, 1, -0.75], [1, 0, 0], 0.13, t => 0.036 * (1 - t) + 0.001, { thick: 0.8, n: 2 })
    g.on('m_thigh_r').stone([0.235, 0.7, -0.02], [0.05, 0.11, 0.09], 12, hot)
    // breast plates left and right of the core
    g.on('m_chest').stone([0.115, 1.2, -0.125], [0.092, 0.085, 0.045], 13, { ...hot, rot: [0, 0.25, 0] })
    // horns: out from the temples, then up and to the front
    g.on('m_horn').paint('cloth', COAL, 0x8a7468, 0.16)
    g.blade([0.088, 1.56, 0.005], [1, 0.42, 0.12], [-0.42, 1, 0], 0.27, t => 0.044 * (1 - t) ** 0.65 + 0.001, { bend: 0.2, lean: 0.05, thick: 0.95, n: 7, off: 0, curl: t => t ** 1.7 })
  })
  s.on('m_core').paint('lava', 0xff5a10, 0xffb040, 0).stone([0, 1.165, -0.155], [0.055, 0.062, 0.04], 12)
  s.on('m_chest').paint('cloth', COAL, ASH, 0.2)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.52
    s.stone([Math.sin(a) * 0.078, 1.165 + Math.cos(a) * 0.084, -0.15], [0.044, 0.032, 0.034], 8, { rot: [0, 0, -a] })
  }
  s.on('m_back').seed(61).paint('cloth', COAL, ASH, 0.2).stone([0, 1.15, 0.12], [0.22, 0.2, 0.085], 18, { crack: 0.055, lift: 0.14, core: LAVA_CORE })
}

const SPINE: [number, number, number, number][] = [[0, 1.36, 0.15, 0.27], [0, 1.25, 0.21, 0.32], [0, 1.1, 0.215, 0.27], [0, 0.98, 0.19, 0.2]]
const ROCKS = 5

/** Lava lifts and falls a little. */
const breathe = (ph: number): Move => (o: Live, f: FormState) => {
  o.s.y *= 1 + 0.09 * Math.sin(f.t * 6 + ph)
  turnX(o, 0.05 * Math.sin(f.t * 4.3 + ph) + f.run * 0.18)
}

// ---- 4: the mountain ------------------------------------------------------------------------------
function king(s: Shape): void {
  s.pair('k_cap_r', { bone: 'clavicle_r', at: [0.24, 1.3, 0], from: 4 })
  s.pair('k_low_r', { bone: 'upperarm_r', at: [0.225, 1.265, 0], from: 4, delay: 0.05 })
  s.piece('k_crown', { bone: 'Head', at: [0, 1.64, 0], from: 4, delay: 0.15 })
  s.both((g, side) => {
    g.seed(side > 0 ? 71 : 77)
    // the shoulders are two volcanoes: a cone of cracked rock, a rim, and a bowl of lava
    const c: P3 = [0.32, 1.43, 0.02], up: P3 = [0.42, 1, 0.42]
    g.on('k_cap_r').paint('cloth', COAL, ASH, 0.22)
    g.stone([0.3, 1.36, 0.01], [0.215, 0.135, 0.2], 18, { crack: 0.06, lift: 0.12, core: LAVA_CORE, rot: [0, 0, -0.35] })
    g.ring(c, up, [{ r: 0.225, h: 0.0 }, { r: 0.165, h: 0.15 }, { r: 0.13, h: 0.25, k: 1 }, { r: 0.098, h: 0.235, k: 0.6 }, { r: 0.085, h: 0.17, k: 0 }], 9, { jag: 0.13 })
    g.paint('lava', LAVA, 0xffb040, 0).ring(c, up, [{ r: 0.104, h: 0.205, k: 0.4 }, { r: 0.05, h: 0.225, k: 0.8 }, { r: 0.001, h: 0.23, k: 1 }], 9)
    // lava runs over the rim, down the outside and the back
    for (const [x, z, l] of [[1, 0.1, 0.24], [0.25, 1, 0.26], [0.1, -1, 0.2]] as const) g.blade([c[0] + 0.1 + x * 0.1, c[1] + 0.22 - x * 0.05, c[2] + 0.02 + z * 0.115], [x * 0.5, -1, z * 0.55], [z, 0, -x], l, t => 0.034 * (1 - t * t) + 0.004, { thick: 0.5, n: 3, off: 0 })
    g.on('k_low_r').paint('cloth', COAL, ASH, 0.2)
    g.stone([0.37, 1.345, 0], [0.1, 0.075, 0.14], 13, { crack: 0.05, lift: 0.12, core: LAVA_CORE })
  })
  // the crown: five rough teeth of rock with light between them
  s.on('k_crown').seed(83).paint('lava', LAVA, HOT, 0).ring([0, 1.625, 0.005], [0, 1, 0.1], [{ r: 0.163, h: -0.02 }, { r: 0.17, h: 0.018 }], 14)
  s.paint('cloth', COAL, 0x6a5a54, 0.2)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, tall = i % 2 ? 0.14 : 0.25 - Math.abs(Math.sin(a / 2)) * 0.05
    s.crystal([Math.sin(a) * 0.162, 1.62 + Math.cos(a) * 0.014, 0.005 - Math.cos(a) * 0.162], [Math.sin(a) * 0.36, 1, -Math.cos(a) * 0.36], tall, 0.047, { sides: 5, tip: 0.5 })
  }
  // the mane of lava: from the crown down the back
  const lick = (name: string, at: P3, dir: P3, len: number, w: number): void => {
    s.on(name).paint('lava', 0xff2402, 0xff7a10, 0).blade(at, dir, [1, 0, 0], len, t => w * (t < 0.25 ? 0.7 + 1.2 * t : ((1 - t) / 0.75) ** 0.8) + 0.002, { thick: 0.55, n: 5, off: 0, lean: -0.16 * len })
  }
  s.piece('k_mane', { bone: 'Head', at: [0, 1.52, 0.08], from: 4, delay: 0.1, move: breathe(0) })
  for (const [x, y, len, w] of [[0, 1.66, 0.4, 0.075], [0.075, 1.6, 0.34, 0.062], [-0.075, 1.6, 0.34, 0.062], [0.045, 1.5, 0.33, 0.062], [-0.045, 1.5, 0.33, 0.062]] as const) lick('k_mane', [x, y, 0.085], [x * 3.4, 0.55 + (y - 1.5) * 3, 1], len, w)
  SPINE.forEach(([x, y, z, len], i) => {
    const n = `k_spine${i}`
    s.piece(n, { bone: 'spine_03', at: [x, y, z], from: 4, delay: 0.12 + i * 0.04, move: breathe(1 + i) })
    lick(n, [x, y, z], [0, 0.95, 1], len * 1.25, 0.075)
    for (const m of [1, -1]) lick(n, [m * 0.07, y - 0.03, z - 0.01], [m * 0.7, 0.8, 1], len * 0.85, 0.055)
  })
  // boulders in orbit
  for (let i = 0; i < ROCKS; i++) {
    const n = `k_rock${i}`
    s.piece(n, {
      bone: 'pelvis', free: true, at: [0, 0.845, 0], from: 4, delay: 0.2 + i * 0.05,
      move: (o, f) => {
        const a = -f.t * 0.7 + (i / ROCKS) * TAU
        o.p.set(Math.sin(a) * 1.02, 0.12 + 0.34 * Math.sin(i * 2.2 + f.t * 0.8), Math.cos(a) * 1.02)
        turnY(o, f.t * 0.9 + i)
        turnZ(o, f.t * 0.5 + i)
      },
    })
    const r = 0.1 + (i % 3) * 0.028
    s.on(n).seed(90 + i).paint('cloth', COAL, ASH, 0.2).stone([0, 0.845, 0], [r, r * 0.85, r * 0.95], 13, { crack: 0.045, lift: 0.12, core: LAVA_CORE })
  }
}
