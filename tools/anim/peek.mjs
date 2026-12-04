import { parseAsf, parseAmc, summary, fk } from './cmu.mjs'
const [trial] = process.argv.slice(2)
const s = trial.split('_')[0]
const skel = parseAsf(`tools/mocap/${s}.asf`)
const mo = parseAmc(`tools/mocap/${trial}.amc`)
console.log(trial, 'frames', mo.length)
const p = fk(skel, mo[0])
const h = p.get('lfemur').start.clone().sub(p.get('rfemur').start)
console.log('hips L-R', h.toArray().map(v=>v.toFixed(2)).join(','), 'lfoot end', p.get('lfoot').end.toArray().map(v=>v.toFixed(2)).join(','))
console.log(summary(skel, mo))
