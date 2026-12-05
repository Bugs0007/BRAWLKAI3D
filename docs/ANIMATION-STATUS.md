# Animation status

Render-only. The sim is not changed (golden hash unchanged). Source: src/render/char/poses.ts.
Lab: `/?lab=anim`. Contact sheets: `node tools/anim-sheets.mjs` writes test-results/anim/.

Totals: 27 done, 28 approximated, 0 todo (55 states).

Clips: 60 fps, smoothed, gait loops start at a left-foot strike and carry their true speed (tools/anim/bake.mjs, survey.mjs). Smoothness limits: tests/smooth.test.ts.

## Known gaps
- CMU has no run faster than about 4 m/s. From 6 m/s the legs follow a sprinter IK gait under the mocap upper body.
- No turn-in-place, start or stop clips yet.
- Hair spikes are rigid. Cloth tails use springs.
- Victory pose is lab only (the sim has no victory event).
- Foot IK on slopes and the wall poses are checked only in the lab, not by tests.

## States
| State | Clip | Status | Note |
|---|---|---|---|
| idle | idle | done | CMU standing. Breath and weight shift come from the clip. |
| walk | walk / run | done | CMU 16_21 brisk walk (1.72 m/s), blended with run on one phase by speed. |
| run | run | done | CMU 35_22 run (3.55 m/s). Faster: cadence and stride rise equally. Lean into turns and acceleration. |
| sprint | sprint | done | CMU 09_09 upper body, sprinter IK legs (high hip, forefoot strike, heel lift, flight), arms pump. |
| flowsprint | sprint | done | Sprint clip with a deeper forward lean and arms swept back above the flow speed. |
| crouch_enter | crouch_idle / idle | approximated | Idle clip with crouch layers ramped in. |
| crouch_idle | crouch_idle / idle | approximated | Idle clip with crouch layers (breath from the clip). |
| crouch_walk | crouch_walk / walk | approximated | Walk clip with crouch layers. |
| crouch_exit | idle | approximated | Crouch layers ramped out. |
| slide_in | idle | approximated | Sit low, lead leg out, lean back; ramped in. |
| slide | idle | approximated | Low sitting slide, lead leg out, arms out for balance. |
| slide_out | idle | approximated | Stand up out of the slide. |
| jump | jump | done | CMU jump. Time follows the air time. |
| jump2 | jump | approximated | Jump clip restarted with a tuck and a flip of the knees. |
| fall | fall / jump | done | Fall clip, or the jump clip held at the descent with arms and legs flailing. |
| land_soft | land | done | CMU landing crouch, short. |
| land_hard | hard_land / land | approximated | Heavy landing: deep crouch, one hand down, then rise. |
| land_roll | roll | approximated | Forward roll: tucked body turns once about the hips (clip when baked). |
| airdash | jump_fwd | approximated | Air dash: forward jump clip with a flat dive lean. |
| pound_start | jump | approximated | Tuck and raise both fists. |
| pound_fall | jump | approximated | Fists first, legs together, falling fast. |
| pound_impact | land | approximated | Deep crouch, fist on the ground, rise. |
| wall_cling | idle | approximated | Hand on the wall, body leaning in, one knee up on the wall. |
| wall_run | run | approximated | Run clip, wall-side hand flat on the wall, body leaning in. |
| wall_run_up | run | approximated | Faces the wall, hands up on it, feet pedal on it. |
| wall_kick | jump | approximated | Push off with both legs, then spin once. |
| ledge | idle | approximated | Hangs by both hands, legs dangle. |
| hover | idle | done | Upright, arms out, legs hanging, slow bob. |
| fly | idle | done | Body pitch follows the velocity. One arm forward, legs trailing. |
| fly_fast | idle | done | Streamlined: both arms forward, legs together, head up. |
| fly_boost | idle | done | Arms swept back at the sides, fully flat, burst of speed. |
| fly_stop | idle | done | Flare: lean back, arms spread forward to brake. |
| fly_land | land | done | Soft landing with arms out. |
| firedash | idle | done | Dive pose: pitch follows the aim up or down, arms swept back, legs trailing. |
| icesurf | idle | done | Surf stance, sideways, knees bent, arms out; tilts with the aim. |
| earthride | idle | done | Low wide stance on the slab, arms out low. |
| airball | idle | done | Curled ball, arms hugging the knees, rolling. |
| light1 | punch1 / kick | done | Punch with anticipation, a strike, follow-through. Time warped so the strike meets the sim hit. |
| light2 | punch2 / spin_kick | done | Second punch (other hand). |
| light3 | kick | done | Heavy third hit: kick with a big wind-up and a long follow-through. |
| charge | idle | done | Crouch, fists drawn back, shaking more as the charge grows. |
| release | kick | done | Heavy thrust: lunge forward, both arms driven out. |
| guard_in | idle | done | Fists up fast. |
| guard | idle | done | Crouched stance, fists up in front of the face, slight sway. |
| guard_break | hit / land | done | Arms flung open, body thrown back. |
| stagger | hit / land | done | Hit reaction: head snaps back, torso folds, recovers. |
| knock_fly | idle | approximated | Thrown back: body tilts onto the back, limbs spread. Tilt follows the velocity direction. |
| knocked_down | idle | approximated | Lying on the back. |
| getup | getup / idle | approximated | Roll the lying pose into a crouch, then stand (clip when baked). |
| ko | ko / idle | approximated | CMU rug-pull fall, ends lying down (procedural fall when the clip is missing). |
| respawn | idle | approximated | Rises from a crouch with arms thrown wide. |
| victory | victory / idle | approximated | Fists pumped overhead (clip when baked). Lab only: the sim has no round end yet. |
| cast_wind | null | approximated | Windup pose by ability kind. |
| cast | null | approximated | Release pose by ability kind. |
| cast_recover | null | approximated | Release pose relaxing to idle. |
