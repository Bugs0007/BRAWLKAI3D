// ?lab=anim: animation lab. Every state and every clip: play, loop, scrub,
// 0.25x slow motion, hero switch, force a state. Every control works with the mouse.
//   ?lab=anim&hero=sasuke
//   ?lab=anim&sheet=<state|clip>[&view=side][&kind=beam]   a contact sheet: 8 frames in a row
// Probe: __brawlkai.anim = { sheetReady, states, clips }
import * as THREE from 'three/webgpu'
import { HERO_IDS, heroDef } from '../data/heroes'
import { applyPose, CLIP_NAMES, loadClips, Pose, sample, type ClipName, type Clips } from '../render/char/anim'
import { Animator } from '../render/char/animator'
import { buildHero, type Character } from '../render/char/heroes'
import { ANIM_STATES, type AnimState } from '../render/char/machine'
import { DEFS } from '../render/char/poses'
import { synthIn } from '../render/char/synth'

type Probe = { ready: boolean; backend: string; frames: number; error?: string; anim?: unknown }

const CSS = `
#alab{position:fixed;left:0;right:0;bottom:0;max-height:46vh;overflow:auto;background:rgba(16,19,24,.92);color:#d7dde6;font:12px system-ui;padding:8px 12px;z-index:5}
#alab .row{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:3px 0}
#alab b{color:#9aa4b2;min-width:78px}
#alab button{background:#2a3340;color:#e6edf3;border:1px solid #3b4656;border-radius:4px;padding:3px 7px;cursor:pointer;font:12px system-ui}
#alab button.on{background:#2f81f7;border-color:#2f81f7}
#alab input[type=range]{width:240px}
`
const GROUPS: [string, (s: AnimState) => boolean][] = [
  ['LOCOMOTION', s => ['idle', 'walk', 'run', 'sprint', 'flowsprint'].includes(s)],
  ['CROUCH, SLIDE', s => s.startsWith('crouch') || s.startsWith('slide')],
  ['AIR', s => ['jump', 'jump2', 'fall', 'airdash'].includes(s) || s.startsWith('land') || s.startsWith('pound')],
  ['WALL', s => s.startsWith('wall') || s === 'ledge'],
  ['FLIGHT', s => s === 'hover' || s.startsWith('fly')],
  ['SHIFT', s => ['firedash', 'icesurf', 'earthride', 'airball', 'rush', 'blinkstep'].includes(s)],
  ['COMBAT', s => s.startsWith('light') || ['charge', 'release', 'guard_in', 'guard', 'guard_break', 'stagger', 'knock_fly', 'knocked_down', 'getup', 'ko', 'respawn', 'victory'].includes(s)],
  ['ABILITY', s => s.startsWith('cast')],
]
const KINDS = ['projectile', 'beam', 'blast', 'dash', 'blink', 'buff', 'summon', 'transform', 'stretch', 'object', 'flurry', 'strikes']

export async function startAnimLab(probe: Probe, forceWebGL: boolean): Promise<void> {
  const params = new URLSearchParams(location.search)
  const sheet = params.get('sheet')
  const host = document.getElementById('app')!
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL, preserveDrawingBuffer: true } as never)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.shadowMap.enabled = !sheet
  host.appendChild(renderer.domElement)
  await renderer.init()
  probe.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2'
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xb9bcc4)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6))
  const sun = new THREE.DirectionalLight(0xffffff, 2.2)
  sun.position.set(-2, 4, -3)
  scene.add(sun)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), new THREE.MeshStandardMaterial({ color: 0xa9adb6, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  scene.add(floor)
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 80)
  const clips: Clips = await loadClips()

  let hero = HERO_IDS.includes(params.get('hero') ?? '') ? params.get('hero')! : 'ember'
  let kind = params.get('kind') ?? 'projectile'
  let state: AnimState | null = 'idle'
  let clip: ClipName | null = null
  let t = 0
  let playing = true
  let slow = false
  let slope = false
  let yaw = Math.PI
  let speed = Number(params.get('speed') ?? 0)
  let ch!: Character
  let an!: Animator
  const rawPose = new Pose()
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x8a8f99 }))
  ramp.rotation.x = Math.atan(0.35)
  ramp.position.set(0, 0.35, 0)
  ramp.visible = false
  scene.add(ramp)
  const groundAt = (_x: number, z: number): number => (slope ? Math.max(0, -z * 0.35 + 0.0) : 0)
  const rebuild = (): void => {
    if (ch) scene.remove(ch.root)
    ch = buildHero(hero)
    scene.add(ch.root)
    an = new Animator(ch)
    an.groundAt = groundAt
  }
  const reset = (): void => {
    t = 0
    rebuild()
  }
  rebuild()
  const frame = (): void => {
    camera.position.set(0, 1.05, 4.6)
    camera.lookAt(0, -0.1, 0)
  }
  frame()

  /** Run one animator to time tt on a fresh character: same code path as the game. */
  const runTo = (a: Animator, s: AnimState, tt: number): void => {
    a.setForce(s)
    const n = Math.max(1, Math.round(tt * 60))
    for (let k = 0; k <= n; k++) {
      const i = synthIn(s, k / 60, { kind, speeds: a.machine.speeds, speed: speed || undefined })
      a.step(i, clips, 1 / 60, { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 })
    }
  }

  const stateLen = (s: AnimState): number => {
    const d = DEFS[s]
    return d.dur ?? (d.clip && clips[d.clip] ? Math.min(2.4, clips[d.clip].frames.length / clips[d.clip].fps) : 1.2)
  }

  if (sheet) {
    // contact sheet: 8 characters, each at a later time, side by side
    const isState = (ANIM_STATES as readonly string[]).includes(sheet)
    const N = 8
    const group = new THREE.Group()
    scene.add(group)
    scene.remove(ch.root)
    const lenOv = Number(params.get('len') ?? 0)
    const t0 = Number(params.get('t0') ?? 0)
    const len = lenOv > 0 ? lenOv : isState ? stateLen(sheet as AnimState) : clips[sheet as ClipName].frames.length / clips[sheet as ClipName].fps
    const side = params.get('view') === 'side'
    for (let k = 0; k < N; k++) {
      const c = buildHero(hero)
      const a = new Animator(c)
      a.groundAt = () => 0
      const tt = t0 + (k / (N - 1)) * len * 0.98
      if (isState) runTo(a, sheet as AnimState, tt)
      else {
        const cl = clips[sheet as ClipName]
        sample(cl, tt, rawPose)
        applyPose(c.rig, rawPose)
      }
      c.root.position.set((k - (N - 1) / 2) * 1.45, 0, 0)
      c.root.rotation.y = side ? Math.PI / 2 : Math.PI
      group.add(c.root)
      c.root.updateMatrixWorld(true)
    }
    camera.fov = 22
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    camera.position.set(0, 1.0, 9.2)
    camera.lookAt(0, 0.9, 0)
    probe.anim = { sheetReady: true, sheet, len }
    renderer.setAnimationLoop(() => {
      renderer.render(scene, camera)
      probe.frames += 1
      probe.ready = true
    })
    return
  }

  // panel
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)
  const panel = document.createElement('div')
  panel.id = 'alab'
  document.body.appendChild(panel)
  const btns: [string, HTMLButtonElement][] = []
  const row = (label: string): HTMLDivElement => {
    const r = document.createElement('div')
    r.className = 'row'
    r.innerHTML = `<b>${label}</b>`
    panel.appendChild(r)
    return r
  }
  const add = (r: HTMLElement, text: string, key: string, fn: () => void): HTMLButtonElement => {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = () => {
      fn()
      refresh()
    }
    r.appendChild(b)
    btns.push([key, b])
    return b
  }
  const refresh = (): void => {
    for (const [k, b] of btns) {
      const on = k === 'hero:' + hero || k === 'state:' + state || k === 'clip:' + clip || (k === 'play' && playing) || (k === 'slow' && slow) || (k === 'slope' && slope) || k === 'kind:' + kind
      b.classList.toggle('on', on)
    }
    playBtn.textContent = playing ? 'Pause' : 'Play'
    info.textContent = state ? `${state}: ${DEFS[state].status}. ${DEFS[state].note}` : clip ? `raw clip ${clip}` : ''
  }
  const r0 = row('HERO')
  for (const h of HERO_IDS) add(r0, heroDef(h).name, 'hero:' + h, () => ((hero = h), reset()))
  for (const [name, test] of GROUPS) {
    const r = row(name)
    for (const s of ANIM_STATES) if (test(s)) add(r, s, 'state:' + s, () => ((state = s), (clip = null), reset()))
  }
  const rk = row('CAST KIND')
  for (const k of KINDS) add(rk, k, 'kind:' + k, () => ((kind = k), reset()))
  const rc = row('RAW CLIP')
  for (const c of CLIP_NAMES) add(rc, c, 'clip:' + c, () => ((clip = c), (state = null), (t = 0)))
  const rp = row('PLAYBACK')
  const playBtn = add(rp, 'Pause', 'play', () => (playing = !playing))
  add(rp, 'Restart', 'restart', () => reset())
  add(rp, '0.25x', 'slow', () => (slow = !slow))
  add(rp, 'Slope (foot IK)', 'slope', () => ((slope = !slope), (ramp.visible = slope)))
  add(rp, 'Front', 'f', () => (yaw = Math.PI))
  add(rp, 'Side', 's', () => (yaw = Math.PI / 2))
  add(rp, 'Back', 'b', () => (yaw = 0))
  const scrub = document.createElement('input')
  scrub.type = 'range'
  scrub.min = '0'
  scrub.max = '1'
  scrub.step = '0.001'
  scrub.title = 'scrub'
  scrub.oninput = () => {
    playing = false
    const len = state ? stateLen(state) : clip ? clips[clip].frames.length / clips[clip].fps : 1
    const target = Number(scrub.value) * len
    if (state) {
      reset()
      runTo(an, state, target)
    }
    t = target
    refresh()
  }
  rp.appendChild(scrub)
  const sp = document.createElement('input')
  sp.type = 'range'
  sp.min = '0'
  sp.max = '24'
  sp.step = '0.5'
  sp.title = 'ground speed (0 = default for the state)'
  sp.oninput = () => ((speed = Number(sp.value)), reset())
  rp.appendChild(Object.assign(document.createElement('span'), { textContent: ' speed m/s' }))
  rp.appendChild(sp)
  const info = document.createElement('div')
  info.style.cssText = 'margin-top:4px;color:#9aa4b2'
  panel.appendChild(info)
  refresh()

  probe.anim = { states: ANIM_STATES, clips: CLIP_NAMES, set: (s: AnimState, tt: number) => { state = s; clip = null; reset(); runTo(an, s, tt); playing = false; refresh() } }
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
  })
  let last = performance.now()
  renderer.setAnimationLoop(() => {
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000) * (slow ? 0.25 : 1)
    last = now
    if (playing) {
      t += dt
      if (state) {
        const i = synthIn(state, t, { kind, speeds: an.machine.speeds, speed: speed || undefined })
        an.setForce(state)
        an.step(i, clips, dt, { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 })
        // timed states loop in the lab
        if (DEFS[state].dur && t > DEFS[state].dur! + 0.5) reset()
        if (!DEFS[state].dur && !DEFS[state].loop && t > stateLen(state) + 0.6) reset()
      } else if (clip) {
        const c = clips[clip]
        const dur = c.frames.length / c.fps
        sample(c, c.loop ? t : Math.min(t % (dur + 0.6), dur), rawPose)
        applyPose(ch.rig, rawPose)
      }
    }
    ch.root.rotation.y = yaw
    ch.root.position.set(0, slope ? 0.35 * 0 : 0, 0)
    ch.root.updateMatrixWorld(true)
    renderer.render(scene, camera)
    probe.frames += 1
    probe.ready = true
  })
}
