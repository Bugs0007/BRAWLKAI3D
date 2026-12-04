# Plan: physical and human feel

Order: M1 physics base, M2 destruction, M3 attack coupling and the Destruction Yard (STOP, wait for "go"), M4 movesets, M5 animation, M6 characters, M7 polish. State is in docs/PROGRESS.md.

## Design (sim only, deterministic)
- One energy function: `impact(w, point, normal, energy, source)` in src/sim/physics/impact.ts. Energy = 1/2 m v_n^2. Gameplay mass: slim 60, normal 75, heavy 110 kg. Chunk HP is in joules.
- Launch: a hit with knockback >= 7 m/s sets velocity = direction x old knockback (m/s) plus lift. New move state `launched`: gravity, air drag, no control until the stun ends, then normal air state (jump and dash work as the tech). Light hits keep the short push (kbX/kbZ).
- The controller reports the strongest contact of a move (normal, speed along the normal, obb index). The launched fighter turns it into: wall splat, ceiling bonk, floor ground-bounce (heavy slam), skid, knockdown.
- Chunks are OBBs in `geo.obbs` with HP and material (`world.chunks`). A hit spends energy on the nearest chunks. Big chunks split into 8 (4, 2) smaller ones, leaf chunks break into debris. If a chunk breaks, the fighter keeps the speed that is left after the energy spent. If it holds, the fighter splats.
- Support graph: chunks touch the ground or a fixed anchor. After a break, a budgeted check (fixed order) finds unsupported groups. A group falls as one body and shatters on landing.
- Debris and props are simple deterministic bodies (sphere, sleep when slow). Budgets: 3000 chunks, 256 debris, oldest recycled.
- Render reads the sim: instanced chunks, damage tint, pooled debris meshes, dust, sparks, shake, hit stop.
- Hash: all new fighter fields and `world.phys` go into the snapshot. Golden hash changes on purpose and is logged.

## Milestones
1. M1 materials.json, launch, contacts, impact(), fighter-fighter momentum, tests.
2. M2 chunks, fracture, support graph, debris, dynamic props, render.
3. M3 attacks call impact(); Destruction Yard; scenario tests; training panel; docs/PHYSICS.md. STOP.
4. M4-M7 as in the task text.
