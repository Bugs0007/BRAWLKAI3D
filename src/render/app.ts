// The game loop: fixed 60 Hz sim steps from an accumulator, render between the
// last two ticks. The render side reads the world and its events and never
// writes the sim (the move lab edits tuning between ticks, as a dev tool).
import * as THREE from 'three/webgpu'
import { MoveLab } from '../dev/move-lab'
import { ghostArcs, shiftPreview } from '../dev/ghost'
import { SHIFT_STATES } from '../sim/movement/flow'
import { PlayHud } from './hud'
import { KeyboardMouse } from '../input/keyboard-mouse'
import { NO_INPUT, quantYaw as quantYawOf, type Intent } from '../sim/input'
import { DT, snapshotHash, step, type World } from '../sim/world'
import { buildArena } from './arena'
import { CameraRig } from './camera'
import { wallUp } from '../sim/movement/flow'
import { FighterViews, type Prev } from './fighters'
import { LivingView } from './living'
import { ChunkView } from './chunks'
import { impact } from '../sim/physics/impact'
import { breakChunk } from '../sim/physics/chunks'
import { explodeEnv } from '../sim/level/living'
import { HitboxView } from './debug'
import { TrainPanel } from './train'
import { AutoQuality, remember, TIERS, type Tier } from './quality'

export type AppOptions = {
  world: World
  lab: 'none' | 'move' | 'terrain' | 'fx'
  tier: Tier
  autoTier: boolean
  forceWebGL: boolean
  /** manual clock: the loop renders but does not step; call advance() */
  capture: boolean
  /** training mode: panel, dummy, toggles */
  train?: boolean
  /** scripted intents for fighter 0 (else keyboard and mouse) */
  script?: (tick: number, id: number) => Intent
}

export type Probe = {
  ready: boolean
  backend: string
  frames: number
  tick: number
  quality: Tier
  error?: string
  golden?: string
  hash: () => string
  viewColor: (i?: number) => string
  fighter: (i?: number) => { state: string; x: number; y: number; z: number; speed: number; grounded: boolean }
  advance: (n: number, intent?: Partial<Intent>) => void
  /** dev: three destruction events at the yard (frame-gap check) */
  boom?: () => void
}

export async function startApp(opts: AppOptions, probe: Probe): Promise<void> {
  const { world } = opts
  const host = document.getElementById('app')!
  const hud = document.getElementById('hud')!
  let tier = opts.tier
  const renderer = new THREE.WebGPURenderer({ antialias: TIERS[tier].antialias, forceWebGL: opts.forceWebGL })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[tier].pixelRatio))
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.shadowMap.enabled = TIERS[tier].shadows
  host.appendChild(renderer.domElement)
  await renderer.init()
  probe.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2'
  probe.quality = tier

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9fb4c8)
  scene.fog = new THREE.Fog(0x9fb4c8, 80, 220)
  scene.add(new THREE.HemisphereLight(0xe6eeff, 0x4a4238, 1.3))
  const sun = new THREE.DirectionalLight(0xffffff, 2.4)
  sun.position.set(30, 60, 20)
  sun.castShadow = TIERS[tier].shadows
  sun.shadow.mapSize.set(Math.max(512, TIERS[tier].shadowSize), Math.max(512, TIERS[tier].shadowSize))
  const sc = sun.shadow.camera
  sc.left = -55
  sc.right = 55
  sc.top = 55
  sc.bottom = -55
  sc.near = 1
  sc.far = 160
  scene.add(sun, sun.target)

  const arena = buildArena(world.level)
  scene.add(arena.group)
  if (opts.lab === 'terrain') arena.edges.visible = true
  const views = new FighterViews(world)
  scene.add(views.group)
  const lview = new LivingView(world, arena)
  scene.add(lview.group)
  const cview = new ChunkView()
  let hitKick = 0 // camera kick from hit events (M4)
  const kickDir = new THREE.Vector3()
  let wasWall = false
  const wallN = new THREE.Vector3()
  const wallU = new THREE.Vector3()
  const wallFwd = new THREE.Vector3(0, 0, -1)
  scene.add(cview.group)
  const hb = new HitboxView()
  scene.add(hb.group)
  const tp = opts.train ? new TrainPanel(document.body, world) : null
  if (tp) tp.onHitboxes = on => (hb.on = on)
  if (tp) window.addEventListener('keydown', e => e.code === 'KeyT' && !e.repeat && tp.reset())

  const rig = new CameraRig(window.innerWidth / window.innerHeight)
  const km = new KeyboardMouse(renderer.domElement)
  km.onZoom = d => rig.zoom(d)
  km.yaw = world.fighters[0]?.facing ?? 0

  const lab = opts.lab === 'move' ? new MoveLab(world) : null
  const ghostMat = [new THREE.LineBasicMaterial({ color: 0xffe14d }), new THREE.LineBasicMaterial({ color: 0x4dd2ff })]
  const ghosts = ghostMat.map(m => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 200), 3))
    g.setDrawRange(0, 0)
    const line = new THREE.Line(g, m)
    line.frustumCulled = false
    scene.add(line)
    return line
  })

  hud.innerHTML =
    `<div style="position:fixed;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px #000a;pointer-events:none"></div>` +
    `<div id="hudtext" style="position:fixed;left:8px;top:6px;font:12px system-ui;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none"></div>`
  const hudText = document.getElementById('hudtext')!
  const playHud = new PlayHud(hud, lab || tp ? 300 : 0)
  // faint preview of the Shift path while Shift is ready
  const previewGeo = new THREE.BufferGeometry()
  previewGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 64), 3))
  previewGeo.setDrawRange(0, 0)
  const preview = new THREE.Line(previewGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }))
  preview.frustumCulled = false
  scene.add(preview)
  let previewTimer = 0
  // lost focus during play: tell the player (Sticky Keys can steal focus)
  window.addEventListener('blur', () => {
    if (!opts.capture && probe.frames > 0) playHud.showFocusToast(true)
  })
  renderer.domElement.addEventListener('click', () => playHud.showFocusToast(false))
  const labName = opts.lab === 'none' ? '' : ` · lab=${opts.lab}${opts.lab === 'fx' ? ' (effects come in Phase 4)' : ''}`
  const setHud = (): void => {
    hudText.textContent = `Brawlkai 3D · ${probe.backend} · ${tier}${labName}${km.locked || opts.capture ? '' : ' · click to play'}`
  }

  const prev: Prev[] = world.fighters.map(f => ({ x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing }))
  const savePrev = (): void => {
    for (let i = 0; i < world.fighters.length; i++) {
      const f = world.fighters[i]!
      const p = prev[i] ?? (prev[i] = { x: 0, y: 0, z: 0, facing: 0 })
      p.x = f.pos.x
      p.y = f.pos.y
      p.z = f.pos.z
      p.facing = f.facing
    }
  }
  const intents: Intent[] = world.fighters.map(() => NO_INPUT)
  const tickOnce = (player: Intent): void => {
    savePrev()
    for (let i = 0; i < intents.length; i++) intents[i] = opts.script ? opts.script(world.tick, i) : i === 0 ? player : tp && i === 1 ? tp.dummyIntent() : NO_INPUT
    step(world, intents)
    views.onEvents(world.events)
    lview.onEvents(world.events)
    cview.onEvents(world.events)
    for (const e of world.events) if (e.kind === 'hitfx' && (e.src === 0 || e.f === 0)) hitKick = Math.min(1, Math.max(hitKick, e.a / 14 + 0.25)) // camera kick on hits the player lands or takes
    for (const e of world.events) if (e.kind === 'impact' && e.a > 15000) holdT = 0.07 // short hit stop on big impacts
    hb.onEvents(world.events)
    tp?.tick(world.events)
    for (const e of world.events) {
      if (e.kind === 'shift_denied' && e.f === 0) playHud.denied(performance.now())
      if ((e.kind === 'blinkstep' || e.kind === 'rush' || e.kind === 'skyflight') && e.f === 0) playHud.shiftSound(e.kind)
    }
  }

  probe.tick = world.tick
  probe.hash = () => snapshotHash(world)
  probe.viewColor = (i = 0) => views.colorOf(i)
  probe.fighter = (i = 0) => {
    const f = world.fighters[i]!
    return { state: f.state, x: f.pos.x, y: f.pos.y, z: f.pos.z, speed: Math.sqrt(f.vel.x * f.vel.x + f.vel.z * f.vel.z), grounded: f.grounded }
  }
  let alpha = 1
  probe.boom = () => {
    impact(world, -41, 1.2, -20.7, 0, 0, 1, 30000, -1)
    explodeEnv(world, { x: -27, y: 0.5, z: -8, r: 6, dmg: 40, kb: 30, fire: 1 })
    const st = world.phys.structs.find(s => s.name === 'yard building')
    if (st) for (const i of [...st.chunks]) if (world.phys.chunks[i]!.y < 3.0) breakChunk(world, i, 0, 0, 0)
  }
  probe.advance = (n, intent) => {
    for (let k = 0; k < n; k++) tickOnce({ ...NO_INPUT, ...intent })
    alpha = 1
    probe.tick = world.tick
  }

  window.addEventListener('resize', () => {
    rig.camera.aspect = window.innerWidth / window.innerHeight
    rig.camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })

  const auto = opts.autoTier ? new AutoQuality() : null
  const applyTier = (t: Tier): void => {
    tier = t
    probe.quality = t
    remember(t)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[t].pixelRatio))
    renderer.shadowMap.enabled = TIERS[t].shadows
    sun.castShadow = TIERS[t].shadows
  }

  {
    // warm-up: draw one of every effect mesh once, so the first cast does not hitch
    const warm = new THREE.Group()
    for (const o of views.warmObjects()) warm.add(o)
    warm.position.set(0, -500, 0)
    scene.add(warm)
    // draw every fighter once even when off screen, so each hero's buffers are on the GPU
    const culled: THREE.Object3D[] = []
    scene.traverse(o => {
      if (o.frustumCulled) {
        o.frustumCulled = false
        culled.push(o)
      }
    })
    try {
      await renderer.compileAsync(scene, rig.camera)
      renderer.render(scene, rig.camera)
    } catch {
      /* warm-up is optional */
    }
    for (const o of culled) o.frustumCulled = true
    scene.remove(warm)
  }

  let acc = 0
  let holdT = 0
  let last = performance.now()
  let fps = 60
  let ghostTimer = 0
  const target = new THREE.Vector3()
  renderer.setAnimationLoop(() => {
    const now = performance.now()
    const frameMs = now - last
    const dt = Math.min(0.25, frameMs / 1000)
    last = now
    fps += (1000 / Math.max(1, frameMs) - fps) * 0.05

    if (lab?.state.resetPos) {
      lab.state.resetPos = false
      const f = world.fighters[0]!
      const s = world.level.spawns[0]!
      f.pos = { x: s.x, y: s.y, z: s.z }
      f.vel = { x: 0, y: 0, z: 0 }
      f.state = 'air'
      savePrev()
    }

    if (!opts.capture) {
      if (holdT > 0) holdT -= dt
      else acc += dt * (lab?.state.slowmo || tp?.slowmo ? 0.25 : 1)
      const player = km.sample()
      while (acc >= DT) {
        tickOnce(player)
        acc -= DT
      }
      alpha = acc / DT
      probe.tick = world.tick
    }

    views.update(world, prev, alpha, dt, rig.camera.quaternion)
    lview.update(world, dt)
    cview.update(world, dt)
    hb.update(world, dt)
    tp?.update()
    const me = world.fighters[0]
    if (me) {
      const p = prev[0]!
      target.set(p.x + (me.pos.x - p.x) * alpha, p.y + (me.pos.y - p.y) * alpha, p.z + (me.pos.z - p.z) * alpha)
      const prof = world.profiles[me.hero]!.base
      const speed = Math.sqrt(me.vel.x * me.vel.x + me.vel.z * me.vel.z)
      // wall walk: the camera frame turns with the wall; the aim yaw is then read in the wall frame (yaw 0 climbs)
      const onWall = me.state === 'wallrun'
      if (onWall !== wasWall) {
        if (onWall) {
          rig.addYawOffset(km.yaw)
          km.yaw = 0
        } else {
          const nyaw = Math.atan2(-wallFwd.x, -wallFwd.z)
          rig.addYawOffset(km.yaw - nyaw)
          km.yaw = nyaw
        }
        wasWall = onWall
      }
      let wall: { n: THREE.Vector3; u: THREE.Vector3 } | null = null
      if (onWall) {
        const [ux, uy, uz] = wallUp(me)
        wallN.set(me.wnx, me.wny, me.wnz)
        wallU.set(ux, uy, uz)
        wall = { n: wallN, u: wallU }
        target.x -= me.wnx * 0.35
        target.y += 0.9 - me.wny * 0.35
        target.z -= me.wnz * 0.35
        wallFwd.set(me.wfx, me.wfy, me.wfz)
        // forward in the world, for the exit yaw
        wallFwd.y = 0
        if (wallFwd.lengthSq() < 0.01) wallFwd.set(-me.wnx, 0, -me.wnz)
      }
      const yaw = opts.capture || opts.script ? (onWall ? 0 : me.facing) : km.yaw
      const pitch = opts.capture || opts.script ? -0.2 : km.pitch
      rig.update(target, yaw, pitch, speed, prof.run_speed, prof.sprint_speed, dt, arena.collidables, wall)
      if (hitKick > 0.01) {
        rig.camera.getWorldDirection(kickDir)
        rig.camera.position.addScaledVector(kickDir, -0.22 * hitKick) // push back along the view, then settle
        rig.camera.position.y += 0.05 * hitKick * Math.sin(now * 0.07)
        hitKick *= Math.pow(0.001, dt) // about 0.16 s to fade
      }
      if (cview.shake > 0.02) rig.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * cview.shake * 0.5, (Math.random() - 0.5) * cview.shake * 0.5, (Math.random() - 0.5) * cview.shake * 0.5))
    }

    if (me) {
      playHud.update(me, world.profiles[me.hero]!, now)
      playHud.updateCombat(world, me)
      previewTimer -= dt
      if (previewTimer <= 0) {
        previewTimer = 0.05
        const show = !opts.script && me.shiftCd === 0 && !SHIFT_STATES[me.state]
        preview.visible = show
        if (show) {
          const pts = shiftPreview(world, 0, opts.capture ? { ...NO_INPUT, yaw: quantYawOf(me.facing) } : km.sample())
          const attr = previewGeo.getAttribute('position') as THREE.BufferAttribute
          const n = Math.min(64, pts.length / 3)
          ;(attr.array as Float32Array).set(pts.slice(0, n * 3))
          attr.needsUpdate = true
          previewGeo.setDrawRange(0, n)
        }
      }
    }

    if (lab) {
      ghostTimer -= dt
      if (ghostTimer <= 0) {
        ghostTimer = 0.1
        lab.updateReadout(fps)
        for (const g of ghosts) g.visible = lab.state.ghosts
        if (lab.state.ghosts && me) {
          const arcs = ghostArcs(world, 0, km.sample())
          ;[arcs.single, arcs.double].forEach((pts, k) => {
            const g = ghosts[k]!.geometry
            const attr = g.getAttribute('position') as THREE.BufferAttribute
            const n = Math.min(200, pts.length / 3)
            ;(attr.array as Float32Array).set(pts.slice(0, n * 3))
            attr.needsUpdate = true
            g.setDrawRange(0, n)
          })
        }
      }
    }

    renderer.render(scene, rig.camera)
    probe.frames += 1
    probe.ready = true
    if (probe.frames % 30 === 1) setHud()
    const t = auto?.sample(frameMs)
    if (t && t !== tier) applyTier(t)
  })
}
