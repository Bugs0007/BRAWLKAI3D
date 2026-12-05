# Export the CC0 MakeHuman (MPFB 2) bodies every hero is built on.
# Run (Blender 5.3 + MPFB extension, see docs/ONBOARDING.md "Character bodies"):
#   /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/export-bodies.py
# Do NOT pass --factory-startup: it turns the MPFB extension off.
#
# Output public/bodies/<name>.bin + public/bodies/bodies.json (read by src/render/char/mhbody.ts):
# - full MakeHuman base mesh topology (13380 verts, no decimation: clean and exactly symmetric), helper geometry
#   (tights, skirt, hair, eyeballs, teeth, tongue) removed;
# - MakeHuman "game_engine" skeleton fitted to the body, posed to a T-pose (arms straight out, the pose of the game
#   rig and of the mocap retarget) and applied as the rest pose;
# - MakeHuman's own skin weights, folded onto the 22 game bones (fingers -> hand, Root -> pelvis), 4 per vertex;
# - landmarks: eye centres and radii (from the eyeball helpers), mouth, head bounds.
# Game space: y up, the body faces -z, its left is -x (Blender: z up, faces -y, left is +x).
# Body only: hair, clothes, eyes and faces are built in code (CLAUDE.md rule 5).
import json
import math
import os
import struct

import bmesh
import bpy
from mathutils import Matrix, Vector
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

import bl_ext.blender_org.mpfb as _mpfb
TARGETS = os.path.join(os.path.dirname(_mpfb.__file__), 'data', 'targets')
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'bodies')
os.makedirs(OUT, exist_ok=True)

GAME_BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
              'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
              'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
              'thigh_l', 'calf_l', 'foot_l', 'ball_l',
              'thigh_r', 'calf_r', 'foot_r', 'ball_r']

# MakeHuman macro sliders (0..1). gender 1 = male. age 0.5 = 25 years. proportions 1 = idealised (longer legs).
BODIES = {
    'male_slim':     dict(gender=1.0, age=0.5, muscle=0.55, weight=0.38, proportions=0.9, height=0.5),
    'male_normal':   dict(gender=1.0, age=0.5, muscle=0.62, weight=0.5,  proportions=0.9, height=0.55),
    'male_heavy':    dict(gender=1.0, age=0.5, muscle=0.85, weight=0.72, proportions=0.85, height=0.65),
    'female_slim':   dict(gender=0.0, age=0.5, muscle=0.5,  weight=0.4,  proportions=0.9, height=0.5, cupsize=0.5, firmness=0.6,
                         limbs={'arms/{s}-upperarm-scale-horiz': 0.35, 'arms/{s}-lowerarm-scale-horiz': 0.3}),
    'female_normal': dict(gender=0.0, age=0.5, muscle=0.55, weight=0.5,  proportions=0.9, height=0.55, cupsize=0.55, firmness=0.6,
                         limbs={'arms/{s}-upperarm-scale-horiz': 0.35, 'arms/{s}-lowerarm-scale-horiz': 0.3}),
}


# Limb lengths (MakeHuman targets, the same on both sides): 0 = MakeHuman default. Tuned so that, arms down,
# the elbow is at the waist (0.63 H) and the wrist at the hip (0.485 H), and the knee is about halfway
# between the hip joint and the sole. For arms, MakeHuman's 'horiz' is the length axis. Positive = the "incr" target, negative = the "decr" target.
LIMBS = {'arms/{s}-upperarm-scale-horiz': 0.6, 'arms/{s}-lowerarm-scale-horiz': -0.25,
         'legs/{s}-upperleg-scale-vert': 1.0, 'legs/{s}-lowerleg-scale-vert': 0.0}


# relaxed finger curl per joint (radians): base, middle, tip. Thumb only a little.
FINGER_CURL = {'index': (0.22, 0.3, 0.2), 'middle': (0.26, 0.34, 0.22), 'ring': (0.3, 0.38, 0.24), 'pinky': (0.34, 0.42, 0.26), 'thumb': (0.0, 0.12, 0.1)}
CURL_SIGN = 1.0


# extra finger curl for the fist morph (radians, on top of FINGER_CURL): a relaxed half-closed fist, thumb on top
FIST_CURL = {'index': (0.75, 0.9, 0.6), 'middle': (0.8, 0.95, 0.6), 'ring': (0.8, 0.95, 0.6), 'pinky': (0.8, 0.9, 0.55), 'thumb': (0.0, 0.35, 0.35)}


def fist_morph(rig, mesh_ob):
    """Fist morph target: (vertex index, position delta, normal delta) in game axes, for the vertices that move.
    The game rig has no finger bones, so the fist is a morph target (sprint). Both hands, mirrored exactly."""
    from mathutils import kdtree
    dg = bpy.context.evaluated_depsgraph_get()
    mw = mesh_ob.matrix_world
    def snap():
        bpy.context.view_layer.update()
        ev = mesh_ob.evaluated_get(dg)
        me = ev.to_mesh()
        out = [(game(mw @ v.co), game((mw.to_3x3() @ v.normal).normalized())) for v in me.vertices]
        ev.to_mesh_clear()
        return out
    base = snap()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    for pb in rig.pose.bones:
        for f, curl in FIST_CURL.items():
            if pb.name.startswith(f + '_'):
                pb.rotation_mode = 'XYZ'
                pb.rotation_euler.x = curl[int(pb.name.split('_')[1]) - 1] * CURL_SIGN
    fist = snap()
    for pb in rig.pose.bones:
        pb.rotation_mode = 'XYZ'
        pb.rotation_euler = (0, 0, 0)
    bpy.ops.object.mode_set(mode='OBJECT')
    d = [([f[0][k] - b[0][k] for k in range(3)], [f[1][k] - b[1][k] for k in range(3)]) for b, f in zip(base, fist)]
    # mirror: average each delta with its twin's (x flipped), so the hands match exactly
    kd = kdtree.KDTree(len(base))
    for i, (p, _) in enumerate(base):
        kd.insert(p, i)
    kd.balance()
    out = []
    for i, (p, _) in enumerate(base):
        j = kd.find((-p[0], p[1], p[2]))[1]
        dp = [(d[i][0][0] - d[j][0][0]) / 2, (d[i][0][1] + d[j][0][1]) / 2, (d[i][0][2] + d[j][0][2]) / 2]
        dn = [(d[i][1][0] - d[j][1][0]) / 2, (d[i][1][1] + d[j][1][1]) / 2, (d[i][1][2] + d[j][1][2]) / 2]
        if max(abs(c) for c in dp) > 1e-5:
            out.append((i, dp, dn))
    return out


def apply_limbs(human, limbs):
    for t, w in limbs.items():
        if not w:
            continue
        for side in ('l', 'r'):
            name = t.format(s=side) + ('-incr' if w > 0 else '-decr')
            path = os.path.join(TARGETS, name + '.target.gz')
            TargetService.load_target(human, path, weight=abs(w), name=name.split('/')[-1])


# shoulder and armpit weight smoothing: (factor, repeat, rings of torso around the shoulder zone)
SHOULDER_SMOOTH = (0.0, 0, 0)


def smooth_shoulders(human):
    """Smooth the bone weights of the shoulder and armpit (MakeHuman changes them sharply there, so the armpit
    collapses when the arm hangs down). Bone groups only: the selection groups ('body', 'joint-*') are kept."""
    factor, repeat, rings = SHOULDER_SMOOTH
    if not repeat:
        return
    zone = {g.index for g in human.vertex_groups if g.name.startswith(('clavicle_', 'upperarm_'))}
    bpy.context.view_layer.objects.active = human
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='DESELECT')
    bpy.ops.object.mode_set(mode='OBJECT')
    for v in human.data.vertices:
        v.select = any(g.group in zone and 0.02 < g.weight < 0.98 for g in v.groups)
    bpy.ops.object.mode_set(mode='EDIT')
    for _ in range(rings):
        bpy.ops.mesh.select_more()
    bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
    human.data.use_paint_mask_vertex = True
    bpy.ops.object.vertex_group_smooth(group_select_mode='BONE_DEFORM', factor=factor, repeat=repeat)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode='BONE_DEFORM', lock_active=False)
    human.data.use_paint_mask_vertex = False
    bpy.ops.object.mode_set(mode='OBJECT')


def ground(human):
    """Soles on the floor again: limb targets change the leg length after MakeHuman placed the feet."""
    gi = human.vertex_groups['body'].index
    low = min(v.co.z for v in human.data.vertices if any(g.group == gi for g in v.groups))
    for v in human.data.vertices:
        v.co.z -= low


def head_height(human, rig):
    """Crown to chin, from the head-weighted skin."""
    hi = human.vertex_groups['head'].index
    pts = [v.co for v in human.data.vertices if any(g.group == hi and g.weight > 0.5 for g in v.groups)]
    crown = max(p.z for p in pts)
    chin = min(p.z for p in pts if p.y < -0.04 and abs(p.x) < 0.03)
    return crown - chin


def b_ankle(rig):
    return (rig.matrix_world @ rig.data.bones['foot_l'].head_local).z


def proportions(rig):
    b = lambda n: rig.matrix_world @ rig.data.bones[n].head_local
    sh, el, wr = b('upperarm_l'), b('lowerarm_l'), b('hand_l')
    elbow = sh.z - (el - sh).length  # arms hanging down
    return elbow, elbow - (wr - el).length, b('calf_l').z, b('thigh_l').z


def game(v):
    """Blender (x, y, z) -> game (x, y, z): left +x -> -x, up z -> y, facing -y -> -z."""
    return (-v[0], v[2], v[1])


def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.armatures, bpy.data.materials):
        for d in list(coll):
            coll.remove(d)


def group_centre(mesh_ob, name):
    gi = mesh_ob.vertex_groups[name].index
    pts = [v.co.copy() for v in mesh_ob.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)]
    c = sum(pts, Vector()) / len(pts)
    r = max((p - c).length for p in pts)
    return c, r


# bind pose: arms ARM_REST below horizontal (0 = T-pose). An A-pose halves the turn to a hanging arm, so the
# armpit and shoulder do not collapse in idle, walk and run (linear skinning squashes them at large turns).
ARM_REST = math.radians(45)


def t_pose(rig):
    """Arms straight, ARM_REST below horizontal (+-x in Blender), forearm and hand in line: the game rig's rest pose."""
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    for side, sx in (('l', 1.0), ('r', -1.0)):
        for name in (f'upperarm_{side}', f'lowerarm_{side}', f'hand_{side}'):
            pb = rig.pose.bones[name]
            bpy.context.view_layer.update()
            m = rig.matrix_world @ pb.matrix
            head = m.translation.copy()
            cur = (rig.matrix_world @ pb.tail) - head
            want = Vector((sx * math.cos(ARM_REST), 0.0, -math.sin(ARM_REST)))
            rot = cur.normalized().rotation_difference(want).to_matrix().to_4x4()
            new = Matrix.Translation(head) @ rot @ Matrix.Translation(-head) @ m
            pb.matrix = rig.matrix_world.inverted() @ new
            bpy.context.view_layer.update()
    # relaxed hands: fingers a little curled (the game rig has no finger bones, so this is baked into the mesh)
    for pb in rig.pose.bones:
        for f, curl in FINGER_CURL.items():
            if pb.name.startswith(f + '_'):
                pb.rotation_mode = 'XYZ'
                pb.rotation_euler.x = curl[int(pb.name.split('_')[1]) - 1] * CURL_SIGN
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode='OBJECT')


def apply_pose_as_rest(rig, mesh_ob):
    """Bake the current pose into the mesh and make it the rest pose of the skeleton (weights are kept)."""
    arm_mod = next(m for m in mesh_ob.modifiers if m.type == 'ARMATURE')
    bpy.context.view_layer.objects.active = mesh_ob
    bpy.ops.object.modifier_apply(modifier=arm_mod.name)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='POSE')
    bpy.ops.pose.select_all(action='SELECT')
    bpy.ops.pose.armature_apply(selected=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    mod = mesh_ob.modifiers.new('rig', 'ARMATURE')
    mod.object = rig


def remove_helpers(mesh_ob):
    gi = mesh_ob.vertex_groups['body'].index
    bm = bmesh.new()
    bm.from_mesh(mesh_ob.data)
    dl = bm.verts.layers.deform.active
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if gi not in v[dl]], context='VERTS')
    bm.to_mesh(mesh_ob.data)
    bm.free()


def game_bone_of(rig, name):
    """The game bone a MakeHuman bone's weight goes to: itself, or its nearest game-bone ancestor (Root -> pelvis)."""
    b = rig.data.bones.get(name)
    while b is not None and b.name not in GAME_BONES:
        b = b.parent
    return b.name if b is not None else 'pelvis'


def mirror_pairs(mesh_ob):
    """Index of each vertex's mirror twin (the unposed MakeHuman mesh is exactly symmetric)."""
    from mathutils import kdtree
    vs = [v.co for v in mesh_ob.data.vertices]
    kd = kdtree.KDTree(len(vs))
    for i, v in enumerate(vs):
        kd.insert(v, i)
    kd.balance()
    return [kd.find((-v.x, v.y, v.z))[1] for v in vs]


def symmetrize(mesh_ob, pairs):
    """Average each vertex with its mirrored twin, so posing round-off cannot make the two sides differ."""
    vs = mesh_ob.data.vertices
    co = [v.co.copy() for v in vs]
    for i, j in enumerate(pairs):
        a, b = co[i], co[j]
        vs[i].co = Vector(((a.x - b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2))
    mesh_ob.data.update()


def symmetry_error(mesh_ob):
    from mathutils import kdtree
    vs = [v.co for v in mesh_ob.data.vertices]
    kd = kdtree.KDTree(len(vs))
    for i, v in enumerate(vs):
        kd.insert(v, i)
    kd.balance()
    return max(kd.find((-v.x, v.y, v.z))[2] for v in vs)


manifest = {'format': 'brawlkai-mhbody-1', 'bones': GAME_BONES, 'bodies': {}}
for name, macro in BODIES.items():
    clear_scene()
    info = TargetService.get_default_macro_info_dict()
    info.update({k: v for k, v in macro.items() if k != 'limbs'})
    human = HumanService.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=False,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=info)
    bpy.context.view_layer.objects.active = human
    human.select_set(True)
    apply_limbs(human, {**LIMBS, **macro.get('limbs', {})})
    if human.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    ground(human)
    rig = HumanService.add_builtin_rig(human, 'game_engine', import_weights=True)
    for m in list(human.modifiers):
        if m.type != 'ARMATURE':
            human.modifiers.remove(m)
    pairs = mirror_pairs(human)
    smooth_shoulders(human)
    t_pose(rig)
    apply_pose_as_rest(rig, human)
    symmetrize(human, pairs)
    # landmarks before the helpers go (the eyes do not move in the T-pose)
    le, lr = group_centre(human, 'helper-l-eye')
    re_, rr = group_centre(human, 'helper-r-eye')
    mouth, _ = group_centre(human, 'joint-mouth')
    remove_helpers(human)
    fist = fist_morph(rig, human)
    me = human.data
    me.calc_loop_triangles()
    mw = human.matrix_world
    # vertices: position, normal, 4 game-bone joints + weights
    # only skeleton bones carry skin weight ('body', 'joint-*', 'helper-*' are selection groups, not weights)
    gidx = {g.index: game_bone_of(rig, g.name) for g in human.vertex_groups if g.name in rig.data.bones}
    pos, nrm, joints, weights = [], [], [], []
    for v in me.vertices:
        p = game(mw @ v.co)
        n = game((mw.to_3x3() @ v.normal).normalized())
        acc = {}
        for g in v.groups:
            if g.weight <= 0 or g.group not in gidx:
                continue
            bn = gidx[g.group]
            acc[bn] = acc.get(bn, 0.0) + g.weight
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:4] or [('pelvis', 1.0)]
        s = sum(w for _, w in top)
        top = top + [('pelvis', 0.0)] * (4 - len(top))
        pos += p
        nrm += n
        joints += [GAME_BONES.index(b) for b, _ in top]
        weights += [w / s for _, w in top]
    tris = [i for t in me.loop_triangles for i in t.vertices]
    bones = {b: [round(c, 5) for c in game(rig.matrix_world @ rig.data.bones[b].head_local)] for b in GAME_BONES}
    head_pts = [game(mw @ v.co) for v in me.vertices if v.co.z > (rig.matrix_world @ rig.data.bones['head'].head_local).z]
    hb = [[min(p[i] for p in head_pts) for i in range(3)], [max(p[i] for p in head_pts) for i in range(3)]]
    nv, nt = len(me.vertices), len(tris)
    with open(os.path.join(OUT, name + '.bin'), 'wb') as f:
        f.write(struct.pack(f'<{nv * 3}f', *pos))
        f.write(struct.pack(f'<{nv * 3}f', *nrm))
        f.write(struct.pack(f'<{nv * 4}H', *joints))
        f.write(struct.pack(f'<{nv * 4}f', *weights))
        f.write(struct.pack(f'<{nt}H', *tris))
        if nt % 2:
            f.write(b'\0\0')  # 4-byte alignment for the Float32 data after it
        # fist morph (sparse): Uint32 vertex index, Float32 position delta xyz, Float32 normal delta xyz
        f.write(struct.pack(f'<{len(fist)}I', *[i for i, _, _ in fist]))
        f.write(struct.pack(f'<{len(fist) * 3}f', *[c for _, dp, _ in fist for c in dp]))
        f.write(struct.pack(f'<{len(fist) * 3}f', *[c for _, _, dn in fist for c in dn]))
    height = max(p[1] for p in zip(pos[0::3], pos[1::3], pos[2::3]))
    manifest['bodies'][name] = {
        'verts': nv, 'indices': nt, 'fist': len(fist), 'height': round(height, 4), 'bones': bones,
        'eyes': {'l': [round(c, 5) for c in game(mw @ le)], 'r': [round(c, 5) for c in game(mw @ re_)], 'radius': round((lr + rr) / 2, 5)},
        'mouth': [round(c, 5) for c in game(mw @ mouth)],
        'headBox': [[round(c, 5) for c in hb[0]], [round(c, 5) for c in hb[1]]],
        'symmetryError': round(symmetry_error(human), 6),
        'macro': macro,
    }
    el, wr, kn, hp = proportions(rig)
    hh = head_height(human, rig)
    print('PROP', name, f'heads {height / hh:.2f} (7.5)  elbow {el / height:.3f}H (0.63)  wrist {wr / height:.3f}H (0.485)  knee {kn:.3f} mid {hp / 2:.3f}  ankle {b_ankle(rig):.3f}')
    print('BODY', name, nv, 'verts', nt // 3, 'tris', 'height', round(height, 3), 'sym', manifest['bodies'][name]['symmetryError'])

with open(os.path.join(OUT, 'bodies.json'), 'w') as f:
    json.dump(manifest, f, indent=1)
print('done', len(manifest['bodies']), 'bodies')
