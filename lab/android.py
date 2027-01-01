"""Routines beside the main one on an emulator, pressed as a person would."""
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

def words(): return ' | '.join(t for t, *_ in nodes())
def press(at, wait=.9): shell(f'input tap {at[0]} {at[1]}'); time.sleep(wait)
def top(): [shell('input swipe 540 700 540 2100 150') for _ in range(5)]; time.sleep(1)
def pages(name, k=4):
    top(); shot(name + '-0')
    for i in range(1, k): shell('input swipe 540 1800 540 600 700'); time.sleep(1.1); shot(f'{name}-{i}')
def reach(what, most=10, low=2060):
    """Scrolls until it stands clear of the bar at the foot."""
    for _ in range(most):
        at = find(what, 1)
        if at and at[2][1] > 180 and at[2][3] < low: return at
        shell('input swipe 540 1500 540 950 500'); time.sleep(.8)
    return None
def go(where, q='data=rich&at=15:50', wait=11, offer=False): start(f'{q}&go={where}', wait, offer)
TODAY, PLAN = '%2Ftoday', '%2Fplan%3Fsection%3Droutine'
def to(what, wait=1.5, most=10):
    at = reach(what, most)
    if at: press(at, wait)
    else: check(f'press "{what}"', False, words()[:400]); shot('not-there')
    return bool(at)

def today():
    go(TODAY); find('Your day', 12); pages('today', 5); top(); reach('Tahajjud'); shot('with-the-prayers'); t = words(); check('Tahajjud stands by its name among the worship', 'Tahajjud' in t, t[:300])
    to('Routine ', 1); reach('Night cream'); shot('routine-tab'); t = words(); check('Skin care stands by its name in the routine', 'Skin care' in t and 'Night cream' in t, t[:600])
    to('Sunscreen: Not yet'); shot('ticked'); t = words(); check('ticked in place', '1 of 2 done' in t, t[:500])
    to('Skin care, ', 1); shot('folded'); check('its name folds it', not there('Night cream', 1)); to('Skin care, ', 1); check('and opens it', there('Night cream', 3))
def plan():
    go(PLAN); pages('plan', 4); top(); check('Main routine is named', bool(reach('Main routine'))); check('Other routines too', bool(reach('Other routines'))); reach('Skin care'); shot('others')
    to('Make another routine', 2); shot('make'); tap('Make it'); shot('make-no-name'); check('it asks for a name', there('Give it a name', 3), words()[:300])
    tap('Evening walk') ; shell('input text Evening%swalk'); time.sleep(1); shell('input keyevent BACK'); time.sleep(1); shot('make-named'); tap('Make it', wait=3); shot('made'); t = words(); check('made, and on with no last day', 'Evening walk' in t and 'Turn it off' in t, t[:400])
    tap('Add something', wait=2); shot('add')
def dates():
    go(PLAN); to('Skin care', 2); pages('its-page', 2); top(); to('Until you turn it off', 2); shot('dates'); tap('40 days'); shot('forty'); tap('Save its days', wait=2); shot('dated'); t = words(); check('a last day given', 'On until' in t and 'Until you turn it off' not in t, t[:300])
    tap('Turn it off', wait=2); shot('off'); t = words(); check('off, and what is in it kept', 'Turn it on' in t and 'Sunscreen' in t, t[:300]); tap('Turn it on', wait=2); check('on again', there('Turn it off', 3))
    to('Sunscreen', 2); shot('thing'); at = None
    for _ in range(6):
        at = find('Which routine', 1)
        if at: break
        shell('input swipe 540 1600 540 1100 500'); time.sleep(.8)
    check('which routine it is in can be changed there', bool(at), words()[:400]); shot('which'); tap('Tahajjud', wait=1); shot('in-two'); tap('Save', wait=2); shot('in-two-saved'); check('and says what else it is in', there('Also in Tahajjud', 4), words()[:400])
def before():
    go(TODAY, 'data=before&at=15:50', offer=True); shot('back-note'); check('someone whose Travel took its place hears that the main one is back', there('Your main routine is back', 8), words()[:400]); pages('back', 4); go(PLAN, 'data=before&at=15:50'); pages('back-plan', 3)
def others():
    global LOOK
    go(TODAY, 'data=long&at=15:50'); pages('full', 6); to('Routine ', 1); pages('full-tab', 5); go(TODAY, 'data=rich&at=15:50'); find('More ways to use the bar') and (tap('More ways to use the bar'), tap('Yesterday', wait=2), pages('yesterday', 5))
    shell('settings put system font_scale 1.6'); time.sleep(1); LOOK = 'large-text'; go(TODAY); pages('today', 7); go(PLAN); pages('plan', 4); shell('settings put system font_scale 1.0'); LOOK = 'light'
    shell('cmd uimode night yes'); LOOK = 'dark'; time.sleep(1); go(TODAY, 'data=rich&at=20:50'); pages('evening', 5); go(PLAN); pages('plan', 3); shell('cmd uimode night no'); LOOK = 'light'
still(True)
for f in (today, plan, dates, before, others): section(f)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
