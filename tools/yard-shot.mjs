// Screenshots of the Destruction Yard: node tools/yard-shot.mjs [baseUrl]
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'
const base = process.argv[2] ?? 'http://localhost:5173'
mkdirSync('test-results/physics', { recursive: true })
const b = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] })
const p = await b.newPage({ viewport: { width: 1400, height: 800 } })
const errs = []
p.on('pageerror', e => errs.push(String(e)))
await p.goto(`${base}/?mode=train&hero=ember&webgl&quality=low`)
await p.waitForFunction(() => window.__brawlkai?.ready, null, { timeout: 60000 })
const click = t => p.evaluate(txt => [...document.querySelectorAll('button')].find(b => b.textContent.startsWith(txt))?.click(), t)
await click('GO TO YARD')
await p.waitForTimeout(1500)
await p.screenshot({ path: 'test-results/physics/yard-0.png' })
await p.evaluate(() => { const s = document.querySelector('input[type=range]'); s.value = '24'; s.dispatchEvent(new Event('input')) })
await click('LAUNCH ME FORWARD')
for (let i = 1; i <= 3; i++) { await p.waitForTimeout(500); await p.screenshot({ path: `test-results/physics/yard-${i}.png` }) }
console.log('errors', errs.length, errs.slice(0, 2).join(' | '))
await b.close()
