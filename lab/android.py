"""The time ahead on an emulator, pressed as a person would."""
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
def start(q, wait=9): shell(f'am force-stop {APP}'); shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{q}' {APP}"); time.sleep(wait)
def section(f):
    try: f()
    except Exception as e: check(f.__name__, False, repr(e)[:300]); shot('broken-' + f.__name__)
AHEAD = '%2Frhythm%2Fahead'
def page(born, wait=11, go=AHEAD): start(f'data=rich&born={born}&go={go}', wait)
def names(): return [t for t, *_ in nodes()]
def life(): return next((t for t in names() if 'days lived' in t and 'Each box' in t), '')
def years(): return sorted({(b[1], t) for t, _x, _y, b in nodes() if t.startswith('Lunar year') and 'of your life' in t})
def window():
    ys = [b for t, _x, _y, b in nodes() if t.startswith('Lunar year') and 'of your life' in t]
    return min(b[1] for b in ys), max(b[3] for b in ys)

adb('root'); time.sleep(3); adb('wait-for-device')
shell('settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; settings put system screen_off_timeout 1800000'); shell('logcat -c')

def sizes(tag=''):
    H = int(re.search(r'x(\d+)', shell('wm size').splitlines()[-1]).group(1))
    for zoom, box in (('Years', 'year'), ('Weeks', 'week'), ('Months', 'month')):
        tap(zoom, 4, .9); shot(tag + zoom.lower()); w = life(); check(f'{tag}{zoom}: said in one sentence', f'Each box is one {box}.' in w, w)
        at = find('days lived', 2); print(tag, zoom, 'the boxes', at and at[2], 'screen', H, flush=True)
def months():
    global LOOK
    for LOOK, night in (('dark', 'yes'), ('light', 'no')):
        shell(f'cmd uimode night {night}'); time.sleep(1); page('1996-03-14', 13); shot('opens')
        check('opens on months', 'one month' in life(), life()); check('the title', there('If you lived 63 years', 2)); sizes()
        tap('Days', 4, 1.5); shot('days'); y = years(); check('days opens at this year', any('today, and' in t for _, t in y), str(y))
        check('the title stays', there('If you lived 63 years', 2)); check('Lived and Ahead stay', there('Lived', 2) and there('Ahead', 2))
def scrolling():
    page('1996-03-14'); tap('Days', 4, 1.5); a, b = window(); mid = (max(a, 900) + min(b, 1700)) // 2
    shell(f'input swipe 540 {mid - 250} 540 {mid + 250} 500'); time.sleep(1.2); shot('days-up'); y = years(); check('a pull down shows the years before', y[0][1].split(' of')[0] < 'Lunar year 32', str(y)); check('the page itself stayed', there('If you lived 63 years', 2))
    for _ in range(3): shell(f'input swipe 540 {mid - 250} 540 {mid + 250} 80')
    time.sleep(2.5); shot('days-far-up'); print(years())
    tap('Go to today', 3, 1.5); y = years(); shot('back-to-today'); check('Go to today comes back', any('today, and' in t for _, t in y), str(y))
    shell(f'input swipe 540 {mid + 250} 540 {mid - 250} 500'); time.sleep(1.2); shot('days-down'); y = years(); check('a pull up shows the years after', any('days ahead' in t for _, t in y), str(y))
    for _ in range(14): shell(f'input swipe 540 {mid + 280} 540 {mid - 280} 60')
    time.sleep(2.5); shot('days-end'); y = years(); check('flings reach the last year', any('year 63 ' in t for _, t in y) or there('Why 63?', 1), str(y))
    page('1996-03-14'); shell('input swipe 540 1900 540 500 400'); time.sleep(1); shot('page-below'); check('Why 63 can be read', there('Why 63?', 2)); up(); shot('page-below-2'); up(); shot('page-end'); check('the way to hide it is there', there('Hide this and remove', 2))
def ages():
    for name, born in (('young', '2010-03-14'), ('near', '1966-03-14'), ('past', '1956-03-14'), ('long-past', '1936-03-14')):
        page(born); shot(name); print(name, life())
        if name in ('near', 'past'): tap('Years', 3, .9); shot(name + '-years'); tap('Days', 3, 1.4); shot(name + '-days'); y = years(); check(f'{name}: days opens at today', any('today, and' in t for _, t in y), str(y))
def elsewhere():
    global LOOK
    page('1996-03-14', go='%2Frhythm'); shot('rhythm'); check('Rhythm leads with it', there('If you lived 63 years', 3)); page('1996-03-14', go='%2Ftoday')
    for _ in range(4):
        if there('If you lived 63 years, today', 1): break
        up()
    shot('today-line'); check('the line on Today', there('If you lived 63 years, today is one of', 2))
    page('1956-03-14', go='%2Frhythm'); shot('rhythm-past'); start('data=rich&go=%2Frhythm', 10); shot('rhythm-off'); check('the way in', there('Your life as boxes', 3)); tap('If you lived 63 years', 3, 2); shot('asks'); check('asks for the date', there('When were you born?', 3))
    start('data=fresh&account=new&go=%2Fonboarding%2Fahead', 12); shot('getting-started'); check('getting started has it', there('If you lived 63 years', 3))
    for label, v in (('Day', '14'), ('Month', '3'), ('Year', '1996')):
        f = [x for x in nodes() if x[0] == label]; f = f[-1] if f else None
        if f: shell(f'input tap {f[1]} {f[2] + (70 if f[3][3] - f[3][1] < 70 else 0)}'); time.sleep(.5); shell(f'input text {v}'); time.sleep(.4)
    shell('input keyevent ENTER'); time.sleep(2.5); shot('getting-started-boxes'); check('getting started shows the boxes', 'one month' in life(), life() or str(names())[:300])
def large_and_small():
    global LOOK
    LOOK = 'large-text'; shell('settings put system font_scale 2.0'); time.sleep(1); page('1996-03-14'); shot('opens'); up(); shot('scrolled'); down(); tap('Days', 4, 1.5); up(); shot('days'); page('1996-03-14', go='%2Frhythm'); shot('rhythm')
    LOOK = 'large-text'; shell('settings put system font_scale 1.3'); page('1996-03-14'); shot('at-1-3'); tap('Days', 4, 1.5); shot('at-1-3-days')
    shell('settings put system font_scale 1.0; wm size 720x1280; wm density 320'); time.sleep(3); LOOK = 'small-large-text'
    page('1996-03-14'); shot('small-opens'); sizes('small '); tap('Days', 4, 1.5); shot('small-days'); shell('wm size 640x1136; wm density 320'); time.sleep(2); page('1996-03-14'); shot('320-wide'); tap('Weeks', 3, 1); shot('320-weeks'); tap('Days', 3, 1); shot('320-days')
    shell('wm size reset; wm density reset'); LOOK = 'light'; time.sleep(2)
def speed():
    page('1996-03-14'); shell(f'dumpsys gfxinfo {APP} reset')
    at = {z: find(z, 3) for z in ('Years', 'Months', 'Weeks', 'Days')}
    for _ in range(4):
        for z in ('Years', 'Weeks', 'Days', 'Months'): shell(f'input tap {at[z][0]} {at[z][1]}'); time.sleep(.5)
    print(shell(f'dumpsys gfxinfo {APP} | grep -E "Total frames|Janky|percentile"')); tap('Days', 3, 1.2); a, b = window(); mid = (max(a, 900) + min(b, 1700)) // 2; shell(f'dumpsys gfxinfo {APP} reset')
    for i in range(12): d = 280 if i % 4 < 2 else -280; shell(f'input swipe 540 {mid - d} 540 {mid + d} 70'); time.sleep(.3)
    time.sleep(1); shot('after-flings'); print('flings', shell(f'dumpsys gfxinfo {APP} | grep -E "Total frames|Janky|percentile"')); page('1996-03-14', go='%2Frhythm'); shell(f'dumpsys gfxinfo {APP} reset')
    for i in range(12): d = 280 if i % 4 >= 2 else -280; shell(f'input swipe 540 {1300 - d} 540 {1300 + d} 70'); time.sleep(.3)
    time.sleep(1); print('Rhythm, to compare', shell(f'dumpsys gfxinfo {APP} | grep -E "Total frames|Janky|percentile"')); check('still running', bool(shell(f'pidof {APP}').strip()))

for f in (months, scrolling, ages, elsewhere, speed, large_and_small): section(f)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
