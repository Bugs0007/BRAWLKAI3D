// Sound settings, remembered per browser.
import { CHOICES, type TrackChoice } from './tracks'

export type AudioSettings = { volume: number; music: number; muted: boolean; /** which song */ track: TrackChoice }
const KEY = 'bk3d.audio'

export function loadAudioSettings(): AudioSettings {
  const d: AudioSettings = { volume: 0.8, music: 0.5, muted: false, track: 'mix' }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AudioSettings>
    const n = (x: unknown, f: number): number => (typeof x === 'number' && x >= 0 && x <= 1 ? x : f)
    return { volume: n(v.volume, d.volume), music: n(v.music, d.music), muted: v.muted === true, track: CHOICES.includes(v.track as TrackChoice) ? (v.track as TrackChoice) : d.track }
  } catch {
    return d
  }
}

export function saveAudioSettings(s: AudioSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // private mode: not remembered
  }
}
