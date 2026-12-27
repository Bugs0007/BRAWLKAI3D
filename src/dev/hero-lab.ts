// ?lab=chars&heroes: the finished hero models (public/models) under the light of the real game.
// Mouse: drag turns, wheel zooms. Buttons: hero, pose, close-up. Keys are not needed.
// Tests and tools: __brawlkai.shoot([{ hero, pose, yaw, at, dist, fov, t }], cols, w, h) draws one contact sheet
// and returns it as a data URL (tools use it for picture reviews).
import * as THREE from 'three/webgpu'
import { Actor, ACTORS } from '../render/char/actor'
import type { AnimIn, AnimState } from '../render/char/machine'
import { MOODS } from '../render/atmosphere'
import { heroDef } from '../data/heroes'
import { heroCombat } from '../sim/combat/tuning'
import { listMoves } from '../data/heroes/moves'

type Cell = { hero: string; pose?: string; yaw?: number; at?: [number, number, number]; dist?: number; fov?: number; pitch?: number; t?: number; bone?: string; look?: [number, number]; /** no floor, and this colour behind him: two pictures (black, white) give a clean cut-out. keep: the same moment as the cell before */ bg?: number; keep?: boolean }
type Probe = { ready: boolean; backend: string; frames: number; error?: string; shoot?: (cells: Cell[], cols: number, w: number, h: number) => Promise<string>; actors?: Map<string, Actor> }

const BASE: AnimIn = {
  move: 'ground', st: 0, grounded: true, vx: 0, vy: 0, vz: 0, facing: 0, yawRate: 0, act: 0, actT: 0, actDur: 0, combo: 0, charge: 0,
  guardHp: 10, stagger: 0, kbT: 0, landLag: 0, airJumps: 1, fly: false, crouch: false, wallMode: 0, castSlot: 0, castI: -1, castLen: 1, castKind: '', castT: 0, castWind: 0.1,
}
type Setup = { i: Partial<AnimIn>; force?: AnimState; t: number; slot?: string }
/** pose name -> what the machine gets. Attack names are move slots of the hero: light0, heavy, launcher ... with an optional @u (0..1 of the move). */
const POSES: Record<string, Setup> = {
  idle: { i: {}, t: 1.2 }, walk: { i: { vz: -1.4 }, t: 1.05 }, run: { i: { vz: -4.6 }, t: 0.9 }, sprint: { i: { vz: -9 }, t: 0.9 }, sprint2: { i: { vz: -9 }, t: 1.08 }, back: { i: { vz: 3.5 }, t: 0.9 },
  rise: { i: { move: 'air', grounded: false, vy: 6 }, force: 'jump', t: 0.3 }, fall: { i: { move: 'air', grounded: false, vy: -9 }, force: 'fall', t: 0.5 }, tuck: { i: { move: 'air', grounded: false, vy: 3 }, force: 'jump2', t: 0.16 },
  dash: { i: { grounded: false, vz: -14 }, force: 'airdash', t: 0.2 }, slide: { i: { vz: -8 }, force: 'slide', t: 0.4 }, guard: { i: {}, force: 'guard', t: 0.5 }, crouch: { i: {}, force: 'crouch_idle', t: 0.6 },
  hit: { i: { stagger: 0.3, reactDir: 0, reactH: 2 }, force: 'stagger', t: 0.1 }, hitSide: { i: { stagger: 0.3, reactDir: 1 }, force: 'stagger', t: 0.1 }, launch: { i: { grounded: false, vy: 6, stagger: 0.5 }, force: 'knock_fly', t: 0.28 },
  charge: { i: { charge: 1 }, force: 'charge', t: 0.6 }, win: { i: {}, force: 'victory', t: 1.2 }, down: { i: {}, force: 'knocked_down', t: 0.4 }, cling: { i: { grounded: false }, force: 'wall_cling', t: 0.3 },
}

export async function startHeroLab(probe: Probe, forceWebGL: boolean): Promise<void> {
  const host = document.getElementById('app')!
  const renderer = new THREE.WebGPURenderer({ antialias: true, forceWebGL })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.setSize(window.innerWidth, window.innerHeight)
  host.appendChild(renderer.domElement)
  await renderer.init()
  probe.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2'
  const params = new URLSearchParams(location.search)
  const mood = MOODS[(params.get('mood') as 'day') ?? 'golden'] ?? MOODS.golden
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x9aa3b4)
  scene.add(new THREE.HemisphereLight(mood.skyFill, mood.groundFill, mood.fillPower))
  const sun = new THREE.DirectionalLight(mood.sun, mood.sunPower)
  // the sun comes from the front left of the hero in the lab, so that the face is readable
  sun.position.set(-2.4, 3.6, -3.2)
  if (params.has('backlight')) sun.position.z *= -1
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.normalBias = 0.03
  Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2.4, bottom: -2, near: 0.5, far: 12 })
  scene.add(sun)
  const floor = new THREE.Mesh(new THREE.CircleGeometry(5, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8b91a0 }))
  floor.receiveShadow = true
  scene.add(floor)
  const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.05, 50)

  const actors = (probe.actors = new Map<string, Actor>())
  const roots = new Map<string, THREE.Group>()
  for (const [id, url] of Object.entries(ACTORS)) {
    const root = new THREE.Group()
    root.visible = false
    scene.add(root)
    roots.set(id, root)
    actors.set(id, new Actor(url, root))
  }
  await Promise.all([...actors.values()].map(a => a.ready))

  /** The calm stance of the reference sheets: straight legs apart, arms down and away from the body. */
  const stand = (a: Actor, down: boolean): void => {
    const e = new THREE.Euler()
    const set = (b: string, x: number, y: number, z: number): void => void a.bone(b)?.quaternion.setFromEuler(e.set(x, y, z))
    const rest = a.restPelvis
    for (const s of ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'twist_l', 'twist_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r']) set(s, 0, 0, 0)
    a.bone('pelvis')!.position.copy(rest)
    if (!down) return
    for (const [s, k] of [['l', -1], ['r', 1]] as const) {
      set(`clavicle_${s}`, 0, 0, -k * 0.06)
      set(`upperarm_${s}`, 0, 0, -k * 0.98)
      set(`lowerarm_${s}`, 0, k * 0.22, -k * 0.05)
      set(`thigh_${s}`, 0, 0, k * 0.16)
      set(`foot_${s}`, 0, -k * 0.35, -k * 0.16)
    }
    for (let k = 0; k < 40; k++) a.shake(1 / 60)
  }

  /** Plays a pose from the idle stance up to its moment. */
  const play = (hero: string, name: string, until: number | undefined, look?: [number, number]): void => {
    const a = actors.get(hero)!
    const step = 1 / 60
    const base = { ...BASE }
    a.setForce(null)
    a.settle?.()
    const x = { yaw: look?.[0] ?? 0, pitch: look?.[1] ?? 0 }
    for (let k = 0; k < 30; k++) a.drive(base, step, x)
    if (name === 'stand' || name === 'tpose') return stand(a, name === 'stand')
    const [slot, at] = name.split('@') as [string, string | undefined]
    const s = POSES[slot]
    if (s) {
      if (s.force) a.setForce(s.force)
      const n = Math.round((until ?? s.t) * 60)
      for (let k = 0; k < n; k++) a.drive({ ...base, ...s.i, st: k * step }, step, x)
      return
    }
    const cast = /^cast(\d)(?:(w|a|e))?$/.exec(slot)
    if (cast) {
      const wind = 0.25
      const n = Math.round((until ?? wind + 0.2) * 60)
      for (let k = 0; k < n; k++) {
        const T = k * step
        a.setForce(T < wind ? 'cast_wind' : 'cast')
        a.drive({ ...base, castSlot: Number(cast[1]), castT: T, castWind: wind, castI: T < wind ? -1 : 0 }, step, x)
      }
      return
    }
    const e = listMoves(heroDef(hero as 'ember').moves!).find(m => (m.slot.startsWith('light') ? `light${Number(m.slot.slice(5)) - 1}` : m.slot) === slot)
    if (!e) return
    const speed = heroCombat(hero as 'ember').attack_speed
    const mv = e.move, h = mv.hits[0]!
    const dur = mv.dur / speed
    const end = at !== undefined ? Number(at) * dur : h.t0 / speed + 1 / 60
    a.setForce('attack')
    const n = Math.max(1, Math.ceil(end * 60))
    for (let k = 0; k <= n; k++) a.drive({ ...base, act: 8, actT: k * step, actDur: dur, atkStyle: mv.style, atkSide: 1, atkHu: h.t0 / mv.dur, atkHu2: h.t1 / mv.dur, atkKind: slot.startsWith('light') ? 0 : 1 }, step, { ...x, limb: h.limb ?? 'rh', slot })
  }
  const v = new THREE.Vector3()
  const aim = (hero: string, c: Cell): void => {
    const at = new THREE.Vector3(...(c.at ?? (c.bone ? [0, 0, 0] : [0, 0.86, 0])))
    if (c.bone) {
      roots.get(hero)!.updateMatrixWorld(true)
      const b = roots.get(hero)!.getObjectByName(c.bone)
      if (b) at.add(v.setFromMatrixPosition(b.matrixWorld))
    }
    const yaw = ((c.yaw ?? 0) * Math.PI) / 180, p = ((c.pitch ?? 6) * Math.PI) / 180, d = c.dist ?? 4.2
    // yaw 0 = the camera looks at the hero's face (he looks to -z)
    camera.position.set(at.x + Math.sin(yaw) * Math.cos(p) * d, at.y + Math.sin(p) * d, at.z - Math.cos(yaw) * Math.cos(p) * d)
    camera.fov = c.fov ?? 26
    camera.updateProjectionMatrix()
    camera.lookAt(at)
  }
  let busy = false
  probe.shoot = async (cells, cols, w, h) => {
    busy = true
    renderer.setPixelRatio(1)
    renderer.setSize(w, h)
    camera.aspect = w / h
    const cv = document.createElement('canvas')
    cv.width = w * cols
    cv.height = h * Math.ceil(cells.length / cols)
    const g = cv.getContext('2d')!
    for (const [k, c] of cells.entries()) {
      for (const [id, r] of roots) r.visible = id === c.hero
      if (!c.keep) play(c.hero, c.pose ?? 'idle', c.t, c.look)
      aim(c.hero, c)
      floor.visible = c.bg === undefined
      ;(scene.background as THREE.Color).set(c.bg ?? 0x9aa3b4)
      await new Promise(r => requestAnimationFrame(r))
      renderer.render(scene, camera)
      g.drawImage(renderer.domElement, (k % cols) * w, Math.floor(k / cols) * h)
      probe.frames += 1
    }
    busy = false
    return cv.toDataURL('image/png')
  }

  // --- by hand
  let hero = params.get('hero') ?? 'ember', pose = 'idle', yaw = 20, pitch = 6, dist = 4.2, close = false, t = 0
  const bar = document.createElement('div')
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;padding:8px;display:flex;flex-wrap:wrap;gap:6px;background:#10131acc;z-index:5'
  const button = (text: string, fn: () => void): void => {
    const b = document.createElement('button')
    b.textContent = text
    b.style.cssText = 'font:12px system-ui;padding:5px 9px;background:#263041;color:#e8eef6;border:1px solid #41506a;border-radius:4px;cursor:pointer'
    b.onclick = fn
    bar.appendChild(b)
  }
  for (const id of actors.keys()) button(id.toUpperCase(), () => ((hero = id), (t = 0)))
  for (const p of [...Object.keys(POSES), 'light0', 'light1', 'light2', 'light3', 'heavy', 'launcher']) button(p, () => ((pose = p), (t = 0)))
  button('CLOSE-UP', () => (close = !close))
  document.body.appendChild(bar)
  const el = renderer.domElement
  let drag = false
  el.addEventListener('pointerdown', () => (drag = true))
  window.addEventListener('pointerup', () => (drag = false))
  window.addEventListener('pointermove', e => {
    if (!drag) return
    yaw -= e.movementX * 0.5
    pitch = Math.max(-20, Math.min(80, pitch + e.movementY * 0.4))
  })
  el.addEventListener('wheel', e => (dist = Math.max(0.6, Math.min(9, dist * (e.deltaY < 0 ? 0.9 : 1.1)))))
  window.addEventListener('resize', () => renderer.setSize(window.innerWidth, window.innerHeight))
  probe.ready = true
  if (params.has('capture')) return
  let last = performance.now()
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000)
    last = now
    if (busy) return
    t += dt
    for (const [id, r] of roots) r.visible = id === hero
    const s = POSES[pose]
    const a = actors.get(hero)!
    if (s) {
      a.setForce(s.force ?? null)
      a.drive({ ...BASE, ...s.i }, dt, {})
    } else if (t > 0.9) {
      t = 0
    } else play(hero, `${pose}@${Math.min(1, t / 0.9)}`, undefined)
    camera.aspect = window.innerWidth / window.innerHeight
    aim(hero, close ? { hero, at: [0, 1.46, 0], dist: 1.5, yaw, pitch } : { hero, yaw, pitch, dist })
    renderer.render(scene, camera)
    probe.frames += 1
  })
}
