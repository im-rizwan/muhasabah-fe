"""Visuals and motion on an emulator, pressed as a person would."""
import re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'
out = Path('shots'); out.mkdir(exist_ok=True); n = 0; LOOK = 'light'
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def shot(name):
    global n; n += 1
    (out / f'{LOOK}-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p')); print('shot', name, flush=True)
def nodes():
    shell('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
    try: root = ET.fromstring(xml)
    except ET.ParseError: return []
    r = []
    for x in root.iter('node'):
        b = list(map(int, re.findall(r'-?\d+', x.get('bounds', '[0,0][0,0]'))))
        if b[2] > b[0] and b[3] > b[1]:
            for k in ('content-desc', 'text'):
                if x.get(k): r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, b))
    return r
def find(words, tries=8):
    for _ in range(tries):
        all_ = nodes()
        for same in (lambda t: t.lower() == words.lower(), lambda t: t.lower().startswith(words.lower()), lambda t: words.lower() in t.lower()):
            for t, x, y, b in all_:
                if same(t): return x, y, b
        time.sleep(.6)
results = []
def check(what, ok, extra=''): results.append(('PASS' if ok else 'FAIL') + ' ' + what + (f' ({extra})' if extra else '')); print('==', results[-1], flush=True)
def tap(words, tries=8, wait=1.2):
    at = find(words, tries)
    if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(wait)
    else: check(f'press "{words}"', False, ' | '.join(t for t, *_ in nodes())[:300])
    return bool(at)
def there(words, tries=6): return find(words, tries) is not None
def back(): shell('input keyevent BACK'); time.sleep(1.3)
def up(ms=300): shell(f'input swipe 540 1700 540 700 {ms}'); time.sleep(1.2)     # reads on
def down(ms=300): shell(f'input swipe 540 700 540 1700 {ms}'); time.sleep(1.2)   # goes back up
def still(on): shell(f'settings put global animator_duration_scale {0 if on else 1}; settings put global transition_animation_scale {0 if on else 1}; settings put global window_animation_scale {0 if on else 1}')
def start(q, wait=9, offer=False):
    shell(f'am force-stop {APP}'); shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{q}' {APP}"); time.sleep(wait)
    if not offer:
        n = find('Close “', 1)
        if n: shell(f'input tap {n[0]} {n[1]}'); time.sleep(1.5)
def section(f):
    try: f()
    except Exception as e: check(f.__name__, False, repr(e)[:300]); shot('broken-' + f.__name__)

def press(at, wait=.25): shell(f'input tap {at[0]} {at[1]}'); time.sleep(wait)
def many(at, n): shell(f'for i in $(seq {n}); do input tap {at[0]} {at[1]}; done', t=120)
def frames(name, secs, f, size='540x1200'):
    """Films what f presses, as a short clip and as a sheet of its frames."""
    p = subprocess.Popen(['adb', 'shell', f'screenrecord --time-limit {secs} --bit-rate 12000000 --size {size} /sdcard/{name}.mp4'])
    time.sleep(1.2); f(); p.wait(timeout=secs + 40); time.sleep(1)
    subprocess.run(['adb', 'pull', f'/sdcard/{name}.mp4', f'shots/{LOOK}-{name}.mp4'], capture_output=True); print('film', name, flush=True)
def gfx(): return ' '.join(l.strip() for l in shell(f'dumpsys gfxinfo {APP} | grep -E "Total frames|Janky frames:|50th|90th|95th|99th"').splitlines())
def reset(): shell(f'dumpsys gfxinfo {APP} reset')
adb('root'); time.sleep(3); adb('wait-for-device')
shell('settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; settings put system screen_off_timeout 1800000'); shell('logcat -c')
TODAY = 'go=%2Ftoday'
def bar(): return find('Your day', 6)
def pixel(x, y):
    raw = adb('exec-out', 'screencap'); W, H = int.from_bytes(raw[0:4], 'little'), int.from_bytes(raw[4:8], 'little'); o = len(raw) - W * H * 4 + (y * W + x) * 4; return tuple(raw[o:o + 3])
def did(): return sum(1 for t, *_ in nodes() if re.match(r'^(Fajr|Dhuhr|Asr|Maghrib|Isha|Jumu.ah): (Prayed|Made up)', t))
def shown():
    """What stands over the bar: its button says it whole."""
    return next((t for t, x, y, b in nodes() if re.match(r'^(Log .* as prayed|.* is done|Take back .*|Open .*|.*\. Begins at .*)$', t)), '')
def moves(*pts, hold=0.0, step=0):
    """One finger along the points, on the phone itself so that nothing waits between two of them."""
    c = [f'input motionevent DOWN {pts[0][0]} {pts[0][1]}'] + [f'input motionevent MOVE {x} {y}' for x, y in pts[1:]] + ([f'sleep {hold}'] if hold else []) + [f'input motionevent UP {pts[-1][0]} {pts[-1][1]}']
    shell('; '.join(c), t=120)
def way(a, b, k): return [(round(a[0] + (b[0] - a[0]) * i / k), round(a[1] + (b[1] - a[1]) * i / k)) for i in range(k + 1)]

import random, struct
def device():
    """The panel a finger is felt on, as the emulator names it."""
    ev = None
    for l in shell('getevent -pl').splitlines():
        m = re.match(r'add device \d+: (\S+)', l)
        if m: ev = m[1]
        if 'virtio_input_multi_touch_1"' in l: return ev
EV = device(); print('touch', EV)
class Hand:
    """Fingers written straight to the panel, each in its own slot: the same as a real one, and at its own pace."""
    def __init__(self):
        self.p = subprocess.Popen(['adb', 'exec-in', f'cat > {EV}'], stdin=subprocess.PIPE); self.id = 100; time.sleep(.3)
    def w(self, *es):
        self.p.stdin.write(b''.join(struct.pack('<qqHHi', 0, 0, *e) for e in es) + struct.pack('<qqHHi', 0, 0, 0, 0, 0)); self.p.stdin.flush()
    def at(self, slot, x, y, new=False):
        self.id += new; return [(3, 47, slot)] + ([(3, 57, self.id)] if new else []) + [(3, 53, round(x * 32767 / 1080)), (3, 54, round(y * 32767 / 2400)), (3, 58, 1024)]
    def down(self, x, y, slot=0): self.w(*self.at(slot, x, y, True))
    def move(self, a, b, k=20, ms=14):
        for i in range(1, k + 1): self.w(*self.at(0, a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k)); time.sleep(ms / 1000)
    def up(self, *slots):
        for s in slots or (0,): self.w((3, 47, s), (3, 58, 0), (3, 57, -1))
    def pinch(self, a, b, x, y, k=20, ms=14):
        self.down(x - a / 2, y); time.sleep(.02); self.down(x + a / 2, y, 1)
        for i in range(1, k + 1):
            d = a + (b - a) * i / k; self.w(*self.at(0, x - d / 2, y), *self.at(1, x + d / 2, y)); time.sleep(ms / 1000)
        self.up(0, 1)
H = Hand()
ORDER = ''  # read from the screen: P a prayer, t a thing
def places(L, w):
    """Where each piece of the bar stands, read from the picture: the demo's day changes with the app."""
    global ORDER
    raw = adb('exec-out', 'screencap'); W, H_ = int.from_bytes(raw[0:4], 'little'), int.from_bytes(raw[4:8], 'little'); o = len(raw) - W * H_ * 4 + Y * W * 4; row = [tuple(raw[o + x * 4:o + x * 4 + 3]) for x in range(W)]
    ORDER, r = pieces(row, round(L - 4), round(L + w + 4)); print('the bar:', ORDER, [round(x) for x in r], flush=True); return r
def pieces(row, a, z):
    from collections import Counter
    bg = Counter(row[a:z]).most_common(1)[0][0]; runs = []
    for x in range(max(a, 0), min(z, len(row))):
        if max(abs(p - q) for p, q in zip(row[x], bg)) > 5:
            if runs and x - runs[-1][1] <= 2: runs[-1][1] = x
            else: runs.append([x, x])
    full = []; i = 0
    while i < len(runs):
        u, v = runs[i]
        if v - u < 10 and i + 1 < len(runs) and runs[i + 1][1] - runs[i + 1][0] < 10: full.append((u, runs[i + 1][1])); i += 2   # only an outline: its two sides
        else: full.append((u, v)); i += 1
    wide = max(v - u for u, v in full); return ''.join('P' if v - u > .72 * wide else 't' for u, v in full), [(u + v) / 2 for u, v in full]
Y = 0
def open_():
    global Y
    start(f'data=rich&at=15:50&{TODAY}', 11); time.sleep(1); b = bar()[2]; Y = b[1] + round((b[3] - b[1]) * .41); return b[0], Y, b[2]
def words(): return ' | '.join(t for t, *_ in nodes())
def label():
    w = words(); return 'weeks' if 'The last five weeks' in w else 'week' if 'Seven days' in w else 'day' if 'Your day' in w else 'something else'
def hands():
    still(False); L, y, R = open_(); w = R - L; D = 2.625; at = places(L + 16 * D, w - 16 * D); d = did(); P4 = [i for i, o in enumerate(ORDER) if o == 'P'][3]
    # Hold, then pull up: glasses of water are the only amount up to eight here
    first = ORDER
    for k in range(len(first)):
        if first[k] == 't':
            at = places(L + 16 * D, w - 16 * D); H.down(at[k], y); time.sleep(.8); H.up(); time.sleep(.9); t = words(); print('held', k, t[:260], flush=True)
            if 'glasses' in t and 'Your size' in t: back(); break
            back(); time.sleep(.3)
            if label() != 'day': L, y, R = open_()
    else: shot('no-water'); return check('water is there to pull', False)
    def fill(): time.sleep(.4); H.down(at[k], y); time.sleep(.8); H.move((at[k], y), (at[k], y - 75 * D), 34, 18); time.sleep(.4)
    frames('fill', 6, lambda: (fill(), shot('filling'), H.up(), time.sleep(1.2)), '1080x2400'); shot('filled'); check('water is filled by hand', bool(re.search(r'[1-8] of 8 glasses|Drink water, 8 glasses', words())), '; '.join(re.findall(r'[^|]*glasses[^|]*', words()))[:200])
    u = find('Undo', 2); u and press(u, 1.2)
    L, y, R = open_(); at = places(L + 16 * D, w - 16 * D); n0 = left(); H.down(at[1], y); time.sleep(.8); H.move((at[1], y), (at[P4 - 1], y), 40, 18); time.sleep(.3); H.up(); time.sleep(1); t = words(); check('held and taken along, nothing is done and nothing is asked', left() == n0 and did() == d and 'Undo' not in t and 'How did you pray' not in t, t[-300:]); shot('along')
    L, y, R = open_(); at = places(L + 16 * D, w - 16 * D); a = at[2]; to = at[P4] + 40
    frames('carry', 7, lambda: (time.sleep(.4), H.down(a, y), time.sleep(.8), H.move((a, y), (a, y + 60 * D), 16, 18), H.move((a, y + 60 * D), (to, y + 62 * D), 40, 18), time.sleep(.4), shot('carrying'), H.up(), time.sleep(1.2)), '1080x2400'); t = words(); check('a thing is carried to after Maghrib', 'after Maghrib today' in t, t[-300:]); shot('carried')
def left():
    m = re.search(r'Your day, .*?(\d+) left', words()); return int(m[1]) if m else -1
def thumbs():
    """A thumb's own touches, the same ones as on the iPhone (lab/thumbs.py)."""
    import json; still(True); D = 2.625; L, y, R = open_(); at = places(L + 16 * D, R - L - 16 * D); names = []; said = []
    for x in at:
        a = x - 25 * D if x > 200 else x + 25 * D; H.down(a, y); H.move((a, y), (x, y), 8, 14); H.up(); time.sleep(.5); m = re.search(r'Your day, ([^|]*)', words()); said.append(m[1] if m else ''); names.append(said[-1].split(', ')[0])
    print('the day:', ' | '.join(said), flush=True); todo = [k for k, s in enumerate(said) if 'When you' in s]; done = [k for k, s in enumerate(said) if ', Done.' in s]; was = left(); ok = dict(tap=0, up=0, down=0); of = dict(ok); how = []
    def play(k, pts):
        t0 = time.time(); H.down(at[k], y)
        for dx, dy, ms in pts[1:]:
            time.sleep(max(0, t0 + ms / 1000 - time.time())); H.w(*H.at(0, at[k] + dx * D, y + dy * D))
        H.up()
    for i, t in enumerate(json.load(open('lab/thumbs.json'))):
        kind = t['kind']; k = (i * 7) % 13 if kind == 'tap' else todo[i % len(todo)] if kind == 'up' else done[i % len(done)]
        seen_ = places(L + 16 * D, R - L - 16 * D); at[:] = seen_ if len(seen_) == len(at) else at
        play(k, t['pts']); time.sleep(1); of[kind] += 1; w = words(); sheet = 'Close' in w
        if kind == 'tap':
            miss = False
            if sheet and names[k] in w: ok['tap'] += 1
            else: how.append(f'tap {i} on {names[k]}: {"another" if sheet else "nothing"}'); print('WRONG', how[-1], t['pts'][-1], ORDER, [round(x) for x in at], w[:300], flush=True); shot(f'tap-{i}'); miss = True
            if sheet: back()
            # A touch that rolled further moves the page under the bar, as it does everywhere on Android: the next one starts afresh
            if miss: open_()
            continue
        if sheet: how.append(f'{kind} {i}: a sheet'); back(); continue
        n = left(); good = n == was + (-1 if kind == 'up' else 1); ok[kind] += good
        if not good: how.append(f'{kind} {i} on {names[k]}: {n}')
        if n != was: open_()
    print('THUMBS Android new:', ', '.join(f'{k} {ok[k]} of {of[k]}' for k in ok), '; '.join(how[:14]), flush=True); check('a thumb’s touches do what they mean', all(ok[k] >= of[k] - (2 if k == 'tap' else 1) for k in ok), f'{ok} of {of}')
def days():
    still(False); L, y, R = open_(); mid = (L + R) / 2; D = 2.625
    G = 24 * D  # from the glass, as a thumb gets there
    frames('yesterday', 5, lambda: (time.sleep(.4), H.down(mid, y), H.move((mid, y), (G, y), 24, 16), time.sleep(.3), shot('coming'), H.up(), time.sleep(1.2)), '1080x2400'); t = words(); check('slid to the arrow, yesterday', 'Yesterday' in t, t[:200]); shot('yesterday')
    frames('back', 5, lambda: (time.sleep(.4), H.down(mid, y), H.move((mid, y), (1080 - G, y), 24, 16), time.sleep(.2), H.up(), time.sleep(1.2)), '1080x2400'); check('and back', 'Yesterday' not in words())
    H.down(mid, y); H.move((mid, y), (G, y), 20, 14); H.move((G, y), (mid - 100, y), 12, 14); H.up(); time.sleep(1); check('turned back, today stays', 'Yesterday' not in words())
    L, y, R = open_(); frames('week', 6, lambda: (time.sleep(.4), H.pinch(260 * D, 150 * D, mid, y, 26), time.sleep(1.4)), '1080x2400'); check('a pinch is the week', label() == 'week', label()); shot('week')
    frames('weeks', 6, lambda: (time.sleep(.4), H.pinch(260 * D, 150 * D, mid, y, 26), time.sleep(1.4)), '1080x2400'); check('another is the weeks', label() == 'weeks', label()); shot('weeks')
    frames('into', 6, lambda: (time.sleep(.6), press((round(mid), round(y - 40 * D)), 1.6)), '1080x2400'); check('a tap goes into a day', label() == 'day' and 'Back to today' in words(), words()[:200]); shot('into')
    L, y, R = open_(); tap('More ways to use the bar'); shot('ways'); tap('How the bar works'); shot('how')
def counted():
    still(True); L, y, R = open_(); w = R - L; D = 2.625; d = did(); rnd = random.Random(5)
    def wrong():
        t = words()
        for _ in range(6):
            if 'Your day' in t or 'Close' in t: break
            shell('input swipe 540 900 540 2200 150'); time.sleep(.6); t = words()
        return '' if 'Your day' in t and 'Yesterday' not in t and 'Close' not in t and 'Undo' not in t and did() == d else t[:120]
    def count(name, n, f):
        bad = []
        for i in range(n):
            f(); time.sleep(.5); e = wrong()
            if e: bad.append(e); open_()
        check(f'{name}: {n} times, {len(bad)} wrong', not bad, ' ; '.join(bad[:3]))
    def slide(): x, to = rnd.uniform(L + 60, R - 60), rnd.uniform(L + 45, R - 45); to = x + 14 * D if abs(to - x) < 14 * D else to; H.down(x, y); H.move((x, y), (to, y + rnd.uniform(-20, 20)), rnd.randint(4, 24), 12); H.up()
    def slip(): H.pinch(200 * D, 200 * D * rnd.uniform(.93, 1.08), rnd.uniform(L + 300, R - 300), y, 6)
    def scroll():
        x = rnd.uniform(L + 40, R - 40); H.down(x, y); H.move((x, y), (x + rnd.uniform(-20, 20), y - rnd.uniform(150, 500)), rnd.randint(4, 14), 12); H.up(); time.sleep(.6); [shell('input swipe 540 900 540 2200 120') for _ in range(2)]; time.sleep(.4)
    def off(): x = rnd.uniform(L + 60, R - 260); H.down(x, y); time.sleep(.8); H.move((x, y), (x + 200, y), 10, 14); H.move((x + 200, y), (x + 200, y - 150 * D), 10, 14); H.up()
    def stop():
        # A short push from the top: the page runs on for half a second or so, and the finger comes down on the bar as it passes
        x = rnd.uniform(L + 40, R - 40); H.down(x, y + 500); H.move((x, y + 500), (x, y + 360), 5, 9); H.up(); time.sleep(rnd.uniform(.02, .12)); H.down(rnd.uniform(L + 40, R - 40), y - 190); time.sleep(.05); H.up(); time.sleep(.8); e = words(); 'Close' in e and wrongs.append(e[:80]); 'Close' in e and back()
        shell('input swipe 540 900 540 2200 150'); time.sleep(1.2)
    wrongs = []; [stop() for _ in range(40)]; check(f'a finger that stops the page as it runs opens nothing on the bar: 40 times, {len(wrongs)} wrong', not wrongs, ' ; '.join(wrongs[:3])); open_()
    count('slides do nothing', 40, slide); count('small slips of two fingers are nothing', 25, slip); count('scrolls are the page’s', 25, scroll); count('held and along, off the bar, is nothing', 15, off)
    # What each frame costs here says little of a phone: this machine draws without a graphics card
    still(False); open_(); reset(); [slide() for _ in range(12)]; print('sliding', gfx()); reset(); [(H.pinch(320 * D, 96 * D, 540, y, 36, 10), time.sleep(.7), H.pinch(90 * D, 330 * D, 540, y + 80, 36, 10), time.sleep(.9)) for _ in range(5)]; print('zooming', gfx())
def edges():
    """With Android's own back swipe on, as on a phone of today."""
    shell('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural'); time.sleep(4); still(True); D = 2.625; L, y, R = open_(); shot('gesture-nav')
    def here(): return APP in shell("dumpsys window | grep mCurrentFocus")
    def day(): w = words(); return 'yesterday' if 'Yesterday' in w else 'today' if 'Your day' in w else 'another' if here() else 'gone'
    for rest in (0, .15):
        got = {}
        for e in (2, 5, 8, 11, 14, 18, 22, 25, 32, 45):
            H.down(540, y); H.move((540, y), (e * D, y), 16, 14); time.sleep(rest); H.up(); time.sleep(1.1); got[e] = day()
            if got[e] != 'today': open_()
        check(f'let go up to 22 from the glass is yesterday, 45 is today, after {rest}s', all(got[e] == 'yesterday' for e in got if e <= 22) and got[45] == 'today', str(got))
    for name, right in (('left', False), ('right', True)):
        got = {}
        for s in (1, 4, 8, 12, 16, 21, 28):
            x = 1080 - s * D if right else s * D; H.down(x, y); H.move((x, y), (x - 200 * D if right else x + 200 * D, y), 14, 12); H.up(); time.sleep(1.3); got[s] = day()
            if got[s] != 'today': open_()
        check(f'begun at the {name} edge of the bar, the app stays, on today', all(v == 'today' for v in got.values()), str(got))
    L, y, R = open_(); got = {}
    for s in (10, 16, 23, 28):
        H.down(s * D, y); time.sleep(.06); H.up(); time.sleep(1.2); got[s] = day(); open_()
    check('a tap on the arrow, or beside it, is yesterday', all(v == 'yesterday' for v in got.values()), str(got))
    b = find('Options for Asr', 4); check('the name opens the same choices as the piece', bool(b)); b and press(b, 1.4); t = words(); check('and there it is one press', 'Prayed later' in t, t[:200]); shot('from-the-name'); back()
    shell('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton'); time.sleep(3)
def large():
    global LOOK
    still(True); shell('settings put system font_scale 1.6'); time.sleep(1); LOOK = 'large-text'; L, y, R = open_(); shot('day'); D = 2.625; H.pinch(260 * D, 150 * D, 540, y, 20); time.sleep(1); shot('week'); H.pinch(260 * D, 150 * D, 540, y, 20); time.sleep(1); shot('weeks'); shell('settings put system font_scale 1.0'); LOOK = 'light'
    shell('cmd uimode night yes'); LOOK = 'dark'; time.sleep(1); L, y, R = open_(); H.pinch(260 * D, 150 * D, 540, y, 20); time.sleep(1); shot('week'); H.pinch(260 * D, 150 * D, 540, y, 20); time.sleep(1); shot('weeks'); shell('cmd uimode night no'); LOOK = 'light'
import sys
for f in (thumbs, hands, edges, days, counted, large): (len(sys.argv) < 2 or f.__name__ in sys.argv[1].split(',')) and section(f)
still(True)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
