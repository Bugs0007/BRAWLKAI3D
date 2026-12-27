// Play with friends: two pages find each other, get a direct line, and show the same fight. The public board is a small one in this test.
import { expect, test, type Page } from '@playwright/test'
import { WebSocketServer, type WebSocket } from 'ws'

type Sub = { id: string; kind: number; tag: string }
let relay: WebSocketServer, url = ''
test.beforeAll(async () => {
  relay = new WebSocketServer({ port: 0 })
  await new Promise<void>(ok => relay.once('listening', () => ok()))
  url = `ws://localhost:${(relay.address() as { port: number }).port}`
  const subs = new Map<WebSocket, Sub[]>()
  relay.on('connection', ws => {
    subs.set(ws, [])
    ws.on('close', () => subs.delete(ws))
    ws.on('message', raw => {
      const m = JSON.parse(String(raw)) as [string, ...unknown[]]
      if (m[0] === 'REQ') {
        const f = m[2] as { kinds: number[]; '#x': string[] }
        subs.get(ws)!.push({ id: String(m[1]), kind: f.kinds[0]!, tag: f['#x'][0]! })
      } else if (m[0] === 'CLOSE') subs.set(ws, subs.get(ws)!.filter(s => s.id !== m[1]))
      else if (m[0] === 'EVENT') {
        const e = m[1] as { kind: number; tags: string[][] }
        for (const [o, list] of subs) for (const s of list) if (s.kind === e.kind && e.tags.some(t => t[1] === s.tag)) o.send(JSON.stringify(['EVENT', s.id, e]))
      }
    })
  })
})
test.afterAll(() => void relay.close())

const open = async (page: Page, name: string, room = ''): Promise<void> => {
  await page.addInitScript(n => {
    localStorage.setItem('bk3d.name', n)
    localStorage.setItem('bk3d.hero', n === 'ASHA' ? 'gale' : 'tide')
  }, name)
  await page.goto(`/?room=${room}&relays=${url}&webgl&quality=low`)
}
type W = { __bkRoom: { party: { code: string; members: { name: string }[] }; match: unknown; start(): void } }

test('two pages play one match', async ({ browser }) => {
  test.setTimeout(400_000)
  const a = await (await browser.newContext()).newPage(), b = await (await browser.newContext()).newPage()
  const errors: string[] = []
  for (const p of [a, b]) p.on('pageerror', e => errors.push(e.message))
  await open(a, 'ASHA')
  await a.getByRole('button', { name: 'Make a game' }).click()
  const code = await a.evaluate(() => (window as unknown as W).__bkRoom.party.code)
  expect(code).toMatch(/^[A-Z]{4}$/)
  await open(b, 'RAVI', code)
  await expect(a.locator('.pl', { hasText: 'RAVI' })).toBeVisible({ timeout: 30_000 })
  await expect(b.locator('.pl', { hasText: 'ASHA' })).toBeVisible()
  await a.getByRole('button', { name: 'NO BOTS' }).click()
  await a.getByRole('button', { name: 'Start the match' }).click()
  const frames = [a.frameLocator('#bk-match-frame'), b.frameLocator('#bk-match-frame')]
  for (const f of frames) await f.locator('#bk-intro').click({ timeout: 120_000 })
  const probe = (p: Page): Promise<{ tick: number; hash: string; me: number }> => p.evaluate(() => {
    const w = (document.getElementById('bk-match-frame') as HTMLIFrameElement).contentWindow as unknown as { __brawlkai: { tick: number; hash(): string }; __bkNet: { log: Record<number, string>; me: number } }
    return { tick: w.__brawlkai.tick, hash: JSON.stringify(w.__bkNet.log), me: w.__bkNet.me }
  })
  await expect.poll(async () => (await probe(a)).tick, { timeout: 120_000 }).toBeGreaterThan(190)
  await expect.poll(async () => (await probe(b)).tick, { timeout: 60_000 }).toBeGreaterThan(190)
  const x = await probe(a), y = await probe(b)
  expect([x.me, y.me]).toEqual([0, 1])
  const la = JSON.parse(x.hash) as Record<string, string>, lb = JSON.parse(y.hash) as Record<string, string>
  const same = Object.keys(la).filter(t => t in lb)
  expect(same.length).toBeGreaterThan(1)
  for (const t of same) expect(lb[t], `tick ${t}`).toBe(la[t])
  // the host ends the match: both stand in the room again, the line is still there
  await a.evaluate(() => (window as unknown as { __bkRoom: { stop(): void } }).__bkRoom.stop())
  await expect(b.locator('#bk-match-frame')).toHaveCount(0)
  await expect(b.locator('.pl', { hasText: 'ASHA' })).toBeVisible()
  expect(errors).toEqual([])
})
