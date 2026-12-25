// The page of a replay: the picture with its bars and titles, and a control strip that hides when the mouse rests.
import type * as THREE from 'three/webgpu'
import { sound } from '../../audio/sound'
import type { SimEvent } from '../../sim/events'
import type { World } from '../../sim/world'
import type { MatchHud } from '../watch-hud'
import { title } from '../ui/glyphs'
import { el, injectTheme } from '../ui/theme'
import type { Cine } from './cine'
import { speak } from '../master'
import { Overlay } from './overlay'
import { canSave, download, saveFilm } from './save'

const CSS = `
#bk-film{position:fixed;inset:0;z-index:6;pointer-events:none;overflow:hidden}
#bk-film canvas{position:absolute;inset:0;width:100%;height:100%}
#bk-film .strip{position:absolute;left:50%;bottom:calc(8.5vh + 14px);transform:translateX(-50%);display:flex;gap:6px;align-items:center;pointer-events:auto;transition:opacity .35s;padding:8px 12px;background:rgba(16,10,24,.82);box-shadow:0 0 0 1px rgba(233,184,92,.4);white-space:nowrap}
#bk-film .strip .bk-btn{font-size:13px;letter-spacing:.06em;padding:8px 13px;min-width:0}
#bk-film.rest .strip{opacity:0;pointer-events:none}
#bk-film .end,#bk-film .make{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;pointer-events:auto;background:rgba(10,6,16,.72)}
#bk-film [hidden]{display:none!important}
#bk-film .row{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}#bk-film .row .bk-btn{padding:12px 22px;font-size:15px}
#bk-film .make{background:rgba(10,6,16,.35);justify-content:flex-end;padding-bottom:calc(8.5vh + 26px)}
#bk-film .bar{width:min(560px,78vw);height:12px;background:rgba(13,9,18,.85);box-shadow:0 0 0 2px rgba(233,184,92,.75);transform:skewX(-16deg);overflow:hidden}
#bk-film .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,#ff9d2e,#ffe27a)}
#bk-film .txt{font-weight:700;font-size:15px;text-shadow:0 1px 3px #000;text-align:center;max-width:80vw}
#bk-film .warn{position:absolute;left:50%;top:calc(8.5vh + 12px);transform:translateX(-50%);padding:8px 16px;background:rgba(60,20,16,.9);font-weight:700;font-size:13px;box-shadow:0 0 0 1px rgba(255,140,90,.6)}
`
const REST = 2200

/** dev: a test turns the film by hand and wants to see the titles */
const HAND = new URLSearchParams(location.search).has('hand')

export class ReplayHud implements MatchHud {
  paused = false
  private readonly root: HTMLElement
  private readonly g: CanvasRenderingContext2D
  private readonly end: HTMLElement
  private readonly strip: HTMLElement
  readonly overlay: Overlay
  private camera: THREE.Camera | null = null
  private rest = performance.now() + REST
  private over = false

  constructor(host: HTMLElement, private readonly cine: Cine, private readonly making: boolean) {
    injectTheme()
    el('style', '', CSS, document.head)
    this.root = el('div', 'bk', '', host)
    this.root.id = 'bk-film'
    const c = document.createElement('canvas')
    this.root.appendChild(c)
    this.g = c.getContext('2d')!
    this.overlay = new Overlay(cine)
    // the voice of the browser cannot be recorded: the file has the lines, but not the voice
    if (!making) this.overlay.master.onLine = speak
    this.end = el('div', 'end', '', this.root)
    this.end.hidden = true
    this.strip = el('div', 'strip', '', this.root)
    if (!cine.tape.same) el('div', 'warn', 'This replay is from another version of the game. The fight is not the same as before.', this.root)
    if (making) this.strip.hidden = true
    else this.controls()
    sound.watch = true
  }

  /** speed of the film: 0 while it is paused */
  get flow(): number {
    return this.paused ? 0 : 1
  }
  setCamera(c: THREE.Camera): void {
    this.camera = c
  }
  showFocusToast(): void {}
  update(): void {}
  menuCamera(): void {}

  private button(host: HTMLElement, text: string, tip: string, on: () => void): HTMLButtonElement {
    const b = el('button', 'bk-btn', text, host)
    b.type = 'button'
    b.title = tip
    b.onclick = () => {
      sound.unlock()
      sound.uiClick()
      on()
      b.blur()
    }
    return b
  }
  private go(change: Record<string, string | null>): void {
    const p = new URLSearchParams(location.search)
    for (const [k, v] of Object.entries(change)) if (v === null) p.delete(k)
    else p.set(k, v)
    location.search = p.toString()
  }
  private choices(row: HTMLElement): void {
    const best = new URLSearchParams(location.search).get('cut') === 'best'
    this.button(row, 'FROM THE START', 'Watch it again', () => location.reload())
    this.button(row, best ? 'WHOLE FIGHT' : 'BEST MOMENTS', best ? 'The film of the whole fight' : 'About one minute, only the best', () => this.go({ cut: best ? null : 'best' }))
    if (canSave()) this.button(row, 'DOWNLOAD', 'Make a video file of this film (1080p, 60 pictures a second)', () => this.go({ make: '1' })).classList.add('bk-cta')
    this.button(row, 'MENU', 'Back to the menu', () => (location.href = location.pathname))
  }
  private controls(): void {
    const pause = this.button(this.strip, 'PAUSE', 'Space', () => toggle())
    const toggle = (): void => {
      this.paused = !this.paused
      pause.innerHTML = this.paused ? 'PLAY' : 'PAUSE'
      pause.classList.toggle('on', this.paused)
    }
    this.choices(this.strip)
    const wake = (): void => {
      this.rest = performance.now() + REST
      this.root.classList.remove('rest')
      document.body.style.cursor = ''
    }
    addEventListener('pointermove', wake)
    addEventListener('pointerdown', () => {
      sound.unlock()
      wake()
    })
    addEventListener('keydown', e => {
      sound.unlock()
      if (e.code !== 'Space' || e.repeat) return
      e.preventDefault()
      toggle()
      wake()
    })
  }

  onEvents(events: readonly SimEvent[], w: World): void {
    if (this.camera) {
      sound.game = true
      sound.onEvents(events, w, this.camera)
    }
    this.overlay.world = w
    this.overlay.master.onEvents(events, w, this.cine.skip > 0)
  }

  updateCombat(w: World): void {
    if (this.camera) sound.update(w, this.camera, this.paused)
    if (this.making && !HAND) return
    const c = this.g.canvas, k = Math.min(devicePixelRatio, 1.5), W = Math.round(innerWidth * k), H = Math.round(innerHeight * k)
    if (c.width !== W || c.height !== H) {
      c.width = W
      c.height = H
    }
    this.g.clearRect(0, 0, W, H)
    this.overlay.paint(this.g, W, H)
    if (performance.now() > this.rest && !this.paused && !this.over && !this.root.classList.contains('rest')) {
      this.root.classList.add('rest')
      document.body.style.cursor = 'none'
    }
    if (this.cine.done && !this.over) {
      this.over = true
      this.root.classList.remove('rest')
      document.body.style.cursor = ''
      this.strip.hidden = true
      this.end.innerHTML = title('REPLAY', 56)
      this.choices(el('div', 'row', '', this.end))
      this.end.hidden = false
    }
  }

  /** The page while the file is made. */
  async make(frame: (dt: number) => boolean, picture: HTMLCanvasElement, name: string, size?: [number, number]): Promise<void> {
    const box = el('div', 'make', '', this.root)
    const head = el('div', '', title('MAKING THE VIDEO', 34), box)
    const bar = el('div', 'bar', '<i></i>', box), txt = el('div', 'txt', 'Keep this tab open and in front. The game draws every picture of the film.', box)
    const row = el('div', 'row', '', box)
    let stop = false
    this.button(row, 'STOP', 'Back to the replay', () => {
      stop = true
      this.go({ make: null })
    })
    try {
      const b = await saveFilm({
        frame, seconds: this.cine.script.seconds + 10, stopped: () => stop, size,
        compose: (g, w, h) => {
          g.drawImage(picture, 0, 0, w, h)
          this.overlay.paint(g, w, h)
        },
        progress: (k, left) => {
          ;(bar.firstElementChild as HTMLElement).style.width = `${(k * 100).toFixed(1)}%`
          txt.textContent = k >= 1 ? 'Ready.' : `${Math.floor(k * 100)}% · about ${left > 90 ? `${Math.round(left / 60)} minutes` : `${Math.max(5, Math.round(left / 5) * 5)} seconds`} left. Keep this tab open and in front.`
        },
      })
      if (!b) return
      ;(window as unknown as { __film?: Blob }).__film = b
      head.innerHTML = title('YOUR VIDEO IS READY', 34)
      txt.textContent = `${name} · ${(b.size / 1048576).toFixed(0)} MB. It is in your downloads.`
      row.innerHTML = ''
      this.button(row, 'SAVE AGAIN', 'The browser did not save it? Try this', () => download(b, name))
      this.button(row, 'WATCH THE REPLAY', '', () => this.go({ make: null }))
      this.button(row, 'MENU', '', () => (location.href = location.pathname))
      download(b, name)
    } catch (e) {
      head.innerHTML = title('IT DID NOT WORK', 34)
      txt.textContent = String((e as Error).message ?? e)
      console.error(e)
    }
  }
}
