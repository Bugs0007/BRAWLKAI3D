"""Makes the dragon sounds: public/voice/dragon.mp3 and the "roar-..." entries of src/audio/voice.json (generated: do not edit).

A roar of the cinema is never one animal. Here several monster voices of the Freedoom project (BSD-3-Clause, see
THIRD-PARTY-NOTICES.md) are slowed down, bent and layered: the throat, the grain, a chest an octave and more below, breath, a sub
bass that follows the throat, and the answer of the mountains.
  sources: git clone --depth 1 https://github.com/freedoom/freedoom, copy the sounds/*.wav named below to
  tools/voice/model-cache/freedoom, then: python3 tools/voice/make-roars.py   (after make-voice.py)"""
import json, os, subprocess, tempfile
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, resample, stft, istft
SR = 32000; HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, 'model-cache', 'freedoom'); ROOT = os.path.join(HERE, '..', '..')
def src(n):
    a, r = sf.read(os.path.join(SRC, n + '.wav')); a = a if a.ndim == 1 else a.mean(1)
    a = resample(a - a.mean(), int(len(a) * SR / r)); i = np.where(np.abs(a) > .03 * np.abs(a).max())[0]
    a = a[i[0]:i[-1]]; return a / np.abs(a).max()
def bend(a, pts):
    """Play a with a speed that changes: pts = [(part of the way, speed) ...]. Slower = bigger."""
    xs, ys = zip(*pts); out = []; pos = 0.
    # speed as a function of the place in the source
    n = len(a); g = np.linspace(0, 1, 4000); sp = np.interp(g, xs, ys); t = np.concatenate([[0], np.cumsum(1 / ((sp[1:] + sp[:-1]) / 2))]) * n / 3999
    m = int(t[-1]); return np.interp(np.interp(np.arange(m), t, g * (n - 1)), np.arange(n), a)
def f(x, lo=None, hi=None, o=2):
    if lo and hi: return sosfiltfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
    return sosfiltfilt(butter(o, lo or hi, 'high' if lo else 'low', fs=SR, output='sos'), x)
def env(x, hz=9): return np.sqrt(np.maximum(1e-9, f(x ** 2, hi=hz)))
def put(y, x, at, g):
    i = int(at * SR); n = min(len(x), len(y) - i)
    if n > 0: y[i:i + n] += x[:n] * g
def level(x):
    # an even body: quiet parts come up, the swell stays
    e = env(x, 5); return x / (e / e.max() + .22)
def mouth(x, size):
    """The jaw opens and closes: two moving bands, as in the word ROAR. size: below 1 = a bigger head."""
    q, t, S = stft(x, SR, nperseg=1024, noverlap=768); u = t / t[-1]
    a = np.interp(u, [0, .12, .3, .55, .8, 1], [300, 420, 820, 760, 480, 300]) * size; b = np.interp(u, [0, .12, .3, .55, .8, 1], [700, 1000, 1650, 1400, 900, 650]) * size
    w = np.interp(u, [0, .15, .3, .6, 1], [.15, .4, 1, .8, .2])                        # how wide it is open: bright only then
    F = q[:, None]; G = .28 + 1.9 * np.exp(-((F - a) / (150 * size + a * .22)) ** 2) + 1.4 * np.exp(-((F - b) / (240 * size + b * .2)) ** 2) + .9 * w * (F > 2200) + .5 * (F < 170)
    return istft(S * G, SR, nperseg=1024, noverlap=768)[1][:len(x)]
def shape(n, short):
    # he takes the note, it breaks out, holds, and falls away: never a wall of noise
    p = ([0, .04, .2, .55, 1], [0, 1, .95, .5, 0]) if short else ([0, .05, .13, .22, .5, .72, 1], [0, .34, .42, 1, .86, .4, 0])
    return np.interp(np.arange(n) / n, *p) ** 1.25
def beast(sec, parts, sub=(42, 64, 38), grit=24, drive=2.6, seed=1, tail=True):
    """parts: (source, speed curve, start, gain, low cut, high cut). sub: pitch of the chest at the start, the top and the end."""
    r = np.random.default_rng(seed); n = int(sec * SR); y = np.zeros(n)
    for name, pts, at, g, lo, hi in parts:
        x = f(level(bend(src(name), pts)), lo, hi); fade = min(len(x) // 3, int(.28 * SR)); x[-fade:] *= np.linspace(1, 0, fade); x[:400] *= np.linspace(0, 1, 400)
        put(y, x / np.abs(x).max(), at, g)
    e = env(y, 7); e /= e.max(); t = np.arange(n) / SR; u = t / sec
    # the throat flaps: the rattle that makes it an animal and not a wind
    jit = np.cumsum(r.normal(0, 1, n)); jit = f(jit - jit.mean(), lo=.5, hi=8); jit /= np.abs(jit).max()
    ph = 2 * np.pi * np.cumsum(grit * (1 + .22 * jit) * (1.15 - .4 * u)) / SR
    flap = .5 + .5 * np.maximum(0, np.sin(ph)) ** .6
    y = y * (.24 + .76 * flap)
    # the chest: a pulse for every flap and a deep tone under it
    p = np.interp(u, [0, .3, 1], sub) * (1 + .05 * jit); q = 2 * np.pi * np.cumsum(p) / SR
    chest = np.sin(q) + .55 * np.sin(2 * q + .5) + .35 * np.sin(3 * q + 1.1)
    y = y / np.abs(y).max() + chest * e * .42 * (.55 + .45 * flap)
    # breath through the teeth
    y += f(r.normal(0, 1, n), 1400, 5200) * e ** 1.6 * .05 * flap
    y = mouth(y, sub[1] / 64)[:n]; y = np.pad(y, (0, n - len(y))); y = y / np.abs(y).max()
    y = np.tanh(y * drive) / np.tanh(drive) * shape(n, not tail)
    y = y + .5 * f(y, 70, 190) + .35 * f(y, 1100, 2900)
    if tail:
        y = np.concatenate([y, np.zeros(int(1.6 * SR))]); wet = np.zeros_like(y); k = f(y, 120, 1500)
        for d, g in ((.19, .22), (.34, .2), (.58, .16), (.91, .11), (1.3, .07)): put(wet, k, d, g)
        ir = r.normal(0, 1, int(1.3 * SR)) * np.exp(-np.arange(int(1.3 * SR)) / SR / .3); L = len(y) + len(ir); w = np.fft.irfft(np.fft.rfft(k, L) * np.fft.rfft(f(ir, 150, 2200), L), L)[:len(y)]
        y = y + wet + w / np.abs(w).max() * .16; m = int(.4 * SR); y[-m:] *= np.linspace(1, 0, m)
    y = f(y, lo=30); y = np.tanh(y / np.abs(y).max() * 1.5); return y / np.abs(y).max() * .96
UP = [(0, .62), (.25, .86), (.6, .8), (1, .5)]          # climbs, holds, falls into the chest
def K(c, k): return [(a, b * k) for a, b in c]
ROARS = {
    # the big calls, about 3.5 seconds, one for each element
    'roar-fire': beast(3.6, [('dsbrssit', K(UP, .92), 0, 1, 90, 6000), ('dsspisit', K(UP, 1.02), .1, .75, 120, 5000), ('dscybsit', K(UP, .72), .05, .8, 60, 1200), ('dsbrsdth', K(UP, .62), .9, .5, 60, 2500)], seed=1),
    'roar-water': beast(3.4, [('dsspisit', K(UP, 1.18), 0, 1, 140, 7000), ('dsvilsit', K(UP, .8), .15, .5, 200, 6000), ('dscybsit', K(UP, .85), .05, .75, 60, 1500), ('dsbrssit', K(UP, 1.1), .3, .6, 200, 6000)], sub=(48, 74, 42), grit=28, seed=2),
    'roar-earth': beast(4.0, [('dsbrssit', K(UP, .68), 0, 1, 60, 4200), ('dscybsit', K(UP, .52), 0, 1, 40, 900), ('dsspisit', K(UP, .74), .1, .7, 80, 3500), ('dsspidth', K(UP, .8), .6, .4, 50, 1500)], sub=(34, 50, 30), grit=18, drive=3, seed=3),
    'roar-air': beast(3.2, [('dsbrssit', K(UP, 1.2), 0, 1, 180, 8000), ('dscacsit', K(UP, .6), .05, .55, 250, 7000), ('dsspisit', K(UP, 1.3), .1, .8, 180, 7000), ('dscybsit', K(UP, .95), 0, .6, 80, 1500)], sub=(52, 84, 46), grit=31, seed=4),
    'bite': beast(.9, [('dsbgsit2', [(0, .8), (1, .55)], 0, 1, 90, 6000), ('dsmansit', [(0, 1.1), (1, .7)], 0, .7, 80, 3000)], sub=(60, 66, 44), grit=30, seed=5, tail=False),
    'bite-2': beast(.95, [('dsbgsit1', [(0, .75), (1, .5)], 0, 1, 90, 6000), ('dsskesit', [(0, 1.3), (1, .8)], 0, .7, 80, 3000)], sub=(56, 62, 40), grit=27, seed=6, tail=False),
    'growl': beast(1.7, [('dsmansit', [(0, .6), (1, .5)], 0, 1, 50, 1800), ('dsbrsdth', [(0, .55), (1, .45)], .1, .7, 50, 1500)], sub=(40, 44, 36), grit=20, drive=2, seed=7, tail=False),
    'roar-end': beast(2.8, [('dsbrsdth', [(0, .7), (1, .4)], 0, 1, 60, 3500), ('dsspidth', [(0, .8), (1, .5)], 0, .7, 60, 2500), ('dssgtdth', [(0, .55), (1, .35)], 0, .5, 90, 3000)], sub=(58, 46, 26), grit=19, seed=8),
}
if __name__ == '__main__':
    path = os.path.join(ROOT, 'src', 'audio', 'voice.json'); book = {k: v for k, v in json.load(open(path)).items() if v[0] != 'dragon'}; out = [np.zeros(int(.1 * SR))]
    for k, x in ROARS.items():
        at = sum(map(len, out)) / SR; book[k] = ['dragon', round(at, 3), round(len(x) / SR, 2), round(len(x) / SR, 2)]; out += [x, np.zeros(int(.3 * SR))]
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, np.concatenate(out), SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-c:a', 'libmp3lame', '-b:a', '96k', os.path.join(ROOT, 'public', 'voice', 'dragon.mp3')], check=True)
    with open(path, 'w') as g: g.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(book.items())) + '\n}\n')
    print({k: v[2] for k, v in book.items() if v[0] == 'dragon'})
