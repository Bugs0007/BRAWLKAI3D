// The whole picture of the watch mode and of a replay without a graphics card: the fight, the director or the script, the eyes, and
// the travelling camera, frame by frame, as render/app.ts runs them. It says what a viewer sees.
import * as THREE from 'three/webgpu'
import { CameraRig } from '../../src/render/camera'
import { Cine } from '../../src/render/cine/cine'
import { writeScript } from '../../src/render/cine/script'
import { playTape } from '../../src/render/cine/tape'
import { Director } from '../../src/render/director'
import { Glide } from '../../src/render/glide'
import { Keeper } from '../../src/render/vantage'
import { Pov } from '../../src/render/pov'
import { ACT } from '../../src/sim/fighter'
import { NO_INPUT } from '../../src/sim/input'
import { raycast, terrainAt } from '../../src/sim/physics/geom'
import { createWorld, step, type WorldSetup } from '../../src/sim/world'

export type Seen = { frames: number; good: number; both: number; blind: { t: number; tick: number; sec: number; kind: string; why: string; travel: boolean }[]; kinds: Record<string, [number, number]>; cuts: number; sec: number }

export async function watch(setup: WorldSetup, sec: number, replay = false): Promise<Seen> {
  const w = createWorld(setup)
  let r = (setup.seed ?? 1) * 7919
  const rnd = (): number => (r = (r * 16807) % 2147483647) / 2147483647
  const rig = new CameraRig(16 / 9), cam = rig.camera
  const pov = new Pov(rig, { headless: -1, sizeOf: () => 1, headOf: () => false } as never)
  const d = replay ? await playTape({ setup, hash: '', ticks: 12 * 3600 - 300 }).then(tp => new Cine(tp, writeScript(tp, 'full'))) : new Director(rnd)
  const cine = replay ? (d as Cine) : null
  const glide = new Glide(), keeper = new Keeper()
  const clear = (o: THREE.Vector3, dir: THREE.Vector3, max: number): number => {
    const t = raycast(w.geo, o, dir, max)
    return t < 0 ? max : t
  }
  const bare = { hf: w.geo.hf, obbs: [] as typeof w.geo.obbs }
  const hard = (o: THREE.Vector3, dir: THREE.Vector3, max: number): number => {
    bare.hf = w.geo.hf
    const t = raycast(bare, o, dir, max)
    return t < 0 ? max : t
  }
  const floor = (x: number, z: number): number => terrainAt(w.geo.hf, x, z)?.h ?? -60
  let alpha = 0
  const prev = w.fighters.map(f => ({ ...f.pos }))
  const at = (i: number, out: THREE.Vector3): THREE.Vector3 => {
    const f = w.fighters[i]!, p = prev[i] ?? f.pos
    return out.set(p.x + (f.pos.x - p.x) * alpha, p.y + (f.pos.y - p.y) * alpha, p.z + (f.pos.z - p.z) * alpha)
  }
  const tick = (): void => {
    w.fighters.forEach((f, i) => (prev[i] = { ...f.pos }))
    step(w, w.fighters.map(() => NO_INPUT))
  }
  const s: Seen = { frames: 0, good: 0, both: 0, blind: [], kinds: {}, cuts: 0, sec: 0 }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3(), povAt = new THREE.Vector3()
  let acc = 0, dark: Seen['blind'][number] | null = null
  const dt = 1 / 30
  for (let k = 0; k < sec * 30; k++) {
    if (cine) {
      cine.pace(w.tick, dt)
      for (let n = cine.skip; n > 0; n--) tick()
      cine.skip = 0
      if (cine.done) break
    }
    for (acc += dt * 60 * d.time; acc >= 1; acc--) {
      tick()
      d.onEvents(w.events, w)
      keeper.onEvents(w.events)
    }
    alpha = acc
    d.update(w, at, dt, cam, clear, floor, hard)
    if (d.pov) {
      pov.update(d.eyes ? 'eyes' : 'play', w, d.who, at(d.who, povAt), dt, clear, at, floor, 0.5)
      d.adopt(cam)
    } else pov.stop()
    if (cine && cine.fade > 0.96) glide.reset()
    const duel = w.fighters.filter(f => f.clone === 0).length === 2
    at(d.shot.a, a)
    at(d.shot.b, b)
    if (duel) a.add(b).multiplyScalar(0.5)
    const mine = d.pov && d.eyes ? d.who : -1, spot = !d.pov ? d.sight(w) : null
    if (cine && cine.fade > 0.96) keeper.reset()
    keeper.pass(dt)
    const key = keeper.before(w, at, d.shot.a, d.shot.b, mine, `${d.cuts} ${d.pov ? (d.eyes ? 'e' : 'p') + d.who : ''}`, dt, cam, clear, floor)
    glide.apply(cam, a, key, dt, hard, floor, keeper.snap)
    keeper.after(w, at, d.shot.a, d.shot.b, keeper.age < 0 ? mine : -1, keeper.age < 0 ? spot : null, dt, cam, clear, mine < 0 || glide.moving || keeper.age >= 0)
    if (cine && cine.fade > 0.5) continue
    cam.updateMatrixWorld()
    // --- what is in the picture
    const why: string[] = []
    const sees = (i: number): boolean => {
      const f = w.fighters[i]!
      if (f.act === ACT.DEAD && f.corpse === 0 && f.born !== 1) return false
      at(i, q).y += 1
      const l = v.copy(q).sub(cam.position).length()
      const free = clear(cam.position, v.divideScalar(l || 1), l) >= l - 0.8
      q.project(cam)
      const inside = Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97 && q.z < 1
      const big = 1.8 / (l * 2 * Math.tan((cam.fov * Math.PI) / 360)) > 0.028
      if (!inside) why.push('out')
      else if (!free) why.push('wall')
      else if (!big) why.push('far')
      return inside && free && big
    }
    // his own eyes: the enemy counts
    const own = keeper.age < 0 ? mine : -1
    const list = [d.shot.a, d.shot.b].filter((i, n, l) => i !== own && l.indexOf(i) === n)
    let n = list.filter(sees).length
    if (n === 0 && spot && keeper.age < 0) {
      // two dragons fight: they are the picture
      q.copy(spot).project(cam)
      if (Math.abs(q.x) < 0.97 && Math.abs(q.y) < 0.97 && q.z < 1) n = 1
    }
    const kind = keeper.age >= 0 ? 'KEEP' : d.pov ? (d.eyes ? 'eyes' : 'play') : cine ? (cine as unknown as { script: { cuts: { kind: string }[] }; i: number }).script.cuts[(cine as unknown as { i: number }).i]!.kind : d.shot.kind
    s.frames++
    s.sec += dt
    const K = (s.kinds[kind] ??= [0, 0])
    K[0]++
    if (n > 0) s.good++
    else K[1]++
    if (n > 1 || (own >= 0 && n > 0)) s.both++
    if (n === 0) {
      dark ??= { t: s.sec, tick: w.tick, sec: 0, kind, why: why.join(), travel: glide.moving }
      dark.sec += dt
    } else if (dark) {
      if (dark.sec > 0.35) s.blind.push(dark)
      dark = null
    }
  }
  s.cuts = d.cuts
  return s
}
export const report = (n: string, s: Seen): string => `@@ ${n}: ${s.sec.toFixed(0)}s good ${((100 * s.good) / s.frames).toFixed(1)}% both ${((100 * s.both) / s.frames).toFixed(1)}% cut every ${(s.sec / Math.max(1, s.cuts)).toFixed(1)}s blind ${s.blind.length} (${s.blind.reduce((a, b) => a + b.sec, 0).toFixed(1)}s, longest ${Math.max(0, ...s.blind.map(b => b.sec)).toFixed(1)}s) | ${Object.entries(s.kinds).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(' ')}`
