// ?lab=forms: the power-up forms on a bare floor, for stills. Nothing moves by itself: a script (or the console) steps it.
// URL: &set=ember:1,ember:2,tide:4  one fighter per entry with its form level, side by side
//      &bare  no fire, dust and light around them: only the body and its parts
// Hook: window.__lab = { world, run(ticks, intents), cam(x,y,z, tx,ty,tz), draw() }
import * as THREE from 'three/webgpu'
import { FighterViews, type Prev } from '../render/fighters'
import { hub } from '../render/fx/hub'
import { Atmosphere } from '../render/atmosphere'
import { Post } from '../render/post'
import { initialTier, TIERS } from '../render/quality'
import { layerOf } from '../sim/abilities/forms'
import { NO_INPUT, type Intent } from '../sim/input'
import type { HeroId } from '../sim/movement/tuning'
import { createWorld, DT, step } from '../sim/world'
import { terrainAt } from '../sim/physics/geom'

export async function startFormLab(probe: { ready: boolean; backend: string; frames: number }, forceWebGL: boolean): Promise<void> {
  const q = new URLSearchParams(location.search)
  const { tier } = initialTier(q)
  const set = (q.get('set') ?? 'ember:1,ember:2,ember:3,ember:4').split(',').map(s => s.split(':') as [string, string | undefined])
  const gap = Number(q.get('gap') ?? 2.8)
  const world = createWorld({ seed: 1, killLimit: 0, map: q.get('map') ?? 'greybox', fighters: set.map(([hero], i) => ({ hero: hero as HeroId, team: i, spawn: i })) } as never)
  const renderer = new THREE.WebGPURenderer({ antialias: TIERS[tier].antialias, forceWebGL })
  renderer.setSize(window.innerWidth, window.innerHeight)
  renderer.shadowMap.enabled = TIERS[tier].shadows
  document.getElementById('app')!.appendChild(renderer.domElement)
  await renderer.init()
  probe.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? 'webgpu' : 'webgl2'
  const scene = new THREE.Scene()
  const sky = new Atmosphere(scene, (q.get('mood') as 'golden' | null) ?? 'golden', TIERS[tier])
  const camera = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 40), window.innerWidth / window.innerHeight, 0.08, 1500)
  const ground = terrainAt(world.geo.hf, 0, 0)?.h ?? 0
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x9a9088, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = ground + 0.005
  floor.receiveShadow = true
  scene.add(floor)
  const views = new FighterViews(world)
  scene.add(views.group)
  if (q.has('bare')) hub().group.visible = false
  world.fighters.forEach((f, i) => {
    f.pos.x = (i - (set.length - 1) / 2) * gap
    f.pos.z = 0
    f.pos.y = ground
    f.facing = 0
    f.formHp = layerOf(f.hero) * Number(set[i]![1] ?? 0)
  })
  const post = new Post(renderer, scene, camera, tier)
  const prev: Prev[] = []
  const target = new THREE.Vector3(0, ground + 1, 0)
  const look = new THREE.Vector3()
  const run = (n: number, by: Record<number, Partial<Intent>> = {}, every = 2): void => {
    for (let k = 0; k < n; k += every) {
      for (let j = 0; j < every; j++) {
        world.fighters.forEach((f, i) => (prev[i] = { x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing, ahead: f.ahead }))
        step(world, world.fighters.map((_, i) => ({ ...NO_INPUT, ...by[i] })))
        views.onEvents(world.events)
      }
      views.update(world, prev, 1, DT * every, camera.quaternion, camera.position)
      hub().end(DT * every)
    }
  }
  const lab = {
    world, views, scene, renderer, camera, ground,
    run,
    cam: (x: number, y: number, z: number, tx: number, ty: number, tz: number): void => {
      camera.position.set(x, ground + y, z)
      camera.lookAt(tx, ground + ty, tz)
      camera.updateMatrixWorld()
      target.set(tx, ground + ty, tz)
    },
    /** One picture. grab: also returns it as a data URL (much faster than a page screenshot). */
    draw: async (grab = false): Promise<(number | string)[]> => {
      camera.getWorldDirection(look)
      look.y = 0
      sky.follow(target, look.normalize())
      renderer.info.autoReset = false
      renderer.info.reset()
      post.render(DT)
      probe.frames++
      const url = grab ? renderer.domElement.toDataURL('image/png') : ''
      await new Promise(r => requestAnimationFrame(r))
      const r = renderer.info.render as unknown as { drawCalls: number; triangles: number }
      return grab ? [r.drawCalls, r.triangles, url] : [r.drawCalls, r.triangles]
    },
  }
  lab.cam(0, 1.6, 7, 0, 1.1, 0)
  ;(window as unknown as { __lab: typeof lab }).__lab = lab
  await new Promise(r => setTimeout(r, 1500)) // the hero models load by themselves
  run(4)
  await lab.draw()
  probe.ready = true
}
