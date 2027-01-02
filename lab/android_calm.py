"""Today below the bar on an emulator, pressed as a person would."""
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


import json
def words(): return ' | '.join(t for t, *_ in nodes())
def open_(q='data=rich&at=15:50', wait=11): start(f'{q}&{TODAY}', wait); return find('Your day', 8)
def reach(what, most=9):
    """Scrolls until it stands clear of the bar at the foot."""
    for _ in range(most):
        at = find(what, 1)
        if at and at[2][3] < 2060: return at
        shell('input swipe 540 1500 540 900 500'); time.sleep(.9)
    return None
def top(): [shell('input swipe 540 700 540 2100 150') for _ in range(5)]; time.sleep(1)
def pages(name, k=4):
    top(); shot(name + '-0')
    for i in range(1, k): shell('input swipe 540 1800 540 500 700'); time.sleep(1.2); shot(f'{name}-{i}')
def small(names, least=44):
    """What can be pressed and is under 44 points high or wide, from the phone's own tree."""
    xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore'); r = []
    for x in ET.fromstring(xml).iter('node'):
        if x.get('clickable') != 'true': continue
        b = list(map(int, re.findall(r'-?\d+', x.get('bounds')))); w, h = (b[2] - b[0]) / 2.625, (b[3] - b[1]) / 2.625
        if b[1] > 250 and b[3] < 2050 and (h < least or w < least): r.append(f"{x.get('content-desc') or x.get('text') or '?'} {w:.0f}x{h:.0f}")
    names.extend(r)
def look():
    still(True); open_(); shot('top'); pages('day', 4)
    s = []; top()
    for _ in range(5): nodes(); small(s); shell('input swipe 540 1500 540 700 500'); time.sleep(1)
    print('SMALL', sorted(set(s)))
def task():
    open_(); check('Task stands beside the name', there('Task, add one')); tap('Task, add one', wait=2); shot('task-sheet')
    tap('Groceries', wait=1.5); shell('input text Buy%sdates'); time.sleep(1.5); shot('task-typed')
    tap('Add task', wait=2); shot('task-added')
    at = reach('Buy dates'); check('the new task is under Tasks', at is not None, words()[:300]); shot('task-there')
def tabs():
    open_(); at = reach('Routine '); check('the tabs are reached', bool(at)); tap('Routine ', wait=1); reach('Add to your routine'); shot('routine'); t = words(); check('Routine shows its things', 'Add to your routine' in t, t[:300])
    m = find('Show ', 2); m and (press(m, 1.2), shot('routine-all'), check('and all of them with one press', there('Show less', 3)))
    top(); reach('Goals'); tap('Goals', wait=1); reach('Hold an intention'); shot('goals'); check('Goals has the intentions', there('Hold an intention'))
    tap('Hold an intention', wait=2); shot('hold'); check('holding one opens over Today', there('Close', 3)); back()
def ibadah():
    open_(); at = reach('Beyond the five'); check('Beyond the five stands under the prayers', bool(at)); shot('beyond')
    y = find('Before I sleep: ', 3); r = [x for x in nodes() if x[0].startswith('Before I sleep')]; print(r[:3])
    y and press(y, 1.6); t = words(); shot('beyond-ticked'); check('ticked in place', 'Before I sleep: Done' in t, t[:400])
    b = find('Read on', 2) or reach('Read on'); b and press(b, 4); shot('reader'); check('Read on opens the Quran', 'Al-Kahf' in words(), words()[:200]); back()
def other_day():
    still(False); open_(); tap('More ways to use the bar'); tap('Yesterday', wait=2); shot('yesterday'); t = words(); check('the page is yesterday’s', 'Back to today' in t and 'yesterday' in t and 'Task, add one' not in t, t[:400]); pages('yesterday', 3)
    t = words(); check('nothing of today on it', 'Screen time' not in t and 'Goals' not in t and 'today' not in t.replace('Back to today', ''), t[:500])
    top(); y = reach('Istighfar'); shot('yesterday-rows'); top(); reach('Back to today'); tap('Back to today', wait=1.6); check('and back', there('Task, add one'), words()[:200])
    tap('More ways to use the bar'); tap('Yesterday', wait=2); shell('input keyevent HOME'); time.sleep(3); shell(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1'); time.sleep(3); check('after a glance it is still yesterday', there('Back to today', 3))
    shell('input keyevent HOME'); time.sleep(66); shell(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1'); time.sleep(4); check('after a minute away it is today', there('Task, add one', 4), words()[:200]); shot('again')
def screen_time():
    still(True); shell(f'appops set {APP} GET_USAGE_STATS ignore'); open_(); at = reach('Take a look'); shot('screen-invite'); check('before it is allowed: what it can do, and no figure', 'How long are you on your phone' in words(), words()[:300])
    shell(f'appops set {APP} GET_USAGE_STATS allow'); shell('am start -a android.settings.SETTINGS'); time.sleep(20); open_(); reach('Let an app ask you first') or reach('so far today'); shot('screen-used'); check('allowed: how long so far', 'so far today' in words(), words()[:400])
    tap('Screen time on Today'); shot('screen-ways'); tap('Take it off Today', wait=.3); tap('Undo', wait=1.6); check('taken off, and back with Undo', reach('so far today') is not None); tap('Screen time on Today'); tap('Take it off Today', wait=1.6); shot('screen-off'); check('taken off', not there('so far today', 1))
    r = reach('Log something'); shot('foot'); check('the last row stands clear of the bar', bool(r)); r and press(r, 1.6); shot('log'); check('Log something opens', there('Giving', 3)); back()
def others():
    global LOOK
    open_('data=fresh&at=10:50'); pages('new', 3); open_('data=long&at=15:50'); pages('full', 4)
    shell('settings put system font_scale 1.6'); time.sleep(1); LOOK = 'large-text'; open_(); pages('day', 6); tap('More ways to use the bar') if (top() or True) else 0; tap('Yesterday', wait=2); pages('yesterday', 5); shell('settings put system font_scale 1.0'); LOOK = 'light'
    shell('cmd uimode night yes'); LOOK = 'dark'; time.sleep(1); open_('data=rich&at=20:50'); pages('evening', 4); shell('cmd uimode night no'); LOOK = 'light'
for f in (look, task, tabs, ibadah, other_day, screen_time, others): section(f)
still(True)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
