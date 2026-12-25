// Wall runs with a steady camera. The sim reads the aim yaw in the wall's own frame (yaw 0 climbs).
// The camera stays upright, so the world aim is turned into that frame here:
// look at the wall = W climbs, look along the wall = W runs along it, look up or down adds climb or descent.
import type { Fighter } from '../sim/fighter'
import { wallUp } from '../sim/movement/flow'

export type WallCam = 'steady' | 'roll'
const KEY = 'bk3d.wallcam'

let cached: WallCam | null = null

export function storedWallCam(): WallCam {
  if (cached) return cached
  try {
    return cached = localStorage.getItem(KEY) === 'roll' ? 'roll' : 'steady'
  } catch {
    return 'steady'
  }
}

export function rememberWallCam(v: WallCam): void {
  cached = v
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* private mode */
  }
}

/** World aim -> yaw in the wall frame. last: used when the aim points straight away from the wall. */
export function wallYaw(f: Pick<Fighter, 'wnx' | 'wny' | 'wnz' | 'wfx' | 'wfy' | 'wfz'>, yaw: number, pitch: number, last: number): number {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  const [ux, uy, uz] = wallUp(f)
  // X axis of the wall frame = up x normal
  const rx = uy * f.wnz - uz * f.wny
  const rz = ux * f.wny - uy * f.wnx
  const side = fx * rx + fz * rz
  const into = -(fx * f.wnx + fz * f.wnz)
  // a small look up or down does nothing, so a level run stays level
  const tilt = Math.abs(pitch) < 0.2 ? 0 : pitch - Math.sign(pitch) * 0.2
  const up = Math.max(0, into) + Math.sin(tilt) * 1.2
  if (side * side + up * up < 0.03) return last
  // almost along the wall: snap to a level run
  if (Math.abs(up) < 0.16) return side > 0 ? -Math.PI / 2 : Math.PI / 2
  return Math.atan2(-side, up)
}

// --- the view in a match: behind the hero or through his eyes ---------------------------
const VIEW_KEY = 'bk3d.view'
let first: boolean | null = null

export function firstPerson(): boolean {
  if (first !== null) return first
  try {
    first = localStorage.getItem(VIEW_KEY) === 'eyes'
  } catch {
    first = false
  }
  return first
}

export function rememberFirstPerson(on: boolean): void {
  first = on
  try {
    localStorage.setItem(VIEW_KEY, on ? 'eyes' : 'behind')
  } catch {
    /* private mode */
  }
}

// --- the camera of a transformation -----------------------------------------------------
const POWER_KEY = 'bk3d.powercam'
let power: boolean | null = null

/** Does the camera swing to the front when you change form? Off by default for people who want less motion. */
export function storedPowerCam(): boolean {
  if (power !== null) return power
  try {
    const v = localStorage.getItem(POWER_KEY)
    power = v ? v === 'on' : !matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    power = true
  }
  return power
}

export function rememberPowerCam(on: boolean): void {
  power = on
  try {
    localStorage.setItem(POWER_KEY, on ? 'on' : 'off')
  } catch {
    /* private mode */
  }
}
