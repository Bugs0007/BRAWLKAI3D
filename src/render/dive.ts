// Into the eyes of a fighter who is thrown: a cut, not a journey. He is as fast as an arrow, so a camera that travels to his head
// (glide.ts) comes too late or never. One frame before the cut the model hides his head; the picture
// of the frame before stays for that one frame. Then the lens is in his head, with nothing between: no travel, no keeper, no
// stabilizer. The way out is a cut too. render/app.ts and the tests (tests/helpers/watch.ts) use the same steps.
import * as THREE from 'three/webgpu'
import { FLY, LIE, SKY } from '../sim/combat/crit'
import type { World } from '../sim/world'

/** ready: keep the old picture, prepare the model. in: his eyes, as they are. out: the first frame outside, a cut. */
export type DiveStep = 'none' | 'ready' | 'in' | 'out'
type Eyes = { pov: boolean; eyes: boolean; held: boolean; who: number }

export class Dive {
  who = -1
  private readonly pos = new THREE.Vector3()
  private readonly rot = new THREE.Quaternion()
  private fov = 60

  step(d: Eyes, w: World): DiveStep {
    const c = d.pov && d.eyes ? w.fighters[d.who]?.crit : undefined
    const want = c !== undefined && (d.held || c === SKY || c === FLY || (c === LIE && this.who === d.who)) ? d.who : -1
    if (want < 0) {
      if (this.who < 0) return 'none'
      this.who = -1
      return 'out'
    }
    if (want === this.who) return 'in'
    this.who = want
    return 'ready'
  }
  stop(): void {
    this.who = -1
  }
  /** The picture that the viewer sees now. */
  keep(cam: THREE.PerspectiveCamera): void {
    this.pos.copy(cam.position)
    this.rot.copy(cam.quaternion)
    this.fov = cam.fov
  }
  /** The same picture once more. */
  again(cam: THREE.PerspectiveCamera): void {
    cam.position.copy(this.pos)
    cam.quaternion.copy(this.rot)
    cam.fov = this.fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }
}
