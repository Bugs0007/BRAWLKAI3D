// GALE in his four forms. 1 TAILWIND: rings and tails of wind. 2 STORMCALLER: thunder bands, floating shoulder blades.
// 3 SKYWING: wings of long wind blades, the scarf is a stream. 4 TEMPEST KING: storm halo, clouds, violet lightning, long hair.
import { both, turnX, turnY, turnZ, type FormBuilder, type Kit, type V } from './form-look'
import { hairdo } from './form-hair'
import { realWing } from './form-wing'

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
    const c = k.chain({ bone: 'pelvis', at: [0.1 * x, 0.9, 0.1], dir: [0.35 * x, -0.75, 0.8], len: 0.7, n: 4, from: 1, to: 2, stiff: 0.34, grav: 1, wave: 0.4, level: 0.6 })
    k.leaf({ dir: c.dir, face: [0.3 * x, 0.4, 1], len: c.len, w: 0.26, thick: 0.1, prof: [0.6, 0.9, 1, 0.95, 0.85, 0.65, 0.36, 0], bend: 0.18, c: [DEEP, SKY, AIR, MIST], kind: 'glass', flat: false, flutter: 0.03, on: c })
  })
  hair(k, 1, 3, [0xdfe8ff, MIST, AIR], 0.9)
}

/** Hair that the wind takes: swept back, fine at the ends. */
const hair = (k: Kit, from: number, to: number, c: readonly number[], size: number): void => hairdo(k, { from, to, c, size: size * 0.86, wide: 1.12, up: 0.28, back: 0.62, bend: -0.2, thick: 0.4 })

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
    // shoulder guards of the thunder: two dark plates with a line of light, and a short horn that sends arcs
    k.piece({ bone: `clavicle_${s}`, at: [0.12 * x, 1.27, 0.01], from: 2, delay: 0.12 })
    for (const [dx, dy, r, len] of [[0.09, -0.015, 0.092, 0.125], [0.02, 0.012, 0.102, 0.12]] as const) {
      k.plate({ at: [dx * x, dy, 0], dir: [x, -0.3, 0], out: [0.3 * x, 1, 0], r: [r, r * 0.95], len, arc: 210, thick: 0.016, c: [NIGHT, DEEP], prof: [0.6, 0.86, 1, 1, 0.9] })
      k.plate({ at: [(dx + len * 0.86) * x, dy - len * 0.26, 0], dir: [x, -0.3, 0], out: [0.3 * x, 1, 0], r: [r * 0.97, r * 0.98], len: 0.018, arc: 204, thick: 0.02, c: VOLT, kind: 'glow', prof: [0.95, 0.95] })
    }
    k.leaf({ at: [0.03 * x, 0.105, 0.01], dir: [0.5 * x, 0.8, 0.5], face: [-0.8 * x, 0.5, 0], len: 0.17, w: 0.085, thick: 0.5, prof: 'lock', bend: -0.2, c: [NIGHT, DEEP, SKY, MIST] })
    k.strip({ at: [0.05 * x, 0.1, 0], dir: [x, 0.8, 0.25], face: [0, 0.3, 1], len: 0.42, w: 0.2, prof: [1, 1], c: [VOLT, SPARK], kind: 'bolt' })
    k.piece({ bone: `lowerarm_${s}`, at: [0.37 * x, 1.245, 0], from: 2 })
    k.strip({ at: [0, 0.03, 0], dir: [x, 0, 0], face: [0, 0, 1], len: 0.34, w: 0.26, prof: [1, 1], c: [SPARK], kind: 'bolt' })
  })
}

function skywing(k: Kit): void {
  // a falcon: long narrow hands, white with the sky in the ends
  realWing(k, {
    from: 3, to: 3, len: 1.42, w: 0.165, count: [9, 8, 3], arm: [0.23, 0.38, 0.26], open: [58, 32, 8], back: [28, 2, 24], fan: [34, -60], inner: 0.42, beat: 36, flesh: 0x9fc0dc,
    hand: { c: [0x7fb4dc, 0xd8f0ff, 0xffffff, 0x9fdcf8, SKY, DEEP], vane: 'swift', shaft: 0x6aa8d8 },
    mid: { c: [0x86b8dc, 0xe4f6ff, 0xffffff, AIR, SKY] },
    cover: [{ c: [0x9cc6e4, 0xe8f8ff, 0xffffff] }, { c: [0x8ab8dc, 0xd4eefc, 0xf4fcff] }, { c: [SKY, 0x9ad8f4, 0xdcf4ff] }],
  })
  // the scarf is a stream of wind
  const c = k.chain({ bone: 'neck_01', at: [0.08, 1.3, 0.09], dir: [0.3, 0.05, 1], len: 1.25, n: 7, from: 3, to: 3, stiff: 0.22, grav: 0.3, wave: 0.55, level: 0.8 })
  k.leaf({ dir: c.dir, face: [0.2, 1, 0.1], len: c.len, w: 0.10, thick: 0.1, prof: [0.45, 0.7, 0.9, 1, 0.9, 0.72, 0.42, 0], c: [DEEP, SKY, AIR, MIST], kind: 'glass', flat: false, flutter: 0.03, on: c })
}

function tempest(k: Kit): void {
  // the storm falcon: night at the shoulder, violet light at the ends, lightning along the longest feathers
  realWing(k, {
    from: 4, len: 1.55, w: 0.19, count: [9, 8, 3], arm: [0.25, 0.42, 0.28], open: [60, 34, 10], back: [28, 2, 26], fan: [38, -60], inner: 0.45, beat: 34, delay: 0.1, flesh: NIGHT,
    hand: { c: [NIGHT, 0x2c2a78, 0x5a40d8, VIOLET, LILAC, WHITE], vane: 'swift', shaft: LILAC },
    mid: { c: [NIGHT, 0x2a2a70, 0x4c3cc0, 0x8a68ff] },
    cover: [{ c: [NIGHT, 0x30306e, STORM] }, { c: [0x141a40, 0x2c2e66, 0x6a68a8] }, { c: [0x141a40, 0x3a3a7a, 0x9a98d0] }],
    tip: (x, i, len) => {
      if (i < 9 && i % 3 === 1) k.strip({ at: [0.05 * x, 0, 0.03], dir: [x, 0, 0], face: [0, 0, 1], len: len * 1.05, w: 0.26, prof: [1, 1], c: [LILAC], kind: 'bolt' })
    },
  })
  // the crown of the storm: a thin broken ring behind his head that turns with sparks
  const at: V = [0, 1.55, 0.2]
  k.piece({ bone: 'Head', at, from: 4, upright: 0.7, move: (o, s) => turnZ(o, -s.t * (0.7 + s.hit * 3 + s.wind * 4)) })
  for (let i = 0; i < 3; i++) k.ring({ axis: [0, 0, 1], r: 0.29, tube: 0.02, squash: 0.6, from: i * 120, to: i * 120 + 92, c: [NIGHT, VIOLET, LILAC], kind: 'glow' })
  k.piece({ bone: 'Head', at, from: 4, upright: 0.7, delay: 0.08, move: (o, s) => turnZ(o, s.t * 0.9) })
  for (let i = 0; i < 4; i++) k.ring({ axis: [0, 0, 1], r: 0.235, tube: 0.008, from: i * 90, to: i * 90 + 50, c: VOLT, kind: 'glow' })
  k.card({ face: [0, 0, 1], size: 1.0, c: 0x6a48ff, power: 0.4 })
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
