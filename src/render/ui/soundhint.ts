// Some browsers keep a new page silent until the first click. Then a small sign says so, and it goes away with the click.
import { sound } from '../../audio/sound'
import { el, injectTheme } from './theme'

export function soundHint(): void {
  injectTheme()
  const b = el('div', 'bk', 'CLICK ANYWHERE FOR SOUND', document.body)
  b.style.cssText = 'position:fixed;left:50%;bottom:92px;transform:translateX(-50%);z-index:70;pointer-events:none;padding:8px 20px;font:800 13px system-ui;letter-spacing:.2em;color:#ffe3a3;background:rgba(12,8,18,.82);border:1px solid rgba(255,211,77,.5)'
  b.hidden = true
  const t0 = performance.now()
  const t = window.setInterval(() => {
    const on = sound.blocked
    b.hidden = !on || performance.now() - t0 < 1500
    if (on) return
    window.clearInterval(t)
    b.remove()
  }, 200)
}
