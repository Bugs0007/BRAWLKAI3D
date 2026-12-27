// Which fighter this device plays. In a match against bots it is always the first one. In a match with friends every device has its own.
// Only the picture, the sound and the input read it. The sim never does: it must give the same fight on every device.
export const ME = { id: 0 }

/** Names of the players in a match with friends, by fighter. Empty: a bot, or no such match. */
export const NAMES: string[] = []

/** Letters, numbers, space, - and _ only: a name of another player goes into the page. */
export const cleanName = (s: unknown): string => (typeof s === 'string' ? s.replace(/[^\p{L}\p{M}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12).trim() : '') || 'PLAYER'
