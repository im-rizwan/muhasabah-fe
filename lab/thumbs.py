"""Touches as a thumb makes them, the same for every phone: how far from where it means to be, and when. Writes lab/thumbs.json."""
import json, math, random
r = random.Random(31)
def smooth(f): return f * f * (3 - 2 * f)
def press(ms, roll, t0=0):
    a = r.uniform(0, 2 * math.pi); n = max(3, round(ms / 16.7))
    return [[math.cos(a) * roll * (1 - (1 - i / n) ** 2) + r.gauss(0, .3), math.sin(a) * roll * (1 - (1 - i / n) ** 2) + r.gauss(0, .3), t0 + ms * i / n] for i in range(1, n + 1)]
def go(a, b, t0, ms, bend=0):
    n = max(5, round(ms / 16.7))
    return [[a[0] + (b[0] - a[0]) * smooth(i / n) + bend * 4 * smooth(i / n) * (1 - smooth(i / n)), a[1] + (b[1] - a[1]) * smooth(i / n), t0 + ms * i / n] for i in range(1, n + 1)]
all_ = []
for _ in range(30): all_.append({'kind': 'tap', 'pts': [[0, 0, 0]] + press(r.uniform(60, 280), r.uniform(3, 9))})
for kind, way in (('up', -1), ('down', 1)):
    for _ in range(24):
        ms = r.uniform(520, 850); still = press(ms, r.uniform(1, 8)); e = still[-1]; s = math.radians(r.uniform(-35, 35)); far = r.uniform(82, 115); to = [e[0] + math.sin(s) * far, e[1] + way * math.cos(s) * far]
        d = r.uniform(180, 600); all_.append({'kind': kind, 'pts': [[0, 0, 0]] + still + go(e, to, ms, d, r.uniform(-7, 7)) + [[to[0], to[1], ms + d + 140]]})
for t in all_: t['pts'] = [[round(v, 1) for v in p] for p in t['pts']]
json.dump(all_, open('lab/thumbs.json', 'w')); print(len(all_))
