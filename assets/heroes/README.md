# Hero models (.glb)

Each hero may have one 3D model. Without a model the game uses the generic code-built body.
Steps: docs/ADDING-A-HERO-MODEL.md.

## Folders

| Path | Holds |
|---|---|
| `public/heroes/<id>/model.glb` | the model the game loads (URL `/heroes/<id>/model.glb`) |
| `assets/heroes/<id>/README.md` | what the model is, where it came from |
| `assets/heroes/<id>/ASSET-LICENSE.txt` | author, source URL, licence, date, changes (copy `_template`) |

`<id>` is the hero id in `src/data/heroes/<id>.ts`. Folders that start with `_` are test fixtures and templates.
The test `tests/asset-license.test.ts` fails when a `.glb` has no filled-in licence file.

## What the model must be

- A humanoid with one skeleton (one root, no scale on bones, units in metres).
- T-pose or A-pose. It may face +z or -z: the game finds out and turns it.
- Under 30,000 triangles. One set of skinned meshes. Blend shapes are ignored.
- Bones with these names (any one style; case is ignored):

| Our bone | Mixamo | VRM | Game engine | Blender / Rigify like |
|---|---|---|---|---|
| pelvis | Hips | J_Bip_C_Hips | pelvis | hips |
| spine_01..03 | Spine, Spine1, Spine2 | Spine, Chest, UpperChest | spine_01..03 | spine, chest |
| neck_01 | Neck | Neck | neck_01 | neck |
| head | Head | Head | head | head |
| clavicle_l/r | LeftShoulder | J_Bip_L_Shoulder | clavicle_l | shoulder.L |
| upperarm_l/r | LeftArm | J_Bip_L_UpperArm | upperarm_l | upper_arm.L |
| lowerarm_l/r | LeftForeArm | J_Bip_L_LowerArm | lowerarm_l | forearm.L |
| hand_l/r | LeftHand | J_Bip_L_Hand | hand_l | hand.L |
| thigh_l/r | LeftUpLeg | J_Bip_L_UpperLeg | thigh_l | thigh.L |
| calf_l/r | LeftLeg | J_Bip_L_LowerLeg | calf_l | shin.L |
| foot_l/r | LeftFoot | J_Bip_L_Foot | foot_l | foot.L |
| ball_l/r | LeftToeBase | J_Bip_L_ToeBase | ball_l | toe.L |

Missing spine_02, spine_03 (short spines), neck, clavicle and ball bones are added as empty helper bones.
Pelvis, head, arms and legs are required. For odd names, set `model.boneMap` in the hero file.

- Optional spring bones: a bone named `*spring*`, or with the prefix `hair_`, `cloth_` or `tail_`, swings with the body motion.
  Give them a chain of bones under a mapped bone (head, spine_03 ...).

## Licences

Only CC0 MakeHuman / MPFB bodies and CMU mocap are allowed as outside assets without approval (CLAUDE.md rule 5).
Never use a fan model or a ripped game model.
