// The match with friends runs with the real time: also when the pictures come unevenly, and when the page gets no pictures at all.
import { afterEach, expect, test, vi } from 'vitest'
import { Beat } from '../src/render/clock'
import { NetPlay } from '../src/net/play'
import { HostSync } from '../src/net/sync'
import type { Match } from '../src/net/room'
import { NO_INPUT } from '../src/sim/input'
import type { World } from '../src/sim/world'

let now = 0, tick: () => void = () => {}
const hidden = { hidden: false }
function host(): { play: NetPlay; ticks: () => number } {
  now = 0
  vi.stubGlobal('performance', { now: () => now })
  vi.stubGlobal('window', { parent: {} })
  vi.stubGlobal('document', hidden)
  vi.stubGlobal('Worker', class { set onmessage(f: () => void) { tick = f } })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('')
  const w = { tick: 1, fighters: [{ bot: 0 }] }
  let n = 0
  const play = new NetPlay({ host: new HostSync(1, () => {}), guest: null, seats: [0], skill: 50, late: false, seat: 0, check: () => {} } as unknown as Match, w as unknown as World, () => n++)
  play.going = true
  return { play, ticks: () => n }
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

test('uneven pictures: 60 ticks a second', () => {
  const { play, ticks } = host(), beat = new Beat()
  // 144 Hz with many pictures that are 40 % late and some that are lost, as seen on a real computer
  for (let k = 0; now < 20000; k++) {
    const ms = k % 23 === 0 ? 20.8 : k % 5 < 3 ? 6.94 : 9.7
    now += ms
    play.frame(beat.next(ms), () => NO_INPUT)
  }
  expect(ticks() / 20).toBeGreaterThan(59.5)
  expect(ticks() / 20).toBeLessThan(60.5)
})

test('a covered page with one picture a second: 60 ticks a second', () => {
  const { play, ticks } = host()
  for (let k = 1; now < 20000; k++) {
    now += 16
    if (k % 62 === 0) play.frame(0.25, () => NO_INPUT)
    else tick()
  }
  expect(ticks() / 20).toBeGreaterThan(59)
  expect(ticks() / 20).toBeLessThan(60.5)
})
