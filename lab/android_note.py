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
def scale(v): shell(f'settings put global animator_duration_scale {v}; settings put global transition_animation_scale {v}; settings put global window_animation_scale {v}')
def where():
    """The note that stands there, and the day's first line under it: (title, top, bottom, the day's top)."""
    a = nodes(); c = next((x for x in a if x[0].startswith('Close “')), None); m = next((x for x in a if x[0] == 'More ways to use the bar'), None)
    if not c: return None
    t = c[0][7:-1]; says = [x[3] for x in a if x[0].startswith(t)]; return t, min(b[1] for b in says), max(b[3] for b in says), m[3][1] if m else None
def notes(look):
    global LOOK
    LOOK = look; scale(1); shell('logcat -c'); start('data=rich&at=15:50&day=2026-12-18&go=%2Ftoday', 12, offer=True)
    for i in range(4):
        w = None
        for _ in range(45):
            w = where()
            if w and w[3] is not None: break
            time.sleep(2)
        date = next((t for t, *_ in nodes() if re.match(r'^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d', t)), ''); shot(f'note-{i + 1}')
        if not w: return check(f'{look}: note {i + 1} comes', False, ' | '.join(t for t, *_ in nodes())[:400])
        check(f'{look}: note {i + 1} has its room', w[3] >= w[2] - 2, f'“{w[0]}” on {date}: it ends at {w[2]}, the day begins at {w[3]}')
        tap('Close “', wait=1.0); check(f'{look}: closed', where() is None)
def sure(f):
    try: f()
    except Exception as e: check('the run', False, repr(e)[:300]); shot('broken')
adb('root'); time.sleep(3); adb('wait-for-device'); shell('settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; settings put system screen_off_timeout 1800000')
def stays(look):
    """Nobody closes anything: a week passes every 75 seconds under a note that stands there."""
    global LOOK
    LOOK = look; scale(1); start('data=rich&at=15:51&day=2026-12-18&go=%2Ftoday', 12, offer=True); was = ''
    for i in range(6):
        w = None; date = was
        for _ in range(90):
            a = nodes(); date = next((t for t, *_ in a if re.match(r'^(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day \d', t)), ''); w = where()
            if w and w[3] is not None and date != was: break
            time.sleep(1)
        time.sleep(1.5); w = where() or w; was = date; shot(f'stays-{i + 1}')
        if not w: return check(f'{look}: with nothing closed, note {i + 1} comes', False, ' | '.join(t for t, *_ in nodes())[:400])
        check(f'{look}: with nothing closed, note {i + 1} has its room', w[3] is not None and w[3] >= w[2] - 2, f'“{w[0]}” on {date}: it ends at {w[2]}, the day begins at {w[3]}')
sure(lambda: stays('light')); sure(lambda: notes('light')); shell('cmd uimode night yes; settings put system font_scale 1.3'); time.sleep(2); sure(lambda: notes('dark'))
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
