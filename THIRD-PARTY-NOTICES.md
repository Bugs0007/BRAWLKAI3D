# Third-party notices

Brawlkai 3D uses or ports code from the projects below. Each ported file also carries a header that names its source file and commit.

## Small Magic (game code at commit 5a8fc4b, v2.2.1), MIT

Source: https://git.patch.gg/blendi/small-magic at commit 5a8fc4bbdfa75313a2bbb36ab4ffc66a2df4c1a7 (27 Nov 2026). Game by @blendi on Patch. Only code at this commit is used, plus vendor/three-avbd/ and src/physics/, which are MIT in every version. No Small Magic art, sound, Mixamo wizard or later code is used.

```
MIT License

Copyright (c) 2026 Patch

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## three-avbd, MIT

Source: https://github.com/sbobyn/three-avbd. Small Magic vendors commit cd3ce901557aa9cf4f7ede489fac385971d383ea (24 Oct 2026) with one changed kernel (see its VENDOR.md). Upstream HEAD checked on 3 Dec 2026: e0595cb1bd6347b98b297047ca5e72f4a4feb747.

```
MIT License

Copyright (c) 2026 Steven Bobyn

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### three-avbd's own third-party notices (copied in full)

#### Third-party notices

This project ports and builds on the following software. Their licences require the notices
below to accompany copies or substantial portions of it.

#### avbd-demo2d and avbd-demo3d (Chris Giles)

<https://github.com/savant117/avbd-demo2d>, <https://github.com/savant117/avbd-demo3d>: the
reference C++ implementations of Augmented Vertex Block Descent. `src/avbd2d/ref/` and
`src/avbd3d/ref/` are TypeScript ports of their solvers, collision and scenes, and the GPU
solvers follow the same formulation. `tools/cpp-oracle` compiles the unmodified sources, fetched
into the git-ignored `reference/` directory, to test the ports against.

Repository licence:

```
MIT License

Copyright (c) 2025 Chris Giles

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

Source file notice (avbd-demo2d, © 2025; avbd-demo3d, © 2026):

```
Copyright (c) 2025 Chris Giles
Copyright (c) 2026 Chris Giles

Permission to use, copy, modify, distribute and sell this software
and its documentation for any purpose is hereby granted without fee,
provided that the above copyright notice appear in all copies.
Chris Giles makes no representations about the suitability
of this software for any purpose.
It is provided "as is" without express or implied warranty.
```

#### box2d-lite (Erin Catto)

<https://github.com/erincatto/box2d-lite>: avbd-demo2d's box-box collision was copied and
modified from it, and `src/avbd2d/ref/collide.ts` (with the SoA and GPU versions derived from
it) ports that code.

```
MIT License

Copyright (c) 2019 Erin Catto

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

#### three.js

<https://threejs.org>: rendering, bundled into the demo pages.

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

#### The paper

Chris Giles, Elie Diaz, Cem Yuksel. *Augmented Vertex Block Descent.* ACM Transactions on
Graphics 44(4), Article 90 (SIGGRAPH 2025). <https://doi.org/10.1145/3731195>. The paper is
published under the Creative Commons Attribution 4.0 International License; this project
implements its method and compares against the times it reports, but reproduces none of its
text or figures.

#### SDF collision oracle and CPU reference

The CPU port in `src/avbd3d/ref/sdf/` derives from the same source and preserves
its per-file permissive notices. The fixtures in `tests/fixtures/oracle-sdf/` and
`tests/fixtures/oracle-sdf-grids/` are generated by the unmodified
[savant117/sdf-dcd-demo](https://github.com/savant117/sdf-dcd-demo) at
`1dcdf1e7fa07d16fda15826ad8c2e6697075a76e`. Its source and assets are fetched
separately, not bundled in the npm package. Preserve upstream file headers when
porting code. Repository license:

```text
MIT License

Copyright (c) 2026 Chris Giles

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```

The experimental released-scene web viewer also bundles the captured SDF grids
and derived triangle surfaces from the pinned sdf-dcd-demo source described above.
These fixture assets are not included in the npm library bundle.

## three.js, MIT

Copyright (c) 2010-2026 three.js authors. Installed from npm (three 0.187.0); its LICENSE ships in node_modules/three/LICENSE.

## CMU Graphics Lab Motion Capture Database

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Terms: "The motion capture data may be copied, modified, or redistributed without permission." Clips used (subject_trial and frame range) are listed in CLIPS in tools/anim/bake.mjs; the game ships only retargeted, baked clips (public/anims/).

## MakeHuman / MPFB 2 base bodies, CC0

Base body meshes exported with MPFB 2 (MakeHuman for Blender). MakeHuman base mesh and assets are CC0 1.0 (public domain dedication). The MPFB extension itself is a tool and is not shipped. public/bodies/*.bin and bodies.json are the MakeHuman base mesh (helper geometry removed), shaped with the MakeHuman macro sliders, the MPFB "game_engine" skeleton and its skin weights, made by tools/export-bodies.py (Blender 5.3 + MPFB 2).

## Test fixture models for the per-hero model pipeline, CC0

public/heroes/_fixture/model.glb and public/heroes/_fixture_long/model.glb are skinned humanoid test bodies made from the MakeHuman base mesh and the MPFB 2 "game_engine" rig and weights (CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/). They were exported with tools/export-fixture.py (Blender 5.3). The second one has changed proportions (longer legs, shorter arms, bigger head). They are not heroes and are only used by ?lab=chars&model=_fixture and by tests. Details: assets/heroes/_fixture/ASSET-LICENSE.txt and assets/heroes/_fixture_long/ASSET-LICENSE.txt. three.js addons (GLTFLoader, SkeletonUtils) come from the three package (MIT, see above).

## Hero models (public/models/*.glb, built by tools/make-heroes.py)

All sources are CC0 1.0 (public domain). Credit is not required. We give it here.

- VRoid sample models "Sakurada Fumiriya" and "Victoria Rubin", pixiv Inc. The licence is CC0 (see the VRoid Hub help page and the metadata inside each .vrm file). Copy used: https://github.com/madjin/vrm-samples, folder vroid/beta.
- "Universal Animation Library" 1 and 2 (Standard), Quaternius. CC0 1.0. Copy used: https://github.com/WaviestSun/atelier-packs, releases characters-1 and packs-2.

## Voice of the game master (public/voice/*.mp3, made by tools/voice)

Spoken by the text-to-speech model Kokoro-82M v1.0 (hexgrad), Apache License 2.0 (https://www.apache.org/licenses/LICENSE-2.0), run with kokoro-onnx (thewh1teagle, MIT). The model is a tool and is not shipped: the game has only the finished recordings, changed by tools/voice/caster.py. No voice of a real announcer was copied.

## Dragon roars (public/voice/dragon.mp3, made by tools/voice/make-roars.py) and the shouts of a thrown fighter (public/voice/fear.mp3, made by tools/voice/make-fear.py), BSD-3-Clause

Mixed and changed from monster and player sounds of the Freedoom project, https://github.com/freedoom/freedoom, commit cf61a5218bc958417d9a73151a2af5d4073ee62d. The source files are not in this repository; the tool says which ones it reads.

```
Copyright © 2001-2024
Contributors to the Freedoom project.  All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

  * Redistributions of source code must retain the above copyright
    notice, this list of conditions and the following disclaimer.
  * Redistributions in binary form must reproduce the above copyright
    notice, this list of conditions and the following disclaimer in the
    documentation and/or other materials provided with the distribution.
  * Neither the name of the Freedoom project nor the names of its
    contributors may be used to endorse or promote products derived from
    this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS “AS
IS” AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED
TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER
OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL,
EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO,
PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

For a list of contributors to the Freedoom project, see the file
CREDITS.
```

## @noble/secp256k1 3.2.0

Signs the first contact messages of players (src/net/mail.ts). MIT License.

```
The MIT License (MIT)

Copyright (c) 2019 Paul Miller (https://paulmillr.com)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```
