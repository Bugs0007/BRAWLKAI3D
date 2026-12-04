Paste everything below the line into Claude Code, opened in the BRAWLKAI3D folder (Desktop/BRAWLKAI3D).

---

STEP 0 (skip if done). First check whether a mod named "Work live" is already loaded in this session. If it is, skip Step 0 completely and go straight to THE TASK. If it is not loaded, do this:

Use your mod authoring skill to build a mod named "Work live" for this session. I want to watch the work happen live, not read a summary at the end. It is read-only, local, no network, real data only. Where data is not available, show a greyed "not available" tile, never an estimate. Keep its state file and its images inside the mod's own folder, not the repo.

A panel beside the chat that updates live:
1. Header: big session clock, session cost, and a context-size ring that changes color at 70%, 85% and 95%.
2. Workflow: segmented progress bar, one segment per task (done green, current blue and pulsing, pending hollow), the current task name large, and percent done.
3. Timeline: swimlanes, one for main and one per subagent. Each tool call is a bar whose width is its duration. Colors: read and search blue, edit and write amber, bash and tests purple, failed red. Moving now-line, last 10 minutes, detail on hover.
4. Agents: four avatar slots (main agent is slot 1, subagents take the next free slot in the order they start, reuse slots after a subagent finishes). Each slot shows a round avatar image, the agent's name, its current tool or task in one line, and its runtime. States: idle (dim), working (pulsing ring), done (check), failed (red ring). Draw thin lines from main to each active subagent. Load the avatar images from an "avatars" subfolder inside the mod's folder, named slot-1.png to slot-4.png. I will supply these images myself. If a file is missing, show a simple original placeholder (a plain colored circle with the slot number). Do not draw or recreate any existing copyrighted character yourself.
5. Usage: cumulative cost sparkline, token bars per loop and per subagent where available, a "not available" tile for cost per subagent.
6. Files changed: grouped by folder, a small bar per file for edit count, total badge.
7. Checks: tests, lint and typecheck as pass, fail or not-run badges with last duration.
8. Raw activity list (last 30, newest first), collapsed under the timeline.

Gauge band: if the mod system supports a band, put a slim one directly above the chat input. It shows a small character image on the left, loaded from avatars/gauge.png (placeholder circle if missing, I will supply the image), then two bars: context window used (percent and tokens, same color thresholds as the ring) and session spend so far. For "credits remaining": show it only if the engine actually exposes a real remaining-balance or plan-limit number; otherwise show a greyed "credits: not available". Never estimate it. If a band cannot sit directly above the input, put it at the nearest supported spot and tell me where it landed.

Layout: fits the pane width with no horizontal scroll; wider multi-column layout when the pane's expand button is used; light and dark; update only what changed, 200ms transitions, respect reduced motion; inline SVG and CSS only, nothing loaded from the internet.

Then prove it: make a few harmless tool calls including a small parallel batch, and take a screenshot of the pane (say plainly if you cannot see it). Tell me the exact folder path where I should drop the avatar images. Finish your turn so the mod loads. I will say "go" and you then resume with the task.

---

THE TASK: start Brawlkai 3D

Context. Brawlkai is my live 2D pixel anime brawler (Desktop/SUPAFIGH, brawlkai.vercel.app). I want a new 3D version in this folder: a third-person browser arena brawler. Fighters move like the PC game Flowbound (flow movement, double jump, wall kicks, element Shift moves: fire dash, earth ride, ice surf, air ball). Magic changes the world like the browser game Small Magic (fire that spreads over grass, craters with stones that settle, stone walls you stand on, ward, frost pools, lightning that breaks a charge, the Cleave, buildings that break apart). Characters get an anime toon look built in code, on a CC0 MakeHuman base body with CMU motion capture for natural base motion (docs/RESEARCH.md section 4, confirmed). It must run smoothly in the browser.

Read first, in this order: CLAUDE.md, docs/RESEARCH.md, docs/PLAN.md, docs/specs/element-rules.md, docs/specs/movement-tuning.json, docs/PROGRESS.md, docs/DECISIONS.md, references/README.md, references/INDEX.md, third_party/README.md. Then look at every image and clip in references/. For any visual work, match them. If a needed reference is missing, tell me which one and keep going with the parts that do not need it.

Licence rules (strict):
- From Small Magic you may port code only from commit 5a8fc4b (v2.2.1, MIT), plus vendor/three-avbd and src/physics/ from any version (MIT). Keep the MIT notices in THIRD-PARTY-NOTICES.md and a header in each ported file. Never port code from a later commit. Never copy the Mixamo wizard, the Sonniss sounds, or the AI-made images.
- Flowbound has no public source. Rebuild its mechanics clean-room. Copy no names, art or sound.
- You may read the 2D Brawlkai code in ../SUPAFIGH for ideas (netcode pattern, forms and power orbs, bots, match setup, menus). Do not edit anything in ../SUPAFIGH.

Hard rules: everything in CLAUDE.md. Most important: deterministic sim that never imports three.js; no hero nerfs without my approval; canon moves only for anime heroes; do not commit or push and never add Claude as co-author; mouse-navigable menus; reports in ASD-STE100; give bulk work to Sonnet sub-agents to save credits.

How to work:
- Follow docs/PLAN.md phase by phase. Keep a task list, one item per step.
- I trust you to make the design decisions. Make the call, log it in docs/DECISIONS.md and keep going. Only stop and wait at the 3 feel STOPs (after Phase 2, 3 and 7).
- Run the quality gates in CLAUDE.md at the end of each phase. Update docs/PROGRESS.md and docs/DECISIONS.md.
- If a plan item is a bad idea once you see real code or real performance numbers, say why and propose a better way. Do not skip it silently.
- If the Small Magic clone from git.patch.gg fails, tell me and continue with the parts that do not need it.

Start now with Phase 0. At its end, report (do not wait): the Small Magic v2.2.1 file inventory (what we will port, rewrite, skip), the three-avbd commit and licence, the scaffold that runs (npm run dev shows a blank three.js scene with a grey box), and the risks you see. Then continue with Phase 1 and Phase 2 until the movement STOP.
