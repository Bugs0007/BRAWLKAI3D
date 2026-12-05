// Fighter views: code-built toon characters driven by mocap clips.
// Reads sim state, interpolates between the last two ticks, adds squash and
// stretch from events and simple shapes for the Shift moves.
import { clipMeta } from './char/clipmeta'
import * as THREE from 'three/webgpu'
import type { SimEvent } from '../sim/events'
import type { Fighter } from '../sim/fighter'
import type { World } from '../sim/world'
import { ACT } from '../sim/fighter'
import { formOf } from '../sim/combat/combat'
import { juiceSpec } from '../sim/movement/tuning'
import { ctrlParams } from '../sim/movement/flow'
import { groundProbe } from '../sim/physics/controller'
import { Animator } from './char/animator'
import { loadClips, type Clips } from './char/anim'
import { buildHero } from './char/heroes'
import { heroDef } from '../data/heroes'
import { abilityOf, SHAPES } from '../sim/abilities/engine'

const ELEMENT_COLOR: Record<string, number> = { fire: 0xe0603a, water: 0x3a8fe0, earth: 0xa07a4a, air: 0xbfe3ee }

const ease3 = (x: number): number => x * x * (3 - 2 * x)

type View = {
  hero: string
  anim: Animator
  element: string // the view is rebuilt when the fighter's element changes (lab hero switch)
  color: number
  root: THREE.Group
  body: THREE.Group
  spin: THREE.Group // pivot at the body centre, for rolls and flips
  flip: number // side flip progress 0..1, 0 = none
  flipDir: number
  wq: THREE.Quaternion
  wall: number // wall walk blend 0..1 (0 = upright on the ground)
  slab: THREE.Mesh
  ball: THREE.Mesh
  squash: number // > 0 squash, < 0 stretch, decays to 0
  bar: THREE.Group // health bar above the head (billboard)
  hpFill: THREE.Mesh
  formFill: THREE.Mesh
  aura: THREE.Mesh // ring under the feet while a form is active
  heroScale: number // render scale from the hero's model.heightM (render only; the sim capsule never changes)
}

export type Prev = { x: number; y: number; z: number; facing: number }

export class FighterViews {
  readonly group = new THREE.Group()
  private views: View[] = []
  private clips: Clips | null = null
  private trail: { mesh: THREE.Mesh; life: number; max: number; vx: number; vy: number; vz: number; k: number }[] = []
  private trailGeo = new THREE.IcosahedronGeometry(0.32, 0)
  private flameMats = [0xffe36a, 0xffb02e, 0xff6a1f].map(c => new THREE.MeshBasicMaterial({ color: c }))
  private dustMat = new THREE.MeshStandardMaterial({ color: 0xcbb89a, roughness: 1, flatShading: true })
  private sparkGeo = new THREE.IcosahedronGeometry(0.09, 0)
  private sparkMats = { hit: new THREE.MeshBasicMaterial({ color: 0xffd35a }), block: new THREE.MeshBasicMaterial({ color: 0x8fd6ff }), ko: new THREE.MeshBasicMaterial({ color: 0xffffff }), orb: new THREE.MeshBasicMaterial({ color: 0x9dff7a }) }
  private projMeshes = new Map<number, THREE.Mesh>()
  private orbMeshes: THREE.Mesh[] = []
  private projGeo = new THREE.IcosahedronGeometry(0.45, 1)
  private shotMeshes = new Map<number, THREE.Object3D>()
  private queue: SimEvent[] = []
  private fx: { mesh: THREE.Mesh; life: number; max: number; k0: number; k1: number }[] = []
  private ballGeo = new THREE.SphereGeometry(1, 14, 10)
  private beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true)
  private shotGeos = [
    new THREE.IcosahedronGeometry(1, 1), // orb
    new THREE.TorusGeometry(1, 0.22, 5, 14, Math.PI), // crescent
    new THREE.ConeGeometry(0.5, 3, 6), // spear
    new THREE.ConeGeometry(0.4, 4, 5), // arrow
    new THREE.OctahedronGeometry(1, 0), // shuriken
    new THREE.OctahedronGeometry(0.6, 0), // leaf
    new THREE.TetrahedronGeometry(1, 0), // bolt
    new THREE.IcosahedronGeometry(1, 0), // giant fist
  ]
  private roads: THREE.InstancedMesh // ice road pieces
  private rocks: THREE.InstancedMesh // earth ride ramp pieces
  private e = new THREE.Euler(0, 0, 0, 'YXZ')
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private s = new THREE.Vector3()
  private p = new THREE.Vector3()
  private wn = new THREE.Vector3()
  private wx = new THREE.Vector3()
  private wz = new THREE.Vector3()

  constructor(world: World) {
    for (const f of world.fighters) this.views.push(this.make(f))
    void loadClips().then(c => {
      clipMeta(c) // cached per clip set: measure once at load, not in the first frame
      this.clips = c
    })
    this.roads = new THREE.InstancedMesh(
      new THREE.BoxGeometry(world.profiles['tide']!.shift.ice_surf.road_width, 0.12, 1.0),
      new THREE.MeshStandardMaterial({ color: 0xbfe9ff, roughness: 0.15, transparent: true, opacity: 0.85 }),
      150,
    )
    this.roads.count = 0
    this.rocks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.5, 0.6, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 1, flatShading: true }),
      150,
    )
    this.rocks.count = 0
    this.roads.castShadow = this.rocks.castShadow = true
    this.group.add(this.roads, this.rocks)
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xfff3a0 })
    for (const o of world.orbs) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 1), orbMat)
      m.position.set(o.x, o.y, o.z)
      m.visible = false
      this.group.add(m)
      this.orbMeshes.push(m)
    }
  }

  /** Body colour of fighter i's view, as hex (tests). */
  colorOf(i: number): string {
    return '#' + (this.views[i]?.color ?? 0).toString(16).padStart(6, '0')
  }

  private make(f: Fighter): View {
    const root = new THREE.Group()
    const body = new THREE.Group()
    const spin = new THREE.Group()
    spin.position.y = 0.85
    body.add(spin)
    const base = ELEMENT_COLOR[f.element] ?? 0x999999
    const color = f.bot ? new THREE.Color(base).multiplyScalar(0.6).getHex() : base
    const ch = buildHero(f.hero)
    ch.root.position.y = -0.85
    spin.add(ch.root)
    root.add(body)
    const bar = new THREE.Group()
    bar.position.y = 2.25
    const mk = (w: number, h: number, color: number, y: number, left: boolean): THREE.Mesh => {
      const g = new THREE.PlaneGeometry(w, h)
      if (left) g.translate(w / 2, 0, 0)
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true }))
      m.position.set(left ? -w / 2 : 0, y, 0)
      m.renderOrder = 10
      bar.add(m)
      return m
    }
    mk(1.02, 0.12, 0x101318, 0, false)
    const hpFill = mk(1, 0.09, f.team === 0 ? 0x4ad66d : 0xe0453a, 0, true)
    const formFill = mk(1, 0.05, 0xffd35a, -0.11, true)
    root.add(bar)
    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.95, 28),
      new THREE.MeshBasicMaterial({ color: ELEMENT_COLOR[f.element] ?? 0xffffff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    )
    aura.rotation.x = -Math.PI / 2
    aura.position.y = 0.05
    aura.visible = false
    root.add(aura)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 1.7), new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 1 }))
    slab.position.y = -0.1
    slab.visible = false
    slab.castShadow = true
    root.add(slab)
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 20, 14),
      new THREE.MeshStandardMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0.35, roughness: 0.2 }),
    )
    ball.position.y = 0.85
    ball.visible = false
    root.add(ball)
    this.group.add(root)
    const v: View = { hero: f.hero, anim: new Animator(ch), element: f.element, color, root, body, spin, flip: 0, flipDir: 1, wall: 0, wq: new THREE.Quaternion(), slab, ball, squash: 0, bar, hpFill, formFill, aura, heroScale: ch.heroScale ?? 1 }
    // per-hero .glb model: the generic body shows first, the model replaces it when loaded
    if (heroDef(f.hero).model?.glb) {
      void import('./char/model').then(m => m.loadHeroModel(f.hero)).then(mc => {
        if (!mc || !v.root.parent) return // failed (already warned) or the view is gone
        spin.remove(ch.root)
        mc.root.position.y = -0.85
        spin.add(mc.root)
        v.anim = new Animator(mc)
        v.heroScale = mc.heroScale ?? 1
      }).catch(e => console.warn('[brawlkai] hero model loader failed', e))
    }
    return v
  }

  onEvents(events: readonly SimEvent[]): void {
    for (const e of events) {
      if (e.kind === 'blast' || e.kind === 'beam' || e.kind === 'blink' || e.kind === 'cast' || e.kind === 'summon' || e.kind === 'transform' || e.kind === 'clash') this.queue.push(e)
      const v = this.views[e.f]
      if (!v) continue
      const [sq, st] = [juiceSpec.squash_land, juiceSpec.stretch_jump]
      if (e.kind === 'land' || e.kind === 'pound' || e.kind === 'roll') v.squash = Math.min(1, 0.4 + e.a * 0.08) * (sq[0]! - 1) * 2.5
      if (e.kind === 'jump' || e.kind === 'jump2' || e.kind === 'wallkick' || e.kind === 'slidejump' || e.kind === 'leap') v.squash = -(st[1]! - 1) * 2
      if (e.kind === 'leap' || e.kind === 'pound' || (e.kind === 'land' && e.a > 4)) this.dust(e.x, e.y, e.z, e.kind === 'pound' ? 16 : 10)
      const chest = (n: number, mat: THREE.Material, sp = 4): void => this.sparks(e.x, e.y + 1.1, e.z, n, mat, sp)
      if (e.kind === 'hit') chest(7, this.sparkMats.hit)
      if (e.kind === 'hitfx') this.hitSparks(e, this.views[e.src ?? -1] ? this.views[e.src!]!.root.position : null)
      if (e.kind === 'block') chest(5, this.sparkMats.block, 3)
      if (e.kind === 'guardbreak') chest(14, this.sparkMats.ko, 5)
      if (e.kind === 'rush_hit') chest(14, this.sparkMats.ko, 6)
      if (e.kind === 'ko') chest(26, this.sparkMats.ko, 7)
      if (e.kind === 'orb') chest(16, this.sparkMats.orb, 4)
      if (e.kind === 'sideflip') {
        v.flip = 0.001
        v.flipDir = e.a
      }
    }
  }

  update(world: World, prev: readonly Prev[], alpha: number, dt: number, camQ?: THREE.Quaternion): void {
    this.abilityFx(world, dt)
    for (let i = 0; i < world.fighters.length; i++) {
      const f = world.fighters[i]!
      let v = this.views[i] ?? (this.views[i] = this.make(f))
      if (v.hero !== f.hero || v.element !== f.element) {
        this.group.remove(v.root)
        v = this.views[i] = this.make(f)
      }
      const p = prev[i] ?? { x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing }
      v.root.position.set(p.x + (f.pos.x - p.x) * alpha, p.y + (f.pos.y - p.y) * alpha, p.z + (f.pos.z - p.z) * alpha)
      let df = f.facing - p.facing
      if (df > Math.PI) df -= Math.PI * 2
      if (df < -Math.PI) df += Math.PI * 2
      v.root.rotation.y = p.facing + df * alpha
      // wall walk: the wall is the floor. The body stands on the wall: up = wall normal, forward = move direction in the plane.
      const onWall = f.state === 'wallrun'
      v.wall += ((onWall ? 1 : 0) - v.wall) * (1 - Math.exp(-dt * 10))
      if (v.wall < 0.004) v.wall = 0
      if (v.wall > 0) {
        const k = ease3(v.wall)
        // feet on the wall surface: the capsule centre is one radius off the wall
        v.root.position.x -= f.wnx * 0.35 * k
        v.root.position.y += (0.9 - f.wny * 0.35) * k
        v.root.position.z -= f.wnz * 0.35 * k
        if (onWall) {
          this.wn.set(f.wnx, f.wny, f.wnz)
          this.wz.set(-f.wfx, -f.wfy, -f.wfz)
          this.wx.crossVectors(this.wn, this.wz)
          this.m.makeBasis(this.wx, this.wn, this.wz)
          v.wq.setFromRotationMatrix(this.m)
        }
        this.q.setFromEuler(this.e.set(0, v.root.rotation.y, 0))
        v.root.quaternion.copy(this.q).slerp(v.wq, ease3(v.wall))
      }
      // squash (+) / stretch (-), volume kept
      v.root.visible = f.act !== ACT.DEAD || (v.anim.state === 'ko' && v.anim.machine.t < 2.2)
      if (!v.anim.groundAt) {
        const prof = world.profiles[f.hero]!
        v.anim.groundAt = (x, z) => v.wall > 0 ? v.root.position.y : groundProbe(world.geo, { x, y: v.root.position.y + 0.9, z }, ctrlParams(prof), 1.8)?.y ?? v.root.position.y
      }
      v.anim.setForce(world.winner >= 0 && f.team === world.winner && f.act !== ACT.DEAD ? 'victory' : null)
      if (this.clips) v.anim.update(f, this.clips, dt)
      // health bar (billboard) and form aura
      v.hpFill.scale.x = Math.max(0.001, f.hp / f.maxHp)
      v.formFill.scale.x = Math.max(0.001, f.formHp / (heroDef(f.hero).stats.formHp ?? 30) / 4)
      v.formFill.visible = f.formHp > 0
      if (camQ) v.bar.quaternion.copy(camQ).premultiply(this.q.copy(v.root.quaternion).invert())
      v.bar.visible = i !== 0 || world.fighters.length === 1
      v.root.scale.setScalar(f.giant * v.heroScale)
      const form = formOf(f)
      v.aura.visible = form > 0
      v.aura.rotation.z += dt * (1 + form)
      v.aura.scale.setScalar(1 + 0.18 * form)
      // lean back when staggered, forward on a swing
      v.spin.rotation.x += 0
      v.body.rotation.x = 0
      v.squash *= Math.exp(-dt * 12)
      const sy = 1 - v.squash * 0.5
      const sxz = 1 / Math.sqrt(Math.max(0.3, sy))
      v.body.scale.set(sxz, sy, sxz)
      v.spin.rotation.x = 0
      if (v.flip > 0) {
        v.flip = f.grounded ? 0 : Math.min(1, v.flip + dt / 0.45)
        if (v.flip >= 1) v.flip = 0
      }
      v.spin.rotation.z = v.flip > 0 ? v.flipDir * (1 - (1 - v.flip) * (1 - v.flip)) * Math.PI * 2 : 0
      v.slab.visible = f.state === 'earthride'
      v.slab.rotation.x = f.state === 'earthride' && f.vel.y > 0.5 ? Math.min(0.45, f.vel.y / 16) : 0
      v.ball.visible = f.state === 'airball'
      if (f.state === 'firedash') this.spawnTrail(v.root.position)
      // fast ground run: feet dust and a few light speed lines behind the hero
      const hs = Math.hypot(f.vel.x, f.vel.z)
      if (hs > 8 && f.state === 'ground' && world.tick % 4 === 0) {
        this.dust(v.root.position.x, v.root.position.y + 0.05, v.root.position.z, 1)
        if (hs > 10.5) {
          const m = new THREE.Mesh(this.trailGeo, this.sparkMats.block)
          m.position.set(v.root.position.x + (f.id % 3 - 1) * 0.35 + (world.tick % 8 - 4) * 0.1, v.root.position.y + 0.5 + (world.tick % 12) * 0.08, v.root.position.z)
          m.rotation.set(0, Math.atan2(f.vel.x, f.vel.z), 0)
          this.group.add(m)
          this.trail.push({ mesh: m, life: 0.18, max: 0.18, vx: -f.vel.x * 0.15, vy: 0, vz: -f.vel.z * 0.15, k: 1 })
        }
      }
      // anime hero Shift moves: blink after-image, rush dust, flight streaks
      if (f.state === 'blinkstep') {
        const m = new THREE.Mesh(this.ballGeo, this.takeMat(this.tintOf(world, f.id), 0.4))
        m.position.set(v.root.position.x, v.root.position.y + 0.9, v.root.position.z)
        this.addFx(m, 0.3, 0.55, 0.15)
      } else if (f.state === 'rush') {
        if (world.tick % 3 === 0) this.dust(v.root.position.x, v.root.position.y + 0.1, v.root.position.z, 3)
      } else if (f.state === 'skyflight' && world.tick % 4 === 0) {
        const m = new THREE.Mesh(this.trailGeo, this.sparkMats.block)
        m.position.set(v.root.position.x + (Math.random() - 0.5) * 0.8, v.root.position.y + 0.4 + Math.random() * 1.0, v.root.position.z + (Math.random() - 0.5) * 0.8)
        m.rotation.set(Math.random() * 3, Math.random() * 3, 0)
        this.group.add(m)
        this.trail.push({ mesh: m, life: 0.3, max: 0.3, vx: -f.vel.x * 0.2, vy: -f.vel.y * 0.2, vz: -f.vel.z * 0.2, k: 1.2 })
      }
    }
    // ability shots
    const seenS = new Set<number>()
    for (const sh of world.shots) {
      seenS.add(sh.id)
      let m = this.shotMeshes.get(sh.id)
      if (!m) {
        const mesh = new THREE.Mesh(this.shotGeos[sh.shape] ?? this.shotGeos[0]!, this.takeMat(sh.tint))
        const g = new THREE.Group()
        g.add(mesh)
        const halo = new THREE.Mesh(this.ballGeo, this.takeMat(sh.tint, 0.25))
        halo.scale.setScalar(1.35)
        g.add(halo)
        const sc = Math.max(0.25, sh.r * (SHAPES[sh.shape] === 'orb' || SHAPES[sh.shape] === 'giantfist' ? 1 : 0.8))
        g.scale.setScalar(sc)
        g.userData['sc'] = sc
        this.group.add(g)
        this.shotMeshes.set(sh.id, g)
        m = g
      }
      m.position.set(sh.x, sh.y, sh.z)
      m.lookAt(sh.x + sh.dx, sh.y + sh.dy, sh.z + sh.dz)
      m.rotateZ(world.tick * 0.3)
    }
    for (const [id, m] of this.shotMeshes) {
      if (!seenS.has(id)) {
        this.group.remove(m)
        m.traverse(o => {
          if ((o as THREE.Mesh).isMesh) this.giveMat((o as THREE.Mesh).material as THREE.Material)
        })
        this.shotMeshes.delete(id)
      }
    }
    // heavy bolts
    const seen = new Set<number>()
    for (const p of world.projs) {
      seen.add(p.id)
      let m = this.projMeshes.get(p.id)
      if (!m) {
        const owner = world.fighters[p.owner]!
        m = new THREE.Mesh(this.projGeo, new THREE.MeshBasicMaterial({ color: ELEMENT_COLOR[owner.element] ?? 0xffffff }))
        this.group.add(m)
        this.projMeshes.set(p.id, m)
      }
      m.position.set(p.x, p.y, p.z)
      m.scale.setScalar(0.7 + p.charge * 0.8)
      m.rotation.y += dt * 8
    }
    for (const [id, m] of this.projMeshes) {
      if (!seen.has(id)) {
        this.group.remove(m)
        this.projMeshes.delete(id)
      }
    }
    // power orbs
    for (let k = 0; k < world.orbs.length; k++) {
      const m = this.orbMeshes[k]
      const o = world.orbs[k]
      if (!m || !o) continue
      m.visible = o.on
      m.position.y = o.y + Math.sin(world.tick / 20 + k) * 0.15
      m.rotation.y += dt * 2
    }
    // fire trail
    for (let k = this.trail.length - 1; k >= 0; k--) {
      const t = this.trail[k]!
      t.life -= dt
      t.mesh.position.x += t.vx * dt
      t.mesh.position.y += t.vy * dt
      t.mesh.position.z += t.vz * dt
      t.mesh.scale.setScalar(Math.max(0.01, t.life / t.max) * t.k)
      if (t.life <= 0) {
        this.group.remove(t.mesh)
        this.trail.splice(k, 1)
      }
    }
    // ice road and rock ramp pieces (y = feet height, tilted by the climb angle)
    const prof = world.profiles
    let ni = 0
    let nr = 0
    for (let k = 0; k < world.roads.length; k++) {
      const r = world.roads[k]!
      const rock = r.kind === 1
      const life = (rock ? prof['boulder']!.shift.earth_ride.ramp_life : prof['tide']!.shift.ice_surf.road_life) * 60
      const age = (world.tick - r.born) / life
      this.e.set(r.pitch, r.yaw, 0)
      this.q.setFromEuler(this.e)
      this.s.setScalar(age > 0.8 ? Math.max(0.05, (1 - age) * 5) : 1)
      const half = rock ? 0.3 : 0.06
      this.p.set(r.x, r.y - half, r.z)
      this.m.compose(this.p, this.q, this.s)
      if (rock) this.rocks.setMatrixAt(nr++, this.m)
      else this.roads.setMatrixAt(ni++, this.m)
    }
    this.roads.count = ni
    this.rocks.count = nr
    this.roads.instanceMatrix.needsUpdate = true
    this.rocks.instanceMatrix.needsUpdate = true
  }

  private tintOf(world: World, id: number): number {
    const f = world.fighters[id]
    if (!f) return 0xffffff
    const ab = f.cast > 0 ? abilityOf(f, f.cast - 1) : undefined
    return ab?.tint.main ?? heroDef(f.hero).kit?.e?.tint.main ?? ELEMENT_COLOR[f.element] ?? 0xffffff
  }

  // Materials are reused, not created per effect: a new material costs a shader build on first draw (a hitch).
  private matPool = new Map<string, THREE.MeshBasicMaterial[]>()
  private takeMat(color: number, opacity = 1, doubleSide = false): THREE.MeshBasicMaterial {
    const key = `${opacity < 1 ? 't' : 'o'}${doubleSide ? 'd' : 's'}`
    const m =
      this.matPool.get(key)?.pop() ??
      new THREE.MeshBasicMaterial(opacity < 1 ? { transparent: true, depthWrite: false, side: doubleSide ? THREE.DoubleSide : THREE.FrontSide } : {})
    m.color.setHex(color)
    m.opacity = opacity
    m.userData['pool'] = key
    return m
  }
  private giveMat(m: THREE.Material): void {
    const key = m.userData['pool'] as string | undefined
    if (!key) return
    let a = this.matPool.get(key)
    if (!a) this.matPool.set(key, (a = []))
    a.push(m as THREE.MeshBasicMaterial)
  }

  private addFx(mesh: THREE.Mesh, life: number, k0: number, k1: number): void {
    this.group.add(mesh)
    this.fx.push({ mesh, life, max: life, k0, k1 })
  }

  /** One of every ability mesh kind, so the GPU builds pipelines and buffers before the first cast. */
  warmObjects(): THREE.Object3D[] {
    const out: THREE.Object3D[] = []
    const add = (g: THREE.BufferGeometry, m: THREE.Material): void => {
      const o = new THREE.Mesh(g, m)
      o.frustumCulled = false
      out.push(o)
    }
    for (const g of this.shotGeos) {
      add(g, this.takeMat(0xffffff))
      add(g, this.takeMat(0xffffff, 0.3))
    }
    add(this.ballGeo, this.takeMat(0xffffff, 0.4))
    add(this.beamGeo, this.takeMat(0xffffff, 0.55, true))
    add(this.projGeo, this.takeMat(0xffffff))
    // hand them back: the pool then holds shader-ready materials for the first casts
    for (const o of out) this.giveMat((o as THREE.Mesh).material as THREE.Material)
    for (const m of Object.values(this.sparkMats)) add(this.sparkGeo, m)
    for (const m of this.flameMats) add(this.trailGeo, m)
    add(this.trailGeo, this.dustMat)
    return out
  }

  /** Blasts, beams, blinks from this tick's events, and their fade. */
  private abilityFx(world: World, dt: number): void {
    for (const e of this.queue) {
      const color = this.tintOf(world, e.f)
      const f = world.fighters[e.f]
      if (e.kind === 'blast' || e.kind === 'clash') {
        const m = new THREE.Mesh(this.ballGeo, this.takeMat(color, 0.4))
        m.position.set(e.x, e.y, e.z)
        this.addFx(m, 0.35, 0.2, Math.max(1, e.a))
      } else if (e.kind === 'beam' && f) {
        const len = Math.max(0.5, e.a)
        const m = new THREE.Mesh(this.beamGeo, this.takeMat(color, 0.55, true))
        const d = new THREE.Vector3(f.cdx, f.cdy, f.cdz)
        m.position.set(e.x + d.x * len / 2, e.y + d.y * len / 2, e.z + d.z * len / 2)
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())
        m.scale.set(0.5, len, 0.5)
        this.addFx(m, 0.2, 1, 0.3)
        m.userData['len'] = len
      } else if (e.kind === 'blink' || e.kind === 'summon' || e.kind === 'transform') {
        const m = new THREE.Mesh(this.ballGeo, this.takeMat(color, 0.5))
        m.position.set(e.x, e.y + 0.9, e.z)
        this.addFx(m, 0.3, 1.2, 0.2)
      }
    }
    this.queue.length = 0
    for (let k = this.fx.length - 1; k >= 0; k--) {
      const x = this.fx[k]!
      x.life -= dt
      const u = 1 - Math.max(0, x.life) / x.max
      const sc = x.k0 + (x.k1 - x.k0) * u
      const len = x.mesh.userData['len'] as number | undefined
      if (len) x.mesh.scale.set(sc, len, sc)
      else x.mesh.scale.setScalar(sc)
      ;(x.mesh.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - u)
      if (x.life <= 0) {
        this.group.remove(x.mesh)
        this.giveMat(x.mesh.material as THREE.Material)
        this.fx.splice(k, 1)
      }
    }
  }

  // Render-only randomness: never feeds the sim.
  private spawnTrail(at: THREE.Vector3): void {
    for (let k = 0; k < 2; k++) {
      const mesh = new THREE.Mesh(this.trailGeo, this.flameMats[(Math.random() * 3) | 0]!)
      mesh.position.set(at.x + (Math.random() - 0.5) * 0.5, at.y + 0.2 + Math.random() * 1.2, at.z + (Math.random() - 0.5) * 0.5)
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0)
      this.group.add(mesh)
      this.trail.push({ mesh, life: 0.35, max: 0.35, vx: 0, vy: 1.5, vz: 0, k: 1.6 })
    }
  }

  /** Directional hit sparks: a fan along the push direction (attacker to target), more for a bigger hit. */
  private hitSparks(e: SimEvent, from: THREE.Vector3 | null): void {
    let dx = 0
    let dz = -1
    if (from) {
      dx = e.x - from.x
      dz = e.z - from.z
      const l = Math.hypot(dx, dz) || 1
      dx /= l
      dz /= l
    }
    const n = Math.min(18, 6 + Math.round(e.a * 0.6))
    for (let k = 0; k < n; k++) {
      const spread = (Math.random() - 0.5) * 1.3
      const c = Math.cos(spread)
      const s = Math.sin(spread)
      const sp = 3 + Math.random() * (3 + e.a * 0.3)
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMats.hit)
      mesh.position.set(e.x, e.y, e.z)
      this.group.add(mesh)
      this.trail.push({ mesh, life: 0.28, max: 0.28, vx: (dx * c - dz * s) * sp, vy: (Math.random() - 0.3) * sp * 0.5, vz: (dx * s + dz * c) * sp, k: 1 })
    }
  }

  private sparks(x: number, y: number, z: number, n: number, mat: THREE.Material, sp: number): void {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2
      const up = Math.random() * 2 - 0.3
      const mesh = new THREE.Mesh(this.sparkGeo, mat)
      mesh.position.set(x, y, z)
      this.group.add(mesh)
      this.trail.push({ mesh, life: 0.4, max: 0.4, vx: Math.cos(a) * sp * Math.random(), vy: up * sp * 0.6, vz: Math.sin(a) * sp * Math.random(), k: 1 })
    }
  }

  private dust(x: number, y: number, z: number, n: number): void {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + Math.random() * 0.4
      const sp = 2.5 + Math.random() * 2
      const mesh = new THREE.Mesh(this.trailGeo, this.dustMat)
      mesh.position.set(x + Math.cos(a) * 0.4, y + 0.15, z + Math.sin(a) * 0.4)
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0)
      this.group.add(mesh)
      this.trail.push({ mesh, life: 0.5, max: 0.5, vx: Math.cos(a) * sp, vy: 0.8 + Math.random(), vz: Math.sin(a) * sp, k: 1.4 })
    }
  }
}
