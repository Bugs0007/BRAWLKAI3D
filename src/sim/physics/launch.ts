// Launch state of fighters: constants and pure helpers (no world access).
import { heroDef } from '../../data/heroes'
import { MASS } from './materials'
import { ACT, type Fighter } from '../fighter'

export const LAUNCH = {
  min: 7, // m/s of old knockback needed for a launch; below it the hit only pushes
  upMin: 9, // m/s of upward speed that launches even with a small push (launchers)
  lift: 1.5, // m/s of upward speed added to every launch
  liftK: 0.1, // plus this fraction of the speed
  maxSpeed: 46,
  stunBase: 0.3, // seconds
  stunK: 0.015, // seconds per m/s
  stunMax: 1.2,
  drag: 0.003, // per tick, air
  skidFriction: 12, // m/s2 on the floor
  contactMin: 4, // m/s along the normal below which nothing happens
  splatMin: 8, // m/s along a wall below which a splat does no damage
  splatK: 1.2, // damage per m/s above splatMin (surface held)
  brokeMul: 0.5, // damage multiplier when the surface broke
  bonkK: 0.8,
  bounceMin: 9, // m/s into the floor for a ground bounce
  bounceK: 0.8,
  restitution: 0.38,
  splatStun: 24, // ticks
  techWindow: 15, // ticks after the stun ends in the air
  bodyMin: 3, // closing speed for fighter-fighter collisions
  bodyRestitution: 0.3,
  bodyDmgK: 0.002, // damage per joule of relative energy
  bodyDmgMax: 20,
} as const

export const massOf = (f: Fighter): number => MASS[heroDef(f.hero).look.build as keyof typeof MASS] ?? MASS.normal

export const splatDamage = (speed: number, broke: boolean): number => Math.max(0, LAUNCH.splatK * (speed - LAUNCH.splatMin)) * (broke ? LAUNCH.brokeMul : 1)

/** Put a fighter into the launched state with a velocity. Used by hits, blasts and body collisions. */
export function launchVel(t: Fighter, vx: number, vy: number, vz: number, stunTicks: number): void {
  const s = Math.sqrt(vx * vx + vy * vy + vz * vz)
  const k = s > LAUNCH.maxSpeed ? LAUNCH.maxSpeed / s : 1
  t.vel.x = vx * k
  t.vel.y = vy * k
  t.vel.z = vz * k
  t.state = 'launched'
  t.st = 0
  t.grounded = false
  t.kbT = 0
  t.kbX = 0
  t.kbZ = 0
  t.launchT = Math.max(t.launchT, stunTicks)
  t.stagger = Math.max(t.stagger, t.launchT)
  t.tech = 0
  t.bounces = 0
  t.skid = false
  t.fly = 0
  if (t.act !== ACT.DEAD && t.act !== ACT.STAGGER) {
    if (t.act === ACT.CAST) t.cast = 0
    t.act = ACT.STAGGER
    t.actT = 0
    t.charge = 0
  }
  t.burst = 0
  t.spin = Math.min(14, 3 + s * 0.6) * (vx + vz >= 0 ? 1 : -1)
}

/** A hit: direction (kx, kz unit), speed = the old knockback in m/s, up = extra upward m/s. */
export function launchFighter(t: Fighter, kx: number, kz: number, speed: number, up: number): void {
  const stun = Math.round(Math.min(LAUNCH.stunMax, LAUNCH.stunBase + LAUNCH.stunK * speed) * 60)
  launchVel(t, kx * speed, Math.max(up, 0) + LAUNCH.lift + LAUNCH.liftK * speed, kz * speed, stun)
}

/** Hold a fighter in the air for some ticks at height y (default: a little above, where the speed carries him). */
export function hangUp(f: Fighter, ticks: number, y?: number): void {
  if (y !== undefined) f.hangY = y
  else if (f.hang <= 0) f.hangY = f.pos.y + Math.max(-0.4, Math.min(0.5, f.vel.y * 0.05))
  f.hang = Math.max(f.hang, ticks)
}
