# Physics: launch, impact, destruction

All of this is in `src/sim` (deterministic, 60 Hz, seeded RNG only). Render reads it (`src/render/chunks.ts`).

## Energy
- One function: `impact(world, point, normal, energy, source)` in `src/sim/physics/impact.ts`. Energy = 1/2 m v_n^2 (joules). Gameplay mass: slim 60, normal 75, heavy 110 kg (`MASS` in `materials.ts`).
- Chunks near the point take the energy. The patch radius is 0.4 m + up to 0.9 m for big energy. Nearest first.
- Attacks use damage as energy: `hurtWorld` -> `worldHit` (300 J per damage point; earth x1.5; fire x0.6 and ignites wood, melts ice; water and air x0.5). Melee, projectiles, blasts, beams (through `blastAt`), the ground pound (fall height adds damage) and the rush Shift all call it.

## Launch (fighters)
- A hit with knockback >= 7 m/s launches: speed = the old knockback in m/s along the hit, plus lift (1.5 + 0.1 v), stun 0.3 + 0.015 v s (max 1.2 s). State `launched`. Light hits still push (kbX/kbZ).
- The controller reports the hardest contact of each move. A launched body turns it into:
  - wall splat: damage 1.2 per m/s above 8, stun 0.4 s. Half damage if the wall broke.
  - broke through: the body keeps speed sqrt(1 - absorbed/E).
  - floor: ground bounce at >= 9 m/s (restitution 0.38, max 2), else skid (12 m/s2) and knockdown.
  - ceiling bonk.
- After the stun: `air` with a 15-tick tech window. A jump press in it kills 70% of the horizontal speed.
- Fighter vs fighter (`bodies.ts`): a launched body trades momentum (restitution 0.3). Both take 0.002 x 1/2 mu v^2 damage (max 20). Team mates take no damage.
- Training panel: launch speed slider, launch buttons, last impact readout.

## Chunks
- Data: `docs/specs/materials.json` (hp in J per m3, fracture fraction, leaf size, flammable, meltable, sound, particle).
- A structure is a list of boxes (`StructDef` in `greybox.ts`, built by `addBox`). Each box is cut into chunks of at most 4 leaf sizes. Chunks are axis-aligned boxes in `geo.obbs` (`obb.chunk = true`), so the controller and probes see them.
- A big chunk that gets energy >= fracture x its HP splits into up to 8 (cost 10% of that energy). A leaf takes damage and breaks at 0 HP into 1-4 debris bodies.
- Budgets (`LIMITS` in `phys.ts`): 3000 live chunks, 256 debris (oldest recycled), support check 400 chunk visits per tick.
- Support: a chunk is anchored if it touches the ground (or `fixed`). After a break the structure is queued. A fixed-order flood fill from the anchored chunks finds loose chunks. Each loose group falls as one body (gravity, no spin) and shatters on landing: area damage to fighters near it, `collapse` event.
- Debris: spheres with gravity, terrain and box contacts, restitution 0.35, sleep after 45 slow ticks (wake when the floor is gone). A fast one hurts a fighter (0.8 + 0.2 v damage, max 5).
- Props (barrel, tnt, crate): spheres with mass (40, 30, 25 kg). They are pushed by walking fighters, launched by launched bodies (momentum + prop damage), thrown by blasts and hits, and they hurt fighters they hit. Explosive rules are unchanged.
- Fire: a burning wood chunk breaks after 3.2 s and makes fire. Fire spreads to wood chunks within 1.2 m.

## Adding things
- A material: add an entry to `materials.json` and its id to `MATERIAL_IDS` in `materials.ts`, and a colour in `render/chunks.ts`.
- A structure: add a `StructDef` to the map (see `src/data/maps/yard.ts`). Put it in `level.structures`.
- Reset: `resetYard(world)` (training panel button).

## Destruction Yard (test arena, corner x -46..-24, z -24..2)
Brick wall, two stone pillars, thin concrete wall, metal wall, ice wall, wooden fence, 2-story building (concrete columns and slabs, brick walls, glass windows), a crate stack and barrels.
In training mode press GO TO YARD.

## Tests
`tests/physics.test.ts` (launch, contacts, splat, energy, fighter bodies), `tests/destruction.test.ts` (chunks, scenarios a-g).
