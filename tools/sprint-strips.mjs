// 8-frame strip of the sprint cycle per body type: test-results/anim/sprint-<body>-<speed>.png (side view)
// Usage: node tools/sprint-strips.mjs [baseUrl]   (dev server or preview must run)
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:5173'
mkdirSync('test-results/anim', { recursive: true })
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1700, height: 520 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
for (const [body, hero] of [['normal', 'ember'], ['slim', 'rukia'], ['heavy', 'boulder']]) {
  for (const speed of [8, 12.5]) {
    await page.goto(`${base}/?lab=anim&webgl&hero=${hero}&sheet=${speed > 11 ? 'flowsprint' : 'sprint'}&speed=${speed}&view=side&t0=1.2&len=0.45`)
    await page.waitForFunction(() => window.__brawlkai?.anim?.sheetReady && window.__brawlkai.frames > 3, null, { timeout: 30000 })
    await page.waitForTimeout(250)
    await page.screenshot({ path: `test-results/anim/sprint-${body}-${speed}.png` })
  }
}
await browser.close()
console.log('sprint strips written, page errors:', errors.length)
