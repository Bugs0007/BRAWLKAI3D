// Retarget of .glb humanoids onto our 22-bone rig (src/render/char/retarget.ts).
// Fixtures: public/heroes/_fixture (normal) and _fixture_long (long legs, short arms, big head),
// both CC0 MakeHuman / MPFB bodies with the game_engine skeleton (tools/export-fixture.py).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { applyPose, Pose, sample, type Clip } from '../src/render/char/anim'
import { mapBones, parseBoneName, retargetModel, type ModelCharacter } from '../src/render/char/retarget'
import { BONE_NAMES, conventionFrame, REF_LEG_LEN, restDirections } from '../src/render/char/rig'

const LOOK = {} as never

async function load(id: string): Promise<ModelCharacter> {
  const b = readFileSync(`public/heroes/${id}/model.glb`)
  const g = await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, '')
  return retargetModel(g.scene, { look: LOOK })
}

function clip(name: string): Clip {
  const j = JSON.parse(readFileSync(`public/anims/${name}.json`, 'utf8')) as { loop: boolean; fps: number; bones: string[]; frames: number[][]; hip: number[] }
  expect(j.bones).toEqual([...BONE_NAMES])
  return { name, loop: j.loop, fps: j.fps, frames: j.frames.map(f => Float32Array.from(f)), hip: Float32Array.from(j.hip) }
}

const pos = (o: THREE.Object3D): THREE.Vector3 => new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)

describe.each(['_fixture', '_fixture_long'])('retarget %s', id => {
  it('maps all 22 bones to distinct nodes and faces -z', async () => {
    const ch = await load(id)
    const nodes = new Set<THREE.Object3D>()
    for (const n of BONE_NAMES) {
      expect(ch.rig.bones[n], n).toBeTruthy()
      nodes.add(ch.rig.bones[n])
    }
    expect(nodes.size).toBe(22)
    expect(ch.info.style).toBe('game')
    // our left is -x, toes point to -z
    expect(ch.rig.rest.upperarm_l.x).toBeLessThan(ch.rig.rest.upperarm_r.x)
    expect(ch.rig.rest.ball_l.z).toBeLessThan(ch.rig.rest.foot_l.z)
    expect(ch.rig.rest.foot_l.y).toBeLessThan(ch.rig.rest.pelvis.y)
    expect(ch.nativeHeight!).toBeGreaterThan(1.4)
    expect(ch.heroScale!).toBeCloseTo(1.7 / ch.nativeHeight!, 6)
  })

  it('idle frame 0 gives finite matrices, feet below pelvis', async () => {
    const ch = await load(id)
    const p = sample(clip('idle'), 0, new Pose())
    applyPose(ch.rig, p)
    ch.root.updateMatrixWorld(true)
    for (const n of BONE_NAMES) for (const e of ch.rig.bones[n].matrixWorld.elements) expect(Number.isFinite(e), n).toBe(true)
    const pel = pos(ch.rig.bones.pelvis).y
    for (const f of ['foot_l', 'foot_r', 'ball_l', 'ball_r'] as const) expect(pos(ch.rig.bones[f]).y, f).toBeLessThan(pel)
    expect(pel).toBeGreaterThan(ch.rig.legLen * 0.5)
  })

  it('bone directions follow the clip (retarget math holds for this rest pose)', async () => {
    const ch = await load(id)
    const c = clip('run')
    const dirs = restDirections(ch.rig.rest, ch.rig.build)
    void dirs
    for (const t of [0, 0.13, 0.31]) {
      const p = sample(c, t, new Pose())
      applyPose(ch.rig, p)
      ch.root.updateMatrixWorld(true)
      const pairs: [typeof BONE_NAMES[number], typeof BONE_NAMES[number]][] = [
        ['spine_01', 'spine_02'], ['spine_02', 'spine_03'], ['upperarm_l', 'lowerarm_l'], ['lowerarm_l', 'hand_l'],
        ['upperarm_r', 'lowerarm_r'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_l', 'foot_l'], ['thigh_r', 'calf_r'], ['calf_r', 'foot_r'], ['foot_l', 'ball_l'],
      ]
      for (const [a, b] of pairs) {
        const got = pos(ch.rig.bones[b]).sub(pos(ch.rig.bones[a])).normalize()
        const i = BONE_NAMES.indexOf(a)
        const F = new THREE.Quaternion().fromArray(p.q, i * 4)
        const want = new THREE.Vector3(0, 1, 0).applyQuaternion(F)
        expect(got.angleTo(want), `${a}->${b} t=${t}`).toBeLessThan(0.02)
      }
    }
  })
})

describe('retarget proportions', () => {
  it('the long fixture has longer legs, shorter arms and a different height', async () => {
    const a = await load('_fixture')
    const b = await load('_fixture_long')
    expect(b.rig.legLen).toBeGreaterThan(a.rig.legLen * 1.1)
    expect(b.rig.build.arm).toBeLessThan(a.rig.build.arm * 0.85)
    expect(b.nativeHeight!).not.toBeCloseTo(a.nativeHeight!, 2)
    // legLen is the stride scale: ratio against the generic body
    expect(a.rig.legLen / REF_LEG_LEN).toBeGreaterThan(0.8)
  })
})

describe('bone names', () => {
  const cases: [string, string | null, string][] = [
    ['mixamorig:LeftUpLeg', 'l', 'upleg'], ['mixamorig:RightToeBase', 'r', 'toebase'], ['mixamorig:Hips', null, 'hips'],
    ['J_Bip_L_UpperArm', 'l', 'upperarm'], ['J_Bip_C_Hips', null, 'hips'], ['upperarm_r', 'r', 'upperarm'],
    ['thigh.L', 'l', 'thigh'], ['DEF-upper_arm.R', 'r', 'upperarm'], ['Bip01 L Hand', 'l', 'hand'], ['pelvis', null, 'pelvis'],
  ]
  it.each(cases)('%s', (raw, side, core) => {
    expect(parseBoneName(raw)).toEqual({ side, core })
  })

  function skeleton(names: Record<string, string>, extra: { spine?: string[] } = {}): THREE.Object3D {
    // a T-pose chain built from a name table, facing -z
    const mk = (n: string, x: number, y: number, z = 0, parent?: THREE.Object3D): THREE.Bone => {
      const b = new THREE.Bone()
      b.name = n
      b.position.set(x, y, z)
      parent?.add(b)
      return b
    }
    const g = new THREE.Group()
    const hips = mk(names.pelvis!, 0, 0.9)
    g.add(hips)
    let p: THREE.Object3D = hips
    for (const s of extra.spine ?? [names.spine!]) p = mk(s, 0, 0.12, 0, p)
    const neck = mk(names.neck!, 0, 0.15, 0, p)
    mk(names.head!, 0, 0.1, 0, neck)
    for (const [k, sd] of [['l', -1], ['r', 1]] as const) {
      const sh = mk(names[`clavicle_${k}`]!, sd * 0.05, 0.1, 0, p)
      const ua = mk(names[`upperarm_${k}`]!, sd * 0.12, 0, 0, sh)
      const la = mk(names[`lowerarm_${k}`]!, sd * 0.28, 0, 0, ua)
      mk(names[`hand_${k}`]!, sd * 0.25, 0, 0, la)
      const th = mk(names[`thigh_${k}`]!, sd * 0.09, -0.05, 0, hips)
      const ca = mk(names[`calf_${k}`]!, 0, -0.4, 0, th)
      const ft = mk(names[`foot_${k}`]!, 0, -0.4, 0, ca)
      mk(names[`ball_${k}`]!, 0, -0.05, -0.12, ft)
    }
    return g
  }
  const mixamo = (side: 'Left' | 'Right', part: string): string => `mixamorig:${side}${part}`
  it('maps a Mixamo-style skeleton (3 spine bones)', () => {
    const t: Record<string, string> = { pelvis: 'mixamorig:Hips', neck: 'mixamorig:Neck', head: 'mixamorig:Head' }
    for (const [k, S] of [['l', 'Left'], ['r', 'Right']] as const) {
      Object.assign(t, { [`clavicle_${k}`]: mixamo(S, 'Shoulder'), [`upperarm_${k}`]: mixamo(S, 'Arm'), [`lowerarm_${k}`]: mixamo(S, 'ForeArm'), [`hand_${k}`]: mixamo(S, 'Hand'), [`thigh_${k}`]: mixamo(S, 'UpLeg'), [`calf_${k}`]: mixamo(S, 'Leg'), [`foot_${k}`]: mixamo(S, 'Foot'), [`ball_${k}`]: mixamo(S, 'ToeBase') })
    }
    const sk = skeleton(t, { spine: ['mixamorig:Spine', 'mixamorig:Spine1', 'mixamorig:Spine2'] })
    const { map, style } = mapBones(sk)
    expect(style).toBe('mixamo')
    expect(map.spine_01!.name).toBe('mixamorig:Spine')
    expect(map.spine_02!.name).toBe('mixamorig:Spine1')
    expect(map.spine_03!.name).toBe('mixamorig:Spine2')
    expect(map.neck_01!.name).toBe('mixamorig:Neck')
    expect(map.thigh_l!.name).toBe('mixamorig:LeftUpLeg')
    expect(map.calf_l!.name).toBe('mixamorig:LeftLeg')
    expect(map.upperarm_r!.name).toBe('mixamorig:RightArm')
    expect(map.clavicle_r!.name).toBe('mixamorig:RightShoulder')
    sk.updateMatrixWorld(true)
  })
  it('adds empty helper bones for a short spine and still retargets (VRM-style names, 2 spine bones, no toes)', () => {
    const t: Record<string, string> = { pelvis: 'J_Bip_C_Hips', neck: 'J_Bip_C_Neck', head: 'J_Bip_C_Head' }
    for (const [k, S] of [['l', 'L'], ['r', 'R']] as const) {
      Object.assign(t, { [`clavicle_${k}`]: `J_Bip_${S}_Shoulder`, [`upperarm_${k}`]: `J_Bip_${S}_UpperArm`, [`lowerarm_${k}`]: `J_Bip_${S}_LowerArm`, [`hand_${k}`]: `J_Bip_${S}_Hand`, [`thigh_${k}`]: `J_Bip_${S}_UpperLeg`, [`calf_${k}`]: `J_Bip_${S}_LowerLeg`, [`foot_${k}`]: `J_Bip_${S}_Foot`, [`ball_${k}`]: `J_Bip_${S}_ToeBase` })
    }
    const sk = skeleton(t, { spine: ['J_Bip_C_Spine', 'J_Bip_C_Chest'] })
    // remove the toes
    sk.traverse(o => o.name.includes('ToeBase') && o.parent!.remove(o))
    const mesh = new THREE.Group()
    sk.add(mesh)
    const ch = retargetModel(sk, { look: LOOK })
    expect(ch.info.style).toBe('vrm')
    expect(ch.info.virtual.sort()).toEqual(['ball_l', 'ball_r', 'spine_02'])
    for (const n of BONE_NAMES) expect(ch.rig.bones[n]).toBeTruthy()
    void conventionFrame
  })
  it('throws a clear error for a model without legs', () => {
    const g = new THREE.Group()
    const b = new THREE.Bone()
    b.name = 'Hips'
    g.add(b)
    expect(() => mapBones(g)).toThrow(/missing humanoid bones/)
  })
})

describe('loadHeroModel', () => {
  it('gives null for a hero without a model', async () => {
    const { loadHeroModel } = await import('../src/render/char/model')
    expect(await loadHeroModel('ember')).toBeNull()
  })
  it('a missing file rejects (the caller keeps the generic body)', async () => {
    const { loadModelCharacter } = await import('../src/render/char/model')
    await expect(loadModelCharacter('/heroes/_does_not_exist/model.glb', { look: LOOK })).rejects.toBeTruthy()
  })
})
