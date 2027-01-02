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
def stills():
    global LOOK
    still(True)
    for LOOK, night, q in (('light', 'no', 'data=rich&at=15:50'), ('dark', 'yes', 'data=rich&at=15:50'), ('dark', 'yes', 'data=rich&at=21:12'), ('light', 'no', 'data=long&at=15:50'), ('light', 'no', 'data=fresh&at=15:50')):
        shell(f'cmd uimode night {night}'); time.sleep(1); start(f'{q}&{TODAY}', 11); shot(q.replace('data=', '').replace('&at=', '-').replace(':', '')); b = bar(); check(f'{LOOK} {q}: the bar is there', bool(b), shown())
    LOOK = 'light'
def cold():
    """Opened again and again with the movement on: whatever comes in stays."""
    still(False); seen = []
    for i in range(8):
        start(f'data=rich&at=15:50&{TODAY}', 9, offer=True); ok = find('Your day', 3) is not None and find('Salah today', 1) is not None; seen.append(ok)
        if not ok: shot(f'blank-{i}')
    check('opened eight times with the movement on, everything is shown each time', all(seen), ''.join('y' if x else 'n' for x in seen)); shot('with-the-offer')
def doing():
    still(False); start(f'data=rich&at=15:50&{TODAY}', 11); b = bar()[2]; mid = b[1] + round((b[3] - b[1]) * .41); L, R = b[0], b[2]; w = R - L; d = did(); a = shown()
    shell(f'input swipe {L + 60} {mid} {R - 40} {mid} 1500'); time.sleep(1); e = shown(); check('sliding names another thing', a != e, f'{a} to {e}'); check('and finishes nothing', did() == d); shot('slid')
    # From the very edge of the page, where the phone's own back gesture lives
    shell('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.gestural'); time.sleep(3)
    for name, x in (('the first piece', L + 4), ('the very edge of the screen', 6)):
        start(f'data=rich&at=15:50&{TODAY}', 11); b = bar()[2]; mid = b[1] + round((b[3] - b[1]) * .41); a = shown()
        shell(f'input swipe {x} {mid} {L + round(w * .75)} {mid} 700'); time.sleep(1.5); e = bar(); check(f'with the phone’s own back swipe on, a slide from {name} stays on Today', e is not None, f'{a} to {shown()}')
    start(f'data=rich&at=15:50&{TODAY}', 11); shell(f'input swipe {R - 4} {mid} {L + round(w * .5)} {mid} 700'); time.sleep(1.5); check('and from the last piece', bar() is not None, shown()); shot('after-the-edge')
    start(f'data=rich&at=15:50&{TODAY}', 11); shell('input swipe 4 1400 600 1400 200'); time.sleep(1.5); check('anywhere else on the page the back swipe is still the phone’s', bar() is None)
    shell('cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton'); time.sleep(3); start(f'data=rich&at=15:50&{TODAY}', 11); b = bar()[2]; mid = b[1] + round((b[3] - b[1]) * .41); d = did()
    g = find('Log Asr as prayed', 4); check('it opens on the prayer whose time it is', bool(g), shown())
    u = None
    if g: press(g, .5); u = find('Undo', 2); shot('asr-done'); px = pixel(L + round(w * .515), mid + 30); check('the logged prayer is filled', px[0] < 90 and px[1] < 130, str(px))
    if u: press(u, 1.6); check('Undo takes it back', did() == d, shown()); shot('undone')
    else: check('Undo is there', False)
    o = find('Asr:', 3)
    if o: press(o, .35); shot('from-the-list'); time.sleep(1.5); check('its circle in the list does the same', did() == d + 1); shot('from-the-list-after')
    y = b[1] + 40; shell(f'input swipe {L + round(w * .5)} {y} {L + round(w * .5) + 6} {y - 700} 260'); time.sleep(1); check('a scroll that starts on the bar scrolls the page', (bar() or (0, 0, b))[2][1] < b[1] - 100); d2 = did(); check('and does nothing', d2 >= d); shot('scrolled')
def week():
    global LOOK
    def gym():
        for _ in range(4):
            g = find('Gym:', 1)
            if g and 300 < g[1] < 1800: return g
            shell('input swipe 540 1500 540 900 500'); time.sleep(1)
    still(False); start(f'data=rich&at=15:50&{TODAY}', 11); g = gym(); shot('week')
    if not g: return check('Gym is there', False)
    check('the row says the week in words', there('Gym, 40 minutes · 0 of 3 this week', 2) or there('of 3 this week', 1), ' | '.join(t for t, *_ in nodes() if 'Gym' in t))
    frames('week', 6, lambda: (time.sleep(.5), press(g, 2.5)), '1080x2400'); shot('week-done'); check('and counts the day', there('1 of 3 this week', 2), ' | '.join(t for t, *_ in nodes() if 'Gym' in t))
    still(True); shell('settings put system font_scale 1.6'); time.sleep(1); LOOK = 'large-text'; start(f'data=rich&at=15:50&{TODAY}', 11)
    for _ in range(2): shell('input swipe 540 1700 540 600 500'); time.sleep(1)
    gym(); shot('week'); shell('settings put system font_scale 1.0'); LOOK = 'light'; time.sleep(1)
def films():
    shell('wm size 540x1200; wm density 210'); time.sleep(3); still(False); start(f'data=rich&at=15:50&{TODAY}', 11); b = bar()[2]; mid = b[1] + round((b[3] - b[1]) * .41); L, R = b[0], b[2]; w = R - L; g = find('Log Asr as prayed', 4)
    def show():
        shell(f'input swipe {L + 15} {mid} {R - 15} {mid} 2200; input swipe {R - 30} {mid} {L + round(w * .35)} {mid} 1400'); time.sleep(.5)
        moves(*way((L + round(w * .3), mid), (L + round(w * .4), mid), 3), *way((L + round(w * .4), mid), (L + round(w * .4), mid - 140), 9)); time.sleep(1.6)
    frames('slide', 16, show, '540x1200')
    check('pulled up on the phone, it is done', 'left' in ' '.join(t for t, *_ in nodes()), ' | '.join(t for t, *_ in nodes() if 'left' in t)); shot('after-the-pull')
    start(f'data=rich&at=15:50&{TODAY}', 11); g = find('Log Asr as prayed', 4); frames('asr', 6, lambda: (time.sleep(.5), press(g, 2.5)), '540x1200')
def whole():
    still(False); start(f'data=rich&at=21:12&{TODAY}', 11)
    for i in range(24):
        ns = nodes(); left = [t for t, *_ in ns if re.fullmatch(r'\d+ left', t)]
        if left == ['1 left'] or any(t == 'All done' for t, *_ in ns): break
        g = next((n for n in ns if re.match(r'^(Log .* as prayed|.* is done)$', n[0])), None)
        if not g: print('no more to press', shown(), flush=True); break
        press((g[1], g[2]), 1.3)
    g = next((n for n in nodes() if re.match(r'^(Log .* as prayed|.* is done)$', n[0])), None); shot('nearly'); print('last', g, flush=True)
    if g: frames('whole', 8, lambda: (time.sleep(.8), press((g[1], g[2]), 4)), '540x1200')
    check('the whole day says so', there('Everything for today is done', 3)); shot('whole')
def speed():
    shell('wm size reset; wm density reset'); time.sleep(3)
    for name, q in (('rich', 'data=rich'), ('long', 'data=long')):
        still(False); start(f'{q}&at=15:50&{TODAY}', 11); at = bar()
        if not at: check(f'{name}: the bar', False); continue
        b = at[2]; mid = b[1] + round((b[3] - b[1]) * .41); time.sleep(2); reset()
        shell('; '.join(f'input swipe {b[0] + 40} {mid} {b[2] - 40} {mid} 1200; input swipe {b[2] - 40} {mid} {b[0] + 40} {mid} 1200' for _ in range(3))); print(name, 'sliding ', gfx(), flush=True)
        time.sleep(1.5); reset(); time.sleep(3); print(name, 'at rest ', gfx(), flush=True); reset()
        shell('; '.join('input swipe 540 1700 540 900 1200; input swipe 540 900 540 1700 1200' for _ in range(3))); print(name, 'scrolling the page, to compare ', gfx(), flush=True)
def large():
    global LOOK
    still(True); LOOK = 'large-text'; shell('settings put system font_scale 1.6'); time.sleep(1); start(f'data=rich&at=15:50&{TODAY}', 11); shot('today'); check('large text: the bar', bool(bar()))
    shell('settings put system font_scale 1.0; wm size 720x1280; wm density 320'); time.sleep(3); LOOK = 'small-large-text'; start(f'data=long&at=15:50&{TODAY}', 11); shot('360-long'); shell('settings put system font_scale 1.3'); time.sleep(1); start(f'data=rich&at=15:50&{TODAY}', 11); shot('360-rich-1.3'); shell('settings put system font_scale 2.0'); time.sleep(1); start(f'data=rich&at=15:50&{TODAY}', 11); shot('360-rich-2')
    shell('settings put system font_scale 1.0; wm size reset; wm density reset'); LOOK = 'light'; time.sleep(2)
def tapping():
    global LOOK
    def head():
        ns = nodes(); shut_ = next(((x, y) for t, x, y, b in ns if t == 'Close'), None); return (ns, shut_)
    still(False); start(f'data=rich&at=15:50&{TODAY}', 11); b = bar()[2]; mid = b[1] + round((b[3] - b[1]) * .41); L, R = b[0], b[2]; w = R - L; d = did()
    frames('tap-fajr', 6, lambda: (time.sleep(.4), press((L + 25, mid), 3.2)), '1080x2400'); shot('fajr'); ns, at = head(); check('a tap on Fajr opens its choices', bool(at) and any('Prayed later' in t for t, *_ in ns), ' | '.join(t for t, *_ in ns)[:200])
    r = find('Prayed later', 2)
    if r: press(r, .6); g = find('Done', 2); frames('tap-done', 6, lambda: (time.sleep(.3), press(g, 3)), '1080x2400') if g else None; shot('fajr-later'); check('and the choice is on the page', there('Fajr: Prayed later', 2), ' | '.join(t for t, *_ in nodes() if t.startswith('Fajr')))
    start(f'data=rich&at=15:50&{TODAY}', 11); d = did(); wrong = []; opened = none = 0
    for i in range(24):
        press((L + round(w * (i + .5) / 24), mid), 1.1); ns, at = head(); names = [t for t, *_ in ns]
        if at:
            opened += 1; press(at, .9); s = shown()
            if not any(t and t in s for t in names if 2 < len(t) < 30 and t not in ('Close', 'Done')): wrong.append(f'{i}: {s} / {names[:4]}')
        else:
            none += 1; s = shown()
            if 'Begins at' not in s: wrong.append(f'{i}: nothing for {s}')
    check('24 taps along the bar each open what they are on, and one to come opens none', not wrong and opened > 15, f'{opened} opened, {none} to come. ' + '; '.join(wrong)[:500]); check('and log nothing', did() == d)
    slid = scrolled = 0
    for i in range(30):
        x = L + 30 + (i * 97) % (w - 60); far = 30 + (i * 41) % 400; to = x + far if x + far < R - 10 else x - far; shell(f'input swipe {x} {mid} {to} {mid + i % 9} {60 + (i * 53) % 500}'); time.sleep(.7)
        if head()[1]: slid += 1; back()
    for i in range(30):
        x = L + 30 + (i * 97) % (w - 60); shell(f'input swipe {x} {mid} {x + i % 12} {mid - 45 - (i * 37) % 500} {60 + (i * 53) % 500}'); time.sleep(.8)
        if head()[1]: scrolled += 1; back()
        shell('input swipe 540 900 540 2100 150'); time.sleep(.7)
    check('30 slides open nothing', slid == 0, f'{slid} did'); check('30 scrolls from the bar open nothing', scrolled == 0, f'{scrolled} did')
    still(True); shell('settings put system font_scale 1.6'); time.sleep(1); LOOK = 'large-text'; start(f'data=rich&at=15:50&{TODAY}', 11); shot('today'); b = bar()[2]; press((b[0] + 25, b[1] + round((b[3] - b[1]) * .41)), 1.5); shot('fajr'); check('large text: it opens', bool(head()[1])); shell('settings put system font_scale 1.0'); LOOK = 'light'
def notes():
    global LOOK
    D = 2.625  # Pixel 6: 420 to the inch
    def at():
        ns = nodes(); return next((b for t, x, y, b in ns if t.startswith('Close “')), None), next((b for t, x, y, b in ns if t.startswith('Your day')), None), next((b for t, x, y, b in ns if re.match(r'^(Fajr|Jumu.ah|Dhuhr):', t)), None), next((b for t, x, y, b in ns if re.match(r'^(Welcome back|It’s Jumu’ah|Log without opening the app|Couldn)', t) and b[2] - b[0] > 400), None)
    for scale in ('1.0', '1.6'):
        shell(f'settings put system font_scale {scale}'); time.sleep(1); LOOK = 'light' if scale == '1.0' else 'large-text'
        for name, q in (('offer', 'data=rich&at=15:50'), ('welcome', 'data=returning&at=15:50'), ('friday', 'data=rich&at=11:00&day=2027-01-01')):
            still(True); shell(f'pm clear {APP}'); start(f'{q}&{TODAY}', 13, offer=True); find('Your day', 20); time.sleep(1); c, b, l, s = at(); shot(name)
            if not c: check(f'{LOOK} {name}: a note is there', False, ' | '.join(t for t, *_ in nodes())[:200]); continue
            print(f'{LOOK} {name}: the note {round((s[3] - s[1]) / D) if s else "?"} high, Slide down to {round(b[3] / D) if b else "?"}, the list from {round(l[1] / D) if l else "out of sight"}, of {round(2400 / D)}', flush=True)
            check(f'{LOOK} {name}: its cross is 48 to touch', c[2] - c[0] >= 47 * D and c[3] - c[1] >= 47 * D, f'{(c[2] - c[0]) / D:.0f} by {(c[3] - c[1]) / D:.0f}'); check(f'{LOOK} {name}: Slide is in sight', bool(b) and b[3] < 2100)
            still(False); press(((c[0] + c[2]) // 2, (c[1] + c[3]) // 2), 1.0); e = at(); shot(f'{name}-closed'); check(f'{LOOK} {name}: one press closes it, and the day comes up', e[0] is None and bool(b) and bool(e[1]) and e[1][1] < b[1] - 100, f'{b and b[1]} to {e[1] and e[1][1]}')
    shell('settings put system font_scale 1.0'); LOOK = 'light'; time.sleep(1); still(False); shell(f'pm clear {APP}'); start(f'data=returning&at=15:50&{TODAY}', 13, offer=True); c = at()[0]
    if c: frames('close', 5, lambda: (time.sleep(.6), press(((c[0] + c[2]) // 2, (c[1] + c[3]) // 2), 2)), '1080x2400')
for f in (notes, tapping): section(f)
still(True)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
