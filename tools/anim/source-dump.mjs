// Dev only: dump a CMU trial's own skeleton (bone start/end, metres, y up) over its best gait cycle, for the
// anim lab's source view (?lab=anim&compare=TRIAL&clip=NAME). No retargeting, smoothing or loop closing.
// Usage: node tools/anim/source-dump.mjs 09_09   -> tools/mocap/09_09.src.json (git-ignored cache)
import { writeFileSync } from 'node:fs'
import { fk, parseAmc, parseAsf } from './cmu.mjs'
import { bestCycle, track } from './survey.mjs'

for (const trial of process.argv.slice(2)) {
  const skel = parseAsf(`tools/mocap/${trial.split('_')[0]}.asf`)
  const motion = parseAmc(`tools/mocap/${trial}.amc`)
  const c = bestCycle(track(skel, motion), 120)
  const names = [...fk(skel, motion[c.a]).keys()].filter(n => n !== 'root')
  const frames = []
  for (let i = c.a; i < c.b; i++) {
    const p = fk(skel, motion[i])
    const r = p.get('root').start
    frames.push({ root: [r.x, r.y, r.z].map(v => +v.toFixed(4)), bones: names.map(n => [...p.get(n).start.toArray(), ...p.get(n).end.toArray()].map(v => +v.toFixed(4))) })
  }
  writeFileSync(`tools/mocap/${trial}.src.json`, JSON.stringify({ trial, fps: 120, a: c.a, b: c.b, speed: c.speed, names, frames }))
  console.log(`${trial}: frames ${c.a}-${c.b}, ${c.speed.toFixed(2)} m/s, ${names.length} bones`)
}
