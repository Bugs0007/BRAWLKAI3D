// Placeholder bot (Phase 1, ?bot=0..1): runs between waypoints, jumps at
// walls, uses its Shift move now and then. Skill scales how often it acts.
// Real bots (navmesh + utility AI) come in Phase 8.
import { atan2, TWO_PI, cos, sin } from '../dmath'
import { isDown, RISE } from '../combat/crit'
import { ACT } from '../fighter'
import type { Fighter } from '../fighter'
import { AIM_UNITS, BTN, NO_INPUT, quantYaw, type Intent } from '../input'
import { next } from '../rng'
import { manaCost, SLOTS } from '../abilities/engine'
import type { World } from '../world'
import { currentMove, launchReady } from '../combat/moves'
import { abilityOf, reachOf, SLOT_KEYS } from '../abilities/engine'
import { CLASH, force } from '../combat/clash'
import { GRAB, HOLD } from '../combat/grab'
import { canTransform, formLevel, maxForms } from '../abilities/forms'
import { canBreak, canSlip } from '../combat/breakout'
import { heroDef } from '../../data/heroes'
import { houseNear } from '../level/landmarks'
import { terrainAt } from '../physics/geom'
import { footing, navGoal, navGuard, navIsle } from '../level/nav'
import { call, inRing } from '../rules'
import { riding } from '../level/flowlines'
import { answer, expert, tactics } from './tactics'

const sq = (x: number): number => x * x

const WAYPOINTS: [number, number][] = [
  [0, 10],
  [14, 6],
  [20, -10],
  [8, -18],
  [-10, -12],
  [-26, -6],
  [-24, 12],
  [-6, 24],
  [16, 30],
]

/** Each bot changes waypoint every 4 s; no extra memory needed. */
const targetOf = (w: World, f: Fighter): number => Math.floor(w.tick / 240 + f.id * 3) % WAYPOINTS.length

export function botIntent(w: World, f: Fighter): Intent {
  {
    // hands off: the wind knows the way. With an enemy at the other end he comes down as a smash
    const q = riding(w, f)
    if (q) {
      const p = q.kind === 0 ? w.level.pads![q.i]! : undefined
      const near = p !== undefined && w.fighters.some(o => o.team !== f.team && o.act !== ACT.DEAD && sq(o.pos.x - p.tx) + sq(o.pos.z - p.tz) < 16 * 16)
      return { ...NO_INPUT, yaw: quantYaw(f.facing), buttons: near && q.at > 30 && !(f.prevButtons & BTN.CROUCH) ? BTN.CROUCH : 0 }
    }
  }
  // he leaps after the enemy
  if (f.arc.n > 0) return { ...NO_INPUT, yaw: quantYaw(f.facing) }
  const skill = f.bot / 100
  // below a master he does not press all the time: a pause after each skill and grab, and room for somebody who just got free
  const calm = Math.max(0, 0.95 - skill)
  if (f.aiS > 0) f.aiS -= 1
  if (f.aiR > 0) f.aiR -= 1
  if (calm > 0 && ((f.act === ACT.CAST && f.castT <= 1 && f.castI === -1) || (f.act === ACT.GRAB && f.actT <= 1))) f.aiS = Math.round(520 * calm)
  const wp = WAYPOINTS[targetOf(w, f)]!
  let tx = wp[0]
  let tz = wp[1]
  // nearest living enemy
  let foe: Fighter | null = null
  let best = 1e9
  for (const o of w.fighters) {
    if (o === f || o.team === f.team || o.act === ACT.DEAD) continue
    const d = sq(o.pos.x - f.pos.x) + sq(o.pos.z - f.pos.z)
    if (d < best) {
      best = d
      foe = o
    }
  }
  const dist = Math.sqrt(best)
  // a power orb close by is worth a detour
  let orbGo = false
  if (f.power < 70 && (formLevel(f) < maxForms(f.hero) || f.hp < f.maxHp * 0.6)) {
    let od = 30 * 30
    for (const o of w.orbs) {
      if (!o.on) continue
      const d = sq(o.x - f.pos.x) + sq(o.z - f.pos.z)
      if (d < od) {
        od = d
        tx = o.x
        tz = o.z
        orbGo = true
      }
    }
  }
  // maps with islands: the way to the action leads over wind pads
  // the storm comes, or the hill is there. Next to an enemy he fights first, unless the storm already bites
  const must = call(w, f), wild = must !== null && w.rule.kind === 'royale' && !inRing(w.rule.ring, f.pos.x, f.pos.z)
  const goal = navGoal(w, f, foe, must && (wild || dist > (w.rule.kind === 'hill' ? 3.5 : 6)) ? must : null)
  // no strolling: whoever has an enemy goes to him
  if (foe && !orbGo) {
    tx = foe.pos.x
    tz = foe.pos.z
  }
  if (goal && (goal.far || !orbGo)) {
    tx = goal.x
    tz = goal.z
  }
  // how he ends a combo changes every 1.5 s: launcher, or the whole string and its throw; SMASH or slam
  const plan = Math.floor((w.tick + f.id * 41) / 91) % 5
  const fighting = foe !== null && dist < 28 && !(orbGo && dist > 6) && !goal
  if (fighting) {
    tx = foe!.pos.x
    tz = foe!.pos.z
  }
  // he comes from the side that has a building behind the enemy: the end of the combo then throws the enemy into it
  if (fighting && dist > 2.6 && dist < 24 && foe!.state !== 'launched') {
    const h = houseNear(w, foe!.pos.x, foe!.pos.z)
    if (h) {
      const hx = h.x - foe!.pos.x, hz = h.z - foe!.pos.z, l = Math.sqrt(hx * hx + hz * hz) || 1
      const s = Math.min(4.5, dist * 0.55)
      const gx = foe!.pos.x - (hx / l) * s, gz = foe!.pos.z - (hz / l) * s
      // only while the way round is short
      if (sq(gx - f.pos.x) + sq(gz - f.pos.z) < sq(dist + 2)) {
        tx = gx
        tz = gz
      }
    }
  }
  let dx = tx - f.pos.x
  let dz = tz - f.pos.z
  const away = navGuard(w, f, dx / (Math.sqrt(dx * dx + dz * dz) || 1), dz / (Math.sqrt(dx * dx + dz * dz) || 1))
  if (away) {
    dx = away[0]
    dz = away[1]
  }
  // he does not get on (on top of a wall, behind a fence): forget the careful way, run and jump, each time a little to another side
  if (fighting) f.aiT = 0
  else if (sq(f.pos.x - f.aiX) + sq(f.pos.z - f.aiZ) > 2.2) {
    f.aiX = f.pos.x
    f.aiZ = f.pos.z
    f.aiT = 0
  } else f.aiT += 1
  if (f.aiT > 75) {
    f.aiB = 130
    f.aiT = 0
    f.aiN += 1
  }
  if (f.aiB > 0) f.aiB -= 1
  const lost = f.aiB > 0 && !fighting
  if (lost) {
    const a = [0, 0.8, -0.8, 1.6, -1.6][f.aiN % 5]!
    const gx = tx - f.pos.x, gz = tz - f.pos.z
    dx = gx * cos(a) - gz * sin(a)
    dz = gx * sin(a) + gz * cos(a)
  }
  // stuck on a wall: go along it, some time to one side, then to the other
  if (!away && !lost && (f.touchWallX !== 0 || f.touchWallZ !== 0) && dist > 2.3 && f.vel.x * f.vel.x + f.vel.z * f.vel.z < 9) {
    const s = Math.floor((w.tick + f.id * 70) / 150) % 2 === 0 ? 1 : -1
    dx = -f.touchWallZ * s + f.touchWallX * 0.25
    dz = f.touchWallX * s + f.touchWallZ * 0.25
  }
  const yawRad = atan2(-dx, -dz)
  let yaw = Math.round((yawRad / TWO_PI) * AIM_UNITS) % AIM_UNITS
  if (yaw < 0) yaw += AIM_UNITS
  let buttons = 0
  let pitch = 0
  let mz = 127
  if (lost && f.aiB % 26 < 3) buttons |= BTN.JUMP
  const r = next(w.rng), x = expert(skill)
  // a low level takes a breath between two actions: he walks around the enemy and only blocks sometimes
  const rest = skill < 0.7 && foe !== null && dist < 7 && f.act === ACT.NONE && foe.act !== ACT.STAGGER && (w.tick + f.id * 67) % 150 < (0.7 - skill) * 170
  if (rest) return { ...NO_INPUT, yaw, mx: (f.id + Math.floor(w.tick / 150)) % 2 ? 70 : -70, mz: dist < 3 ? -40 : 15, buttons: foe!.act === ACT.ATTACK && dist < 3 && r < 0.05 ? BTN.GUARD : 0 }
  if (foe && foe.brT > 0 && calm > 0) f.aiR = Math.max(f.aiR, foe.brT + Math.round(170 * calm))
  if (foe && f.aiR > 0 && f.act === ACT.NONE && dist < 12 && !must) {
    // around him, a little further away, with the guard ready
    const near = dist < 4.5, side = (f.id + Math.floor(w.tick / 110)) % 2 ? 80 : -80
    const guard = dist < 3.2 && foe.act === ACT.ATTACK && r < 0.03 + 0.05 * skill
    return { ...NO_INPUT, yaw, mx: guard ? 0 : side, mz: guard ? 0 : near ? -90 : dist > 7 ? 70 : 0, buttons: guard ? BTN.GUARD : 0 }
  }
  // caught in a combo: break free, not always and not at once
  if (canSlip(f) && f.cmbT > 30 && r < 0.01 + 0.022 * skill + 0.05 * x && !(f.prevButtons & BTN.SHIFT)) return { ...NO_INPUT, yaw, mx: plan % 2 ? 127 : -127, buttons: BTN.SHIFT }
  if (canBreak(f) && f.cmbT > 75 - 40 * x && r < 0.012 + 0.05 * x && !(f.prevButtons & BTN.GUARD)) return { ...NO_INPUT, yaw, buttons: BTN.GUARD }
  if (foe && fighting) {
    const a = answer(w, f, foe, dist, skill)
    if (a) return a
  }
  // a slow heavy swing comes: step out to the side, or block. Fast fists give no time for that
  if (foe && f.act === ACT.NONE && dist < 3.6 && foe.act === ACT.ATTACK) {
    const mv = currentMove(foe)
    const t = foe.actT / 60, hit = mv?.hits[0]?.t0 ?? 0
    if (mv && hit > 0.3 && t > 0.05 && t < hit && r < 0.16 * skill) {
      if (f.grounded && f.shiftCd <= 0 && plan % 3 !== 0) return { ...NO_INPUT, yaw, mx: plan % 2 ? 127 : -127, mz: -60, buttons: BTN.SHIFT }
      return { ...NO_INPUT, yaw, buttons: BTN.GUARD }
    }
  }
  // the enemy builds up a big attack: he sees it, and steps out of the line or goes in to stop it
  if (foe && f.act === ACT.NONE && foe.act === ACT.CAST && foe.castI === -1 && foe.castT > 20 && dist < 16 && r < 0.05 * skill && f.shiftCd <= 0) {
    return { ...NO_INPUT, yaw, mx: plan % 3 === 0 ? 0 : plan % 2 ? 127 : -127, mz: plan % 3 === 0 ? 127 : 20, buttons: BTN.SHIFT }
  }
  // he holds somebody: some blows, then one of the throws. Every plan has its own
  if (f.act === ACT.GRAB) {
    if (f.holdM !== HOLD.hold) return { ...NO_INPUT, yaw }
    const n = plan % 3 === 0 ? GRAB.beats : plan % 3
    if (f.holdN < n) return { ...NO_INPUT, yaw, buttons: f.prevButtons & BTN.LIGHT ? 0 : BTN.LIGHT }
    if (plan === 1 || plan === 4) return { ...NO_INPUT, yaw, buttons: f.prevButtons & BTN.JUMP ? 0 : BTN.JUMP }
    return { ...NO_INPUT, yaw, mz: plan === 2 ? -127 : 0, buttons: f.prevButtons & BTN.HEAVY ? 0 : BTN.HEAVY }
  }
  // near enough to take hold of him: against a block it is the best answer, and it is a fast way into a fight. In the air he takes
  // him down into the ground. Out of his own string: after the first hits he goes over into a grab
  if (foe && f.clone === 0 && foe.clone === 0 && f.aiS === 0 && foe.held === 0 && foe.noHold <= 0 && foe.crit === 0 && foe.invuln <= 0 && foe.act !== ACT.DEAD && Math.abs(foe.pos.y - f.pos.y) < 1.3 && (f.prevButtons & BTN.GRAB) === 0) {
    const same = f.grounded === foe.grounded
    if (f.act === ACT.NONE && same && dist < (foe.act === ACT.GUARD ? 3.8 : 3.5) && r < (foe.act === ACT.GUARD ? 0.6 : f.grounded ? 0.55 : 0.1) * skill) return { ...NO_INPUT, yaw, buttons: BTN.GRAB }
    if (f.act === ACT.ATTACK && f.atkConn && f.grounded && f.strN >= 1 && f.strN <= 3 && dist < 2.8 && r < 0.2 * skill) return { ...NO_INPUT, yaw, buttons: BTN.GRAB }
  }
  // over the void: no blow is worth that. Back to the island
  if (w.level.nav && !f.grounded && f.act === ACT.NONE && f.state === 'air' && !footing(w, f.pos.x, f.pos.y, f.pos.z) && !(f.fly > 0 && (terrainAt(w.geo.hf, f.pos.x, f.pos.z)?.h ?? -99) > -20)) {
    const q = w.level.nav.isles[navIsle(w.level.nav, f.pos.x, f.pos.z)]!
    const back = quantYaw(atan2(f.pos.x - q.x, f.pos.z - q.z))
    return { ...NO_INPUT, yaw: back, mz: 127, buttons: (f.vel.y < 1 && !(f.prevButtons & BTN.JUMP) ? BTN.JUMP : 0) | (f.shiftCd <= 0 && f.vel.y < -3 ? BTN.SHIFT : 0) }
  }
  // he is blown away or lies there: go to him. Nobody stands and waits: a jump and the landing smash on top of him, or the time is good
  // for a transformation or for a big attack that is ready when he stands
  if (foe && foe.crit > 0) {
    const lies = foe.critH === 0 && isDown(foe) && !(foe.crit === RISE && foe.critT > 26)
    if (canTransform(f) && f.act === ACT.NONE && f.grounded && dist > 3 && plan === 0) return { ...NO_INPUT, yaw, buttons: f.prevButtons & BTN.POWER ? 0 : BTN.POWER }
    if (f.act === ACT.CAST) return { ...NO_INPUT, yaw, buttons: f.prevButtons & (BTN.SKILL1 | BTN.SKILL2) }
    if (lies && !f.grounded && f.act === ACT.NONE && f.state === 'air' && dist < 10) {
      const y = f.pos.y - foe.pos.y
      if (y > 1.5 && f.vel.y < 3.5 && !(f.prevButtons & BTN.CROUCH)) return { ...NO_INPUT, yaw, mz: 127, buttons: BTN.CROUCH }
      return { ...NO_INPUT, yaw, mz: 127, buttons: f.vel.y > 0 ? BTN.JUMP : 0 }
    }
    if (dist < 8.5 && lies && f.grounded && f.act === ACT.NONE && plan !== 4) return { ...NO_INPUT, yaw, mz: 127, buttons: f.prevButtons & BTN.JUMP ? 0 : BTN.JUMP }
    if (dist < 9 && f.grounded && f.act === ACT.NONE && (plan === 4 || foe.crit === RISE) && foe.critT > 8 && f.mana > 45 && r < 0.12) {
      const s = plan % 2, ab = abilityOf(f, s)
      if (ab && f.ch[s]! > 0 && f.mana >= manaCost(s) && dist < reachOf(ab)) return { ...NO_INPUT, yaw, buttons: SLOT_KEYS[s]! }
    }
    // he gets up: around him, ready, not like a post
    if (dist < 4.5) return { ...NO_INPUT, yaw, mx: (f.id + Math.floor(w.tick / 90)) % 2 ? 90 : -90, mz: dist < 3 ? -40 : 0 }
    buttons = r < 0.03 * skill ? BTN.SHIFT : 0
    if (f.touchWallX !== 0 || f.touchWallZ !== 0) buttons |= BTN.JUMP
    return { ...NO_INPUT, yaw, mz: 127, buttons }
  }
  // the skills: the best one for this moment. A low level often takes just any (below)
  if (foe && fighting && foe.crit === 0) {
    const rise = foe.pos.y + 1 - (f.pos.y + 1.2)
    const a = tactics(w, f, foe, dist, skill, Math.round((atan2(rise, Math.max(0.5, dist)) / TWO_PI) * AIM_UNITS))
    if (a) return a
  }
  if (fighting) {
    const rise = foe!.pos.y + 1 - (f.pos.y + 1.2)
    pitch = Math.round((atan2(rise, Math.max(0.5, dist)) / TWO_PI) * AIM_UNITS)
    if (dist < 2.3) {
      // high above the enemy (on a pillar or a roof): walk off and slam
      mz = f.grounded && f.pos.y - foe!.pos.y > 1.2 ? 127 : 20
      const ph = (w.tick + f.id * 11) % 96
      const foeAir = !foe!.grounded && foe!.pos.y - f.pos.y > (f.grounded ? 0.6 : -0.6)
      if (heroDef(f.hero).moves && skill > 0.25) {
        // M4 moves: string, then a heavy or a launcher; air light on a juggled foe; slam from above; counter after a block
        if (f.act === ACT.GUARD && f.counterT > 0) buttons |= BTN.LIGHT
        // the air launch combo: two hits, launcher, three or four hits in the air, slam
        else if (f.grounded && launchReady(f) && f.act === ACT.ATTACK && (plan < 3 || x > 0.5) && r < 0.35 * skill + 0.4 * x) buttons |= BTN.HEAVY
        // or straight after the first hit the heavy blow: it throws him across the island and through what stands there
        else if (f.grounded && f.act === ACT.ATTACK && f.strN === 1 && f.strV === foe!.id && plan >= 1 && !launchReady(f) && r < 0.6 * skill * (1 - 0.88 * x)) buttons |= f.prevButtons & BTN.HEAVY ? 0 : BTN.HEAVY
        else if (!f.grounded && foeAir && foe!.juggle >= 4 && plan === 1) buttons |= (f.prevButtons & BTN.HEAVY) !== 0 ? 0 : BTN.HEAVY
        else if (!f.grounded && f.pos.y - foe!.pos.y > 1.2 && ph % 24 < 4) buttons |= BTN.HEAVY // slam
        else if (!f.grounded && foe!.act !== ACT.STAGGER && foe!.state !== 'launched') {
          // both in the air and nobody has the other: one try, then down with a slam. No hovering and hitting nothing
          if (ph % 32 < 3) buttons |= BTN.LIGHT
          else if (ph % 32 > 20 && ph % 32 < 24) buttons |= BTN.HEAVY
        } else if (foeAir || !f.grounded) {
          if ((w.tick + f.id) % (x > 0.5 ? 4 : 8) < (x > 0.5 ? 2 : 3)) buttons |= BTN.LIGHT
          if (foeAir && f.grounded && ph % 12 < 2) buttons |= BTN.JUMP
        } else if (f.act === ACT.CHARGE || (f.act === ACT.NONE && r < 0.11 - 0.08 * x)) buttons |= f.act === ACT.CHARGE ? 0 : BTN.HEAVY // heavy tap: a slow blow that throws him far
        else if (ph >= 70 && ph < 74) {
          buttons |= BTN.HEAVY // launcher: aim up
          pitch = Math.round((0.5 / TWO_PI) * AIM_UNITS)
        } else if ((w.tick + f.id * 2) % 6 < 3 && r < 0.3 + 0.7 * skill) buttons |= BTN.LIGHT
      } else if ((w.tick + f.id * 2) % 6 < 3 && r < 0.3 + 0.7 * skill) buttons |= BTN.LIGHT
      if ((foe!.act === ACT.LIGHT || foe!.act === ACT.ATTACK) && r < 0.05 * skill + 0.01) buttons |= BTN.GUARD
    } else if (dist > 8 && dist < 30 && plan === 4 && foe!.state !== 'launched' && skill > 0.35 && (w.tick + f.id * 23) % 200 < 45) {
      buttons |= BTN.HEAVY
      mz = 0
    }
    // below a master he drops a blow now and then, and the string ends there
    if (((Math.floor((w.tick + f.id * 13) / 14) * 7919 + f.id * 104729) % 1000) / 1000 > 0.55 + 0.45 * skill) buttons &= ~(BTN.LIGHT | BTN.HEAVY)
    if (f.act === ACT.GUARD && foe!.act === ACT.LIGHT) buttons |= BTN.GUARD
    // abilities: try one slot now and then when it is ready
    if (f.act === ACT.NONE && f.aiS === 0 && dist > 1.5 && dist < 22 && f.mana > 34 + plan * 12 && r < 0.05 * (1 - skill) + (skill < 0.6 ? 0.02 : 0)) {
      const s0 = Math.floor(next(w.rng) * SLOTS) % SLOTS
      for (let k = 0; k < SLOTS; k++) {
        const s = (s0 + k) % SLOTS
        if (s === 8) continue // the transformation has its own rules
        const ab = abilityOf(f, s)
        if (!ab || f.ch[s]! <= 0 || (ab.minForm ?? 0) > formLevel(f) || (f.clone > 0 && s !== 0) || f.mana < manaCost(s)) continue
        // out of reach: keep it. A wind shell is for shots, not for attack
        if (dist > reachOf(ab)) continue
        buttons |= SLOT_KEYS[s]!
        break
      }
    }
  }
  // high above him: the landing smash
  if (foe && !f.grounded && f.act === ACT.NONE && f.state === 'air' && f.pos.y - foe.pos.y > 2.5 && dist > 1.5 && dist < 11 && r < 0.09 * skill) buttons = BTN.CROUCH
  // an enemy dragon is out: the best answer is the own dragon
  if (f.act === ACT.NONE && f.clone === 0 && f.ch[3]! > 0 && f.mana >= manaCost(3) && w.dragons.some(d => w.fighters[d.owner]!.team !== f.team) && r < 0.25 * skill && (abilityOf(f, 3)?.minForm ?? 0) <= formLevel(f) && abilityOf(f, 3)?.do[0]?.kind === 'dragon' && !w.dragons.some(d => d.owner === f.id)) buttons = SLOT_KEYS[3]!
  // super against super: he answers while the enemy still winds up his own
  if (foe && f.act === ACT.NONE && f.clone === 0 && foe.act === ACT.CAST && foe.cast === 3 && foe.castI === -1 && dist > 4 && dist < CLASH.range - 2 && f.ch[2]! > 0 && f.mana >= manaCost(2) && (abilityOf(f, 2)?.minForm ?? 0) <= formLevel(f) && r < 0.4 * skill) return { ...NO_INPUT, yaw, buttons: BTN.ULT }
  // the enemy winds up a shot from far away: so does he
  if (foe && f.act === ACT.NONE && f.clone === 0 && dist > 7 && dist < 26 && foe.act === ACT.CAST && foe.cast >= 5 && foe.cast <= 8 && foe.castI === -1 && abilityOf(foe, foe.cast - 1)?.do[0]?.kind === 'projectile' && r < 0.55 * skill) {
    const slot = [4, 5, 6, 7].find(q => abilityOf(f, q)?.do[0]?.kind === 'projectile' && f.ch[q]! > 0 && f.mana >= manaCost(q))
    if (slot !== undefined) return { ...NO_INPUT, yaw, buttons: SLOT_KEYS[slot]! }
  }
  // a strong attack flies at him: his own strong attack meets it in the air
  if (f.act === ACT.NONE && f.clone === 0 && r < 0.75 * skill) {
    for (const s of w.shots) {
      if (w.fighters[s.owner]?.team === f.team || s.hold > 0 || force(s) < CLASH.from) continue
      const ex = s.x - f.pos.x, ez = s.z - f.pos.z, l = Math.sqrt(ex * ex + ez * ez)
      if (l < 9 || l > 30 || -(ex * s.dx + ez * s.dz) / l < 0.85) continue
      const slot = [4, 5, 6, 7].find(q => {
        const p = abilityOf(f, q)?.do[0]
        return p?.kind === 'projectile' && !(p.ground && s.ground) && f.ch[q]! > 0 && f.mana >= manaCost(q)
      })
      if (slot === undefined) break
      const at = Math.round((atan2(-ex, -ez) / TWO_PI) * AIM_UNITS) % AIM_UNITS
      return { buttons: SLOT_KEYS[slot]!, mx: 0, mz: 0, yaw: at < 0 ? at + AIM_UNITS : at, pitch: 0 }
    }
  }
  // an attack flies at him: raise a wall in its way (stone or ice)
  if (f.act === ACT.NONE && f.grounded && f.clone === 0 && r < 0.3 * skill) {
    for (const s of w.shots) {
      if (w.fighters[s.owner]?.team === f.team || s.hold > 0) continue
      const ex = f.pos.x - s.x, ez = f.pos.z - s.z
      const l = Math.sqrt(ex * ex + ez * ez)
      if (l < 7.5 || l > 17 || (ex * s.dx + ez * s.dz) / l < 0.9) continue
      const slot = [0, 1].find(q => {
        const p = abilityOf(f, q)?.do[0]
        return p?.kind === 'object' && (p.what === 'stone-wall' || p.what === 'ice-wall') && f.ch[q]! > 0 && f.mana >= manaCost(q)
      })
      if (slot === undefined) break
      const at = Math.round((atan2(ex, ez) / TWO_PI) * AIM_UNITS) % AIM_UNITS
      return { buttons: SLOT_KEYS[slot]!, mx: 0, mz: 0, yaw: at < 0 ? at + AIM_UNITS : at, pitch: 0 }
    }
  }
  // hold E or F most of the time, so the skill grows
  if (f.act === ACT.CAST) buttons |= f.prevButtons & (BTN.SKILL1 | BTN.SKILL2) & (next(w.rng) < (dist < 4 ? 0.8 : 0.965) ? -1 : 0)
  // full power: transform, best when the enemy is not close
  // (not after the last knock-out, and not while a knocked-out enemy comes back: that is his moment)
  if (canTransform(f) && f.act === ACT.NONE && (dist > 4 || f.hp < f.maxHp * 0.4) && r < 0.08 && w.winner < 0 && !w.fighters.some(o => o.act === ACT.DEAD && o.team !== f.team && o.respawnT > 0 && o.respawnT < 180)) buttons = BTN.POWER
  if (f.touchWallX !== 0 || f.touchWallZ !== 0 || r < 0.01 * skill) buttons |= BTN.JUMP
  if (!fighting && r > 1 - 0.004 * skill) buttons |= BTN.SHIFT
  // after a throw, or when the enemy is far: the Shift move closes the distance
  if (foe && dist > (foe.state === 'launched' ? 5 : 7) && f.act === ACT.NONE && !orbGo && r > 1 - (foe.state === 'launched' ? 0.25 : 0.1) * skill) buttons |= BTN.SHIFT
  // hold jump a few ticks so presses register as edges only sometimes
  if ((f.prevButtons & BTN.JUMP) !== 0 && f.vel.y > 0 && !(f.fly > 0)) buttons |= BTN.JUMP
  // a form that flies: up to the enemy and down to him, not into the sky
  if (f.fly > 0 && !f.grounded && f.act === ACT.NONE) {
    const gap = f.pos.y - (foe ? foe.pos.y : 0)
    buttons &= ~(BTN.JUMP | BTN.CROUCH)
    if (gap > 3 || goal) buttons |= BTN.CROUCH
    else if (gap < -1.5) buttons |= BTN.JUMP
  }
  if (goal?.far) buttons &= ~BTN.SHIFT // on foot to the pad
  if (away) {
    // no dash or walk off the rim; a jump and the air jump bring him back over ground
    mz = 127
    buttons &= ~BTN.SHIFT
    if (!f.grounded && f.vel.y < 0 && f.airJumps > 0 && (f.prevButtons & BTN.JUMP) === 0) buttons |= BTN.JUMP
  }
  return { buttons, mx: 0, mz, yaw, pitch }
}
