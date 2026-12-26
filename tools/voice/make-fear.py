"""Makes the shouts of a fighter who is thrown to another island: public/voice/fear.mp3 and the "scream-", "yelp-" and "oof-" entries
of src/audio/voice.json (generated: do not edit).

Real people: the pain and death cries of the player in the Freedoom project (BSD-3-Clause, see THIRD-PARTY-NOTICES.md). WORLD
(pyworld) takes each cry apart into melody, throat and breath. Each fighter gets his own throat size and pitch, the long scream
gets a new, uneven melody (a jump up, a shaking top, a break, a fall), and the part above 5 kHz that old recordings do not have is
drawn on from the throat.
  sources: git clone --depth 1 https://github.com/freedoom/freedoom, copy sounds/{NAMES}.wav to tools/voice/model-cache/freedoom
  pip install pyworld soundfile scipy; then: python3 tools/voice/make-fear.py   (after make-roars.py)"""
import json, os, subprocess, tempfile
import numpy as np, soundfile as sf, pyworld as pw
from scipy.signal import butter, sosfiltfilt, resample_poly
from scipy.ndimage import gaussian_filter1d
SR = 32000; HOP = 5.0; HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, 'model-cache', 'freedoom'); ROOT = os.path.join(HERE, '..', '..')
NAMES = ('dspdiehi', 'dspldeth', 'dsplpain', 'dspopain', 'dsoof')
def f(x, lo=None, hi=None, o=2):
    if lo and hi: return sosfiltfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
    return sosfiltfilt(butter(o, lo or hi, 'high' if lo else 'low', fs=SR, output='sos'), x)
def load(n):
    a, r = sf.read(os.path.join(SRC, n + '.wav')); a = a if a.ndim == 1 else a.mean(1); a = resample_poly(a - a.mean(), SR, r)
    i = np.where(np.abs(a) > .03 * np.abs(a).max())[0]; a = np.ascontiguousarray(a[i[0]:i[-1]]); a /= np.abs(a).max()
    f0, t = pw.harvest(a, SR, f0_floor=90, f0_ceil=800, frame_period=HOP); f0 = pw.stonemask(a, f0, t, SR)
    sp = pw.cheaptrick(a, f0, t, SR, f0_floor=90); ap = pw.d4c(a, f0, t, SR)
    # an 11 kHz recording ends at 5.5 kHz: the throat goes on above it, a little weaker and with more breath
    q = np.linspace(0, SR / 2, sp.shape[1]); top = min(r / 2, SR / 2) * .88
    if top < 9000:
        k = q > top; ref = np.log(sp[:, (q > top * .72) & (q < top)]).mean(1, keepdims=True); o = np.log2(q[k] / top)
        sp[:, k] = np.exp(ref - 2.9 * o + .5 * np.cos(q[k] / 560)); ap[:, k] = np.clip(.45 + .25 * o, 0, .95)
    return f0, sp, ap
def throat(sp, size):
    """size above 1: a smaller head, all resonances higher."""
    q = np.arange(sp.shape[1]); return np.exp(np.stack([np.interp(q / size, q, np.log(s)) for s in sp]))
def cry(src, way, sec, tune, pitch, size, rough, seed, drive=1.8):
    """way: which part of the source sounds at which part of the cry. tune: melody as shares of pitch (Hz); None = its own melody."""
    r = np.random.default_rng(seed); f0, sp, ap = src; n = int(sec * 1000 / HOP); u = np.linspace(0, 1, n); m = len(f0) - 1
    at = np.interp(u, *zip(*way)) * m
    # the voice never stands still inside the recording: it wanders to and fro, so no vowel sounds frozen
    wander = gaussian_filter1d(r.normal(0, 1, n), 9); at = np.clip(at + wander / np.abs(wander).max() * .055 * m * np.sin(np.pi * u) ** .5, 0, m)
    i = at.astype(int); j = np.minimum(i + 1, m); w = (at - i)[:, None]
    S = np.exp(np.log(sp[i]) * (1 - w) + np.log(sp[j]) * w); A = ap[i] * (1 - w) + ap[j] * w
    v = f0 > 0; own = (np.interp(np.arange(m + 1), np.where(v)[0], f0[v]) if v.any() else np.full(m + 1, 150.))[i]
    if tune is None: p = own * pitch
    else:
        # the small unrest of the real voice stays on the new melody
        small = own / np.maximum(1, gaussian_filter1d(own, 12)); t = u * sec
        shake = 1 + .028 * np.sin(2 * np.pi * np.cumsum(6.3 + 1.2 * gaussian_filter1d(r.normal(0, 1, n), 14) * 8) * HOP / 1000) * np.interp(u, [0, .25, .5, 1], [0, .4, 1, 1])
        jit = 1 + .02 * gaussian_filter1d(r.normal(0, 1, n), 1.2)
        p = pitch * np.interp(u, *zip(*tune)) * small * shake * jit
    p = np.clip(p, 70, 1100); loud = f0[i] > 0; p = np.where(loud | (tune is not None), p, 0)
    y = pw.synthesize(np.ascontiguousarray(p), np.ascontiguousarray(throat(S, size)), np.ascontiguousarray(np.clip(A + .06, 0, 1)), SR, HOP)
    # a scream is rough: the cords slip into half and third notes for moments
    t = np.arange(len(y)) / SR; ph = 2 * np.pi * np.cumsum(np.interp(t, np.arange(n) * HOP / 1000, p)) / SR
    slip = np.clip(gaussian_filter1d(r.normal(0, 1, len(y) // 64 + 1), 22) * 22, 0, 1); slip = np.interp(np.arange(len(y)), np.arange(len(slip)) * 64, slip)
    y = y * (1 - rough * slip * (.5 + .5 * np.cos(ph / 2)) - rough * .35 * (.5 + .5 * np.cos(2 * np.pi * 63 * t + 2 * np.sin(2 * np.pi * 5 * t))))
    e = np.interp(u, [0, .05, .14, .62, .86, 1], [0, .75, 1, .9, .45, 0]) if tune is not None else np.interp(u, [0, .02, .8, 1], [0, 1, .8, 0])
    y *= np.interp(np.arange(len(y)), np.linspace(0, len(y) - 1, n), e); y = f(y, 120); y = y / np.abs(y).max()
    y = np.tanh(y * drive) / np.tanh(drive); y = y + .35 * f(y, 1800, 4200) - .25 * f(y, 200, 420)
    # one loudness for all
    return y / np.sqrt(np.mean(y[np.abs(y) > .05 * np.abs(y).max()] ** 2)) * .22
# pitch of the scream in Hz, throat, how rough
WHO = {'ember': (415, 1.03, .42), 'tide': (560, 1.16, .26), 'boulder': (270, .86, .55), 'gale': (450, 1.06, .30), 'volt': (395, .99, .46), 'umbra': (510, 1.12, .32)}
LONG = [  # (seconds, place in the source, melody)
    (1.55, [(0, .05), (.12, .3), (.7, .62), (1, .97)], [(0, .62), (.09, 1.02), (.22, 1.12), (.55, 1.0), (.72, .93), (1, .52)]),
    (1.35, [(0, .08), (.2, .45), (.5, .3), (.75, .7), (1, .97)], [(0, .75), (.1, 1.08), (.3, .92), (.42, 1.2), (.7, 1.02), (1, .60)]),
    (1.75, [(0, .05), (.1, .25), (.45, .5), (.6, .35), (1, .98)], [(0, .55), (.14, .95), (.35, 1.06), (.5, .88), (.62, 1.1), (.8, .9), (1, .45)])]
def main():
    S = {n: load(n) for n in NAMES}; out = {}
    for h, (hz, size, rough) in WHO.items():
        base = sum(map(ord, h))
        for i, (sec, way, tune) in enumerate(LONG): out[f'scream-{h}' + (f'-{i + 1}' if i else '')] = cry(S['dspdiehi'], way, sec * (1 + .06 * ((base + i) % 3 - 1)), tune, hz, size, rough, base + i)
        k = hz / 413
        out[f'yelp-{h}'] = cry(S['dspdiehi'], [(0, .1), (.5, .5), (1, .97)], .46, [(0, .7), (.25, 1.12), (.6, 1.0), (1, .62)], hz, size, rough * .7, base + 7)
        out[f'yelp-{h}-2'] = cry(S['dspldeth'], [(0, 0), (1, .92)], .62, None, k, size, rough * .5, base + 8)
        out[f'yelp-{h}-3'] = cry(S['dspdiehi'], [(0, .15), (.4, .4), (1, .9)], .58, [(0, .8), (.2, 1.0), (.38, .82), (.55, 1.18), (1, .66)], hz, size, rough * .7, base + 9)
        for i, n in enumerate(('dsoof', 'dsplpain', 'dspopain')): out[f'oof-{h}' + (f'-{i + 1}' if i else '')] = cry(S[n], [(0, 0), (1, 1)], min(.5, len(S[n][0]) * HOP / 1000), None, k ** .8, size, .1, base + 20 + i, 1.4)
    path = os.path.join(ROOT, 'src', 'audio', 'voice.json'); book = {k: v for k, v in json.load(open(path)).items() if v[0] != 'fear'}; tape = [np.zeros(int(.1 * SR))]
    for k, x in out.items():
        x = np.clip(x, -.98, .98); at = sum(map(len, tape)) / SR; book[k] = ['fear', round(at, 3), round(len(x) / SR, 2), round(len(x) / SR + .02, 2)]; tape += [x, np.zeros(int(.12 * SR))]
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, np.concatenate(tape), SR); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-c:a', 'libmp3lame', '-b:a', '64k', os.path.join(ROOT, 'public', 'voice', 'fear.mp3')], check=True)
    with open(path, 'w') as g: g.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(book.items())) + '\n}\n')
    return out
if __name__ == '__main__': print({k: round(len(v) / SR, 2) for k, v in main().items()})
