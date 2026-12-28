"""A small studio: lanes with an instrument, a mixer with two rooms, and a loop without a seam (everything wraps around the end).
Two stems come out of every song. A: the song itself. B: what the fight adds (big drums, brass, high doubles)."""
import re
import numpy as np
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, sosfilt
from bank import SR, inst, NOTE

rng = np.random.default_rng(7)
db = lambda x: 10 ** (x / 20)


def midi(s):
    g = re.match(r'([A-G])([#b]?)(-?\d)$', s)
    return NOTE[g[1]] + {'#': 1, 'b': -1, '': 0}[g[2]] + 12 * (int(g[3]) + 1)


def line(text, at=0.0):
    """'E5 1.5 D5 .5 r 1' -> [(beat, midi, length)]. ~ before a note: slide into it. ' after: a grace note before it."""
    out, w = [], text.split()
    for k in range(0, len(w), 2):
        n, d = w[k], float(w[k + 1])
        if n != 'r':
            out.append((at, midi(n.strip("~'")), d, '~' in n, "'" in n))
        at += d
    return out


CH = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), '6': (0, 4, 7, 9), 'sus': (0, 5, 7), '9': (0, 4, 10, 14), 'm9': (0, 3, 10, 14), 'M9': (0, 4, 11, 14), 'add9': (0, 4, 7, 14), '5': (0, 7, 12)}


def chord(s):
    g = re.match(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?$', s)
    r = midi(g[1] + '3') % 12
    return r, CH[g[2]], (midi(g[3] + '3') % 12 if g[3] else r)


def voice(c, lo, hi):
    """The notes of a chord between lo and hi, close together."""
    r, t, _ = c
    pc = {(r + q) % 12 for q in t}
    return [m for m in range(lo, hi + 1) if m % 12 in pc]


# ---- made sounds: only what no wooden instrument can do
def _env(n, a, d):
    t = np.arange(n) / SR
    return np.minimum(1, t / a) * np.exp(-t / d)


def kick(deep=48, click=1.0, long=.22):
    n = int(.6 * SR)
    t = np.arange(n) / SR
    f = deep + 105 * np.exp(-t / .024)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / long) + rng.standard_normal(n) * np.exp(-t / .004) * .22 * click
    return np.tanh(y * 1.5)[:, None].repeat(2, 1)


def sub(m, sec, growl=0.25):
    n = int((sec + .08) * SR)
    t = np.arange(n) / SR
    f = 440 * 2 ** ((m - 69) / 12)
    y = np.sin(2 * np.pi * f * t) + growl * np.sin(4 * np.pi * f * t) + growl * .6 * np.sin(6 * np.pi * f * t)
    e = np.minimum(1, t / .008) * np.minimum(1, np.maximum(0, (sec + .08 - t) / .08)) * (.75 + .25 * np.exp(-t / .12))
    return (np.tanh(y * 1.1) * e * .8)[:, None].repeat(2, 1)


def saws(m, sec, many=7, wide=14, cut=2600, a=.02, r=.2):
    n = int((sec + r) * SR)
    t = np.arange(n) / SR
    y = np.zeros((n, 2))
    for k in range(many):
        c = (k - (many - 1) / 2) / max(1, (many - 1) / 2)
        f = 440 * 2 ** ((m - 69 + c * wide / 100) / 12)
        ph = (f * t + rng.random()) % 1.0
        q = 2 * ph - 1
        y[:, 0] += q * (1 - .8 * max(0, c))
        y[:, 1] += q * (1 + .8 * min(0, c))
    y = sosfilt(butter(2, min(cut, SR * .45), fs=SR, output='sos'), y / many ** .7, axis=0)
    e = np.minimum(1, t / a) * np.minimum(1, np.maximum(0, (sec + r - t) / r))
    return y * e[:, None]


def pluck(m, sec=.5, cut=3800):
    y = saws(m, .5, 3, 9, 9000, .002, .1)
    n = len(y)
    t = np.arange(n) / SR
    low = sosfilt(butter(2, cut * .28, fs=SR, output='sos'), y, axis=0)
    k = np.exp(-t / .07)[:, None]
    return (y * k * .7 + low * (1 - k)) * np.exp(-t / (.18 * max(.4, sec * 2)))[:, None]


def riser(sec):
    n = int(sec * SR)
    x = rng.standard_normal((n, 2))
    u = np.linspace(0, 1, n)[:, None]
    hi = sosfilt(butter(2, 3000, 'high', fs=SR, output='sos'), x, axis=0)
    mi = sosfilt(butter(2, [500, 2500], 'band', fs=SR, output='sos'), x, axis=0)
    return (mi * u ** 1.5 * .5 + hi * u ** 3 * .6) * .5


# ---- rooms
def room(sec, bright, pre):
    n = int(sec * SR)
    t = np.arange(n) / SR
    x = rng.standard_normal((n, 2))
    out = np.zeros((n, 2))
    for lo, hi, k in ((90, 500, 1.0), (500, 2500, .82), (2500, 9000, .5 * bright)):
        out += sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x, axis=0) * np.exp(-6.9 * t / (sec * k + .05))[:, None]
    p = int(pre * SR)
    out = np.vstack([np.zeros((p, 2)), out])
    for _ in range(14):
        i = int(rng.uniform(.004, .06) * SR)
        out[i, int(rng.integers(2))] += rng.uniform(-1, 1) * 9 * (1 - i / (.07 * SR))
    return out / np.sqrt((out ** 2).sum(0)).mean()


HALL, ROOM = room(2.1, 1.0, .022), room(.55, 1.2, .004)


def shaped(x, hp=0, lp=0, lift=()):
    """Circular filters: the loop runs twice, the second round is kept."""
    y = np.vstack([x[-SR * 2:], x])
    if hp:
        y = sosfilt(butter(2, hp, 'high', fs=SR, output='sos'), y, axis=0)
    if lp:
        y = sosfilt(butter(2, lp, fs=SR, output='sos'), y, axis=0)
    for lo, hi, g in lift:
        y = y + sosfilt(butter(1, [lo, hi], 'band', fs=SR, output='sos'), y, axis=0) * g
    return y[SR * 2:]


# How loud each voice stands in the picture: its strong notes, in dB (95 % of its 50 ms windows). The faders follow this table.
STAGE = {
    'kickA': -11.5, 'sub': -16, 'bass': -17.5, 'tuba': -21,
    # who sings
    'flute': -15.5, 'fue': -15.5, 'ban': -15.5, 'fag': -16, 'cla': -17, 'tranh': -16.5, 'oca': -19, 'fue2': -23, 'ban2': -23, 'rec': -21.5, 'fls': -21, 'picc': -23, 'pic': -23, 'whi': -21,
    # who carries
    'lute': -20, 'tumbi': -17, 'mar': -20.5, 'pluck': -24, 'fm': -20.5, 'kal': -24, 'harp': -22, 'xyl': -23, 'glock': -29, 'vp': -20.5, 'ap': -21.5, 'cp': -22, 'pad': -28, 'str': -26, 'cel': -26, 'vla': -27,
    # drums
    'taiko': -14.5, 'taikob': -20, 'dhL': -13.5, 'dhH': -18, 'dhS': -23, 'su1': -14.5, 'su2': -18, 'c1': -21, 'c2': -21, 'c3': -21, 'd1': -21, 'd2': -20, 'sol': -16.5, 'sol2': -17, 'sol3': -17.5,
    'clap': -18.5, 'snl': -23, 'brush': -22, 'rim': -23, 'caj': -23, 'fing': -22, 'sn': -21, 'hat': -29, 'sh': -31, 'su': -32, 'shk': -30, 'tam': -29, 'tamb': -29, 'tmb': -30, 'chi': -29, 'bell': -29, 'tri': -33,
    'wood': -26, 'wd': -23, 'ago': -26.5, 'cow': -31, 'gui': -27, 'slap': -21, 'crash': -25, 'up': -24,
    # the fight
    't2': -15.5, 'tk': -14.5, 'd2L': -15.5, 'd2H': -20, 'tomb': -19, 'tm': -19, 'tl': -21, 'bdb': -14.5, 'sb': -17, 'cb': -26, 'cr': -24, 'cl': -19, 'brass': -18, 'bone': -18.5, 'tp': -17.5, 'bn': -18.5, 'hn': -21.5, 'vspic': -23, 'cspic': -21.5, 'vsp': -23.5, 'csp': -21.5, 'vs': -23.5,
}


def punch(x):
    w = int(.05 * SR)
    m = (x[:len(x) // w * w] ** 2).mean(1).reshape(-1, w).mean(1)
    m = m[m > m.max() * 1e-3]
    return 10 * np.log10(np.percentile(m, 95) + 1e-12)


class Lane:
    def __init__(self, song, ins, gain, pan, hall, rm, stem, hp, lp, duck, lift):
        self.s, self.i, self.trim, self.pan = song, ins, gain, pan
        self.hall, self.rm, self.stem, self.hp, self.lp, self.duck, self.lift = hall, rm, stem, hp, lp, duck, lift
        self.x = np.zeros((song.n, 2))
        self.turn = 0

    def put(self, y, beat, vel=1.0, loose=.004):
        """A sound at a beat. loose: seconds that a hand is early or late."""
        i = int(round((self.s.sec(beat) + rng.normal(0, loose)) * SR)) % self.s.n
        y = y * vel
        while len(y):
            m = min(len(y), self.s.n - i)
            self.x[i:i + m] += y[:m]
            y, i = y[m:], 0
        return self

    def tone(self, m, sec, bend=0.0, skip=0.0, rel=None, grace=0, vib=0.0):
        ins = inst(self.i)
        k, src = ins.pick(m, self.turn)
        self.turn += 1
        rel = ins.rel if rel is None else rel
        n = int((sec + rel) * SR)
        r = 2 ** ((m - k) / 12)
        t = np.arange(n) / SR
        b = np.zeros(n)
        if bend:
            b += bend * np.exp(-t / .055)
        if grace:
            b += np.where(t < .062, grace, 0)
        if vib:
            b += vib * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - .22) / .3, 0, 1)
        pos = skip * SR + np.cumsum(r * 2 ** (b / 12)) - r
        if grace:  # smooth the step of the grace note a little
            pass
        pos = pos[pos < len(src) - 2]
        if len(pos) == 0:
            return np.zeros((1, 2))
        j = pos.astype(int)
        u = (pos - j)[:, None]
        y = src[j] * (1 - u) + src[j + 1] * u
        t = t[:len(y)]
        e = np.minimum(1, np.maximum(0, (sec + rel - t) / rel)) ** 1.5
        if skip:
            e = e * np.minimum(1, t / .018)
        return y * e[:, None] * level(self.i)

    def n(self, beat, m, dur, vel=1.0, **k):
        sec = self.s.sec(beat + dur) - self.s.sec(beat)
        return self.put(self.tone(m, max(.03, sec), **k), beat, vel)

    def hit(self, beat, vel=1.0, rate=1.0, loose=.004):
        ins = inst(self.i)
        l = ins.z[60]
        y = l[(self.turn * 7 + int(rng.integers(2))) % len(l)]
        self.turn += 1
        r = rate * (1 + rng.normal(0, .008))
        if abs(r - 1) > .001:
            p = np.arange(0, len(y) - 2, r)
            j = p.astype(int)
            u = (p - j)[:, None]
            y = y[j] * (1 - u) + y[j + 1] * u
        return self.put(y * level(self.i), beat, vel * (1 + rng.normal(0, .05)), loose)

    def pat(self, bar, text, vel=1.0, rate=1.0):
        """A bar of sixteenths: X loud, x normal, o soft, . nothing."""
        t = text.replace(' ', '').replace('|', '')
        for k, c in enumerate(t):
            if c != '.':
                self.hit(bar * 4 + k * .25, vel * {'X': 1.18, 'x': .9, 'o': .5, ',': .28}[c], rate)
        return self

    def sing(self, notes, bar, vel=1.0, up=0, quick=None, vib=0.0):
        """A melody for a wind: it holds the breath from note to note. quick: the instrument for short notes."""
        last = None
        for k, (b, m, d, slide, grace) in enumerate(notes):
            at = bar * 4 + b
            sec = self.s.sec(at + d) - self.s.sec(at)
            tied = last is not None and abs(last[0] - at) < .01
            more = 1 + .07 * (1 if b % 4 == 0 else 0) + rng.normal(0, .03)
            if quick and sec < .24:
                keep = self.i
                self.i = quick
                y = self.tone(m + up, sec * .92, rel=.05) * 1.05
                self.i = keep
                self.put(y, at, vel * more, .003)
            else:
                y = self.tone(m + up, sec * (.98 if d < 2 else .94), bend=(-1.6 if slide else (-.35 if not tied else 0)), skip=.07 if tied else .02, rel=.07, grace=(2 if grace else 0), vib=vib if sec > .5 else 0)
                self.put(y, at - .02, vel * more, .004)
            last = (at + d, m)
        return self


_lev = {}


def level(k):
    """Every instrument has the same loudness before the mixer: its loudest 60 ms."""
    if k not in _lev:
        l = [q for z in inst(k).z.values() for q in z]
        v = [np.sqrt(uniform_filter1d((q ** 2).mean(1), int(.06 * SR)).max()) for q in l]
        _lev[k] = .2 / float(np.median(v))
    return _lev[k]


class Song:
    def __init__(self, name, bpm, bars, swing=.5, key=''):
        self.name, self.bpm, self.bars, self.swing, self.key = name, bpm, bars, swing, key
        self.n = int(round(bars * 4 * 60 / bpm * SR))
        self.lanes = {}
        self.kicks = []
        self.log = []  # (beat, midi, length) of the tune, for the check of the harmony
        self.chords = {}

    def sec(self, beat):
        """Swing moves every second sixteenth (or eighth, swing8) later."""
        g = getattr(self, 'grid', .25)
        p = beat / (2 * g)
        w, f = np.floor(p + 1e-6), p - np.floor(p + 1e-6)
        s = self.swing
        f = f / .5 * s if f < .5 else s + (f - .5) / .5 * (1 - s)
        return (w + f) * 2 * g * 60 / self.bpm

    def lane(self, name, ins=None, gain=0, pan=0, hall=.15, room=0.0, stem='A', hp=0, lp=0, duck=0.0, lift=()):
        if name not in self.lanes:
            self.lanes[name] = Lane(self, ins or name, gain, pan, hall, room, stem, hp, lp, duck, lift)
        return self.lanes[name]

    def mix(self, loud=-15.0):
        pump = np.ones(self.n)
        for b, v in self.kicks:
            i = int(self.sec(b) * SR)
            m = int(.26 * SR)
            c = 1 - v * np.exp(-np.arange(m) / (.085 * SR))
            j = (i + np.arange(m)) % self.n
            pump[j] = np.minimum(pump[j], c)
        dry = {'A': np.zeros((self.n, 2)), 'B': np.zeros((self.n, 2))}
        sh = {k: np.zeros((self.n, 2)) for k in 'AB'}
        sr_ = {k: np.zeros((self.n, 2)) for k in 'AB'}
        self.lev = {}
        for name, l in self.lanes.items():
            y = shaped(l.x, l.hp, l.lp, l.lift)
            want = (-19 if name == 'sn' and l.stem == 'B' else STAGE[name]) + l.trim
            y = y * db(want - punch(y))
            if l.duck:
                y = y * (1 - l.duck * (1 - pump))[:, None]
            a = (l.pan + 1) * np.pi / 4
            y = y * np.array([np.cos(a), np.sin(a)]) * 1.414
            self.lev[name] = punch(y)
            dry[l.stem] += y
            sh[l.stem] += y * l.hall
            sr_[l.stem] += y * l.rm
        out = {}
        for k in 'AB':
            y = dry[k]
            for send, ir in ((sh[k], HALL), (sr_[k], ROOM)):
                w = np.fft.irfft(np.fft.rfft(send, axis=0) * np.fft.rfft(ir, self.n, axis=0), self.n, axis=0)
                y = y + shaped(w, 160)
            out[k] = shaped(y, 28)
        # one master for both stems: glue, air, a ceiling
        self.squeeze = 0.0
        for turn in range(3):
            s = out['A'] + out['B']
            g = db(loud - lufs(s))
            s = s * g
            top = maximum_filter1d(np.abs(s).max(1), int(.004 * SR), mode='wrap')
            lim = np.minimum(1, .89 / np.maximum(top, 1e-6))
            lim = uniform_filter1d(-maximum_filter1d(-lim, int(.006 * SR), mode='wrap'), int(.006 * SR), mode='wrap')
            for k in 'AB':
                out[k] = out[k] * g * lim[:, None]
            self.squeeze += float(20 * np.log10(np.percentile(lim, 1)))
        return out['A'], out['B']


def lufs(x):
    """Loudness as EBU R128 measures it (K weight, gate)."""
    from scipy.signal import lfilter
    y = x
    b, a = [1.5308412300503478, -2.6509799951547297, 1.1690790799215869], [1, -1.6636551132560204, .7125954280732254]
    y = lfilter(b, a, y, axis=0)
    y = lfilter([1, -2, 1], [1, -1.9891696736297957, .9891990357870394], y, axis=0)
    w, h = int(.4 * SR), int(.1 * SR)
    p = np.array([(y[i:i + w] ** 2).mean(0).sum() for i in range(0, len(y) - w, h)])
    l = -.691 + 10 * np.log10(p + 1e-12)
    p = p[l > -70]
    g = -.691 + 10 * np.log10(p.mean()) - 10
    p = p[-.691 + 10 * np.log10(p) > g]
    return float(-.691 + 10 * np.log10(p.mean()))
