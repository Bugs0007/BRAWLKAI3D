# Adding a hero model (.glb)

A hero works without a model: the game builds the generic body from the hero's `look`.
Use these steps to give a hero its own 3D model. The sim does not change: only the picture changes.

1. Get a humanoid `.glb`. It needs one skeleton, T-pose or A-pose, metres, under 30,000 triangles.
   The licence must allow the game to ship it. Only CC0 MakeHuman / MPFB bodies are allowed without approval (CLAUDE.md rule 5).
   Never use a fan model or a ripped game model.
2. Check the bone names. Mixamo, VRM, game-engine and Rigify-like names work. The list is in `assets/heroes/README.md`.
   Pelvis, head, both arms and both legs are required.
3. Put the file at `public/heroes/<id>/model.glb`. `<id>` is the hero id.
4. Copy `assets/heroes/_template/ASSET-LICENSE.txt` to `assets/heroes/<id>/ASSET-LICENSE.txt`. Fill every line.
   Add a short `assets/heroes/<id>/README.md` (what the model is, where it came from).
5. In `src/data/heroes/<id>.ts` add the field:
   `model: { glb: '/heroes/<id>/model.glb', heightM: 1.8 }`
   `heightM` is the standing height on screen in metres. The default is 1.7. Other fields are optional: `offset`, `boneMap`, `rig`.
   For odd bone names use `boneMap: { upperarm_l: 'MyArmBone_L' }`.
6. Look at it: open `/?lab=chars`, pick the hero, press the clip buttons. The model loads in a moment.
   Use COMPARE (`/?lab=chars&compare`) to check the height against the other heroes.
   To try a file before you add the hero field, open `/?lab=chars&model=<id>`.
7. Run `npx vitest run` (the licence test must pass) and `npm run build`.
8. If a bone looks wrong, check the console. The loader prints one warning when the model fails and the game shows the generic body.

Notes
- The model is turned to face -z by itself. It is moved so the feet stand on the floor.
- Hair, cloth or tail bones named `hair_*`, `cloth_*`, `tail_*` or `*spring*` swing with the body.
- Missing spine, neck, clavicle and toe bones are added as empty helper bones.
- The hurtbox and the capsule stay the same, whatever `heightM` is. Balance does not change.
