// The game loop: fixed 60 Hz sim steps from an accumulator, render between the
// last two ticks. The render side reads the world and its events and never
// writes the sim (the move lab edits tuning between ticks, as a dev tool).
import { film } from './fx/fighterfx'
import { ME } from '../me'
import { NetPlay } from '../net/play'
import type { Match } from '../net/room'
import * as THREE from 'three/webgpu'
import { MoveLab } from '../dev/move-lab'
import { ghostArcs, shiftPreview } from '../dev/ghost'
import { SHIFT_STATES } from '../sim/movement/flow'
import type { Cine } from './cine/cine'
import { filmed, Recorder } from './cine/record'
import { ReplayHud } from './cine/replay-hud'
import { Director } from './director'
import { EYE } from './fx/cards'
import { GameMaster, MasterBar } from './master'
import { ANNOUNCER, loadVoices } from '../audio/voice'
import { soundHint } from './ui/soundhint'
import { Beat } from './clock'
import { Dive } from './dive'
import { Glide } from './glide'
import { Steady } from './steady'
import { Keeper } from './vantage'
import { Entrance } from './entrance'
import { Pov } from './pov'
import { WatchHud, type MatchHud } from './watch-hud'
import { PlayHud } from './hud'
import { InputHub } from '../input/hub'
import { binds, nameOf } from '../input/binds'
import { inputSettings } from '../input/device'
import { aimPlay, aimSee, allSolid, fadeProps } from './see'
import { RuleFx } from './rulefx'
import { RuleBar } from './ui/rulebar'
import { FoeMarks } from './ui/foemark'
import { NameTags } from './ui/nametags'
import type { HeroId } from '../sim/movement/tuning'
import { Tutorial } from './tutorial'
import { heroLessons } from './lessons'
import { LockMark } from './ui/lockmark'
import { TouchUi } from './ui/touch-ui'
import { NO_INPUT, quantYaw as quantYawOf, type Intent } from '../sim/input'
import { DT, snapshotHash, step, type World, type WorldSetup } from '../sim/world'
import { buildArena, type ArenaView } from './arena'
import { Atmosphere } from './atmosphere'
import { Post } from './post'
import { buildWorldView } from './world'
import { ACT } from '../sim/fighter'
import { firstPerson, rememberFirstPerson, storedPowerCam, storedWallCam, wallYaw } from './wallcam'
import { PowerMoment } from './fx/awaken'
import { CameraRig } from './camera'
import { quantYaw } from '../sim/input'
import { sound } from '../audio/sound'
import { KeyCam } from './keycam'
import { LifePace } from './lifepace'
import { SlowMo } from './slowmo'
import { setForm } from '../sim/abilities/forms'
import { beginFinale, SCENE } from '../sim/combat/finale'
import { FinaleFx } from './finale/fx'
import { Stage, StageSheet } from './finale/stage'
import { Boom } from './world/arch-boom'
import { uFocus } from './fx/gpu'
import { terrainAt, raycast } from '../sim/physics/geom'
import { wallUp } from '../sim/movement/flow'
import { FighterViews, type Prev } from './fighters'
import { LivingView } from './living'
import { Phys } from './phys'
import { leavesOf, sightOf } from './sight'
import { ChunkView } from './chunks'
import { pencilAll } from './world/pencil'
import { impact } from '../sim/physics/impact'
import { hurtWorld } from '../sim/level/living'
import { breakChunk } from '../sim/physics/chunks'
import { explodeEnv } from '../sim/level/living'
import { HitboxView } from './debug'
import { TrainPanel } from './train'
import type { SimEvent } from '../sim/events'
import { AutoQuality, rememberAuto, TIERS, type Tier } from './quality'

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
  /** watch mode: only bots, film camera */
  watch?: boolean
  /** the tutorial: lessons with a sparring partner */
  tutorial?: boolean
  /** the course of this fighter instead of the basics */
  learn?: HeroId
  /** a match with friends (src/net) */
  net?: Match
  /** how this world was made: with it the fight can go on the replay shelf */
  setup?: WorldSetup
  /** a replay: the film crew. make: write a video file instead of playing it */
  cine?: { crew: Cine; make: boolean; name: string; size?: [number, number]; /** dev: the trailer turns the crank itself */ shoot?: (frame: (dt: number) => boolean, picture: HTMLCanvasElement) => Promise<void> }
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
  blow?: (x: number, y: number, z: number, r: number, dmg: number, elem?: number) => void
  /** dev: the scene of a super */
  scene?: (form?: number, x?: number, z?: number, far?: number) => void
  /** dev: three destruction events at the yard (frame-gap check) */
  boom?: () => void
  /** dev: the film camera */
  crew?: unknown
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
  const atmosphere = new Atmosphere(scene, world.level.mood ?? 'day', TIERS[tier])
  const sun = atmosphere.sun
  const world3d = world.level.mood ? buildWorldView({ world, atmosphere, tier }) : null
  let arena: ArenaView
  if (world3d) {
    scene.add(world3d.group)
    const terrain = world3d.ground.terrain
    arena = {
      group: world3d.group, edges: new THREE.Group(), terrainGeo: terrain.geometry, boxMat: new THREE.MeshStandardMaterial({ color: 0x9a8f82, roughness: 1, flatShading: true }),
      collidables: [terrain, ...world3d.solids.collidables], obbMeshes: world3d.solids.obbMeshes as THREE.Mesh[], onTerrain: () => {
        world3d.terrainChanged()
        Phys.current?.groundChanged()
      },
    }
  } else {
    arena = buildArena(world.level)
    scene.add(arena.group)
    if (opts.lab === 'terrain') arena.edges.visible = true
  }
  const views = new FighterViews(world)
  scene.add(views.group)
  // the weight of broken things: a physics engine in its own thread (films and pictures: in this one, frame by frame)
  const phys = new Phys()
  await phys.start(opts.capture || opts.cine?.make)
  const lview = new LivingView(world, arena)
  scene.add(lview.group)
  const cview = new ChunkView()
  const cd = new THREE.Vector3()
  // camera ray (sight.ts)
  const clear = sightOf(world), posts = sightOf(world, true)
  // the plants are kept in the units of the map
  const mk = world.level.k ?? 1, plants = (world3d?.ground.live.plants ?? []).map(p => Object.assign(Object.create(p) as typeof p, { x: p.x * mk, y: p.y * mk, z: p.z * mk, h: p.h * mk, s: p.s * mk }))
  const leaves = leavesOf(plants)
  /** for the film cameras: posts and leaves stand in the way too */
  const all = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => leaves(o, d, posts(o, d, max))
  /** the film camera sees large broken parts too */
  const open = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => phys.free(o, d, all(o, d, max))
  let wasWall = false
  const wallN = new THREE.Vector3()
  const wallU = new THREE.Vector3()
  const wallFwd = new THREE.Vector3(0, 0, -1)
  scene.add(cview.group)
  pencilAll(cview.group)
  const hb = new HitboxView()
  scene.add(hb.group)
  const tp = opts.train ? new TrainPanel(document.body, world) : null
  if (tp) tp.onHitboxes = on => (hb.on = on)
  if (tp) window.addEventListener('keydown', e => e.code === 'KeyB' && !binds.actOf('KeyB') && !e.repeat && tp.reset())

  const rig = new CameraRig(window.innerWidth / window.innerHeight)
  const lockMark = new LockMark(document.body)
  const foeMarks = opts.watch || opts.cine ? null : new FoeMarks(document.body)
  const nameTags = opts.net ? new NameTags(document.body) : null
  const ruleFx = new RuleFx(world)
  scene.add(ruleFx.group)
  const ruleBar = world.rule.kind === 'ko' || opts.cine ? null : new RuleBar(world, opts.watch ? -1 : ME.id)
  if (world.rule.kind === 'royale' || world.rule.kind === 'hill') document.body.classList.add('bk-hasmap')
  /** whom the camera follows when the player is out for good */
  let guest = -1
  const post = new Post(renderer, scene, rig.camera, tier)
  const moment = new PowerMoment()
  const look = new THREE.Vector3()
  // watch mode: the mouse stays free, so the input listens to a canvas that is not on the page
  const km = new InputHub(opts.watch ? document.createElement('canvas') : renderer.domElement)
  km.onZoom = d => rig.zoom(d)
  km.onView = () => {
    if (!opts.watch && !opts.cine && !playHud.paused) rememberFirstPerson(!firstPerson())
  }
  km.yaw = world.fighters[ME.id]?.facing ?? 0

  const tut = opts.tutorial ? new Tutorial(document.body, world, () => km.lock.id >= 0, opts.learn ? heroLessons(opts.learn) : undefined, opts.learn ?? '', (yaw, pitch) => {
    km.yaw = yaw
    km.pitch = pitch
  }) : null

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
    `<div id="hudtext" style="position:fixed;left:8px;top:6px;font:12px system-ui;color:#fff;text-shadow:0 1px 2px #000;pointer-events:none"></div>`
  const hudText = document.getElementById('hudtext')!
  const cine = opts.cine?.crew ?? null
  const director: Director | null = cine ?? (opts.watch ? new Director() : null)
  const recorder = !cine && !opts.capture && !opts.script && opts.setup && !lab && !opts.train && !opts.tutorial && filmed(opts.setup) ? new Recorder(opts.setup) : null
  if (director) probe.crew = director
  // the film camera looks through props: only the ground stops it
  const bare = { hf: world.geo.hf, obbs: [] as typeof world.geo.obbs }
  const hard = (o: THREE.Vector3, d: THREE.Vector3, max: number): number => {
    bare.hf = world.geo.hf
    const t = raycast(bare, o, d, max)
    return t < 0 ? max : t
  }
  if (world3d) {
    const skip = new Set<THREE.Object3D>([world3d.ground.terrain, world3d.group.children[2]!])
    fadeProps(world3d.group, skip)
    fadeProps(lview.group, skip)
    fadeProps(cview.group, skip, true)
  }
  const asEyes = new URLSearchParams(location.search).get('view') === 'eyes' // pictures (?capture)
  let wasShot = '', wasScene = false
  const pov = new Pov(rig, views), povAt = new THREE.Vector3()
  film.teams = director !== null
  const replayHud = cine ? new ReplayHud(document.body, cine, opts.cine!.make) : null
  const watchHud = director && !cine ? new WatchHud(document.body, world, director) : null
  if (director && !opts.cine?.make && !opts.capture) soundHint()
  if (watchHud) watchHud.replay = () => recorder?.recipe?.id
  // more than two fighters: teams
  const crowd = watchHud !== null && world.fighters.filter(f => f.clone === 0).length > 2
  const flowOf = (): number => watchHud?.flow ?? replayHud?.flow ?? 1
  const playHud: MatchHud = watchHud ?? replayHud ?? new PlayHud(hud, lab || tp ? 300 : 0)
  playHud.setCamera(rig.camera)
  const card = (): void => {
    const f = cine && entrance.active ? world.fighters[entrance.who] : undefined
    if (cine) cine.card = f ? { hero: f.hero, t: entrance.t, len: entrance.seconds, right: entrance.who === 1 } : null
  }
  if (!lab && !opts.capture && !opts.script) void loadVoices([...world.fighters.map(f => f.hero), 'you'])
  // the game master says what happens (a replay has its own, in the picture: cine/overlay.ts)
  const announced = (ANNOUNCER || director !== null) && !cine && !opts.capture && !opts.script && !lab && !opts.train && !opts.tutorial
  const masterBar = announced ? new MasterBar(document.body, new GameMaster(director ? -1 : ME.id), director !== null) : null
  // the film camera travels between two shots (glide.ts)
  const dive = new Dive()
  const glide = new Glide(), keeper = new Keeper(), glideA = new THREE.Vector3(), glideB = new THREE.Vector3(), headM = new THREE.Matrix4()
  let eyesOf = -1
  // every fighter shows himself before the fight. &intro=0: dev
  const entrance = new Entrance(world, views, !cine)
  /** the loading screen is still there: nothing begins */
  let curtain = false
  {
    const q = new URLSearchParams(location.search)
    const show = !opts.capture && !opts.script && !lab && !opts.train && !opts.tutorial && q.get('intro') !== '0'
    if (show && director) {
      const go = (): void => entrance.start(() => {
        if (cine) cine.card = null
      })
      // not behind the loading screen: when it fades, the first fighter comes on. The video maker shows no loading screen
      if (opts.cine?.make) go()
      else {
        curtain = true
        const wait = window.setInterval(() => {
          const box = document.getElementById('loading')
          if (box && !box.classList.contains('done')) return
          window.clearInterval(wait)
          window.setTimeout(() => {
            curtain = false
            go()
          }, 200)
        }, 50)
      }
    }
    else if (show && !opts.net && playHud instanceof PlayHud) playHud.onReady(then => entrance.start(then))
  }
  if (playHud instanceof PlayHud) playHud.victory.replay = () => recorder?.recipe?.id
  const touchUi = director ? null : new TouchUi(document.body, km)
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
    if (director) return
    hudText.textContent = `Brawlkai 3D · ${probe.backend} · ${tier}${labName}${km.locked || opts.capture ? '' : ' · click to play'}`
  }

  let holdT = 0
  let lastWallYaw = 0
  const slowmo = new SlowMo()
  // a super that lands is a scene of its own (render/finale)
  const stage = new Stage(), sheet = cine ? null : new StageSheet(document.body)
  FinaleFx.view = stage
  if (replayHud) replayHud.overlay.stage = stage
  // a match of the player: the enemy goes and comes back in slow motion, and the lens goes to him
  const life = new LifePace(), keyCam = new KeyCam()
  const keyOn = (): boolean => inputSettings.keyCam && !opts.net && !lab && !tp && !tut && !opts.capture && !opts.script
  const prev: Prev[] = world.fighters.map(f => ({ x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing }))
  const lifePace = (): number => (keyOn() && keyCam.who >= 0 ? life.pace(world, world.fighters[keyCam.who]) : 1)
  const savePrev = (): void => {
    for (let i = 0; i < world.fighters.length; i++) {
      const f = world.fighters[i]!
      const p = prev[i] ?? (prev[i] = { x: 0, y: 0, z: 0, facing: 0, ahead: 0 })
      p.x = f.pos.x
      p.y = f.pos.y
      p.z = f.pos.z
      p.facing = f.facing
      p.ahead = f.ahead
    }
  }
  /** Camera and screen feel from this tick's events. */
  const feel = (events: readonly SimEvent[]): void => {
    const my = director ? director.who : ME.id
    const me = world.fighters[my]
    if (!director) moment.onEvents(events, world)
    if (!director) slowmo.onEvents(events, world, ME.id)
    if (!director) life.onEvents(events, world)
    for (const e of events) {
      const mine = e.f === my || e.src === my
      const near = me ? Math.max(0, 1 - Math.hypot(e.x - me.pos.x, e.y - me.pos.y, e.z - me.pos.z) / 28) : 0
      if (e.kind === 'hitfx' && mine) {
        const a = Math.min(1, e.a / 14)
        const o = world.fighters[e.f]
        const s = world.fighters[e.src ?? -1]
        if (o && s) {
          cd.set(o.pos.x - s.pos.x, 0, o.pos.z - s.pos.z).normalize()
          rig.kick(cd.x * (0.1 + 0.32 * a), 0.02, cd.z * (0.1 + 0.32 * a))
        }
        rig.shake(0.26 + 0.42 * a)
        if (e.a > 6) rig.strike(1.5 + 4.5 * a, 0.35 + 1.1 * a)
        if (e.f === my) post.hurt.value = Math.min(1, post.hurt.value + 0.35 + 0.5 * a)
        else if (e.a > 9) post.punch.value = 0.45
      } else if (e.kind === 'hit' && e.f === my) post.hurt.value = Math.min(1, post.hurt.value + 0.3)
      else if (e.kind === 'land' && e.f === my) rig.land(e.a)
      else if ((e.kind === 'pad' || e.kind === 'sky') && e.f === my) rig.punch(9)
      else if (e.kind === 'pound' && near > 0) {
        const big = Math.min(1, Math.max(0, e.a - 3) / 3)
        rig.shake((0.55 + 0.4 * big) * near)
        if (big > 0.2) {
          rig.quake(0.5 * big * near)
          rig.strike((3 + 6 * big) * near, (0.8 + 1.6 * big) * near)
        }
      }
      else if (e.kind === 'demolish') {
        rig.shake(0.9 * near)
        rig.quake(0.45 * near)
        if (near > 0.3) post.punch.value = Math.max(post.punch.value, 0.5)
      } else if (e.kind === 'solid') {
        rig.shake(0.62 * near)
        if (near > 0.45) rig.strike(2.5 * near, 0.7 * near)
      } else if (e.kind === 'through') {
        rig.shake(0.85 * near)
        rig.quake(0.4 * near)
        if (near > 0.3) rig.strike(5 * near, 1.1 * near)
      } else if (e.kind === 'crack') rig.shake(0.3 * near)
      else if (e.kind === 'crater' || e.kind === 'collapse') rig.shake(0.7 * near)
      else if (e.kind === 'blast' || e.kind === 'clash') rig.shake(Math.min(0.7, 0.12 + e.a * 0.07) * near)
      else if (e.kind === 'splat' || e.kind === 'groundbounce') {
        rig.shake(0.62 * near)
        if (near > 0.4) rig.strike(2.5 * near, 0.8 * near)
      }
      else if (e.kind === 'guardbreak' && mine) rig.shake(0.5)
      else if (e.kind === 'breakout' && near > 0) rig.shake(0.6 * near)
      else if (e.kind === 'crit' && (mine || near > 0.5)) {
        rig.shake(1)
        rig.strike(10, 2)
        post.punch.value = Math.max(post.punch.value, 0.8)
      } else if (e.kind === 'crash' && near > 0.2) {
        rig.shake((e.a > 1 ? 1 : 0.7) * near)
        rig.quake((e.a > 1 ? 0.7 : 0.35) * near)
      }
      else if (e.kind === 'smash' && (mine || near > 0.5)) {
        rig.shake(0.9)
        rig.strike(8, 1.6)
        post.punch.value = Math.max(post.punch.value, 0.6)
      }
      else if (e.kind === 'throw' && (mine || near > 0.5)) {
        rig.shake(0.72)
        rig.strike(6, 1.2)
      }
      else if (e.kind === 'dragon') {
        if (e.a === 0 && e.f === my) rig.punch(14)
        rig.shake((e.a === 2 || e.a === 4 ? 1.2 : e.a === 1 ? 0.35 : 0.45) * near)
        if ((e.a === 2 || e.a === 4) && near > 0.4) post.punch.value = Math.max(post.punch.value, 0.5)
      } else if (e.kind === 'warded' && e.a === 4 && mine) {
        rig.shake(0.4)
        post.punch.value = 0.6
        holdT = 0.06
      }
      else if (e.kind === 'gather' && e.f === my && !director) {
        // in the sky: look down at the enemy
        km.yaw = world.fighters[my]!.facing
        km.pitch = -0.5
      }
      else if (e.kind === 'respawn' && mine) rig.punch(14)
      else if (e.kind === 'ko') {
        rig.shake(0.9 * near)
        if (mine) {
          post.punch.value = 1
        }
      } else if (e.kind === 'follow' && (mine || e.src === my)) {
        rig.punch(e.a === 0 ? 12 : 5)
        rig.shake(0.25)
      } else if (e.f === my && (e.kind === 'firedash' || e.kind === 'rush' || e.kind === 'blinkstep' || e.kind === 'leap')) rig.punch(9)
      else if (e.kind === 'lunge' && e.f === my) rig.punch(5)
      else if (e.kind === 'boost' && e.f === my) rig.punch(8)
      else if (e.kind === 'impact' && e.a > 15000) holdT = 0.07 // short hit stop on big impacts
    }
  }
  const intents: Intent[] = world.fighters.map(() => NO_INPUT)
  const tickOnce = (player: Intent, all?: Intent[]): void => {
    savePrev()
    if (all) all.forEach((q, i) => (intents[i] = q))
    else for (let i = 0; i < intents.length; i++) intents[i] = opts.script ? opts.script(world.tick, i) : i === 0 ? (tut ? tut.player(player) : player) : tp && i === 1 ? tp.dummyIntent() : tut && i === 1 ? tut.partner() : NO_INPUT
    step(world, intents)
    // from one place to another within a scene: nobody sees a way between them
    world.fighters.forEach((f, i) => {
      const p = prev[i]
      if (p && f.holdM === SCENE && Math.abs(f.pos.x - p.x) + Math.abs(f.pos.y - p.y) + Math.abs(f.pos.z - p.z) > 11) Object.assign(p, { x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing })
    })
    recorder?.tick(world, intents[0]!)
    if (cine && cine.skip > 0) {
      // nobody sees these ticks: only what stays (holes, walls, ice) is kept
      world3d?.onEvents(world.events, world)
      lview.onEvents(world.events)
      cview.onEvents(world.events)
      return
    }
    views.onEvents(world.events)
    world3d?.onEvents(world.events, world)
    lview.onEvents(world.events)
    cview.onEvents(world.events)
    if (director) director.onEvents(world.events, world)
    keeper.onEvents(world.events)
    if (!director || director.pov) feel(world.events)
    hb.onEvents(world.events)
    tp?.tick(world.events)
    tut?.tick(world.events)
    playHud.onEvents(world.events, world)
    km.onEvents(world.events, world)
    if (!document.body.classList.contains('bk-menu')) masterBar?.master.onEvents(world.events, world)
  }

  const net = opts.net ? new NetPlay(opts.net, world, all => tickOnce(NO_INPUT, all)) : null
  if (net && playHud instanceof PlayHud) playHud.friends(net)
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
  // dev: the scene of a super now, in this form (pictures and film)
  probe.scene = (form = 2, x = 0, z = 12, far = 0) => {
    const f = world.fighters[0]!, t = world.fighters[1]!
    Object.assign(t.pos, { x, y: floorAt(x, z) + 0.02, z })
    Object.assign(f.pos, { x: x + 0.8, y: floorAt(x, z) + 0.02, z: z + 1.6 })
    if (form > 0) setForm(f, form)
    t.hp = t.maxHp
    if (far > 0) {
      // only ready for it: press R
      f.pos.z = z + far
      f.facing = f.aimYaw = km.yaw = 0
      f.mana = 100
      f.ch[2] = 1
      f.cd[2] = 0
      return
    }
    beginFinale(world, f, t, 200)
  }
  // dev: a blow against the buildings at a point, for pictures of the destruction (?capture)
  probe.blow = (x, y, z, r, dmg, elem = 0) => void hurtWorld(world, x, y, z, r, dmg, elem)
  probe.advance = (n, intent) => {
    for (let k = 0; k < n; k++) tickOnce({ ...NO_INPUT, ...intent })
    alpha = 1
    probe.tick = world.tick
  }

  window.addEventListener('resize', () => {
    if (opts.cine?.make) return
    rig.camera.aspect = window.innerWidth / window.innerHeight
    rig.camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })

  const auto = opts.autoTier && !opts.capture ? new AutoQuality(tier) : null
  const applyTier = (t: Tier, scale = 1): void => {
    const same = t === tier
    tier = t
    probe.quality = t
    rememberAuto(t)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, TIERS[t].pixelRatio) * scale)
    if (same) return
    renderer.shadowMap.enabled = TIERS[t].shadows
    sun.castShadow = TIERS[t].shadows
    post.setTier(t)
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
      post.render(0)
    } catch {
      /* warm-up is optional */
    }
    for (const o of culled) o.frustumCulled = true
    scene.remove(warm)
  }

  /** drawn feet position of a fighter, between two ticks */
  const drawnAt = (i: number, out: THREE.Vector3): THREE.Vector3 => {
    const f = world.fighters[i]!, p = prev[i] ?? f.pos
    return out.set(p.x + (f.pos.x - p.x) * alpha, p.y + (f.pos.y - p.y) * alpha, p.z + (f.pos.z - p.z) * alpha)
  }
  const floorAt = (x: number, z: number): number => terrainAt(world.geo.hf, x, z)?.h ?? -60
  // a fighter who is thrown to another island shouts, and his voice flies with him (char/panic.ts)
  const cryPos = new THREE.Vector3()
  views.onCry = (i, line) => sound.cry(i, line, drawnAt(i, cryPos), views.headless === i)
  let acc = 0
  let viewTick = 0
  let last = performance.now()
  let fps = 60
  let ghostTimer = 0
  const beat = new Beat(), steady = new Steady(), subject = new THREE.Vector3()
  const target = new THREE.Vector3()
  const loop = (now: number): void => {
    const frameMs = now - last
    const dt = beat.next(frameMs)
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

    km.poll(dt, playHud.paused, world)
    let skipped = 0
    if (cine && !playHud.paused && !curtain) {
      card()
      cine.pace(world.tick, dt)
      skipped = cine.skip
      for (let k = cine.skip; k > 0; k--) tickOnce(NO_INPUT)
      if (skipped > 0) {
        savePrev()
        acc = 0
      }
      cine.skip = 0
    }
    if (net) {
      // the fight never waits here: a menu only takes the hands off the keys
      const busy = playHud.paused || document.body.classList.contains('bk-menu')
      const f0 = world.fighters[ME.id]!, onWall = f0.state === 'wallrun' && storedWallCam() !== 'roll'
      const own = busy ? { ...NO_INPUT, yaw: quantYaw(km.yaw) } : km.sample()
      lastWallYaw = onWall ? wallYaw(f0, km.yaw, km.pitch, lastWallYaw) : 0
      alpha = net.frame(dt, () => (onWall ? { ...own, yaw: quantYaw(lastWallYaw) } : own), () => km.used())
      probe.tick = world.tick
    } else if (!opts.capture && !playHud.paused && !entrance.active && !curtain) {
      if (holdT > 0) holdT -= dt
      else acc += dt * (lab?.state.slowmo || tp?.slowmo ? 0.25 : stage.on ? stage.pace * flowOf() : director ? director.time * flowOf() : Math.min(slowmo.update(dt), lifePace()))
      const player = km.sample()
      const rollCam = storedWallCam() === 'roll'
      let ticked = false
      while (acc >= DT) {
        // steady camera on a wall: the sim gets the aim in the wall frame, only for the ticks on the wall
        const f0 = world.fighters[0]
        if (f0?.state === 'wallrun' && !rollCam) {
          lastWallYaw = wallYaw(f0, km.yaw, km.pitch, lastWallYaw)
          tickOnce({ ...player, yaw: quantYaw(lastWallYaw) })
        } else {
          lastWallYaw = 0
          tickOnce(player)
        }
        acc -= DT
        ticked = true
      }
      if (ticked) km.used()
      alpha = acc / DT
      probe.tick = world.tick
    }

    // capture: animation time follows the sim ticks, so a frame strip shows the real poses
    const fxdt = opts.capture ? (world.tick - viewTick) * DT : dt
    viewTick = world.tick
    // a transformation near the player: dark moment, shake, and the picture (not the sim) runs slower for some frames
    if (!director) moment.update(world, alpha, fxdt)
    const vdt = entrance.active || net ? dt : fxdt * (stage.on ? (opts.capture ? 1 : stage.pace * flowOf()) : moment.slow) * (stage.on ? 1 : director ? director.time * flowOf() : opts.capture ? 1 : Math.min(slowmo.pace, lifePace()))
    if (net) slowmo.began = slowmo.deep = 0
    if (!director && slowmo.began > 0) {
      // the world holds its breath: the music steps back, the lens moves in
      if (slowmo.began > 0.3) sound.room(slowmo.began, 0.3)
      slowmo.began = 0
    }
    if (!director && slowmo.deep > 0.05) rig.slow = slowmo.deep
    else rig.slow = 0
    post.dim.value = stage.on ? 0 : moment.dim
    post.dimTint.value.setRGB(moment.tint[0], moment.tint[1], moment.tint[2])
    if (moment.shake > 0) rig.shake(moment.shake)
    if (moment.burst > 0) rig.punch(moment.burst * 4 + 6)
    if (director) uFocus.value = Math.max(0, rig.camera.position.distanceTo(director.focus) - 0.8)
    views.update(world, prev, alpha, vdt, rig.camera.quaternion, rig.camera.position)
    lview.update(world, vdt, rig.camera.quaternion)
    if (!playHud.paused) {
      masterBar?.update(dt)
      replayHud?.overlay.master.update(dt)
    }
    post.punch.value = Math.max(post.punch.value, views.punch * (director ? 0.22 : 0.3))
    // explosions shake the hand that holds the camera
    if (views.blow.k > 0.03) {
      const b = views.blow
      if (director) {
        director.bump(b.k, b.x, b.y, b.z)
        if (b.k > 0.6) director.quake(b.k * 0.7, b.x, b.y, b.z)
      } else {
        const near = Math.max(0, 1 - rig.camera.position.distanceTo(cd.set(b.x, b.y, b.z)) / 48)
        rig.shake(b.k * near)
        if (b.k > 0.45) rig.quake(b.k * 0.55 * near)
      }
      b.k = 0
    }
    // a falling building reaches the ground: that is when it shakes and sounds
    const boom = Boom.current, bk = world.level.k ?? 1
    if (boom && boom.thud > 0.04) {
      const q = { x: boom.thudAt.x * bk, y: boom.thudAt.y * bk, z: boom.thudAt.z * bk }
      if (director) director.bump(boom.thud * 0.8, q.x, q.y, q.z)
      else rig.shake(boom.thud * 0.5 * Math.max(0, 1 - rig.camera.position.distanceTo(cd.set(q.x, q.y, q.z)) / 45))
      sound.mass(q.x, q.y, q.z, boom.thud)
      boom.thud = 0
    }
    if (boom && boom.slam.k > 0) {
      // the house is down: everybody near feels it
      const q = { x: boom.slam.x * bk, y: boom.slam.y * bk, z: boom.slam.z * bk, k: boom.slam.k }
      const near = Math.max(0, 1 - rig.camera.position.distanceTo(cd.set(q.x, q.y, q.z)) / 60)
      if (director) director.quake(q.k, q.x, q.y, q.z)
      else {
        rig.quake((0.35 + 0.65 * q.k) * Math.min(1, near * 1.5))
        rig.shake(0.75 * q.k * near)
        rig.strike(5 * q.k * near, 2.4 * q.k * near)
      }
      views.shockwave(world, q.x, q.y, q.z, q.k)
      sound.collapse(q.x, q.y, q.z, q.k)
      boom.slam.k = 0
    }
    phys.frame(world, vdt)
    cview.update(world, dt)
    hb.update(world, dt)
    tp?.update()
    const me = world.fighters[ME.id]
    // health and glow over the fighters: not in an entrance, not when the viewer hides everything
    film.hide = entrance.active || (watchHud?.plain ?? false) || (cine?.bare ?? false) || stage.on
    if (entrance.active) {
      // nobody's eyes: a replay may have begun behind the eyes of the first fighter, and then he had no head here
      pov.stop()
      dive.stop()
      views.headless = eyesOf = -1
      EYE.on = false
      if (!playHud.paused || !director) entrance.update(dt, rig.camera, clear, floorAt)
      card()
      target.copy(entrance.at)
      if (director) {
        director.focus.copy(entrance.at).setY(entrance.at.y + 1.1)
        for (const q of director.feet) q.copy(entrance.at)
      }
    } else if (director) {
      director.shakeK = inputSettings.shake * 0.45 // a film: calmer than in the hands of a player
      const cdt = opts.capture ? fxdt : dt
      director.update(world, drawnAt, cdt, rig.camera, open, floorAt, hard)
      // thrown to another island, or far: a cut into his eyes (dive.ts)
      const into = dive.step(director, world)
      if (into === 'ready') {
        pov.stop()
        dive.again(rig.camera)
        views.headless = eyesOf = director.who
      } else if (director.pov) {
        pov.update(director.eyes ? 'eyes' : 'play', world, director.who, drawnAt(director.who, povAt), cdt, clear, drawnAt, floorAt, 0)
        director.adopt(rig.camera)
        eyesOf = director.eyes ? director.who : -1
      } else pov.stop()
      if (into !== 'none') {
        glide.reset()
        steady.reset()
        keeper.reset()
        if (into === 'out') {
          if (!director.eyes) eyesOf = -1
          views.heads()
        }
      }
      // the lens travels from picture to picture. Black screen or another place: a cut that nobody sees
      if (cine ? cine.fade > 0.96 : false) glide.reset()
      if (!opts.capture && director.mode !== 'free' && into !== 'ready' && into !== 'in') {
        const n = world.fighters.filter(q => q.clone === 0).length
        const a = drawnAt(director.shot.a, glideA), b = drawnAt(Math.min(n - 1, Math.max(0, director.shot.b)), glideB)
        if (n === 2) drawnAt(0, a).add(drawnAt(1, b)).multiplyScalar(0.5)
        // the keeper: no picture without a fighter. Only where the camera is ours, not in the one that the viewer chose
        const mine = director.pov && director.eyes ? director.who : -1, ours = cine !== null || director.mode === 'director'
        if (cine && cine.fade > 0.96) keeper.reset()
        const shot = `${director.cuts} ${director.pov ? (director.eyes ? 'e' : 'p') + director.who : ''}`
        if (!ours) keeper.reset()
        keeper.patience = director.patient ? 1e9 : 0.3
        // the crew cuts, it does not travel through houses
        if (ours && (director.snap || shot !== wasShot)) glide.reset()
        wasShot = shot
        steady.calm = director.patient
        const kept = ours && !director.held ? keeper.before(world, drawnAt, director.shot.a, director.shot.b, mine, shot, dt, rig.camera, clear, floorAt) : shot
        glide.apply(rig.camera, a, kept, dt, hard, floorAt, keeper.snap)
        if (director.held) keeper.reset()
        else if (ours) keeper.after(world, drawnAt, director.shot.a, director.shot.b, keeper.age < 0 ? mine : -1, keeper.age < 0 && !director.pov ? director.sight(world) : null, dt, rig.camera, clear, mine < 0 || glide.moving || keeper.age >= 0)
        // the last stage: no jump of a shot reaches the screen
        if (glide.cut) steady.reset()
        const sight = ours && keeper.age < 0 && !director.pov ? director.sight(world) : null
        if (sight) subject.copy(sight)
        else if (keeper.age < 0 && director.middle(subject)) {
          // the calm picture belongs to both
        }
        else drawnAt(Math.max(0, Math.min(world.fighters.length - 1, ours && keeper.age >= 0 ? keeper.who : director.shot.a === mine ? director.shot.b : director.shot.a)), subject).y += 1
        steady.apply(rig.camera, subject, mine >= 0 && keeper.age < 0 && !glide.moving, dt, floorAt, director.feels())
        EYE.x = rig.camera.position.x
        EYE.y = rig.camera.position.y
        EYE.z = rig.camera.position.z
        // his head is there until the lens is in it
        if (eyesOf >= 0) {
          const inside = views.headOf(eyesOf, headM) && glideB.setFromMatrixPosition(headM).distanceTo(rig.camera.position) < 0.85
          views.headless = inside ? eyesOf : -1
          EYE.on = inside
          rig.camera.near = inside ? 0.14 : 0.08
          rig.camera.updateProjectionMatrix()
          if (!inside && !director.eyes) eyesOf = -1
        }
      }
      dive.keep(rig.camera)
      target.copy(director.focus)
    } else if (me) {
      // out for good: he sees the fight through the eyes of the one who still stands
      const out = me.act === ACT.DEAD && me.respawnT > 1e8 && me.actT > 150 && world.winner < 0
      if (!out) guest = -1
      else if (guest < 0 || world.fighters[guest]!.act === ACT.DEAD) guest = (world.fighters.find(f => f.id === me.lastHitBy && f.act !== ACT.DEAD && f.clone === 0) ?? world.fighters.find(f => f.act !== ACT.DEAD && f.clone === 0))?.id ?? -1
      const who = guest >= 0 ? world.fighters[guest]! : me
      const p = prev[who.id] ?? who.pos
      target.set(p.x + (who.pos.x - p.x) * alpha, p.y + (who.pos.y - p.y) * alpha, p.z + (who.pos.z - p.z) * alpha)
      const prof = world.profiles[me.hero]!.base
      const speed = Math.sqrt(me.vel.x * me.vel.x + me.vel.z * me.vel.z)
      // wall walk: the camera frame turns with the wall; the aim yaw is then read in the wall frame (yaw 0 climbs)
      // (only with the ROLL setting: the normal camera stays upright, see wallcam.ts)
      const onWall = me.state === 'wallrun' && storedWallCam() === 'roll'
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
      // ?camyaw=1.57 (capture only): look at the fighter from the side, for motion strips
      const camOff = opts.capture ? Number(new URLSearchParams(location.search).get('camyaw') ?? 0) : 0
      const yaw = opts.capture || opts.script ? (onWall ? 0 : me.facing + camOff) : km.yaw
      const pitch = opts.capture || opts.script ? -0.2 : km.pitch
      if (moment.begins) moment.side = storedPowerCam() && !onWall ? rig.cineSide(target, yaw, moment.around(world, clear)) : 0
      rig.feel = inputSettings.shake
      // through his eyes. A wall that turns the picture and his own knock-out are seen from behind
      const eyes = (opts.capture ? asEyes : firstPerson()) && !onWall && me.act !== ACT.DEAD
      rig.cine(moment.side === 0 || eyes ? 0 : moment.cam, moment.side, views.sizeOf(ME.id))
      rig.update(target, yaw, pitch, speed, prof.run_speed, prof.sprint_speed, dt, clear, wall, me.vel.x * Math.cos(yaw) - me.vel.z * Math.sin(yaw))
      if (eyes) {
        povAt.copy(target)
        pov.first(world, ME.id, povAt, yaw, dt, clear, floorAt)
      } else pov.stop()
      const was = keyCam.who
      if (keyCam.update(world, life, keyOn() && !playHud.paused, drawnAt, dt, rig.camera, i => views.sizeOf(i), clear, floorAt)) {
        // the lens is not in his head now
        if (eyes) pov.stop()
        if (was < 0) sound.room(1.6, 0.35)
      }
      if (cview.shake > 0.05) rig.shake(cview.shake * dt * 4)
    }

    // the scene of a super: this camera goes before all others
    const scene = !entrance.active && !curtain && stage.update(world, director ? -1 : ME.id, drawnAt, alpha, opts.capture ? fxdt : dt, rig.camera, clear, all, inputSettings.shake)
    if (scene) {
      pov.stop()
      EYE.on = false
      if (views.headless >= 0) {
        views.headless = eyesOf = -1
        views.heads()
      }
      drawnAt(stage.who, target)
      for (const q of stage.due) sound.scene(q[1], q[2], world, stage.who)
      uFocus.value = 0
    } else if (wasScene) {
      rig.camera.near = 0.08
      glide.reset()
      steady.reset()
      keeper.reset()
      wasShot = ''
      // from the end of the scene he looks at the one he has hit
      if (!director && me && me.act !== ACT.DEAD) km.yaw = me.facing
    }
    wasScene = scene
    post.ink01.value = stage.ink
    post.inkSeed.value = Math.floor(now / 70) % 97 * 0.173
    if (scene) {
      post.inkAt.value.set(stage.mid.x, 1 - stage.mid.y)
      post.inkFar.value = stage.far
      post.inkTint.value.setHex(stage.film.tint)
    }
    sheet?.draw(stage, !director && stage.who === ME.id ? `${nameOf('SPACE')}: FASTER` : '')

    for (let i = 0; i < world.fighters.length; i++) if (views.fearOf(i)) sound.cryAt(i, drawnAt(i, cryPos), views.headless === i)

    if (me) {
      playHud.update(me, world.profiles[me.hero]!, now)
      playHud.updateCombat(world, me)
      touchUi?.update(me)
      previewTimer -= dt
      if (previewTimer <= 0) {
        previewTimer = 0.05
        const show = lab !== null && !opts.script && me.shiftCd === 0 && !SHIFT_STATES[me.state]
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

    if (!director) lockMark.update(world, km.lock, prev, alpha, rig.camera, playHud.paused || stage.on)
    foeMarks?.update(world, ME.id, km.lock.hard ? km.lock.id : -1, drawnAt, rig.camera, playHud.paused || entrance.active || curtain || stage.on || keyCam.who >= 0 || world.winner >= 0 || !inputSettings.foeMark, dt)
    nameTags?.update(world, drawnAt, rig.camera, world.winner >= 0 || stage.on)
    playHud.menuCamera(rig.camera, now)
    ruleFx.update(world, floorAt, opts.watch ? 0 : (me?.team ?? 0), rig.camera.position, dt)
    ruleBar?.update(entrance.active || world.winner >= 0, dt)
    // dev: a fixed camera for screenshots, window.__cam = [x, y, z, lookX, lookY, lookZ]
    const fixed = opts.capture ? (window as unknown as { __cam?: number[] }).__cam : undefined
    if (fixed) {
      rig.camera.position.set(fixed[0]!, fixed[1]!, fixed[2]!)
      rig.camera.lookAt(fixed[3]!, fixed[4]!, fixed[5]!)
    }
    cine?.finish?.(rig.camera)
    rig.camera.getWorldDirection(look)
    look.y = 0
    atmosphere.follow(target, look.normalize())
    world3d?.update({ dt: vdt + Math.min(4, skipped / 60), time: now / 1000, camera: rig.camera, player: target, world })
    keeper.pass(dt)
    if (director) aimSee(rig.camera.position, world, director.shot.a, director.shot.b, director.feet, clear, p => keeper.crash(p), director.mode === 'free' || (director.eyes && keeper.age < 0) ? 0 : 1, dt)
    else aimPlay(rig.camera, world, ME.id, km.lock.id, drawnAt, p => keeper.crash(p), dt)
    if (stage.on) allSolid()
    post.render(dt)
    if (opts.capture) {
      const r = renderer.info.render as unknown as { drawCalls: number; triangles: number }
      ;(probe as { cost?: number[] }).cost = [r.drawCalls, r.triangles]
      renderer.info.autoReset = false
      renderer.info.reset()
    }
    probe.frames += 1
    probe.ready = true
    if (probe.frames % 30 === 1) setHud()
    const t = auto?.sample(frameMs)
    if (t) applyTier(t.tier, t.scale)
  }
  if (opts.cine?.make) {
    const [w, h] = opts.cine.size ?? [1920, 1080]
    // the picture of the file, whatever the size of the window
    rig.camera.aspect = w / h
    rig.camera.updateProjectionMatrix()
    renderer.setPixelRatio(1)
    renderer.setSize(w, h, false)
    renderer.domElement.style.cssText += ';width:100vw;height:100vh;object-fit:contain'
    let now = performance.now()
    last = now
    const frame = (dt: number): boolean => {
      now += dt * 1000
      // three.js moves the skins once per frame of its own loop. Nobody turns that loop here, so the bodies stayed behind the camera
      ;(renderer as unknown as { _nodes?: { nodeFrame: { update(): void } } })._nodes?.nodeFrame.update()
      loop(now)
      return !cine!.done
    }
    // dev (&hand): a test turns the crank itself
    if (new URLSearchParams(location.search).has('hand')) Object.assign(probe, { film: frame, crew: cine, keeper, ready: true })
    else if (opts.cine.shoot) void opts.cine.shoot(frame, renderer.domElement)
    else void replayHud!.make(frame, renderer.domElement, opts.cine.name, opts.cine.size)
  } else renderer.setAnimationLoop(() => loop(performance.now()))
}
