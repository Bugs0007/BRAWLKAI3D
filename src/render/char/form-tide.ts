// The body of TIDE in her four power-up forms: water ribbons, ice armour, ice crown with wings and cape, and the sea serpent.
// How pieces work: form-look.ts. The shapes: form-geo.ts. Rest space of public/models/tide.glb.
import * as THREE from 'three/webgpu'
import { Shape, V, type P3 } from './form-geo'
import { turnX, turnY, turnZ, type ChainDef, type FormBuilder, type FormState, type Kit, type Live, type Move } from './form-look'

// the ice goes from deep sea blue at the root to near white at the edge
const DEEP = 0x0f5cc0, ICE = 0x2f9cec, PALE = 0x74ccff, SNOW = 0xbcecff, WATER = 0x2f9ff0, GLOW = 0x6fd6ff, GOLD = 0xffd98a
const TAU = Math.PI * 2

/** The last form makes everything bigger. */
const big = (k: number): Move => (o, s) => void o.s.multiplyScalar(s.level >= 4 ? k : 1)

/** Wing blades: the way an open blade points, its length and half width, and the way it hangs when the wing is shut. */
const BLADES: { open: P3; shut: P3; len: number; w: number }[] = [
  { open: [0.5, 0.86, 0.3], shut: [0.62, 0.42, 0.56], len: 0.98, w: 0.09 },
  { open: [0.84, 0.52, 0.34], shut: [0.7, -0.05, 0.54], len: 1.12, w: 0.105 },
  { open: [0.96, 0.12, 0.34], shut: [0.6, -0.48, 0.46], len: 1.02, w: 0.105 },
  { open: [0.9, -0.28, 0.32], shut: [0.6, -0.72, 0.34], len: 0.84, w: 0.095 },
  { open: [0.68, -0.66, 0.28], shut: [0.5, -0.86, 0.2], len: 0.62, w: 0.08 },
]
const OPEN = BLADES.map(x => V(x.open).normalize()), SHUT = BLADES.map(x => V(x.shut).normalize())
const root = (i: number): P3 => [0.05, 1.17 - i * 0.022, 0.085 + i * 0.006]
const SERPENT = 26, SEG = 0.2
const SHARDS = 4

export const tideForm: FormBuilder = {
  tint: [
    { hair: 0x2f9be8, hairMix: 0.35, eye: 0x8fe4ff, eyeMix: 0.8, glow: 0x6fd6ff, glowMix: 1 },
    { hair: 0x62bff2, hairMix: 0.5, eye: 0xb4ecff, eyeMix: 1, glow: 0x9fe4ff, glowMix: 1 },
    { hair: 0xbfe9ff, hairMix: 0.75, eye: 0xd8f6ff, eyeMix: 1, glow: 0xbfefff, glowMix: 1 },
    { hair: 0xd8f4ff, hairMix: 0.85, eye: 0xffffff, eyeMix: 1, glow: 0x7fdcff, glowMix: 1 },
  ],
  build: k => {
    const s = new Shape(k)
    water(s)
    armour(s)
    wings(s)
    crown(s)
    cape(s, k)
    halo(s)
    serpent(s)
    shards(s)
    s.flush()
  },
}

// ---- 1: water round the arms and hips, light in the hair ----------------------
function water(s: Shape): void {
  for (const [sd, m] of [['r', 1], ['l', -1]] as const) {
    const n = `flow_${sd}`
    s.piece(n, { bone: `lowerarm_${sd}`, at: [m * 0.319, 1.195, 0], from: 1, move: (o, f) => (turnX(o, f.t * 4.2), big(1.2)(o, f)) })
    for (const ph of [0, 0.5]) s.coil(n, [m, 0, 0], t => ({ a: (ph + t * 1.15) * TAU, h: -0.02 + t * 0.2, r: 0.088 + 0.03 * Math.sin(t * Math.PI), w: 0.03 * Math.sin(Math.PI * t) ** 0.8 + 0.001 }), 22, ph ? GLOW : WATER)
    const u = `flow2_${sd}`
    s.piece(u, { bone: `upperarm_${sd}`, at: [m * 0.124, 1.195, 0], from: 1, to: 1, move: (o, f) => turnX(o, -f.t * 3.1) })
    s.coil(u, [m, 0, 0], t => ({ a: -t * 1.2 * TAU, h: 0.03 + t * 0.17, r: 0.092, w: 0.024 * Math.sin(Math.PI * t) + 0.001 }), 20, WATER)
  }
  s.piece('hip', { bone: 'pelvis', at: [0, 0.8, 0.01], from: 1, to: 3, move: (o, f) => (turnY(o, f.t * 2.4), big(1.2)(o, f)) })
  s.coil('hip', [0.16, 1, 0.1], t => ({ a: t * 0.86 * TAU, h: 0.05 * Math.sin(t * TAU), r: 0.33 + 0.07 * t, w: 0.055 * Math.sin(Math.PI * t) ** 0.7 + 0.001 }), 34, WATER)
  s.piece('hip2', { bone: 'pelvis', at: [0, 0.72, 0.01], from: 1, to: 3, delay: 0.08, move: (o, f) => (turnY(o, -f.t * 1.7), big(1.2)(o, f)) })
  s.coil('hip2', [-0.2, 1, 0.05], t => ({ a: -t * 0.7 * TAU, h: 0.05 * Math.sin(t * TAU + 1), r: 0.4 + 0.04 * t, w: 0.034 * Math.sin(Math.PI * t) ** 0.7 + 0.001 }), 28, GLOW)
  // the end of the ponytail turns into light
  s.piece('pony', { bone: 'Head', hang: 'spr_pony_5', at: [0, 1.275, 0.271], from: 1, move: big(1.4) })
  s.on('pony').seed(4).paint('glow', 0x2a9cf0, 0xb8f0ff, 0.1)
  s.crystal([0, 1.31, 0.271], [0, -1, 0.05], 0.27, 0.052, { sides: 5, tip: 0.62 })
  s.crystal([0.03, 1.34, 0.285], [0.3, -1, 0.2], 0.18, 0.027, { sides: 4, tip: 0.6 })
  s.crystal([-0.03, 1.35, 0.28], [-0.32, -1, 0.16], 0.2, 0.027, { sides: 4, tip: 0.6 })
}

// ---- 2: ice armour --------------------------------------------------------------
const cap: Move = (o, s) => void o.s.multiplyScalar(s.level >= 4 ? 1.5 : 1.25)
function armour(s: Shape): void {
  const at: P3 = [0.124, 1.195, 0]
  s.pair('caph_r', { bone: 'clavicle_r', at, from: 2, move: cap }).pair('cap_r', { bone: 'upperarm_r', at, from: 2, move: cap })
  s.pair('guard_r', { bone: 'lowerarm_r', at: [0.319, 1.195, 0], from: 2, delay: 0.06, move: (o, f) => (o.s.set(1, 1.15, 1.15), big(1.15)(o, f)) })
  s.pair('shin_r', { bone: 'calf_r', at: [0.09, 0.42, -0.006], from: 2, delay: 0.1, move: big(1.15) })
  s.pair('hipp_r', { bone: 'pelvis', at: [0.09, 0.8, 0], from: 2, delay: 0.14, move: big(1.18) }).pair('hipt_r', { bone: 'thigh_r', at: [0.09, 0.8, 0], from: 2, delay: 0.14, move: big(1.18) })
  s.piece('chest', { bone: 'spine_03', at: [0, 1.12, -0.1], from: 2, delay: 0.04, move: big(1.25) })
  s.both(g => {
    // shoulder: pointed plates, one over the other. In the rest pose up is out, and in is up
    const from: P3 = [0.1, 1.195, 0], to: P3 = [0.3, 1.195, 0]
    g.seed(7).on(['caph_r', 'cap_r', 0.75]).paint('ice', ICE, SNOW)
    g.plate(from, to, [0, 1, 0.05], [{ t: 0.95, r: 0.066, w: 0.05 }, { t: 0.62, r: 0.078, w: 0.8 }, { t: 0.2, r: 0.09, w: 1.2 }, { t: -0.1, r: 0.08, w: 1 }].reverse(), { ridge: 0.24, thick: 0.014 })
    g.paint('ice', DEEP, PALE)
    g.plate(from, to, [0, 1, 0.05], [{ t: -0.24, r: 0.088, w: 0.8 }, { t: -0.02, r: 0.108, w: 1.15 }, { t: 0.34, r: 0.104, w: 0.85 }, { t: 0.66, r: 0.092, w: 0.05 }], { ridge: 0.26, thick: 0.014 })
    // swept horns of ice on the shoulder
    g.on('caph_r').paint('ice', DEEP, SNOW, 0.12)
    g.blade([0.13, 1.235, 0.03], [0.62, 0.72, 0.36], [0.6, -0.6, 0.2], 0.28, t => 0.044 * (1 - t) ** 0.8 + 0.001, { bend: -0.07, thick: 0.5, n: 4 })
    g.blade([0.15, 1.215, 0.045], [0.86, 0.32, 0.44], [0.3, -0.9, 0.1], 0.2, t => 0.036 * (1 - t) ** 0.8 + 0.001, { bend: -0.05, thick: 0.5, n: 3 })
    // forearm: a long guard with a fin that sweeps to the elbow
    g.on('guard_r').paint('ice', DEEP, SNOW)
    g.plate([0.315, 1.195, 0], [0.515, 1.195, -0.006], [0, 1, 0.35], [{ t: -0.3, r: 0.078, w: 0.05 }, { t: 0.1, r: 0.07, w: 1.15 }, { t: 0.6, r: 0.062, w: 1.45 }, { t: 1, r: 0.056, w: 1.1 }], { ridge: 0.2, thick: 0.012 })
    g.paint('ice', ICE, SNOW, 0.12)
    g.blade([0.47, 1.245, 0.02], [-0.86, 0.45, 0.24], [0.5, 0.85, 0], 0.25, t => 0.036 * (1 - t) ** 0.7 * (0.55 + t * 1.6) + 0.001, { bend: 0.04, thick: 0.34, n: 4 })
    // shin and knee
    g.on('shin_r').paint('ice', DEEP, PALE)
    g.plate([0.09, 0.1, 0.004], [0.09, 0.42, -0.004], [0.12, 0, -1], [{ t: 0.02, r: 0.076, w: 0.9 }, { t: 0.4, r: 0.088, w: 1.2 }, { t: 0.8, r: 0.1, w: 1 }, { t: 1.24, r: 0.118, w: 0.05 }], { ridge: 0.24, thick: 0.014 })
    g.paint('ice', ICE, SNOW, 0.12)
    g.blade([0.15, 0.2, 0.02], [0.42, 0.86, 0.3], [0.8, -0.4, 0.2], 0.22, t => 0.032 * (1 - t) ** 0.8 + 0.001, { bend: -0.04, thick: 0.4, n: 3 })
    // hips: long pointed plates over the coat
    for (const [a, l, w] of [[0.35, 0.3, 0.5], [1.15, 0.36, 0.35], [1.95, 0.32, 0.3]] as const) {
      const d: P3 = [Math.sin(a), 0, -Math.cos(a)]
      g.on(['hipp_r', 'hipt_r', w]).seed(9 + a).paint('ice', DEEP, SNOW)
      g.blade([d[0] * 0.152, 0.86, d[2] * 0.128], [d[0] * 0.52, -1, d[2] * 0.52], [d[2], 0, -d[0]], l, t => 0.058 * (t < 0.35 ? 0.6 + 1.14 * t : ((1 - t) / 0.65) ** 0.75) + 0.001, { thick: 0.22, n: 5, off: 0.12 })
    }
  })
  // breast: a cut stone in a pointed collar
  s.on('chest').seed(5).paint('ice', DEEP, SNOW)
  s.both(g => g.on('chest').blade([0.012, 1.09, -0.112], [0.8, 0.62, 0.22], [0, 1, 0], 0.13, t => 0.03 * (1 - t) ** 0.6 + 0.002, { bend: 0.02, thick: 0.4, n: 3 }))
  s.paint('glow', GLOW, SNOW).crystal([0, 1.13, -0.118], [0, -1, 0.1], 0.11, 0.022, { sides: 4, tip: 0.55 })
}

// ---- 3: wings, crown, cape ---------------------------------------------------------
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3()
const m4 = new THREE.Matrix4()

function blade(i: number, m: 1 | -1): Move {
  return (o, f) => {
    a.copy(OPEN[i]!)
    b.copy(SHUT[i]!).lerp(a, f.open)
    // the lower blades follow the beat a little later
    const beat = f.beat - f.beatV * 0.1 * i
    b.y += beat * 0.5 * (1 - i * 0.08) + Math.sin(f.t * 1.7 - i * 0.3) * 0.03
    b.z += Math.abs(beat) * 0.12 + f.run * 0.25 * (1 - f.open)
    b.normalize()
    a.x *= m
    b.x *= m
    o.q.setFromUnitVectors(a, b)
    o.s.setScalar((0.7 + 0.3 * f.open) * (f.level >= 4 ? 1.25 : 1))
  }
}
function wings(s: Shape): void {
  for (const [sd, m] of [['r', 1], ['l', -1]] as const) BLADES.forEach((_, i) => {
    const r = root(i)
    s.piece(`wing${i}_${sd}`, { bone: 'spine_03', at: [m * r[0], r[1], r[2]], from: 3, delay: 0.05 * i, move: blade(i, m) })
  })
  s.both(g => BLADES.forEach((x, i) => {
    const side = new THREE.Vector3(0, 0, 1).cross(V(x.open)).normalize()
    g.seed(20 + i).on(`wing${i}_r`).paint('ice', DEEP, SNOW, 0.16)
    g.blade(root(i), x.open, [side.x, side.y, side.z], x.len, t => x.w * (t < 0.22 ? 0.28 + 3.3 * t : t < 0.62 ? 1 : ((1 - t) / 0.38) ** 0.85) + 0.001, { n: 6, bend: -0.1 * x.len, thick: 0.2, off: 0.3 })
  }))
}

function crown(s: Shape): void {
  s.piece('crown', { bone: 'Head', at: [0, 1.575, 0.004], from: 3, delay: 0.1, move: (o, f) => void o.s.set(1.08, f.level >= 4 ? 1.65 : 1.35, 1.08) })
  s.on('crown').seed(31)
  // a band round the hair, open at the back where the ponytail is
  s.paint('ice', ICE, PALE).ring([0, 1.575, 0.004], [0, 1, 0.14], [{ r: 0.112, h: -0.012 }, { r: 0.12, h: 0 }, { r: 0.113, h: 0.016 }, { r: 0.104, h: 0.012 }, { r: 0.104, h: -0.01 }], 12, { arc: [-2.35, 2.35] })
  for (let i = 0; i < 9; i++) {
    const an = ((i / 8) * 2 - 1) * 2.2, tall = [0.2, 0.09, 0.145, 0.075, 0.11][Math.abs(i - 4)]!
    const e: P3 = [Math.sin(an), 0, -Math.cos(an)]
    s.paint('ice', DEEP, SNOW, 0.14).crystal([e[0] * 0.112, 1.58 + e[2] * 0.016, e[2] * 0.112], [e[0] * 0.34, 1, e[2] * 0.2 + 0.1], tall, 0.015 + tall * 0.05, { sides: 4, tip: 0.6 })
  }
  s.paint('glow', GLOW, SNOW).crystal([0, 1.565, -0.124], [0, 1, 0.1], 0.05, 0.013, { sides: 4, tip: 0.5 })
}

function cape(s: Shape, k: Kit): void {
  const n = 6, H = 1.0, at: P3 = [0, 1.2, 0.115]
  const ch: ChainDef = k.chain({ bone: 'spine_03', at, from: 3, delay: 0.1, dir: [0, -1, 0.16], len: H, n, stiff: 0.34, grav: 7, wave: 0.07, level: 0.85 })
  const cols = 10
  s.seed(12).sheet(Array.from({ length: 15 }, (_, r) => {
    const t = r / 14
    const half = 0.12 + 0.24 * t ** 0.8
    const x = Math.min(n - 1.001, Math.max(0, t * n - 0.5)), i = Math.floor(x)
    return {
      slot: [ch.first + i, ch.first + i + 1, x - i] as [number, number, number],
      p: Array.from({ length: cols + 1 }, (_, j) => {
        const u = (j / cols) * 2 - 1
        // folds get deeper to the hem, the sides come forward at the neck, the hem ends in points
        const hem = t === 1 ? (j % 2 ? -0.1 : 0.04) : 0
        return new THREE.Vector3(at[0] + u * half, at[1] - t * H + hem - Math.abs(u) * 0.015, at[2] + 0.16 * t + 0.028 * t * Math.cos(j * Math.PI) - u * u * (0.07 * (1 - t) + 0.05))
      }),
    }
  }), ch.first, at, 0x4fb4f4, { v1: 0.7 })
}

// ---- 4: halo, sea serpent, shards ------------------------------------------------------
function halo(s: Shape): void {
  // half a sun of ice behind her head and shoulders: tall in the middle, open below where the wings are
  const at: P3 = [0, 1.36, 0.19]
  s.piece('halo', { bone: 'spine_03', at, from: 4, delay: 0.1, move: (o, f) => (turnX(o, -0.1 - f.run * 0.2), turnZ(o, Math.sin(f.t * 0.9) * 0.05), o.s.multiplyScalar(1 + 0.02 * Math.sin(f.t * 2.3))) })
  s.on('halo').seed(41).paint('ice', ICE, SNOW)
  s.ring(at, [0, 0, 1], [{ r: 0.33, h: -0.014 }, { r: 0.36, h: 0 }, { r: 0.33, h: 0.014 }, { r: 0.3, h: 0 }, { r: 0.33, h: -0.014 }], 16, { from: [0, 1, 0], arc: [-1.75, 1.75] })
  for (let i = 0; i < 13; i++) {
    const u = i / 6 - 1, an = u * 1.68, e: P3 = [Math.sin(an), Math.cos(an), 0]
    const l = i % 2 ? 0.17 : 0.52 - Math.abs(u) * 0.26
    s.paint('ice', DEEP, SNOW, 0.14).crystal([e[0] * 0.35, at[1] + e[1] * 0.35, at[2]], [e[0], e[1], 0.06], l, 0.02 + l * 0.06, { sides: 4, tip: 0.72 })
  }
}

/** The line of the serpent: s 0 is the head over her right shoulder, 1 the tail at her feet. */
function path(s: number, t: number, o: THREE.Vector3): THREE.Vector3 {
  const neck = Math.max(0, 1 - s / 0.2)
  const an = -1.95 - Math.max(0, s - 0.15) * TAU * 1.45 + 0.1 * Math.sin(t * 1.3 - s * 5)
  const r = 0.6 + 0.05 * Math.sin(s * 9 - t * 2.2) + s * s * 0.16 + neck * 0.02
  const y = 0.98 - s * 0.82 + 0.045 * Math.sin(s * 14 - t * 2.6) + neck ** 1.5 * 0.84
  return o.set(Math.sin(an) * -r, y, -Math.cos(an) * r - neck * neck * 0.42)
}
const HIP = 0.815
/** Joint i of the serpent stands on the line and looks along it. */
const along = (i: number) => (o: Live, f: FormState): void => {
  const u = i / (SERPENT - 1), t = f.t
  path(u, t, a)
  path(Math.min(1.02, u + 0.012), t, b)
  path(Math.max(0, u - 0.012), t, d)
  b.sub(d).normalize() // to the tail: +z
  if (i === 0) b.lerp(c.set(0, 0.12, 1), 0.75).normalize()
  if (i < 3) c.set(0, 1, 0)
  else c.set(a.x, 0.25, a.z).normalize() // the back looks out
  c.addScaledVector(b, -c.dot(b)).normalize()
  d.crossVectors(c, b)
  o.p.set(a.x, a.y - HIP, a.z)
  o.q.setFromRotationMatrix(m4.makeBasis(d, c, b))
}

function serpent(s: Shape): void {
  // drawn straight along z, one joint every SEG
  const at = (i: number): P3 => [0, HIP, i * SEG]
  const n = Array.from({ length: SERPENT }, (_, i) => `serp${i}`)
  n.forEach((x, i) => s.piece(x, { bone: 'pelvis', free: true, at: [0, HIP, 0], from: 4, delay: i * 0.02, move: along(i) }, at(i)))
  s.seed(51).paint('ice', 0x1a78dc, 0x62c4ff, 0.12)
  s.tube(n, at, n.map((_, i) => {
    const t = i / (SERPENT - 1)
    const r = t < 0.12 ? 0.066 + t * 0.24 : 0.095 * (1 - (t - 0.12) / 0.88) ** 0.75 + 0.004
    return { w: r, h: r * 1.05, k: t < 0.1 ? 0 : 0.2 + t * 0.8 }
  }), 6)
  for (let i = 1; i < SERPENT - 2; i++) {
    const k = 1 - (i / (SERPENT - 1)) * 0.7
    s.on(n[i]!).paint('ice', ICE, SNOW, 0.1).blade([0, HIP + 0.05 * k, i * SEG], [0, 0.72, 0.7], [0, 0.7, -0.72], 0.17 * k, q => 0.05 * k * (1 - q) ** 0.8 + 0.001, { thick: 0.22, n: 2 })
  }
  s.on(n[SERPENT - 1]!).paint('ice', ICE, SNOW)
  for (const f of [-0.7, 0, 0.7]) s.blade(at(SERPENT - 1), [Math.sin(f), 0.1, Math.cos(f)], [Math.cos(f), 0, -Math.sin(f)], f ? 0.2 : 0.27, q => 0.045 * Math.sin(Math.PI * Math.min(1, q * 0.85 + 0.15)) + 0.001, { thick: 0.2, n: 3 })
  // head: long snout to -z, jaw, horns that sweep back, side fins, eyes of light
  const h = HIP
  s.on(n[0]!).paint('ice', 0x1a78dc, 0x62c4ff, 0.08)
  s.blade([0, h + 0.02, 0.09], [0, 0.03, -1], [1, 0, 0], 0.34, t => (t < 0.35 ? 0.062 + t * 0.09 : 0.094 - (t - 0.35) * 0.09), { thick: 0.62, n: 4, off: 0 })
  s.paint('ice', DEEP, ICE).blade([0, h - 0.045, 0.05], [0, -0.2, -1], [1, 0, 0], 0.25, t => 0.05 - t * 0.022, { thick: 0.4, n: 2, off: 0 })
  for (const m of [1, -1]) {
    s.paint('ice', ICE, SNOW, 0.1)
    s.blade([m * 0.045, h + 0.055, 0.02], [m * 0.3, 0.5, 0.85], [m, -0.2, 0], 0.3, t => 0.026 * (1 - t) ** 0.8 + 0.001, { thick: 0.7, n: 4, lean: m * 0.05 })
    s.blade([m * 0.07, h, 0.05], [m * 0.8, 0.12, 0.6], [0, 1, 0], 0.2, t => 0.06 * (1 - t) ** 0.7 + 0.001, { thick: 0.14, n: 3 })
    s.paint('glow', GOLD, 0xffffff, 0).crystal([m * 0.074, h + 0.045, -0.06], [0, 0.1, -1], 0.05, 0.016, { sides: 4, tip: 0.5 })
  }
}

function shards(s: Shape): void {
  for (let i = 0; i < SHARDS; i++) {
    const n = `shard${i}`
    s.piece(n, {
      bone: 'pelvis', free: true, at: [0, HIP, 0], from: 4, delay: 0.2 + i * 0.03,
      move: (o, f) => {
        const an = f.t * 0.8 + (i / SHARDS) * TAU
        o.p.set(Math.sin(an) * 0.98, 0.2 + 0.42 * Math.sin(i * 2.4 + f.t * 0.9), Math.cos(an) * 0.98)
        turnY(o, f.t * 1.6 + i)
        turnX(o, Math.sin(f.t + i) * 0.4)
      },
    })
    const l = 0.26 + (i % 3) * 0.07
    s.on(n).seed(60 + i).paint('ice', DEEP, SNOW, 0.16).crystal([0, HIP - l * 0.4, 0], [0, 1, 0], l, 0.045 + (i % 2) * 0.014, { sides: 5, tip: 0.5 })
  }
}
