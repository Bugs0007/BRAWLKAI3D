# Stack contact sheets into labelled pages: python tools/anim-montage.py <prefix> <perpage>
import io, os, sys
from PIL import Image, ImageDraw
d = 'test-results/anim'
names = sorted(f for f in os.listdir(d) if f.endswith('.png') and not f.startswith('page'))
pre = sys.argv[1] if len(sys.argv) > 1 else ''
per = int(sys.argv[2]) if len(sys.argv) > 2 else 5
names = [n for n in names if pre in n]
for p in range(0, len(names), per):
    chunk = names[p:p + per]
    ims = []
    for n in chunk:
        im = Image.open(f'{d}/{n}').convert('RGB').crop((150, 130, 1550, 470)).resize((1050, 255))
        ImageDraw.Draw(im).text((6, 4), n[:-4], fill=(0, 0, 0))
        ims.append(im)
    out = Image.new('RGB', (1050, 255 * len(ims)))
    for i, im in enumerate(ims): out.paste(im, (0, 255 * i))
    out.save(f'{d}/page{p // per:02d}.png')
    print(f'page{p // per:02d}', [n[:-4] for n in chunk])
