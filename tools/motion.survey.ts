// The motion of the fighters as the game draws it, without a graphics card: the real sim, the real views (fighters.ts), the real models.
// It writes every joint of every frame to test-results/motion.json, and numbers for stiffness: how much of the time the body stands
// still, how hard it starts and stops (jerk), and jumps from one frame to the next.
//   SCENE=string|heavy|skills|air|rise|getup|hurt HERO=ember npx vitest run --config tools/vitest.survey.config.ts motion
// tools/motion.py draws a strip of figures from it.
import { readFileSync, writeFileSync } from 'node:fs'
import * as THREE from 'three/webgpu'
import { it } from 'vitest'
import '../tests/helpers/actors'
import { FighterViews } from '../src/render/fighters'
import { BTN, NO_INPUT, type Intent } from '../src/sim/input'
import { SLOT_KEYS } from '../src/sim/abilities/engine'
import { createWorld, step, type World } from '../src/sim/world'

// pictures are not needed: a canvas that draws nothing
const nothing: unknown = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 2048 * 2048) : nothing), apply: () => nothing, set: () => true })
;(globalThis as Record<string, unknown>).document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => nothing }), body: { classList: { contains: () => false } } }

const load = globalThis.fetch
globalThis.fetch = (async (q: RequestInfo | URL, o?: RequestInit) => (typeof q === 'string' && q.startsWith('/') && !q.startsWith('/models') ? new Response(readFileSync('public' + q)) : load(q, o))) as typeof fetch

const J = ['pelvis', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
const hero = process.env.HERO ?? 'ember', scene = process.env.SCENE ?? 'string'

type Play = { crit: number; gap: number; frames: number; act: (k: number, w: World) => [Intent, Intent] }
const tap = (k: number, at: number, b: number): Intent => ({ ...NO_INPUT, buttons: k >= at && k < at + 4 ? b : 0 })
const SCENES: Record<string, Play> = {
  string: { crit: 0, gap: 2.2, frames: 190, act: k => [{ ...NO_INPUT, buttons: k % 14 < 4 && k < 120 ? BTN.LIGHT : 0 }, NO_INPUT] },
  heavy: { crit: 0, gap: 2.5, frames: 120, act: k => [tap(k, 5, BTN.HEAVY), NO_INPUT] },
  skills: { crit: 0, gap: 7, frames: 420, act: k => [[4, 5, 6, 7, 0, 1].reduce((a, s, n) => (a.buttons ? a : tap(k, 5 + n * 70, SLOT_KEYS[s]!)), NO_INPUT), NO_INPUT] },
  // the same skills high up in the air: does he look like he stands on a glass plate?
  air: { crit: 0, gap: 7, frames: 420, act: k => [[4, 5, 6, 7, 0, 1].reduce((a, s, n) => (a.buttons ? a : tap(k, 5 + n * 70, SLOT_KEYS[s]!)), NO_INPUT), NO_INPUT] },
  rise: { crit: 1, gap: 1.7, frames: 260, act: k => [tap(k, 3, BTN.HEAVY), NO_INPUT] },
  getup: { crit: 1, gap: 1.7, frames: 200, act: (k, w) => [tap(k, 3, BTN.HEAVY), { ...NO_INPUT, buttons: w.fighters[1]!.crit > 0 && w.fighters[1]!.critT > 34 && k % 6 < 3 ? BTN.JUMP : 0 }] },
  floor: { crit: 1, gap: 1.7, frames: 230, act: (k, w) => [tap(k, 3, BTN.HEAVY), { ...NO_INPUT, buttons: w.fighters[1]!.crit === 2 && w.fighters[1]!.critT > 8 ? BTN.JUMP : 0 }] },
}

it('motion', async () => {
  const p = SCENES[scene]!, who = process.env.WHO ? Number(process.env.WHO) : scene === 'rise' || scene === 'getup' || scene === 'floor' ? 1 : 0
  const w = createWorld({ crit: p.crit, killLimit: 0, seed: Number(process.env.SEED ?? 3), map: process.env.MAP ?? 'greybox', fighters: [{ hero, bot: 0, team: 0, spawn: 0 }, { hero: scene === 'rise' || scene === 'getup' || scene === 'floor' ? hero : 'tide', bot: 0, team: 1, spawn: 1 }] })
  const views = new FighterViews(w)
  const [a, b] = w.fighters as [(typeof w.fighters)[0], (typeof w.fighters)[0]]
  for (let k = 0; k < 60; k++) step(w, [NO_INPUT, NO_INPUT])
  b.pos = { x: a.pos.x, y: a.pos.y, z: a.pos.z - p.gap }
  a.facing = a.aimYaw = 0
  b.facing = b.aimYaw = Math.PI
  for (let k = 0; k < 400 && !(views as unknown as { clips: unknown }).clips; k++) await new Promise(r => setTimeout(r, 10))
  await new Promise(r => setTimeout(r, 1500))
  const prev = (): { x: number; y: number; z: number; facing: number }[] => w.fighters.map(f => ({ x: f.pos.x, y: f.pos.y, z: f.pos.z, facing: f.facing }))
  // the clock of the page must go with the clock of the fight
  let clock = 1000
  performance.now = () => clock
  const frames: { t: number; state: string; ev: string[]; f: { p: number[]; act: number; hs: number; v: number[] }[] }[] = []
  const roots: number[][] = []
  const v = new THREE.Vector3(), vs = (views as unknown as { views: { anim: { bone(n: string): THREE.Object3D | undefined; state: string }; root: THREE.Group }[] }).views
  for (let k = -40; k < p.frames; k++) {
    if (scene === 'air' && (k + 70) % 70 === 0) for (const f of w.fighters) Object.assign(f.pos, { y: 14 }), Object.assign(f.vel, { x: 0, y: 0, z: 0 }), (f.state = 'air'), (f.grounded = false), (f.mana = 100)
    const pr = prev()
    step(w, k < 0 ? [NO_INPUT, { ...NO_INPUT, yaw: 32768 }] : p.act(k, w).map((q, n) => (n === 1 && !q.yaw ? { ...q, yaw: 32768 } : q)))
    clock += 1000 / 60
    views.onEvents(w.events)
    views.update(w, pr as never, 1, 1 / 60)
    views.group.updateMatrixWorld(true)
    if (k < 0) continue
    roots.push(vs[who]!.root.position.toArray())
    frames.push({
      t: k, state: vs[who]!.anim.state, ev: w.events.filter(e => e.f === who || e.src === who).map(e => e.kind),
      f: w.fighters.map((f, n) => ({ act: f.act, hs: f.hitstop, v: [f.vel.x, f.vel.y, f.vel.z, f.kbT, f.grounded ? 1 : 0].map(x => +x.toFixed(1)), p: J.flatMap(j => (vs[n]!.anim.bone(j) ? v.setFromMatrixPosition(vs[n]!.anim.bone(j)!.matrixWorld).toArray().map(x => +x.toFixed(4)) : [0, 0, 0])) })),
    })
  }
  // numbers: joints against the hips of the sim, so running does not count
  const sp: number[][] = []
  const loc = (k: number, j: number, c: number): number => frames[k]!.f[who]!.p[j * 3 + c]! - (c === 1 ? 0 : roots[k]![c]!)
  for (let k = 1; k < frames.length; k++) sp.push(J.map((_, j) => Math.hypot(...[0, 1, 2].map(c => loc(k, j, c) - loc(k - 1, j, c))) * 60))
  const mean = sp.map(q => q.reduce((x, y) => x + y, 0) / q.length)
  const jerk = sp.slice(1).map((q, k) => q.reduce((x, y, j) => x + Math.abs(y - sp[k]![j]!), 0) / q.length)
  const out = { hero, scene, joints: J, frames }
  writeFileSync('test-results/motion.json', JSON.stringify(out))
  const pct = (l: number[], q: number): string => [...l].sort((x, y) => x - y)[Math.floor(q * (l.length - 1))]!.toFixed(2)
  const states = frames.map(f => f.state).reduce<string[]>((l, s, k) => (l[l.length - 1]?.startsWith(s + '@') ? l : [...l, `${s}@${k}`]), [])
  writeFileSync('test-results/motion.txt', `${hero} ${scene}: still ${((100 * mean.filter(x => x < 1.2).length) / mean.length).toFixed(0)}%  speed med ${pct(mean, 0.5)} 90% ${pct(mean, 0.9)} max ${pct(mean, 1)}  change/frame med ${pct(jerk, 0.5)} 90% ${pct(jerk, 0.9)} max ${pct(jerk, 1)}\n${states.join(' ')}\n${mean.map((x, k) => `${k}:${x.toFixed(1)}`).join(' ')}\n${frames.filter(f => f.ev.length).map(f => f.t + ':' + f.ev.join('/')).join(' ')}\n`)
})
