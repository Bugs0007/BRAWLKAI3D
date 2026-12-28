# The songs of the game

`python3 tools/music/make.py [festival monkey]` writes `public/music/<song>-a.mp3` and `-b.mp3`. A is the song, B is what a hot fight adds.

- `songs.py`: the two songs as notes (own melodies). Change a song here.
- `bank.py`: instruments made from CC0 recordings (VSCO-2-CE and VCSL by Versilian Studios). Clone both and set `SAMPLES` to the folder that holds them.
- `studio.py`: levels, rooms, the loop and the final loudness (-15 LUFS, both stems together).
- Needs numpy, scipy, soundfile and ffmpeg.

The game plays them with `src/audio/tracks.ts`. If a length or a tempo changes, change it there too (`tests/tracks.test.ts` checks it). The old score in D minor (`src/audio/music.ts`) is the choice "War Drums", and it still plays the chords of the titles.
