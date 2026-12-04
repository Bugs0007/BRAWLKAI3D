// CMU ASF/AMC reader + forward kinematics + retarget to rig-independent bone
// frames. Node script, run by tools/anim/bake.mjs. Never shipped.
// Data: CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu).
import { readFileSync } from 'node:fs'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'

const DEG = Math.PI / 180
const INCH = 0.0254

/** Parse an .asf skeleton. */
export function parseAsf(path) {
  const text = readFileSync(path, 'utf8')
  let lengthUnit = 1
  const m = text.match(/length\s+([\d.]+)/)
  if (m) lengthUnit = Number(m[1])
  const scale = (1 / lengthUnit) * INCH // metres per asf unit
  const bones = new Map()
  const root = { name: 'root', dir: new Vector3(), length: 0, axis: new Quaternion(), dof: ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'], children: [], parent: null }
  const rootAxis = text.match(/:root[\s\S]*?orientation\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)/)
  if (rootAxis) root.axis = eulerXYZ(+rootAxis[1], +rootAxis[2], +rootAxis[3])
  bones.set('root', root)
  const bd = text.split(':bonedata')[1].split(':hierarchy')[0]
  for (const block of bd.split(/\bbegin\b/).slice(1)) {
    const body = block.split(/\bend\b/)[0]
    const name = body.match(/name\s+(\S+)/)[1]
    const d = body.match(/direction\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)/)
    const len = Number(body.match(/length\s+([-\d.e]+)/)[1]) * scale
    const ax = body.match(/axis\s+([-\d.e]+)\s+([-\d.e]+)\s+([-\d.e]+)/)
    const dofm = body.match(/dof\s+([^\n]+)/)
    bones.set(name, {
      name,
      dir: new Vector3(+d[1], +d[2], +d[3]).normalize(),
      length: len,
      axis: eulerXYZ(+ax[1], +ax[2], +ax[3]),
      dof: dofm ? dofm[1].trim().split(/\s+/) : [],
      children: [],
      parent: null,
    })
  }
  const hier = text.split(':hierarchy')[1].split(/\bbegin\b/)[1].split(/\bend\b/)[0]
  for (const line of hier.split('\n')) {
    const parts = line.trim().split(/\s+/).filter(Boolean)
    if (parts.length < 2) continue
    const p = bones.get(parts[0])
    for (const c of parts.slice(1)) {
      const b = bones.get(c)
      b.parent = p
      p.children.push(b)
    }
  }
  return { bones, root, scale }
}

/** Rotation for asf/amc angles applied in X, then Y, then Z order (R = Rz Ry Rx). */
function eulerXYZ(x, y, z) {
  return new Quaternion().setFromEuler(new Euler(x * DEG, y * DEG, z * DEG, 'ZYX'))
}

/** Parse an .amc motion: frames of { boneName: number[] }. */
export function parseAmc(path) {
  const lines = readFileSync(path, 'utf8').split('\n')
  const frames = []
  let cur = null
  for (const raw of lines) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith(':')) continue
    if (/^\d+$/.test(line)) {
      cur = {}
      frames.push(cur)
      continue
    }
    if (!cur) continue
    const parts = line.split(/\s+/)
    cur[parts[0]] = parts.slice(1).map(Number)
  }
  return frames
}

/**
 * Forward kinematics for one frame. Returns per bone: global rotation (world,
 * CMU axes) and start/end positions in metres. The whole result is turned
 * 180 degrees about Y so the actor faces -z (game forward) and its left is -x.
 */
export function fk(skel, frame) {
  const out = new Map()
  const flip = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)
  const r = frame.root
  const rootPos = new Vector3(r[0], r[1], r[2]).multiplyScalar(skel.scale)
  const rootRot = skel.root.axis.clone().multiply(eulerXYZ(r[3], r[4], r[5])).multiply(skel.root.axis.clone().invert())
  const visit = (bone, parentRot, start) => {
    let rot
    if (bone === skel.root) rot = rootRot
    else {
      const vals = frame[bone.name] ?? []
      let rx = 0, ry = 0, rz = 0
      bone.dof.forEach((d, i) => {
        if (d === 'rx') rx = vals[i] ?? 0
        if (d === 'ry') ry = vals[i] ?? 0
        if (d === 'rz') rz = vals[i] ?? 0
      })
      const M = eulerXYZ(rx, ry, rz)
      rot = parentRot.clone().multiply(bone.axis).multiply(M).multiply(bone.axis.clone().invert())
    }
    const end = start.clone().add(bone.dir.clone().multiplyScalar(bone.length).applyQuaternion(rot))
    out.set(bone.name, {
      rot: flip.clone().multiply(rot).multiply(bone === skel.root ? new Quaternion() : bone.axis),
      start: start.clone().applyQuaternion(flip),
      end: end.clone().applyQuaternion(flip),
      restAxis: bone.axis,
    })
    for (const c of bone.children) visit(c, rot, end)
  }
  visit(skel.root, new Quaternion(), rootPos)
  return out
}

// Game rig bone -> CMU bone. The game rig follows the common "game engine"
// naming (pelvis, spine_01, ..., thigh_l). Left = character's left (-x).
export const MAP = {
  pelvis: 'root',
  spine_01: 'lowerback',
  spine_02: 'upperback',
  spine_03: 'thorax',
  neck_01: 'lowerneck',
  head: 'head',
  clavicle_l: 'lclavicle',
  upperarm_l: 'lhumerus',
  lowerarm_l: 'lradius',
  hand_l: 'lhand',
  clavicle_r: 'rclavicle',
  upperarm_r: 'rhumerus',
  lowerarm_r: 'rradius',
  hand_r: 'rhand',
  thigh_l: 'lfemur',
  calf_l: 'ltibia',
  foot_l: 'lfoot',
  ball_l: 'ltoes',
  thigh_r: 'rfemur',
  calf_r: 'rtibia',
  foot_r: 'rfoot',
  ball_r: 'rtoes',
}
export const BONES = Object.keys(MAP)

/**
 * Convention frame for a bone: Y along the bone, X from a fixed world
 * reference, so two rigs in a T-pose agree. Shared with the runtime
 * (src/render/anim/retarget.ts uses the same rule).
 */
export function conventionFrame(dir) {
  const y = dir.clone().normalize()
  const ref = Math.abs(y.z) > 0.8 ? new Vector3(0, 1, 0) : new Vector3(0, 0, -1)
  const x = new Vector3().crossVectors(y, ref).normalize()
  const z = new Vector3().crossVectors(x, y).normalize()
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}

/** Rest direction of each game bone in the CMU skeleton (world, after the flip). */
export function restFrames(skel) {
  const zero = { root: [0, 0, 0, 0, 0, 0] }
  const pose = fk(skel, zero)
  const frames = {}
  for (const [g, c] of Object.entries(MAP)) {
    const p = pose.get(c)
    let dir
    if (g === 'pelvis') dir = new Vector3(0, 1, 0)
    else dir = p.end.clone().sub(p.start)
    if (dir.lengthSq() < 1e-8) dir = new Vector3(0, 1, 0)
    frames[g] = { cmuRot: p.rot.clone(), conv: conventionFrame(dir) }
  }
  return { frames, pose }
}

/**
 * Bake frames [a, b) (srcFps source, default 120) to `fps`. Each frame gives, per game
 * bone, the world rotation of its convention frame, plus the pelvis height
 * above the lowest foot point divided by the leg length (rig independent).
 */
export function bake(skel, motion, a, b, fps, srcFps = 120) {
  const { frames: rest, pose: restPose } = restFrames(skel)
  const legLen = restPose.get('lfemur').end.distanceTo(restPose.get('lfemur').start) + restPose.get('ltibia').end.distanceTo(restPose.get('ltibia').start)
  const restHip = restPose.get('root').start.y - Math.min(restPose.get('ltoes').end.y, restPose.get('lfoot').end.y)
  const step = Math.round(srcFps / fps)
  // remove the heading of the first frame so every clip faces -z
  const first = fk(skel, motion[a])
  const hips = first.get('lfemur').start.clone().sub(first.get('rfemur').start) // right -> left
  const heading = Math.atan2(-hips.z, -hips.x) // angle that maps left to -x
  const unturn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading)
  const out = { fps, bones: BONES, frames: [], hip: [] }
  for (let i = a; i < b; i += step) {
    const p = fk(skel, motion[i])
    const q = []
    for (const g of BONES) {
      const c = p.get(MAP[g])
      const r = rest[g]
      // world rot of the convention frame: R_now * R_rest^-1 * F_rest
      const w = unturn.clone().multiply(c.rot).multiply(r.cmuRot.clone().invert()).multiply(r.conv)
      q.push(+w.x.toFixed(4), +w.y.toFixed(4), +w.z.toFixed(4), +w.w.toFixed(4))
    }
    out.frames.push(q)
    let low = Infinity
    for (const n of ['lfoot', 'rfoot', 'ltoes', 'rtoes']) low = Math.min(low, p.get(n).end.y, p.get(n).start.y)
    const hipY = p.get('root').start.y - low
    out.hip.push(+((hipY - restHip) / legLen).toFixed(4))
  }
  return out
}

/** Summary per quarter second, to pick ranges: hip height above feet, feet heights, root height. */
export function summary(skel, motion) {
  const rows = []
  for (let i = 0; i < motion.length; i += 30) {
    const p = fk(skel, motion[i])
    const f = n => p.get(n).end.y.toFixed(2)
    rows.push(`${String(i).padStart(5)} root ${p.get('root').start.y.toFixed(2)} lf ${f('lfoot')} rf ${f('rfoot')} lh ${f('lhand')} rh ${f('rhand')} head ${f('head')}`)
  }
  return rows.join('\n')
}
