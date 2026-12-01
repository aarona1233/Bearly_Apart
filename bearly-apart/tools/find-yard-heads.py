"""Finds where Bubu's and Dudu's heads are in every frame of the snowman yard's bear sprite sheet
(assets/yard/bears.webp), so the yard can put Santa hats on them. Prints the YHEADS table for src/app/yard.js.

Each frame is a 192-wide cell holding both bears. Dudu is told apart by his brown fur, Bubu by her white fur
(her ears are black, so they never count). For each bear: the head is the top part of its fur; its middle is
the middle of that part; its top is the highest fur between the ears (a narrow strip down the middle).

  python tools/find-yard-heads.py            prints the table
  python tools/find-yard-heads.py --preview out.png   also draws the spots on the sheet to check them
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SHEET = Path(__file__).resolve().parent.parent / 'assets' / 'yard' / 'bears.webp'
CELL = 192
# the rows of the sheet: [name, top, height, frames] (the same as YBEARS in src/app/yard.js)
ROWS = [
    ['idle', 36, 136, 6], ['walkR', 223, 177, 8], ['walkL', 431, 177, 8], ['wave', 667, 121, 4], ['bounce', 869, 134, 5],
    ['sad', 1062, 164, 8], ['happy', 1284, 136, 6], ['hop', 1488, 143, 6], ['talk', 1699, 137, 6],
]


def masks(cell):
    r, g, b, a = (cell[..., k].astype(int) for k in range(4))
    solid = a > 160
    brown = solid & (r > 140) & (r - b > 45) & (g > 90) & (g < 200) & (r < 245)
    white = solid & (r > 222) & (g > 222) & (b > 222)
    return {'dudu': brown, 'bubu': white}


def head(mask):
    ys, xs = np.nonzero(mask)
    if len(ys) < 80:
        return None
    y0, y1 = ys.min(), ys.max()
    tall = y1 - y0
    band = ys < y0 + 0.5 * tall
    cx = float(np.median(xs[band]))
    mid = (ys > y0 + 0.2 * tall) & (ys < y0 + 0.42 * tall)
    w = float(np.percentile(xs[mid], 95) - np.percentile(xs[mid], 5)) if mid.any() else 40.0
    strip = np.abs(xs - cx) < max(3.0, 0.12 * w)
    top = float(ys[strip].min()) if strip.any() else float(y0)
    return [round(cx), round(top), round(w)]


def main():
    img = np.array(Image.open(SHEET).convert('RGBA'))
    table = {}
    for name, top, h, n in ROWS:
        frames = []
        for i in range(n):
            cell = img[top:top + h, CELL * i:CELL * (i + 1)]
            m = masks(cell)
            frames.append([head(m['dudu']), head(m['bubu'])])
        table[name] = frames
    print('const YHEADS = ' + json.dumps(table, separators=(',', ':')) + ';')
    if '--preview' in sys.argv:
        out = sys.argv[sys.argv.index('--preview') + 1]
        im = Image.open(SHEET).convert('RGBA')
        bg = Image.new('RGBA', im.size, (190, 215, 240, 255))
        bg.alpha_composite(im)
        d = ImageDraw.Draw(bg)
        for name, top, h, n in ROWS:
            for i, pair in enumerate(table[name]):
                for spot, colour in zip(pair, [(255, 0, 0), (0, 160, 0)]):
                    if not spot:
                        continue
                    x, y, w = spot
                    X, Y = CELL * i + x, top + y
                    d.line([(X - w / 2, Y), (X + w / 2, Y)], fill=colour, width=3)
                    d.ellipse([X - 4, Y - 4, X + 4, Y + 4], fill=colour)
        bg.convert('RGB').save(out, quality=90)


if __name__ == '__main__':
    main()
