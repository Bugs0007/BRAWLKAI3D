"""Makes the voice of the game master: public/voice/*.mp3 and src/audio/voice.json (generated: do not edit them by hand).

  pip install kokoro-onnx onnx soundfile scipy    (and ffmpeg with rubberband)
  cd tools/voice && mkdir -p model-cache && cd model-cache
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
  curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin
  cd ../../.. && python3 tools/voice/make-voice.py

lines.json: id -> [text, base pitch in Hz, length of the stressed vowels (1 = natural), reach of the pitch]. A mark after a word directs it:
=^ the word that counts, =! short and hard, =v the last word that falls, =N a name, with the most weight. | = a breath.
id: what-fighter, and -2, -3 for other ways to say the same (render/master.ts takes them in turn)."""
import hashlib, json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import caster as c
ROOT = os.path.join(c.HERE, '..', '..'); OUT = os.path.join(ROOT, 'public', 'voice'); os.makedirs(OUT, exist_ok=True)
CACHE = os.path.join(c.HERE, 'model-cache', 'lines'); os.makedirs(CACHE, exist_ok=True)
SELF = open(os.path.join(c.HERE, 'caster.py')).read()
MARK = {'^': 'up', '!': 'hit', 'v': 'down', 'N': 'name', '': ''}
lines = json.load(open(os.path.join(c.HERE, 'lines.json')))
packs, book, GAP = {}, {}, .3
def loud(x):
    # the same loudness for all: the strongest half second
    n = int(.4 * c.SR); e = np.convolve(x ** 2, np.ones(n) / n, 'same').max() ** .5
    x = x * (.27 / e); p = np.abs(x).max()
    return x if p < .97 else np.tanh(x / p * 1.6) / np.tanh(1.6) * .97
def put(pack, id, x, talk):
    p = packs.setdefault(pack, [np.zeros(int(.1 * c.SR))]); at = sum(map(len, p)) / c.SR
    book[id] = [pack, round(at, 3), round(talk, 2), round(len(x) / c.SR, 2)]
    p += [x, np.zeros(int(GAP * c.SR))]
for id, (text, base, long, reach) in lines.items():
    segs = [[(w.partition('=')[0], MARK[w.partition('=')[2]]) for w in s.split()] for s in text.split('|')]
    # a line that did not change is not made again
    old = os.path.join(CACHE, hashlib.md5(f'{text}{base}{long}{reach}{SELF}'.encode()).hexdigest() + '.npy')
    if not os.path.exists(old): np.save(old, loud(c.arena(c.say(segs, base, long, reach)[0])))
    y = np.load(old); who = id.split('-')[1] if '-' in id else ''
    put(who if who in ('ember', 'tide', 'gale', 'boulder', 'you') else 'all', id, y, len(y) / c.SR - .8)
    print(id, book[id], flush=True)
put('all', 'crowd', c.crowd(), 2)
for name, parts in packs.items():
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, np.concatenate(parts), c.SR)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, '-c:a', 'libmp3lame', '-b:a', '56k', os.path.join(OUT, name + '.mp3')], check=True)
path = os.path.join(ROOT, 'src', 'audio', 'voice.json')
book.update({k: v for k, v in json.load(open(path)).items() if v[0] == 'dragon'})   # make-roars.py
with open(path, 'w') as f:
    f.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(book.items())) + '\n}\n')
print('seconds', {k: round(sum(map(len, v)) / c.SR) for k, v in packs.items()})
