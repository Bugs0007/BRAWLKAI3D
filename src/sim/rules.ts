// The rules of a match. All of them run in the sim, so a replay has them too.
//   ko      the first side with so many knock-outs wins (killLimit). Everybody comes back.
//   death   DEATHMATCH: a clock. Quick returns. The most knock-outs when the time is over win; a tie goes on to the next knock-out.
//   royale  BATTLE ROYALE: one life. A storm closes in on one place. The last side that stands wins.
//   hill    KING OF THE HILL: a ring that moves. A side that stands in it alone gets points.
//   waves   SURVIVAL: team 0 against wave after wave. Who falls comes back with the next wave, if somebody still stands.
import { setForm, addPower } from './abilities/forms'
import { ticks } from './combat/tuning'
import { ACT, type Fighter } from './fighter'
import { navIsle } from './level/nav'
import { terrainAt } from './physics/geom'
import { next } from './rng'
import type { World } from './world'

export const RULES = ['ko', 'death', 'royale', 'hill', 'waves'] as const
export type RuleKind = (typeof RULES)[number]
export type RuleSetup = { kind: RuleKind; /** seconds */ time?: number; /** points of the hill */ goal?: number }

/** A circle on the map. The storm: outside of it. The hill: inside of it. */
export type Ring = { x: number; z: number; r: number; /** where it comes from and goes to, in this step */ ox: number; oz: number; or: number; nx: number; nz: number; nr: number; step: number; t: number }
export type Rule = {
  kind: RuleKind
  /** ticks left, 0 = no clock */
  left: number
  /** the time is over and nobody leads: the next knock-out wins */
  sudden: boolean
  ring: Ring
  /** by team: ticks on the hill */
  score: number[]
  goal: number
  wave: number
  /** ticks until the next wave comes */
  rest: number
  /** ids in the order in which they went out (royale) */
  out: number[]
}

export const ROYALE = {
  /** seconds that the storm stands still, and that it moves, in every step */
  first: 38, wait: 17, move: 21,
  /** part of the whole world, then of the last island */
  steps: [0.72, 0.46, 0.27, 0.15, 0.075, 0],
  /** health lost in a second outside, part of the whole, by step */
  bite: [0.015, 0.022, 0.035, 0.05, 0.08, 0.12],
  /** a knock-out gives this part of the health back, and this much power */
  heal: 0.3, power: 50,
  orbs: 5,
} as const
export const DEATH = { time: 180, back: 1.7 } as const
export const HILL = { time: 300, goal: 45, r: 8.5, stay: 32, move: 1.6 } as const
export const WAVES = { slots: 5, rest: 3.6, heal: 0.4, boss: 5 } as const

const still = (x: number, z: number, r: number): Ring => ({ x, z, r, ox: x, oz: z, or: r, nx: x, nz: z, nr: r, step: 0, t: 0 })
const lives = (f: Fighter): boolean => f.act !== ACT.DEAD && f.clone === 0

/** How far the world goes from its middle. */
export function worldSize(w: Pick<World, 'level'>): { x: number; z: number; r: number } {
  const n = w.level.nav
  if (!n) {
    const s = w.level.spawns, x = s.reduce((a, p) => a + p.x, 0) / s.length, z = s.reduce((a, p) => a + p.z, 0) / s.length
    return { x, z, r: Math.max(45, ...s.map(p => Math.sqrt((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z)) + 25)) }
  }
  const m = n.isles[0]!
  let r = m.r
  for (const q of n.isles) r = Math.max(r, Math.sqrt((q.x - m.x) * (q.x - m.x) + (q.z - m.z) * (q.z - m.z)) + q.r)
  return { x: m.x, z: m.z, r: r + 6 }
}

export function makeRule(w: World, s: RuleSetup | undefined): Rule {
  const kind = s?.kind ?? 'ko', size = worldSize(w)
  const r: Rule = { kind, left: 0, sudden: false, ring: still(size.x, size.z, size.r), score: [], goal: 0, wave: 0, rest: 0, out: [] }
  if (kind === 'death') r.left = ticks(s?.time ?? DEATH.time)
  if (kind === 'hill') {
    r.left = ticks(s?.time ?? HILL.time)
    r.goal = ticks(s?.goal ?? HILL.goal)
    const p = hillSpot(w, 0)
    r.ring = still(p.x, p.z, HILL.r)
  }
  if (kind === 'waves') r.rest = ticks(1.5)
  return r
}

/** An open place on the main island. */
function hillSpot(w: World, k: number): { x: number; z: number } {
  const way = w.level.nav?.isles[0]?.way
  if (!way || way.length === 0) return w.level.spawns[(k * 3) % w.level.spawns.length]!
  const p = way[(w.seed + k * 5) % way.length]!
  return { x: p[0], z: p[1] }
}

/** Royale: everybody begins on another island. */
export function royaleStart(w: World, k: number): { x: number; y: number; z: number } | null {
  const n = w.level.nav
  if (!n) return null
  const isle = n.isles[(k + w.seed) % n.isles.length]!, way = isle.way
  for (let i = 0; i < way.length; i++) {
    const p = way[(Math.floor(k / n.isles.length) * Math.max(1, way.length >> 1) + i) % way.length]!, g = terrainAt(w.geo.hf, p[0], p[1])
    if (g && g.h > -20) return { x: p[0], y: g.h + 1.6, z: p[1] }
  }
  return null
}

/** May he come back after a knock-out? */
export const returns = (w: World): boolean => w.rule.kind !== 'royale' && w.rule.kind !== 'waves'
export const inRing = (g: Ring, x: number, z: number, more = 0): boolean => (x - g.x) * (x - g.x) + (z - g.z) * (z - g.z) < (g.r + more) * (g.r + more)

function win(w: World, team: number): void {
  if (w.winner >= 0) return
  w.winner = team
  const f = w.fighters.find(q => q.team === team && lives(q)) ?? w.fighters.find(q => q.team === team && q.clone === 0) ?? w.fighters[0]!
  w.events.push({ kind: 'victory', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 0 })
}

/** Called for every knock-out, after the kill is counted. by: who gets it. */
export function knockedOut(w: World, t: Fighter, by: Fighter | undefined): void {
  const r = w.rule
  if (t.clone > 0) return
  if (r.kind === 'death') t.respawnT = ticks(DEATH.back)
  else if (r.kind === 'royale' || r.kind === 'waves') {
    t.respawnT = 1e9
    if (r.kind === 'royale') r.out.push(t.id)
    if (by && by !== t && by.act !== ACT.DEAD) {
      by.hp = Math.min(by.maxHp, by.hp + by.maxHp * (r.kind === 'royale' ? ROYALE.heal : 0.08))
      addPower(by, r.kind === 'royale' ? ROYALE.power : 12)
    }
  }
}

const kills = (w: World, team: number): number => w.fighters.reduce((n, f) => n + (f.team === team && f.clone === 0 ? f.kills : 0), 0)
/** The side with the most, or -1 when two sides have the same. */
function leader(teams: readonly number[], of: (t: number) => number): number {
  let best = -1, top = -1, tie = false
  for (const t of teams) {
    const n = of(t)
    if (n > top) {
      top = n
      best = t
      tie = false
    } else if (n === top) tie = true
  }
  return tie ? -1 : best
}
const sides = (w: World): number[] => {
  const s: number[] = []
  for (const f of w.fighters) if (f.clone === 0 && f.owner < 0 && !s.includes(f.team)) s.push(f.team)
  return s
}

export function stepRule(w: World): void {
  const r = w.rule
  if (r.kind === 'ko' || w.winner >= 0) return
  if (r.kind === 'death') {
    if (r.left > 0) r.left -= 1
    if (r.left <= 0) {
      const t = leader(sides(w), q => kills(w, q))
      if (t >= 0) win(w, t)
      else r.sudden = true
    }
    return
  }
  if (r.kind === 'royale') return storm(w, r)
  if (r.kind === 'hill') return hill(w, r)
  waves(w, r)
}

/** The ring goes from its old place to the new one. */
function glide(g: Ring, k: number): void {
  g.x = g.ox + (g.nx - g.ox) * k
  g.z = g.oz + (g.nz - g.oz) * k
  g.r = g.or + (g.nr - g.or) * k
}

function storm(w: World, r: Rule): void {
  const g = r.ring, wait = ticks(g.step === 0 ? ROYALE.first : ROYALE.wait), move = ticks(ROYALE.move)
  g.t += 1
  if (g.t === 1) {
    // where it goes next is known from the first moment of the wait
    const all = worldSize(w)
    g.ox = g.x
    g.oz = g.z
    g.or = g.r
    if (g.step < ROYALE.steps.length) {
      g.nr = all.r * ROYALE.steps[g.step]!
      // the last places lie on the main island, not always in its middle
      if (g.step >= 2 && g.nr > 0) {
        const p = hillSpot(w, g.step + Math.floor(next(w.rng) * 7)), dx = p.x - g.x, dz = p.z - g.z, d = Math.sqrt(dx * dx + dz * dz) || 1
        const go = Math.min(d, Math.max(0, g.r - g.nr))
        g.nx = g.x + (dx / d) * go
        g.nz = g.z + (dz / d) * go
      }
    }
  }
  if (g.t > wait) glide(g, Math.min(1, (g.t - wait) / move))
  if (g.t >= wait + move && g.step < ROYALE.steps.length - 1) {
    g.step += 1
    g.t = 0
  }
  if (w.tick % 30 === 0) {
    const bite = ROYALE.bite[Math.min(g.step, ROYALE.bite.length - 1)]! / 2
    for (const f of w.fighters) {
      if (!lives(f) || inRing(g, f.pos.x, f.pos.z)) continue
      f.hp -= f.maxHp * bite
      w.events.push({ kind: 'storm', f: f.id, x: f.pos.x, y: f.pos.y + 1, z: f.pos.z, a: f.maxHp * bite })
      if (f.hp <= 0) w.killQueue.push(f.id)
    }
  }
  const up = new Set(w.fighters.filter(lives).map(f => f.team))
  if (up.size === 1) win(w, [...up][0]!)
  // the last two fell in the same moment: the one who fell last has it
  else if (up.size === 0) win(w, w.fighters[r.out[r.out.length - 1] ?? 0]!.team)
}

function hill(w: World, r: Rule): void {
  const g = r.ring
  g.t += 1
  const stay = ticks(HILL.stay), move = ticks(HILL.move)
  if (g.t === stay) {
    g.step += 1
    const p = hillSpot(w, g.step)
    g.ox = g.x
    g.oz = g.z
    g.nx = p.x
    g.nz = p.z
  }
  if (g.t >= stay) {
    glide(g, Math.min(1, (g.t - stay) / move))
    if (g.t >= stay + move) g.t = 0
  }
  let team = -1, many = false
  for (const f of w.fighters) if (lives(f) && inRing(g, f.pos.x, f.pos.z)) {
    if (team >= 0 && team !== f.team) many = true
    team = f.team
  }
  if (team >= 0 && !many) {
    r.score[team] = (r.score[team] ?? 0) + 1
    if (r.score[team]! >= r.goal) return win(w, team)
  }
  if (r.left > 0) r.left -= 1
  if (r.left <= 0) {
    const t = leader(sides(w), q => r.score[q] ?? 0)
    if (t >= 0) win(w, t)
    else r.sudden = true
  }
}

/** What comes in wave n. */
export function waveOf(n: number, slots: number): { count: number; form: number; skill: number; boss: boolean } {
  const boss = n % WAVES.boss === 0
  return { boss, count: boss ? 1 : Math.min(slots, 1 + Math.floor(n * 0.6)), form: Math.min(4, boss ? 1 + Math.floor(n / 5) : Math.floor((n - 1) / 3)), skill: Math.min(100, 25 + n * 7) }
}

function waves(w: World, r: Rule): void {
  const mine = w.fighters.filter(f => f.team === 0 && f.clone === 0), foes = w.fighters.filter(f => f.team !== 0 && f.clone === 0)
  if (r.wave > 0 && !mine.some(lives)) return win(w, 1)
  if (foes.some(f => lives(f) || f.respawnT < 1e8)) return
  if (r.rest > 0) {
    if (r.rest === ticks(WAVES.rest)) for (const f of mine) {
      if (lives(f)) f.hp = Math.min(f.maxHp, f.hp + f.maxHp * WAVES.heal)
      else f.respawnT = 70
    }
    r.rest -= 1
    return
  }
  r.wave += 1
  r.rest = ticks(WAVES.rest)
  const q = waveOf(r.wave, foes.length)
  for (let k = 0; k < q.count; k++) {
    const f = foes[(k + r.wave) % foes.length]!
    f.formHp = 0
    setForm(f, q.form)
    f.bot = q.skill
    f.giant = q.boss ? 1.45 : 1
    f.giantT = q.boss ? 1e9 : 0
    if (q.boss) f.maxHp *= 2.2
    f.respawnT = 68 + k * 14
    f.corpse = 0
  }
  w.events.push({ kind: 'wave', f: 0, x: 0, y: 0, z: 0, a: r.wave })
}

/** SURVIVAL: the enemies wait outside of the world until their wave comes. */
export function hide(f: Fighter): void {
  f.act = ACT.DEAD
  f.hp = 0
  f.respawnT = 1e9
  f.corpse = 0
  f.pos.y = -200
}

/** Where a bot has to go because of the rule: into the ring. null: nothing calls him. */
export function call(w: World, f: Fighter): { x: number; z: number; isle: number } | null {
  const r = w.rule, g = r.ring
  if (r.kind === 'royale') {
    // he leaves in time: far away earlier than near by
    const wait = ticks(g.step === 0 ? ROYALE.first : ROYALE.wait), soon = g.t > wait - 420 || g.t === 0
    const dx = f.pos.x - g.nx, dz = f.pos.z - g.nz, d = Math.sqrt(dx * dx + dz * dz)
    if (inRing(g, f.pos.x, f.pos.z, -3) && (!soon || d < Math.max(3, g.nr - 3))) return null
    return { x: g.nx, z: g.nz, isle: w.level.nav ? navIsle(w.level.nav, g.nx, g.nz) : 0 }
  }
  if (r.kind === 'hill' && !inRing(g, f.pos.x, f.pos.z, -2)) return { x: g.x, z: g.z, isle: 0 }
  return null
}
