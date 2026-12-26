// Where is the enemy? The islands are big. An enemy who is not in the picture has an arrow at the edge of the screen: his face, the
// way to turn, and the metres. Two chevrons = he is behind you. It beats red when he loads a big attack near you. An enemy who is in
// the picture but far away has a small chevron and the metres over his head. At most three, the nearest ones. Render only.
import * as THREE from 'three/webgpu'
import { bodyScale } from '../../sim/abilities/forms'
import { ACT } from '../../sim/fighter'
import type { World } from '../../sim/world'
import { portrait } from './portraits'

export type Edge = {
  /** he is in the picture */
  seen: boolean
  /** place on the screen, 0..1 from the left and from the top */
  x: number
  y: number
  /** where the arrow points: radians, 0 = right, + = down */
  a: number
  back: boolean
}
/** The part of the screen that the pointers use: the corners below belong to the health and the skills. */
export const AREA = { x: 0.055, top: 0.17, low: 0.62 } as const

/**
 * v: the enemy seen from the lens (x right, y up, -z ahead). tanX, tanY: half size of the picture at one metre.
 * was: the side where his arrow is now (-1, 1, 0 = none). Right behind you it stays there, or it would jump.
 */
export function edgeOf(v: { x: number; y: number; z: number }, tanX: number, tanY: number, was: number): Edge {
  const front = v.z < -0.1, nx = front ? v.x / (-v.z * tanX) : 0, ny = front ? v.y / (-v.z * tanY) : 0
  const x = (nx + 1) / 2, y = (1 - ny) / 2
  if (front && Math.abs(nx) < 0.97 && Math.abs(ny) < 0.95) return { seen: true, x, y, a: Math.PI / 2, back: false }
  const yaw = Math.atan2(v.x, -v.z), up = Math.atan2(v.y, Math.hypot(v.x, v.z))
  if (front && Math.abs(nx) < 0.97) {
    // right above or right below
    const top = ny > 0
    return { seen: false, x: Math.max(0.12, Math.min(0.88, x)), y: top ? AREA.top : AREA.low, a: top ? -Math.PI / 2 : Math.PI / 2, back: false }
  }
  const side = was !== 0 && Math.abs(yaw) > 2.8 ? was : yaw < 0 ? -1 : 1
  const mid = (AREA.top + AREA.low) / 2, tilt = Math.max(-0.8, Math.min(0.8, up * 1.4))
  return { seen: false, x: side < 0 ? AREA.x : 1 - AREA.x, y: Math.max(AREA.top, Math.min(AREA.low, mid - tilt * 0.26)), a: side < 0 ? Math.PI + tilt : -tilt, back: Math.abs(yaw) > 1.95 }
}

const CSS = `.bk-foe{position:fixed;left:0;top:0;width:0;height:0;pointer-events:none;z-index:4;opacity:0;transition:opacity .16s;will-change:transform}
body.bk-menu .bk-foe{display:none}
.bk-foe.on{opacity:1}
.bk-foe>div{position:absolute;left:0;top:0;transform:scale(var(--ui,1))}
.bk-foe .face{position:absolute;left:-23px;top:-23px;width:46px;height:46px;border-radius:50%;background:#17111f;box-shadow:0 0 0 2.5px #ff5d4d,0 0 0 4.5px rgba(16,8,18,.85),0 3px 10px rgba(0,0,0,.5);overflow:hidden}
.bk-foe .face svg{width:46px;height:46px;display:block}
.bk-foe .arr{position:absolute;left:-60px;top:-60px;width:120px;height:120px;overflow:visible;filter:drop-shadow(0 1px 2px rgba(0,0,0,.8))}
.bk-foe .arr path{fill:#ff5d4d;stroke:#1a0b10;stroke-width:2.5;stroke-linejoin:round}
.bk-foe .arr .two{opacity:0}.bk-foe.back .arr .two{opacity:1}
.bk-foe b{position:absolute;left:-40px;width:80px;top:30px;text-align:center;font:800 14px/1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 2px #000,0 0 5px #000}
.bk-foe .down{position:absolute;left:-9px;top:-18px;width:18px;height:12px;display:none;filter:drop-shadow(0 1px 2px #000)}
.bk-foe .down path{fill:none;stroke:#ff6a58;stroke-width:3.6;stroke-linecap:round;stroke-linejoin:round}
.bk-foe.far .face,.bk-foe.far .arr{display:none}.bk-foe.far .down{display:block}.bk-foe.far b{top:-36px;font-size:13px}
.bk-foe.lock .face{box-shadow:0 0 0 2.5px #ffd35a,0 0 0 4.5px rgba(16,8,18,.85)}.bk-foe.lock .arr path{fill:#ffd35a}
.bk-foe.hot .face,.bk-foe.hot .arr{animation:bk-foe .24s ease-in-out infinite alternate}
@keyframes bk-foe{from{transform:scale(1)}to{transform:scale(1.16)}}`

/** metres: from here on an enemy in the picture has a chevron over his head */
const FAR = 30
type Mark = { root: HTMLDivElement; face: HTMLDivElement; arr: SVGElement; m: HTMLElement; id: number; hero: string; x: number; y: number; a: number; side: number; age: number; text: string }

export class FoeMarks {
  private readonly marks: Mark[] = []
  private readonly v = new THREE.Vector3()
  private readonly p = new THREE.Vector3()

  constructor(parent: HTMLElement, n = 3) {
    const st = document.createElement('style')
    st.textContent = CSS
    document.head.appendChild(st)
    for (let i = 0; i < n; i++) {
      const root = document.createElement('div')
      root.className = 'bk-foe'
      root.innerHTML = '<div><svg class="arr" viewBox="-60 -60 120 120"><g><path d="M31 -12L48 0L31 12Q36 0 31 -12Z"/><path class="two" d="M43 -12L60 0L43 12Q48 0 43 -12Z"/></g></svg><div class="face"></div><svg class="down" viewBox="0 0 18 12"><path d="M3 3l6 6 6-6"/></svg><b></b></div>'
      parent.appendChild(root)
      this.marks.push({ root, face: root.querySelector('.face')!, arr: root.querySelector('.arr g')!, m: root.querySelector('b')!, id: -1, hero: '', x: 0, y: 0, a: 0, side: 0, age: 0, text: '' })
    }
  }

  /** at: the drawn feet of a fighter. lock: the enemy that he locked with the key, or -1. dt: real seconds. */
  update(w: World, me: number, lock: number, at: (i: number, out: THREE.Vector3) => THREE.Vector3, cam: THREE.PerspectiveCamera, hide: boolean, dt: number): void {
    const own = w.fighters[me], want: { id: number; d: number }[] = []
    if (own && !hide) {
      at(me, this.p)
      for (const f of w.fighters) {
        if (f.team === own.team || f.hp <= 0 || f.act === ACT.DEAD || f.clone > 0 || f.born > 1) continue
        want.push({ id: f.id, d: at(f.id, this.v).distanceTo(this.p) })
      }
      want.sort((a, b) => (a.id === lock ? -1 : b.id === lock ? 1 : a.d - b.d))
      want.length = Math.min(want.length, this.marks.length)
    }
    for (const k of this.marks) if (k.id >= 0 && !want.some(q => q.id === k.id)) this.drop(k)
    const tanY = Math.tan((cam.fov * Math.PI) / 360), tanX = tanY * cam.aspect
    for (const q of want) {
      const k = this.marks.find(m => m.id === q.id) ?? this.marks.find(m => m.id < 0)
      if (!k) continue
      const f = w.fighters[q.id]!
      if (k.id !== q.id) {
        k.id = q.id
        k.age = k.side = 0
        if (k.hero !== f.hero) k.face.innerHTML = portrait((k.hero = f.hero), 46)
      }
      this.v.copy(at(q.id, this.v))
      const s = bodyScale(f)
      this.v.y += 1.1 * s
      const e = edgeOf(this.v.applyMatrix4(cam.matrixWorldInverse), tanX, tanY, k.side === 2 ? 0 : k.side), far = e.seen && q.d > FAR
      if (e.seen && !far) {
        k.age = k.side = 0
        k.root.classList.remove('on')
        continue
      }
      if (far) {
        // over his health bar
        at(q.id, this.v).y += 2.75 * s + q.d * 0.022
        this.v.project(cam)
        e.x = (this.v.x + 1) / 2
        e.y = Math.max(0.05, (1 - this.v.y) / 2)
      }
      // new, on the other side or from the edge to his head: it stands there at once. Else it glides
      const side = far ? 0 : e.a === Math.PI / 2 || e.a === -Math.PI / 2 ? 2 : e.x < 0.5 ? -1 : 1
      const g = k.age === 0 || side !== k.side || far ? 1 : 1 - Math.exp(-dt * 14)
      k.side = side
      k.age += dt
      k.x += (e.x - k.x) * g
      k.y += (e.y - k.y) * g
      k.a += Math.atan2(Math.sin(e.a - k.a), Math.cos(e.a - k.a)) * g
      k.root.style.transform = `translate(${(k.x * innerWidth).toFixed(1)}px,${(k.y * innerHeight).toFixed(1)}px)`
      if (!far) k.arr.setAttribute('transform', `rotate(${((k.a * 180) / Math.PI).toFixed(1)})`)
      const t = `${Math.round(q.d)} m`
      if (t !== k.text) k.m.textContent = k.text = t
      const c = k.root.classList
      c.toggle('far', far)
      c.toggle('back', e.back)
      c.toggle('lock', q.id === lock)
      c.toggle('hot', !far && q.d < 20 && (f.act === ACT.CAST || f.act === ACT.CHARGE))
      // a short moment out of the picture is no reason to point
      c.toggle('on', k.age > 0.12)
    }
  }

  private drop(k: Mark): void {
    k.id = -1
    k.age = k.side = 0
    k.root.classList.remove('on')
  }
}
