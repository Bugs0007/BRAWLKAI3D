// Flow movement: one fighter, one tick. Clean-room rebuild of the feel of an
// elemental arena fighter: momentum, double jump, coyote time, jump buffer,
// variable jump, wall kick, wall run, ledge grab and vault, slide and slide
// jump, ground pound, landing roll, and the four element Shift moves
// (fire dash, earth ride, ice surf, air ball). Numbers: docs/specs/movement-tuning.json.
import { backSpot } from '../level/nav'
import { approach, atan2, clamp, cos, DEG, lerp, sin, turnToward } from '../dmath'
import { heroDef } from '../../data/heroes'
import { thump } from '../abilities/rocks'
import { ACT } from '../fighter'
import type { Fighter } from '../fighter'
import { canFly, speedMul } from '../abilities/forms'
import { aimPitchRad, aimYawRad, BTN, type Intent } from '../input'
import { groundProbe, ledgeProbe, moveCapsule, overlaps, wallProbe, type CtrlParams } from '../physics/controller'
import type { World } from '../world'
import type { Tuning } from './tuning'
import type { EventKind } from '../events'
import { impact } from '../physics/impact'
import { terrainAt } from '../physics/geom'
import { hurtWorld } from '../level/living'
import { hangUp, LAUNCH, massOf, splatDamage } from '../physics/launch'
import { WEIGHT } from '../physics/throw'
import { energyOf } from '../physics/materials'
import { impactHurt } from '../combat/combat'
import type { MoveResult } from '../physics/controller'

export const DT = 1 / 60
export const tk = (s: number): number => Math.round(s * 60)

type Ctx = {
  w: World
  f: Fighter
  t: Tuning
  p: CtrlParams
  pressed: number
  held: number
  mag: number
  wx: number // wish direction (unit, horizontal)
  wz: number
  fwdX: number // aim forward (horizontal)
  fwdZ: number
  ax: number // raw strafe and forward input -1..1
  az: number
  pitch: number // aim up (+) or down (-)
  hs: number // horizontal speed at the start of the tick
  noGrav: boolean // set by a state handler: skip gravity this tick
}

export function ctrlParams(t: Tuning, stepUp?: number): CtrlParams {
  const c = t.controller
  return { radius: c.radius, height: c.height, stepUp: stepUp ?? c.step_up, slopeCos: cos(c.slope_limit_deg * DEG), snap: c.ground_snap }
}

function emit(c: Ctx, kind: EventKind, a = 0): void {
  const f = c.f
  c.w.events.push({ kind, f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a })
}

function setState(f: Fighter, s: Fighter['state']): void {
  f.state = s
  f.st = 0
}

const hspeed = (f: Fighter) => Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z)

function faceToward(f: Fighter, dx: number, dz: number, rate: number): void {
  if (dx * dx + dz * dz < 1e-6) return
  f.facing = turnToward(f.facing, atan2(-dx, -dz), rate * DT)
}

function capSpeed(c: Ctx): void {
  const f = c.f
  const hs = hspeed(f)
  const max = c.t.base.max_momentum_speed
  if (hs > max) {
    f.vel.x *= max / hs
    f.vel.z *= max / hs
  }
}

// ---------- jumps ----------
function jump(c: Ctx, fromSlide: boolean): void {
  const f = c.f
  f.vel.y = c.t.base.jump_vel
  if (fromSlide) {
    f.vel.x += f.modeX * c.t.flow.slide_jump_bonus
    f.vel.z += f.modeZ * c.t.flow.slide_jump_bonus
  }
  let kind: EventKind = fromSlide ? 'slidejump' : 'jump'
  if (!fromSlide && c.mag > 0.5) {
    const ej = c.t.element_jump
    const along = c.wx * c.fwdX + c.wz * c.fwdZ
    if (f.element === 'earth' && along > 0.8 && f.sprintT >= tk(c.t.base.sprint_after)) {
      // earth leap: a long, flat forward bound
      f.vel.x = c.wx * ej.earth_leap_speed
      f.vel.z = c.wz * ej.earth_leap_speed
      f.vel.y = ej.earth_leap_up
      kind = 'leap'
    } else if (f.element === 'air' && along > -0.4 && along < 0.4) {
      // air side flip: a quick sideways hop
      const target = Math.max(ej.air_sideflip_speed, c.hs)
      f.vel.x = c.wx * target
      f.vel.z = c.wz * target
      f.vel.y = ej.air_sideflip_up
      kind = 'sideflip'
    }
  }
  setState(f, 'air')
  f.jumpBuf = 0
  f.coyote = 0
  f.jumpCut = kind === 'jump' || kind === 'slidejump'
  f.jumpY = f.pos.y
  f.airTopY = f.pos.y
  emit(c, kind, kind === 'sideflip' ? (c.wx * c.fwdZ - c.wz * c.fwdX > 0 ? 1 : -1) : 0)
  capSpeed(c)
}

function airJump(c: Ctx): void {
  const f = c.f
  f.vel.y = c.t.base.double_jump_vel
  if (c.mag > 0.1) {
    const target = Math.max(c.hs, c.t.base.run_speed * c.mag)
    f.vel.x = lerp(f.vel.x, c.wx * target, 0.7)
    f.vel.z = lerp(f.vel.z, c.wz * target, 0.7)
  }
  f.airJumps -= 1
  f.jumpBuf = 0
  f.jumpCut = true
  f.jumpY = f.pos.y
  f.airTopY = f.pos.y
  setState(f, 'air')
  emit(c, 'jump2')
}

function canKick(f: Fighter, wx: number, wz: number): boolean {
  return f.wallLock === 0 || wx * f.lastWallX + wz * f.lastWallZ < 0.7
}

function wallKick(c: Ctx, nx: number, nz: number): void {
  const f = c.f
  const fl = c.t.flow
  const vn = f.vel.x * nx + f.vel.z * nz
  const tx = f.vel.x - nx * vn
  const tz = f.vel.z - nz * vn
  f.vel.x = nx * fl.wall_kick_out + tx * 0.5
  f.vel.z = nz * fl.wall_kick_out + tz * 0.5
  f.vel.y = fl.wall_kick_up
  if (fl.wall_kick_refresh_air_jump) f.airJumps = Math.max(f.airJumps, c.t.base.air_jumps)
  f.wallRuns = 1
  f.wallLock = 18
  f.lastWallX = nx
  f.lastWallZ = nz
  f.facing = atan2(-nx, -nz)
  f.jumpBuf = 0
  f.jumpCut = false // a wall kick is a fixed push: releasing Space does not cut it
  f.jumpY = f.pos.y
  f.airTopY = f.pos.y
  setState(f, 'air')
  emit(c, 'wallkick')
  capSpeed(c)
}

// ---------- ground ----------
function groundMove(c: Ctx, accelScale = 1): void {
  const f = c.f
  const b = c.t.base
  const sprinting = c.mag > 0.7 && c.wx * c.fwdX + c.wz * c.fwdZ > 0.8
  f.sprintT = sprinting ? f.sprintT + 1 : 0
  const top = f.sprintT >= tk(b.sprint_after) ? b.sprint_speed : b.run_speed
  const target = top * c.mag
  let vx = f.vel.x
  let vz = f.vel.z
  const hs = Math.sqrt(vx * vx + vz * vz)
  if (c.mag === 0) {
    const ns = Math.max(0, hs - b.ground_decel * DT * accelScale)
    if (hs > 1e-9) {
      vx *= ns / hs
      vz *= ns / hs
    }
  } else if (hs > target + 0.01 && hs > b.run_speed * 0.9 && vx * c.wx + vz * c.wz > -0.2 * hs) {
    // momentum above the target speed: keep it, decay slowly, steer
    const ns = Math.max(target, hs - b.momentum_decay * DT)
    let ang = atan2(-vx, -vz)
    ang = turnToward(ang, atan2(-c.wx, -c.wz), b.turn_rate_deg_s * DEG * DT * 0.5)
    vx = -sin(ang) * ns
    vz = -cos(ang) * ns
  } else {
    const dx = c.wx * target - vx
    const dz = c.wz * target - vz
    const dl = Math.sqrt(dx * dx + dz * dz)
    const along = vx * c.wx + vz * c.wz
    const step = (along >= 0 ? b.ground_accel : b.ground_decel + b.ground_accel) * DT * accelScale
    if (dl <= step) {
      vx += dx
      vz += dz
    } else {
      vx += (dx / dl) * step
      vz += (dz / dl) * step
    }
  }
  f.vel.x = vx
  f.vel.z = vz
  faceToward(f, vx, vz, b.turn_rate_deg_s * DEG)
  capSpeed(c)
}

function tryAutoVault(c: Ctx): boolean {
  const f = c.f
  // from a stand too, when he pushes against the edge: else a knee-high lip can stop him for good
  const pushes = -(c.wx * f.touchWallX + c.wz * f.touchWallZ) > 0.5
  if (c.mag < 0.5 || (c.hs < 2 && !pushes)) return false
  const fl = c.t.flow
  const ledge = ledgeProbe(c.w.geo, f.pos, c.p, c.wx, c.wz, fl.vault_max_height + 0.05)
  if (!ledge) return false
  const rise = ledge.top - f.pos.y
  if (rise <= c.p.stepUp + 0.02) return false
  f.vel.y = Math.sqrt(2 * c.t.gravity * (rise + 0.3))
  f.jumpCut = false
  f.airTopY = f.pos.y
  setState(f, 'air')
  emit(c, 'vault', rise)
  return true
}

/** Ticks of straight running before a wall is climbed: a fighter who only backs or strafes into a wall stays on the floor. */
const WALL_RUN_UP = 12

/** A wall with a roof or a beam right above the head cannot be climbed. */
function roomToClimb(c: Ctx): boolean {
  const p = c.f.pos
  return !overlaps(c.w.geo, { x: p.x + c.f.touchWallX * 0.02, y: p.y + 0.6, z: p.z + c.f.touchWallZ * 0.02 }, c.p, 0.06)
}

function onGround(c: Ctx): void {
  const f = c.f
  if (f.landLag > 0) {
    groundMove(c, 0.35)
    return
  }
  if (wantShift(c)) return startShift(c)
  if (f.jumpBuf > 0) return jump(c, false)
  if (c.pressed & BTN.CROUCH && c.hs >= c.t.flow.slide_min_speed) {
    f.modeX = f.vel.x / c.hs
    f.modeZ = f.vel.z / c.hs
    f.modeSpeed = c.hs
    setState(f, 'slide')
    emit(c, 'slide')
    return
  }
  groundMove(c)
  if (tryAutoVault(c)) return
  // running into a wall too high to vault: stand on it and keep going up
  if ((f.touchWallX !== 0 || f.touchWallZ !== 0) && c.mag > 0.5 && f.sprintT >= WALL_RUN_UP && f.wallLock === 0) {
    const into = -(c.wx * f.touchWallX + c.wz * f.touchWallZ)
    if (into > 0.9 && wallProbe(c.w.geo, f.pos, c.p, 0.3) && roomToClimb(c)) {
      enterWall(c, f.touchWallX, 0, f.touchWallZ)
    }
  }
}

function onSlide(c: Ctx): void {
  const f = c.f
  if (f.jumpBuf > 0) return jump(c, true)
  if (wantShift(c)) return startShift(c)
  f.modeSpeed = Math.max(0, f.modeSpeed - c.t.base.slide_friction * DT)
  if (c.mag > 0.2) {
    const ang = turnToward(atan2(-f.modeX, -f.modeZ), atan2(-c.wx, -c.wz), 90 * DEG * DT)
    f.modeX = -sin(ang)
    f.modeZ = -cos(ang)
  }
  f.vel.x = f.modeX * f.modeSpeed
  f.vel.z = f.modeZ * f.modeSpeed
  faceToward(f, f.modeX, f.modeZ, c.t.base.turn_rate_deg_s * DEG)
  if (f.st >= tk(c.t.flow.slide_time) || f.modeSpeed < c.t.base.run_speed * 0.5) setState(f, 'ground')
}

function onRoll(c: Ctx): void {
  const f = c.f
  if (f.jumpBuf > 0) return jump(c, false)
  faceToward(f, f.vel.x, f.vel.z, c.t.base.turn_rate_deg_s * DEG)
  if (f.st >= tk(0.35)) setState(f, 'ground')
}

// ---------- air ----------
/** m/s2 taken from the sideways speed while a direction is held in the air */
const AIR_STEER = 24

function airMove(c: Ctx, control: number, target: number): void {
  const f = c.f
  if (c.mag === 0) return
  // steer: the speed across the wish direction fades, so the jump goes where the keys point
  const across = f.vel.x * c.wz - f.vel.z * c.wx
  const cut = clamp(across, -AIR_STEER * control * c.mag * DT, AIR_STEER * control * c.mag * DT)
  f.vel.x -= c.wz * cut
  f.vel.z += c.wx * cut
  const along = f.vel.x * c.wx + f.vel.z * c.wz
  const want = target * c.mag
  if (along < want) {
    const add = Math.min(c.t.base.air_accel * control * DT, want - along)
    f.vel.x += c.wx * add
    f.vel.z += c.wz * add
  }
  faceToward(f, c.wx, c.wz, c.t.base.turn_rate_deg_s * DEG * 0.5)
  capSpeed(c)
}

const DIVE = { wind: 8, reach: 13, speed: 40 } as const
/**
 * The landing smash. A short wind in the air, then the whole body goes down like a comet. With an enemy in front and below
 * it goes to him, else to where the fighter looks. to: a fixed place (end of a wind pad flight).
 */
export function startDive(w: World, f: Fighter, to?: { x: number; y: number; z: number }): void {
  setState(f, 'pound')
  let q = to
  const fx = -sin(f.aimYaw), fz = -cos(f.aimYaw)
  const r = to ? 15 : DIVE.reach
  const mx = to ? to.x : f.pos.x, mz = to ? to.z : f.pos.z
  let best = r
  for (const e of w.fighters) {
    if (e === f || e.team === f.team || e.act === ACT.DEAD || e.pos.y > f.pos.y - 1) continue
    const dx = e.pos.x - mx, dz = e.pos.z - mz
    const d = Math.sqrt(dx * dx + dz * dz)
    if (d >= best || (!to && d > 2.5 && (dx * fx + dz * fz) / d < 0.6)) continue
    best = d
    // one who slides over the floor after a crash gets slower: not so far ahead of him
    const on = e.crit > 0 ? 0.42 : 0.25
    q = { x: e.pos.x + e.vel.x * on, y: e.pos.y, z: e.pos.z + e.vel.z * on }
  }
  const drop = q ? f.pos.y - q.y : 8
  // no target: down and a little ahead. The way is never flatter than 30 degrees
  let dx = q ? q.x - f.pos.x : fx * drop * 0.25
  let dz = q ? q.z - f.pos.z : fz * drop * 0.25
  const h = Math.sqrt(dx * dx + dz * dz)
  const flat = Math.max(1, h / Math.max(0.5, drop * 1.7))
  if (!to) {
    dx /= flat
    dz /= flat
  }
  const l = Math.sqrt(dx * dx + drop * drop + dz * dz) || 1
  f.modeX = dx / l
  f.modeY = -Math.abs(drop) / l
  f.modeZ = dz / l
  if (h > 0.5) f.facing = atan2(-dx, -dz)
  f.airTopY = Math.max(f.pos.y, Math.min(f.airTopY, f.pos.y + 1))
  f.vel.x *= 0.2
  f.vel.z *= 0.2
  f.vel.y = 3
  f.gravMul = 1
}

function stepDive(c: Ctx): void {
  const f = c.f
  if (f.st < DIVE.wind) {
    f.vel.y = 3 - f.st * 0.4
    return
  }
  const v = Math.max(DIVE.speed, c.t.flow.ground_pound_speed)
  f.vel.x = f.modeX * v
  f.vel.y = f.modeY * v
  f.vel.z = f.modeZ * v
  // on the edge of a roof or a wall: go straight down
  if (f.st > 90) f.modeX = f.modeZ = 0
}

function onAir(c: Ctx): void {
  const f = c.f
  const geo = c.w.geo
  if (wantShift(c)) return startShift(c)
  if (f.jumpBuf > 0) {
    const wall = f.coyote > 0 ? null : wallProbe(geo, f.pos, c.p, 0.3)
    if (wall && canKick(f, wall.x, wall.z)) return wallKick(c, wall.x, wall.z)
    if (f.coyote > 0) return jump(c, false)
    if (f.airJumps > 0) return airJump(c)
  }
  if (c.pressed & BTN.CROUCH && !groundProbe(geo, f.pos, c.p, 1.2)) {
    startDive(c.w, f)
    return
  }
  // jump cut on release, but never below the minimum jump height
  if (f.jumpCut && !(c.held & BTN.JUMP) && f.vel.y > 0 && f.pos.y - f.jumpY >= c.t.base.min_jump_height) {
    f.vel.y *= c.t.base.jump_cut
    f.jumpCut = false
  }
  if (f.vel.y <= 0) f.jumpCut = false

  // ledge grab: falling or near the top of a jump, pushing toward a wall
  if (f.vel.y < 1.5 && c.mag > 0.3 && f.st > 4) {
    const reach = c.p.height + c.t.flow.ledge_grab_reach
    const ledge = ledgeProbe(geo, f.pos, c.p, c.wx, c.wz, reach)
    if (ledge && ledge.top - f.pos.y >= 0.9) {
      f.ledgeX = ledge.x
      f.ledgeZ = ledge.z
      f.ledgeTop = ledge.top
      f.vel.x = 0
      f.vel.y = 0
      f.vel.z = 0
      f.facing = atan2(-c.wx, -c.wz)
      f.climb = 0
      setState(f, 'ledge')
      emit(c, 'ledge')
      return
    }
  }

  // wall run: pushing on, fast enough, near a wall
  if (f.wallRuns > 0 && c.mag > 0.5 && f.vel.y > -4 && c.hs > 4.5 && f.st > 3) {
    const wall = wallProbe(geo, f.pos, c.p, 0.25)
    if (wall && canKick(f, wall.x, wall.z) && roomToClimb(c)) {
      const hx = f.vel.x / c.hs
      const hz = f.vel.z / c.hs
      const into = -(c.wx * wall.x + c.wz * wall.z)
      if (into > 0.85) {
        f.wallMode = 2
      } else if (Math.abs(hx * wall.x + hz * wall.z) < 0.6) {
        f.wallMode = 1
        const d = hx * wall.x + hz * wall.z
        const tx = hx - wall.x * d
        const tz = hz - wall.z * d
        const tl = Math.sqrt(tx * tx + tz * tz)
        f.modeX = tx / tl
        f.modeZ = tz / tl
      }
      if (f.wallMode) {
        f.wallRuns -= 1
        enterWall(c, wall.x, 0, wall.z)
        return
      }
    }
  }
  airMove(c, c.t.base.air_control, c.t.base.run_speed)
}

/** Start standing on a wall: the surface normal n (unit, out of the wall) is the new "up" for the fighter. */
function enterWall(c: Ctx, nx: number, ny: number, nz: number): void {
  const f = c.f
  const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
  f.wnx = nx / l
  f.wny = ny / l
  f.wnz = nz / l
  f.wallMode = 3
  f.wmiss = 0
  f.lastWallX = f.wnx
  f.lastWallZ = f.wnz
  const [ux, uy, uz] = wallUp(f)
  f.wfx = ux
  f.wfy = uy
  f.wfz = uz
  setState(f, 'wallrun')
  emit(c, 'wallrun', 3)
}

/** Direction up the wall: world up with the normal part removed. */
export function wallUp(f: { wnx: number; wny: number; wnz: number; wfx: number; wfy: number; wfz: number }): [number, number, number] {
  let ux = -f.wny * f.wnx
  let uy = 1 - f.wny * f.wny
  let uz = -f.wny * f.wnz
  const l = Math.sqrt(ux * ux + uy * uy + uz * uz)
  if (l < 0.2) return [f.wfx, f.wfy, f.wfz]
  ux /= l
  uy /= l
  uz /= l
  return [ux, uy, uz]
}

/**
 * Wall walk (Naruto Storm style): the wall is the floor. Input is read in the wall's own frame: the camera yaw
 * turns about the wall normal, yaw 0 climbs. No time limit. Jump kicks off, crouch drops, a ledge on top is vaulted.
 * X axis = cross(up, n), Y axis = n, Z axis = -up.
 */
function onWallRun(c: Ctx): void {
  const f = c.f
  const fl = c.t.flow
  if ((c.pressed & BTN.CROUCH) !== 0) {
    f.wallMode = 0
    f.wallLock = 12
    setState(f, 'air')
    return
  }
  if ((c.pressed & (BTN.LIGHT | BTN.HEAVY)) !== 0) {
    // an attack on the wall: step off into the air, the move starts from the buffered press
    f.wallMode = 0
    f.wallLock = 12
    setState(f, 'air')
    return
  }
  const hl = Math.sqrt(f.wnx * f.wnx + f.wnz * f.wnz)
  if (f.jumpBuf > 0) {
    f.wallMode = 0
    return wallKick(c, hl > 0.05 ? f.wnx / hl : -c.fwdX, hl > 0.05 ? f.wnz / hl : -c.fwdZ)
  }
  if (f.wmiss >= 5) {
    // the wall ended: a ledge on top is vaulted, else drop
    f.wallMode = 0
    const hx = -f.wnx
    const hz = -f.wnz
    const l = Math.sqrt(hx * hx + hz * hz)
    if (l > 0.3 && f.vel.y > 1) {
      const ledge = ledgeProbe(c.w.geo, f.pos, c.p, hx / l, hz / l, c.p.height + fl.ledge_grab_reach)
      if (ledge && ledge.top - f.pos.y >= 0.3) {
        f.ledgeX = ledge.x
        f.ledgeZ = ledge.z
        f.ledgeTop = ledge.top
        f.vel.x = f.vel.y = f.vel.z = 0
        f.facing = atan2(-hx, -hz)
        f.climb = 0
        setState(f, 'ledge')
        emit(c, 'ledge')
        return
      }
    }
    f.wallLock = 10
    setState(f, 'air')
    return
  }
  const [ux, uy, uz] = wallUp(f)
  // X axis = up x n
  const rx = uy * f.wnz - uz * f.wny
  const ry = uz * f.wnx - ux * f.wnz
  const rz = ux * f.wny - uy * f.wnx
  // wish direction in the wall frame: world formula with the aim yaw, virtual x -> X axis, virtual z -> -up
  const dx = rx * c.wx + -ux * c.wz
  const dy = ry * c.wx + -uy * c.wz
  const dz = rz * c.wx + -uz * c.wz
  const speed = fl.wall_run_speed * 0.9
  const tx = dx * c.mag * speed
  const ty = dy * c.mag * speed
  const tz = dz * c.mag * speed
  // velocity in the plane
  const vn = f.vel.x * f.wnx + f.vel.y * f.wny + f.vel.z * f.wnz
  let px = f.vel.x - f.wnx * vn
  let py = f.vel.y - f.wny * vn
  let pz = f.vel.z - f.wnz * vn
  const a = (c.mag > 0.05 ? 70 : 90) * DT
  px = approach(px, tx, a)
  py = approach(py, ty, a)
  pz = approach(pz, tz, a)
  f.vel.x = px - f.wnx * 2
  f.vel.y = py - f.wny * 2
  f.vel.z = pz - f.wnz * 2
  if (c.mag > 0.1) {
    f.wfx = dx
    f.wfy = dy
    f.wfz = dz
    const h = Math.sqrt(dx * dx + dz * dz)
    if (h > 0.05) f.facing = atan2(-dx, -dz)
  }
  f.airTopY = f.pos.y
}

function onLedge(c: Ctx): void {
  const f = c.f
  f.vel.x = 0
  f.vel.y = 0
  f.vel.z = 0
  if (c.pressed & BTN.CROUCH && f.climb === 0) {
    f.wallLock = 12
    setState(f, 'air')
    return
  }
  if (f.climb === 0) {
    if (!(f.jumpBuf > 0 || (f.st > 2 && c.mag > 0.5))) return
    if (overlaps(c.w.geo, { x: f.ledgeX, y: f.ledgeTop + 0.02, z: f.ledgeZ }, c.p)) return
    f.jumpBuf = 0
    f.modeX = f.pos.x
    f.modeY = f.pos.y
    f.modeZ = f.pos.z
    emit(c, 'vault', 1)
  }
  // pull up: first straight up, then over the edge. No jump of the position.
  f.climb += 1
  const k = Math.min(1, f.climb / CLIMB_TICKS)
  const up = ease(Math.min(1, k / 0.7))
  const over = ease(Math.max(0, (k - 0.45) / 0.55))
  f.pos.x = lerp(f.modeX, f.ledgeX, over)
  f.pos.y = lerp(f.modeY, f.ledgeTop + 0.02, up)
  f.pos.z = lerp(f.modeZ, f.ledgeZ, over)
  f.airTopY = f.pos.y
  if (k < 1) return
  f.climb = 0
  // keep going when a direction is held
  f.vel.x = c.wx * c.mag * c.t.base.run_speed * 0.6
  f.vel.z = c.wz * c.mag * c.t.base.run_speed * 0.6
  f.grounded = true
  setState(f, 'ground')
}
const CLIMB_TICKS = 13
const ease = (x: number): number => x * x * (3 - 2 * x)

// ---------- element Shift moves ----------
// All four follow the camera aim (Flowbound style). Pitch inside +-LEVEL
// counts as level, so the normal camera tilt does not build ramps.
const LEVEL = 0.15
export const SHIFT_STATES: Record<string, boolean> = { firedash: true, earthride: true, icesurf: true, airball: true, rush: true, blinkstep: true, skyflight: true }

// Hero Shift moves of the anime heroes (docs/DECISIONS.md 2026-12-04). Each is at least as good as the old element
// move it replaces: blink 12 m (fire dash 11.5 m), rush 18 m/s for 1 s (earth ride 16 m/s), flight 15 m/s for 2.5 s (air ball 12 m/s, 1.4 s).
const HERO_SHIFT = {
  blink: { range: 12, time: 0.12 },
  rush: { speed: 18, time: 1, steer: 120 },
  flight: { speed: 15, time: 2.5, gain: 0.18, brake: 0.4 },
}

/** Shift stamina (0..100): cost to start, then cost per second. Hold Shift to go on, a tap gives the short version. */
export const STAMINA = {
  fire: { start: 20, drain: 26 },
  earth: { start: 10, drain: 28 },
  water: { start: 8, drain: 24 },
  air: { start: 10, drain: 25 },
  flight: { start: 10, drain: 25 },
  dash: { start: 15, drain: 42 },
  blink: { start: 30, drain: 0 },
} as const
const REGEN = { wait: 0.35, ground: 45, air: 28 }
const SHIFT_GAP = 6 // ticks between two Shift moves
const FIRE_FLY = 17 // m/s of the held fire dash

export function staminaOf(f: Pick<Fighter, 'hero' | 'element'>): { start: number; drain: number } {
  const k = heroDef(f.hero).shift.kind
  if (k !== 'element') return STAMINA[k]
  return f.element === 'none' ? STAMINA.air : STAMINA[f.element]
}

/** Ticks until Shift can start. 0 = ready. */
export function shiftWait(w: World, f: Fighter): number {
  const lack = w.free ? 0 : staminaOf(f).start - f.stam
  return Math.max(f.shiftCd, lack > 0 ? f.stamW + Math.ceil((lack / (f.grounded ? REGEN.ground : REGEN.air)) * 60) : 0)
}

function stepStamina(c: Ctx): void {
  const f = c.f
  if (SHIFT_STATES[f.state]) {
    if (c.held & BTN.SHIFT) f.shHeld += 1
    if (!(f.state === 'firedash' && f.st < tk(c.t.shift.fire_dash.time))) f.stam = Math.max(0, f.stam - staminaOf(f).drain * DT)
    f.stamW = tk(REGEN.wait)
  } else if (f.stamW > 0) f.stamW -= 1
  else if (f.stam < 100) f.stam = Math.min(100, f.stam + (f.grounded ? REGEN.ground : REGEN.air) * DT)
  if (c.w.free) f.stam = 100
}

/** A Shift move ends: no stamina, a long hold was let go, or a tap ran its short time. */
function shiftOver(c: Ctx, tapTime: number): boolean {
  const f = c.f
  const hold = (c.held & BTN.SHIFT) !== 0
  return f.stam <= 0 || (!hold && (f.shHeld >= 15 || f.st >= tk(tapTime)))
}

function wantShift(c: Ctx): boolean {
  return ((c.pressed & BTN.SHIFT) !== 0 || c.f.shiftBuf > 0) && shiftWait(c.w, c.f) === 0
}

/** Unit aim direction from yaw and a clamped pitch; on the ground never downward. */
function aimDir(c: Ctx, minPitch: number, maxPitch: number): { x: number; y: number; z: number } {
  let pitch = clamp(c.f.aimPitch, minPitch, maxPitch)
  if (c.f.grounded && pitch < 0) pitch = 0
  const cp = cos(pitch)
  return { x: c.fwdX * cp, y: sin(pitch), z: c.fwdZ * cp }
}

/**
 * Ember's Shift: goes where WASD points, so it is also a dodge to the side or back.
 * Without WASD it follows the aim. Looking up or down counts only as far as he moves forward.
 */
function fireDir(c: Ctx, minPitch: number, maxPitch: number): { x: number; y: number; z: number } {
  const a = aimDir(c, minPitch, maxPitch)
  if (c.mag <= 0.2) return a
  const fwd = c.wx * c.fwdX + c.wz * c.fwdZ
  const y = a.y * Math.max(0, fwd)
  const l = Math.sqrt(c.wx * c.wx + c.wz * c.wz) || 1
  const h = Math.sqrt(Math.max(0, 1 - y * y)) / l
  return { x: c.wx * h, y, z: c.wz * h }
}

/** Ride heading: camera forward, WASD steers relative to the camera. */
function rideTarget(c: Ctx): { x: number; z: number } {
  return c.mag > 0.2 ? { x: c.wx, z: c.wz } : { x: c.fwdX, z: c.fwdZ }
}

function steerMode(c: Ctx, degPerSec: number): void {
  const f = c.f
  const t = rideTarget(c)
  const ang = turnToward(atan2(-f.modeX, -f.modeZ), atan2(-t.x, -t.z), degPerSec * DEG * DT)
  f.modeX = -sin(ang)
  f.modeZ = -cos(ang)
}

/** Climb angle from the aim pitch, with a level dead zone. */
function rampAngle(pitch: number, down: number, up: number): number {
  if (pitch > LEVEL) return Math.min(pitch, up)
  if (pitch < -LEVEL) return Math.max(pitch, -down)
  return 0
}

function pushRoad(c: Ctx, kind: number, pitch: number): void {
  const f = c.f
  const w = c.w
  w.roads.push({ x: f.pos.x, y: f.rideY, z: f.pos.z, yaw: f.facing, pitch, kind, born: w.tick, owner: f.id })
  if (w.roads.length > 150) w.roads.shift()
}

function startShift(c: Ctx): void {
  const f = c.f
  const s = c.t.shift
  f.shiftBuf = 0
  const cd = heroDef(f.hero).shift
  f.stam = Math.max(0, f.stam - staminaOf(f).start)
  f.stamW = tk(REGEN.wait)
  f.shHeld = 0
  if (cd.kind === 'blink') {
    const hb = HERO_SHIFT.blink
    const d = aimDir(c, -0.6, 1.2)
    const ticks = Math.max(1, tk(hb.time))
    f.modeX = d.x
    f.modeY = d.y
    f.modeZ = d.z
    f.modeSpeed = hb.range / (ticks * DT)
    f.shiftCd = SHIFT_GAP
    if (d.x * d.x + d.z * d.z > 1e-6) f.facing = atan2(-d.x, -d.z)
    setState(f, 'blinkstep')
    emit(c, 'blinkstep')
    return onBlinkStep(c)
  }
  if (cd.kind === 'dash') {
    const d = aimDir(c, 0, 0.3)
    f.modeX = d.x
    f.modeY = d.y
    f.modeZ = d.z
    f.modeSpeed = HERO_SHIFT.rush.speed
    f.shiftCd = SHIFT_GAP
    f.rushHit.length = 0
    if (d.x * d.x + d.z * d.z > 1e-6) f.facing = atan2(-d.x, -d.z)
    setState(f, 'rush')
    emit(c, 'rush')
    return onRush(c)
  }
  if (cd.kind === 'flight') {
    f.fly = 0
    f.shiftCd = 0 // the cooldown starts when the flight ends
    if (f.grounded && f.vel.y < 4) f.vel.y = 4
    setState(f, 'skyflight')
    emit(c, 'skyflight')
    return skyFlightMove(c)
  }
  switch (f.element) {
    case 'fire': {
      const d = fireDir(c, s.fire_dash.pitch_min, s.fire_dash.pitch_max)
      const ticks = Math.max(1, tk(s.fire_dash.time))
      f.modeX = d.x
      f.modeY = d.y
      f.modeZ = d.z
      f.modeSpeed = s.fire_dash.length / (ticks * DT)
      f.shiftCd = SHIFT_GAP
      if (d.x * d.x + d.z * d.z > 1e-6) f.facing = atan2(-d.x, -d.z)
      setState(f, 'firedash')
      emit(c, 'firedash')
      return onFireDash(c)
    }
    case 'earth': {
      const t = rideTarget(c)
      f.modeX = t.x
      f.modeY = 0 // ramp ticks used
      f.modeZ = t.z
      f.modeSpeed = s.earth_ride.speed
      f.shiftCd = SHIFT_GAP
      f.rideY = f.pos.y
      f.roadDist = 1
      setState(f, 'earthride')
      emit(c, 'earthride')
      return onEarthRide(c)
    }
    case 'water': {
      const t = rideTarget(c)
      f.modeX = t.x
      f.modeZ = t.z
      f.modeSpeed = s.ice_surf.speed
      f.shiftCd = SHIFT_GAP
      f.roadDist = 1
      f.rideY = f.pos.y
      if (f.vel.y < 0) f.vel.y = 0
      setState(f, 'icesurf')
      emit(c, 'icesurf')
      return onIceSurf(c)
    }
    case 'air': {
      const ab = s.air_ball
      const d = aimDir(c, -0.6, 1.2)
      f.vel.x = d.x * ab.launch_speed
      f.vel.y = Math.max(d.y * ab.launch_speed, f.grounded ? 5 : f.vel.y)
      f.vel.z = d.z * ab.launch_speed
      f.shiftCd = SHIFT_GAP
      f.airTopY = f.pos.y
      setState(f, 'airball')
      emit(c, 'airball')
      return
    }
  }
}

/** Blink: a very short, very fast step along the aim, then the speed carries on. */
function onBlinkStep(c: Ctx): void {
  const f = c.f
  const hb = HERO_SHIFT.blink
  if (f.st >= Math.max(1, tk(hb.time)) || (f.st > 1 && (f.touchWallX !== 0 || f.touchWallZ !== 0))) {
    const keep = c.t.base.sprint_speed
    f.vel.x = f.modeX * keep
    f.vel.z = f.modeZ * keep
    f.vel.y = f.modeY * keep * 0.5
    setState(f, f.grounded && f.modeY <= 0.05 ? 'ground' : 'air')
    f.airTopY = f.pos.y
    return
  }
  f.vel.x = f.modeX * f.modeSpeed
  f.vel.y = f.modeY * f.modeSpeed
  f.vel.z = f.modeZ * f.modeSpeed
}

/** Rush: a steerable charge. The shoulder hit is applied by the ability step (rushStrike). Jump leaves it, a wall stops it. */
function onRush(c: Ctx): void {
  const f = c.f
  const hr = HERO_SHIFT.rush
  const wall = f.st > 1 && (f.touchWallX !== 0 || f.touchWallZ !== 0)
  if (shiftOver(c, hr.time) || wall || (c.pressed & BTN.JUMP) !== 0) {
    const keep = wall ? 0 : Math.max(c.t.base.sprint_speed, f.modeSpeed * 0.6)
    f.vel.x = f.modeX * keep
    f.vel.z = f.modeZ * keep
    f.vel.y = c.pressed & BTN.JUMP ? c.t.base.jump_vel : 0
    setState(f, c.pressed & BTN.JUMP || !f.grounded ? 'air' : 'ground')
    f.airTopY = f.pos.y
    emit(c, 'shift_end')
    return
  }
  steerMode(c, hr.steer)
  f.vel.x = f.modeX * f.modeSpeed
  f.vel.y = f.modeY * f.modeSpeed
  f.vel.z = f.modeZ * f.modeSpeed
  if (f.vel.x !== 0 || f.vel.z !== 0) f.facing = atan2(-f.modeX, -f.modeZ)
}

/** Flight: the velocity follows the camera aim (up and down too). Shift again, C or the time limit ends it. */
function onSkyFlight(c: Ctx): void {
  const f = c.f
  const hf = HERO_SHIFT.flight
  const cd = heroDef(f.hero).shift
  if (shiftOver(c, hf.time) || (c.pressed & BTN.SHIFT) !== 0 || (c.pressed & BTN.CROUCH) !== 0 || (f.st > 12 && f.grounded)) {
    f.shiftCd = SHIFT_GAP
    setState(f, f.grounded ? 'ground' : 'air')
    f.airTopY = f.pos.y
    emit(c, 'shift_end')
    return
  }
  skyFlightMove(c)
}

function skyFlightMove(c: Ctx): void {
  const f = c.f
  const hf = HERO_SHIFT.flight
  const d = { x: c.fwdX * cos(clamp(f.aimPitch, -1.2, 1.2)), y: sin(clamp(f.aimPitch, -1.2, 1.2)), z: c.fwdZ * cos(clamp(f.aimPitch, -1.2, 1.2)) }
  const sp = hf.speed * (c.mag > 0.2 && c.wx * c.fwdX + c.wz * c.fwdZ < -0.5 ? hf.brake : 1)
  f.vel.x += (d.x * sp - f.vel.x) * hf.gain
  f.vel.y += (d.y * sp - f.vel.y) * hf.gain
  f.vel.z += (d.z * sp - f.vel.z) * hf.gain
  c.noGrav = true
  if (f.vel.x * f.vel.x + f.vel.z * f.vel.z > 0.25) f.facing = atan2(-f.vel.x, -f.vel.z)
}

function endShift(c: Ctx): void {
  const f = c.f
  setState(f, f.grounded ? 'ground' : 'air')
  f.airTopY = f.pos.y
  emit(c, 'shift_end')
}

function onFireDash(c: Ctx): void {
  const f = c.f
  const fd = c.t.shift.fire_dash
  // held: the dash goes on as a flight, steered with WASD and the aim, until the stamina is gone
  if (f.st >= tk(fd.time) && (c.held & BTN.SHIFT) !== 0 && f.stam > 0 && (c.pressed & (BTN.JUMP | BTN.CROUCH)) === 0) {
    const d = fireDir(c, -1.2, 1.2)
    f.vel.x += (d.x * FIRE_FLY - f.vel.x) * 0.16
    f.vel.y += (d.y * FIRE_FLY - f.vel.y) * 0.16
    f.vel.z += (d.z * FIRE_FLY - f.vel.z) * 0.16
    const l = Math.sqrt(f.vel.x * f.vel.x + f.vel.y * f.vel.y + f.vel.z * f.vel.z) || 1
    f.modeX = f.vel.x / l
    f.modeY = f.vel.y / l
    f.modeZ = f.vel.z / l
    faceToward(f, f.vel.x, f.vel.z, c.t.base.turn_rate_deg_s * DEG)
    return
  }
  if (f.st >= Math.max(1, tk(fd.time)) || (f.st > 1 && (f.touchWallX !== 0 || f.touchWallZ !== 0))) {
    const keep = c.t.base.sprint_speed
    f.vel.x = f.modeX * keep
    f.vel.z = f.modeZ * keep
    f.vel.y = f.modeY * keep * 0.5
    emit(c, 'firedash_end', fd.end_burst_radius)
    setState(f, f.grounded && f.modeY <= 0.05 ? 'ground' : 'air')
    f.airTopY = f.pos.y
    return
  }
  f.vel.x = f.modeX * f.modeSpeed
  f.vel.y = f.modeY * f.modeSpeed
  f.vel.z = f.modeZ * f.modeSpeed
}

/** Hold the feet on the road height: vertical speed that reaches rideY this tick. */
function holdRide(c: Ctx): void {
  const f = c.f
  f.vel.y = (f.rideY - f.pos.y) / DT
  c.noGrav = true
}

/** Wall handling for rides: slide along a wall; true when a wall blocks head-on. */
function rideWall(c: Ctx): boolean {
  const f = c.f
  if (f.touchWallX === 0 && f.touchWallZ === 0) return false
  const d = f.modeX * f.touchWallX + f.modeZ * f.touchWallZ
  if (d >= 0) return false
  const tx = f.modeX - f.touchWallX * d
  const tz = f.modeZ - f.touchWallZ * d
  const tl = Math.sqrt(tx * tx + tz * tz)
  if (tl < 0.3) return true
  f.modeX = tx / tl
  f.modeZ = tz / tl
  return false
}

function onEarthRide(c: Ctx): void {
  const f = c.f
  const er = c.t.shift.earth_ride
  if (shiftOver(c, er.max_time) || (c.pressed & BTN.CROUCH) !== 0) return endShift(c)
  if (f.jumpBuf > 0) {
    if (!er.jump_out_keeps_speed) {
      f.vel.x = f.modeX * c.t.base.run_speed
      f.vel.z = f.modeZ * c.t.base.run_speed
    }
    return jump(c, false)
  }
  if (f.st > 3 && c.hs < f.modeSpeed * 0.3 && f.modeY === 0) return endShift(c)
  if (rideWall(c)) return endShift(c)
  steerMode(c, er.steer_deg_s)
  const a = f.modeY < tk(er.ramp_time) ? Math.max(0, rampAngle(f.aimPitch, 0, er.ramp_max_deg * DEG)) : 0
  const h = f.modeSpeed * cos(a)
  f.vel.x = f.modeX * h
  f.vel.z = f.modeZ * h
  if (a > 0) {
    // a short rising rock ramp under the slab
    f.modeY += 1
    f.rideY = Math.max(f.rideY, f.pos.y) + f.modeSpeed * sin(a) * DT
    holdRide(c)
    f.roadDist += f.modeSpeed * DT
    if (f.roadDist >= 0.6) {
      f.roadDist = 0
      pushRoad(c, 1, a)
    }
  } else {
    f.rideY = f.pos.y
  }
  faceToward(f, f.modeX, f.modeZ, c.t.base.turn_rate_deg_s * DEG)
}

function onIceSurf(c: Ctx): void {
  const f = c.f
  const is = c.t.shift.ice_surf
  if (shiftOver(c, is.max_time) || (c.pressed & BTN.CROUCH) !== 0) return endShift(c)
  if (f.jumpBuf > 0) return jump(c, false)
  // stopped by something it could not ride along: leave cleanly
  if (f.st > 3 && c.hs < f.modeSpeed * 0.3) return endShift(c)
  if (rideWall(c)) return endShift(c)
  if (f.touchWallX === 0 && f.touchWallZ === 0) steerMode(c, is.steer_deg_s)
  const max = is.ramp_max_deg * DEG
  const a = rampAngle(f.aimPitch, f.grounded ? 0 : max, max)
  const h = f.modeSpeed * cos(a)
  f.vel.x = f.modeX * h
  f.vel.z = f.modeZ * h
  if (f.grounded && a <= 0) {
    // on the ground: follow it (snap keeps contact downhill)
    f.rideY = f.pos.y
    f.vel.y = 0
    c.noGrav = true
  } else {
    // on the ice road: over gaps, up ramps, down when aiming down in the air
    if (f.grounded) f.rideY = Math.max(f.rideY, f.pos.y)
    f.rideY += f.modeSpeed * sin(a) * DT
    holdRide(c)
  }
  faceToward(f, f.modeX, f.modeZ, c.t.base.turn_rate_deg_s * DEG)
  f.roadDist += f.modeSpeed * DT
  if (f.roadDist >= 0.5) {
    f.roadDist = 0
    pushRoad(c, 0, a)
  }
}

function onAirBall(c: Ctx): void {
  const f = c.f
  const ab = c.t.shift.air_ball
  if (shiftOver(c, ab.max_time) || (c.pressed & BTN.CROUCH) !== 0) return endShift(c)
  if (f.jumpBuf > 0) {
    const wall = wallProbe(c.w.geo, f.pos, c.p, 0.3)
    if (wall && canKick(f, wall.x, wall.z)) return wallKick(c, wall.x, wall.z)
    if (f.airJumps > 0) return airJump(c)
  }
  if ((c.held & BTN.SHIFT) !== 0 && f.shHeld > 12) {
    // held: the ball of wind glides up and down with the aim
    f.vel.y += (sin(clamp(f.aimPitch, -1.1, 1.1)) * 11 - f.vel.y) * 0.08
    c.noGrav = true
  }
  airMove(c, ab.air_control, Math.max(c.t.base.sprint_speed, c.hs))
}

// ---------- the tick ----------
const GRAVITY_FREE: Record<string, boolean> = { wallrun: true, ledge: true, firedash: true, pound: true, rush: true, blinkstep: true, skyflight: true }

const scaledCache = new Map<string, Tuning>()
function scaledProfile(base: Tuning, hero: string, sm: number): Tuning {
  const key = `${hero}|${sm.toFixed(3)}`
  let t = scaledCache.get(key)
  if (!t) {
    t = { ...base, base: { ...base.base, run_speed: base.base.run_speed * sm, sprint_speed: base.base.sprint_speed * sm } }
    scaledCache.set(key, t)
  }
  return t
}

/** Flight, as parts of the run speed */
const FLY = { speed: 1.25, fast: 2.45 } as const

/** Flight mode (flying forms): jump climbs, crouch descends, nothing hovers. f.fly: 1 flies, 2 flies with full power (Shift). */
function onFly(c: Ctx): void {
  const f = c.f
  // Shift: full power. He goes where he looks, also up and down
  const fast = (c.held & BTN.SHIFT) !== 0 && c.mag > 0
  if (fast && f.fly === 1) c.w.events.push({ kind: 'boost', f: f.id, x: f.pos.x, y: f.pos.y, z: f.pos.z, a: 0 })
  f.fly = fast ? 2 : 1
  const pitch = fast && c.az > 0.25 ? c.pitch : 0, flat = cos(pitch)
  const sp = c.t.base.run_speed * (fast ? FLY.fast * flat : FLY.speed)
  const k = fast ? 0.09 : c.mag > 0 ? 0.12 : 0.08
  f.vel.x += (c.wx * sp * c.mag - f.vel.x) * k
  f.vel.z += (c.wz * sp * c.mag - f.vel.z) * k
  const want = c.held & BTN.JUMP ? (fast ? 13 : 7) : c.held & BTN.CROUCH ? (fast ? -15 : -8) : sin(pitch) * c.t.base.run_speed * FLY.fast * c.mag
  const up = want > 0 && f.pos.y >= 58 ? 0 : want
  f.vel.y += (up - f.vel.y) * 0.15
  c.noGrav = true
  if (c.mag > 0.1) f.facing = atan2(-f.vel.x, -f.vel.z)
}

/** ticks both hang in the air and wait for the first air attack */
const AIR_WAIT = 62

/** After a launcher that hit: fly up next to the victim, then both hang in the air for the next combo. */
function onFollow(c: Ctx): void {
  const f = c.f
  const t = c.w.fighters[f.follow - 1]
  f.followT -= 1
  c.noGrav = true
  if (!t || t.hp <= 0 || t.grounded || (c.pressed & BTN.CROUCH) !== 0 || f.followT < -20) {
    f.follow = 0
    f.airTopY = f.pos.y
    return
  }
  let dx = t.pos.x - f.pos.x
  let dz = t.pos.z - f.pos.z
  const h = Math.sqrt(dx * dx + dz * dz)
  if (h > 0.05) {
    dx /= h
    dz /= h
    f.facing = atan2(-dx, -dz)
  } else {
    dx = -sin(f.facing)
    dz = -cos(f.facing)
  }
  const gx = (h - 1.2) * dx
  const gz = (h - 1.2) * dz
  const gy = t.pos.y - f.pos.y
  const d = Math.sqrt(gx * gx + gy * gy + gz * gz)
  const near = d < 0.5
  if (near && (t.vel.y <= 4 || f.followT <= 0)) {
    f.follow = 0
    f.vel.x = f.vel.y = f.vel.z = 0
    t.vel.x = t.vel.y = t.vel.z = 0
    hangUp(f, AIR_WAIT, t.pos.y)
    hangUp(t, AIR_WAIT, t.pos.y)
    t.launchT = Math.max(t.launchT, AIR_WAIT)
    t.stagger = Math.max(t.stagger, AIR_WAIT)
    f.airJumps = c.t.base.air_jumps
    emit(c, 'follow', 1)
    return
  }
  const sp = Math.min(30, d * 15 + 3) / (d || 1)
  f.vel.x = gx * sp
  f.vel.y = gy * sp + Math.max(0, t.vel.y) * (near ? 1 : 0.5)
  f.vel.z = gz * sp
}

// --- launched: ballistic flight after a big hit -----------------------------------
function onLaunched(c: Ctx): void {
  const f = c.f
  f.launchT -= 1
  if (f.smash > 0) {
    f.smash -= 1
    f.gravMul *= 0.45 // flat and far
    // columns, lanterns and trees next to his way go with him
    if (c.w.tick % 5 === 0 && hspeed(f) > 15) hurtWorld(c.w, f.pos.x, f.pos.y + 0.9, f.pos.z, 1.5, 34, 0)
  }
  if (f.burst > 0) {
    // the blow itself: very fast at first, then the air takes it
    f.burst -= 1
    f.vel.x *= WEIGHT.burstKeep
    f.vel.z *= WEIGHT.burstKeep
  }
  if (f.spin !== 0) f.spin *= 0.985
  if (f.grounded) {
    // skid: floor friction along the slide
    const hs = hspeed(f)
    if (hs > 0) {
      const k = Math.max(0, hs - LAUNCH.skidFriction / 60) / hs
      f.vel.x *= k
      f.vel.z *= k
    }
    f.skid = true
    f.spin = 0
  } else {
    f.vel.x *= 1 - LAUNCH.drag
    f.vel.z *= 1 - LAUNCH.drag
    f.vel.y *= 1 - LAUNCH.drag * 0.5
  }
  if (f.act === ACT.DEAD) {
    f.launchT = 2 // no get-up: he lies where he stops
    return
  }
  const stopped = f.grounded && hspeed(f) < 1.5 && f.launchT < 40
  if (f.launchT <= 0 || stopped) {
    f.launchT = 0
    f.spin = 0
    if (f.grounded) {
      // knocked down: the stagger holds the fighter on the floor until the get-up
      f.stagger = Math.max(f.stagger, 36)
      f.downT = Math.max(f.downT, f.stagger)
      setState(f, 'ground')
    } else {
      f.stagger = 0
      f.act = 0
      f.tech = LAUNCH.techWindow
      setState(f, 'air')
      f.airTopY = f.pos.y
    }
  }
}

/**
 * What a launched body does with the hardest contact of its move: wall splat, ceiling
 * bonk, ground bounce, or it breaks through. Every case goes through impact().
 */
function launchContact(c: Ctx, pre: { x: number; y: number; z: number }, res: MoveResult): void {
  const h = res.hit
  const f = c.f
  if (!h || h.speed < LAUNCH.contactMin) return
  const w = c.w
  const m = massOf(f)
  const sm = f.smash > 0
  // a SMASH hits walls four times as hard and goes on through them
  const E = energyOf(m, h.speed) * (sm ? 4 : 1)
  const floor = h.ny > 0.7
  const r = impact(w, h.px, h.py, h.pz, h.nx, h.ny, h.nz, E, f.id, sm ? 1.8 : 1)
  const speedBefore = Math.sqrt(pre.x * pre.x + pre.y * pre.y + pre.z * pre.z)
  // a body that comes in like a shell takes out a piece of the building, not a hole of its own size
  if (h.speed > 13 && (!floor || sm)) hurtWorld(w, h.px, h.py, h.pz, Math.min(3.6, 0.9 + h.speed * 0.07) * (floor ? 0.6 : 1), h.speed * (sm ? 2.6 : 1.7), 0)
  let dmg = 0
  let kind = 0
  if (r.broke > 0 && !floor) {
    // through the hole: keep the speed left after the energy the wall took
    const keep = Math.max(sm ? 0.82 : 0, Math.sqrt(Math.max(0, 1 - r.absorbed / E)))
    f.vel.x = pre.x * keep
    f.vel.y = pre.y * keep
    f.vel.z = pre.z * keep
    dmg = splatDamage(h.speed, true)
    kind = 1
    // the moment in the wall: he hangs there for some frames, then he is through
    if (h.speed > 11 && w.tick - w.phys.last.tick > 14) {
      f.hitstop = Math.max(f.hitstop, WEIGHT.wall)
      w.events.push({ kind: 'through', f: f.id, x: h.px, y: h.py, z: h.pz, a: h.speed })
    }
  } else if (floor) {
    if (h.speed >= LAUNCH.bounceMin && f.bounces < 2) {
      f.vel.y = h.speed * LAUNCH.restitution
      f.vel.x *= 0.85
      f.vel.z *= 0.85
      f.bounces += 1
      f.grounded = false
      // after an air string the floor hurts less, like every other juggle hit: one combo must not take a full health bar
      dmg = LAUNCH.bounceK * (h.speed - LAUNCH.bounceMin + 2) * (f.juggle > 1 ? Math.max(0.3, 1 - 0.14 * f.juggle) : 1)
      emit(c, 'groundbounce', h.speed)
      kind = 2
    }
  } else if (h.ny < -0.5) {
    dmg = LAUNCH.bonkK * Math.max(0, h.speed - LAUNCH.splatMin + 2)
    f.vel.y = Math.min(f.vel.y, -1)
    emit(c, 'bonk', dmg)
    kind = 3
  } else {
    dmg = splatDamage(h.speed, false)
    f.smash = 0
    f.launchT = Math.max(f.launchT, LAUNCH.splatStun)
    f.stagger = Math.max(f.stagger, f.launchT)
    f.spin = 0
    if (h.speed > 9) f.hitstop = Math.max(f.hitstop, WEIGHT.splat)
    emit(c, 'splat', dmg)
    kind = 4
  }
  const after = Math.sqrt(f.vel.x * f.vel.x + f.vel.y * f.vel.y + f.vel.z * f.vel.z)
  w.phys.last = { tick: w.tick, fighter: f.id, energy: E, absorbed: r.absorbed, damage: dmg, speed: h.speed, lost: speedBefore > 0 ? 1 - after / speedBefore : 0, kind }
  impactHurt(w, f, dmg)
}

export function stepFighter(w: World, f: Fighter, i: Intent): void {
  const sm = speedMul(f)
  const t = sm === 1 ? w.profiles[f.hero]! : scaledProfile(w.profiles[f.hero]!, f.hero, sm)
  const pressed = i.buttons & ~f.prevButtons
  f.prevButtons = i.buttons
  f.aimYaw = aimYawRad(i)
  f.aimPitch = aimPitchRad(i)
  const sy = sin(f.aimYaw)
  const cy = cos(f.aimYaw)
  const fwdX = -sy
  const fwdZ = -cy
  const ax = i.mx / 127
  const az = i.mz / 127
  let mag = Math.sqrt(ax * ax + az * az)
  let wx = 0
  let wz = 0
  if (mag > 0.05) {
    wx = (cy * ax + fwdX * az) / mag
    wz = (-sy * ax + fwdZ * az) / mag
    if (mag > 1) mag = 1
  } else mag = 0

  // timers and buffers
  if (pressed & BTN.JUMP) f.jumpBuf = tk(t.base.jump_buffer) + 1
  else if (f.jumpBuf > 0) f.jumpBuf -= 1
  if (f.coyote > 0 && !f.grounded) f.coyote -= 1
  if (f.shiftCd > 0) f.shiftCd -= 1
  if (f.shiftBuf > 0) f.shiftBuf -= 1
  if (f.wallLock > 0) f.wallLock -= 1
  if (f.landLag > 0) f.landLag -= 1
  if (f.tech > 0) f.tech -= 1

  const stepUp = f.state === 'earthride' ? t.shift.earth_ride.step_up : undefined
  const c: Ctx = { w, f, t, p: ctrlParams(t, stepUp), pressed, held: i.buttons, mag, wx, wz, fwdX, fwdZ, ax, az, pitch: f.aimPitch, hs: hspeed(f), noGrav: false }

  // Shift during cooldown: buffer it when the cooldown ends soon, else say "not ready".
  // A press during a running Shift move does nothing (it does not cancel).
  stepStamina(c)
  const wait = shiftWait(w, f)
  if (pressed & BTN.SHIFT && wait > 0 && !SHIFT_STATES[f.state]) {
    if (wait <= tk(t.base.shift_buffer)) f.shiftBuf = tk(t.base.shift_buffer) + 1
    else emit(c, 'shift_denied', wait)
  }

  if (f.tech > 0 && f.state === 'air' && pressed & BTN.JUMP) {
    // tech: a jump press right after a launch kills the tumble speed
    f.vel.x *= 0.3
    f.vel.z *= 0.3
    f.vel.y = Math.max(f.vel.y, 0)
    f.tech = 0
  }
  if (f.fly && (f.grounded || f.state !== 'air')) f.fly = 0
  if (f.follow && (f.state !== 'air' || f.act !== 0)) f.follow = 0
  const before = f.state
  // helpless (hit, thrown, on the floor): the push must not turn him, or he shows his back to the attacker
  const helpless = f.act === ACT.STAGGER || f.act === ACT.DEAD || f.state === 'launched' || f.downT > 0 || f.kbT > 0 // also with armour or behind a guard
  const look = f.facing
  switch (f.state) {
    case 'ground': onGround(c); break
    case 'slide': onSlide(c); break
    case 'roll': onRoll(c); break
    case 'air':
      if (!f.fly && pressed & BTN.JUMP && f.airJumps <= 0 && f.st > 6 && canFly(f)) f.fly = 1
      if (f.fly && !canFly(f)) f.fly = 0
      if (f.follow) onFollow(c)
      else if (f.fly) onFly(c)
      else onAir(c)
      break
    case 'pound': stepDive(c); break
    case 'wallrun': onWallRun(c); break
    case 'ledge': onLedge(c); break
    case 'firedash': onFireDash(c); break
    case 'earthride': onEarthRide(c); break
    case 'icesurf': onIceSurf(c); break
    case 'airball': onAirBall(c); break
    case 'rush': onRush(c); break
    case 'blinkstep': onBlinkStep(c); break
    case 'skyflight': onSkyFlight(c); break
    case 'launched': onLaunched(c); break
  }
  if (helpless) f.facing = look
  if (f.state !== before) c.p = ctrlParams(t, f.state === 'earthride' ? t.shift.earth_ride.step_up : undefined)

  // held in the air: an attack, a cast or an air combo stops the fall
  if (f.hang > 0) {
    f.hang -= 1
    if (!f.grounded && (f.state === 'air' || f.state === 'launched')) {
      c.noGrav = true
      f.vel.y = clamp((f.hangY - f.pos.y) * 11, -13, 13)
      f.vel.x *= 0.86
      f.vel.z *= 0.86
      f.airTopY = f.pos.y
    }
  }

  // gravity
  if (!GRAVITY_FREE[f.state] && !c.noGrav) {
    let g = t.gravity * (f.vel.y < 0 ? t.fall_gravity_mult : 1) * f.gravMul
    if (f.state === 'airball') g *= t.shift.air_ball.gravity_scale
    f.vel.y -= g * DT
  }

  // knockback overrides horizontal velocity for a short time
  if (f.kbT > 0) {
    f.vel.x = f.kbX
    f.vel.z = f.kbZ
    f.kbX *= WEIGHT.pushKeep
    f.kbZ *= WEIGHT.pushKeep
    f.kbT -= 1
  }

  // move
  const pvx = f.vel.x
  const pvy = f.vel.y
  const pvz = f.vel.z
  let res = null
  if (f.state !== 'ledge') {
    const snap = f.state === 'ground' || f.state === 'slide' || f.state === 'roll' || f.state === 'earthride' || f.state === 'icesurf'
    // a fighter on its own road (ice surf, earth ramp) is supported: it can step up lips
    const supported = f.grounded || f.state === 'icesurf' || (f.state === 'earthride' && c.noGrav)
    // a step-up puts the fighter a little too far forward: walk that distance off, so stairs do not make him faster
    const go = hspeed(f) * DT
    const back = f.grounded && go > 1e-6 ? Math.min(f.ahead, go * 0.75) : 0
    const slow = back > 0 ? 1 - back / go : 1
    if (back > 0) {
      f.vel.x *= slow
      f.vel.z *= slow
    }
    res = moveCapsule(w.geo, f.pos, f.vel, DT, c.p, supported, snap)
    if (back > 0) {
      f.vel.x /= slow
      f.vel.z /= slow
    }
    f.ahead = res.grounded ? Math.min(0.42, f.ahead - back + res.ahead) : 0
    f.rise += res.rise
    f.grounded = res.grounded
    f.gny = res.gny
    if (res.wall && Math.abs(res.wall.y) < 0.5) {
      const l = Math.sqrt(res.wall.x * res.wall.x + res.wall.z * res.wall.z)
      f.touchWallX = res.wall.x / l
      f.touchWallZ = res.wall.z / l
    } else {
      f.touchWallX = 0
      f.touchWallZ = 0
    }
  }

  // after the move
  if (f.state === 'wallrun' && res) {
    if (res.wall) {
      // follow the surface: corners and slopes turn the wall frame
      const nx = f.wnx * 0.5 + res.wall.x * 0.5
      const ny = f.wny * 0.5 + res.wall.y * 0.5
      const nz = f.wnz * 0.5 + res.wall.z * 0.5
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
      f.wnx = nx / l
      f.wny = ny / l
      f.wnz = nz / l
      f.wmiss = 0
    } else f.wmiss += 1
  }
  if (f.state === 'launched' && res) launchContact(c, { x: pvx, y: pvy, z: pvz }, res)
  if (f.state === 'airball') {
    if (f.touchWallX !== 0 || f.touchWallZ !== 0) {
      const vn = pvx * f.touchWallX + pvz * f.touchWallZ
      if (vn < 0) {
        const k = 1 + t.shift.air_ball.wall_bounce
        f.vel.x = pvx - f.touchWallX * vn * k
        f.vel.z = pvz - f.touchWallZ * vn * k
        emit(c, 'bounce')
      }
    }
    if (f.grounded && f.st > 2) {
      f.vel.y = 6
      f.grounded = false
      emit(c, 'bounce', 1)
    }
  }
  // wedged in a gap of a cliff: no floor to jump from. He climbs out by himself
  const jx = f.pos.x - f.jamX, jy = f.pos.y - f.jamY, jz = f.pos.z - f.jamZ
  if (jx * jx + jy * jy + jz * jz > 2.2) {
    f.jam = 0
    f.jamX = f.pos.x
    f.jamY = f.pos.y
    f.jamZ = f.pos.z
  } else if (f.grounded) f.jam = Math.max(0, f.jam - 3)
  else if (f.fly === 0 && f.act !== ACT.CAST && f.act !== ACT.DEAD && f.state === 'air') f.jam += 1
  if (f.jam > 80) {
    f.jam = 0
    let bx = 0, bz = 0, bh = -1e9
    for (let q = 0; q < 8; q++) {
      const a = q * 0.7853981633974483, x = sin(a) * 4, z = cos(a) * 4, g = terrainAt(w.geo.hf, f.pos.x + x, f.pos.z + z)
      if (g && g.h > -20 && g.h < f.pos.y + 7 && g.h > bh) {
        bh = g.h
        bx = x
        bz = z
      }
    }
    if (bh > -1e8) {
      f.vel.x = bx * 1.5
      f.vel.z = bz * 1.5
      f.vel.y = 11 + Math.max(0, bh - f.pos.y) * 1.8
    }
  }
  const airborneStates = f.state === 'air' || f.state === 'pound' || f.state === 'wallrun'
  if (f.grounded && airborneStates && f.vel.y <= 0.01 && !(f.state === 'wallrun' && f.st < 6 && f.vel.y > -0.5)) land(c)
  else if (!f.grounded && (f.state === 'ground' || f.state === 'slide' || f.state === 'roll')) {
    setState(f, 'air')
    f.airTopY = f.pos.y
  }
  if (!f.grounded && f.pos.y > f.airTopY) f.airTopY = f.pos.y
  if (f.grounded) {
    f.coyote = tk(t.base.coyote_time)
    f.airJumps = t.base.air_jumps
    f.wallRuns = 1
    f.hangN = 0
  }

  const killY = t.controller.kill_y * (c.w.level.k ?? 1)
  if (f.pos.y < killY && f.act === ACT.DEAD) f.corpse = 0 // the body is gone
  else if (f.pos.y < killY) {
    emit(c, 'fall')
    const at = backSpot(c.w, f.pos.x, f.pos.z) ?? f.spawn
    f.pos.x = at.x
    f.pos.y = at.y
    f.pos.z = at.z
    f.vel.x = 0
    f.vel.y = 0
    f.vel.z = 0
    f.falls += 1
    f.born = 0
    setState(f, 'air')
    f.airTopY = f.pos.y
  }
  f.st += 1
}

function land(c: Ctx): void {
  const f = c.f
  const t = c.t
  const fall = f.airTopY - f.pos.y
  const hs = hspeed(f)
  // a wall run that ends at once on the floor is a wall that cannot be climbed: leave it alone for a moment
  f.wallLock = f.state === 'wallrun' && f.st < 20 ? 40 : 0
  f.lastWallX = 0
  f.lastWallZ = 0
  f.jumpCut = false
  if (f.state === 'pound') {
    f.vel.x = 0
    f.vel.z = 0
    f.landLag = fall > 5 ? 13 : 9
    setState(f, 'ground')
    // from high up the smash is wider (stepped in world.ts: it hits all enemies near)
    emit(c, 'pound', t.flow.ground_pound_shock_radius + Math.min(3, Math.max(0, fall - 2) * 0.3))
    // back in the fight: it looks big, but it is a landing and not an attack out of nothing
    f.dive = f.born === 2 ? 1 : Math.max(1, fall)
    f.born = 0
    if (heroDef(f.hero).rocks) thump(c.w, f, f.pos.x, f.pos.z, 5)
    // the slam is an impact: it breaks and throws what is near (fall height = energy)
    hurtWorld(c.w, f.pos.x, f.pos.y + 0.3, f.pos.z, t.flow.ground_pound_shock_radius * 0.6, Math.min(60, 14 + fall * 2), f.element === 'earth' ? 3 : 0)
    return
  }
  if (fall >= t.flow.landing_roll_min_fall && hs > 3) {
    setState(f, 'roll')
    emit(c, 'roll', fall)
    return
  }
  const run = t.base.run_speed
  if (hs > run) {
    const ns = run + (hs - run) * t.base.momentum_keep_on_land
    f.vel.x *= ns / hs
    f.vel.z *= ns / hs
  }
  if (fall > 4) f.landLag = 4
  setState(f, 'ground')
  emit(c, 'land', fall)
}

/** Convenience for tests and bots: approach a value at a rate. */
export { approach }
