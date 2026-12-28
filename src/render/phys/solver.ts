// The weight of broken things. All parts that lie or fly about (slabs of houses, rubble, stones, planks) are real rigid bodies here:
// they hit each other, pile up, lean, slide and come to rest. The engine is Rapier (Apache-2.0). It runs in a worker (worker.ts), so
// it takes no time from the picture. Picture only: the fight never reads it, so it may differ from one device to the next.
import type RAPIER from '@dimforge/rapier3d-simd-compat'

/** What the page tells the engine. Numbers are metres of the fight, tonnes and seconds. */
export type Cmd =
  /** a body. p: corner points around its middle, or three half sizes */
  | { k: 'add'; id: number; p: Float32Array; at: number[]; q: number[]; v: number[]; w: number[]; mass: number; small: boolean }
  | { k: 'del'; id: number }
  | { k: 'vel'; id: number; v: number[]; w: number[] }
  /** no weight for some seconds (a transformation lifts it) */
  | { k: 'float'; id: number; sec: number }
  /** a box of the map. at null: it is gone */
  | { k: 'box'; id: number; at: number[] | null; half: number[]; q: number[] }
  | { k: 'ground'; ox: number; oz: number; cell: number; nx: number; nz: number; h: Float32Array }
  /** the fighters: x, y, z of the feet each */
  | { k: 'men'; at: number[] }
  | { k: 'clear' }

export const FALL = 21
/** numbers for each body in a result: id, place, turn, speed, turning, 1 = it sleeps now */
export const ROW = 15
/** a hit: id, how hard (m/s) */
export type Result = { rows: Float32Array; hits: Float32Array }

/** A fighter in a heap makes room: no part stays nearer to his body than this, metres. So he is to see, and he has weight too */
const ROOM = 1.25
/** seconds that one part gives way to a fighter who stands still. Then it is jammed and stays */
const GIVE = 1.4
/** heights over his feet that are looked at. What lies lower than STEP is the floor for him */
const BODY = [0.4, 1.1, 1.75] as const, STEP = 0.28

const GROUND = 1, HEAVY = 2, SMALL = 4, MAN = 8
const groups = (is: number, hits: number): number => ((is << 16) | hits) >>> 0
/** a part that comes out of a wall overlaps its neighbours: for a moment it knows only the ground */
const FRESH = 0.22

type Body = { b: RAPIER.RigidBody; c: RAPIER.Collider; id: number; small: boolean; /** a fighter kicks it aside */ light: boolean; /** half its length */ r: number; age: number; calm: number; thick: boolean; /** its place some time ago, and how long it shivers there */ mx: number; my: number; mz: number; mt: number; stuck: number; held: boolean; float: number; fresh: boolean; /** the fighter it gives way to: where he stood, and for how long */ give?: { x: number; z: number; t: number }; px: number; py: number; pz: number; told: boolean }

export class Solver {
  private w: RAPIER.World
  private bodies = new Map<number, Body>()
  private boxes = new Map<number, RAPIER.Collider>()
  private floor: RAPIER.Collider | null = null
  private hf: Extract<Cmd, { k: 'ground' }> | null = null
  private men: RAPIER.RigidBody[] = []
  private at: number[] = []

  constructor(private R: typeof RAPIER) {
    this.w = new R.World({ x: 0, y: -FALL, z: 0 })
    const p = this.w.integrationParameters as unknown as Record<string, number>
    // parts that were born inside each other move apart slowly: nothing jumps
    if ('normalizedMaxCorrectiveVelocity' in p) p.normalizedMaxCorrectiveVelocity = 1
    p.numSolverIterations = 4
  }

  get count(): number {
    return this.bodies.size
  }

  do(c: Cmd): void {
    const { R, w } = this
    switch (c.k) {
      case 'add': {
        this.drop(c.id)
        const desc = R.RigidBodyDesc.dynamic().setTranslation(c.at[0]!, c.at[1]!, c.at[2]!).setRotation({ x: c.q[0]!, y: c.q[1]!, z: c.q[2]!, w: c.q[3]! })
          .setLinvel(c.v[0]!, c.v[1]!, c.v[2]!).setAngvel({ x: c.w[0]!, y: c.w[1]!, z: c.w[2]! }).setLinearDamping(0.04).setAngularDamping(c.small ? 0.5 : 0.9)
        const b = w.createRigidBody(desc)
        const shape = (c.p.length === 3 ? null : R.ColliderDesc.convexHull(c.p)) ?? R.ColliderDesc.cuboid(...half(c.p))
        shape.setMass(Math.max(0.004, c.mass)).setFriction(c.small ? 0.55 : 0.6).setRestitution(c.small ? 0.12 : 0.02)
          .setCollisionGroups(groups(c.small ? SMALL : HEAVY, GROUND))
        this.bodies.set(c.id, { b, c: w.createCollider(shape, b), id: c.id, small: c.small, light: c.mass < 0.5, r: Math.hypot(...half(c.p)), age: 0, calm: 0, thick: false, mx: 0, my: -1e6, mz: 0, mt: 0, stuck: 0, held: false, float: 0, fresh: true, px: c.v[0]!, py: c.v[1]!, pz: c.v[2]!, told: false })
        break
      }
      case 'del':
        this.drop(c.id)
        break
      case 'vel': {
        const o = this.bodies.get(c.id)
        if (!o) break
        this.free(o)
        const p = o.b.translation()
        this.loosen(p.x, p.y, p.z, o)
        o.b.setLinvel({ x: c.v[0]!, y: c.v[1]!, z: c.v[2]! }, true)
        o.b.setAngvel({ x: c.w[0]!, y: c.w[1]!, z: c.w[2]! }, true)
        o.age = Math.min(o.age, 0.3)
        o.px = c.v[0]!
        o.py = c.v[1]!
        o.pz = c.v[2]!
        o.calm = 0
        break
      }
      case 'float': {
        const o = this.bodies.get(c.id)
        if (!o) break
        this.free(o)
        o.b.setGravityScale(0.02, true)
        o.float = c.sec
        break
      }
      case 'box': {
        const old = this.boxes.get(c.id), [hx, hy, hz] = c.half as [number, number, number], size = old?.halfExtents()
        const far = size ? Math.hypot(size.x, size.y, size.z) : 0
        if (old && size && c.at && Math.abs(size.x - hx) + Math.abs(size.y - hy) + Math.abs(size.z - hz) < 0.01) {
          // it moved: a platform, a door
          const was = old.translation()
          this.wake(was.x, was.y, was.z, far)
          old.setTranslation({ x: c.at[0]!, y: c.at[1]!, z: c.at[2]! })
          old.setRotation({ x: c.q[0]!, y: c.q[1]!, z: c.q[2]!, w: c.q[3]! })
          break
        }
        if (old) {
          const p = old.translation()
          this.wake(p.x, p.y, p.z, far)
          w.removeCollider(old, true)
          this.boxes.delete(c.id)
        }
        if (c.at) this.boxes.set(c.id, w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(c.at[0]!, c.at[1]!, c.at[2]!).setRotation({ x: c.q[0]!, y: c.q[1]!, z: c.q[2]!, w: c.q[3]! }).setFriction(0.9).setCollisionGroups(groups(GROUND, 0xffff))))
        break
      }
      case 'ground': {
        // only what lies where the ground changed wakes up
        const was = new Map<Body, number>()
        for (const o of this.bodies.values()) if (o.held || o.b.isSleeping()) {
          const p = o.b.translation()
          was.set(o, this.ground(p.x, p.z))
        }
        this.hf = c
        if (this.floor) w.removeCollider(this.floor, false)
        // rows run along z, columns along x
        const h = new Float32Array((c.nx + 1) * (c.nz + 1))
        for (let i = 0; i <= c.nx; i++) for (let j = 0; j <= c.nz; j++) h[i * (c.nz + 1) + j] = Math.max(-60, c.h[j * (c.nx + 1) + i]!)
        this.floor = w.createCollider(R.ColliderDesc.heightfield(c.nz, c.nx, h, { x: c.nx * c.cell, y: 1, z: c.nz * c.cell })
          .setTranslation(c.ox + (c.nx * c.cell) / 2, 0, c.oz + (c.nz * c.cell) / 2).setFriction(1).setCollisionGroups(groups(GROUND, 0xffff)))
        for (const [o, y] of was) {
          const p = o.b.translation()
          if (Math.abs(this.ground(p.x, p.z) - y) < 0.01) continue
          this.free(o)
          o.b.wakeUp()
        }
        break
      }
      case 'men':
        this.at = c.at
        for (let i = 0; i * 3 < c.at.length; i++) {
          let m = this.men[i]
          if (!m) {
            m = this.men[i] = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased())
            w.createCollider(R.ColliderDesc.capsule(0.5, 0.38).setTranslation(0, 0.9, 0).setFriction(0.2).setCollisionGroups(groups(MAN, SMALL | HEAVY)), m)
          }
          m.setNextKinematicTranslation({ x: c.at[i * 3]!, y: c.at[i * 3 + 1]!, z: c.at[i * 3 + 2]! })
        }
        break
      case 'clear':
        for (const o of this.bodies.values()) w.removeRigidBody(o.b)
        this.bodies.clear()
    }
  }

  private drop(id: number): void {
    const o = this.bodies.get(id)
    if (!o) return
    const p = o.b.translation()
    this.w.removeRigidBody(o.b)
    this.bodies.delete(id)
    this.loosen(p.x, p.y, p.z, o)
  }
  /** Something moves here: the parts around it are loose again, so a heap gives way. */
  private loosen(x: number, y: number, z: number, by: Body | null): void {
    for (const o of this.bodies.values()) {
      if (!o.held || o === by) continue
      const p = o.b.translation(), d = 0.6 + o.r + (by?.r ?? 0.5)
      if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 < d * d) this.free(o)
    }
  }
  /** A part that was held is loose again. */
  private free(o: Body): void {
    o.stuck = 0
    if (!o.held) return
    o.held = false
    o.b.setBodyType(this.R.RigidBodyType.Dynamic, true)
  }
  /** What lies on or leans on a box that moves or goes falls. */
  private wake(x: number, y: number, z: number, r: number): void {
    for (const o of this.bodies.values()) if (o.held || o.b.isSleeping()) {
      const p = o.b.translation(), d = r + 3
      if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 >= d * d) continue
      this.free(o)
      o.b.wakeUp()
    }
  }

  private ground(x: number, z: number): number {
    const g = this.hf
    if (!g) return -1e9
    const u = (x - g.ox) / g.cell, v = (z - g.oz) / g.cell, i = Math.floor(u), j = Math.floor(v)
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) return -1e9
    const fu = u - i, fv = v - j, w = g.nx + 1, a = g.h[j * w + i]!, b = g.h[j * w + i + 1]!, c = g.h[(j + 1) * w + i]!, d = g.h[(j + 1) * w + i + 1]!
    return fu + fv <= 1 ? a + (b - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (b - d) * (1 - fv)
  }

  step(dt: number): Result {
    const n = dt > 1 / 45 ? 2 : 1
    const hits: number[] = []
    for (let k = 0; k < n && dt > 0; k++) this.one(Math.min(dt, 0.066) / n, hits)
    const rows: number[] = []
    for (const o of this.bodies.values()) {
      const s = o.held || o.b.isSleeping()
      if (s && o.told) continue
      o.told = s
      const p = o.b.translation(), q = o.b.rotation(), v = o.b.linvel(), a = o.b.angvel()
      rows.push(o.id, p.x, p.y, p.z, q.x, q.y, q.z, q.w, v.x, v.y, v.z, a.x, a.y, a.z, s ? 1 : 0)
    }
    return { rows: Float32Array.from(rows), hits: Float32Array.from(hits) }
  }

  /** The heap gives way to the fighters: what is too near goes out and a little up, over the parts behind it. */
  private room(h: number): void {
    const l = this.at
    for (const o of this.bodies.values()) {
      if (o.fresh || o.float > 0) continue
      const p = o.b.translation(), reach = o.r + ROOM
      for (let i = 0; i < l.length; i += 3) {
        const x = l[i]!, y = l[i + 1]!, z = l[i + 2]!, dx = p.x - x, dz = p.z - z
        if (dx * dx + dz * dz > reach * reach || p.y > y + 1.8 + o.r || p.y < y - o.r) continue
        // the nearest point of the part to his body
        let near = ROOM, nx = 0, nz = 0, deep = false
        for (const e of BODY) {
          const q = o.c.projectPoint({ x, y: y + e, z }, true)
          if (!q || (!q.isInside && q.point.y < y + STEP)) continue
          const d = q.isInside ? 0 : Math.hypot(q.point.x - x, q.point.y - y - e, q.point.z - z)
          if (d >= near) continue
          near = d
          deep = q.isInside
          nx = q.point.x - x
          nz = q.point.z - z
        }
        if (near >= ROOM) continue
        const g = o.give
        if (g && (g.x - x) ** 2 + (g.z - z) ** 2 < 0.8) {
          if ((g.t += h) > GIVE) continue
        } else o.give = { x, z, t: 0 }
        // away from him: to the side where most of the part is
        const c = Math.hypot(dx, dz), n = Math.hypot(nx, nz)
        let ux = (c > 0.05 ? dx / c : 0) + (n > 0.05 ? (nx / n) * 0.6 : 0), uz = (c > 0.05 ? dz / c : 0) + (n > 0.05 ? (nz / n) * 0.6 : 0)
        const u = Math.hypot(ux, uz)
        if (u < 0.05) {
          ux = Math.sin(o.id * 2.4)
          uz = Math.cos(o.id * 2.4)
        } else {
          ux /= u
          uz /= u
        }
        if (o.held) this.loosen(p.x, p.y, p.z, o)
        this.free(o)
        const v = o.b.linvel(), want = 1.4 + 3.6 * (1 - near / ROOM), miss = Math.max(0, want - (v.x * ux + v.z * uz))
        const lift = Math.max(v.y, deep || p.y > y + 1.2 ? 1.6 : 0.7)
        o.b.setLinvel({ x: v.x + ux * miss, y: lift, z: v.z + uz * miss }, true)
        o.px = v.x + ux * miss
        o.py = lift
        o.pz = v.z + uz * miss
        o.calm = 0
        break
      }
    }
  }

  private one(h: number, hits: number[]): void {
    this.room(h)
    this.w.timestep = h
    this.w.step()
    for (const o of this.bodies.values()) {
      if (o.held || o.b.isSleeping()) continue
      o.age += h
      if (o.fresh && o.age > FRESH) {
        o.fresh = false
        o.c.setCollisionGroups(groups(o.small ? SMALL : HEAVY, GROUND | HEAVY | SMALL | (o.small || o.light ? MAN : 0)))
      }
      if (o.float > 0 && (o.float -= h) <= 0) o.b.setGravityScale(1, true)
      let v = o.b.linvel()
      // Parts that are squeezed must not shoot out of the heap: a push gives only a small speed, what is faster comes from a throw.
      const sp = Math.hypot(v.x, v.y, v.z), top = Math.max(Math.hypot(o.px, o.py, o.pz) + FALL * h, o.age > 4 ? 0.7 : o.age > 1.5 ? 2.2 : 5)
      if (sp > top) {
        const k = top / sp
        v = { x: v.x * k, y: v.y * k, z: v.z * k }
        o.b.setLinvel(v, true)
      }
      const p = o.b.translation(), g = o.float > 0 ? 0 : FALL * h
      const dx = v.x - o.px, dy = v.y - o.py + g, dz = v.z - o.pz, hit = Math.sqrt(dx * dx + dy * dy + dz * dz)
      if (hit > 2.2 && o.age > 0.05) {
        hits.push(o.id, hit)
        this.loosen(p.x, p.y, p.z, o)
      }
      o.px = v.x
      o.py = v.y
      o.pz = v.z
      // through the ground in one step: back on it
      const y = this.ground(p.x, p.z)
      if (p.y < y - 0.05 && p.y > y - 6 && y > -20) {
        o.b.setTranslation({ x: p.x, y: y + 0.1, z: p.z }, true)
        o.b.setLinvel({ x: v.x * 0.5, y: 0, z: v.z * 0.5 }, true)
        o.px = v.x * 0.5
        o.py = 0
        o.pz = v.z * 0.5
      }
      // A heap comes to rest soon: what hardly moves gets thick air. The engine itself lets a whole heap sleep, never one part of
      // it, because a sleeping part does not carry the others.
      let a = o.b.angvel()
      const turn = Math.hypot(a.x, a.y, a.z), fast = 9 / (0.5 + o.r)
      if (turn > fast) {
        const k = fast / turn
        a = { x: a.x * k, y: a.y * k, z: a.z * k }
        o.b.setAngvel(a, true)
      }
      const slow = v.x * v.x + v.y * v.y + v.z * v.z + 0.3 * (a.x * a.x + a.y * a.y + a.z * a.z)
      o.calm = slow < (o.age > 5 ? 0.7 : 0.25) ? o.calm + h : 0
      // a part that is caught between others can shiver for ever, and then its whole heap never sleeps
      if ((o.mt += h) > 1) {
        o.mt = 0
        const near = Math.abs(p.x - o.mx) + Math.abs(p.y - o.my) + Math.abs(p.z - o.mz) < 0.3
        o.mx = p.x
        o.my = p.y
        o.mz = p.z
        o.stuck = near && o.float <= 0 ? o.stuck + 1 : 0
        if (!near && o.age > 1) this.loosen(p.x, p.y, p.z, o)
        // what lies for some seconds is held like a part of the ground: it costs nothing and never shivers
        if (o.stuck > (slow < 0.05 ? 0 : 2)) {
          o.held = true
          o.b.setBodyType(this.R.RigidBodyType.Fixed, true)
        }
      }
      const thick = (o.calm > 0.25 || o.stuck > 0) && o.float <= 0
      if (thick !== o.thick) {
        o.thick = thick
        o.b.setLinearDamping(thick ? 5 : 0.04)
        o.b.setAngularDamping(thick ? 9 : o.small ? 0.5 : 0.9)
      }
      if (p.y < -70) {
        o.b.setLinvel(ZERO, false)
        o.b.sleep()
        o.told = false
      }
    }
  }
}
const ZERO = { x: 0, y: 0, z: 0 }
const half = (p: Float32Array): [number, number, number] => {
  const h: [number, number, number] = [0.03, 0.03, 0.03]
  if (p.length === 3) return [Math.max(0.02, p[0]!), Math.max(0.02, p[1]!), Math.max(0.02, p[2]!)]
  for (let i = 0; i < p.length; i++) h[i % 3] = Math.max(h[i % 3]!, Math.abs(p[i]!))
  return h
}
