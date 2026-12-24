// ?lab=chars: character creator lab. Turntable, hero select, every clip on
// loop, pose scrubber, side-by-side line-up, COMPARE (every hero in a row at its own
// heightM, with a ruler). Every control works with the mouse.
// URL: ?lab=chars&model=_fixture,_fixture_long adds .glb test bodies from public/heroes/<id>/model.glb;
//      ?lab=chars&compare starts in COMPARE.
//      ?lab=chars&heroes shows the finished models (EMBER, TIDE, GALE, BOULDER), see hero-lab.ts.
// Probe: __brawlkai.chars = { set(hero, clip, t, yaw) } for stills and tests.
import * as THREE from 'three/webgpu'
import { HERO_IDS, HEROES, type HeroId } from '../sim/movement/tuning'
import { applyPose, CLIP_NAMES, loadClips, Pose, sample, type ClipName, type Clips } from '../render/char/anim'
import { buildHero, updateSprings, type Character } from '../render/char/heroes'
import { heroDef } from '../data/heroes'

type Probe = {
  ready: boolean
  backend: string
  frames: number
  error?: string
  chars?: { set: (hero: string, clip: ClipName, t: number, yaw: number) => void; models: string[]; failed: string[]; get: (id: string) => Character | undefined }
}

const CSS = `
#clab{position:fixed;left:0;right:0;bottom:0;background:rgba(16,19,24,.9);color:#d7dde6;font:12px system-ui;padding:8px 12px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;z-index:5}
#clab button{background:#2a3340;color:#e6edf3;border:1px solid #3b4656;border-radius:4px;padding:4px 8px;cursor:pointer;font:12px system-ui}
#clab button.on{background:#2f81f7;border-color:#2f81f7}
#clab input[type=range]{width:220px}
#clab .sep{width:1px;height:20px;background:#3b4656;margin:0 4px}
.clabel{position:fixed;transform:translateX(-50%);color:#222;font:11px system-ui;text-align:center;pointer-events:none;z-index:4;white-space:nowrap;text-shadow:0 0 3px #fff}
`

export async function startCharsLab(probe: Probe, forceWebGL: boolean): Promise<void> {
  if (new URLSearchParams(window.location.search).has('heroes')) return (await import('./hero-lab')).startHeroLab(probe as never, forceWebGL)
  const host = document.getElementById('app')!
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.shadowMap.enabled = true
  host.appendChild(renderer.domElement)
  await renderer.init()
  probe.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2'

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xb9bcc4)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 1.6))
  const sun = new THREE.DirectionalLight(0xffffff, 2.2)
  sun.position.set(-2, 4, -3)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  scene.add(sun)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshStandardMaterial({ color: 0xa9adb6, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.1, 50)

  const clips: Clips = await loadClips()
  const params = new URLSearchParams(window.location.search)
  const modelIds = (params.get('model') ?? '').split(',').map(x => x.trim()).filter(Boolean)
  const ids: string[] = [...HERO_IDS, ...modelIds]
  const nameOf = (h: string): string => (HEROES[h as HeroId]?.name ?? h)
  // each body sits in a slot group: the slot carries the heightM scale and the position
  const chars = new Map<string, Character>()
  const slots = new Map<string, THREE.Group>()
  const mount = (h: string, c: Character): void => {
    let slot = slots.get(h)
    if (!slot) {
      slot = new THREE.Group()
      slots.set(h, slot)
      scene.add(slot)
    }
    const old = chars.get(h)
    if (old) slot.remove(old.root)
    slot.add(c.root)
    slot.scale.setScalar(c.heroScale ?? 1)
    chars.set(h, c)
  }
  for (const h of HERO_IDS) mount(h, buildHero(h))
  const loaded: string[] = []
  const failed: string[] = []
  const { loadHeroModel, loadModelById } = await import('../render/char/model')
  // heroes with a model.glb: the generic body shows first and the model replaces it
  for (const h of HERO_IDS) {
    if (!heroDef(h).model?.glb) continue
    void loadHeroModel(h).then(c => (c ? (mount(h, c), loaded.push(h), layout()) : failed.push(h)))
  }
  for (const id of modelIds) {
    void loadModelById(id, heroDef('ember').look)
      .then(c => (mount(id, c), loaded.push(id), layout()))
      .catch(e => (console.warn(`[brawlkai] model "${id}" did not load`, e), failed.push(id)))
  }

  let hero = 'ember'
  let compare = params.has('compare')
  let clip: ClipName = 'idle'
  let t = 0
  let playing = true
  let spin = !compare
  let yaw = Math.PI // face the camera
  const pose = new Pose()

  // COMPARE: orthographic front camera, ruler behind, name labels
  const SPACING = 0.9
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
  let camX = 0
  let zoom = 1
  const ruler = (() => {
    const cv = document.createElement('canvas')
    cv.width = 256
    cv.height = 1024
    const g = cv.getContext('2d')!
    g.clearRect(0, 0, 256, 1024)
    const ppm = 1024 / 2.5
    g.font = 'bold 40px system-ui'
    g.textBaseline = 'middle'
    for (let k = 0; k <= 10; k++) {
      const y = 1024 - k * 0.25 * ppm - 1
      const major = k % 4 === 0
      g.fillStyle = major ? 'rgba(20,25,35,.9)' : 'rgba(20,25,35,.5)'
      g.fillRect(0, y - (major ? 1.5 : 0.5), 256, major ? 3 : 1)
      g.fillStyle = '#10141c'
      g.fillText(`${(k * 0.25).toFixed(2)} m`, 6, Math.min(1000, Math.max(24, y - 20)))
    }
    const tex = new THREE.CanvasTexture(cv)
    tex.wrapS = THREE.RepeatWrapping
    tex.magFilter = THREE.LinearFilter
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 2.5), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
    m.position.z = -1.5
    m.visible = false
    scene.add(m)
    return { mesh: m, tex }
  })()
  const labels = new Map<string, HTMLDivElement>()
  const labelFor = (h: string): HTMLDivElement => {
    let d = labels.get(h)
    if (!d) {
      d = document.createElement('div')
      d.className = 'clabel'
      document.body.appendChild(d)
      labels.set(h, d)
    }
    return d
  }
  const fitCompare = (): void => {
    const w = Math.max(3, ids.length * SPACING)
    const aspect = window.innerWidth / window.innerHeight
    const hh = Math.max(1.5, w / 2 / aspect) / zoom
    ortho.left = -hh * aspect + camX
    ortho.right = hh * aspect + camX
    ortho.bottom = -0.34 * 2 * hh // the floor line sits above the control panel
    ortho.top = ortho.bottom + 2 * hh
    ortho.updateProjectionMatrix()
    ortho.position.set(0, 0, 10)
    ortho.lookAt(0, 0, 0)
    const total = ids.length * SPACING
    ruler.mesh.scale.x = total + 40
    ruler.mesh.position.set(0, 1.25, -1.5)
    ruler.tex.repeat.set((total + 40) / 2, 1)
    ruler.tex.needsUpdate = true
  }

  const layout = (): void => {
    let i = 0
    for (const h of ids) {
      const slot = slots.get(h)
      i++
      if (!slot) continue
      const show = compare || hero === 'all' || hero === h
      slot.visible = show
      const idx = ids.indexOf(h)
      if (compare) slot.position.set((idx - (ids.length - 1) / 2) * SPACING, 0, 0)
      else slot.position.set(hero === 'all' ? (idx - (ids.length - 1) / 2) * SPACING : 0, 0, 0)
    }
    for (const [h, d] of labels) d.style.display = compare && slots.has(h) ? '' : 'none'
    ruler.mesh.visible = compare
    const all = hero === 'all'
    camera.position.set(0, 1.05, all ? 7.5 : 4.2)
    camera.lookAt(0, 0.85, 0)
    if (compare) fitCompare()
    for (const h of ids) {
      const c = chars.get(h)
      if (c && compare) {
        const d = labelFor(h)
        d.textContent = `${nameOf(h)} ${((c.nativeHeight ?? 1.7) * (c.heroScale ?? 1)).toFixed(2)} m`
      }
    }
  }
  layout()

  // panel
  const style = document.createElement('style')
  style.textContent = CSS
  document.head.appendChild(style)
  const panel = document.createElement('div')
  panel.id = 'clab'
  document.body.appendChild(panel)
  const heroBtns = new Map<string, HTMLButtonElement>()
  const clipBtns = new Map<string, HTMLButtonElement>()
  const btn = (text: string, fn: () => void): HTMLButtonElement => {
    const b = document.createElement('button')
    b.textContent = text
    b.onclick = fn
    panel.appendChild(b)
    return b
  }
  const sep = () => panel.appendChild(Object.assign(document.createElement('span'), { className: 'sep' }))
  const refresh = (): void => {
    for (const [k, b] of heroBtns) b.classList.toggle('on', !compare && k === hero)
    cmpBtn.classList.toggle('on', compare)
    for (const [k, b] of clipBtns) b.classList.toggle('on', k === clip)
    playBtn.textContent = playing ? 'Pause' : 'Play'
    spinBtn.classList.toggle('on', spin)
  }
  for (const h of [...ids, 'all']) heroBtns.set(h, btn(h === 'all' ? 'LINE-UP' : nameOf(h), () => ((hero = h), (compare = false), layout(), refresh())))
  const cmpBtn = btn('COMPARE', () => ((compare = !compare), compare && ((spin = false), (yaw = Math.PI)), layout(), refresh()))
  btn('-', () => ((zoom = Math.max(0.3, zoom / 1.25)), layout()))
  btn('+', () => ((zoom = Math.min(8, zoom * 1.25)), layout()))
  sep()
  for (const c of CLIP_NAMES) clipBtns.set(c, btn(c, () => ((clip = c), (t = 0), refresh())))
  sep()
  const playBtn = btn('Pause', () => ((playing = !playing), refresh()))
  const spinBtn = btn('Turntable', () => ((spin = !spin), refresh()))
  btn('Front', () => ((spin = false), (yaw = Math.PI), refresh()))
  btn('Side', () => ((spin = false), (yaw = Math.PI / 2), refresh()))
  btn('Back', () => ((spin = false), (yaw = 0), refresh()))
  const scrub = document.createElement('input')
  scrub.type = 'range'
  scrub.min = '0'
  scrub.max = '1'
  scrub.step = '0.001'
  scrub.oninput = () => {
    playing = false
    const c = clips[clip]
    t = Number(scrub.value) * (c.frames.length / c.fps)
    refresh()
  }
  panel.appendChild(scrub)
  refresh()

  // mouse: wheel zooms, drag pans (COMPARE)
  const cv = renderer.domElement
  cv.addEventListener('wheel', e => {
    if (!compare) return
    e.preventDefault()
    zoom = Math.max(0.3, Math.min(8, zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)))
    fitCompare()
  }, { passive: false })
  let drag: number | null = null
  cv.addEventListener('pointerdown', e => (drag = compare ? e.clientX : null))
  window.addEventListener('pointerup', () => (drag = null))
  window.addEventListener('pointermove', e => {
    if (drag === null) return
    const perPx = (ortho.right - ortho.left) / window.innerWidth
    camX -= (e.clientX - drag) * perPx
    drag = e.clientX
    fitCompare()
  })

  probe.chars = {
    models: loaded,
    failed,
    get: id => chars.get(id),
    set: (h, c, time, y) => {
      hero = h
      compare = false
      clip = c
      t = time
      yaw = y
      playing = false
      spin = false
      layout()
      refresh()
    },
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight
    camera.updateProjectionMatrix()
    renderer.setSize(window.innerWidth, window.innerHeight)
    if (compare) fitCompare()
  })

  let last = performance.now()
  renderer.setAnimationLoop(() => {
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (playing) t += dt
    if (spin) yaw += dt * 0.6
    const c = clips[clip]
    const dur = c.frames.length / c.fps
    const tt = c.loop ? t : t % (dur + 0.6)
    sample(c, Math.min(tt, dur), pose)
    scrub.value = String(Math.min(1, (tt % dur) / dur))
    for (const [h, ch] of chars) {
      if (!slots.get(h)!.visible) continue
      applyPose(ch.rig, pose)
      ch.root.rotation.y = yaw
      ch.root.updateMatrixWorld(true)
      updateSprings(ch, playing || spin ? dt : 0)
    }
    const cam = compare ? ortho : camera
    if (compare) {
      scene.updateMatrixWorld(true)
      for (const [h, d] of labels) {
        const slot = slots.get(h)
        if (!slot) continue
        const v = new THREE.Vector3(slot.position.x, -0.02, 0).project(cam)
        d.style.left = `${(v.x * 0.5 + 0.5) * window.innerWidth}px`
        d.style.top = `${(-v.y * 0.5 + 0.5) * window.innerHeight - 4}px`
        d.style.bottom = 'auto'
      }
    }
    renderer.render(scene, cam)
    probe.frames += 1
    probe.ready = true
  })
}
