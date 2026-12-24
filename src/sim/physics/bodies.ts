// Fighter-vs-fighter momentum transfer for launched bodies. Team rule: no damage
// between team mates, but the bodies still collide and exchange momentum.
import { ACT } from '../fighter'
import { impactHurt } from '../combat/combat'
import { LAUNCH, launchVel, massOf } from './launch'
import type { World } from '../world'

const R = 0.35 // capsule radius
const H = 1.8

export function stepBodies(w: World): void {
  const fs = w.fighters
  for (let i = 0; i < fs.length; i++) {
    const a = fs[i]!
    if (a.act === ACT.DEAD) continue
    for (let j = i + 1; j < fs.length; j++) {
      const b = fs[j]!
      if (b.act === ACT.DEAD) continue
      if (a.state !== 'launched' && b.state !== 'launched') continue
      if (a.pos.y > b.pos.y + H || b.pos.y > a.pos.y + H) continue
      // horizontal-ish normal from a to b through the body centres
      let nx = b.pos.x - a.pos.x
      let nz = b.pos.z - a.pos.z
      const ny = (b.pos.y - a.pos.y) * 0.5
      const d2 = nx * nx + nz * nz + ny * ny
      if (d2 >= 4 * R * R) continue
      let d = Math.sqrt(d2)
      if (d < 1e-4) {
        nx = 1
        nz = 0
        d = 1e-4
      }
      const ux = nx / d
      const uy = ny / d
      const uz = nz / d
      const vn = (a.vel.x - b.vel.x) * ux + (a.vel.y - b.vel.y) * uy + (a.vel.z - b.vel.z) * uz
      // separate the bodies
      const push = (2 * R - d) * 0.5
      a.pos.x -= ux * push
      a.pos.z -= uz * push
      b.pos.x += ux * push
      b.pos.z += uz * push
      if (vn < LAUNCH.bodyMin) continue
      const ma = massOf(a)
      const mb = massOf(b)
      const jn = ((1 + LAUNCH.bodyRestitution) * vn) / (1 / ma + 1 / mb)
      const avx = a.vel.x - (jn / ma) * ux
      const avy = a.vel.y - (jn / ma) * uy
      const avz = a.vel.z - (jn / ma) * uz
      const bvx = b.vel.x + (jn / mb) * ux
      const bvy = b.vel.y + (jn / mb) * uy
      const bvz = b.vel.z + (jn / mb) * uz
      const mu = (ma * mb) / (ma + mb)
      const dmg = Math.min(LAUNCH.bodyDmgMax, LAUNCH.bodyDmgK * 0.5 * mu * vn * vn)
      const hit = (t: typeof a, vx: number, vy: number, vz: number): void => {
        const sp = Math.sqrt(vx * vx + vy * vy + vz * vz)
        if (t.state === 'launched') {
          t.vel.x = vx
          t.vel.y = vy
          t.vel.z = vz
        } else if (sp >= LAUNCH.min) launchVel(t, vx, Math.max(vy, 1.5), vz, Math.round((LAUNCH.stunBase + LAUNCH.stunK * sp) * 60))
        else {
          t.vel.x = vx
          t.vel.z = vz
        }
      }
      hit(a, avx, avy, avz)
      hit(b, bvx, bvy, bvz)
      w.events.push({ kind: 'bodyhit', f: a.id, x: (a.pos.x + b.pos.x) / 2, y: (a.pos.y + b.pos.y) / 2 + 0.9, z: (a.pos.z + b.pos.z) / 2, a: dmg })
      w.phys.shake = Math.max(w.phys.shake, Math.min(1, dmg / 20))
      if (a.team !== b.team) {
        // the launched one is the attacker; credit it for the other's kill
        if (a.state === 'launched' && b.lastHitBy !== a.id) {
          b.lastHitBy = credit(w, a, b)
          b.lastHitT = 120
        }
        if (b.state === 'launched' && a.lastHitBy !== b.id) {
          a.lastHitBy = credit(w, b, a)
          a.lastHitT = 120
        }
        impactHurt(w, a, dmg)
        impactHurt(w, b, dmg)
      }
    }
  }
}

/** Who gets the credit when the thrown body hits t: the thrower, but never a friend of t. */
function credit(w: World, thrown: World['fighters'][number], t: World['fighters'][number]): number {
  const by = thrown.lastHitT > 0 ? w.fighters[thrown.lastHitBy] : undefined
  return by && by.team !== t.team ? by.id : thrown.id
}
