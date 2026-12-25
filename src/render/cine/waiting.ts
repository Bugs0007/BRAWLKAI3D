// The dark page before a replay: the crew reads the fight.
import { title } from '../ui/glyphs'
import { el, injectTheme } from '../ui/theme'

export function waiting(host: HTMLElement): { at: (k: number) => void; done: () => void } {
  injectTheme()
  const root = el('div', 'bk', '', host)
  root.style.cssText = 'position:fixed;inset:0;z-index:30;background:#0a0610;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;transition:opacity .4s'
  root.innerHTML = `${title('PREPARING THE FILM', 40)}<div style="width:min(460px,70vw);height:10px;background:#1b1226;box-shadow:0 0 0 2px rgba(233,184,92,.7);transform:skewX(-16deg);overflow:hidden"><i style="display:block;height:100%;width:0;background:linear-gradient(90deg,#ff9d2e,#ffe27a)"></i></div>`
  const bar = root.querySelector('i')!
  return {
    at: k => (bar.style.width = `${Math.round(k * 100)}%`),
    done: () => {
      bar.style.width = '100%'
      root.style.opacity = '0'
      setTimeout(() => root.remove(), 420)
    },
  }
}
