// No endless combos. Four rules for a fighter who is held in stun without a pause:
// 1. every further hit does less damage and stuns shorter (comboDmg, comboStun)
// 2. BREAK FREE: he presses block and pays power (BREAK.cost): a shock wave throws the enemies away
// 3. SLIP: he presses Shift and pays mana: he slips out in the direction of the keys. No shock wave
// 4. after BREAK.max ticks he breaks free by himself, at no cost
import { ACT, type Fighter } from '../fighter'
import { BTN } from '../input'
import type { World } from '../world'
import { BREATH } from './breath'
import { launchFighter } from '../physics/launch'

export const BREAK = {
  cost: 35, // power
  minT: 18, // ticks in stun before block works
  cd: 600, // ticks between two paid breaks
  max: 125, // ticks in stun (hit stop does not count): free by himself, after about 2 to 2.5 s
  slipMana: 15,
  slipT: 20, // ticks in stun before Shift works
  slipSpeed: 15,
  gap: 24, // ticks of freedom that end the combo
  radius: 4.5,
  freeHits: 6, // hits with full damage
  dmg: 0.05, // damage lost with each hit after that
  dmgMin: 0.5,
  stunFrom: 80, // ticks: from here on stuns get shorter
  stunMin: 0.35,
} as const

const held = (f: Fighter): boolean => f.act === ACT.STAGGER || f.state === 'launched' || f.downT > 0

/** Damage factor for the next hit on t. Hits very close together (a skill with pulses) count as one. */
export function comboDmg(t: Fighter): number {
  if (t.cmbT > 0 && t.cmbGap >= 8) t.cmbN += 1
  if (t.cmbT === 0) t.cmbN = 1
  t.cmbGap = 0
  return Math.max(BREAK.dmgMin, 1 - BREAK.dmg * Math.max(0, t.cmbN - BREAK.freeHits))
}

export const comboStun = (t: Fighter, n: number): number =>
  t.cmbT <= BREAK.stunFrom ? n : Math.max(4, Math.round(n * Math.max(BREAK.stunMin, 1 - (t.cmbT - BREAK.stunFrom) / 200)))

export const canBreak = (f: Fighter): boolean => f.crit === 0 && held(f) && f.downT <= 0 && f.cmbT >= BREAK.minT && f.brkCd <= 0 && f.power >= BREAK.cost && f.act !== ACT.DEAD

export const canSlip = (f: Fighter): boolean => f.crit === 0 && held(f) && f.downT <= 0 && f.cmbT >= BREAK.slipT && f.brkCd <= 0 && f.mana >= BREAK.slipMana && f.act !== ACT.DEAD

/** Once per tick for every fighter, before his move. dx, dz: world direction of the move keys (0, 0: none). */
export function comboTick(w: World, f: Fighter, pressed: number, dx = 0, dz = 0): void {
  if (f.brkCd > 0) f.brkCd -= 1
  if (f.cmbGap < 999) f.cmbGap += 1
  if (f.act === ACT.DEAD) {
    f.cmbT = f.cmbN = f.cmbFree = 0
    return
  }
  if (f.crit > 0) return
  if (!held(f)) {
    f.cmbFree += 1
    if (f.cmbFree > BREAK.gap) f.cmbT = f.cmbN = 0
    return
  }
  f.cmbFree = 0
  f.cmbT += 1
  if (pressed & BTN.GUARD && canBreak(f)) {
    f.power -= BREAK.cost
    f.brkCd = BREAK.cd
    breakFree(w, f, 0)
  } else if (pressed & BTN.SHIFT && canSlip(f)) slip(w, f, dx, dz)
  else if (f.cmbT >= BREAK.max) breakFree(w, f, 1)
  // a player in the hands of a bot: earlier. A player against a player keeps his whole air combo
  else if (f.bot === 0 && (w.fighters[f.lastHitBy]?.bot ?? 0) > 0 && (f.cmbT >= BREATH.most || f.hlpT >= BREATH.all)) breakFree(w, f, 1)
}

/** Out of the hands of the enemy: to the side of the keys, or straight away from him. */
function slip(w: World, f: Fighter, dx: number, dz: number): void {
  f.mana -= BREAK.slipMana
  rollAway(w, f, dx, dz)
}
export function rollAway(w: World, f: Fighter, dx: number, dz: number): void {
  f.brkCd = BREAK.cd / 2
  if (dx === 0 && dz === 0) {
    const e = w.fighters[f.lastHitBy]
    dx = e ? f.pos.x - e.pos.x : 0
    dz = e ? f.pos.z - e.pos.z : 1
  }
  const l = Math.sqrt(dx * dx + dz * dz) || 1
  release(f)
  f.vel.x = (dx / l) * BREAK.slipSpeed
  f.vel.z = (dz / l) * BREAK.slipSpeed
  f.vel.y = f.grounded ? 0 : 4
  f.kbX = f.vel.x
  f.kbZ = f.vel.z
  f.kbT = 9
  f.invuln = Math.max(f.invuln, 26)
  w.events.push({ kind: 'slip', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 0 })
}

/** a: 0 paid, 1 by himself */
function breakFree(w: World, f: Fighter, a: number): void {
  release(f)
  f.invuln = Math.max(f.invuln, a === 0 ? 45 : 54)
  w.events.push({ kind: 'breakout', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a })
  wave(w, f)
}

function release(f: Fighter): void {
  f.act = ACT.NONE
  f.actT = 0
  f.stagger = 0
  f.downT = 0
  f.launchT = 0
  f.state = f.grounded ? 'ground' : 'air'
  f.st = 0
  f.airTopY = f.pos.y
  f.juggle = 0
  f.hang = 0
  f.hitstop = 0
  f.kbT = 0
  f.kbX = f.kbZ = 0
  f.vel.x = f.vel.z = 0
  f.vel.y = f.grounded ? 0 : 3
  f.cmbT = f.cmbN = 0
}

function wave(w: World, f: Fighter): void {
  for (const t of w.fighters) {
    if (t === f || t.team === f.team || t.act === ACT.DEAD || t.invuln > 0) continue
    const dx = t.pos.x - f.pos.x, dy = t.pos.y - f.pos.y, dz = t.pos.z - f.pos.z
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (d > BREAK.radius) continue
    const l = Math.sqrt(dx * dx + dz * dz) || 1
    t.hang = 0
    t.follow = 0
    launchFighter(t, dx / l, dz / l, 18, 4)
  }
}
