// Contact sheets of every animation state and clip: test-results/anim/<name>.png
// Usage: node tools/anim-sheets.mjs [baseUrl] [hero] [filter]   (dev server or preview must run)
import { mkdirSync } from 'node:fs'
import { chromium } from '@playwright/test'

const base = process.argv[2] ?? 'http://localhost:5173'
const hero = process.argv[3] ?? 'ember'
const filter = process.argv[4]
const view = process.env.VIEW ?? ''
const only = process.env.ONLY ?? ''
mkdirSync('test-results/anim', { recursive: true })
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1700, height: 520 } })
const errors = []
page.on('pageerror', e => errors.push(String(e)))
await page.goto(`${base}/?lab=anim&webgl&hero=${hero}`)
await page.waitForFunction(() => window.__brawlkai?.anim?.states, null, { timeout: 30000 })
const { states, clips } = await page.evaluate(() => ({ states: [...window.__brawlkai.anim.states], clips: [...window.__brawlkai.anim.clips] }))
const todo = [...states.map(s => ['state', s]), ...(only === 'state' ? [] : clips.map(c => ['clip', c]))].filter(([, n]) => !filter || n.includes(filter))
const styles = ['jab', 'hook', 'uppercut', 'overhead', 'kickFront', 'kickRound', 'kickAxe', 'kickSweep', 'slashH', 'slashV', 'slashUp', 'thrust', 'spin', 'palm', 'kiBlast', 'stomp', 'flurry', 'dive']
const kinds = ['projectile', 'beam', 'blast', 'dash', 'blink', 'buff', 'summon', 'transform', 'stretch', 'object', 'flurry']
for (const [type, name] of todo) {
  const jobs = name === 'stagger' || name === 'knock_fly' ? ['front', 'back', 'left'].map(k => [name + '_' + k + (view ? '-' + view : ''), `sheet=${name}&kind=${k}&view=${view}`]) : name === 'attack' ? styles.map(k => [name + '_' + k + (view ? '-' + view : ''), `sheet=${name}&kind=${k}&view=${view}`]) : name.startsWith('cast') ? kinds.map(k => [name + '_' + k + (view ? '-' + view : ''), `sheet=${name}&kind=${k}&view=${view}`]) : [[name + (view ? '-' + view : ''), `sheet=${name}&view=${view}`]]
  for (const [file, q] of jobs) {
    await page.goto(`${base}/?lab=anim&webgl&hero=${hero}&${q}`)
    await page.waitForFunction(() => window.__brawlkai?.anim?.sheetReady && window.__brawlkai.frames > 3, null, { timeout: 30000 })
    await page.waitForTimeout(250)
    await page.screenshot({ path: `test-results/anim/${type}-${file}.png` })
  }
}
await browser.close()
console.log(`${todo.length} sheets in test-results/anim, page errors: ${errors.length}`)
if (errors.length) console.log(errors.slice(0, 3).join('\n'))
