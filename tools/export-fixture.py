# Export CC0 MPFB 2 humanoid fixtures WITH skeleton (game_engine rig) as GLB.
# Run: blender -b --factory-startup -P tools/export-fixture.py
# Output: public/heroes/_fixture/model.glb (normal proportions)
#         public/heroes/_fixture_long/model.glb (long legs, short arms, big head)
# These test the per-hero model pipeline (docs/ADDING-A-HERO-MODEL.md). Not anime characters.
import bpy, os, math

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'heroes')
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService


def make(long_variant):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    info = TargetService.get_default_macro_info_dict()
    info.update(dict(gender=0.5, age=0.5, muscle=0.5, weight=0.5, proportions=0.5, height=0.5))
    human = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=False,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=info)
    bpy.context.view_layer.objects.active = human
    human.select_set(True)
    if human.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    rig = HumanService.add_builtin_rig(human, 'game_engine', import_weights=True)
    # apply the mask modifier (drops helper geometry) and decimate, keeping weights
    for m in list(human.modifiers):
        if m.type == 'ARMATURE':
            human.modifiers.remove(m)
    bpy.ops.object.select_all(action='DESELECT')
    human.select_set(True)
    bpy.context.view_layer.objects.active = human
    print('mods', [m.name for m in human.modifiers], 'polys', len(human.data.polygons))
    for m in list(human.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e: print('modifier', m.name, e)
    print('after mods polys', len(human.data.polygons))
    mod = human.modifiers.new('dec', 'DECIMATE')
    mod.ratio = 0.35
    bpy.ops.object.modifier_apply(modifier='dec')
    print('after decimate polys', len(human.data.polygons))
    mod = human.modifiers.new('Armature', 'ARMATURE')
    mod.object = rig
    # one plain material (a flat grey-tan colour; the fixture is a test body, not a hero)
    mat = bpy.data.materials.new('fixture')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (0.62, 0.55, 0.5, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.8
    human.data.materials.clear()
    human.data.materials.append(mat)
    # keep only the deform skeleton: remove the Root helper constraint-free extras if any
    if long_variant:
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='POSE')
        pb = rig.pose.bones
        def sc(name, x, y, z):
            pb[name].scale = (x, y, z)
        for s in ('l', 'r'):
            for n in ('thigh', 'calf'):
                pb[f'{n}_{s}'].scale = (1.0, 1.12, 1.0)
            rig.data.bones[f'foot_{s}'].inherit_scale = 'NONE'
            rig.data.bones[f'ball_{s}'].inherit_scale = 'NONE'
            pb[f'upperarm_{s}'].scale = (1.0, 0.7, 1.0)
            pb[f'lowerarm_{s}'].scale = (1.0, 0.7, 1.0)
            rig.data.bones[f'hand_{s}'].inherit_scale = 'NONE'
        pb['head'].scale = (1.5, 1.5, 1.5)
        bpy.context.view_layer.update()
        # bake the pose into the mesh and make it the rest pose
        bpy.context.view_layer.objects.active = human
        bpy.ops.object.mode_set(mode='OBJECT') if bpy.context.mode != 'OBJECT' else None
        bpy.context.view_layer.objects.active = human
        bpy.ops.object.modifier_apply(modifier='Armature')
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='POSE')
        bpy.ops.pose.armature_apply()
        bpy.ops.object.mode_set(mode='OBJECT')
        mod = human.modifiers.new('Armature', 'ARMATURE')
        mod.object = rig
    # feet on the floor
    bpy.ops.object.select_all(action='DESELECT')
    human.select_set(True); rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    return human, rig


for name, lng in (('_fixture', False), ('_fixture_long', True)):
    human, rig = make(lng)
    # move so the lowest vertex sits at z = 0
    bpy.context.view_layer.update()
    zmin = min((human.matrix_world @ v.co).z for v in human.data.vertices)
    rig.location.z -= zmin
    bpy.context.view_layer.update()
    dz = max((human.matrix_world @ v.co).z for v in human.data.vertices)
    print(name, 'verts', len(human.data.vertices), 'tris', len(human.data.polygons), 'height', dz, 'pelvis z', (rig.matrix_world @ rig.data.bones['pelvis'].head_local).z)
    out = os.path.join(root, name)
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, 'model.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=False,
                              export_skins=True, export_def_bones=False, export_animations=False,
                              export_yup=True)
    print('wrote', path)
