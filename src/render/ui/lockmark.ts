// The ring on the enemy that the camera is locked on. Gold: lock with the key. Thin white: auto lock.
import * as THREE from 'three/webgpu'
import type { LockOn } from '../../input/lock'
import { bodyScale } from '../../sim/abilities/forms'
import type { World } from '../../sim/world'

const CSS = `.bk-lock{position:fixed;left:0;top:0;width:46px;height:46px;margin:-23px 0 0 -23px;pointer-events:none;z-index:5;opacity:0;transition:opacity .12s;will-change:transform}
.bk-lock.on{opacity:1}
.bk-lock svg{width:100%;height:100%;overflow:visible;animation:bk-lock 5s linear infinite;filter:drop-shadow(0 0 3px rgba(20,8,0,.9))}
.bk-lock path{fill:none;stroke:#ffd35a;stroke-width:3.4;stroke-linecap:square}
.bk-lock circle{fill:#ffd35a}
.bk-lock.auto path{stroke:#fff;stroke-width:2}.bk-lock.auto circle{fill:#fff}
@keyframes bk-lock{to{transform:rotate(360deg)}}`

export class LockMark {
  private readonly root = document.createElement('div')
  private readonly v = new THREE.Vector3()

  constructor(parent: HTMLElement) {
    const st = document.createElement('style')
    st.textContent = CSS
    document.head.appendChild(st)
    this.root.className = 'bk-lock'
    this.root.innerHTML = '<svg viewBox="0 0 46 46"><path d="M23 3l5 5M23 3l-5 5M43 23l-5 5M43 23l-5-5M23 43l5-5M23 43l-5-5M3 23l5 5M3 23l5-5"/><circle cx="23" cy="23" r="2.6"/></svg>'
    parent.appendChild(this.root)
  }

  update(w: World, lock: LockOn, prev: readonly { x: number; y: number; z: number }[], alpha: number, cam: THREE.Camera, hide: boolean): void {
    const f = lock.id >= 0 ? w.fighters.find(q => q.id === lock.id) : undefined
    let on = !!f && f.hp > 0 && !hide
    if (f && on) {
      const p = prev[f.id] ?? f.pos
      this.v.set(p.x + (f.pos.x - p.x) * alpha, p.y + (f.pos.y - p.y) * alpha + 1.05 * bodyScale(f), p.z + (f.pos.z - p.z) * alpha).project(cam)
      on = this.v.z < 1
      if (on) this.root.style.transform = `translate(${((this.v.x + 1) * innerWidth) / 2}px,${((1 - this.v.y) * innerHeight) / 2}px)`
    }
    this.root.classList.toggle('on', on)
    this.root.classList.toggle('auto', !lock.hard)
  }
}
