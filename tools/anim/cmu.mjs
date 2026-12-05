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

/** Sign-aligned, normalised Gaussian average of unit quaternions (arrays of [x, y, z, w]). */
function qAverage(qs, ws) {
  const r = [0, 0, 0, 0]
  const ref = qs[Math.floor(qs.length / 2)]
  for (let k = 0; k < qs.length; k++) {
    const q = qs[k]
    const sg = q[0] * ref[0] + q[1] * ref[1] + q[2] * ref[2] + q[3] * ref[3] < 0 ? -1 : 1
    for (let c = 0; c < 4; c++) r[c] += q[c] * sg * ws[k]
  }
  const l = Math.hypot(...r) || 1
  return r.map(x => x / l)
}

/**
 * Bake source frames [a, b) (srcFps, default 120) to `fps`. Each frame gives, per game bone, the world rotation
 * of its convention frame, plus the pelvis height above the lowest foot point divided by the leg length (rig
 * independent).
 * opts.sigma: Gaussian smoothing in source frames (zero phase; removes marker jitter). Default 1.5.
 * opts.loop: [a, b) is one whole cycle (b = the frame where the cycle starts again). The end-to-start gap is
 *   spread over the cycle, the filter wraps around, the heading follows the travel direction, and the output
 *   has exactly the cycle's length.
 * Returns also speed (m/s of the actor, loops only) and legLen (actor, m).
 */
export function bake(skel, motion, a, b, fps, srcFps = 120, opts = {}) {
  const sigma = opts.sigma ?? 1.5
  const loop = !!opts.loop
  const { frames: rest, pose: restPose } = restFrames(skel)
  const legLen = restPose.get('lfemur').end.distanceTo(restPose.get('lfemur').start) + restPose.get('ltibia').end.distanceTo(restPose.get('ltibia').start)
  const restHip = restPose.get('root').start.y - Math.min(restPose.get('ltoes').end.y, restPose.get('lfoot').end.y)
  // heading: loops face the travel direction, other clips the hip line of the first frame
  const first = fk(skel, motion[a])
  let heading
  let speed = 0
  if (loop && opts.heading !== 'hips') {
    const end = fk(skel, motion[b])
    const d = end.get('root').start.clone().sub(first.get('root').start)
    heading = Math.PI - Math.atan2(d.x, d.z) // angle about +y that maps the travel direction to -z
    speed = Math.hypot(d.x, d.z) / ((b - a) / srcFps)
  } else {
    const hips = first.get('lfemur').start.clone().sub(first.get('rfemur').start) // right -> left
    heading = Math.atan2(-hips.z, -hips.x) // angle that maps left to -x
  }
  const unturn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), heading)
  // source frames: world convention rotations and hip height
  const n = b - a
  const pad = Math.ceil(sigma * 3)
  const src = [] // [{ q: number[][], hip }]
  const lo = loop ? a : Math.max(0, a - pad)
  const hi = loop ? b : Math.min(motion.length, b + pad)
  for (let i = lo; i < hi; i++) {
    const p = fk(skel, motion[i])
    const q = BONES.map(g => {
      const c = p.get(MAP[g])
      const r = rest[g]
      const w = unturn.clone().multiply(c.rot).multiply(r.cmuRot.clone().invert()).multiply(r.conv)
      return [w.x, w.y, w.z, w.w]
    })
    let low = Infinity
    for (const nm of ['lfoot', 'rfoot', 'ltoes', 'rtoes']) low = Math.min(low, p.get(nm).end.y, p.get(nm).start.y)
    src.push({ q, hip: (p.get('root').start.y - low - restHip) / legLen, low })
  }
  if (loop && opts.ground === 'cycle') {
    // gait loops: hip height over the ground of the whole cycle (its lowest foot point), not over each frame's
    // lowest foot, so the flight between the steps stays (the per-frame rule pinned one foot to the floor always)
    const g = Math.min(...src.map(f => f.low))
    for (const f of src) f.hip += (f.low - g) / legLen
  }
  const xfade = loop && opts.closeBy === 'crossfade' ? Math.round(n * 0.25) : 0
  if (xfade > 0 && a - xfade >= 0) {
    // close the loop with real motion: the last quarter of the cycle blends into the frames that lead into the
    // first frame (one cycle earlier), so no joint angle is warped (spreading the end-to-start gap over the cycle
    // rotated each bone on its own and bent the knees up to 18 deg off the source)
    const g = opts.ground === 'cycle' ? Math.min(...src.map(f => f.low)) : null
    for (let i = n - xfade; i < n; i++) {
      const w0 = (i - (n - xfade)) / xfade
      const w = w0 * w0 * (3 - 2 * w0)
      const p = fk(skel, motion[a + i - n])
      let low = Infinity
      for (const nm of ['lfoot', 'rfoot', 'ltoes', 'rtoes']) low = Math.min(low, p.get(nm).end.y, p.get(nm).start.y)
      const hipPrev = (p.get('root').start.y - (g ?? low) - restHip) / legLen
      BONES.forEach((gb, bi) => {
        const c = p.get(MAP[gb])
        const r = rest[gb]
        const qp = unturn.clone().multiply(c.rot).multiply(r.cmuRot.clone().invert()).multiply(r.conv)
        const qc = new Quaternion().fromArray(src[i].q[bi])
        if (qc.dot(qp) < 0) qp.set(-qp.x, -qp.y, -qp.z, -qp.w)
        qc.slerp(qp, w)
        src[i].q[bi] = [qc.x, qc.y, qc.z, qc.w]
      })
      src[i].hip += (hipPrev - src[i].hip) * w
    }
  } else if (loop) {
    // close the loop: spread the gap between frame b and frame a over the cycle
    const pb = fk(skel, motion[b])
    let lowB = Infinity
    for (const nm of ['lfoot', 'rfoot', 'ltoes', 'rtoes']) lowB = Math.min(lowB, pb.get(nm).end.y, pb.get(nm).start.y)
    const hipB = (pb.get('root').start.y - lowB - restHip) / legLen
    const qa = new Quaternion(), qe = new Quaternion(), dq = new Quaternion(), I = new Quaternion(), tmp = new Quaternion()
    BONES.forEach((g, bi) => {
      const c = pb.get(MAP[g])
      const r = rest[g]
      qe.copy(unturn).multiply(c.rot).multiply(r.cmuRot.clone().invert()).multiply(r.conv)
      qa.fromArray(src[0].q[bi])
      dq.copy(qa).multiply(qe.clone().invert()) // rotates the end pose onto the start pose
      for (let i = 0; i < n; i++) {
        tmp.copy(I).slerp(dq, i / n)
        const w = tmp.clone().multiply(new Quaternion().fromArray(src[i].q[bi]))
        src[i].q[bi] = [w.x, w.y, w.z, w.w]
      }
    })
    const gB = opts.ground === 'cycle' ? Math.min(...src.map(f => f.low)) : lowB
    const dh = src[0].hip - (hipB + (lowB - gB) / legLen)
    for (let i = 0; i < n; i++) src[i].hip += dh * (i / n)
  }
  // zero-phase Gaussian filter at the source rate
  const kern = []
  for (let k = -pad; k <= pad; k++) kern.push(sigma > 0 ? Math.exp(-(k * k) / (2 * sigma * sigma)) : k === 0 ? 1 : 0)
  const at = i => (loop ? src[((i % n) + n) % n] : src[Math.max(0, Math.min(src.length - 1, i))])
  const off = loop ? 0 : a - lo
  const count = loop ? n : b - a
  const filt = []
  for (let i = 0; i < count; i++) {
    const c = i + off
    const ws = [], hipW = []
    let hip = 0, wsum = 0
    for (let k = -pad; k <= pad; k++) {
      ws.push(kern[k + pad])
      hipW.push(at(c + k))
      hip += at(c + k).hip * kern[k + pad]
      wsum += kern[k + pad]
    }
    filt.push({ q: BONES.map((_, bi) => qAverage(hipW.map(f => f.q[bi]), ws)), hip: hip / wsum })
  }
  // resample to fps (loops: exactly the cycle length)
  const outN = loop ? Math.max(2, Math.round((n * fps) / srcFps)) : Math.max(1, Math.floor(((count - 1) * fps) / srcFps) + 1)
  const out = { fps, bones: BONES, frames: [], hip: [], legLen: +legLen.toFixed(4), speed: +speed.toFixed(4) }
  if (loop) out.fps = +((outN * srcFps) / n).toFixed(4) // keep the true cycle time
  const qA = new Quaternion(), qB = new Quaternion()
  for (let j = 0; j < outN; j++) {
    const x = loop ? (j * n) / outN : (j * srcFps) / fps
    const i0 = Math.floor(x)
    const k = x - i0
    const A = filt[loop ? i0 % n : Math.min(count - 1, i0)]
    const B = filt[loop ? (i0 + 1) % n : Math.min(count - 1, i0 + 1)]
    const q = []
    for (let bi = 0; bi < BONES.length; bi++) {
      qA.fromArray(A.q[bi])
      qB.fromArray(B.q[bi])
      qA.slerp(qB, k)
      q.push(+qA.x.toFixed(5), +qA.y.toFixed(5), +qA.z.toFixed(5), +qA.w.toFixed(5))
    }
    out.frames.push(q)
    out.hip.push(+(A.hip + (B.hip - A.hip) * k).toFixed(5))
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
