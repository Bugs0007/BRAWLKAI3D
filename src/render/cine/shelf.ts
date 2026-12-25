// The replay shelf in the menu: the last duels, each as a film to watch or to save.
import { sound } from '../../audio/sound'
import { HERO_DEFS } from '../../data/heroes'
import { portrait } from '../ui/portraits'
import { accentOf, el } from '../ui/theme'
import { canSave } from './save'
import { drop, shelf, SIM_VERSION } from './tape'

const CSS = `
.bk-shelf{display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow:auto;min-width:min(720px,82vw);padding:2px 6px 2px 2px}
.bk-shelf .r{display:flex;align-items:center;gap:12px;padding:8px 12px;background:rgba(16,10,24,.7);box-shadow:0 0 0 1px rgba(233,184,92,.35)}
.bk-shelf .r .n{flex:1;min-width:0;text-align:left;line-height:1.25}.bk-shelf .r .n b{font-size:17px;letter-spacing:.04em}.bk-shelf .r .n small{opacity:.75;font-weight:600}
.bk-shelf .r .bk-btn{font-size:12px;padding:8px 12px;min-width:0}
.bk-shelf .old{color:#ffb38a}
`
let styled = false

export function shelfList(): HTMLElement {
  if (!styled) el('style', '', CSS, document.head)
  styled = true
  const root = el('div', 'bk-shelf', '')
  const fill = (): void => {
    root.innerHTML = ''
    const all = shelf()
    if (!all.length) el('div', 'txt', 'No replays yet. Finish a 1 VS 1 or a WATCH fight. The game keeps the last 24.', root)
    for (const r of all) {
      const row = el('div', 'r', '', root)
      const [a, b] = r.setup.fighters.map(f => f.hero) as [string, string]
      const name = (h: string): string => `<span style="color:${accentOf(h).light}">${HERO_DEFS[h]?.name ?? h}</span>`
      const d = new Date(r.when), s = Math.round(r.ticks / 60)
      row.innerHTML = `${portrait(a, 44)}${portrait(b, 44)}<div class="n"><b>${name(a)} VS ${name(b)}</b> &nbsp; ${r.kills[0]} - ${r.kills[1]}<br><small>${d.toLocaleDateString()} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}${r.keys ? ' · you played' : ''}${r.v !== SIM_VERSION ? ' · <span class="old">older game version: the fight will be different</span>' : ''}</small></div>`
      const go = (text: string, q: string, tip: string): void => {
        const x = el('button', 'bk-btn', text, row)
        x.type = 'button'
        x.title = tip
        x.onclick = () => {
          sound.uiClick()
          location.search = `mode=replay&id=${r.id}${q}`
        }
      }
      go('FILM', '', 'The whole fight as a film')
      go('BEST MOMENTS', '&cut=best', 'About one minute')
      if (canSave()) go('DOWNLOAD', '&make=1', 'Make a video file of the whole film')
      const x = el('button', 'bk-btn', '✕', row)
      x.type = 'button'
      x.title = 'Remove this replay'
      x.onclick = () => {
        drop(r.id)
        fill()
      }
    }
  }
  fill()
  return root
}
