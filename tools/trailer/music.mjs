// Dev: the music of the trailer, made by the game's own score (src/audio/music.ts). node tools/trailer/music.mjs plan.json out.wav [url]
import { chromium } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'
const [plan, out, url = 'http://localhost:4186'] = process.argv.slice(2)
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined })
const p = await b.newPage()
p.on('pageerror', e => console.log('ERR', e.message))
await p.route('**/x.html', r => r.fulfill({ contentType: 'text/html', body: '<p>' }))
await p.goto(url + '/x.html')
const data = await p.evaluate(async P => {
  const [{ Synth }, { Music }] = [await import('/src/audio/synth.ts'), await import('/src/audio/music.ts')]
  const R = 48000, BAR = 60 / 144 * 4, STEP = BAR / 16, len = P.bars.length * BAR + P.tail
  const ctx = new OfflineAudioContext(2, Math.ceil(len * R), R)
  const s = new Synth(ctx), bus = ctx.createGain(), comp = ctx.createDynamicsCompressor()
  bus.gain.value = 0.8
  comp.threshold.value = -12; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.2
  bus.connect(comp).connect(ctx.destination)
  const m = new Music(s, bus)
  P.bars.forEach((q, i) => {
    if (!q) return
    const [part, bar, heat, from = 0, to = 16] = q
    for (let k = from; k < to; k++) { m.heat = m.intensity = heat; m.play((part * 8 + bar) * 16 + k, i * BAR + k * STEP) }
  })
  for (const [k, bar, step, gain, semi = 0, dur = 0, pan = 0, lp = 0] of P.notes) m.note(k, bar * BAR + step * STEP, gain, semi, dur, pan, lp)
  const a = await ctx.startRendering()
  const L = a.getChannelData(0), Q = a.getChannelData(1), o = new Int16Array(L.length * 2)
  let top = 0
  for (let i = 0; i < L.length; i++) top = Math.max(top, Math.abs(L[i]), Math.abs(Q[i]))
  for (let i = 0; i < L.length; i++) { o[i * 2] = L[i] / top * 31000; o[i * 2 + 1] = Q[i] / top * 31000 }
  let str = ''; const u = new Uint8Array(o.buffer)
  for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode(...u.subarray(i, i + 32768))
  return btoa(str)
}, JSON.parse(readFileSync(plan, 'utf8')))
const pcm = Buffer.from(data, 'base64'), h = Buffer.alloc(44)
h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22)
h.writeUInt32LE(48000, 24); h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40)
writeFileSync(out, Buffer.concat([h, pcm]))
await b.close()
