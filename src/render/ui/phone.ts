// Start menu, pause and result screens on a phone in landscape: same screens, bigger parts, less small text.
// Only style. The class bk-phone is on while the screen is low and a finger is the input.
import { device } from '../../input/device'
import { el } from './theme'

const CSS = `
body.bk-phone #startmenu .stage{width:1240px;height:572px;margin:-286px 0 0 -620px;transform:scale(var(--mfit))}
body.bk-phone #startmenu .logo{top:0;transform:scale(.72);transform-origin:left top;animation:none}
body.bk-phone #startmenu .top{top:10px;right:16px}
body.bk-phone.bk-canfull #startmenu .top{right:88px}
body.bk-phone #startmenu .top{gap:5px}body.bk-phone #startmenu .top .bk-btn{font-size:15px;letter-spacing:.05em;padding:14px 13px}
body.bk-phone #startmenu .heroes{top:84px}
body.bk-phone #startmenu .tabs .bk-btn{font-size:16px;padding:11px 18px}
body.bk-phone #startmenu .cards,body.bk-phone #startmenu .grid{height:272px}
body.bk-phone #startmenu .grid{gap:6px}
body.bk-phone #startmenu .mini{height:133px;font-size:14px}
body.bk-phone #startmenu .mini small{display:none}
body.bk-phone #startmenu .card:before{height:152px}
body.bk-phone #startmenu .card .pt{margin-top:10px}
body.bk-phone #startmenu .card .pt svg{width:126px;height:126px}
body.bk-phone #startmenu .card .line{display:none}
body.bk-phone #startmenu .card .role{font-size:14px;letter-spacing:.06em}
body.bk-phone #startmenu .card .diff{font-size:12px;margin-top:8px}
body.bk-phone #startmenu .modes{top:414px}
body.bk-phone #startmenu .tiles{margin-top:6px}
body.bk-phone #startmenu .tiles .bk-btn{font-size:19px;height:70px}
body.bk-phone #startmenu .tiles small{font-size:12.5px}
body.bk-phone #startmenu .maps{margin-top:6px;font-size:15px}
body.bk-phone #startmenu .maps .bk-btn{font-size:16px;padding:11px 18px}
body.bk-phone #startmenu .detail{top:78px;height:392px;padding:14px 22px}
body.bk-phone #startmenu .detail .note{display:none}
body.bk-phone #startmenu .detail .an{font-size:13px;margin:5px 0 2px}
body.bk-phone #startmenu .detail .bk-h{margin:4px 0 2px;font-size:11px}
body.bk-phone #startmenu .mv{height:35px}
body.bk-phone #startmenu .mv b{font-size:14px;max-width:118px}
body.bk-phone #startmenu .go{bottom:8px;height:88px}
body.bk-phone #startmenu .hint{display:none}
body.bk-phone #startmenu .pop>div{scale:1;zoom:calc(var(--mfit) * 1.06);padding:18px 40px 16px;gap:10px;max-width:none}
body.bk-phone #bk-menu-full{bottom:auto;top:calc(8px + env(safe-area-inset-top,0px))}
body.bk-phone .bk-set{gap:5px 14px;font-size:15px;white-space:nowrap}
body.bk-phone .bk-seg .bk-btn{padding:9px 14px;font-size:14px}
body.bk-phone .bk input[type=range]{height:32px;width:170px}
body.bk-phone #bk-pause .bk-sheet{display:grid;grid-template-columns:auto auto;gap:14px 40px;align-items:center;justify-items:center;padding:24px 44px 44px}
body.bk-phone #bk-pause .bk-sheet>*{grid-column:1}
body.bk-phone #bk-pause .bk-sheet>.bk-row{grid-column:2;grid-row:1/5}
body.bk-phone #bk-pause .bk-row>div:first-child{display:none}
body.bk-phone #bk-pause .bk-sheet>.bk-btn{min-width:200px;padding:15px 24px;font-size:17px}
`

/** Short landscape screen with a finger as the input. */
function apply(): void {
  const W = window.innerWidth
  const H = window.innerHeight
  document.body.classList.toggle('bk-phone', device.current === 'touch' && H < 560 && W > H)
  document.body.style.setProperty('--mfit', Math.min(W / 1256, H / 576).toFixed(3))
}

export function startPhone(): void {
  el('style', '', CSS, document.head)
  device.onChange(apply)
  window.addEventListener('resize', apply)
  apply()
}
