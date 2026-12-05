// Download the CMU motion capture trials that tools/anim/bake.mjs uses into tools/mocap/ (git-ignored cache).
// Usage: node tools/anim/fetch-mocap.mjs        (skips files already there)
// Only needed to re-bake clips: the baked public/anims/*.json are committed.
// CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu: free to use (see THIRD-PARTY-NOTICES.md).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '..', 'mocap')
mkdirSync(out, { recursive: true })
const trials = [...new Set([...readFileSync(join(here, 'bake.mjs'), 'utf8').matchAll(/'(\d+_\d+)'/g)].map(m => m[1]))].sort()
const subjects = [...new Set(trials.map(t => t.split('_')[0]))]
const files = [...subjects.map(s => [`${s}.asf`, `${s}/${s}.asf`]), ...trials.map(t => [`${t}.amc`, `${t.split('_')[0]}/${t}.amc`])]
let got = 0
for (const [name, path] of files) {
  const dest = join(out, name)
  if (existsSync(dest)) continue
  const res = await fetch(`http://mocap.cs.cmu.edu/subjects/${path}`)
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`)
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
  got++
  console.log('got', name)
}
console.log(`${trials.length} trials, ${subjects.length} skeletons; ${got} downloaded, ${files.length - got} already there`)
