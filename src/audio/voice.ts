// The voice of the game master: recorded lines (public/voice, made by tools/voice). One file per fighter, one for the player, one
// for everything else, one for the dragons (make-roars.py), one for the shouts of a thrown fighter (make-fear.py); voice.json says where each line is. The lines run through the sound engine, so they are in a saved video too.
import book from './voice.json'

/** The game master (voice, crowd and his lines on the screen) is switched off for now (Bhagath, 2026-12-25). true brings all of it back. */
export const ANNOUNCER: boolean = false

/** [file, start, seconds until he stops, seconds with the echo] */
export type Take = [string, number, number, number]
const TAKES = book as unknown as Record<string, Take>
export const take = (id: string): Take | undefined => TAKES[id]
/** How many ways there are to say a line: id, id-2, id-3 ... */
export function takes(id: string): number {
  let n = TAKES[id] ? 1 : 0
  while (n > 0 && TAKES[`${id}-${n + 1}`]) n++
  return n
}
/** The k-th way to say it, round and round. '' = nobody recorded it. */
export const nth = (id: string, k: number): string => {
  const n = takes(id)
  return n === 0 ? '' : k % n === 0 ? id : `${id}-${(k % n) + 1}`
}

const files = new Map<string, Promise<AudioBuffer | null>>()
const here = new Map<string, AudioBuffer>()

/** Load the files of these fighters ('you' = the player). */
export function loadVoices(who: readonly string[], base = '/voice/'): Promise<unknown> {
  const names = [...new Set(Object.values(TAKES).map(t => t[0]))].filter(n => n === 'dragon' || n === 'fear' || (ANNOUNCER && (n === 'all' || who.includes(n))))
  return Promise.all(names.map(n => {
    let p = files.get(n)
    if (!p) {
      p = fetch(`${base}${n}.mp3`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then(b => new OfflineAudioContext(1, 1, 48000).decodeAudioData(b))
        .then(b => {
          here.set(n, b)
          return b
        })
        .catch(e => {
          console.warn(`[brawlkai] the voice ${n} did not load`, e)
          return null
        })
      files.set(n, p)
    }
    return p
  }))
}
export const voicesReady = (): Promise<unknown> => Promise.all(files.values())
export const bufferOf = (id: string): AudioBuffer | undefined => here.get(TAKES[id]?.[0] ?? '')

// ---- on or off ---------------------------------------------------------------------------------
const KEY = 'bk3d.voice'
let on: boolean | null = null
export function storedVoice(): boolean {
  if (!ANNOUNCER) return false
  if (on !== null) return on
  try {
    on = localStorage.getItem(KEY) !== 'off'
  } catch {
    on = true
  }
  return on
}
export function rememberVoice(v: boolean): void {
  on = v
  try {
    localStorage.setItem(KEY, v ? 'on' : 'off')
  } catch {
    /* private mode */
  }
}
