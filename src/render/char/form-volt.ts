// VOLT in his four forms. 1 CHARGED: arcs on the arms and shins, hair that glows. 2 OVERLOAD: tesla coils on the shoulders and forearms.
// 3 THUNDERBIRD: wings of hard light, a tail of bolts. 4 STORM GOD: golden thunder, a ring of seven drums behind him.
import { both, turnX, turnY, turnZ, type FormBuilder, type Kit, type V } from './form-look'
import { hairdo } from './form-hair'
import { realWing } from './form-wing'

const NAVY = 0x14182c, STEEL = 0x39415e, GOLD = 0xf2b51e, PALE = 0xfff3b0, BLUE = 0x3a6cf0, SKY = 0x7fd0ff, ICE = 0xdff6ff, AMBER = 0xe07a10

function charged(k: Kit): void {
  both((x, s) => {
    k.piece({ bone: `lowerarm_${s}`, at: [0.38 * x, 1.245, 0], from: 1, to: 3, move: (o, st) => turnX(o, st.t * 9 * x) })
    for (let i = 0; i < 3; i++) k.strip({ at: [0, Math.cos(i * 2.1) * 0.07, Math.sin(i * 2.1) * 0.07], dir: [x, 0.08, 0], face: [0, Math.cos(i * 2.1), Math.sin(i * 2.1)], len: 0.3, w: 0.17, prof: [1, 1], c: [SKY, ICE], kind: 'bolt' })
    k.piece({ bone: `calf_${s}`, at: [0.098 * x, 0.36, 0], from: 1, to: 4, delay: 0.05, move: (o, st) => turnY(o, st.t * 8 * x) })
    for (let i = 0; i < 2; i++) k.strip({ at: [Math.cos(i * 3.1) * 0.08, 0, Math.sin(i * 3.1) * 0.08], dir: [0, -1, 0], face: [Math.cos(i * 3.1), 0, Math.sin(i * 3.1)], len: 0.34, w: 0.2, prof: [1, 1], c: [SKY, ICE], kind: 'bolt' })
  })
  spikes(k, 1, 3, [GOLD, 0xffd94a, PALE], 0.85)
}

/** Hair that stands in hard spikes, as if a charge pulls at it. */
const spikes = (k: Kit, from: number, to: number, c: readonly number[], size: number): void => hairdo(k, { from, to, c, size: size * 0.95, wide: 1.3, prof: [0.9, 1, 0.9, 0.74, 0.55, 0.34, 0.15, 0], up: 0.5, back: 0.3, bend: -0.06, thick: 0.6, flutter: 0 })

function overload(k: Kit): void {
  both((x, s) => {
    // a coil on the shoulder: a dark foot, copper rings, a ball that sends arcs
    k.piece({ bone: 'spine_03', at: [0.2 * x, 1.3, 0.03], from: 2, to: 4, delay: 0.05, move: (o, st) => {
      turnZ(o, -x * (0.12 + st.hit * 0.2))
      o.p.y = Math.sin(st.t * 3 + x) * 0.006
    } })
    k.plate({ dir: [0.35 * x, 1, 0], out: [x, 0, 0], r: [0.1, 0.07], len: 0.05, arc: 360, thick: 0.03, c: [NAVY, STEEL], flat: true })
    for (let i = 0; i < 4; i++) k.ring({ at: [(0.035 + i * 0.012) * x, 0.055 + i * 0.034, 0], axis: [0.35 * x, 1, 0], r: 0.066 - i * 0.008, tube: 0.014, c: i % 2 ? GOLD : AMBER })
    k.chunk({ at: [0.088 * x, 0.215, 0], size: [0.045, 0.045, 0.045], rough: 0, detail: 1, flat: false, c: [ICE, SKY], kind: 'glow' })
    for (let i = 0; i < 3; i++) k.strip({ at: [0.088 * x, 0.215, 0], dir: [(0.9 - i * 0.7) * x, 0.8 - i * 0.2, i - 1], face: [0, 0.2, 1], len: 0.36, w: 0.2, prof: [1, 1], c: [ICE, SKY], kind: 'bolt' })
    // forearm coils
    k.piece({ bone: `lowerarm_${s}`, at: [0.42 * x, 1.245, 0], from: 2, delay: 0.1 })
    for (let i = 0; i < 4; i++) k.ring({ at: [i * 0.034 * x, 0, 0], axis: [x, 0, 0], r: 0.064 - i * 0.003, tube: 0.012, c: i % 2 ? GOLD : AMBER })
    k.leaf({ at: [0.02 * x, 0.06, 0.01], dir: [-x, 0.55, 0], face: [0, 0, 1], len: 0.2, w: 0.075, thick: 0.35, prof: 'shard', c: [NAVY, BLUE, ICE], flat: true })
    // a zigzag blade on the shin
    k.piece({ bone: `calf_${s}`, at: [0.098 * x, 0.36, -0.05], from: 2, delay: 0.14 })
    k.leaf({ at: [0, -0.18, -0.02], dir: [0.12 * x, 1, -0.12], face: [0, 0.1, -1], len: 0.36, w: 0.11, thick: 0.3, prof: 'shard', c: [NAVY, STEEL, GOLD], flat: true })
    k.leaf({ at: [0, -0.12, -0.045], dir: [0.12 * x, 1, -0.12], face: [0, 0.1, -1], len: 0.24, w: 0.03, thick: 0.5, prof: 'blade', c: [SKY, ICE], kind: 'glow', ink: false })
  })
}

/** Wings of hard golden blades, white blue at the tips, with a line of light in each one. */
function thunderbird(k: Kit): void {
  realWing(k, {
    from: 3, to: 3, len: 1.3, w: 0.19, count: [8, 7, 3], open: [58, 34, 12], fan: [40, -62], beat: 40, flesh: NAVY,
    hand: { c: [0x5a3608, 0x9a620c, 0xc98a14, 0xe8b030, 0xf6d478, 0xc8ecff], kind: 'glow', vane: 'steel', shaft: ICE, flutter: 0 },
    mid: { c: [0x4a2c08, 0x8a560c, 0xc08212, 0xdca428], kind: 'glow', vane: 'steel', shaft: PALE, flutter: 0 },
    cover: [{ c: [NAVY, AMBER, GOLD], vane: 'steel', ink: true }, { c: [NAVY, STEEL, 0x6a769c], vane: 'steel', ink: true }],
    tuft: { c: [NAVY, STEEL, 0x6a769c], vane: 'steel', ink: true },
    // an armoured front edge with a line of light
    extra: (i, x, len) => {
      k.plate({ at: [0.02 * x, 0.012, 0], dir: [x, 0, 0], out: [0, 1, 0], r: [[0.066, 0.056, 0.042][i]!, [0.056, 0.042, 0.022][i]!], len: len * 0.94, arc: 200, thick: 0.014, c: [NAVY, STEEL], flat: true, prof: [0.8, 1, 1, 1, 0.7] })
      k.plate({ at: [len * 0.5 * x, 0.02, 0], dir: [x, 0, 0], out: [0, 1, 0], r: [[0.07, 0.056, 0.038][i]!, [0.064, 0.048, 0.03][i]!], len: len * 0.36, arc: 40, thick: 0.014, c: [SKY, ICE], kind: 'glow', prof: [0.6, 1, 1, 1, 0.3] })
    },
    tip: (x, i, len) => {
      if (i < 8 && i % 3 === 1) k.strip({ at: [0.05 * x, 0, 0.03], dir: [x, 0, 0], face: [0, 0, 1], len, w: 0.26, prof: [1, 1], c: [ICE], kind: 'bolt' })
    },
  })
  const c = k.chain({ bone: 'pelvis', at: [0, 0.92, 0.11], dir: [0, 0.05, 1], len: 1.2, n: 6, from: 3, to: 3, stiff: 0.26, grav: 1, wave: 0.4, level: 0.7 })
  k.leaf({ dir: c.dir, face: [0, 1, 0], len: c.len, w: 0.09, thick: 0.3, prof: [0.5, 0.8, 1, 0.8, 1, 0.6, 0.8, 0], c: [GOLD, PALE, SKY, ICE], kind: 'glow', on: c })
}

function stormGod(k: Kit): void {
  const at: V = [0, 1.38, 0.32], R = 0.58
  // the ring of drums: a golden hoop and seven drums that beat one after the other
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.7, move: (o, s) => turnZ(o, s.t * (0.35 + s.hit * 2.4 + s.wind * 3)) })
  k.ring({ axis: [0, 0, 1], r: R, tube: 0.022, c: GOLD })
  k.ring({ axis: [0, 0, 1], r: R - 0.035, tube: 0.009, c: ICE, kind: 'glow' })
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2, d: V = [Math.cos(a) * R, Math.sin(a) * R, 0]
    k.plate({ at: [d[0], d[1], -0.06], dir: [0, 0, 1], out: [1, 0, 0], r: [0.112, 0.112], len: 0.12, arc: 360, thick: 0.03, c: [AMBER, NAVY, AMBER] })
    k.ring({ at: [d[0], d[1], -0.062], axis: [0, 0, 1], r: 0.108, tube: 0.018, c: GOLD })
    k.chunk({ at: [d[0], d[1], -0.05], size: [0.1, 0.1, 0.02], rough: 0, detail: 1, flat: false, c: [PALE, ICE], kind: 'glow' })
    k.chunk({ at: [d[0], d[1], 0.05], size: [0.112, 0.112, 0.022], rough: 0, detail: 1, flat: false, c: [NAVY, STEEL] })
    // three commas on the skin of the drum
    for (let j = 0; j < 3; j++) k.leaf({ at: [d[0] + Math.cos(j * 2.09) * 0.03, d[1] + Math.sin(j * 2.09) * 0.03, -0.075], dir: [Math.cos(j * 2.09 + 1.5), Math.sin(j * 2.09 + 1.5), 0], face: [0, 0, -1], len: 0.075, w: 0.034, thick: 0.2, prof: 'flame', sweep: 0.4, c: [NAVY, NAVY], ink: false })
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4
    k.strip({ at: [Math.cos(a) * R, Math.sin(a) * R, 0], dir: [Math.cos(a + 0.6), Math.sin(a + 0.6), 0], face: [0, 0, 1], len: 0.6, w: 0.36, prof: [1, 1], c: [PALE, ICE], kind: 'bolt' })
  }
  k.card({ face: [0, 0, 1], size: 1.7, c: 0xffb020, power: 0.35 })
  both((x, s) => {
    // a mantle of golden bolts from the shoulders
    for (let i = 0; i < 2; i++) {
      const c = k.chain({ bone: 'spine_03', at: [(0.09 + i * 0.09) * x, 1.27, 0.11], dir: [(0.15 + i * 0.2) * x, -1, 0.55], len: 1.15 - i * 0.15, n: 6, from: 4, stiff: 0.3, grav: 4, wave: 0.22, level: 0.7 })
      k.leaf({ dir: c.dir, face: [0.2 * x, 1, 0.3], len: c.len, w: 0.17, thick: 0.1, prof: [0.8, 1, 0.98, 0.92, 0.84, 0.7, 0.45, 0], c: [AMBER, GOLD, PALE, ICE], kind: 'glow', on: c })
    }
    k.piece({ bone: `lowerarm_${s}`, at: [0.38 * x, 1.245, 0], from: 4, move: (o, st) => turnX(o, st.t * 11 * x) })
    for (let i = 0; i < 3; i++) k.strip({ at: [0, Math.cos(i * 2.1) * 0.08, Math.sin(i * 2.1) * 0.08], dir: [x, 0.08, 0], face: [0, Math.cos(i * 2.1), Math.sin(i * 2.1)], len: 0.36, w: 0.24, prof: [1, 1], c: [PALE, ICE], kind: 'bolt' })
  })
  // a crown of two bolts
  k.piece({ bone: 'Head', at: [0, 1.56, 0], from: 4, delay: 0.1 })
  both(x => {
    k.leaf({ at: [0.1 * x, 0.02, -0.05], dir: [0.9 * x, 0.8, 0.1], face: [0, 0, 1], len: 0.17, w: 0.06, thick: 0.6, prof: 'shard', c: [NAVY, GOLD], flat: true })
    k.leaf({ at: [0.18 * x, 0.1, -0.045], dir: [0.15 * x, 1, 0.1], face: [0, 0, 1], len: 0.24, w: 0.055, thick: 0.6, prof: 'spike', c: [GOLD, PALE, ICE], flat: true })
  })
}

export const voltForm: FormBuilder = {
  tint: [
    { hair: 0xffe06a, hairMix: 0.5, eye: 0x9fe6ff, glow: 0xbfeaff },
    { hair: 0xffeb9a, hairMix: 0.65, eye: 0xdff6ff, glow: 0xaee0ff },
    { hair: 0xfff3b0, hairMix: 0.8, eye: 0xffffff, glow: 0xdff6ff },
    { hair: 0xffffff, hairMix: 0.85, eye: 0xffd84a, glow: 0xffd84a },
  ],
  build: k => {
    charged(k)
    overload(k)
    thunderbird(k)
    stormGod(k)
    spikes(k, 4, 4, [GOLD, PALE, 0xffffff], 1.15)
  },
}
