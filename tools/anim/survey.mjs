// Survey CMU locomotion trials: for each trial, find the steadiest straight 2-step cycle and report
// its true ground speed (root travel), cadence, flight share and path straightness.
// Usage: node tools/anim/survey.mjs 09_01 16_35 ...   (files in tools/mocap/, git-ignored)
import { existsSync } from 'node:fs'
import { fk, parseAmc, parseAsf } from './cmu.mjs'

/** Per frame: root xz (m), foot ball heights (m). */
export function track(skel, motion) {
  return motion.map(fr => {
    const p = fk(skel, fr)
    const r = p.get('root').start
    return { x: r.x, z: r.z, y: r.y, lf: Math.min(p.get('ltoes').end.y, p.get('lfoot').end.y), rf: Math.min(p.get('rtoes').end.y, p.get('rfoot').end.y) }
  })
}

/** Foot strikes: frames where a foot comes down to the ground after a swing (debounced 0.2 s). */
export function strikes(tr, key = 'lf', fps = 120) {
  const ys = tr.map(t => t[key])
  const sorted = [...ys].sort((a, b) => a - b)
  const low = sorted[Math.floor(sorted.length * 0.1)]
  const out = []
  let up = false
  for (let i = 1; i < ys.length; i++) {
    if (ys[i] > low + 0.07) up = true
    if (up && ys[i] < low + 0.03 && (!out.length || i - out[out.length - 1] > fps * 0.2)) {
      out.push(i)
      up = false
    }
  }
  return out
}

/** Best cycle [a, b): between two left strikes, highest straightness, steady speed. */
export function bestCycle(tr, fps = 120) {
  const s = strikes(tr, 'lf', fps)
  const rs = strikes(tr, 'rf', fps)
  let best = null
  for (let k = 0; k + 1 < s.length; k++) {
    const a = s[k], b = s[k + 1]
    if (rs.filter(r => r > a && r < b).length !== 1) continue
    if (b - a < fps * 0.4 || b - a > fps * 1.6) continue
    const dx = tr[b].x - tr[a].x, dz = tr[b].z - tr[a].z
    const chord = Math.hypot(dx, dz)
    let path = 0
    for (let i = a + 1; i <= b; i++) path += Math.hypot(tr[i].x - tr[i - 1].x, tr[i].z - tr[i - 1].z)
    const straight = chord / Math.max(1e-6, path)
    const speed = chord / ((b - a) / fps)
    // speed of the next cycle, to prefer steady (not accelerating) running
    let steady = 1
    if (k + 2 < s.length) {
      const c = s[k + 2]
      const sp2 = Math.hypot(tr[c].x - tr[b].x, tr[c].z - tr[b].z) / ((c - b) / fps)
      steady = 1 - Math.min(1, Math.abs(sp2 - speed) / speed)
    }
    const ys = tr.map(t => Math.min(t.lf, t.rf)).sort((x, y) => x - y)
    const low = ys[Math.floor(ys.length * 0.05)]
    let air = 0
    for (let i = a; i < b; i++) if (tr[i].lf > low + 0.05 && tr[i].rf > low + 0.05) air++
    const score = straight * steady
    if (!best || score > best.score) best = { a, b, speed, cadence: (2 * 60 * fps) / (b - a), straight, steady, flight: air / (b - a), score }
  }
  return best
}

if (process.argv[1]?.endsWith('survey.mjs')) {
  for (const t of process.argv.slice(2)) {
    const subj = t.split('_')[0]
    if (!existsSync(`tools/mocap/${t}.amc`)) continue
    const skel = parseAsf(`tools/mocap/${subj}.asf`)
    const tr = track(skel, parseAmc(`tools/mocap/${t}.amc`))
    const c = bestCycle(tr)
    if (!c) { console.log(`${t.padEnd(7)} no cycle`); continue }
    console.log(`${t.padEnd(7)} frames ${String(c.a).padStart(4)}-${String(c.b).padEnd(4)} speed ${c.speed.toFixed(2)} m/s  cadence ${c.cadence.toFixed(0)}/min  flight ${(c.flight * 100).toFixed(0)}%  straight ${c.straight.toFixed(3)}  steady ${c.steady.toFixed(2)}  (len ${tr.length})`)
  }
}
