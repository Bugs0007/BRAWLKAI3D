// The thumb buttons of the mouse mean back and forward in a browser. In a match they must never leave the page.
import { expect, test } from '@playwright/test'

test('back and forward stay in the match', async ({ page }) => {
  await page.goto('/')
  await page.goto('/?hero=ember&mode=1v1&intro=0&quality=low&webgl&map=greybox')
  await page.waitForFunction(() => ((window as unknown as { __brawlkai?: { frames: number } }).__brawlkai?.frames ?? 0) > 5, null, { timeout: 90_000 })
  const url = page.url()
  await page.evaluate(() => void ((window as unknown as { mark: number }).mark = 1))
  await page.mouse.click(320, 180)
  await page.waitForTimeout(900)
  const cdp = await page.context().newCDPSession(page)
  for (const button of ['back', 'forward', 'back', 'back'] as const) {
    for (const type of ['mousePressed', 'mouseReleased'] as const) await cdp.send('Input.dispatchMouseEvent', { type, x: 320, y: 180, button, clickCount: 1 })
    await page.waitForTimeout(350)
  }
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => history.back())
    await page.waitForTimeout(350)
  }
  expect(page.url()).toBe(url)
  expect(await page.evaluate(() => (window as unknown as { mark?: number }).mark)).toBe(1)
})
