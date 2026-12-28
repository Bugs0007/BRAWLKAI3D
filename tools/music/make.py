"""python3 tools/music/make.py [name ...]: writes public/music/<name>-a.mp3 and -b.mp3, and a report."""
import json, os, subprocess, sys, tempfile
import numpy as np
import soundfile as sf
from studio import SR, lufs, voice
from songs import ALL, at_chord

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('OUT', os.path.join(HERE, '../../public/music'))
PAD = 0.25  # seconds of the end before the start and of the start after the end: the codec makes no gap in the loop


def clash(s):
    """Tune against chord: long or stressed notes a half step beside a chord note."""
    bad = []
    for b, m, d in s.log:
        r, t, _ = at_chord(s, b)
        pc = {(r + q) % 12 for q in t}
        if m % 12 in pc or (d < .75 and b % 1):
            continue
        if any((m - q) % 12 in (1,) for q in pc) and d >= .5:
            bad.append((b // 4, b % 4, m, d))
    return bad


def main(names):
    os.makedirs(OUT, exist_ok=True)
    for k in names:
        s = ALL[k]()
        a, b = s.mix()
        both = a + b
        print(f'== {k} "{s.name}" {s.n / SR:.2f}s  A {lufs(a):.1f}  A+B {lufs(both):.1f} LUFS  peak {np.abs(both).max():.2f}  limiter {s.squeeze:.1f} dB  clash {clash(s)}')
        print('   ' + '  '.join(f'{n} {v:.0f}' for n, v in sorted(s.lev.items(), key=lambda q: -q[1])))
        p = int(PAD * SR)
        for stem, x in (('a', a), ('b', b)):
            y = np.vstack([x[-p:], x, x[:p]])
            with tempfile.NamedTemporaryFile(suffix='.wav') as f:
                sf.write(f.name, y, SR, subtype='PCM_24')
                subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f.name, '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', os.path.join(OUT, f'{k}-{stem}.mp3')], check=True)
        if os.environ.get('WAV'):
            sf.write(os.path.join(os.environ['WAV'], f'{k}-a.wav'), a, SR)
            sf.write(os.path.join(os.environ['WAV'], f'{k}-ab.wav'), both, SR)


main(sys.argv[1:] or list(ALL))
