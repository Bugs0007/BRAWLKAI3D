// Bake the CMU clips into public/anims/*.json (rig-independent bone frames).
// Usage: node tools/anim/bake.mjs
// Source frames are at 120 fps; ranges were picked with tools/anim/peek.mjs.
import { mkdirSync, writeFileSync } from 'node:fs'
import { Quaternion } from 'three'
import { bake, BONES, parseAmc, parseAsf } from './cmu.mjs'

const FPS = 30
// name, trial, start, end (120 fps frames), loop. For loops the end is
// refined to the frame that best matches the start pose.
const CLIPS = [
  ['idle', '77_02', 0, 600, true, 60],
  ['run', '35_17', 0, 100, true],
  ['sprint', '09_01', 0, 110, true],
  ['jump', '16_01', 80, 165, false],
  ['land', '16_01', 165, 240, false],
  ['jump_fwd', '13_11', 170, 320, false],
  ['kick', '143_24', 250, 350, false],
  ['spin_kick', '88_06', 0, 150, false, 60],
  ['cartwheel', '49_06', 110, 420, false],
  ['backflip', '87_03', 100, 230, false, 60],
  // sixth value: source frame rate when it is not 120 (CMU subject 79 is 60 fps)
  ['walk', '16_15', 40, 184, true],
  ['crouch_idle', '136_09', 150, 330, true],
  ['crouch_walk', '136_09', 540, 760, true],
  ['fall', '82_02', 1204, 1252, false],
  ['getup', '139_16', 110, 480, false],
  ['hit', '76_03', 440, 600, false],
  ['ko', '90_18', 60, 300, false],
  ['victory', '79_69', 100, 240, false, 60],
  ['punch1', '143_23', 40, 115, false],
  ['punch2', '143_23', 118, 195, false],
  ['guard', '76_04', 0, 180, false],
  ['roll', '128_10', 50, 300, false],
  ['hard_land', '82_02', 1240, 1400, false],
]

function poseDist(a, b) {
  let d = 0
  for (let i = 0; i < a.length; i += 4) {
    const dot = Math.abs(a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3])
    d += 1 - Math.min(1, dot)
  }
  return d
}

mkdirSync('public/anims', { recursive: true })
const index = {}
for (const [name, trial, a0, b0, loop, srcFps = 120] of CLIPS) {
  const subj = trial.split('_')[0]
  const skel = parseAsf(`tools/mocap/${subj}.asf`)
  const motion = parseAmc(`tools/mocap/${trial}.amc`)
  const a = a0
  let b = b0 > 0 ? Math.min(b0, motion.length) : motion.length
  let clip = bake(skel, motion, a, b, FPS, srcFps)
  if (loop) {
    // find the end frame (at least 60% of the range) that best matches frame 0
    const f0 = clip.frames[0]
    let best = clip.frames.length
    let bestD = Infinity
    for (let k = Math.floor(clip.frames.length * 0.6); k < clip.frames.length; k++) {
      const d = poseDist(f0, clip.frames[k])
      if (d < bestD) {
        bestD = d
        best = k
      }
    }
    clip.frames = clip.frames.slice(0, best)
    clip.hip = clip.hip.slice(0, best)
    console.log(`${name}: loop ${best} frames, seam error ${bestD.toFixed(3)}`)
  }
  clip = { name, source: `CMU ${trial}`, loop, ...clip }
  writeFileSync(`public/anims/${name}.json`, JSON.stringify(clip))
  index[name] = { frames: clip.frames.length, loop, source: clip.source }
  console.log(`${name.padEnd(11)} ${trial.padEnd(7)} ${clip.frames.length} frames (${(clip.frames.length / FPS).toFixed(2)} s)`)
}
writeFileSync('public/anims/index.json', JSON.stringify({ fps: FPS, bones: BONES, clips: index }, null, 1))
void Quaternion
