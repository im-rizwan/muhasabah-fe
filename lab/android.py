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
def start(q, wait=9): shell(f'am force-stop {APP}'); shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{q}' {APP}"); time.sleep(wait)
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
DHIKR = '%2Fworship%3Fsection%3Ddhikr'
AT = {}
def value():
    # the circle's value is its state description, which uiautomator doesn't give: the number drawn is enough
    return [t for t in (x[0] for x in nodes()) if re.fullmatch(r'[\d,]+', t)]
def dhikr():
    global LOOK
    still(True)
    for LOOK, night in (('dark', 'yes'), ('light', 'no')):
        shell(f'cmd uimode night {night}'); time.sleep(1); start(f'data=rich&go={DHIKR}', 12)
        c = find('Count one more'); AT['circle'] = c; shot('33-start'); check(f'{LOOK}: the circle is there', bool(c), str(c))
        if not c: continue
        many(c, 21); time.sleep(.5); shot('33-at-21')
        tap('Count to 100', 4, .8); shot('100-at-21'); many(c, 47); time.sleep(.5); shot('100-at-68')
        tap('Count to 1,000', 4, .8); shot('1000-at-68'); many(c, 50); time.sleep(.5); shot('1000-at-118')
        tap('Count to another number', 4, 1.5); shot('sheet'); at = find('Your number', 3)
        fields = [n for n in nodes() if n[0] == 'Your number']; f = max(fields, key=lambda n: n[2]) if fields else None
        if f: press((f[1], f[2]), .8)
        shell('input text 313'); time.sleep(.6); shot('sheet-313'); ok = tap('Count to 313', 3, 1.5); shot('313-at-118'); check(f'{LOOK}: any number', ok and there('Count to 313', 2))
        for k in ('Count to 33', 'Count to 100', 'Count to 1,000'): AT[k] = find(k, 2)
def marks():
    still(True); start('data=rich&go=%2Ftoday', 11); shot('today')
    for w, k in (('Dhuhr', 'dhuhr'), ('Today', 'today'), ('Plan', 'plan'), ('Worship', 'worship'), ('Growth', 'growth'), ('Rhythm', 'rhythm')):
        all_ = [n for n in nodes() if n[0].lower().startswith(w.lower())]
        hit = [n for n in all_ if n[0] == 'Dhuhr: Now, until 15:42' or n[0].startswith('Dhuhr: ')] if k == 'dhuhr' else [n for n in all_ if n[0] == w and n[2] > 1900]
        AT[k] = (hit or all_ or [(0, 0, 0, 0)])[0][1:]
    print(AT, flush=True); press(AT['dhuhr'], 1); shot('today-dhuhr'); check('still: Dhuhr is marked', there('Dhuhr: Prayed', 3)); up(); shot('today-below')
def films():
    still(False); start('data=rich&go=%2Ftoday', 11)
    frames('mark', 6, lambda: (press(AT['dhuhr'], 2.4), press(AT['dhuhr'], 1)))
    def tabs():
        for k in ('plan', 'worship', 'rhythm', 'today', 'growth', 'today'): press(AT[k], 1.1)
    for k in ('plan', 'worship', 'growth', 'rhythm', 'today'): press(AT[k], 2)
    frames('tabs', 12, tabs)
    start(f'data=rich&go={DHIKR}', 12); c = AT['circle']
    many(c, 28); frames('dhikr-33', 9, lambda: (many(c, 9), time.sleep(1), press(AT['Count to 100'], 1.5), press(c, .4), press(c, .4)))
    many(c, 57); frames('dhikr-100', 6, lambda: many(c, 6))
    frames('sections', 7, lambda: [press((x, SECTIONS_Y), .9) for x in (300, 130, 300)])
SECTIONS_Y = 480
def speed():
    global SECTIONS_Y
    still(True); start(f'data=rich&go={DHIKR}', 12); q = find('Quran', 3); SECTIONS_Y = q[1] if q else 480
    for quiet in (True, False):
        still(quiet); start('data=rich&go=%2Ftoday', 11)
        for k in ('plan', 'worship', 'growth', 'rhythm', 'today'): press(AT[k], 2)
        reset()
        for _ in range(3):
            for k in ('plan', 'worship', 'rhythm', 'today'): press(AT[k], .7)
        print('tabs, still' if quiet else 'tabs, moving', gfx(), flush=True)
        start(f'data=rich&go={DHIKR}', 12)
        for goal in ('Count to 33', 'Count to 100'):
            press(AT[goal], 1.5); a = value(); reset(); many(AT['circle'], 60); time.sleep(1); g = gfx(); b = value()
            print(goal, 'still' if quiet else 'moving', g, flush=True)
            n = lambda v: int(v[0].replace(',', '')); check(f'every tap counted ({goal}, {"still" if quiet else "moving"})', n(b) - n(a) == 60, f'{a[0]} to {b[0]}')
def fast():
    """Presses faster than the movement lasts: the last one wins and the page is whole."""
    global LOOK
    still(False); start('data=rich&go=%2Ftoday', 11)
    for k in ('plan', 'worship', 'growth', 'rhythm', 'today'): press(AT[k], 1.5)
    shell(' ; '.join(f'input tap {AT[k][0]} {AT[k][1]}' for k in ('plan', 'worship', 'rhythm', 'growth', 'plan', 'rhythm', 'worship'))); time.sleep(1.5); shot('after-fast-tabs')
    still(True); time.sleep(.5); check('the last tab pressed is open', there('Salah', 3) or there('Dhikr', 3))
def large():
    global LOOK
    still(True); LOOK = 'large-text'; shell('settings put system font_scale 1.6'); time.sleep(1); start(f'data=rich&go={DHIKR}', 12); shot('dhikr'); start('data=rich&go=%2Ftoday', 11); shot('today')
    shell('settings put system font_scale 1.0; wm size 720x1280; wm density 320'); time.sleep(3); LOOK = 'small-large-text'; start(f'data=rich&go={DHIKR}', 12); shot('360-dhikr'); tap('Count to 1,000', 3, .6); shot('360-1000')
    shell('wm size reset; wm density reset'); LOOK = 'light'; time.sleep(2)
for f in (dhikr, marks, speed, films, fast, large): section(f)
still(True)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
