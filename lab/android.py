"""Quick, Find and the shortcuts on an emulator, pressed as a person would."""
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
def refs(): return [(m.group(1), b) for t, _x, _y, b in nodes() if (m := re.match(r'(.+, verse \d+)(, bookmarked)?$', t))]
def section(f):
    try: f()
    except Exception as e: check(f.__name__, False, repr(e)[:300]); shot('broken-' + f.__name__)

adb('root'); time.sleep(3); adb('wait-for-device')
shell('settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; settings put system screen_off_timeout 1800000; settings put secure show_ime_with_hard_keyboard 0')
shell('logcat -c')

def words(): return ' | '.join(t for t, *_ in nodes())[:400]
def quick():
    start('data=rich&go=%2Ftoday', 14); shot('today')
    check('four tabs and Quick', all(there(w, 3) for w in ('Today', 'Plan', 'Worship', 'Rhythm', 'Quick')) and not there('Growth', 1))
    tap('Quick'); shot('quick'); check('the tools are there', there('Qibla') and there('Prayer times', 2) and there('Find anything', 2), words())
    tap('More'); shot('quick-more'); back(); time.sleep(1); check('Back closes it', there('Salah today') or there('Today'))
    tap('Quick'); tap('Qibla', wait=2.5); shot('qibla'); check('two presses to the Qibla', there('281°', 5), words()); tap('Close', wait=1.5)
    tap('Quick'); tap('Growth', wait=2.5); shot('growth'); check('Growth opens over the tabs', there('Back', 3) or there('Study', 3), words()); back()
    for tab in ('Plan', 'Worship', 'Rhythm'): tap(tab, wait=2); shot(tab.lower()); check(f'Quick stays on {tab}', there('Quick', 3))
    tap('Quick'); tap('Dhikr', wait=2.5); shot('dhikr-from-quick'); back()
def find_():
    start('data=rich&go=%2Ftoday', 12); tap('Quick'); tap('Find anything', wait=2); shot('find')
    shell("input text 'kaaba'"); time.sleep(1.5); shot('find-kaaba'); check('kaaba finds the Qibla', there('Qibla'), words()); tap('Qibla', wait=2.5); check('and opens it', there('281°', 4), words()); shot('found')
    for word, name in (('tasbih', 'Dhikr'), ('period', 'Excused'), ('sleep', 'Sleep'), ('qurna', 'Quran')):
        start('data=rich&go=%2Ffind', 10); shell(f"input text '{word}'"); time.sleep(1.5); shot('find-' + word); check(f'{word} finds {name}', there(name, 3), words())
def without_account():
    start('account=signedOut', 11); shot('sign-in'); check('both are on Sign in', there('Qibla') and there('Quran'), words())
    tap('Qibla', wait=2.5); shot('open-qibla'); check('the Qibla opens', there('Which way depends') or there('Use my location'), words()); tap('Close', wait=1.5); check('Close is Sign in again', there('Password', 4))
    tap('Quran', wait=2.5); shot('open-quran'); tap('18, Al-Kahf', wait=3) if there('18, Al-Kahf', 1) else tap('1, Al-Fatihah', wait=3)
    shot('open-reader'); check('it reads', bool(refs()), words()); r = refs()
    if r: tap('More for verse ' + r[0][0].split()[-1]); shot('open-verse'); check('no bookmark and no note', there('Copy') and not there('Bookmark', 1) and not there('note', 1), words()); back()
    back(); time.sleep(1); shot('open-left'); check('nothing is asked on the way out', not there('You read', 1))
    adb('shell', 'cmd connectivity airplane-mode enable'); start('account=signedOut&data=offline', 11); tap('Qibla', wait=2); shot('no-internet-qibla'); tap('Close'); tap('Quran', wait=2); tap('1, Al-Fatihah', wait=3); shot('no-internet-reader'); check('and without internet', bool(refs()), words()); adb('shell', 'cmd connectivity airplane-mode disable')
def press_icon(place, q=''): shell(f"am start -W -a android.intent.action.VIEW -n {APP}/.MainActivity -d 'muhasabah://open/{place}{q}'"); time.sleep(4)
def icon():
    said = shell(f'dumpsys shortcut {APP}'); ids = re.findall(r'id=(\w+)', said); check('Android knows four shortcuts', all(p in said for p in ('open/qibla', 'open/reading', 'open/dhikr', 'open/prayer')), str(ids)[:200]); Path('shots/shortcuts.txt').write_text(said)
    for place, sign in (('qibla', '281°'), ('reading', 'verse'), ('dhikr', 'Dhikr'), ('prayer', 'Salah today')):
        shell(f'am force-stop {APP}'); time.sleep(1); press_icon(place); time.sleep(7); shot('cold-' + place); check(f'{place}, from closed', there(sign, 5), words())
    start('data=rich&go=%2Frhythm', 12)
    for place, sign in (('dhikr', 'Dhikr'), ('reading', 'verse'), ('prayer', 'Salah today'), ('qibla', '281°')):
        shell('input keyevent HOME'); time.sleep(1); press_icon(place); shot('warm-' + place); check(f'{place}, while it is open', there(sign, 5), words())
    shell(f'am force-stop {APP}'); time.sleep(1); press_icon('qibla', '?account=signedOut'); time.sleep(6); shot('cold-qibla-signed-out'); check('the Qibla with nobody signed in', there('Use my location', 4), words())
    shell(f'am force-stop {APP}'); time.sleep(1); press_icon('reading', '?account=signedOut'); time.sleep(6); shot('cold-reading-signed-out'); check('reading leads to Sign in', there('Password', 4), words())
    shell('input keyevent HOME'); time.sleep(1); shell('input swipe 540 2000 540 600 200'); time.sleep(2); at = find('Muhasabah', 4)
    if at: shell(f'input swipe {at[0]} {at[1]} {at[0]} {at[1]} 1200'); time.sleep(2)
    shot('long-press'); check('the launcher shows them', there('Count dhikr', 3), words()); back(); shell('input keyevent HOME')
def looks():
    global LOOK
    SCREENS = (('today', '%2Ftoday'), ('find', '%2Ffind'), ('growth', '%2Fgrowth'))
    def all_():
        for name, go in SCREENS: start('data=rich&go=' + go, 11); shot(name)
        start('data=rich&go=%2Ftoday', 11); tap('Quick'); shot('quick'); shell('input swipe 540 1900 540 900 300'); time.sleep(1); shot('quick-end'); start('account=signedOut', 10); shot('sign-in')
    LOOK = 'dark'; shell('cmd uimode night yes'); time.sleep(1); all_()
    LOOK = 'large-text'; shell('cmd uimode night no; settings put system font_scale 2.0'); time.sleep(1); all_()
    LOOK = 'narrow'; shell('settings put system font_scale 1.0; wm density 540'); time.sleep(3); all_(); shell('wm density reset'); LOOK = 'light'

for f in (quick, find_, without_account, icon, looks): section(f)
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
