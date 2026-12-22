"""Holds each screen that changed mode while open against the same screen opened in that mode."""
import sys
from pathlib import Path
from PIL import Image, ImageChops
shots, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
rows = []
for a in sorted(shots.glob('*-switched-*.png')):
    b = shots / a.name.replace('-switched-', '-fresh-').replace('-back-', '-')
    if not b.exists(): continue
    x, y = Image.open(a).convert('RGB'), Image.open(b).convert('RGB')
    top = int(x.height * .06); box = (0, top, x.width, int(x.height * .97))
    d = ImageChops.difference(x.crop(box), y.crop(box)).convert('L').point(lambda v: 255 if v > 24 else 0)
    share = sum(d.histogram()[255:]) / (d.width * d.height) * 100
    rows.append((share, a.name, d.getbbox()))
    if share > .05:
        both = Image.new('RGB', (x.width * 2 + 20, x.height), 'gray'); both.paste(x, (0, 0)); both.paste(y, (x.width + 20, 0)); both.thumbnail((1000, 1100)); both.save(out / f'diff-{a.stem}.jpg', quality=80)
rows.sort(reverse=True)
(out / 'compare.txt').write_text(''.join(f'{s:7.3f}%  {n}  {b}\n' for s, n, b in rows))
print((out / 'compare.txt').read_text())
