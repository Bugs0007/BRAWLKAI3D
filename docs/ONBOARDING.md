# Onboarding: work on Brawlkai 3D (for friends and their Claude)

## 1. Set up (10 minutes)
1. Install Node 22 and Git.
2. Clone the repo (Bhagath must add you as a collaborator first).
3. `npm install`
4. `npm run dev` and open http://localhost:5173/?mode=train&hero=ember
5. Click the game. Move with W A S D. Esc frees the mouse.
6. Run `npx playwright install` once (browsers for the e2e and frame-gap checks).
7. Run `npm run gates` once. If it passes, your machine is ready.

Some files are not in the repo on purpose (they are large or have unclear rights):
- `references/` pictures and clips: ask Bhagath for the folder. The text files are in the repo.
- `third_party/small-magic-mit/` and `third_party/three-avbd-src/`: reference clones. Only needed if you work on a port from them. See `third_party/README.md`.
- `tools/mocap/`: raw CMU motion capture (a download cache). Only needed to re-bake animation clips. Get it with `node tools/anim/fetch-mocap.mjs`.
- `graphify-out/`: an optional local code graph (the `graphify` tool). Each person builds their own. Not needed.

Generated files ARE in the repo, so you do not need Blender or mocap to run or change the game:
- `public/anims/*.json`: baked animation clips (from `tools/anim/bake.mjs`).
- `public/bodies/*.bin` + `bodies.json`: the MakeHuman bodies (from `tools/export-bodies.py`).
Change them only with their tool. Never edit them by hand.

## 2. If you use Claude Code
Open Claude Code in the repo folder. Paste this first:

```
Read CLAUDE.md, docs/ONBOARDING.md, docs/ARCHITECTURE.md and docs/PROGRESS.md. Then tell me in 10 lines how the project works and what the hard rules are. Do not change any file yet.
```

Then ask for your task. Good habits:
- Say which file or hero the task is about.
- Ask Claude to run `npm run typecheck && npm test` before it says "done".
- Ask Claude to log a sim behaviour change in `docs/DECISIONS.md` and to update `docs/PROGRESS.md`.

## 3. The hard rules (short form)
The full text is in `CLAUDE.md`.
1. **No nerfs.** Do not lower any hero stat, damage, HP, cooldown or range without Bhagath's approval. Balance with buffs, new mechanics or bot behaviour.
2. **Keep `src/sim` deterministic.** No `Math.random`, no `Date`, no `**`. Use `world.rng` and `dmath.ts`.
3. **Render never writes to the sim.**
4. **No ripped or fan models, no downloaded animations.** Allowed outside assets: CC0 MakeHuman bodies and CMU motion capture. A hero `.glb` needs an `ASSET-LICENSE.txt` (a test checks this).
5. **Licences:** from Small Magic use only the MIT code listed in `THIRD-PARTY-NOTICES.md`. Never copy Flowbound art, names or sound.
6. **Every menu must work with the mouse.**
7. **Each hero keeps its own moves.** Never reuse one hero's move for another.
8. **Commits:** commit as yourself. Do not add Claude as co-author. Work on a branch and open a pull request. Do not push to `main` without a review.
9. **Keep the repo private.** It has anime characters.

## 4. Recipes

### Add a hero
1. Copy a hero file with a similar style (for example `src/data/heroes/zoro.ts`) to `src/data/heroes/<id>.ts`. The registry finds it by itself.
2. Change `id`, `name`, `anime`, `stats`, `shift`, `look`, `kit`.
3. Build each move from the ability library (see `src/data/heroes/types.ts`). Give every move its own numbers, colours and animation.
4. Open `/?lab=chars` to see the look. Open `/?mode=train&hero=<id>` to test the moves.
5. Run `npm test`. `tests/roster.test.ts` checks the hero.
6. Add the hero to `docs/ROSTER.md` (it is generated from the data by a script in `tools/`; ask Claude to regenerate it).
7. Optional: give the hero a `.glb` model (`docs/ADDING-A-HERO-MODEL.md`).

### Add a map
1. Copy `src/data/maps/test-arena.ts` to `src/data/maps/<id>.ts`. Build the level with boxes, the heightfield, hazards, props and walls.
2. Register it in `src/sim/level/registry.ts` (`MAP_IDS` and `loadLevel`).
3. Open `/?map=<id>&mode=train`.
4. Give it at least 8 spawn points.

### Tune numbers
- Movement: `docs/specs/movement-tuning.json`, or the sliders in `/?lab=move` (press the copy button to export JSON).
- Combat: `docs/specs/combat-tuning.json`.
- A tuning change changes the golden hash. See the next recipe.

### Change sim behaviour (and update the golden hash)
1. Make the change. Run `npm test`. The determinism test will fail and print the new hash.
2. If the change is on purpose, put the new hash in `tests/golden.json`.
3. Write one line in `docs/DECISIONS.md`: what changed and why the hash changed.
4. Run `npm run test:e2e`. The hash must match in Chromium, Firefox and WebKit.

### Change or add an animation
- Look at `/?lab=anim`. The state list is in `docs/ANIMATION-STATUS.md`.
- Procedural poses: `src/render/char/poses.ts`. State mapping: `src/render/char/machine.ts`. Blending and layers: `animator.ts`, `layers.ts`.
- New baked clips come from CMU data through `tools/anim/bake.mjs`.

### Change the character bodies (MakeHuman)
Every hero stands on a CC0 MakeHuman body: `male_slim`, `male_normal`, `male_heavy`, `female_slim`, `female_normal`. A hero's `look.build` and `look.sex` pick the body (`src/render/char/mhbody.ts`, `bodyFor`). Hair, clothes, eyes and brows are built in code on top (`look.ts`, `buildMakeHuman`); clothes are shells cut from the body mesh, so they always fit.
- To change body shapes you need Blender 5.3 and the MPFB 2 extension (Blender: Edit > Preferences > Get Extensions > search "MPFB" > Install).
- Change the sliders in `BODIES` in `tools/export-bodies.py`, then run `/Applications/Blender.app/Contents/MacOS/Blender -b -P tools/export-bodies.py` (Windows: `blender.exe -b -P tools/export-bodies.py`). Do not add `--factory-startup`: it turns MPFB off.
- The script prints `sym 0.0` per body. `tests/mhbody.test.ts` checks symmetry, the T-pose and that every hero builds.
- `?body=code` in the URL shows the old code-built bodies, for comparison.
- Only CC0 MakeHuman/MPFB bodies are allowed (CLAUDE.md rule 5). No downloaded clothes, hair or skins.

### Re-bake animation clips (CMU mocap)
1. `node tools/anim/fetch-mocap.mjs` (downloads only the trials `bake.mjs` uses).
2. Change `CLIPS` in `tools/anim/bake.mjs`. `node tools/anim/survey.mjs 09_09` shows gait cycles and speed of a trial.
3. `node tools/anim/bake.mjs`, then `npx vitest run tests/anim.test.ts tests/smooth.test.ts tests/sprint.test.ts`.

### Check performance
`npm run check:frames` (no frame over 30 ms) and `npm run check:size` (bundle budget).

## 5. Pull request checklist
- [ ] `npm run gates` passes.
- [ ] No new ban in `tests/sim-rules.test.ts` triggers.
- [ ] If the golden hash changed, it is on purpose and logged in `docs/DECISIONS.md`.
- [ ] `docs/PROGRESS.md` has one new log line.
- [ ] No hero got weaker.
- [ ] No new asset without a licence entry in `THIRD-PARTY-NOTICES.md`.
- [ ] Generated files (`public/anims`, `public/bodies`) changed only through their tool, and the tool change is in the same pull request.
