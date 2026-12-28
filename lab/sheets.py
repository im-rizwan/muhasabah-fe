"""Six pictures to a sheet, each 400 wide with its name over it."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
W, GAP, TOP, PER = 400, 12, 22, 6
passes = {}
for f in sorted((f for f in src.glob('*.png') if not f.name.startswith('raw-')), key=lambda f: f.stat().st_mtime):
    key = next((p for p in ('small-large-text-', 'large-text-', 'light-', 'dark-') if f.name.startswith(p)), '')
    passes.setdefault(key, []).append(f)
for key, files in passes.items():
    for n in range(0, len(files), PER):
        ims = []
        for f in files[n:n + PER]:
            try: im = Image.open(f).convert('RGB')
            except Exception as e: print(f, e); continue
            ims.append((f.stem[len(key):], im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)))
        if not ims: continue
        sheet = Image.new('RGB', (len(ims) * (W + GAP) + GAP, max(i.height for _, i in ims) + TOP + GAP), '#8b8b8b')
        d = ImageDraw.Draw(sheet)
        for i, (name, im) in enumerate(ims):
            d.text((GAP + i * (W + GAP), 6), name, fill='white'); sheet.paste(im, (GAP + i * (W + GAP), TOP))
        sheet.save(out / f'{key or "sheet-"}{n // PER + 1:02}.jpg', quality=82)
