# third_party

Phase 0 fills this folder (git-ignored except this file and the inventory):
- small-magic-mit/ : `git clone https://git.patch.gg/blendi/small-magic.git small-magic-mit && cd small-magic-mit && git checkout 5a8fc4b` (v2.2.1, MIT). Confirm LICENSE says MIT at this commit before porting anything.
- three-avbd-src/ : github.com/sbobyn/three-avbd (MIT). Note the commit used.
- SMALL-MAGIC-INVENTORY.md : each file, what it does, port / rewrite / skip.

Do not port any Small Magic file from a commit after 5a8fc4b, except vendor/three-avbd and src/physics/ (MIT in every version).
