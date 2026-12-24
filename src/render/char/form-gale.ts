// GALE in his four forms. 1 TAILWIND: rings and tails of wind. 2 STORMCALLER: thunder bands, floating shoulder blades.
// 3 SKYWING: wings of long wind blades, the scarf is a stream. 4 TEMPEST KING: storm halo, clouds, violet lightning, long hair.
import { both, turnX, turnY, turnZ, type FormBuilder, type Kit, type V } from './form-look'

const MIST = 0xe8fbff, AIR = 0x9fe6f6, SKY = 0x4fb4e8, DEEP = 0x1c4fa8, NIGHT = 0x1a2350, VOLT = 0xffe45a, SPARK = 0xbfd4ff
const VIOLET = 0x7a4cff, LILAC = 0xc9b0ff, STORM = 0x4a4a78, WHITE = 0xf4f0ff

function wind(k: Kit): void {
  both((x, s) => {
    // arcs that run around the forearm and the shin, two against each other
    ;[0, 1].forEach(i => {
      k.piece({ bone: `lowerarm_${s}`, at: [(0.41 + i * 0.09) * x, 1.245, 0], from: 1, to: 3, delay: i * 0.08, move: (o, st) => turnX(o, x * (st.t * (7 + i * 2) * (i ? 1 : -1) + i * 2)) })
      k.ring({ axis: [x, 0.28 - i * 0.5, 0.15], r: 0.105 - i * 0.012, tube: 0.017, squash: 1.5, from: 0, to: 235, c: [SKY, AIR, MIST], kind: 'glow' })
      k.piece({ bone: `calf_${s}`, at: [0.098 * x, 0.34 - i * 0.12, 0], from: 1, to: 3, delay: 0.05 + i * 0.08, move: (o, st) => turnY(o, x * (st.t * (6 + i * 2) * (i ? 1 : -1) + i * 2)) })
      k.ring({ axis: [0.2, 1, i ? 0.25 : -0.25], r: 0.135 - i * 0.015, tube: 0.019, squash: 1.5, from: 0, to: 235, c: [SKY, AIR, MIST], kind: 'glow' })
    })
    // coat tails of wind, always lifted
    const c = k.chain({ bone: 'pelvis', at: [0.1 * x, 0.9, 0.1], dir: [0.42 * x, 0.12, 1], len: 0.72, n: 4, from: 1, to: 2, stiff: 0.34, grav: 0, wave: 0.5, level: 0.6 })
    k.leaf({ dir: c.dir, face: [0.3 * x, 1, 0], len: c.len, w: 0.2, thick: 0.1, prof: [0.3, 0.75, 1, 0.95, 0.8, 0.55, 0.3, 0], bend: 0.18, c: [DEEP, SKY, AIR, MIST], kind: 'glass', flat: false, flutter: 0.03, on: c })
  })
  hair(k, 1, 3, [0xdfe8ff, MIST, AIR], 0.9)
}

const LOCKS: [V, V, number, number][] = [
  [[0, 0.2, 0], [0.1, 1, 0.45], 0.46, 0.2], [[0.065, 0.19, 0], [0.62, 1, 0.3], 0.36, 0.17], [[-0.065, 0.19, 0], [-0.62, 1, 0.3], 0.39, 0.17],
  [[0.03, 0.17, 0.07], [0.22, 0.8, 0.9], 0.47, 0.2], [[-0.05, 0.14, 0.08], [-0.45, 0.6, 1], 0.42, 0.19], [[0.08, 0.13, 0.06], [0.8, 0.5, 0.9], 0.36, 0.17], [[0, 0.09, 0.09], [0.1, 0.2, 1], 0.36, 0.19],
]
function hair(k: Kit, from: number, to: number, c: readonly number[], size: number): void {
  k.piece({ bone: 'Head', at: [0, 1.4, 0], from, to, move: (o, s) => turnX(o, s.run * 0.4) })
  for (const [at, dir, len, w] of LOCKS) k.leaf({ at, dir, face: [0, -dir[2], dir[1]], len: len * size * 0.92, w: w * size * 1.3, thick: 0.34, prof: [0.8, 1, 0.98, 0.86, 0.66, 0.4, 0.18, 0], bend: -0.18, sweep: at[0] * -2, c, flutter: 0.03, segs: 5 })
}

function stormcaller(k: Kit): void {
  const band = (axis: V, r: number): void => {
    k.ring({ axis, r, tube: 0.024, squash: 1.5, c: NIGHT })
    k.ring({ axis, r: r + 0.016, tube: 0.0115, squash: 1.3, c: VOLT, kind: 'glow' })
  }
  both((x, s) => {
    k.piece({ bone: `upperarm_${s}`, at: [0.27 * x, 1.245, 0], from: 2, delay: 0.06 })
    band([1, 0, 0], 0.062)
    k.piece({ bone: `lowerarm_${s}`, at: [0.53 * x, 1.245, 0], from: 2, delay: 0.1 })
    band([1, 0, 0], 0.052)
    k.leaf({ at: [0, 0.055, 0], dir: [-x, 0.5, 0], face: [0, 0, 1], len: 0.17, w: 0.06, thick: 0.4, prof: 'shard', c: [NIGHT, DEEP, VOLT], flat: true })
    k.piece({ bone: `calf_${s}`, at: [0.098 * x, 0.14, 0.004], from: 2, delay: 0.14 })
    band([0, 1, 0], 0.068)
    // two blades float over each shoulder
    ;[0, 1].forEach(i => {
      k.piece({ bone: 'spine_03', at: [(0.27 + i * 0.05) * x, 1.4 - i * 0.13, 0.06 + i * 0.05], from: 2, to: 2, delay: 0.12 + i * 0.06, move: (o, st) => {
        o.p.y = Math.sin(st.t * 2.3 + i * 1.4 + x) * 0.018 + st.wind * 0.05
        o.p.x = x * st.hit * 0.05
        turnZ(o, x * (0.06 * Math.sin(st.t * 1.7 + i) + st.hit * 0.25))
      } })
      k.leaf({ at: [-0.12 * x, -0.05, 0], dir: [x, 0.95 - i * 0.75, 0.25], face: [-0.7 * x, 1, 0], len: 0.44 - i * 0.07, w: 0.15, thick: 0.24, prof: 'shard', bend: 0.2, c: [NIGHT, DEEP, SKY, MIST], flat: true })
      k.leaf({ at: [-0.09 * x, -0.022, 0], dir: [x, 0.95 - i * 0.75, 0.25], face: [-0.7 * x, 1, 0], len: 0.33 - i * 0.06, w: 0.035, thick: 0.6, prof: 'blade', bend: 0.2, c: [VOLT, 0xfff6c0], kind: 'glow', ink: false })
      k.strip({ at: [-0.1 * x, -0.09, 0], dir: [x, 0.95 - i * 0.75, 0.25], face: [0, 0.3, 1], len: 0.5, w: 0.22, prof: [1, 1], c: [VOLT, SPARK], kind: 'bolt' })
    })
    k.piece({ bone: `lowerarm_${s}`, at: [0.37 * x, 1.245, 0], from: 2 })
    k.strip({ at: [0, 0.03, 0], dir: [x, 0, 0], face: [0, 0, 1], len: 0.34, w: 0.26, prof: [1, 1], c: [SPARK], kind: 'bolt' })
  })
}

function skywing(k: Kit): void {
  k.wing({
    at: [0.075, 1.2, 0.13], from: 3, to: 3, arm: [0.2, 0.16], open: [42, 20], shut: [58, 0], small: 0.8, back: [14, 34], beat: 34,
    bones: (part, x) => k.leaf({ dir: [x, 0, 0], face: [0, 0, 1], len: part ? 0.2 : 0.23, w: 0.075, thick: 0.7, prof: 'shard', c: [DEEP, SKY], flat: true }),
    feathers: ([[2, 0, 64, -44, 0.92], [2, 0, 42, -53, 1.08], [2, 0, 21, -62, 1.06], [1, 0.6, 1, -70, 0.92], [1, 0.1, -20, -78, 0.76], [0, 0.6, -42, -86, 0.58]] as const).map(([on, u, open, shut, len], i) => ({
      on, u, open, shut, z: 0.012 * i,
      draw: (x: 1 | -1) => {
        k.leaf({ at: [0.03 * x, 0, 0], dir: [x, 0, 0], face: [0, 0, 1], len, w: 0.15, thick: 0.13, prof: [0.3, 0.75, 1, 0.98, 0.86, 0.66, 0.38, 0], bend: 0.1, sweep: -0.17, c: [DEEP, SKY, AIR, MIST], kind: 'glass', segs: 7 })
      },
    })),
  })
  // the scarf is a stream of wind
  const c = k.chain({ bone: 'neck_01', at: [0.08, 1.3, 0.09], dir: [0.3, 0.05, 1], len: 1.7, n: 8, from: 3, to: 4, stiff: 0.22, grav: 0.3, wave: 0.55, level: 0.8 })
  k.leaf({ dir: c.dir, face: [0.2, 1, 0.1], len: c.len, w: 0.16, thick: 0.1, prof: [0.45, 0.7, 0.9, 1, 0.9, 0.72, 0.42, 0], c: [DEEP, SKY, AIR, MIST], kind: 'glass', flat: false, flutter: 0.03, on: c })
}

function tempest(k: Kit): void {
  const at: V = [0, 1.36, 0.28]
  // halo: a ring, six curved blades that turn, small ticks that turn back
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.6, move: (o, s) => turnZ(o, -s.t * (0.9 + s.hit * 3 + s.wind * 4)) })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, d: V = [Math.cos(a), Math.sin(a), 0]
    k.leaf({ at: [d[0] * 0.33, d[1] * 0.33, 0], dir: [d[0] + d[1] * 0.55, d[1] - d[0] * 0.55, 0], face: [0, 0, 1], len: 0.46, w: 0.14, thick: 0.2, prof: 'shard', sweep: 0.3, c: [NIGHT, VIOLET, LILAC, WHITE], kind: 'glass', segs: 5 })
  }
  k.piece({ bone: 'spine_03', at, from: 4, upright: 0.6, delay: 0.08, move: (o, s) => turnZ(o, s.t * 0.6) })
  k.ring({ axis: [0, 0, 1], r: 0.34, tube: 0.025, c: NIGHT, squash: 0.8 })
  k.ring({ axis: [0, 0, 1], r: 0.3, tube: 0.011, c: LILAC, kind: 'glow' })
  for (let i = 0; i < 4; i++) k.ring({ axis: [0, 0, 1], r: 0.235, tube: 0.012, from: i * 90, to: i * 90 + 55, c: VOLT, kind: 'glow' })
  k.card({ face: [0, 0, 1], size: 1.2, c: 0x6a48ff, power: 0.5 })
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    k.strip({ at: [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.03], dir: [Math.cos(a + 1.9), Math.sin(a + 1.9), 0], face: [0, 0, 1], len: 0.52, w: 0.32, prof: [1, 1], c: [LILAC], kind: 'bolt' })
  }
  // small thunder clouds at the hips
  both(x => {
    k.piece({ bone: 'pelvis', at: [0.42 * x, 0.92, 0.2], from: 4, delay: 0.16, move: (o, s) => {
      o.p.set(Math.sin(s.t * 0.9 + x) * 0.03, Math.sin(s.t * 1.7 + x) * 0.03, Math.cos(s.t * 0.9) * 0.03)
    } })
    ;([[0, 0, 0, 0.12], [0.11, -0.02, 0.02, 0.085], [-0.1, -0.015, 0.03, 0.09], [0.03, 0.07, 0.02, 0.085], [-0.05, 0.05, -0.05, 0.07]] as const).forEach(([a, b, c, r]) => k.chunk({ at: [a * x, b, c], size: [r, r * 0.8, r * 0.85], rough: 0, detail: 1, flat: false, c: [NIGHT, STORM, 0x9a98c8] }))
    k.strip({ at: [0, -0.04, 0], dir: [0.12 * x, -1, 0], face: [0, 0, 1], len: 0.5, w: 0.24, prof: [1, 1], c: [LILAC, WHITE], kind: 'bolt' })
  })
  // horns of the king and long glowing hair
  k.piece({ bone: 'Head', at: [0, 1.56, 0], from: 4, delay: 0.1 })
  both(x => k.leaf({ at: [0.105 * x, 0.02, -0.045], dir: [0.55 * x, 1, 0.35], face: [x, -0.5, 0], len: 0.27, w: 0.05, thick: 0.8, prof: 'spike', bend: -0.25, c: [NIGHT, VIOLET, VOLT], flat: true }))
  ;[-2, -1, 0, 1, 2].forEach(i => {
    const len = 1.2 - Math.abs(i) * 0.15
    const c = k.chain({ bone: 'Head', at: [i * 0.04, 1.6 - Math.abs(i) * 0.03, 0.07], dir: [i * 0.18, 0.3 - Math.abs(i) * 0.12, 1], len, n: 5, from: 4, stiff: 0.24, grav: 0.4, wave: 0.42, level: 0.7 })
    k.leaf({ dir: c.dir, face: [i * 0.3, 1, -0.4], len, w: 0.16, thick: 0.3, prof: [0.7, 1, 0.95, 0.85, 0.7, 0.5, 0.26, 0], c: [WHITE, LILAC, VIOLET, 0x4a2ad0], kind: 'glow', flutter: 0.02, on: c })
  })
}

export const galeForm: FormBuilder = {
  tint: [
    { hair: 0xeafaff, hairMix: 0.6, eye: 0x9ff0ff, glow: 0xbff4ff },
    { hair: 0xdce8ff, hairMix: 0.7, eye: 0xffe45a, glow: 0xffe45a },
    { hair: 0xeafcff, hairMix: 0.85, eye: 0xc0ffff, glow: 0xaef0ff },
    { hair: 0xe0d0ff, eye: 0xd8b8ff, glow: 0xa88aff },
  ],
  build: k => {
    wind(k)
    stormcaller(k)
    skywing(k)
    tempest(k)
    hair(k, 4, 4, [WHITE, LILAC, VIOLET], 0.95)
  },
}
