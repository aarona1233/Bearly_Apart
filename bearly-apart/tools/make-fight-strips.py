"""Cuts the app's single-bear APNGs (assets/*.png) into horizontal strips for the snowball fight, so the
fight can play each bear's animation by moving a background position. Writes one strip per bear and
animation to assets/fight/<bear>-<anim>.png and the table of sizes, frame counts and timings to
src/app/fight-art.js as the global FIGHT_ART (the window can't fetch JSON, so the table is a script).

Each animation is cut from a named APNG: idle is the happy frames 4 and 14, run is all the happy frames,
hit is the sad frames, win is the dance frames, lose is the cry frames, and Bubu's sneaky is the wave frames
0-4. Every frame is cropped to one box (the whole animation's, so the frames line up) and scaled to 220 px tall.

  python tools/make-fight-strips.py
"""
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'assets'
OUT = SRC / 'fight'
TABLE = ROOT / 'src' / 'app' / 'fight-art.js'
H = 220  # stored frame height (px)
# [source APNG, frame range (a list picks those frames, a tuple is a range), ms per frame]
ANIMS = {
    'dudu': {'idle': ('happy-brown', [4, 14], 0), 'run': ('happy-brown', None, 70), 'hit': ('sad-brown', None, 90),
             'win': ('dance-brown', None, 100), 'lose': ('cry-brown', None, 100)},
    'bubu': {'idle': ('happy-cream', [4, 14], 0), 'run': ('happy-cream', None, 70), 'hit': ('sad-cream', None, 90),
             'win': ('dance-cream', None, 100), 'lose': ('cry-cream', None, 110), 'sneaky': ('wave-cream', (0, 5), 110)},
}


def main():
  OUT.mkdir(parents=True, exist_ok=True)
  # drop strips from older builds (e.g. the gloom ones) so only the listed ones remain
  keep = {f'{bear}-{name}.png' for bear, anims in ANIMS.items() for name in anims}
  for old in OUT.glob('*.png'):
    if old.name not in keep:
      old.unlink()
  meta = {}
  for bear, anims in ANIMS.items():
    meta[bear] = {}
    for name, (file, rng, ms) in anims.items():
      im = Image.open(SRC / f'{file}.png')
      if rng is None: idx = list(range(im.n_frames))
      elif isinstance(rng, list): idx = rng
      else: idx = list(range(rng[0], rng[1]))
      every = []
      for i in range(im.n_frames):
        im.seek(i)
        every.append(im.convert('RGBA').copy())
      frames = [every[i] for i in idx]
      # the box is taken from the whole animation for idle, so its frames keep the same size as the rest
      box = None
      for f in (every if isinstance(rng, list) else frames):
        b = f.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox()
        if b: box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
      w0, h0 = box[2] - box[0], box[3] - box[1]
      k = H / h0
      W = round(w0 * k)
      strip = Image.new('RGBA', (W * len(frames), H))
      for j, f in enumerate(frames):
        strip.paste(f.crop(box).resize((W, H), Image.LANCZOS), (j * W, 0))
      strip.save(OUT / f'{bear}-{name}.png', optimize=True)
      meta[bear][name] = {'w': W, 'h': H, 'n': len(frames), 'ms': ms, 'src': [w0, h0]}
      print(bear, name, len(frames), (w0, h0), W)
  TABLE.write_text('// Made by tools/make-fight-strips.py: each strip\'s frame size, frame count and timing.\n'
                   '// Re-run the script to refresh it; do not edit by hand.\n'
                   'const FIGHT_ART = ' + json.dumps(meta, indent=2) + ';\n', encoding='utf-8')


if __name__ == '__main__':
  main()
