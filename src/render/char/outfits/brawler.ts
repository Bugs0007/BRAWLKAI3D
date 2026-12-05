// EMBER default look: street brawler (original design, user brief 2026-12-05).
// Short swept-back dark red hair, strong brows, scar on the right cheek. Open charcoal jacket with sleeves
// rolled below the elbow over a rust-red tank top. Loose black joggers gathered into ribbed ankle cuffs, plain
// boots, a cloth belt with a short knot, wrapped fists. No arm streaks, back rod, loincloth or ankle rings.
// Every garment is a cloth shell cut from the MakeHuman body (thickness, gap from the skin, folds as geometry,
// smoothed skin weights). The hand wraps are a skin-following layer, so they close with the fist morph.
// Render only.
import * as THREE from 'three/webgpu'
import { pantsOffset, type MHBody } from '../mhbody'
import { ellipsoid } from '../parts'
import { BONE_NAMES, type BoneName } from '../rig'
import { carriedAt, surfaceAt, type Carried, type SheetSpec } from './cloth'
import type { FaceStyle } from './face'
import { alongBone, foldRidge, ids, ss, weightOn, type ShellSpec } from './shell'

export type OutfitDesign = {
  /** keep this body skin vertex (covered skin is left out, so it cannot poke through) */
  skin: (i: number) => boolean
  shells: { spec: ShellSpec; color: number; lining?: number; outline?: number }[]
  /** layers that follow the skin exactly (and the fist morph): offset along the normal, < 0 = not in the layer */
  layers?: { off: (i: number) => number; color: number; outline?: number }[]
  /** small rigid pieces on a bone (knots, buckles): geometry in bone space at rest */
  bits: { bone: BoneName; geo: THREE.BufferGeometry; at: THREE.Vector3; color: number; outline?: number }[]
  /** cloth that swings */
  sheets: (Omit<SheetSpec, 'mat'> & { color: number })[]
  /** hair of this look (else the hero's own hair) */
  hair?: { color: number; tip: number; locks: [number, number, number, number, number][] }
  /** face style of this look, over the hero's own colours */
  face?: Partial<FaceStyle>
  /** skin colour of this look (else the hero's) */
  skinColor?: number
}

export const BRAWLER = {
  jacket: 0x3b3e44,
  jacketIn: 0x26282d,
  tank: 0xa8442a,
  joggers: 0x1d1d21,
  joggersIn: 0x121214,
  rib: 0x2b2b30,
  belt: 0x6e3a22,
  beltIn: 0x4a2516,
  wrap: 0xd9c6a6,
  boot: 0x4a3324,
  sole: 0x1b1512,
  hair: 0x5c1111,
  hairTip: 0x7d1d17,
  brow: 0x3e0d0d,
  scar: 0x8a4234,
}

/**
 * Hair: short and swept back. Each lock is [yaw, pitch, length, radius, tip fraction]; a lock grows out of the
 * scalp along its own direction (pitch + = back), so swept-back hair is locks over the top and sides that point
 * back, short ones at the nape, and no fringe: the forehead stays clear.
 */
const HAIR: [number, number, number, number, number][] = [
  // yaw 0 with pitch > 0 points back (+z); |yaw| near pi would point forward, so every lock keeps |yaw| <= 1.1.
  // Short, wide locks that lie on the skull (a lock bends down along its length), the longest at the back.
  // top: from behind the hairline, lying back
  [0, 0.55, 0.06, 0.062, 0.3], [0.32, 0.6, 0.058, 0.06, 0.3], [-0.32, 0.6, 0.058, 0.06, 0.3],
  [0, 1.0, 0.065, 0.062, 0.3], [0.38, 1.05, 0.062, 0.06, 0.3], [-0.38, 1.05, 0.062, 0.06, 0.3],
  [0.72, 1.0, 0.058, 0.056, 0.3], [-0.72, 1.0, 0.058, 0.056, 0.3],
  // sides: combed back over the temples
  [0.95, 1.3, 0.055, 0.05, 0.3], [-0.95, 1.3, 0.055, 0.05, 0.3],
  // back of the head: down and back
  [0, 1.55, 0.075, 0.062, 0.3], [0.42, 1.6, 0.07, 0.058, 0.3], [-0.42, 1.6, 0.07, 0.058, 0.3],
  [0, 2.05, 0.07, 0.058, 0.35], [0.45, 2.1, 0.065, 0.052, 0.35], [-0.45, 2.1, 0.065, 0.052, 0.35],
  // nape: short, down
  [0, 2.5, 0.05, 0.046, 0.4], [0.4, 2.45, 0.05, 0.044, 0.4], [-0.4, 2.45, 0.05, 0.044, 0.4],
]

export function streetBrawler(mh: MHBody): OutfitDesign {
  const C = BRAWLER
  const r = mh.rest
  const X = (i: number): number => mh.pos[i * 3]!
  const Y = (i: number): number => mh.pos[i * 3 + 1]!
  const Z = (i: number): number => mh.pos[i * 3 + 2]!
  const hip = r.pelvis.y
  const neck = r.neck_01.y
  const ankle = r.foot_l.y
  const zc = r.spine_02.z
  const arm = ids('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r')
  const hand = ids('hand_l', 'hand_r')
  const leg = ids('thigh_l', 'thigh_r', 'calf_l', 'calf_r')
  const foot = ids('foot_l', 'foot_r', 'ball_l', 'ball_r')
  const side = (i: number): 'l' | 'r' => (Math.sign(X(i)) === Math.sign(r.upperarm_l.x) ? 'l' : 'r')
  const armW = (i: number): number => weightOn(mh, i, arm)
  const handW = (i: number): number => weightOn(mh, i, hand)
  const legW = (i: number): number => weightOn(mh, i, leg)
  const footW = (i: number): number => weightOn(mh, i, foot)
  /** 0 at the elbow, 1 at the wrist (negative on the upper arm) */
  const foreT = (i: number): number => alongBone(mh, i, `lowerarm_${side(i)}`, `hand_${side(i)}`).t
  const elbowD = (i: number): number => r[`lowerarm_${side(i)}`].distanceTo(new THREE.Vector3(X(i), Y(i), Z(i)))
  const kneeD = (i: number): number => r[`calf_${side(i)}`].distanceTo(new THREE.Vector3(X(i), Y(i), Z(i)))
  const front = (i: number): boolean => Z(i) < zc
  const around = (i: number): number => Math.atan2(X(i), Z(i) - zc)
  const P = BONE_NAMES.indexOf('pelvis'), S1 = BONE_NAMES.indexOf('spine_01'), S3 = BONE_NAMES.indexOf('spine_03'), NK = BONE_NAMES.indexOf('neck_01')
  const foreLen = r.lowerarm_l.distanceTo(r.hand_l)
  /** along the forearm axis from the wrist (+ toward the fingers), metres */
  const handT = (i: number): number => {
    const s = side(i)
    const ax = r[`hand_${s}`].clone().sub(r[`lowerarm_${s}`]).normalize()
    return new THREE.Vector3(X(i), Y(i), Z(i)).sub(r[`hand_${s}`]).dot(ax)
  }

  // ---- heights ----------------------------------------------------------------------------------
  const collar = neck - 0.012 // jacket body top
  const hem = hip - 0.03 // jacket hem: just over the belt at the back
  const tankLo = hip + 0.0
  const beltLo = hip + 0.005, beltHi = hip + 0.05
  const jogTop = hip + 0.06
  const cuffLo = ankle + 0.07, cuffHi = ankle + 0.115
  const bootTop = ankle + 0.1
  const sleeveEnd = 0.3 // rolled sleeve: a little below the elbow

  // ---- skin: hide what the clothes cover (with a margin inside every hem) -----------------------
  const skin = (i: number): boolean => {
    const y = Y(i)
    const aw = armW(i)
    if (aw < 0.3 && y > hip - 0.02 && y < (front(i) ? neck - 0.09 : neck - 0.05)) return false // tank and jacket
    if (aw < 0.3 && y > cuffLo + 0.01 && y < jogTop - 0.01) return false // joggers
    if (y < bootTop - 0.01 && (footW(i) > 0.2 || y < ankle + 0.03 || legW(i) > 0.5)) return false // boots
    if (aw >= 0.6 && handW(i) < 0.1 && foreT(i) < sleeveEnd - 0.12) return false // inside the sleeve
    return true
  }

  const shells: OutfitDesign['shells'] = []

  // ---- tank top: scoop neck at the front, deep armholes; loose at the hem over the joggers' waist ----------
  shells.push({
    color: C.tank,
    lining: 0x7a2f1c,
    outline: 0.004,
    spec: {
      thick: 0.004,
      field: i => Math.min(0.4 - armW(i), Y(i) - tankLo, (front(i) ? neck - 0.07 : neck - 0.035) - Y(i)),
      off: i => 0.005 + 0.016 * ss(hip + 0.1, hip + 0.02, Y(i)) + (Y(i) < r.spine_01.y ? 0.003 * foldRidge(Y(i), around(i), 0.03, 3.3) : 0),
      smooth: i => 0.4 * ss(r.spine_01.y, hip, Y(i)),
    },
  })

  // ---- joggers: loose, folds at the knee and waist, narrowing and bunching above the ankle cuff -----------
  const jogOff = (i: number): number => {
    const s = side(i)
    const y = Y(i)
    const c = alongBone(mh, i, `calf_${s}`, `foot_${s}`)
    const knee = kneeD(i) < 0.11 ? 0.008 * foldRidge(c.t * c.len, c.ang, 0.034, 1.7) * (1 - kneeD(i) / 0.11) : 0
    const waist = y > hip + 0.02 ? 0.004 * foldRidge(y, around(i), 0.025, 0.4) : 0
    const loose = pantsOffset(mh, 1.3, y, legW(i)) + 0.014 * ss(r.calf_l.y - 0.1, r.calf_l.y + 0.12, y) + 0.004
    const gather = ss(cuffHi - 0.005, cuffHi + 0.2, y) // 0 at the cuff: the cloth is pulled in
    const bunch = y < cuffHi + 0.14 && y > cuffHi ? 0.006 * foldRidge(y, c.ang, 0.02, 2.9) * (1 - gather * 0.6) : 0
    return 0.008 + (loose - 0.008) * gather + bunch + knee + waist
  }
  shells.push({
    color: C.joggers,
    lining: C.joggersIn,
    outline: 0.006,
    spec: {
      thick: 0.006,
      field: i => Math.min(jogTop - Y(i), Y(i) - (cuffHi - 0.01), 0.3 - armW(i)),
      off: jogOff,
      smooth: i => (legW(i) > 0.5 ? 0.6 * (1 - ss(0.05, 0.12, kneeD(i))) + 0.25 : 0.2),
    },
  })
  // ribbed ankle cuffs: snug over the top of the boots
  shells.push({
    color: C.rib,
    outline: 0.004,
    spec: {
      thick: 0.006,
      field: i => Math.min(Y(i) - cuffLo, cuffHi - Y(i), weightOn(mh, i, [...leg, ...foot]) - 0.5),
      off: i => 0.016 + 0.0015 * foldRidge(around(i) * 0.05, 0, 0.004, 0) + 0.002 * ss(cuffLo, cuffHi, Y(i)),
    },
  })
  // boots: a plain upper to above the ankle bone, and a thick sole
  shells.push({
    color: C.boot,
    outline: 0.006,
    spec: {
      thick: 0.006,
      field: i => Math.min(bootTop - Y(i), Math.max(weightOn(mh, i, [...leg, ...foot]) - 0.45, ankle + 0.01 - Y(i))),
      off: i => 0.009 + 0.003 * ss(ankle - 0.02, ankle - 0.06, Y(i)),
    },
  })
  shells.push({ color: C.sole, outline: 0.004, spec: { thick: 0.009, field: i => 0.024 - Y(i), off: () => 0.016 } })

  // ---- cloth belt over the tank and joggers, rigid on the pelvis ------------------------------------
  shells.push({
    color: C.belt,
    lining: C.beltIn,
    outline: 0.006,
    spec: {
      thick: 0.008,
      field: i => Math.min(Y(i) - beltLo, beltHi - Y(i), 0.2 - armW(i)),
      off: i => 0.03 + 0.004 * foldRidge(Y(i), around(i), 0.02, 1.4),
      weights: () => [[P, 0.75], [S1, 0.25]],
    },
  })

  // ---- jacket: open front, body and sleeves in one shell; rolled sleeves; stand-up collar --------------
  const openHalf = (y: number): number => 0.03 + 0.085 * ss(collar, hip + 0.06, y) // lapels apart, wider at the hem
  const sleeveF = (i: number): number => Math.min(armW(i) - 0.5, 0.2 - handW(i), (sleeveEnd - foreT(i)) * foreLen)
  const bodyF = (i: number): number => Math.min(0.5 - armW(i), Y(i) - hem, collar - Y(i), front(i) ? Math.abs(X(i)) - openHalf(Y(i)) : 1)
  const sleeveOff = (i: number): number => {
    const s = side(i)
    const a = alongBone(mh, i, `upperarm_${s}`, `lowerarm_${s}`)
    const fold = elbowD(i) < 0.1 ? 0.008 * foldRidge(a.t * a.len, a.ang, 0.028, 2.6) * (1 - elbowD(i) / 0.1) : 0
    return 0.016 + 0.01 * ss(-0.5, sleeveEnd, foreT(i)) + fold
  }
  const bodyOff = (i: number): number => {
    const y = Y(i)
    const fold = y < r.spine_01.y + 0.04 ? 0.005 * foldRidge(y, around(i), 0.034, 0.9) : 0
    // over the belt near the hem
    return 0.016 + 0.03 * ss(r.spine_01.y, hip + 0.02, y) + fold
  }
  shells.push({
    color: C.jacket,
    lining: C.jacketIn,
    outline: 0.007,
    spec: {
      thick: 0.007,
      field: i => Math.max(sleeveF(i), bodyF(i)),
      off: i => (armW(i) >= 0.5 ? sleeveOff(i) : bodyOff(i)),
      smooth: i => (armW(i) >= 0.5 ? 1 - ss(0.04, 0.12, elbowD(i)) : 0.4 * ss(r.spine_02.y, hip, Y(i)) + 0.3 * ss(hip + 0.03, hem, Y(i))),
      // below the waist the jacket hangs from the pelvis (the thighs must not pull the hem)
      weights: i => (Y(i) < hip + 0.03 && armW(i) < 0.3 ? [[P, 0.85], [S1, 0.15]] : null),
    },
  })
  // rolled cuffs: a thick band at the end of each sleeve showing the lining, rigid on the forearm
  shells.push({
    color: C.jacketIn,
    outline: 0.005,
    spec: {
      thick: 0.016,
      field: i => Math.min(armW(i) - 0.5, 0.2 - handW(i), (foreT(i) - (sleeveEnd - 0.13)) * foreLen, (sleeveEnd + 0.012 - foreT(i)) * foreLen),
      off: i => 0.04 + 0.003 * foldRidge(foreT(i) * foreLen, alongBone(mh, i, `lowerarm_${side(i)}`, `hand_${side(i)}`).ang, 0.012, 1.1),
      weights: i => [[BONE_NAMES.indexOf(`lowerarm_${side(i)}`), 1]],
    },
  })
  // collar: stands up round the back and sides of the neck, open at the front
  shells.push({
    color: C.jacket,
    lining: C.jacketIn,
    outline: 0.006,
    spec: {
      thick: 0.008,
      field: i => Math.min(Y(i) - (collar - 0.03), neck + 0.03 - Y(i), 0.15 - armW(i), front(i) ? Math.abs(X(i)) - 0.05 : 1),
      off: i => 0.022 + 0.012 * ss(collar, neck + 0.03, Y(i)),
      weights: i => (Y(i) > neck ? [[NK, 0.55], [S3, 0.45]] : [[S3, 0.8], [NK, 0.2]]),
    },
  })

  // ---- wrapped fists: skin-following cloth over the hand and wrist (closes with the fist) ----------------
  const layers: OutfitDesign['layers'] = [
    {
      color: C.wrap,
      outline: 0.004,
      off: i => {
        if (armW(i) < 0.5) return -1
        const t = handT(i)
        if (t < -0.07 || t > 0.088) return -1
        // wraps go round in bands: small ridges along the hand
        return 0.003 + 0.0018 * Math.max(0, Math.sin((t / 0.016) * Math.PI))
      },
    },
  ]

  // ---- belt knot at the left front hip, with two short tails -----------------------------------------
  const knotDir = new THREE.Vector3(Math.sign(r.thigh_l.x) * 0.5, 0, -0.87).normalize()
  const kv = surfaceAt(mh, hip + 0.028, knotDir, 0.012, i => armW(i) > 0.2)
  const knotAt = new THREE.Vector3(X(kv), Y(kv), Z(kv)).addScaledVector(knotDir, 0.045)
  const bits: OutfitDesign['bits'] = [{ bone: 'pelvis', geo: ellipsoid(0.026, 0.022, 0.017, 8), at: knotAt.clone().sub(r.pelvis), color: C.belt, outline: 0.005 }]
  const rigid = (c: Carried, list: [number, number][]): Carried => ({ rest: c.rest, j: list.map(p => p[0]), w: list.map(p => p[1]) })
  const sheets: OutfitDesign['sheets'] = []
  const ribbon = (pin: Carried, dir: THREE.Vector3, len: number, rows: number, width: number, out: number, color: number): void => {
    const seg = len / (rows - 1)
    const rest: THREE.Vector3[][] = [[pin.rest.clone()]]
    const follow: Carried[][] = [[rigid(pin, [[P, 1]])]]
    for (let k = 1; k < rows; k++) {
      const y = pin.rest.y - k * seg
      const v = surfaceAt(mh, y, dir, 0.015, i => armW(i) > 0.2)
      const p = new THREE.Vector3(X(v), y, Z(v)).addScaledVector(dir, out + k * 0.002)
      const c = carriedAt(mh, v, 0)
      c.rest = p
      rest.push([p])
      follow.push([c])
    }
    sheets.push({ rest, pins: [rigid(pin, [[P, 1]])], follow, follow0: 2.5, cross: false, width, side: new THREE.Vector3(dir.z, 0, -dir.x), thick: 0.007, color, taper: 0.85, margin: 0.018 })
  }
  const kc: Carried = { rest: knotAt.clone().add(new THREE.Vector3(0, -0.016, 0)), j: [P], w: [1] }
  ribbon(kc, knotDir, 0.16, 5, 0.04, 0.05, C.belt)
  ribbon({ ...kc, rest: kc.rest.clone().add(new THREE.Vector3(Math.sign(r.thigh_l.x) * 0.018, 0, 0.006)) }, knotDir, 0.12, 4, 0.035, 0.056, C.beltIn)

  return {
    skin,
    shells,
    layers,
    bits,
    sheets,
    hair: { color: C.hair, tip: C.hairTip, locks: HAIR },
    // strong, set brows; a defined jaw; a small scar on the right cheek
    face: { brow: C.brow, browK: 1.45, browSet: 0.12, scar: { side: Math.sign(r.upperarm_r.x), color: C.scar } },
  }
}
