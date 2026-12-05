// ?lab=anim: animation lab. Every state and every clip: play, loop, scrub,
// 0.25x slow motion, hero switch, force a state. Every control works with the mouse.
//   ?lab=anim&hero=sasuke
//   ?lab=anim&sheet=<state|clip>[&view=side][&kind=beam]   a contact sheet: 8 frames in a row
//   ?lab=anim&compare=09_09&clip=sprint[&t=s]   source skeleton (raw CMU) against the baked clip on Ember, no extras
//   ?lab=anim&diag=1&hero=ember[&pose=idle&t=1][&guides][&views: front/side/back][&head: close-up]         diagnosis: bind pose (or a state) front/side, shaded,
//                                                          wireframe + skeleton, and skin weights coloured by bone
// Probe: __brawlkai.anim = { sheetReady, states, clips }
import * as THREE from 'three/webgpu'
import { HERO_IDS, heroDef } from '../data/heroes'
import { applyPose, CLIP_NAMES, loadClips, Pose, sample, type ClipName, type Clips } from '../render/char/anim'
import { Animator } from '../render/char/animator'
import { buildHero, type Character } from '../render/char/heroes'
import { looksFor, OUTFIT_HEROES, OUTFITS, outfitOf, type OutfitHero, type OutfitId } from '../render/char/outfits'
import { EXPRESSIONS, type Expression } from '../render/char/outfits/face'
import { ANIM_STATES, type AnimState } from '../render/char/machine'
import { BONE_NAMES, PARENT } from '../render/char/rig'
import { DEFS } from '../render/char/poses'
import { synthIn } from '../render/char/synth'

type Probe = { ready: boolean; backend: string; frames: number; error?: string; anim?: unknown }

const PANEL_W = 340
const CSS = `
#alab{position:fixed;top:0;right:0;bottom:0;width:${PANEL_W}px;box-sizing:border-box;overflow-y:auto;background:rgba(16,19,24,.96);color:#d7dde6;font:12px system-ui;padding:10px 12px 16px;z-index:5;border-left:1px solid #2a3340}
#alab.hide{display:none}
#alab .row{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:0 0 10px}
#alab b{flex-basis:100%;color:#9aa4b2;font-size:11px;letter-spacing:.06em;margin:2px 0 1px}
#alab button{background:#2a3340;color:#e6edf3;border:1px solid #3b4656;border-radius:4px;padding:3px 7px;cursor:pointer;font:12px system-ui}
#alab button:hover{border-color:#5b6a80}
#alab button.on{background:#2f81f7;border-color:#2f81f7}
#alab input[type=range]{flex:1 1 100%;margin:4px 0}
#alab .info{position:sticky;top:-10px;margin:-10px -12px 10px;padding:8px 12px;background:#10131a;color:#c9d1d9;border-bottom:1px solid #2a3340;min-height:16px}
#alabtog{position:fixed;top:10px;z-index:6;background:#2a3340;color:#e6edf3;border:1px solid #3b4656;border-radius:4px;padding:4px 9px;cursor:pointer;font:12px system-ui}
#alabhelp{position:fixed;left:10px;bottom:10px;z-index:4;color:#3b4250;font:11px system-ui;pointer-events:none}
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
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: 0xa9adb6, roughness: 1 }))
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
  // outfit variants (?outfit=brawler): same body, rig and animations, other clothes and face
  let outfit: OutfitId | null = OUTFITS.some(o => o.id === params.get('outfit')) ? (params.get('outfit') as OutfitId) : null
  let expr: Expression = EXPRESSIONS.includes(params.get('expr') as Expression) ? (params.get('expr') as Expression) : 'neutral'
  let fit: OutfitHero | null = null
  /** The hero, in the chosen outfit when it has one. Returns the outfit handle too (cloth, face). */
  const makeHero = (): { c: Character; o: OutfitHero | null } => {
    // the animator ticks the outfit's cloth and face (updateSprings): the handle is only for expressions
    const c = buildHero(hero, outfit && looksFor(hero).includes(outfit) ? outfit : null)
    const o = outfitOf(c.root) ?? null
    o?.setExpression(expr)
    return { c, o }
  }
  const rawPose = new Pose()
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 6), new THREE.MeshStandardMaterial({ color: 0x8a8f99 }))
  ramp.rotation.x = Math.atan(0.35)
  ramp.position.set(0, 0.35, 0)
  ramp.visible = false
  scene.add(ramp)
  const groundAt = (_x: number, z: number): number => (slope ? Math.max(0, -z * 0.35 + 0.0) : 0)
  const rebuild = (): void => {
    if (ch) scene.remove(ch.root)
    ;({ c: ch, o: fit } = makeHero())
    scene.add(ch.root)
    an = new Animator(ch)
    an.groundAt = groundAt
  }
  const reset = (): void => {
    t = 0
    rebuild()
  }
  rebuild()
  // orbit camera: drag to turn, wheel to zoom. Default frames the whole body.
  let camDist = 5.2
  let camYaw = 0
  let camPitch = 0.08
  let camY = 0.9
  const frame = (): void => {
    const ty = camY
    camera.position.set(Math.sin(camYaw) * Math.cos(camPitch) * camDist, ty + Math.sin(camPitch) * camDist, Math.cos(camYaw) * Math.cos(camPitch) * camDist)
    camera.lookAt(0, ty, 0)
  }
  frame()

  /** Run one animator to time tt on a fresh character: same code path as the game. */
  const runTo = (a: Animator, s: AnimState, tt: number, after?: (dt: number) => void): void => {
    a.setForce(s)
    const n = Math.max(1, Math.round(tt * 60))
    for (let k = 0; k <= n; k++) {
      const i = synthIn(s, k / 60, { kind, speeds: a.machine.speeds, speed: speed || undefined })
      a.step(i, clips, 1 / 60, { aimYaw: 0, aimPitch: 0, facing: 0, lastWallX: 1, lastWallZ: 0, modeY: 0, modeX: 0, modeZ: -1 })
      after?.(1 / 60)
    }
  }

  const stateLen = (s: AnimState): number => {
    const d = DEFS[s]
    return d.dur ?? (d.clip && clips[d.clip] ? Math.min(2.4, clips[d.clip].frames.length / clips[d.clip].fps) : 1.2)
  }

  if (params.has('compare')) {
    // source against Ember, no extras: the CMU trial on its own skeleton exactly as recorded (dev server only:
    // tools/mocap/TRIAL.src.json from tools/anim/source-dump.mjs), and the baked clip on Ember with sample +
    // applyPose only (no Animator: no IK, speed warping, layers or limits). Panels: source side, source front,
    // Ember side, Ember front. The view follows the source root (camera follow, the motion is not changed).
    // ?lab=anim&compare=09_09&clip=sprint[&t=seconds]   (no t: plays live at 1x)
    scene.remove(ch.root)
    floor.visible = false
    const trial = params.get('compare')!
    const clipName = (params.get('clip') ?? 'sprint') as ClipName
    const src = (await (await fetch(`/tools/mocap/${trial}.src.json`)).json()) as { fps: number; names: string[]; frames: { root: number[]; bones: number[][] }[]; speed: number }
    const clip = clips[clipName]!
    // heading: turn the source so it runs toward -z (its travel over the cycle)
    const f0 = src.frames[0]!.root, f1 = src.frames[src.frames.length - 1]!.root
    const heading = Math.atan2(f1[0]! - f0[0]!, f1[2]! - f0[2]!) // travel direction about +y
    const X = [-2.8, -0.95, 0.95, 2.8]
    const mkSource = (x: number, view: number) => {
      const g = new THREE.Group()
      g.position.x = x
      const mat = new THREE.MeshStandardNodeMaterial({ color: 0x4a6fa5, roughness: 0.6 })
      const bones = src.names.map(n => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(n.includes('femur') || n.includes('tibia') ? 0.035 : 0.025, 0.025, 1, 8), mat)
        g.add(m)
        return m
      })
      const inner = new THREE.Group() // the run direction
      inner.rotation.y = Math.PI - heading + view
      inner.add(...bones)
      g.add(inner)
      scene.add(g)
      return (t: number) => {
        const fi = Math.floor(t * src.fps) % src.frames.length
        const fr = src.frames[fi]!
        const a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
        fr.bones.forEach((v, i) => {
          a.set(v[0]! - fr.root[0]!, v[1]!, v[2]! - fr.root[2]!)
          b.set(v[3]! - fr.root[0]!, v[4]!, v[5]! - fr.root[2]!)
          const m = bones[i]!
          const len = a.distanceTo(b)
          m.visible = len > 1e-4
          m.position.copy(a).add(b).multiplyScalar(0.5)
          m.scale.set(1, Math.max(len, 1e-4), 1)
          m.quaternion.setFromUnitVectors(up, b.clone().sub(a).normalize())
        })
      }
    }
    const mkEmber = (x: number, view: number) => {
      const c = buildHero(hero)
      c.root.position.x = x
      c.root.rotation.y = Math.PI + view
      scene.add(c.root)
      const pose = new Pose()
      return (t: number) => {
        sample(clip, t % (clip.frames.length / clip.fps), pose)
        applyPose(c.rig, pose)
        c.root.updateMatrixWorld(true)
      }
    }
    // the source skeleton faces -z after the turn; side view = turned 90 degrees
    const players = [mkSource(X[0]!, Math.PI / 2), mkSource(X[1]!, Math.PI), mkEmber(X[2]!, -Math.PI / 2), mkEmber(X[3]!, 0)]
    const asp = window.innerWidth / window.innerHeight
    const ortho = new THREE.OrthographicCamera(-3.75, 3.75, 3.75 / asp + 0.95, -3.75 / asp + 0.95, 0.1, 50)
    ortho.position.set(0, 0, 9)
    ortho.lookAt(0, 0, 0)
    ortho.position.y = 0
    ortho.updateProjectionMatrix()
    const tFix = params.has('t') ? Number(params.get('t')) : null
    const t0 = performance.now()
    probe.anim = { sheetReady: true, sheet: 'compare' }
    renderer.setAnimationLoop(() => {
      const t = tFix ?? (performance.now() - t0) / 1000
      for (const p of players) p(t)
      renderer.render(scene, ortho)
      probe.frames += 1
      probe.ready = true
    })
    return
  }

  if (params.has('diag')) {
    // diagnosis panels: shaded, wireframe + skeleton, weights; front and side
    scene.remove(ch.root)
    floor.visible = false
    const pose = params.get('pose') as AnimState | null
    const tPose = Number(params.get('t') ?? 1)
    const headView = params.has('head') // close-up of the head: front, three-quarter, side
    const views = params.has('views') // front, side, back shaded + front and side wireframe with skeleton
    const panels: [string, boolean | number][] = views
      ? [['shaded', 0], ['shaded', Math.PI / 2], ['shaded', Math.PI], ['wire', 0], ['wire', Math.PI / 2]]
      : headView ? [['shaded', false], ['shaded', 0.6], ['shaded', true]] : [['shaded', false], ['wire', false], ['shaded', true], ['wire', true], ['weights', false]]
    const pal = BONE_NAMES.map((_, i) => new THREE.Color().setHSL((i * 0.618) % 1, 0.75, 0.55))
    panels.forEach(([mode, side], k) => {
      const c = buildHero(hero)
      if (pose && (ANIM_STATES as readonly string[]).includes(pose)) {
        const a = new Animator(c)
        a.groundAt = () => 0
        runTo(a, pose, tPose)
      }
      c.root.position.set(headView ? (k - 1) * 0.42 : (k - 2) * 1.5, 0, 0)
      c.root.rotation.y = Math.PI - (side === true ? Math.PI / 2 : typeof side === 'number' ? side : 0)
      scene.add(c.root)
      c.root.updateMatrixWorld(true)
      c.root.traverse(o => {
        const m = o as THREE.Mesh
        if (!m.isMesh) return
        const mat = m.material as THREE.Material
        if (mode === 'shaded') return
        if (mat.side === THREE.BackSide) return void (m.visible = false) // outline hull
        if (mode === 'wire') m.material = new THREE.MeshBasicNodeMaterial({ color: 0x1b2430, wireframe: true, transparent: true, opacity: 0.55 })
        else {
          const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight')
          if (!si || !sw) return void (m.material = new THREE.MeshBasicNodeMaterial({ color: 0xffffff }))
          const col = new Float32Array(si.count * 3), cc = new THREE.Color()
          for (let i = 0; i < si.count; i++) {
            cc.setRGB(0, 0, 0)
            for (let j = 0; j < 4; j++) cc.add(pal[si.getComponent(i, j)]!.clone().multiplyScalar(sw.getComponent(i, j)))
            col.set([cc.r, cc.g, cc.b], i * 3)
          }
          m.geometry.setAttribute('color', new THREE.BufferAttribute(col, 3))
          m.material = new THREE.MeshBasicNodeMaterial({ vertexColors: true })
        }
      })
      if (params.has('guides') && c.mh) {
        // target heights: waist / elbow 0.63 H (green), hip / wrist 0.485 H (blue), knee = half the hip joint (orange)
        const H = c.mh.height
        for (const [y, col] of [[0.63 * H, 0x22aa44], [0.485 * H, 0x2266ff], [c.mh.rest.thigh_l.y / 2, 0xff8800]] as const) {
          const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(c.root.position.x - 0.7, y, 0), new THREE.Vector3(c.root.position.x + 0.7, y, 0)])
          const l = new THREE.Line(g, new THREE.LineBasicNodeMaterial({ color: col, depthTest: false }))
          l.renderOrder = 12
          scene.add(l)
        }
      }
      if (mode === 'wire') {
        const pts: number[] = []
        const a = new THREE.Vector3(), b = new THREE.Vector3()
        for (const n of BONE_NAMES) {
          const p = PARENT[n]
          if (!p) continue
          c.rig.bones[p].getWorldPosition(a)
          c.rig.bones[n].getWorldPosition(b)
          pts.push(a.x, a.y, a.z, b.x, b.y, b.z)
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
        const lines = new THREE.LineSegments(g, new THREE.LineBasicNodeMaterial({ color: 0xff2266, depthTest: false }))
        lines.renderOrder = 10
        const joints = new THREE.Points(g, new THREE.PointsNodeMaterial({ color: 0xffee00, size: 5, sizeAttenuation: false, depthTest: false }))
        joints.renderOrder = 11
        scene.add(lines, joints)
      }
    })
    camera.fov = 22
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    camera.position.set(0, 0.95, 9.4)
    camera.lookAt(0, 0.92, 0)
    if (headView) {
      const hy = (ch.mh?.eyes.l.y ?? 1.6) + 0.01
      camera.fov = 4.2
      camera.updateProjectionMatrix()
      camera.position.set(0, hy, 9.4)
      camera.lookAt(0, hy, 0)
    }
    // views: orthographic, so every panel is a true front, side or back view (no perspective skew)
    const asp = window.innerWidth / window.innerHeight
    const ortho = new THREE.OrthographicCamera(-3.75, 3.75, 3.75 / asp + 0.95, -3.75 / asp + 0.95, 0.1, 50)
    ortho.position.set(0, 0, 9)
    ortho.lookAt(0, 0, 0)
    ortho.position.y = 0
    ortho.updateProjectionMatrix()
    const cam: THREE.Camera = views ? ortho : camera
    probe.anim = { sheetReady: true, sheet: 'diag' }
    renderer.setAnimationLoop(() => {
      renderer.render(scene, cam)
      probe.frames += 1
      probe.ready = true
    })
    return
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
      const { c, o } = makeHero()
      const a = new Animator(c)
      a.groundAt = () => 0
      const tt = t0 + (k / (N - 1)) * len * 0.98
      c.root.rotation.y = side ? Math.PI / 2 : Math.PI
      if (isState) runTo(a, sheet as AnimState, tt, o?.update)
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
  const info = document.createElement('div')
  info.className = 'info'
  panel.appendChild(info)
  let open = true
  const tog = document.createElement('button')
  tog.id = 'alabtog'
  document.body.appendChild(tog)
  const help = document.createElement('div')
  help.id = 'alabhelp'
  help.textContent = 'Drag: turn camera. Wheel: zoom. Double-click: reset view.'
  document.body.appendChild(help)
  const layout = (): void => {
    const w = Math.max(200, window.innerWidth - (open ? PANEL_W : 0))
    camera.aspect = w / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(w, window.innerHeight)
    panel.classList.toggle('hide', !open)
    tog.textContent = open ? 'Hide panel' : 'Show panel'
    tog.style.right = (open ? PANEL_W + 10 : 10) + 'px'
  }
  tog.onclick = () => ((open = !open), layout())
  const cv = renderer.domElement
  let drag: { x: number; y: number } | null = null
  cv.addEventListener('pointerdown', e => ((drag = { x: e.clientX, y: e.clientY }), cv.setPointerCapture(e.pointerId)))
  cv.addEventListener('pointerup', () => (drag = null))
  cv.addEventListener('pointermove', e => {
    if (!drag) return
    camYaw -= (e.clientX - drag.x) * 0.008
    camPitch = Math.max(-0.4, Math.min(1.2, camPitch + (e.clientY - drag.y) * 0.006))
    drag = { x: e.clientX, y: e.clientY }
    frame()
  })
  cv.addEventListener('wheel', e => {
    e.preventDefault()
    camDist = Math.max(1.5, Math.min(14, camDist * Math.exp(e.deltaY * 0.001)))
    frame()
  }, { passive: false })
  cv.addEventListener('dblclick', () => ((camDist = 5.2), (camYaw = 0), (camPitch = 0.08), (camY = 0.9), frame()))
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
      const on = k === 'outfit:' + (outfit ?? 'default') || k === 'expr:' + expr || k === 'hero:' + hero || k === 'state:' + state || k === 'clip:' + clip || (k === 'play' && playing) || (k === 'slow' && slow) || (k === 'slope' && slope) || k === 'kind:' + kind
      b.classList.toggle('on', on)
    }
    playBtn.textContent = playing ? 'Pause' : 'Play'
    ro.style.display = OUTFIT_HEROES.includes(hero) ? '' : 'none'
    re.style.display = hero === 'ember' ? '' : 'none'
    // only the looks this hero has
    for (const [k, b] of btns) if (k.startsWith('outfit:') && k !== 'outfit:default') b.style.display = looksFor(hero).includes(k.slice(7) as OutfitId) ? '' : 'none'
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
  add(rp, 'Face close-up', 'face', () => {
    const close = camY === 0.9
    ch.root.updateMatrixWorld(true)
    camY = close ? ch.rig.bones.head.getWorldPosition(new THREE.Vector3()).y + 0.06 : 0.9
    camDist = close ? 0.85 : 5.2
    camPitch = close ? 0 : 0.08
    frame()
  })
  const scrub = document.createElement('input')
  scrub.type = 'range'
  scrub.min = '0'
  scrub.max = '1'
  scrub.step = '0.001'
  scrub.value = '0'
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
  rp.appendChild(Object.assign(document.createElement('span'), { textContent: 'Scrub', style: 'flex-basis:100%;margin-top:6px' }))
  rp.appendChild(scrub)
  const sp = document.createElement('input')
  sp.type = 'range'
  sp.min = '0'
  sp.max = '24'
  sp.step = '0.5'
  sp.value = String(speed)
  sp.title = 'ground speed (0 = default for the state)'
  sp.oninput = () => ((speed = Number(sp.value)), reset())
  rp.appendChild(Object.assign(document.createElement('span'), { textContent: 'Ground speed m/s (0 = state default)', style: 'flex-basis:100%;margin-top:6px' }))
  rp.appendChild(sp)
  panel.insertBefore(rp, info.nextSibling) // playback first: most used
  const ro = row('LOOK')
  add(ro, 'Default (classic)', 'outfit:default', () => ((outfit = null), reset()))
  for (const o of OUTFITS) {
    const b = add(ro, o.name, 'outfit:' + o.id, () => ((outfit = o.id), reset()))
    if (!o.ready) (b.disabled = true), (b.title = 'not built yet'), (b.style.opacity = '0.45')
  }
  const re = row('EXPRESSION (OUTFITS)')
  for (const e of EXPRESSIONS) add(re, e, 'expr:' + e, () => ((expr = e), fit?.setExpression(e)))
  panel.insertBefore(ro, rp.nextSibling)
  panel.insertBefore(re, ro.nextSibling)
  layout()
  refresh()

  probe.anim = { states: ANIM_STATES, clips: CLIP_NAMES, set: (s: AnimState, tt: number) => { state = s; clip = null; reset(); ch.root.rotation.y = yaw; runTo(an, s, tt); playing = false; refresh() }, outfit: (o: OutfitId | null) => { outfit = o; reset(); refresh() }, expression: (e: Expression) => { expr = e; fit?.setExpression(e); refresh() } }
  window.addEventListener('resize', layout)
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
