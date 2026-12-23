import { expect, test, type Page } from '@playwright/test'
import golden from '../tests/golden.json' with { type: 'json' }

type Probe = {
  ready: boolean
  frames: number
  backend: string
  error?: string
  golden?: string
  tick: number
  fighter: () => { state: string; x: number; y: number; z: number; speed: number }
  advance: (n: number, intent?: Record<string, number>) => void
  viewColor: (i?: number) => string
}

function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  return errors
}

async function open(page: Page, url: string): Promise<void> {
  await page.goto(url)
  await page.waitForFunction(() => ((window as unknown as { __brawlkai?: Probe }).__brawlkai?.frames ?? 0) > 10, null, { timeout: 150_000 })
}

for (const q of ['', '?webgl', '?lab=move', '?lab=terrain', '?lab=fx']) {
  test(`page renders ${q || '(default)'}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'render smoke runs on chromium; other engines run the golden test')
    const errors = watchErrors(page)
    await open(page, '/' + q)
    const probe = await page.evaluate(() => (window as unknown as { __brawlkai: Probe }).__brawlkai)
    expect(probe.error).toBeUndefined()
    expect(['webgpu', 'webgl2']).toContain(probe.backend)
    await page.screenshot({ path: `test-results/smoke${q.replace(/[?=&]/g, '-')}.png` })
    expect(errors).toEqual([])
  })
}

test('capture mode: the fighter runs forward and jumps', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium only')
  await open(page, '/?lab=move&capture')
  const r = await page.evaluate(() => {
    const p = (window as unknown as { __brawlkai: Probe }).__brawlkai
    p.advance(30)
    const a = p.fighter()
    p.advance(60, { mz: 127 })
    const b = p.fighter()
    p.advance(12, { mz: 127, buttons: 1 })
    const c = p.fighter()
    return { a, b, c, tick: p.tick }
  })
  expect(r.tick).toBe(102)
  expect(r.a.state).toBe('ground')
  expect(r.b.z).toBeLessThan(r.a.z - 5) // yaw 0 looks down -z
  expect(r.b.speed).toBeGreaterThan(8)
  expect(r.c.y).toBeGreaterThan(1)
})

test('lab: switching hero rebuilds the fighter view', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium only')
  await open(page, '/?lab=move&hero=tide')
  const before = await page.evaluate(() => (window as unknown as { __brawlkai: Probe }).__brawlkai.viewColor())
  await page.getByRole('button', { name: 'EMBER (fire)' }).click()
  await page.waitForFunction(() => (window as unknown as { __brawlkai: Probe }).__brawlkai.viewColor() === '#e0603a', null, { timeout: 5_000 })
  expect(before).toBe('#3a8fe0')
})

test('2v2 mode: four fighters, combat HUD, bots fight, no errors', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium only')
  const errors = watchErrors(page)
  await open(page, '/?mode=2v2&capture')
  await page.evaluate(() => (window as unknown as { __brawlkai: Probe }).__brawlkai.advance(900))
  await page.waitForTimeout(300)
  const rows = await page.locator('#scoreboard').innerText()
  expect(rows.trim().split(/\r?\n/).length).toBe(4)
  expect(await page.locator('#combathud').innerText()).toContain('HP')
  await page.screenshot({ path: 'test-results/combat-2v2.png' })
  expect(errors).toEqual([])
})

// Same seed and inputs must give the same hash in every engine (replays).
test('golden hash matches Node', async ({ page }) => {
  await page.goto('/?golden&capture&webgl')
  await page.waitForFunction(() => (window as unknown as { __brawlkai?: Probe }).__brawlkai?.golden !== undefined, null, { timeout: 30_000 })
  const g = await page.evaluate(() => (window as unknown as { __brawlkai: Probe }).__brawlkai.golden)
  expect(g).toBe(golden.hash)
})
