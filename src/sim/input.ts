// One fighter's input for one tick. Small integers only, so it is cheap to
// send over the net and to store in replays.
import { TWO_PI } from './dmath'

export const BTN = {
  JUMP: 1,
  CROUCH: 2, // slide on the ground, ground pound in the air, drop from a ledge
  SHIFT: 4, // element movement
  GRAB: 8, // grab (light and heavy together do the same)
  LIGHT: 16,
  HEAVY: 32,
  GUARD: 64,
  SKILL1: 128, // E (kits: Phase 6)
  SKILL2: 256, // F
  ULT: 512, // R
  SPECIAL: 1024, // V (chord special; the element dragon)
  ART1: 2048, // 1 attack skill
  ART2: 4096, // 2 attack skill
  WARD1: 8192, // 3 defence skill
  WARD2: 16384, // 4 defence skill
  POWER: 32768, // T: transform when the power bar is full
} as const

export const AIM_UNITS = 65536

export type Intent = {
  buttons: number
  /** strafe, -127..127 (right is +) */
  mx: number
  /** forward, -127..127 (forward is +) */
  mz: number
  /** aim yaw in 1/65536 turns, 0..65535; 0 looks down -z */
  yaw: number
  /** aim pitch in 1/65536 turns, -16384..16384; + looks up */
  pitch: number
}

export const NO_INPUT: Intent = { buttons: 0, mx: 0, mz: 0, yaw: 0, pitch: 0 }

export function aimYawRad(i: Intent): number {
  return (i.yaw / AIM_UNITS) * TWO_PI
}
export function aimPitchRad(i: Intent): number {
  return (i.pitch / AIM_UNITS) * TWO_PI
}

/** Quantise an angle in radians to aim units (render side helper). */
export function quantYaw(rad: number): number {
  let u = Math.round((rad / TWO_PI) * AIM_UNITS) % AIM_UNITS
  if (u < 0) u += AIM_UNITS
  return u
}
export function quantPitch(rad: number): number {
  const u = Math.round((rad / TWO_PI) * AIM_UNITS)
  return u < -16000 ? -16000 : u > 16000 ? 16000 : u
}
export function quantAxis(v: number): number {
  const u = Math.round(v * 127)
  return u < -127 ? -127 : u > 127 ? 127 : u
}
