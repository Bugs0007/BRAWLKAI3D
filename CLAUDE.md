# BRAWLKAI 3D: developer guide (read every session)

3D third-person browser arena brawler. Flowbound-style flow movement and element powers. Small Magic-style living terrain and destruction. Code-built low-poly anime-style fighters. Sister project of Brawlkai 2D (Desktop/SUPAFIGH, live at brawlkai.vercel.app), which stays untouched.

Start here: docs/ONBOARDING.md (how to work here), docs/ARCHITECTURE.md (how it works), docs/PROGRESS.md (where we are), docs/PLAN.md (phases), docs/RESEARCH.md (licences), docs/DECISIONS.md (why).

Contributors (Bhagath's friends and their Claude): read docs/ONBOARDING.md first. Work on a branch, open a pull request, commit as yourself. The rules below apply to everyone. Where a rule says "Bhagath", ask him in the pull request.

## The one rule of the architecture
src/sim is pure TypeScript. It never imports three.js or any browser API. It is deterministic: fixed 60 Hz step, seeded RNG only, no Math.random, no Date, no unordered iteration that changes results. src/render reads sim state and events and never writes to the sim.

## Hard rules from Bhagath
1. Never nerf any hero (stats, damage, HP, cooldowns, range) without his approval. Balance with buffs, new mechanics or bot behaviour.
2. Anime heroes get only their own canon moves and look. Never reuse one hero's move for another. The model must match the reference images he gives. If not sure, ask.
3. Do not commit or push. Bhagath commits and pushes himself. Never add Claude as co-author or contributor.
4. Licences: from Small Magic use only code at commit 5a8fc4b (v2.2.1, MIT) and the MIT parts (vendor/three-avbd, src/physics/). Keep every MIT notice in THIRD-PARTY-NOTICES.md and a header in each ported file. Never copy later Small Magic code, the Mixamo wizard, Sonniss sounds, or any Flowbound art, names or sound. third_party/ is reference only and git-ignored.
5. Characters: the only allowed outside assets are CC0 MakeHuman / MPFB base-body exports and CMU motion capture clips. Hair, outfits, faces and the anime look are built in code. No other downloaded models or animations (no Mixamo, no fan models).
6. Every menu works with the mouse. Matches use keyboard and mouse, gamepad, or touch.
7. Reports to Bhagath: ASD-STE100 (short sentences, simple words, one meaning per word, active voice). Concise. Say plainly what does not work.
8. Save credits: give bulk work (tests, data tables, survey runs, art variants, docs) to Sonnet sub-agents. Keep architecture and core sim work on the main agent.
9. For any visual work, match the images and clips in references/. If a needed reference is missing, say which one.
10. Bhagath delegated game decisions to Claude: make the call, log it in docs/DECISIONS.md, keep going. Only the 3 feel STOPs in docs/PLAN.md (after Phase 2, 3, 7) need him: end the turn and wait there. Phase 0's STOP is now a report, not a wait.

## Quality gates (each phase)
npm run typecheck, npm test, npm run test:e2e, determinism check (same seed twice gives the same snapshot hash), frame-gap check (no frame > 30 ms in the lab scene on high), bundle size. From Phase 4: bot balance survey before and after.
Then update docs/PROGRESS.md (tick + log line) and docs/DECISIONS.md.

## Assets and tools (generated files are committed)
- public/anims/*.json: baked CMU clips. Made by `node tools/anim/bake.mjs`. Raw mocap is a git-ignored cache: `node tools/anim/fetch-mocap.mjs`.
- public/bodies/*.bin + bodies.json: the 5 MakeHuman bodies every hero stands on (src/render/char/mhbody.ts). Made by `Blender -b -P tools/export-bodies.py` (Blender 5.3 + MPFB 2, no --factory-startup). Must stay exactly symmetric (tests/mhbody.test.ts).
- Never hand-edit generated files. Change the tool, re-run it, commit both. Details: docs/ONBOARDING.md recipes.
- Playwright browsers: `npx playwright install` once, or e2e and the frame-gap check cannot run.

## graphify (optional, local only)

If graphify is installed and graphify-out/ exists (git-ignored, each person builds their own), use it. Otherwise read the files directly.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
