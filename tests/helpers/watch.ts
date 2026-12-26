// The whole picture of the watch mode and of a replay without a graphics card: the fight, the director or the script, the eyes, and
// the travelling camera, frame by frame, as render/app.ts runs them. It says what a viewer sees.
import * as THREE from 'three/webgpu'
import { CameraRig } from '../../src/render/camera'
import { Cine } from '../../src/render/cine/cine'
import { writeScript } from '../../src/render/cine/script'
import { playTape } from '../../src/render/cine/tape'
import { Director } from '../../src/render/director'
import { Dive } from '../../src/render/dive'
import { Glide } from '../../src/render/glide'
import { Steady } from '../../src/render/steady'
import { Keeper } from '../../src/render/vantage'
import { Pov } from '../../src/render/pov'
import { ACT } from '../../src/sim/fighter'
import { NO_INPUT } from '../../src/sim/input'
import { raycast, terrainAt } from '../../src/sim/physics/geom'
import { createWorld, step, type World, type WorldSetup } from '../../src/sim/world'

export type Seen = { frames: number; good: number; both: number; blind: { t: number; tick: number; sec: number; kind: string; why: string; travel: boolean }[]; kinds: Record<string, [number, number]>; cuts: number; sec: number; whys: Record<string, number>; /** jerks of the lens: what moved, how much, in which shot */ jerks: { t: number; tick: number; kind: string; turn: number; move: number; subject: number; note: string }[]; /** mean change of speed of lens and subject on the screen */ pan: number; race: number; size: number; runs: string[]; by: Record<string, number[]>; all: Record<string, number[]>; sp: Record<string, number[]>; rough: { turn: number; move: number; subject: number } }

/** pictures per second, as on a real screen */
const FPS = 60

/** one picture, for tests of single moments */
export type Frame = { w: World; cam: THREE.PerspectiveCamera; kind: string; eyes: number; time: number; at: (i: number, out: THREE.Vector3) => THREE.Vector3 }

export async function watch(setup: WorldSetup, sec: number, replay = false, each?: (f: Frame) => void): Promise<Seen> {
  const w = createWorld(setup)
  let r = (setup.seed ?? 1) * 7919
  const rnd = (): number => (r = (r * 16807) % 2147483647) / 2147483647
  const rig = new CameraRig(16 / 9), cam = rig.camera
  const pov = new Pov(rig, { headless: -1, sizeOf: () => 1, headOf: () => false, chestOf: () => false, fearOf: () => null, handsOf: () => null, lensAt: () => {} } as never)
  const d = replay ? await playTape({ setup, hash: '', ticks: 12 * 3600 - 300 }).then(tp => new Cine(tp, writeScript(tp, 'full'))) : new Director(rnd)
  const cine = replay ? (d as Cine) : null
  const dive = new Dive()
  const glide = new Glide(), keeper = new Keeper(), steady = new Steady(), subj3 = new THREE.Vector3()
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
  const s: Seen = { frames: 0, good: 0, both: 0, blind: [], kinds: {}, cuts: 0, sec: 0, whys: {}, jerks: [], rough: { turn: 0, move: 0, subject: 0 }, pan: 0, race: 0, size: 0, runs: [], by: {}, all: {}, sp: {} }
  const pd = new THREE.Vector3(), pp = new THREE.Vector3(), d1 = new THREE.Vector3(), p1 = new THREE.Vector3(), nd = new THREE.Vector3(), dd = new THREE.Vector3(), dp = new THREE.Vector3(), sub = new THREE.Vector2(), s1 = new THREE.Vector2(), ds = new THREE.Vector2(), sv = new THREE.Vector2()
  let still = 0, rn = 0, lastKind = '', subId = -1
  const a = new THREE.Vector3(), b = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Vector3(), povAt = new THREE.Vector3()
  let acc = 0, dark: Seen['blind'][number] | null = null
  const dt = 1 / FPS
  for (let k = 0; k < sec * FPS; k++) {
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
    const into = dive.step(d, w), inside = into === 'ready' || into === 'in'
    if (into === 'ready') {
      pov.stop()
      dive.again(cam)
    } else if (d.pov) {
      pov.update(d.eyes ? 'eyes' : 'play', w, d.who, at(d.who, povAt), dt, clear, at, floor, 0.5)
      d.adopt(cam)
    } else pov.stop()
    if (into !== 'none') {
      glide.reset()
      steady.reset()
      keeper.reset()
    }
    if (cine && cine.fade > 0.96) glide.reset()
    const duel = w.fighters.filter(f => f.clone === 0).length === 2
    at(d.shot.a, a)
    at(d.shot.b, b)
    if (duel) a.add(b).multiplyScalar(0.5)
    const mine = d.pov && d.eyes ? d.who : -1, held = d.held, spot = !d.pov ? d.sight(w) : null
    if (cine && cine.fade > 0.96) keeper.reset()
    keeper.pass(dt)
    keeper.patience = d.patient ? 1e9 : 0.3
    if (d.patient && d.snap) glide.reset()
    steady.calm = d.patient
    const kp = `${d.cuts} ${d.pov ? (d.eyes ? 'e' : 'p') + d.who : ''}`
    const key = held || inside ? kp : keeper.before(w, at, d.shot.a, d.shot.b, mine, kp, dt, cam, clear, floor)
    if (!inside) glide.apply(cam, a, key, dt, hard, floor, keeper.snap)
    if (held || inside) keeper.reset()
    else keeper.after(w, at, d.shot.a, d.shot.b, keeper.age < 0 ? mine : -1, keeper.age < 0 ? spot : null, dt, cam, clear, mine < 0 || glide.moving || keeper.age >= 0)
    if (glide.cut) steady.reset()
    at(keeper.age >= 0 ? keeper.who : d.shot.a === mine ? d.shot.b : d.shot.a, subj3).y += 1
    if (spot && keeper.age < 0) subj3.copy(spot)
    else if (keeper.age < 0) d.middle(subj3)
    if (!inside) steady.apply(cam, subj3, mine >= 0 && keeper.age < 0 && !glide.moving, dt, floor)
    dive.keep(cam)
    if (cine && cine.fade > 0.5) {
      still = 0
      continue
    }
    cam.updateMatrixWorld()
    each?.({ w, cam, at, time: d.time, eyes: keeper.age < 0 ? mine : -1, kind: keeper.age >= 0 ? 'KEEP' : cine ? cine.cut?.kind ?? '' : d.shot.kind })
    // --- how steady is it? the change of the speed from one frame to the next
    {
      const kd = keeper.age >= 0 ? 'KEEP' : d.pov ? (d.eyes ? 'eyes' : 'play') : d.shot.kind
      cam.getWorldDirection(nd)
      at(d.shot.a === mine ? d.shot.b : d.shot.a, q).y += 1
      q.project(cam)
      const seen = Math.abs(q.x) < 1 && Math.abs(q.y) < 1 && q.z < 1, id = d.shot.a === mine ? d.shot.b : d.shot.a
      dd.copy(nd).sub(pd)
      dp.copy(cam.position).sub(pp)
      ds.set(q.x * cam.aspect, q.y).sub(sub)
      if (inside || glide.cut || steady.cut) still = 0
      else { s.pan += (nd.angleTo(pd) * 180) / Math.PI; s.race += dp.length(); { const q3 = (s.by[kd] ??= [0, 0, 0]); q3[0]!++; q3[1]! += (nd.angleTo(pd) * 180) / Math.PI; q3[2]! += dp.length(); (s.all[kd] ??= []).push((nd.angleTo(pd) * 180 * 60) / Math.PI); (s.sp[kd] ??= []).push(Math.hypot(w.fighters[d.shot.a]!.vel.x, w.fighters[d.shot.a]!.vel.y, w.fighters[d.shot.a]!.vel.z) * d.time) } if (nd.angleTo(pd) * 57.3 * FPS > 60) s.size++ }
      if (kd !== lastKind) s.runs.push(`${(k / FPS).toFixed(0)}:${kd}`)
      if (process.env.TRACE && k / FPS > +process.env.TRACE && k / FPS < +process.env.TRACE + 0.9) process.stderr.write(`@@T ${(k / FPS).toFixed(2)} ${w.tick} ${kd}${glide.moving ? '~' : ''} yaw ${((Math.atan2(-nd.x, -nd.z) * 180) / Math.PI).toFixed(2)} pit ${((Math.asin(nd.y) * 180) / Math.PI).toFixed(2)} d ${dd.length().toFixed(4)} sub ${q.x.toFixed(2)},${q.y.toFixed(2)} L ${cam.position.distanceTo(at(id, dp.clone())).toFixed(1)} ${w.fighters.map(f => `${f.state}${f.hitstop > 0 ? 'H' : ''} ${f.vel.x.toFixed(0)},${f.vel.y.toFixed(0)},${f.vel.z.toFixed(0)}`).join(' / ')}\n`)
      if (still > 1) {
        const turn = (dd.distanceTo(d1) * 180) / Math.PI, move = dp.distanceTo(p1), subj = seen && still > 2 && id === subId ? ds.distanceTo(sv) : 0
        s.rough.turn += turn
        s.rough.move += move
        s.rough.subject += subj
        rn++
        if (turn > 0.5 || move > 0.12) s.jerks.push({ t: k / FPS, tick: w.tick, kind: kd + (glide.moving ? '~' : '') + (kd !== lastKind ? '*' : ''), turn, move, subject: subj, note: w.fighters.slice(0, 2).map(f => `${f.state}${f.hitstop > 0 ? 'H' : ''}${f.act === ACT.DEAD ? 'D' : ''}${f.crit || ''}`).join('/') })
      }
      s1.copy(sub)
      sv.copy(ds)
      sub.set(q.x * cam.aspect, q.y)
      subId = id
      d1.copy(dd)
      p1.copy(dp)
      pd.copy(nd)
      pp.copy(cam.position)
      still++
      lastKind = kd
    }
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
    // in his flight his own arms and legs are the picture (dive.ts)
    if (inside) n = Math.max(n, 1)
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
      const w0 = `${kind}${glide.moving ? '~' : ''}:${why.join('+')}`
      s.whys[w0] = (s.whys[w0] ?? 0) + 1
      dark ??= { t: s.sec, tick: w.tick, sec: 0, kind, why: why.join(), travel: glide.moving }
      dark.sec += dt
    } else if (dark) {
      if (dark.sec > 0.35) s.blind.push(dark)
      dark = null
    }
  }
  s.cuts = d.cuts
  for (const q of ['turn', 'move', 'subject'] as const) s.rough[q] /= Math.max(1, rn)
  return s
}
export const report = (n: string, s: Seen): string => `@@ ${n}: ${s.sec.toFixed(0)}s good ${((100 * s.good) / s.frames).toFixed(1)}% both ${((100 * s.both) / s.frames).toFixed(1)}% cut every ${(s.sec / Math.max(1, s.cuts)).toFixed(1)}s blind ${s.blind.length} (${s.blind.reduce((a, b) => a + b.sec, 0).toFixed(1)}s, longest ${Math.max(0, ...s.blind.map(b => b.sec)).toFixed(1)}s) | ${Object.entries(s.kinds).map(([k, [a, b]]) => `${k} ${a}/${b}`).join(' ')}`
