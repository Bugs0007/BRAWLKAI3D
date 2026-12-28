"""The instruments of the music. All recordings are CC0 (public domain): VSCO 2 Community Edition and the Versilian Community
Sample Library, both by Versilian Studios (github.com/sgossner). They are not in this repo: see README.md.
A recording is cut at its start, its real pitch is measured, and its level is made even."""
import glob, os, re
import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

SR = 44100
ROOT = os.environ.get('SAMPLES', '/home/claude/smp')
V, W = f'{ROOT}/VSCO-2-CE/', f'{ROOT}/VCSL/'
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def load(path, most=6.0):
    x, sr = sf.read(path, always_2d=True, dtype='float64')
    x = x[: int(sr * (most + 0.5))]
    if x.shape[1] > 2:
        x = x[:, :2]
    if sr != SR:
        g = np.gcd(sr, SR)
        x = resample_poly(x, SR // g, sr // g, axis=0)
    if x.shape[1] == 1:
        x = np.repeat(x, 2, 1)
    m = np.abs(x).max(1)
    top = m.max() + 1e-9
    a = max(0, int(np.argmax(m > top * 0.04)) - int(0.003 * SR))
    x = x[a: a + int(most * SR)]
    x = x / top
    n = min(len(x), int(0.0015 * SR))
    x[:n] *= np.linspace(0, 1, n)[:, None]
    f = min(len(x), int(0.05 * SR))
    x[-f:] *= np.linspace(1, 0, f)[:, None]
    return x


def pitch(x, guess):
    """The real pitch as a midi number, near guess in any octave."""
    y = x.mean(1)
    a = int(0.12 * SR) if len(y) > 0.5 * SR else int(0.02 * SR)
    y = y[a: a + int(0.35 * SR)]
    if len(y) < 2000:
        return None
    y = (y - y.mean()) * np.hanning(len(y))
    n = 1 << 18
    s = np.abs(np.fft.rfft(y, n))
    best, at = -1, None
    for o in range(-3, 4):
        for c in np.arange(-0.7, 0.71, 0.05):
            m = guess + 12 * o + c
            f = 440 * 2 ** ((m - 69) / 12)
            if f < 30 or f > 5000:
                continue
            k = [int(round(f * h * n / SR)) for h in range(1, 7)]
            v = [s[max(0, q - 6): q + 7].max() if q < len(s) - 8 else 0 for q in k]
            # all overtones count, a missing first one counts against it
            p = v[0] * 1.2 + v[1] * .7 + v[2] * .5 + v[3] * .35 + v[4] * .25 + v[5] * .15
            sub = s[max(0, k[0] // 2 - 6): k[0] // 2 + 7].max()
            p -= sub * .6
            if p > best:
                best, at = p, m
    return at


def names(folder, pat):
    return sorted(p for p in glob.glob(glob.escape(folder) + '/**/*.wav', recursive=True) if re.search(pat, os.path.basename(p)))


class Inst:
    def __init__(self, zones, gain=1.0, rel=0.12, most=6.0):
        self.z = zones  # {midi: [sample]}
        self.gain = gain
        self.rel = rel

    def pick(self, m, turn):
        k = min(self.z, key=lambda q: abs(q - m) + (0.3 if q < m - 5 else 0))
        l = self.z[k]
        return k, l[turn % len(l)]


def tuned(folder, pat, gain=1.0, rel=0.12, most=5.0, lo=0, hi=127):
    z = {}
    for p in names(folder, pat):
        b = os.path.basename(p)
        g = re.search(r'(?:^|_)([A-Ga-g])(#?)(\d)(?=_|\.)', b)
        if not g:
            continue
        guess = NOTE[g[1].upper()] + (1 if g[2] else 0) + 12 * (int(g[3]) + 1)
        x = load(p, most)
        m = pitch(x, guess)
        if m is None or not lo <= m <= hi:
            continue
        # recordings of the same note stand together
        k = next((q for q in z if abs(q - m) < 0.5), None)
        if k is None:
            z[m] = [x]
        else:
            z[k].append(x * 1.0)
    assert z, folder + ' ' + pat
    return Inst(z, gain, rel)


def hits(folder, pat, gain=1.0, most=2.5, rate=1.0):
    l = [load(p, most) for p in names(folder, pat)]
    assert l, folder + ' ' + pat
    return Inst({60: l}, gain, 0.03)


B, I, M = W + 'Aerophones/Edge-blown Aerophones/', W + 'Idiophones/Struck Idiophones/', W + 'Membranophones/Struck Membranophones/'
P1 = V + 'VSCO 1 Percussion/'
MAKE = {
    # winds
    'flute': lambda: tuned(V + 'Woodwinds/Flute/susvib', '.'),
    'flutex': lambda: tuned(V + 'Woodwinds/Flute/expvib', '.'),
    'flutes': lambda: tuned(V + 'Woodwinds/Flute/stac', r'v[23]_'),
    'piccolo': lambda: tuned(V + 'Woodwinds/Piccolo/Sus', '.'),
    'piccolos': lambda: tuned(V + 'Woodwinds/Piccolo/Stac', '.'),
    'recorder': lambda: tuned(B + 'Baroque Alto Recorder/SusVib', '.'),
    'recorders': lambda: tuned(B + 'Baroque Alto Recorder/Staccato', '.'),
    'soprano': lambda: tuned(B + 'Baroque Soprano Recorder/Sustain', '.'),
    'sopranos': lambda: tuned(B + 'Baroque Soprano Recorder/Staccato', '.'),
    'tenorrec': lambda: tuned(B + 'Baroque Tenor Recorder/SusVib', '.'),
    'ocarina': lambda: tuned(B + 'Ocarina, Typical/Sustains/SusVib', '.'),
    'bassoon': lambda: tuned(V + 'Woodwinds/Bassoon/stac', r'v[23]_|_v2'),
    'clarinet': lambda: tuned(V + 'Woodwinds/Clarinet/stac', r'v[23]_|_v2'),
    'clarinetl': lambda: tuned(V + 'Woodwinds/Clarinet/susLong', '.'),
    # brass
    'trumpet': lambda: tuned(V + 'Brass/Trumpet/stac', r'v[34]_|_v3|_v2'),
    'trumpetl': lambda: tuned(V + 'Brass/Trumpet/sus', '.'),
    'bone': lambda: tuned(V + 'Brass/Tenor Trombone/stac', '.'),
    'bonel': lambda: tuned(V + 'Brass/Tenor Trombone/sus', '.'),
    'horn': lambda: tuned(V + 'Brass/F Horn/sus', '.'),
    'tuba': lambda: tuned(V + 'Brass/Tuba/stac', '.'),
    # strings
    'bass': lambda: tuned(V + 'Strings/Solo Contrabass/Pizz', '.', most=2.5),
    'vpizz': lambda: tuned(V + 'Strings/Violin Section/Pizz', '.', most=1.6),
    'apizz': lambda: tuned(V + 'Strings/Viola Section/pizz', '.', most=1.6),
    'cpizz': lambda: tuned(V + 'Strings/Cello Section/pizzT', '.', most=2),
    'vspic': lambda: tuned(V + 'Strings/Violin Section/Spic', '.', most=1.2),
    'aspic': lambda: tuned(V + 'Strings/Viola Section/spic', '.', most=1.2),
    'cspic': lambda: tuned(V + 'Strings/Cello Section/spic', '.', most=1.2),
    'violins': lambda: tuned(V + 'Strings/Violin Section/susVib', '.', rel=.35),
    'violas': lambda: tuned(V + 'Strings/Viola Section/susvib', '.', rel=.35),
    'celli': lambda: tuned(V + 'Strings/Cello Section/susvib', '.', rel=.35),
    'harp': lambda: tuned(V + 'Strings/Harp', '.', rel=.6),
    'tranh': lambda: tuned(W + 'Chordophones/Zithers/Dan Tranh/Normal', r'_f_|_mf_', rel=.5),
    'strum': lambda: tuned(W + 'Chordophones/Composite Chordophones/Strumstick/Finger', r'vl[23]', rel=.1, most=2.5),
    # keys and mallets
    'fm': lambda: tuned(W + 'Electrophones/TX81Z/FM Piano', '.', rel=.2),
    'piano': lambda: tuned(V + 'Keys/Upright Nr1', '.', rel=.2),
    'kalimba': lambda: tuned(W + 'Idiophones/Plucked Idiophones/Kalimba, Kenya', '.', rel=.4),
    'marimba': lambda: tuned(I + 'Marimba', r'med|loud', rel=.4, most=2),
    'xylo': lambda: tuned(I + 'Xylophone/Medium Mallets', '.', rel=.3, most=1.5),
    'glock': lambda: tuned(I + 'Glockenspiel', r'med|soft', rel=.8, most=3),
    'vibes': lambda: tuned(I + 'Vibraphone/Soft Mallets', '.', rel=.5, most=4),
    # drums
    'bd': lambda: hits(M + 'Bass Drum 2', r'hit_(f|ff|mf)'),
    'giant': lambda: hits(P1 + 'drums/other/ethnic/giant', r'Sticks_hit_(f|mf|ff)|mallet.*_f'),
    'gianth': lambda: hits(P1 + 'drums/other/ethnic/giant/hand', r'hit_(f|mp)_'),
    'cajL': lambda: hits(I + 'Cajon', r'hit1_f'),
    'cajM': lambda: hits(I + 'Cajon', r'hit2_f'),
    'cajH': lambda: hits(I + 'Cajon', r'hit3_f'),
    'dbD': lambda: hits(M + 'Darbuka', r'_1_hit_vl2'),
    'dbT': lambda: hits(M + 'Darbuka', r'_2_hit_vl2'),
    'dbK': lambda: hits(M + 'Darbuka', r'_3_hit_vl2'),
    'dbS': lambda: hits(M + 'Darbuka', r'_4_hit_vl2'),
    'dbR': lambda: hits(M + 'Darbuka', r'_5_hit_vl2'),
    'conL': lambda: hits(M + 'Conga', r'Tumba_HitN_v[34]'),
    'conM': lambda: hits(M + 'Conga', r'Conga_HitN_v3'),
    'conH': lambda: hits(M + 'Conga', r'Quinto_HitN_v3'),
    'conS': lambda: hits(M + 'Conga', r'Quinto_HitFM1_v2'),
    'bonH': lambda: hits(M + 'Bongos', r'BongoH_Hit1_v3'),
    'bonL': lambda: hits(M + 'Bongos', r'BongoL_Hit1_v3'),
    'frL': lambda: hits(M + 'Frame Drum', r'HDrumL_Hit_v3'),
    'frS': lambda: hits(M + 'Frame Drum', r'HDrumS_Hit_v3'),
    'frM': lambda: hits(M + 'Frame Drum', r'HDrumS_HitMuted_v3'),
    'tomH': lambda: hits(M + 'Tom 1/Stick', r'HitS_v[34]'),
    'tomL': lambda: hits(M + 'Tom 2/Stick', r'HitS_v[34]'),
    'snare': lambda: hits(M + 'Snare Drum, Modern 1', r'HitSN_v[79]'),
    'snareg': lambda: hits(M + 'Snare Drum, Modern 1', r'HitSN_v[35]', .5),
    'rim': lambda: hits(M + 'Snare Drum, Modern 1', r'stick'),
    'hat': lambda: hits(I + 'Hi-Hat Cymbal', r'HitC_v[34]', most=.5),
    'hato': lambda: hits(I + 'Hi-Hat Cymbal', r'HitO_', most=.9),
    'clap': lambda: hits(I + 'Claps', r'^Clap_', most=.6),
    'shakD': lambda: hits(I + 'Shaker, Small', r'HighFaster_Down', most=.4),
    'shakU': lambda: hits(I + 'Shaker, Small', r'HighFaster_Up', most=.4),
    'tamb': lambda: hits(I + 'Tambourine 1', r'Hit_v2|Shake', most=.6),
    'wood': lambda: hits(I + 'Woodblock', r'click_f|click3', most=.5),
    'cow': lambda: hits(I + 'Cowbells', r'Cowbell1_Muted|Cowbell1_Normal_v2', most=.6),
    'agoH': lambda: hits(I + 'Agogo Bells', r'(?i)(high|h_|_h|2).*'),
    'tri': lambda: hits(I + 'Triangles', r'Triangle3_Hit_v2', most=2),
    'trim': lambda: hits(I + 'Triangles', r'Triangle3_HitM_v2', most=.5),
    'crash': lambda: hits(I + 'Clash Cymbals 1', r'.', most=3),
    'slap': lambda: hits(I + 'Slapstick', '.', most=.6),
    'guiro': lambda: hits(I + 'Guiro', '.', most=.8),
    'cabasa': lambda: hits(I + 'Cabasa', r'Hit|Rub_v2', most=.5),
}
_have = {}


def inst(k):
    if k not in _have:
        _have[k] = MAKE[k]()
    return _have[k]


if __name__ == '__main__':
    import sys
    for k in sys.argv[1:] or MAKE:
        i = inst(k)
        x = np.concatenate([q for l in i.z.values() for q in l])
        print(k, 'n', sum(len(l) for l in i.z.values()), 'midi', [round(q, 2) for q in sorted(i.z)][:16], 'len', round(np.mean([len(q) / SR for l in i.z.values() for q in l]), 2), 'rms', round(float(np.sqrt((x ** 2).mean())), 3))
