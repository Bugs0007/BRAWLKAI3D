// Effect recipes: what a hit, a landing, an explosion or a splash is made of.
// The drawing systems are in fx/. Render only: Math.random is allowed here, nothing feeds back into the sim.
import type { Hub } from './fx/hub'
import { TILE } from './fx/noise'
import { AIR, DIRT, DUST, FIRE, HIT, ICE, SHADOW, SMOKE, STEAM, WATER, type Pal, type RGB } from './fx/palette'
import { MODE } from './fx/cards'

const R = Math.random
/** -1 .. 1 */
const S = (): number => R() * 2 - 1
const DARK: RGB = [0.03, 0.012, 0.05]
const WHITE: RGB = [1.7, 1.7, 1.7]
const ROCKS: RGB[] = [[0.52, 0.45, 0.38], [0.6, 0.52, 0.42], [0.44, 0.39, 0.37]]
const ICEC: RGB = [1, 1, 1]
const SCORCH: RGB = [0.012, 0.009, 0.012]
const SOIL: RGB = [0.05, 0.035, 0.03]
const GREEN: RGB = [0.36, 0.62, 0.16]
const GREEN2: RGB = [0.2, 0.42, 0.1]

export const rockColor = (k: number): RGB => ROCKS[((k % 3) + 3) % 3]!

export class Vfx {
  constructor(readonly h: Hub) {}

  /** round up or down by chance, scaled by the quality tier */
  private n(x: number): number {
    return Math.floor(x * this.h.amount + R())
  }

  // --- dust and ground ---------------------------------------------------------------
  /** A low cloud that spreads from the feet. size 1 = a landing. */
  dust(x: number, y: number, z: number, size: number, pal: Pal = DUST): void {
    const n = this.n(5 + size * 5)
    const off = R() * 6
    // no floor here: a small round cloud and not a flat ring, so nothing looks like a platform under him
    const round = !this.h.footing(x, y, z)
    for (let k = 0; k < n; k++) {
      const a = off + (k / n) * 6.283 + S() * 0.25
      const sp = (2.2 + R() * 1.8) * (0.6 + size * 0.7)
      this.h.blobs.add(x + Math.cos(a) * 0.25 * size, y + 0.1, z + Math.sin(a) * 0.25 * size, {
        pal, lit: 1, r0: (0.13 + R() * 0.07) * (0.7 + size * 0.5), r1: (0.26 + R() * 0.16) * (0.6 + size * 0.6), life: 0.4 + R() * 0.25 + size * 0.1,
        vx: Math.cos(a) * sp * (round ? 0.55 * R() : 1), vy: round ? S() * sp * 0.6 : 0.5 + R() * 0.9, vz: Math.sin(a) * sp * (round ? 0.55 * R() : 1), drag: 4.5, g: -0.4, amp: 0.4, flow: 0.12, hold: 0.25,
      })
    }
  }

  /** One small puff behind a running foot. */
  puff(x: number, y: number, z: number, vx: number, vz: number, r = 0.16, pal: Pal = DUST): void {
    this.h.blobs.add(x, y + r * 0.5, z, { pal, lit: 1, r0: r * 0.6, r1: r * 1.7, life: 0.38 + R() * 0.2, vx, vy: 0.6 + R() * 0.4, vz, drag: 3, g: -0.5, amp: 0.4, flow: 0.12, hold: 0.2 })
  }

  /** Ring wave that runs over the ground. */
  groundRing(x: number, y: number, z: number, r: number, pal: Pal, life = 0.4): void {
    // only on a floor; in the air a flat ring looks wrong
    const g = this.h.decals.floor(x, z, y)
    if (g === null || y - g > 1.2) return
    y = Math.min(y, g + 0.1)
    this.h.cards.ring.add(x, y + 0.09, z, { life, w0: r * 0.35, w1: r * 2, a: pal.core, b: pal.mid, mode: MODE.FLAT, ay: 1, add: 0.3, alpha: 0.85 })
  }

  /** Stones that jump out of the ground. */
  pebbles(x: number, y: number, z: number, n: number, speed: number, size: number, floor = y): void {
    for (let k = this.n(n); k > 0; k--) {
      const a = R() * 6.283, sp = speed * (0.35 + R() * 0.75)
      this.h.bit(k % 3 === 0 ? 'rock1' : 'rock0', x + Math.cos(a) * 0.3, y + 0.15, z + Math.sin(a) * 0.3, Math.cos(a) * sp, speed * (0.5 + R() * 0.8), Math.sin(a) * sp, size * (0.4 + R() * 0.8), 1.3, rockColor(k), floor)
    }
  }
  shards(x: number, y: number, z: number, n: number, speed: number, size: number, floor = y): void {
    for (let k = this.n(n); k > 0; k--) {
      const a = R() * 6.283, sp = speed * (0.35 + R() * 0.75)
      this.h.bit(k % 2 ? 'crystal0' : 'crystal1', x + S() * 0.3, y + 0.1, z + S() * 0.3, Math.cos(a) * sp, speed * (0.4 + R() * 0.8), Math.sin(a) * sp, size * (0.5 + R() * 0.8), 0.9, ICEC, floor)
    }
  }

  /** The floor breaks: cracks, plates, dust ring. r in metres. */
  slam(x: number, y: number, z: number, r: number, glow?: Pal): void {
    const g = this.h.decals.floor(x, z, y)
    if (g === null) {
      this.dust(x, y, z, 0.4 + r * 0.25) // nothing to break here
      return
    }
    y = g
    this.h.decals.add(x, y, z, { tile: TILE.CRACK, r: r * 1.25, life: 7, color: SOIL, alpha: 0.95, glow: glow ? glow.edge : undefined, glowLife: 0.9 })
    this.dust(x, y, z, 0.6 + r * 0.45)
    this.groundRing(x, y, z, r * 1.5, glow ?? DUST, 0.45)
    this.pebbles(x, y, z, 5 + r * 4, 3.5 + r * 1.1, 0.09 + r * 0.03)
    // plates that tip up around the middle and sink again
    const n = Math.round(4 + r * 2)
    const off = R() * 6
    for (let k = 0; k < n; k++) {
      const a = off + (k / n) * 6.283
      const d = r * (0.42 + R() * 0.2)
      this.h.bit('rock1', x + Math.cos(a) * d, y - 0.02, z + Math.sin(a) * d, Math.cos(a) * 0.5, 2.6 + R() * 1.6, Math.sin(a) * 0.5, 0.13 + r * 0.055, 1.6, rockColor(k), y - 0.05)
    }
  }

  // --- hits -----------------------------------------------------------------------------
  /**
   * An anime hit. k: 0..1 strength. d: push direction (unit, or 0 for all around).
   * The star is there for about 0.1 s: a drawn flash, then streaks and the element's own pieces.
   */
  hit(x: number, y: number, z: number, k: number, pal: Pal, dx = 0, dy = 0, dz = 0): void {
    const h = this.h
    const directed = dx !== 0 || dz !== 0 || dy !== 0
    // the burst stands behind the two bodies: they are dark shapes in front of the light, and the blow stays visible
    const off = 0.8 + k * 0.7, bx = x + h.view.x * off, by = y + h.view.y * off, bz = z + h.view.z * off
    // big hits: a dark star behind the bright one, for two or three frames (impact frame without a white screen)
    if (k > 0.45) h.cards.star.add(bx, by, bz, { life: 0.1 + k * 0.05, w0: 2.6 + k * 2.4, w1: 3 + k * 3, a: DARK, b: DARK, rot: R() * 6, add: 0, alpha: 0.85 })
    h.cards.star.add(bx, by, bz, { life: 0.11 + k * 0.07, w0: 1.3 + k * 2.1, w1: 1.8 + k * 2.8, a: WHITE, b: pal.edge, rot: R() * 6, add: 0.1 })
    // the point of contact itself: small and white
    h.cards.star.add(x, y, z, { life: 0.07 + k * 0.03, w0: 0.5 + k * 0.5, w1: 0.8 + k * 0.6, a: WHITE, b: WHITE, rot: R() * 6, add: 0.3 })
    h.cards.glow.add(bx, by, bz, { life: 0.16, w0: 1.1 + k * 1.8, w1: 0.5, a: pal.mid, b: pal.edge, alpha: 0.55 })
    const ring = { life: 0.2 + k * 0.12, w0: 0.45, w1: 1.7 + k * 2.6, a: pal.core, b: pal.edge, add: 0.35 }
    if (directed) h.cards.ring.add(x + dx * 0.15, y, z + dz * 0.15, { ...ring, mode: MODE.FLAT, ax: dx, ay: dy + 0.001, az: dz, vx: dx * 3, vy: dy * 3, vz: dz * 3 })
    else h.cards.ring.add(bx, by, bz, ring)
    if (k > 0.55) h.cards.ring.add(bx, by, bz, { ...ring, delay: 0.04, w1: 2 + k * 3.2, life: 0.26 })
    // streak fan along the push
    for (let i = this.n(6 + k * 12); i > 0; i--) {
      let vx = S(), vy = S() * 0.8 + 0.15, vz = S()
      if (directed) {
        const w = 0.55 + R() * 0.35
        vx = dx + vx * w
        vy = dy + vy * w
        vz = dz + vz * w
      }
      const l = Math.hypot(vx, vy, vz) || 1, sp = (6 + k * 13) * (0.5 + R() * 0.8)
      const len = (0.6 + k * 0.9) * (0.6 + R() * 0.8)
      h.cards.streak.add(x + (vx / l) * 0.25, y + (vy / l) * 0.25, z + (vz / l) * 0.25, { life: 0.14 + R() * 0.14, w0: 0.1 + k * 0.07, w1: 0.02, h0: len, h1: len * 0.5, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: (vx / l) * sp, vy: (vy / l) * sp, vz: (vz / l) * sp, drag: 7, follow: true, ax: vx, ay: vy, az: vz, add: 0.55 })
    }
    this.pieces(x, y, z, k, pal, dx, dy, dz)
    h.flash(x, y, z, pal.light, 14 + k * 40, 7 + k * 4, 0.16)
    if (k > 0.5) h.punch = Math.max(h.punch, (k - 0.35) * 0.9)
  }

  /** Small things that show the element: flame licks, drops, stones, leaves, sparks. */
  pieces(x: number, y: number, z: number, k: number, pal: Pal, dx = 0, dy = 0, dz = 0): void {
    const h = this.h
    const v = (sp: number): { vx: number; vy: number; vz: number } => ({ vx: dx * sp + S() * sp * 0.6, vy: dy * sp + (R() * 0.9 - 0.1) * sp * 0.7, vz: dz * sp + S() * sp * 0.6 })
    switch (pal.kind) {
      case 'fire':
        for (let i = this.n(4 + k * 9); i > 0; i--) h.blobs.add(x, y, z, { pal, r0: 0.13 + k * 0.12, r1: 0.05 + k * 0.05, life: 0.26 + R() * 0.24, ...v(3.5 + k * 5), drag: 4, g: -5, stretch: 0.9, heat: 0.1 })
        this.embers(x, y, z, 4 + k * 9, 3 + k * 3)
        break
      case 'water':
        for (let i = this.n(5 + k * 9); i > 0; i--) h.blobs.add(x, y, z, { pal: WATER, r0: 0.05 + R() * (0.05 + k * 0.07), r1: 0.03, life: 0.4 + R() * 0.25, ...v(4 + k * 5), drag: 1.2, g: 13, stretch: 0.8, amp: 0.2, lit: 0, hold: 0.8 })
        this.shards(x, y, z, 2 + k * 6, 3 + k * 3.5, 0.1 + k * 0.1, this.h.groundAt(x, z, y - 1.2))
        break
      case 'earth':
        this.pebbles(x, y, z, 3 + k * 8, 3 + k * 3.5, 0.07 + k * 0.06, this.h.groundAt(x, z, y - 1.2))
        for (let i = this.n(3 + k * 5); i > 0; i--) h.blobs.add(x, y, z, { pal: DUST, lit: 1, r0: 0.12, r1: 0.26 + k * 0.25, life: 0.4 + R() * 0.3, ...v(2.5 + k * 3), drag: 5, amp: 0.4, flow: 0.1, hold: 0.2 })
        break
      case 'air':
        this.leaves(x, y, z, 2 + k * 5, 4)
        for (let i = this.n(2 + k * 3); i > 0; i--) this.swirl(x, y, z, 0.35 + k * 0.7 * R(), AIR, 0.28)
        break
      case 'lightning':
        for (let i = this.n(2 + k * 4); i > 0; i--) this.bolt(x, y, z, x + S() * (0.8 + k * 1.4), y + S() * (0.8 + k), z + S() * (0.8 + k * 1.4), pal, 0.045, 0.14)
        this.sparks(x, y, z, 5 + k * 9, 4 + k * 4, pal)
        break
      case 'shadow':
        for (let i = this.n(4 + k * 8); i > 0; i--) h.blobs.add(x, y, z, { pal, r0: 0.12 + k * 0.12, r1: 0.03, life: 0.34 + R() * 0.3, ...v(3.2 + k * 4.5), drag: 4.5, g: -1.5, stretch: 1.1, amp: 0.45, flow: 1.2 })
        this.wisps(x, y, z, 3 + k * 6, 2 + k * 2)
        break
      default:
        for (let i = this.n(4 + k * 8); i > 0; i--) h.cards.dot.add(x, y, z, { life: 0.3 + R() * 0.25, w0: 0.09 + k * 0.08, w1: 0.02, a: pal.core, b: pal.mid, ...v(3.5 + k * 4), drag: 4, g: 4 })
    }
  }

  block(x: number, y: number, z: number, pal: Pal, dx: number, dz: number): void {
    this.h.cards.ring.add(x, y, z, { life: 0.22, w0: 0.3, w1: 1.5, a: pal.core, b: pal.edge, mode: MODE.FLAT, ax: dx, ay: 0.001, az: dz, add: 0.6 })
    this.h.cards.star.add(x, y, z, { life: 0.09, w0: 0.7, w1: 1.1, a: WHITE, b: pal.mid, rot: R() * 6, add: 0.3 })
    for (let i = this.n(7); i > 0; i--) this.h.cards.streak.add(x, y, z, { life: 0.18, w0: 0.05, w1: 0.01, h0: 0.4, h1: 0.2, a: pal.core, b: pal.mid, mode: MODE.ALONG, vx: dx * 4 + S() * 6, vy: S() * 5, vz: dz * 4 + S() * 6, drag: 8, follow: true })
  }

  /** Hot white points that jump off a current. */
  sparks(x: number, y: number, z: number, n: number, sp: number, pal: Pal): void {
    for (let i = this.n(n); i > 0; i--) this.h.cards.streak.add(x, y, z, { life: 0.18 + R() * 0.24, w0: 0.05, w1: 0.012, h0: 0.3, h1: 0.12, a: pal.core, b: pal.mid, mode: MODE.ALONG, vx: S() * sp, vy: (R() * 1.2 - 0.3) * sp, vz: S() * sp, g: 14, drag: 1.4, follow: true, add: 0.7 })
  }
  /** Rose points of light and dark smoke: what stays when a shadow leaves. */
  wisps(x: number, y: number, z: number, n: number, up: number): void {
    for (let i = this.n(n); i > 0; i--) this.h.cards.dot.add(x + S() * 0.35, y + S() * 0.3, z + S() * 0.35, { life: 0.5 + R() * 0.7, w0: 0.06 + R() * 0.05, w1: 0.015, a: ROSE, b: SHADOW.mid, vx: S() * 1.6, vy: up * (0.3 + R()), vz: S() * 1.6, drag: 1.4, g: -0.8, flutter: 2.4, add: 0.6 })
    for (let i = this.n(n * 0.35); i > 0; i--) this.h.blobs.add(x + S() * 0.3, y + S() * 0.2, z + S() * 0.3, { pal: GLOOM, lit: 1, r0: 0.1, r1: 0.24 + R() * 0.16, life: 0.6 + R() * 0.5, vx: S() * 0.9, vy: 0.5 + R() * up * 0.5, vz: S() * 0.9, drag: 1.6, amp: 0.45, flow: 0.4, hold: 0.25 })
  }

  embers(x: number, y: number, z: number, n: number, up: number, spread = 1): void {
    for (let i = this.n(n); i > 0; i--) this.h.cards.dot.add(x + S() * 0.3 * spread, y + S() * 0.2, z + S() * 0.3 * spread, { life: 0.5 + R() * 0.7, w0: 0.05 + R() * 0.045, w1: 0.015, a: FIRE.core, b: FIRE.edge, vx: S() * 2.2 * spread, vy: up * (0.4 + R()), vz: S() * 2.2 * spread, drag: 1.6, g: -1.2, flutter: 2.6 })
  }
  leaves(x: number, y: number, z: number, n: number, speed: number): void {
    for (let i = this.n(n); i > 0; i--) this.h.cards.leaf.add(x, y, z, { life: 0.8 + R() * 0.7, w0: 0.1 + R() * 0.07, w1: 0.1, a: GREEN, b: GREEN2, add: 0, rot: R() * 6, spin: S() * 14, vx: S() * speed, vy: R() * speed * 0.8, vz: S() * speed, drag: 2, g: 1.6, flutter: 3 })
  }

  /** A curl of wind: part of a circle, drawn as a thin ribbon. */
  swirl(x: number, y: number, z: number, r: number, pal: Pal, life: number, flat = false, width = 0.05): void {
    const t0 = R() * 6.283, len = 2.4 + R() * 2, tilt = flat ? S() * 0.15 : S() * 1.3, yaw = R() * 6.283
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt)
    for (let k = 0; k < 12; k++) {
      const a = t0 + (k / 11) * len, q = r * (0.85 + 0.15 * (k / 11))
      const px = Math.cos(a) * q, pz = Math.sin(a) * q
      const py = pz * st, qz = pz * ct
      BUF[k * 3] = x + px * cy - qz * sy
      BUF[k * 3 + 1] = y + py
      BUF[k * 3 + 2] = z + px * sy + qz * cy
    }
    this.h.strips.line(BUF, 12, width * (0.6 + r * 0.5), pal, life, 1, 0.4, 0.8)
  }

  /** A jagged spark line from a to b. */
  bolt(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pal: Pal, width: number, life: number): void {
    const n = 14, j = Math.hypot(bx - ax, by - ay, bz - az) * 0.09
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), w = k === 0 || k === n - 1 ? 0 : j
      BUF[k * 3] = ax + (bx - ax) * u + S() * w
      BUF[k * 3 + 1] = ay + (by - ay) * u + S() * w
      BUF[k * 3 + 2] = az + (bz - az) * u + S() * w
    }
    this.h.strips.line(BUF, n, width, pal, life, 1, 0.9, 1)
  }

  // --- element bursts ---------------------------------------------------------------------
  /** A fire burst. r: radius in metres. Big ones get smoke, a ground ring, scorch and stones. */
  fireBlast(x: number, y: number, z: number, r: number): void {
    const h = this.h
    const floor = h.groundAt(x, z, y - 0.9)
    const low = y - floor < r * 0.9 + 0.6 && !h.air(x, y - r * 0.5, z)
    h.cards.star.add(x, y, z, { life: 0.12 + r * 0.008, w0: r * 1.1, w1: r * 2.1, a: WHITE, b: FIRE.mid, rot: R() * 6, add: 0.2 })
    h.cards.glow.add(x, y, z, { life: 0.35, w0: r * 2.4, w1: r * 1.6, a: FIRE.mid, b: FIRE.edge, alpha: 0.6 })
    h.cards.ring.add(x, low ? floor + 0.15 : y, z, { life: 0.35 + r * 0.03, w0: r * 0.5, w1: r * 2.7, a: FIRE.core, b: FIRE.edge, mode: MODE.FLAT, ay: 1, add: 0.5 })
    const n = this.n(9 + r * 4.2)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 * 2.4 + R(), e = low ? R() * 0.9 : S() * 0.9
      const c = Math.sqrt(1 - e * e), sp = r * (1.7 + R() * 1.9)
      h.blobs.add(x + Math.cos(a) * c * r * 0.18, y + e * r * 0.15, z + Math.sin(a) * c * r * 0.18, {
        pal: FIRE, r0: r * (0.13 + R() * 0.09), r1: r * (0.2 + R() * 0.12), life: 0.38 + R() * 0.28 + r * 0.035, delay: R() * 0.04,
        vx: Math.cos(a) * c * sp, vy: e * sp * 0.9 + 1, vz: Math.sin(a) * c * sp, drag: 4.4, g: -3.2, stretch: 0.3, amp: 0.45, hold: 0.22, heat: 0.12,
      })
    }
    this.embers(x, y, z, 6 + r * 4, 3 + r * 0.8, 0.8 + r * 0.35)
    for (let i = this.n(5 + r * 2); i > 0; i--) {
      const a = R() * 6.283, e = R() * 0.9, sp = 7 + r * 2.4
      h.cards.streak.add(x, y, z, { life: 0.22 + R() * 0.15, w0: 0.07 + r * 0.014, w1: 0.02, h0: 0.5 + r * 0.16, h1: 0.3, a: FIRE.core, b: FIRE.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: e * sp, vz: Math.sin(a) * sp, drag: 4, follow: true, add: 0.6 })
    }
    h.flash(x, y + 0.5, z, FIRE.light, 40 + r * 26, 6 + r * 2.2, 0.5 + r * 0.03)
    if (low) {
      h.decals.add(x, floor, z, { tile: TILE.SCORCH, r: r * 0.95, life: 9, color: SCORCH, alpha: 0.9, glow: FIRE.edge, glowLife: 2.2 })
      this.dust(x, floor, z, 0.4 + r * 0.3)
    }
    if (r > 2) for (let k = this.n(3 + r); k > 0; k--) {
      const a = R() * 6.283, d = r * R() * 0.6
      h.blobs.add(x + Math.cos(a) * d, y + r * 0.2, z + Math.sin(a) * d, { pal: SMOKE, lit: 1, r0: r * 0.12, r1: r * (0.2 + R() * 0.12), life: 0.9 + R() * 0.6, delay: 0.16 + R() * 0.18, vx: Math.cos(a) * r * 0.35, vy: 1.6 + R() * 1.6 + r * 0.2, vz: Math.sin(a) * r * 0.35, drag: 1.4, g: -0.8, amp: 0.45, flow: 0.14, hold: 0.25 })
    }
    if (r > 5) {
      this.shell(x, y, z, r * 0.95, FIRE, 0.5)
      this.shell(x, y, z, r * 0.6, FIRE, 0.34)
      // a sun or a barrel: the ground breaks, a column stands for a moment
      h.punch = Math.max(h.punch, 0.8)
      if (low) this.slam(x, floor, z, r * 0.55, FIRE)
      h.cards.ring.add(x, y + r * 0.2, z, { life: 0.5, w0: r * 0.4, w1: r * 3.2, a: FIRE.core, b: FIRE.mid, add: 0.6 })
      for (let k = this.n(14); k > 0; k--) h.blobs.add(x + S() * r * 0.16, y, z + S() * r * 0.16, { pal: FIRE, r0: r * 0.12, r1: r * 0.24, life: 0.8 + R() * 0.5, delay: 0.08 + k * 0.016, vx: S() * 1.6, vy: r * (1.0 + R() * 0.9), vz: S() * 1.6, drag: 1.5, g: -1, stretch: 0.3, amp: 0.45, hold: 0.25 })
    }
  }

  /** A splash: a crown of water, drops and foam. */
  splash(x: number, y: number, z: number, r: number, ice = false): void {
    const h = this.h
    const floor = h.groundAt(x, z, y)
    const n = this.n(9 + r * 6)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 + S() * 0.2, sp = r * (1.5 + R() * 0.6)
      h.blobs.add(x + Math.cos(a) * r * 0.3, y + 0.1, z + Math.sin(a) * r * 0.3, { pal: WATER, r0: 0.09 + r * 0.055, r1: 0.05, life: 0.45 + R() * 0.2, vx: Math.cos(a) * sp, vy: 2.6 + r * 1.3 + R(), vz: Math.sin(a) * sp, g: 13, stretch: 1.3, amp: 0.25, hold: 0.7 })
    }
    for (let k = this.n(8 + r * 5); k > 0; k--) h.cards.dot.add(x, y + 0.2, z, { life: 0.45 + R() * 0.3, w0: 0.07 + R() * 0.05, w1: 0.03, a: ICE.core, b: WATER.mid, add: 0.3, vx: S() * r * 2.4, vy: 2.5 + R() * (2 + r * 1.4), vz: S() * r * 2.4, g: 12 })
    this.groundRing(x, y, z, r * 1.25, ice ? ICE : WATER, 0.42)
    h.decals.add(x, floor, z, { tile: ice ? TILE.FROST : TILE.WET, r: r * 1.1, life: 5, color: ice ? [0.75, 0.92, 1] : [0.02, 0.05, 0.09], alpha: ice ? 0.8 : 0.45 })
    for (let k = this.n(3 + r * 2); k > 0; k--) h.blobs.add(x + S() * r * 0.4, y + 0.1, z + S() * r * 0.4, { pal: STEAM, lit: 1, r0: 0.12, r1: 0.24 + r * 0.1, life: 0.5 + R() * 0.3, vx: S() * 1.5, vy: 0.9, vz: S() * 1.5, drag: 2, amp: 0.4, flow: 0.12, hold: 0.2 })
    h.flash(x, y + 0.6, z, WATER.light, 14 + r * 8, 4 + r * 2, 0.3)
    if (ice) this.shards(x, y, z, 5 + r * 4, 2.5 + r * 1.4, 0.13 + r * 0.03, floor)
  }

  /** A burst in the air: the element flies out to all sides of a ball in thick tongues, then smoke or steam stays. */
  ballBurst(x: number, y: number, z: number, r: number, pal: Pal, cloud = true): void {
    const h = this.h, fire = pal.kind === 'fire', water = pal.kind === 'water', earth = pal.kind === 'earth'
    h.cards.star.add(x, y, z, { life: 0.14, w0: r * 1.2, w1: r * 2.4, a: WHITE, b: pal.edge, rot: R() * 6, add: 0.25 })
    h.cards.glow.add(x, y, z, { life: 0.4, w0: r * 2.6, w1: r * 1.4, a: pal.mid, b: pal.edge, alpha: 0.55 })
    this.shell(x, y, z, r * 0.8, pal, 0.16)
    const n = this.n(16 + r * 6), off = R() * 6
    for (let k = 0; k < n; k++) {
      const v = 1 - (2 * (k + 0.5)) / n, c = Math.sqrt(1 - v * v), a = off + k * 2.39996, sp = r * (2.2 + R() * 3.2)
      h.blobs.add(x + Math.cos(a) * c * r * 0.15, y + v * r * 0.15, z + Math.sin(a) * c * r * 0.15, {
        pal, r0: r * (0.1 + R() * 0.1), r1: r * (fire ? 0.1 : 0.04), life: 0.45 + R() * 0.5, delay: R() * 0.05, vx: Math.cos(a) * c * sp, vy: v * sp + 1.5, vz: Math.sin(a) * c * sp,
        drag: fire ? 3.4 : 1.8, g: fire ? -2 : 11, stretch: 1.1, amp: 0.4, hold: 0.3, heat: fire ? 0.12 : 0,
      })
    }
    if (earth) this.pebbles(x, y, z, 14 + r * 3, 6 + r, 0.16 + r * 0.03, y - 40)
    if (water) for (let k = this.n(26 + r * 5); k > 0; k--) {
      const a = R() * 6.283, v = S(), c = Math.sqrt(1 - v * v), sp = r * (2 + R() * 3)
      h.cards.dot.add(x, y, z, { life: 0.8 + R() * 0.7, w0: 0.1 + R() * 0.08, w1: 0.03, a: ICE.core, b: WATER.mid, add: 0.3, vx: Math.cos(a) * c * sp, vy: v * sp + 3, vz: Math.sin(a) * c * sp, g: 13, drag: 0.8 })
    } else this.embers(x, y, z, 14 + r * 5, 4 + r, 1.5 + r * 0.4)
    if (cloud) for (let k = this.n(9 + r * 1.6); k > 0; k--) {
      const a = R() * 6.283, v = S() * 0.8, sp = r * (0.5 + R() * 0.9)
      h.blobs.add(x + Math.cos(a) * r * 0.3, y + v * r * 0.3, z + Math.sin(a) * r * 0.3, { pal: water ? STEAM : SMOKE, lit: 1, r0: r * 0.14, r1: r * (0.26 + R() * 0.16), life: 1.3 + R() * 1.1, delay: 0.1 + R() * 0.18, vx: Math.cos(a) * sp, vy: v * sp + 1, vz: Math.sin(a) * sp, drag: 1.5, g: -0.6, amp: 0.45, flow: 0.13, hold: 0.25 })
    }
    h.flash(x, y, z, pal.light, 60 + r * 26, 8 + r * 2.4, 0.6)
  }

  windBurst(x: number, y: number, z: number, r: number): void {
    const h = this.h
    h.cards.ring.add(x, y, z, { life: 0.3, w0: r * 0.4, w1: r * 2.2, a: AIR.core, b: AIR.edge, add: 0.3, alpha: 0.9 })
    h.cards.ring.add(x, h.groundAt(x, z, y - 0.9) + 0.12, z, { life: 0.4, w0: r * 0.5, w1: r * 2.4, a: AIR.core, b: AIR.edge, mode: MODE.FLAT, ay: 1, add: 0.2, alpha: 0.7 })
    for (let k = this.n(5 + r * 2); k > 0; k--) this.swirl(x + S() * 0.2, y + S() * r * 0.35, z + S() * 0.2, r * (0.4 + R() * 0.55), AIR, 0.3 + R() * 0.2, true, 0.07)
    this.leaves(x, y, z, 4 + r * 2, 3 + r)
    this.dust(x, h.groundAt(x, z, y - 0.9), z, 0.4 + r * 0.25)
  }

  /** A burst of a hero's own energy. */
  energyBlast(x: number, y: number, z: number, r: number, pal: Pal): void {
    const h = this.h
    h.cards.star.add(x, y, z, { life: 0.13, w0: r * 0.9, w1: r * 1.8, a: WHITE, b: pal.edge, rot: R() * 6, add: 0.2 })
    h.cards.glow.add(x, y, z, { life: 0.3, w0: r * 2.2, w1: r * 1.5, a: pal.mid, b: pal.edge, alpha: 0.6 })
    h.cards.ring.add(x, y, z, { life: 0.34, w0: r * 0.4, w1: r * 2.3, a: pal.core, b: pal.edge, add: 0.5 })
    this.shell(x, y, z, r, pal, 0.34)
    const n = this.n(7 + r * 3)
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 6.283 * 2.4 + R(), e = S() * 0.8, c = Math.sqrt(1 - e * e), sp = r * (2 + R() * 1.8)
      h.blobs.add(x, y, z, { pal, r0: r * (0.1 + R() * 0.07), r1: r * 0.05, life: 0.3 + R() * 0.25, vx: Math.cos(a) * c * sp, vy: e * sp + 0.6, vz: Math.sin(a) * c * sp, drag: 3.6, stretch: 1.1, amp: 0.35, hold: 0.3, heat: 0.05 })
    }
    for (let i = this.n(6 + r * 3); i > 0; i--) {
      const a = R() * 6.283, e = S(), sp = 6 + r * 3
      h.cards.streak.add(x, y, z, { life: 0.2 + R() * 0.12, w0: 0.06 + r * 0.014, w1: 0.01, h0: 0.4 + r * 0.18, h1: 0.2, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: e * sp, vz: Math.sin(a) * sp, drag: 5, follow: true })
    }
    const floor = h.groundAt(x, z, y - 0.9)
    if (y - floor < r) {
      this.groundRing(x, floor, z, r * 1.2, pal)
      this.dust(x, floor, z, 0.3 + r * 0.25)
      if (r > 2.5) h.decals.add(x, floor, z, { tile: TILE.CRACK, r: r * 0.9, life: 6, color: SOIL, alpha: 0.9, glow: pal.edge, glowLife: 0.9 })
    }
    if (pal.kind === 'lightning') {
      this.pieces(x, y, z, Math.min(1, r / 3), pal)
      // out of the sky into the middle of it
      if (r > 1.8 && y - h.groundAt(x, z, y - 0.9) < 3) for (let i = 0; i < 3; i++) this.bolt(x + S() * 3, y + 17, z + S() * 3, x + S() * 0.3, h.groundAt(x, z, y - 0.9), z + S() * 0.3, pal, 0.2 + r * 0.05 - i * 0.05, 0.2 + i * 0.07)
      // long bolts that hold on to the floor around it
      for (let i = this.n(3 + r); i > 0; i--) {
        const a = R() * 6.283, d = r * (0.7 + R() * 0.7), gx = x + Math.cos(a) * d, gz = z + Math.sin(a) * d
        this.bolt(x, y, z, gx, h.groundAt(gx, gz, y - 0.9) + 0.05, gz, pal, 0.06 + r * 0.012, 0.16 + R() * 0.12)
      }
    } else if (pal.kind === 'shadow') {
      // the light goes out for a moment: a dark ball, then the smoke stays
      h.cards.star.add(x, y, z, { life: 0.2, w0: r * 2.2, w1: r * 1.1, a: DARK, b: SHADOW.edge, rot: R() * 6, add: 0, alpha: 0.9 })
      this.wisps(x, y, z, 10 + r * 6, 2 + r * 0.6)
      for (let i = this.n(5 + r * 2); i > 0; i--) h.blobs.add(x + S() * r * 0.4, y + S() * r * 0.3, z + S() * r * 0.4, { pal: GLOOM, lit: 1, r0: r * 0.12, r1: r * (0.24 + R() * 0.14), life: 0.9 + R() * 0.8, vx: S() * r, vy: 0.6 + R() * r * 0.5, vz: S() * r, drag: 1.8, g: -0.5, amp: 0.45, flow: 0.25, hold: 0.25 })
    }
    h.flash(x, y, z, pal.light, 24 + r * 16, 5 + r * 2, 0.35)
    if (r > 4) h.punch = Math.max(h.punch, 0.55)
  }

  /** The right burst for a palette. */
  blast(x: number, y: number, z: number, r: number, pal: Pal): void {
    const floor = this.h.groundAt(x, z, y - 0.9)
    // nothing to stand on: no crown, no wall, no ring that needs a floor
    if (r > 1.6 && (pal.kind === 'fire' || pal.kind === 'water' || pal.kind === 'earth') && this.h.air(x, y - Math.min(r, 2), z)) return this.ballBurst(x, y, z, Math.min(6, r * 0.7), pal, r > 3)
    if (pal.kind === 'fire') this.fireBlast(x, y, z, r)
    else if (pal.kind === 'water') this.splash(x, Math.min(y, floor + 0.4), z, r, true)
    else if (pal.kind === 'earth') {
      this.slam(x, floor, z, r * 0.8)
      if (r > 5) this.h.punch = Math.max(this.h.punch, 0.8)
    } else if (pal.kind === 'air') this.windBurst(x, y, z, r)
    else this.energyBlast(x, y, z, r, pal)
  }

  ko(x: number, y: number, z: number, pal: Pal): void {
    const h = this.h
    this.hit(x, y, z, 1, pal)
    h.cards.star.add(x, y, z, { life: 0.26, w0: 3.4, w1: 5.2, a: WHITE, b: pal.mid, rot: R() * 6, add: 0.15 })
    h.cards.ring.add(x, y, z, { life: 0.5, w0: 0.8, w1: 7, a: pal.core, b: pal.edge, add: 0.5 })
    h.cards.ring.add(x, y, z, { life: 0.55, delay: 0.08, w0: 0.5, w1: 5, a: HIT.core, b: HIT.edge, add: 0.5 })
    this.shell(x, y, z, 2.1, pal, 0.4)
    for (let i = this.n(26); i > 0; i--) {
      const a = R() * 6.283, e = S() * 0.9, sp = 13 + R() * 9
      h.cards.streak.add(x, y, z, { life: 0.3 + R() * 0.2, w0: 0.13, w1: 0.03, h0: 1.5, h1: 0.8, a: pal.core, b: pal.edge, mode: MODE.ALONG, vx: Math.cos(a) * sp, vy: e * sp, vz: Math.sin(a) * sp, drag: 4.5, follow: true, add: 0.5 })
    }
    h.flash(x, y, z, pal.light, 130, 16, 0.5)
    h.punch = Math.max(h.punch, 0.9)
  }

  /** Expanding skins of energy, kept in a small list that the hub draws. */
  private skins: { x: number; y: number; z: number; r: number; pal: Pal; t: number; life: number; seed: number }[] = []
  shell(x: number, y: number, z: number, r: number, pal: Pal, life: number): void {
    if (this.skins.length < 14) this.skins.push({ x, y, z, r, pal, t: 0, life, seed: R() * 9 })
  }
  update(dt: number): void {
    for (let i = this.skins.length - 1; i >= 0; i--) {
      const s = this.skins[i]!
      s.t += dt
      const u = s.t / s.life
      if (u >= 1) this.skins.splice(i, 1)
      else this.h.shells.now(2, s.x, s.y, s.z, s.r * (0.35 + 0.65 * (1 - (1 - u) ** 3)), s.pal, 0.95, u, s.seed)
    }
  }

  /** Smoke from something that burns. */
  smoke(x: number, y: number, z: number, r: number): void {
    this.h.blobs.add(x + S() * r, y, z + S() * r, { pal: SMOKE, lit: 1, r0: r * 0.3, r1: r * (0.75 + R() * 0.4), life: 1.5 + R() * 0.8, vx: 0.5 + S() * 0.4, vy: 1.9 + R() * 0.9, vz: S() * 0.4, drag: 0.35, amp: 0.3, flow: 0.18, hold: 0.45 })
  }
  steam(x: number, y: number, z: number, r: number): void {
    this.h.blobs.add(x + S() * r, y, z + S() * r, { pal: STEAM, lit: 1, r0: r * 0.16, r1: r * 0.34, life: 0.6 + R() * 0.4, vx: S() * 0.8, vy: 1.6 + R(), vz: S() * 0.8, drag: 0.8, amp: 0.4, flow: 0.12, hold: 0.25 })
  }
  dirt(x: number, y: number, z: number, size: number): void {
    this.dust(x, y, z, size, DIRT)
  }
}
const BUF = new Float32Array(48 * 3)
const ROSE: RGB = [1.7, 0.62, 1.15]
const GLOOM: Pal = { kind: 'shadow', core: [0.42, 0.3, 0.62], mid: [0.22, 0.14, 0.4], edge: [0.1, 0.06, 0.22], light: 0x000000 }
