// A match with friends: the name of each player stands over his fighter. Bots have none.
import * as THREE from 'three/webgpu'
import { ME, NAMES } from '../../me'
import { bodyScale } from '../../sim/abilities/forms'
import { ACT } from '../../sim/fighter'
import type { World } from '../../sim/world'

export class NameTags {
  private readonly tags: { id: number; el: HTMLDivElement; on: boolean }[]
  private readonly v = new THREE.Vector3()

  constructor(parent: HTMLElement) {
    this.tags = NAMES.flatMap((name, id) => {
      if (!name || id === ME.id) return []
      const e = document.createElement('div')
      e.textContent = name
      e.style.cssText = "position:fixed;left:0;top:0;z-index:3;pointer-events:none;visibility:hidden;font:800 13px/1 'Bahnschrift','Roboto Condensed',system-ui,sans-serif;letter-spacing:.06em;color:#fff;text-shadow:0 0 3px #000,0 1px 3px #000;white-space:nowrap;will-change:transform"
      parent.appendChild(e)
      return [{ id, el: e, on: false }]
    })
  }

  update(w: World, at: (i: number, out: THREE.Vector3) => THREE.Vector3, cam: THREE.PerspectiveCamera, hide: boolean): void {
    for (const t of this.tags) {
      const f = w.fighters[t.id]!
      let on = !hide && f.act !== ACT.DEAD
      if (on) {
        at(t.id, this.v).y += 2.5 * bodyScale(f)
        const d = this.v.distanceTo(cam.position)
        this.v.project(cam)
        on = this.v.z < 1 && Math.abs(this.v.x) < 1.05 && Math.abs(this.v.y) < 1.05 && d < 120
        if (on) {
          t.el.style.transform = `translate(${((this.v.x + 1) / 2) * window.innerWidth}px,${((1 - this.v.y) / 2) * window.innerHeight}px) translate(-50%,-100%) scale(${Math.max(0.72, Math.min(1.15, 14 / d)).toFixed(3)})`
          t.el.style.color = f.team === w.fighters[ME.id]!.team ? '#a9f5a0' : '#fff'
        }
      }
      if (on !== t.on) t.el.style.visibility = (t.on = on) ? 'visible' : 'hidden'
    }
  }
}
