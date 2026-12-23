// Defence skills and counters: flame cloak, water shell, stone skin, wind mirror, ice mirror, ground rune, phoenix wings.
import type { SimEvent } from '../../sim/events'
import type { Fighter } from '../../sim/fighter'
import { rockColor, type Vfx } from '../vfx'
import { MODE } from './cards'
import type { Hub } from './hub'
import { TILE } from './noise'
import { AIR, FIRE, GOLD, ICE, WATER, type Pal, type RGB } from './palette'
import { STRIP } from './strips'
import { FUNNEL, SHELL } from './volumes'

const R = Math.random
const S = (): number => R() * 2 - 1
const emitN = (x: number): number => Math.floor(x + R())
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x)
const LIFE: RGB = [0.35, 1.7, 1.0]
const GREEN: Pal = { kind: 'earth', core: [1.1, 2.0, 0.7], mid: [0.5, 1.5, 0.25], edge: [0.2, 0.8, 0.1], light: 0x8cf05a }

const RIVER: Pal = { kind: 'water', core: [0.3, 0.82, 1.1], mid: [0.2, 0.62, 1.0], edge: [0.05, 0.36, 0.85], light: 0x62c0ff }

type St = { kind: number; on: number; t: number; flare: number; py: number; pyT: number; wings: number; seed: number }

/** stone plates: right, up, forward, size, flatness */
const PLATES: [number, number, number, number][] = [
  [0.36, 1.5, 0, 0.2], [-0.36, 1.5, 0, 0.2], [0.42, 1.36, 0.02, 0.15], [-0.42, 1.36, 0.02, 0.15], [0.13, 1.3, 0.21, 0.17], [-0.13, 1.3, 0.21, 0.17], [0, 1.1, 0.2, 0.16], [0, 1.34, -0.22, 0.24], [0.1, 1.08, -0.2, 0.18],
  [0.48, 1.1, 0.08, 0.13], [-0.48, 1.1, 0.08, 0.13], [0.17, 0.72, 0.12, 0.14], [-0.17, 0.72, 0.12, 0.14], [0.17, 0.36, 0.1, 0.12], [-0.17, 0.36, 0.1, 0.12],
]

export class Defences {
  private st: St[] = []
  constructor(private h: Hub, private v: Vfx) {}

  private state(id: number): St {
    return (this.st[id] ??= { kind: 0, on: 0, t: 0, flare: 0, py: 0, pyT: 0, wings: 0, seed: id * 1.9 + 0.4 })
  }
  /** Phoenix wings open for a while. */
  wings(id: number, sec: number): void {
    this.state(id).wings = Math.max(this.state(id).wings, sec)
  }

  event(e: SimEvent, f: Fighter | undefined, pal: Pal): void {
    const h = this.h, v = this.v
    if (!f) return
    const s = this.state(f.id)
    if (e.kind === 'defend') {
      s.t = 0
      s.kind = e.a
      const p = e.a === 1 ? FIRE : e.a === 2 ? WATER : e.a === 3 ? GREEN : AIR
      v.groundRing(f.pos.x, f.pos.y, f.pos.z, 2.2, p, 0.45)
      v.shell(f.pos.x, f.pos.y + 1, f.pos.z, 1.7, p, 0.35)
      h.decals.add(f.pos.x, f.pos.y, f.pos.z, { tile: TILE.RUNE, r: 1.8, life: 1.5, color: [0, 0, 0], alpha: 0, glow: p.mid, glowLife: 1.3 })
      h.flash(f.pos.x, f.pos.y + 1.2, f.pos.z, p.light, 50, 8, 0.4)
      if (e.a === 1) v.embers(f.pos.x, f.pos.y + 0.6, f.pos.z, 18, 4, 1.4)
      if (e.a === 3) {
        v.pebbles(f.pos.x, f.pos.y, f.pos.z, 12, 4, 0.13)
        v.dust(f.pos.x, f.pos.y, f.pos.z, 0.9)
      }
      return
    }
    // it worked
    s.flare = 1
    const { x, y, z } = e
    if (e.a === 1) {
      v.pieces(x, y, z, 0.5, pal)
      for (let k = 0; k < 3; k++) h.cards.ring.add(x, y, z, { life: 0.35 + k * 0.08, delay: k * 0.07, w0: 0.2, w1: 1.6 + k * 0.5, a: pal.core, b: pal.mid, add: 0.3 })
    } else if (e.a === 2) {
      h.cards.star.add(x, y, z, { life: 0.14, w0: 1.4, w1: 2.4, a: [1.6, 1.6, 1.6], b: pal.edge, rot: R() * 6, add: 0.3 })
      h.cards.ring.add(x, y, z, { life: 0.3, w0: 0.4, w1: 3, a: pal.core, b: pal.edge, add: 0.4 })
      for (let k = 0; k < 3; k++) v.swirl(x, y, z, 0.7, AIR, 0.3)
    } else if (e.a === 3) v.hit(x, y, z, 0.4, pal)
    else {
      // counter: the picture must say "parried" at once
      s.pyT = 0
      h.cards.star.add(x, y, z, { life: 0.2, w0: 5.5, w1: 7, a: [0.03, 0.012, 0.05], b: [0.03, 0.012, 0.05], rot: 0.4, add: 0, alpha: 0.85 })
      h.cards.star.add(x, y, z, { life: 0.26, w0: 3.6, w1: 5.4, a: [1.8, 1.8, 1.8], b: pal.mid, rot: R() * 6, add: 0.25 })
      for (let k = 0; k < 3; k++) h.cards.ring.add(x, y, z, { life: 0.4 + k * 0.08, delay: k * 0.06, w0: 0.5, w1: 5 + k * 2, a: pal.core, b: pal.edge, add: 0.5 })
      v.shell(x, y, z, 2.6, pal, 0.4)
      if (pal.kind === 'water') v.shards(x, y - 0.6, z, 26, 8, 0.36, f.pos.y)
      h.punch = Math.max(h.punch, 0.6)
      h.flash(x, y, z, pal.light, 150, 14, 0.45)
    }
  }

  fighter(f: Fighter, x: number, y: number, z: number, dt: number): void {
    const h = this.h, v = this.v, s = this.state(f.id)
    const t = h.time
    s.flare = Math.max(0, s.flare - dt * 2.6)
    const active = f.dfT > 0
    if (active) s.kind = f.dfKind
    const was = s.on
    s.on += ((active ? 1 : 0) - s.on) * (1 - Math.exp(-dt * (active ? 9 : 7)))
    s.t += dt
    const fx = -Math.sin(f.facing), fz = -Math.cos(f.facing)
    // right of the fighter
    const rx = Math.cos(f.facing), rz = -Math.sin(f.facing)
    if (s.on > 0.03) {
      const warn = active && f.dfT < 45 ? 0.65 + 0.35 * Math.sin(t * 26) : 1
      if (s.kind === 1) {
        const big = 1 + s.flare * 0.45
        h.funnels.now(FUNNEL.AURA, x, y - 0.03, z, 0.74 * big, 2.25 * big, FIRE, s.seed, s.on * warn, 0.4, 0, 0.06)
        // a split cape of flame: tongues from both shoulders, open in the middle so the hero stays visible
        for (let k = 0; k < 4; k++) {
          const q = [-1.25, -0.8, 0.8, 1.25][k]!
          for (let i = 0; i < 9; i++) {
            const u = 1 - i / 8 // tail first
            const out = 0.2 + u * (0.55 + 0.25 * Math.abs(q)) * big, sway = Math.sin(t * 7 + k * 1.3 - u * 4) * 0.16 * u
            LINE[i * 3] = x + rx * (q * (0.24 + u * 0.42) + sway) - fx * out - f.vel.x * 0.05 * u
            LINE[i * 3 + 1] = y + 1.52 - u * (1.15 - Math.abs(q) * 0.2) + Math.sin(t * 9 + k - u * 5) * 0.07 * u
            LINE[i * 3 + 2] = z + rz * (q * (0.24 + u * 0.42) + sway) - fz * out - f.vel.z * 0.05 * u
          }
          h.strips.lineNow(LINE, 9, 0.12 * s.on * big, FIRE, s.seed + k, STRIP.FLAME, 0.15, warn)
        }
        for (let k = 0; k < 6; k++) {
          const a = t * 2.4 + k * 1.047, d = 0.62 * big
          h.cards.flame.now(x + Math.cos(a) * d, y - 0.05, z + Math.sin(a) * d, 0.26 * s.on, (0.38 + s.flare * 0.8) * s.on, MODE.UP, 0, 1, 0, 0, 0.1, s.seed + k, FIRE.core, FIRE.edge, 0, 1.6)
        }
        if (emitN(dt * 22)) v.embers(x, y + 0.8, z, 1, 2.6)
        h.light(x, y + 1.1, z, FIRE.light, (26 + s.flare * 60) * s.on, 9)
      } else if (s.kind === 2) {
        const r = 1.32 * (0.6 + 0.4 * s.on) + s.flare * 0.1 * Math.sin(t * 50)
        h.shells.now(SHELL.BUBBLE, x, y + 0.98, z, r, RIVER, s.on * 0.75 * warn, 0, s.seed)
        h.shells.now(SHELL.WIND, x, y + 0.98, z, r * 0.98, RIVER, s.on * (0.6 + s.flare * 0.4) * warn, 0, s.seed)
        // two rivers run around the ball
        for (let b = 0; b < 2; b++) h.tubes.now((u, o) => {
          const a = u * 4.4 + t * (b ? -3.4 : 3.1) + b * 2, e = Math.sin(a * 0.5 + b * 1.7 + t * 0.6) * 0.75
          const c = Math.sqrt(1 - e * e * 0.9)
          o.set(x + Math.cos(a) * c * r, y + 0.98 + e * r, z + Math.sin(a) * c * r)
        }, u => (0.075 * Math.sin(clamp01(u * 0.96 + 0.02) * 3.1416) ** 0.6 + 0.003) * s.on, WATER.mid)
        for (let k = emitN(dt * 13); k > 0; k--) h.cards.dot.add(x + S() * 0.6, y + R() * 0.9, z + S() * 0.6, { life: 0.9, w0: 0.1, w1: 0.03, a: [1.2, 1.9, 1.5], b: LIFE, vy: 1.1 + R(), flutter: 0.9 })
        h.light(x, y + 1, z, WATER.light, 16 * s.on, 7)
      } else if (s.kind === 3) {
        PLATES.forEach(([r, u, fw, size], k) => {
          // each plate circles in from outside and locks on with a small knock
          const w = clamp01((s.t - k * 0.02) / 0.32), far = (1 - w) ** 2 * 2.2, a = (1 - w) * 5 + k
          const bob = Math.sin(t * 2 + k) * 0.01, e = size * (w >= 1 ? 1 : 0.7 + w * 0.4) * Math.min(1, s.on * 1.6)
          const px = r * (1 + far) + Math.cos(a) * far * 0.5, pf = fw * (1 + far) + Math.sin(a) * far * 0.5
          const c = rockColor(k)
          h.solid[k % 2 ? 'rock1' : 'rock0'].now(x + rx * px + fx * pf, y + u + bob + far * 0.3, z + rz * px + fz * pf, k * 0.7, f.facing + k, k * 1.3, e, e * 0.85, e, c[0], c[1], c[2])
        })
        if (emitN(dt * 9)) h.cards.dot.add(x + S() * 0.5, y + R() * 1.6, z + S() * 0.5, { life: 0.6, w0: 0.08, w1: 0.02, a: GREEN.core, b: GREEN.mid, vy: 0.8 })
        if (warn < 0.7 && emitN(dt * 16)) v.pebbles(x, y + 1, z, 1, 1.2, 0.07, y)
        h.light(x, y + 1, z, GREEN.light, 9 * s.on, 5)
        if (!active && was > 0.9) for (const [r, u, fw, size] of PLATES) h.bit('rock0', x + rx * r + fx * fw, y + u, z + rz * r + fz * fw, rx * r * 6 + S(), 2 + R() * 2, rz * r * 6 + S(), size, 1.3, rockColor(R() * 3 | 0), y)
        if (!active) s.on = 0
      } else if (s.kind === 4) {
        const r = 1.35 * (0.5 + 0.5 * s.on) * (1 + s.flare * 0.12)
        for (let k = 0; k < 4; k++) {
          const a = t * (2.3 + k * 0.5) + k * 1.57
          h.cards.ring.now(x, y + 1, z, r * 2.15, r * 2.15, MODE.FLAT, Math.sin(a) * 0.9, 0.55 - k * 0.25, Math.cos(a) * 0.9, t * 6, 0.5, s.seed + k, AIR.core, AIR.edge, 0.35, 0.85 * s.on * warn)
        }
        h.shells.now(SHELL.WIND, x, y + 1, z, r, AIR, 0.6 * s.on * warn, 0, s.seed)
        // mirror blades on two orbits
        for (let k = 0; k < 8; k++) {
          const a = t * (k % 2 ? 5.5 : -4.6) + k * 1.571, yy = y + (k % 2 ? 1.35 : 0.7) + Math.sin(a * 0.7) * 0.15
          h.energy.crescent.along(x + Math.cos(a) * r, yy, z + Math.sin(a) * r, Math.cos(a), 0.05, Math.sin(a), 0, 0.42 * s.on, 0.42 * s.on, 0.6, 0.55, 0.95, 1.05)
        }
        if (emitN(dt * 14)) v.swirl(x, y + 0.3 + R() * 1.4, z, r, AIR, 0.3, true, 0.05)
        h.light(x, y + 1, z, AIR.light, 12 * s.on, 6)
      }
    }
    // --- counter stance ---
    const stance = f.pyT > 0
    if (stance && s.pyT <= 0) {
      const p = f.element === 'earth' ? GREEN : ICE
      h.cards.star.add(x + fx * 0.6, y + 1.2, z + fz * 0.6, { life: 0.16, w0: 1, w1: 2.6, a: [1.6, 1.6, 1.6], b: p.mid, rot: 0.785, add: 0.6 })
      if (f.element === 'earth') h.decals.add(x, y, z, { tile: TILE.RUNE, r: 2.7, life: f.pyT / 60 + 0.4, color: [0.3, 0.9, 0.15], alpha: 0.6, glow: GREEN.core, glowLife: f.pyT / 60 + 0.5, rot: f.facing })
    }
    s.pyT = f.pyT
    s.py += ((stance ? 1 : 0) - s.py) * (1 - Math.exp(-dt * 20))
    if (s.py > 0.04) {
      const k = s.py
      if (f.element === 'earth') {
        h.funnels.now(FUNNEL.AURA, x, y - 0.02, z, 1.15, 1.9, GREEN, s.seed, k, 0.3, 0, 0.04)
        for (let i = 0; i < 9; i++) {
          const a = i * 0.698 + t * 1.1, c = rockColor(i), e = (0.16 + (i % 3) * 0.07) * k
          h.solid[i % 2 ? 'rock0' : 'rock1'].now(x + Math.cos(a) * 1.35, y + 0.35 + Math.sin(t * 5 + i * 2) * 0.12, z + Math.sin(a) * 1.35, a, a * 1.4, i, e, e, e, c[0], c[1], c[2])
        }
        h.light(x, y + 0.5, z, GREEN.light, 30 * k, 8)
      } else {
        const p = f.element === 'water' ? ICE : AIR
        const cx = x + fx * 0.85, cy = y + 1.1, cz = z + fz * 0.85
        // an ice mirror: a bright disc with a crown of crystals
        h.cards.ring.now(cx, cy, cz, 2.3 * k, 2.3 * k, MODE.FLAT, fx, 0.001, fz, t, 0.35, s.seed, p.core, p.edge, 0.4, 0.95)
        h.cards.ring.now(cx, cy, cz, 1.5 * k, 1.5 * k, MODE.FLAT, fx, 0.001, fz, -t * 2, 0.6, s.seed + 3, p.core, p.edge, 0.6, 0.9)
        h.cards.glow.now(cx, cy, cz, 2.4 * k, 2.4 * k, MODE.FLAT, fx, 0.001, fz, 0, 0.1, 0, p.mid, p.edge, 0.7, 0.55)
        h.shells.now(SHELL.HEX, x - fx * 0.3, cy, z - fz * 0.3, 1.3, p, k * 0.8, 0, s.seed, fx, 0.02, fz, 0.35)
        for (let i = 0; i < 12; i++) {
          const a = i * 0.5236 + Math.sin(t * 3) * 0.05, c = Math.cos(a), q = Math.sin(a), e = (i % 2 ? 0.75 : 0.5) * k
          h.solid[i % 2 ? 'crystal0' : 'crystal1'].along(cx + rx * c * 0.8, cy + q * 0.8, cz + rz * c * 0.8, rx * c + fx * 0.18, q, rz * c + fz * 0.18, a, e * 0.9, e, e * 0.9, 1, 1, 1)
        }
        h.light(cx, cy, cz, p.light, 34 * k, 8)
      }
    }
    // --- REBIRTH: wings of fire ---
    if (s.wings > 0) {
      s.wings -= dt
      const open = clamp01(s.wings * 3.4)
      this.phoenix(x - fx * 0.18, y + 1.35, z - fz * 0.18, rx, rz, fx, fz, 2.5 * open, t * 5, 0.75, s.seed)
      h.light(x, y + 1.6, z, GOLD.light, 60 * open, 11)
      if (emitN(dt * 30)) h.cards.dot.add(x + S() * 1.4, y + R(), z + S() * 1.4, { life: 1, w0: 0.12, w1: 0.03, a: GOLD.core, b: GOLD.mid, vy: 1.6 + R() * 1.5, flutter: 1 })
    }
  }

  /** Two wings made of flame feathers. span: metres of one wing. */
  phoenix(x: number, y: number, z: number, rx: number, rz: number, fx: number, fz: number, span: number, beat: number, lift: number, seed: number, feathers = 7): void {
    if (span < 0.05) return
    const h = this.h
    for (const side of [-1, 1]) for (let k = 0; k < feathers; k++) {
      const q = k / (feathers - 1) // 0 top feather, 1 the one next to the body
      const up = lift + Math.sin(beat) * 0.35 - q * 1.35, len = span * (1 - q * 0.42)
      const c = Math.cos(up), s = Math.sin(up)
      for (let i = 0; i < 8; i++) {
        const u = 1 - i / 7 // tip first
        const w = u * len, curl = u * u * 0.32 * len
        const o = w * c, hgt = w * s - curl * (0.35 + q * 0.4) + Math.sin(u * 3.1) * 0.22 * len * (1 - q)
        const bk = curl * 0.75 + Math.sin(beat - u * 2) * 0.1 * w
        LINE[i * 3] = x + rx * side * o - fx * bk
        LINE[i * 3 + 1] = y + hgt
        LINE[i * 3 + 2] = z + rz * side * o - fz * bk
      }
      h.strips.lineNow(LINE, 8, span * (0.15 - q * 0.03), FIRE, seed + k * 0.7 + side, STRIP.FLAME, 0.15)
    }
  }
}
const LINE = new Float32Array(12 * 3)
