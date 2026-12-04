// Body stills for the generic code-built body: test-results/anim/body-<hero>-<front|side|back>.png and a face close-up.
// Usage: node tools/body-sheets.mjs [baseUrl] [hero,hero,...]   (dev server or preview must run)
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:5173'
const heroes = (process.argv[3] ?? 'ember,zoro,naruto,boulder').split(',')
const gl = process.env.WEBGPU ? '' : '&webgl'
mkdirSync('test-results/anim', { recursive: true })
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 2 })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
await page.goto(`${base}/?lab=chars${gl}`)
await page.waitForFunction(() => window.__brawlkai?.chars, null, { timeout: 60000 })
await page.addStyleTag({ content: '#clab{display:none!important}' })
const views = { front: Math.PI, side: Math.PI / 2, back: 0, q34: Math.PI * 0.75 }
for (const h of heroes) {
  for (const [name, yaw] of Object.entries(views)) {
    await page.evaluate(([h, y]) => window.__brawlkai.chars.set(h, 'idle', 0, y), [h, yaw])
    const f0 = await page.evaluate(() => window.__brawlkai.frames)
    await page.waitForFunction(n => window.__brawlkai.frames > n + 3, f0)
    await page.screenshot({ path: `test-results/anim/body-${h}-${name}.png`, clip: { x: 100, y: 60, width: 500, height: 780 } })
  }
  // face close-up: 3x pixel density on the head
  await page.evaluate(([h]) => window.__brawlkai.chars.set(h, 'idle', 0, Math.PI), [h])
  const f0 = await page.evaluate(() => window.__brawlkai.frames)
  await page.waitForFunction(n => window.__brawlkai.frames > n + 3, f0)
  await page.screenshot({ path: `test-results/anim/body-${h}-face.png`, clip: { x: 245, y: 100, width: 210, height: 180 } })
  await page.evaluate(([h]) => window.__brawlkai.chars.set(h, 'idle', 0, 0), [h])
  const f1 = await page.evaluate(() => window.__brawlkai.frames)
  await page.waitForFunction(n => window.__brawlkai.frames > n + 3, f1)
  await page.screenshot({ path: `test-results/anim/body-${h}-headback.png`, clip: { x: 245, y: 100, width: 210, height: 180 } })
}
await browser.close()
console.log(`stills done, errors: ${errors.length}`)
if (errors.length) console.log([...new Set(errors)].slice(0, 5).join('\n'))
