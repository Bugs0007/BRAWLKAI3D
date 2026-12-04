# Export three CC0 MakeHuman (MPFB 2) base bodies as decimated GLB files.
# Run: blender -b --factory-startup -P tools/export-bodies.py
# Output: public/bodies/{slim,normal,heavy}.glb. Body only, no outfit, no hair.
import bpy, os, sys

out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'bodies')
os.makedirs(out, exist_ok=True)

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

BUILDS = {
    'slim':   dict(gender=0.5, age=0.5, muscle=0.4, weight=0.35, proportions=0.5, height=0.5),
    'normal': dict(gender=0.5, age=0.5, muscle=0.5, weight=0.5,  proportions=0.5, height=0.5),
    'heavy':  dict(gender=0.5, age=0.5, muscle=0.8, weight=0.75, proportions=0.5, height=0.55),
}

for name, macro in BUILDS.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    info = TargetService.get_default_macro_info_dict()
    info.update(macro)
    human = HumanService.create_human(mask_helpers=True, detailed_helpers=False, extra_vertex_groups=False,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=info)
    bpy.context.view_layer.objects.active = human
    human.select_set(True)
    if human.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
    for m in list(human.modifiers):
        try: bpy.ops.object.modifier_apply(modifier=m.name)
        except Exception as e: print('modifier', m.name, e)
    # drop helper geometry (mask helpers) if any vertex groups mark them
    mod = human.modifiers.new('dec', 'DECIMATE')
    mod.ratio = 0.12
    bpy.ops.object.modifier_apply(modifier='dec')
    print(name, 'verts', len(human.data.vertices), 'height', human.dimensions.z)
    path = os.path.join(out, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True)
    print('wrote', path)
