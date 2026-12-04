// Frame-gap check: opens the built page, records requestAnimationFrame gaps
// for a few seconds and fails if any gap is over the limit.
// Usage: node tools/frame-gaps.mjs [url] [seconds] [limitMs]
// Needs `npm run preview` running (or pass a url). Headless numbers are a
// smoke test only: real numbers come from a headed run on the target PC.
import { chromium } from '@playwright/test'

const url = process.argv[2] ?? 'http://localhost:4173/?lab=move&quality=high'
const seconds = Number(process.argv[3] ?? 5)
const limit = Number(process.argv[4] ?? 30)

const browser = await chromium.launch({ headless: process.env.HEADED ? false : true, args: ['--enable-unsafe-webgpu'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
await page.goto(url)
await page.waitForFunction(() => window.__brawlkai?.frames > 30, null, { timeout: 20000 })
if (process.env.BOOM) await page.evaluate(() => { for (const t of [800, 2200, 3600]) setTimeout(() => window.__brawlkai.boom?.(), t) })
const r = await page.evaluate(
  secs =>
    new Promise(done => {
      const gaps = []
      let last = performance.now()
      const end = last + secs * 1000
      const tick = t => {
        gaps.push(t - last)
        last = t
        if (t < end) requestAnimationFrame(tick)
        else done({ gaps, backend: window.__brawlkai.backend })
      }
      requestAnimationFrame(tick)
    }),
  seconds,
)
await browser.close()
const g = r.gaps.slice(1).sort((a, b) => a - b)
const pct = p => g[Math.min(g.length - 1, Math.floor(g.length * p))].toFixed(1)
const over = g.filter(x => x > limit).length
console.log(`backend ${r.backend} | frames ${g.length} | median ${pct(0.5)} ms | p99 ${pct(0.99)} ms | max ${g[g.length - 1].toFixed(1)} ms | over ${limit} ms: ${over}`)
process.exit(over ? 1 : 0)
