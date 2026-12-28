"""The songs. All melodies are written for this game. A stem: the song. B stem: what a hot fight adds."""
from studio import Song, line, chord, voice, midi, kick, sub, saws, pluck, riser, rng

K1, K2 = kick(47, .7, .24), kick(52, 1.3, .2)


def kicks(s, beats, vel=1.0, gain=0, stem='A', which=K1, pump=.6):
    l = s.lane('kick' + stem, 'bd', gain, stem=stem, room=.05)
    for b in beats:
        l.put(which, b, vel, .001)
        s.kicks.append((b, pump * vel))


def chords(s, bar, text):
    """'D G | A' : bars, with one or two chords in each."""
    for k, b in enumerate(text.split('|')):
        w = b.split()
        for q, c in enumerate(w):
            s.chords[(bar + k) * 4 + q * 4 / len(w)] = (chord(c), 4 / len(w))


def tune(s, notes, bar, up=0):
    s.log += [(bar * 4 + b, m + up, d) for b, m, d, _, _ in notes]


def bassline(s, lane, bars, steps, root=36, stem='A'):
    """steps: [(beat in the bar, semitones from the root of the chord or 'f' the fifth, length, loud)]"""
    for bar in bars:
        for b, q, d, v in steps:
            at = bar * 4 + b
            c = at_chord(s, at)
            r = c[2]
            m = root + (r - root) % 12
            if m > root + 9:
                m -= 12
            if q == 'f':
                m += 7 if m < root + 4 else -5
            elif q == 'n':  # leads to the root of the next chord
                nx = at_chord(s, at + d)[2]
                t = root + (nx - root) % 12
                if t > root + 9:
                    t -= 12
                m = t - 1 if t > m else t + 2 if t < m else m
            else:
                m += q
            if lane == 'sub':
                s.lane('sub', 'bass', 0, stem=stem, duck=.85, lp=900).put(sub(m, (s.sec(at + d) - s.sec(at)) * .92), at, v, .001)
            else:
                s.lanes[lane].n(at, m, d, v)


def at_chord(s, beat):
    beat = beat % (s.bars * 4)
    k = max(q for q in s.chords if q <= beat + 1e-6)
    return s.chords[k][0]


# ------------------------------------------------------------------ 2. the summer festival in the sky: don doko don
def sky_festival():
    s = Song('Sky Festival', 132, 40, .54, 'D')
    A = 'D | D | G | A | D | Bm | G A | D'
    B = 'G | A | F#m | Bm | G | A | D | D'
    chords(s, 0, 'D | D | D | D')
    chords(s, 4, A)
    chords(s, 12, A)
    chords(s, 20, B)
    chords(s, 28, 'Bm | Bm | G | A')
    chords(s, 32, 'G | A | F#m | Bm | G | A | D | D')
    # taiko pattern of a parade: don - don - do ko don don
    gi = s.lane('taiko', 'giant', 0, 0, .3, .2, lift=((60, 160, .5),))
    gh = s.lane('taikob', 'gianth', 0, -.25, .25, .2)
    for bar in range(40):
        br = 28 <= bar < 32
        gi.pat(bar, 'X...x...x.oxx...' if bar % 4 != 3 else 'X...x...xoxoxxxx', 1 if not br else 1.1, .84)
        gh.pat(bar, '..o...o.....o.o.' if not br else 'x.oox.oox.oox.oo', .9, 1.15)
        if bar >= 4 and not br:
            kicks(s, [bar * 4 + q for q in range(4)], .95, 0, which=K2)
            s.lane('clap', 'clap', 0, .1, .25, .3).pat(bar, '....X.......X...' if bar % 2 == 0 else '....X.......X.x.')
            s.lane('hat', 'hat', 0, .3, .08).pat(bar, 'o.x.o.x.o.x.o.xo')
        s.lane('bell', 'trim', 0, .45, .2).pat(bar, 'x.xxx.xxx.xxx.xx' if bar >= 2 else 'x...x...x...x...')
        s.lane('wood', 'wood', 0, -.45, .2, .2).pat(bar, '..x..x..x..x..x.' if bar % 2 else '..x..x....x..x..')
        if bar % 8 == 4:
            s.lane('crash', 'crash', 0, 0, .4).hit(bar * 4, .9)
    # the riff on the lute, like a shamisen
    st = s.lane('lute', 'strum', 0, -.22, .16, .15, hp=130, lift=((1800, 4500, .3),))
    R = {0: [0, None, 12, 7, None, 9, 7, 4, 2, None, 4, 7, None, 4, 2, 0]}
    PENT = [0, 2, 4, 7, 9]
    for bar in range(40):
        if 20 <= bar < 28:
            for k in range(8):
                v = voice(at_chord(s, bar * 4 + k * .5), 57, 74)
                st.n(bar * 4 + k * .5, v[(k * 2) % len(v)], .4, .8 if k % 2 else .95)
            continue
        r = at_chord(s, bar * 4)[0]
        base = 50 if r == 2 else 55 if r == 7 else 57 if r == 9 else 47 + 12
        for k, q in enumerate(R[0]):
            if q is None:
                continue
            c = at_chord(s, bar * 4 + k * .25)
            pcs = [(2 + p) % 12 for p in PENT]
            m = base + q
            while m % 12 not in pcs:
                m -= 1
            st.n(bar * 4 + k * .25, m, .24, .95 if k in (0, 3, 8, 11) else .68)
    s.lane('bass', 'bass', 0, 0, .05, .1, lp=2600)
    bassline(s, 'bass', range(4, 28), [(0, 0, .7, 1), (1, 0, .3, .7), (1.5, 0, .4, .85), (2.5, 'f', .4, .8), (3, 0, .4, .8), (3.5, 'n', .4, .8)], 33)
    bassline(s, 'bass', range(32, 40), [(0, 0, .7, 1), (1, 0, .3, .7), (1.5, 0, .4, .85), (2.5, 'f', .4, .8), (3, 0, .4, .8), (3.5, 'n', .4, .8)], 33)
    bassline(s, 'sub', [*range(4, 28), *range(32, 40)], [(0, 0, 1.2, .8), (1.5, 0, .9, .7), (2.5, 0, 1.3, .7)], 33)
    a = line("A5 .75 B5 .25 A5 .5 F#5 .5 D5 1 r .5 E5 .5  F#5 .5 E5 .5 D5 .5 B4 .5 A4 1.5 r .5  B4 .5 D5 .5 E5 .5 D5 .5 G5 1 F#5 .5 E5 .5  ~E5 1.5 C#5 .5 E5 1 r 1  "
             "A5 .75 B5 .25 A5 .5 F#5 .5 'D6 1 r .5 B5 .5  A5 .5 F#5 .5 E5 .5 D5 .5 F#5 1.5 r .5  G5 .5 F#5 .5 E5 .5 G5 .5 E5 .5 F#5 .5 G5 .5 E5 .5  D5 2 r 2")
    b = line("'D6 1.5 B5 .5 G5 1 A5 1  C#6 1.5 B5 .5 ~A5 2  A5 1 F#5 .5 A5 .5 C#6 1 A5 1  ~B5 2.5 r .5 A5 .5 B5 .5  "
             "'D6 1 B5 .5 A5 .5 G5 1 B5 1  E6 1.5 C#6 .5 A5 1 r 1  F#6 1 E6 .5 D6 .5 B5 .5 A5 .5 F#5 1  ~D6 3 r 1")
    fl = s.lane('fue', 'flute', 0, .06, .26, .08, hp=300, lift=((2500, 7000, .35),))
    so = s.lane('fue2', 'soprano', 0, .2, .26, hp=500)
    for bar, t in ((4, a), (12, a), (20, b), (32, b)):
        fl.sing(t, bar, 1, quick='flutes', vib=.1)
        tune(s, t, bar)
        if bar != 4:
            so.sing(t, bar, .8, quick='sopranos')
    # the lute and the drums talk in the break, the flute calls
    call = line("'F#5 .5 F#5 .25 E5 .25 D5 .5 B4 .5 r 2  'F#5 .5 F#5 .25 A5 .25 B5 .5 D6 .5 r 2  B5 .5 A5 .5 G5 .5 E5 .5 G5 1 r 1  A5 .25 B5 .25 C#6 .25 E6 .25 E6 1 r 2")
    fl.sing(call, 28, 1, quick='flutes')
    tune(s, call, 28)
    for bar in (28, 29, 30):
        s.lane('clap').pat(bar, '........x.x.xx..', 1.1)
    s.lane('clap').pat(31, 'x...x...x.x.xxxx', 1.1)
    # --- the fight: brass, strings, a second taiko line, high doubles
    br = s.lane('brass', 'trumpet', 0, .3, .25, .1, 'B', hp=200)
    bo = s.lane('bone', 'bone', 0, -.3, .25, .1, 'B')
    vs = s.lane('vspic', 'vspic', 0, .35, .22, .1, 'B')
    cs = s.lane('cspic', 'cspic', 0, -.35, .2, .1, 'B')
    pc = s.lane('picc', 'piccolo', 0, -.15, .3, 0, 'B')
    for bar in range(40):
        g2 = s.lane('t2', 'giant', 0, .35, .25, .2, 'B')
        g2.pat(bar, 'x..x..x.x..x..x.' if bar % 4 != 3 else 'x..x..x.xxxxxxxx', 1, 1.05)
        s.lane('tomb', 'tomL', 0, -.4, .2, .2, 'B').pat(bar, 'xoooxoooxoooxooo' if bar % 2 else 'xoooxoooxooxxoxx', .8)
        s.lane('sn', 'snare', 0, .05, .15, .25, 'B').pat(bar, '....X..o.o..X..o')
        if bar < 4:
            continue
        for k in range(16):
            c = at_chord(s, bar * 4 + k * .25)
            v, w = voice(c, 62, 79), voice(c, 43, 57)
            vs.n(bar * 4 + k * .25, v[[0, 2, 1, 2][k % 4] % len(v)], .2, 1 if k % 4 == 0 else .6)
            if k % 2 == 0:
                cs.n(bar * 4 + k * .25, w[0], .2, 1 if k % 4 == 0 else .7)
        c = at_chord(s, bar * 4)
        for q in ((0, 1.0), (1.5, .8)) if bar % 2 == 0 else ((0, 1.0), (2.75, .8), (3.25, .9)):
            c = at_chord(s, bar * 4 + q[0])
            for m in voice(c, 62, 72):
                br.n(bar * 4 + q[0], m, .3, q[1])
            for m in voice(c, 50, 59):
                bo.n(bar * 4 + q[0], m, .3, q[1])
    for bar, t in ((20, b), (32, b)):
        pc.sing(t, bar, .8, up=0, quick='piccolos')
    s.lane('up', 'bd', 0, stem='B', hall=.2).put(riser(s.sec(4)), 28 * 4 + 12, 1, 0)
    return s


# ------------------------------------------------------------------ 4. somebody steals the peaches: a cheeky walk
def monkey_business():
    s = Song('Monkey Business', 122, 32, .64, 'F')
    s.grid = .5  # the eighths swing
    A = 'F6 | F6 | Bb7 | F6 | G7 | C7 | F D7 | C7 F6'
    B = 'Dm | A7/C# | Dm/C | Bm7 | Bb6 | F6/A | G7 | C7'
    for k, t in enumerate((A, A, B, A)):
        chords(s, k * 8, t)
    tb = s.lane('tuba', 'tuba', 0, -.05, .1, .15, lp=1800)
    ba = s.lane('bass', 'bass', 0, .05, .05, .1, lp=2400)
    vp = s.lane('vp', 'vpizz', 0, .32, .22, .2)
    ap = s.lane('ap', 'apizz', 0, -.32, .22, .2)
    for bar in range(32):
        for half in (0, 2):
            c = at_chord(s, bar * 4 + half)
            r = 29 + (c[2] - 29) % 12
            r = r - 12 if r > 38 else r
            low = r if half == 0 or c != at_chord(s, bar * 4) else r + (7 if r < 34 else -5)
            ba.n(bar * 4 + half, low + 0, .9, 1)
            tb.n(bar * 4 + half, low + 12, .45, .85)
            for m in voice(c, 65, 77)[:3]:
                vp.n(bar * 4 + half + 1, m, .3, .9)
            for m in voice(c, 55, 66)[:3]:
                ap.n(bar * 4 + half + 1, m, .3, .9)
        if bar % 4 == 3:
            ba.n(bar * 4 + 3.5, 29 + (at_chord(s, bar * 4 + 4)[2] - 1 - 29) % 12, .4, .7)
        kicks(s, [bar * 4, bar * 4 + 2], .8, -5, pump=.2)
        s.lane('brush', 'snareg', 0, .1, .15, .2).pat(bar, '....x.......x.o.' if bar % 4 != 3 else '....x...x.o.x.x.')
        s.lane('hat', 'hat', 0, .35, .08).pat(bar, 'x...x.o.x...x.o.')
        s.lane('wd', 'wood', 0, -.4, .2, .25).pat(bar, 'x...o.x...x.....' if bar % 2 == 0 else '..x...x...x.x...')
        s.lane('cow', 'cow', 0, .45, .15, .2).pat(bar, '........x.......' if bar % 2 else '................')
        if bar % 8 == 7:
            s.lane('gui', 'guiro', 0, .4, .2, .2).hit(bar * 4 + 3, 1)
            s.lane('slap', 'slap', 0, 0, .3, .3).hit(bar * 4 + 3.5, 1)
    a = line("C4 .5 r .5 C4 .5 D4 .5 F4 .5 r 1.5  A4 .5 F4 .5 D4 .5 C4 .5 G#3 .5 A3 .5 r 1  D4 .5 r .5 D4 .5 F4 .5 G#4 .5 r .5 F4 .5 D4 .5  C4 .5 D4 .5 F4 .5 A4 .5 C5 .5 r 1.5  "
             "B4 .5 r .5 G4 .5 B4 .5 D5 .5 r .5 B4 .5 G4 .5  Bb4 .5 G4 .5 E4 .5 Bb4 .5 A4 .5 G4 .5 E4 .5 r .5  F4 .5 A4 .5 C5 .5 A4 .5 F#4 .5 A4 .5 C5 .5 A4 .5  Bb4 .5 A4 .5 G4 .5 E4 .5 F4 .5 r 1.5")
    bs = s.lane('fag', 'bassoon', 0, -.12, .18, .15, hp=80)
    cl = s.lane('cla', 'clarinet', 0, .15, .2, .12, hp=150)
    xy = s.lane('xyl', 'xylo', 0, .3, .25, .15)
    fs = s.lane('fls', 'flutes', 0, -.2, .25, .1, hp=300)
    for bar in (0, 8, 24):
        tune(s, a, bar, 0 if bar == 0 else 12)
        for b, m, d, _, _ in a:
            if bar in (0, 24):
                bs.n(bar * 4 + b, m, d * .8, 1)
            if bar in (8, 24):
                cl.n(bar * 4 + b, m + 12, d * .8, .95)
                xy.n(bar * 4 + b, m + 24, d, .8)
            if bar == 24:
                fs.n(bar * 4 + b, m + 24, d * .8, .8)
    # small answers of the flute in the holes
    for bar in (0, 3, 8, 11):
        for k, q in enumerate(('C6', 'D6', 'F6')):
            fs.n(bar * 4 + 3 + k * .333, midi(q), .2, .75)
    # the middle: on tiptoe
    fl = s.lane('flute', 'flute', 0, 0, .35, .05, hp=250)
    b = line("~A5 1.5 G5 .5 F5 .5 E5 .5 D5 1  'E5 1.5 C#5 .5 A4 1 r 1  ~F5 1.5 E5 .5 D5 .5 C5 .5 A4 1  'D5 1.5 B4 .5 F#4 1 r 1  "
             "D5 .5 F5 .5 G5 .5 Bb5 .5 ~D6 1 Bb5 1  C6 1 A5 .5 F5 .5 C5 1 r 1  B4 .5 D5 .5 F5 .5 A5 .5 G5 1 F5 1  E5 .5 G5 .5 Bb5 .5 C6 .5 E6 .5 r 1.5")
    b = [(q, 66 if False else m, d, sl, g) for q, m, d, sl, g in b]
    fl.sing(b, 16, 1, quick='flutes', vib=.15)
    tune(s, b, 16)
    cp = s.lane('cp', 'cpizz', 0, -.2, .22, .2)
    for bar in range(16, 24):
        v = voice(at_chord(s, bar * 4), 48, 65)
        for k in range(8):
            cp.n(bar * 4 + k * .5, v[[0, 1, 2, 3, 2, 3, 1, 2][k] % len(v)], .4, .9 if k % 2 == 0 else .65)
    # --- the fight: a brass band falls down the stairs
    tp = s.lane('tp', 'trumpet', 0, .3, .22, .15, 'B', hp=200)
    bn = s.lane('bn', 'bone', 0, -.3, .22, .15, 'B')
    for bar in range(32):
        for q in (((0, 1), (1.5, .85)) if bar % 2 == 0 else ((1, .9), (2.5, 1), (3.5, .8))):
            c = at_chord(s, bar * 4 + q[0])
            for m in voice(c, 60, 72):
                tp.n(bar * 4 + q[0], m, .3, q[1])
            for m in voice(c, 46, 57):
                bn.n(bar * 4 + q[0], m, .3, q[1])
        s.lane('tomb', 'tomL', 0, -.3, .2, .2, 'B').pat(bar, 'x...x.x.x...x.x.' if bar % 4 != 3 else 'x.x.x.x.x.x.xxxx')
        s.lane('sb', 'snare', 0, .05, .15, .25, 'B').pat(bar, '....X.......X.x.')
        s.lane('bdb', 'bd', 0, 0, .15, .1, 'B').pat(bar, 'x.......x.......')
        s.lane('tam', 'tamb', 0, .4, .15, 0, 'B').pat(bar, 'x.x.x.x.x.x.x.x.')
        if bar % 8 == 0:
            s.lane('cr', 'crash', 0, .1, .35, 0, 'B').hit(bar * 4, 1)
        c = at_chord(s, bar * 4)
        for k in range(8):
            c = at_chord(s, bar * 4 + k * .5)
            v = voice(c, 67, 84)
            s.lane('vs', 'vspic', 0, .35, .2, .1, 'B').n(bar * 4 + k * .5, v[[2, 1, 3, 1][k % 4] % len(v)], .3, .9 if k % 2 == 0 else .6)
    return s


ALL = {'festival': sky_festival, 'monkey': monkey_business}
