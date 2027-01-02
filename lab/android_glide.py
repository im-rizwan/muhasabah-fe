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

import json
D = 2.625; rnd = random.Random(9)
def tree():
    shell('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
    try: root = ET.fromstring(xml)
    except ET.ParseError: return None
    return root
def b_(x): return list(map(int, re.findall(r'-?\d+', x.get('bounds', '[0,0][0,0]'))))
def row(names):
    """The choices by name: where each is, and which stands."""
    for _ in range(5):
        root = tree(); r = {}
        if root is not None:
            for x in root.iter('node'):
                t = x.get('content-desc') or x.get('text')
                for n in names:
                    if t and (t == n or t.startswith(n + ',')) and x.get('clickable') == 'true': r[n] = (b_(x), x.get('selected') == 'true' or x.get('checked') == 'true')
            if len(r) == len(names): return r
        time.sleep(.5)
    return None
def on(names):
    r = row(names); return next((n for n, (_, o) in (r or {}).items() if o), None)
def words(): return ' | '.join(t for t, *_ in nodes())
def mid(b): return ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
def open_(go, data='rich'): start(f'data={data}&at=15:50&go={go.replace("/", "%2F")}', 11); time.sleep(.6)
def buzz(): return len(re.findall(r'(?i)(CLOCK_TICK|CONTEXT_CLICK|TICK|CLICK)', shell('dumpsys vibrator_manager')))
def glide(a, z, k=None, ms=11): H.down(*a); H.move(a, z, k or rnd.randint(5, 22), ms); H.up()
TABS = ['Today', 'Plan', 'Worship', 'Rhythm']
def bar():
    still(False); open_('/today'); r = row(TABS)
    if not r: check('the bar is there', False, words()[:300]); return
    a, z, p = (mid(r[n][0]) for n in ('Today', 'Rhythm', 'Plan'))
    def film(): time.sleep(.5); H.down(*a); H.move(a, z, 60, 15); time.sleep(.2); H.move(z, p, 34, 15); time.sleep(.35); shot('bar-under-a-finger'); H.up(); time.sleep(1.4)
    before = shell('dumpsys vibrator_manager'); frames('bar', 8, film, '1080x2400'); after = shell('dumpsys vibrator_manager'); Path('shots/vibrator.txt').write_text(before + '\n=======\n' + after)
    check('let go on Plan, Plan opens', on(TABS) == 'Plan', on(TABS)); shot('bar-let-go')
    s = row(['Routine', 'Tasks', 'Goals', 'Intentions'])
    if s: frames('sections', 5, lambda: (time.sleep(.4), H.down(*mid(s['Routine'][0])), H.move(mid(s['Routine'][0]), mid(s['Goals'][0]), 40, 15), time.sleep(.2), H.up(), time.sleep(1)), '1080x2400'); check('Plan goes to Goals', on(['Routine', 'Tasks', 'Goals', 'Intentions']) == 'Goals')
    open_('/rhythm'); s = periods()
    if s: ks = list(s); frames('period', 5, lambda: (time.sleep(.4), H.down(*mid(s[ks[0]][0])), H.move(mid(s[ks[0]][0]), mid(s[ks[2]][0]), 40, 15), time.sleep(.2), H.up(), time.sleep(1)), '1080x2400'); check(f'Rhythm goes to {ks[2]}', on(ks) == ks[2], on(ks)); shot('period')
    open_('/worship'); d = days()
    if d: ks = list(d); frames('days', 5, lambda: (time.sleep(.4), H.down(*mid(d[ks[-1]][0])), H.move(mid(d[ks[-1]][0]), mid(d[ks[2]][0]), 44, 15), time.sleep(.2), H.up(), time.sleep(1)), '1080x2400'); check('Salah goes to the day it is let go on', on(ks) == ks[2], f'{on(ks)} for {ks[2]}'); shot('days')
def periods():
    for names in (['Week', 'Month', 'Year', 'Dates'],):
        r = row(names)
        if r: return r
    check('the periods are there', False, words()[:400])
def days():
    tap('Earlier days', 3)
    root = tree(); names = [x.get('content-desc') for x in root.iter('node') if re.match(r'^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d+ ', x.get('content-desc') or '')] if root is not None else []
    names = names[2:] if len(names) > 7 else names; r = row(names) if len(names) > 3 else None
    if not r: check('the days are there', False, words()[:400])
    return r
def top():
    # Down the middle of the page, under the rows, until it stands at its top again
    for _ in range(3): shell('input swipe 540 1300 540 2050 110'); time.sleep(.6)
def count_on(name, r, n, extra=None):
    """Random glides, scrolls and slips; each has to end on what it was let go on, or change nothing."""
    ks = list(r); L = min(b[0] for b, _ in r.values()); R = max(b[2] for b, _ in r.values()); T = min(b[1] for b, _ in r.values()); B = max(b[3] for b, _ in r.values()); bad = []; now = on(ks)
    for i in range(n):
        kind = 'glide' if i % 3 else ('off' if i % 6 else 'scroll'); a, z = r[rnd.choice(ks)][0], r[rnd.choice(ks)][0]; x, y = rnd.uniform(a[0] + 5, a[2] - 14), rnd.uniform(a[1] + 14, a[3] - 14)
        if kind == 'glide':
            tx = rnd.uniform(z[0] + 18, z[2] - 18); tx = x + (30 if x < (L + R) / 2 else -30) if abs(tx - x) < 30 else tx; glide((x, y), (tx, y + rnd.uniform(-12, 12))); want = min(ks, key=lambda k: max(r[k][0][0] - tx, tx - r[k][0][2], 0)); sure = all(k == want or max(r[k][0][0] - tx, tx - r[k][0][2], 0) > 14 for k in ks)
        elif kind == 'off':
            H.down(x, y); H.move((x, y), (x + (60 if x < (L + R) / 2 else -60), y), 6, 11); H.move((x + 60, y), (x + 60, T - 100 * D if T > 1200 else B + 100 * D), 10, 11); H.up(); want, sure = now, True
        else: glide((x, y), (x + rnd.uniform(-20, 20), y - rnd.uniform(160, 420))); time.sleep(.6); top(); want, sure = now, True
        time.sleep(.55); got = on(ks)
        if got is None and kind == 'scroll':
            # Only the page is not back at its top: say so, bring it back, and read the row again
            shot(f'still-scrolled-{i}'); print('still scrolled', i, name, flush=True); [top() for _ in range(3)]; time.sleep(1); got = on(ks)
        if got is None or (sure and got != want): bad.append(f'{i} {kind} from {round(x)},{round(y)}: {got} for {want}, was {now}'); shot(f'wrong-{len(bad)}'); print(bad[-1], words()[:200], flush=True)
        if got is None: return check(f'{name}: {i} touches, then it was gone', False, bad[-1])
        now = got
    check(f'{name}: {n} random touches, {len(bad)} wrong', not bad, ' ; '.join(bad[:3]))
def counted():
    still(True); open_('/today'); count_on('the bar', row(TABS), 60); r = row(TABS); q = find('Quick'); bad = 0; now = on(TABS)
    for i in range(20):
        a = r[TABS[i % 4]][0]; glide(mid(a), (rnd.uniform(q[2][0] + 50, q[2][2] - 10), rnd.uniform(q[2][1] + 20, q[2][3] - 20))); time.sleep(.6)
        if on(TABS) != now or there('Close', 1): bad += 1; shot('quick-wrong'); back()
    check(f'let go on Quick: 20 times, {bad} wrong', not bad); press((q[0], q[1]), 1.5); check('a tap on Quick still opens it', on(TABS) is None or there('Qibla', 2)); back()
    bad = 0
    for i in range(12):
        n = rnd.choice(TABS); b = r[n][0]; press((rnd.randint(b[0] + 15, b[2] - 15), rnd.randint(b[1] + 15, b[3] - 15)), .7); bad += on(TABS) != n
    check(f'taps on the bar: 12 times, {bad} wrong', not bad); bad = 0; open_('/today'); [press(mid(r['Worship'][0]) if 0 else tuple(map(round, mid(r['Worship'][0]))), .9)]
    for i in range(12): y = rnd.randint(r['Today'][0][1] + 10, r['Today'][0][3] - 10); shell(f'input swipe 1 {y} {rnd.randint(300, 900)} {y} {rnd.randint(80, 250)}'); time.sleep(.7); w = on(TABS); bad += w not in ('Worship', None, 'Today'); w != 'Worship' and (print('edge', i, w), open_('/worship'))
    check(f'swipes from the very edge, over the bar: 12 times, {bad} opened another page', not bad)
    open_('/plan'); count_on('Plan’s sections', row(['Routine', 'Tasks', 'Goals', 'Intentions']), 24)
    open_('/rhythm'); r = periods(); r and count_on('Rhythm’s period', {k: v for k, v in r.items() if k != 'Dates'}, 24)
    open_('/worship'); r = days(); r and glide(mid(list(r.values())[-1][0]), mid(list(r.values())[1][0])); time.sleep(.8); r and count_on('the days in Salah', r, 24)
def smooth():
    still(False); open_('/today'); r = row(TABS); a, z = mid(r['Today'][0]), mid(r['Rhythm'][0]); reset(); H.down(*a); [(H.move(a, z, 50, 10), H.move(z, a, 50, 10)) for _ in range(4)]; H.up(); print('gliding', gfx()); time.sleep(.5); reset(); [(press(tuple(map(round, mid(r[n][0]))), .8)) for n in ('Plan', 'Worship', 'Rhythm', 'Today')]; print('tapping', gfx())
def sheet():
    still(True); open_('/today'); at = find('Dhuhr') or find('Asr')
    if at: press(at[:2], 1.5); shot('prayer-sheet'); up(400); shot('prayer-sheet-low'); r = row(['1, Distracted', '2', '3', '4', '5, Fully present']); 
    if at and r: glide(mid(r['1, Distracted'][0]), mid(r['4'][0]), 20); time.sleep(.6); shot('rating'); H.down(*mid(r['4'][0])); H.move(mid(r['4'][0]), mid(r['2'][0]), 20, 14); shot('rating-under-a-finger'); H.up(); time.sleep(.5); check('and on 2', on(list(r)) == '2', on(list(r))); glide(mid(r['2'][0]), mid(r['4'][0]), 20); time.sleep(.6); check('a rating in a sheet is let go on 4', on(list(r)) == '4', on(list(r)))
    else: print('no rating', words()[:400])
def large():
    global LOOK
    still(True); shell('settings put system font_scale 1.8'); time.sleep(1); LOOK = 'large-text'; open_('/worship'); shot('worship'); r = row(['Salah', 'Quran']); print('sections in large text', r)
    if r:
        names = [n for n in ('Salah', 'Quran', 'Dhikr', 'Fasts', 'Giving') if there(n, 1)]; r = row(names); glide(mid(r['Salah'][0]), mid(r['Quran'][0]), 16); time.sleep(.6); check('held by the chosen one, a wide row glides', on(names) == 'Quran', on(names)); a = r[names[-1]][0] if names[-1] != 'Quran' else r['Salah'][0]; x, y = mid(a); glide((x, y), (x - 300, y), 14); time.sleep(.8); shot('scrolled'); print('after a scroll', words()[:300])
    r = row(TABS); r and (glide(mid(r['Worship'][0]), mid(r['Plan'][0]), 16), time.sleep(.6), check('the bar glides in large text', on(TABS) == 'Plan', on(TABS))); shot('bar'); shell('settings put system font_scale 1.0'); LOOK = 'light'
def ends():
    still(True); open_('/today'); r = row(TABS); a, z = r['Today'][0], mid(r['Plan'][0]); bad = []
    for i in range(16):
        H.down(*mid(r['Rhythm'][0])); time.sleep(.05); H.up(); time.sleep(.9); x = a[0] + 2 + i * 3; glide((x, mid(a)[1]), z, 5 + i % 4); time.sleep(.6); w = on(TABS); w != 'Plan' and bad.append(f'{x}: {w}')
    check(f'slides that begin at the bar’s left end: 16 times, {len(bad)} wrong', not bad, ' ; '.join(bad[:4]))
for f in (ends, bar, counted, smooth, sheet, large): section(f)
still(True)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))

