import { expect, test, type Page } from '@playwright/test'

type Probe = { frames: number; error?: string }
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

for (const q of ['?mode=train&hero=sasuke&foe=naruto&allheroes', '?mode=1v1&hero=goku&allheroes', '?mode=2v2&hero=zoro&allheroes', '?mode=ffa&n=8&hero=yuno&allheroes', '?mode=train&map=greybox&hero=ash&allheroes']) {
  test(`mode page ${q}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'chromium only')
    const errors = watchErrors(page)
    await open(page, '/' + q + '&webgl')
    const err = await page.evaluate(() => (window as unknown as { __brawlkai: Probe }).__brawlkai.error)
    expect(err).toBeUndefined()
    await page.waitForTimeout(1500)
    expect(errors).toEqual([])
  })
}

test('training panel lists moves and switches hero by mouse', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium only')
  await open(page, '/?mode=train&hero=sasuke&foe=naruto&webgl&allheroes')
  // the panel starts closed as a small tab; Tab opens it
  await page.keyboard.press('Tab')
  await expect(page.getByText('MOVES (button, cooldown, last damage)')).toBeVisible()
  await page.getByRole('button', { name: 'GOKU', exact: true }).first().click()
  await expect(page.getByText(/KAMEHAMEHA/i).first()).toBeVisible()
})

test('start menu has hero and mode buttons', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium only')
  await page.goto('/')
  await expect(page.getByText(/TRAINING/i).first()).toBeVisible()
})
test('MATCH SETUP: ten spots, no player means WATCH, and the address has the match', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'chromium only')
  test.setTimeout(180_000)
  await page.goto('/')
  const press = (name: string): Promise<void> => page.evaluate(n => {
    const b = [...document.querySelectorAll('button')].find(q => q.getAttribute('aria-label') === n || q.textContent?.trim().startsWith(n))
    if (!b) throw new Error(`no button ${n}`)
    b.click()
  }, name)
  await expect(page.getByText('TRAINING').first()).toBeAttached({ timeout: 90_000 })
  await press('MATCH SETUP')
  await expect(page.locator('.bk-ms .rw')).toHaveCount(10)
  await press('5 V 5')
  await expect(page.locator('.bk-ms .rw.none')).toHaveCount(0)
  await press('I WATCH')
  await press('Watch the bots')
  await page.waitForURL(/mode=match&s=50\.\w+\.1\.0/)
  expect(page.url()).not.toContain('you.')
})
