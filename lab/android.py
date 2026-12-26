"""The Quran reader and the Qibla on an emulator, pressed as a person would."""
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

def doors():
    start('data=rich&go=%2Fworship%3Fsection%3Dquran', 14); shot('worship-quran')
    check('the doors are there', there('Start reading') and there('Bookmarks'))
    tap('Start reading', wait=3); shot('fatihah')
    check('Al-Fatihah opens at its first verse', any(r[0] == 'Al-Fatihah, verse 1' for r in refs()), str([r[0] for r in refs()]))
    check('the credit is there', there('English translation'))
def read_on():
    for _ in range(3): up()
    shot('scrolled'); seen = [r[0] for r in refs()]
    check('scrolling goes on into later verses', bool(seen) and seen[0] != 'Al-Fatihah, verse 1', str(seen))
    for _ in range(12): shell('input swipe 540 1800 540 400 90'); time.sleep(.15)
    shot('mid-fling'); time.sleep(1.5); shot('after-flings'); far = [r[0] for r in refs()]
    check('long flings end on verses, not on nothing', bool(far), str(far))
def verse_sheet():
    start('data=rich&go=%2Fquran%2Fread%2367%3A13.1', 12); shot('mulk-13')
    r = refs(); check('opens at 67:13 exactly', bool(r) and r[0][0] == 'Al-Mulk, verse 13' and r[0][1][1] < 700, str(r[:2]))
    # What someone looks at stays while verses are added above it
    down(1200); r2 = refs(); shot('pulled-down'); check('verses above can be reached', any(int(x[0].split()[-1]) < 13 for x in r2 if 'Mulk' in x[0]), str([x[0] for x in r2]))
    for _ in range(10): down(200)
    shot('far-above'); a = refs(); time.sleep(3); b = refs(); check('nothing moves by itself afterwards', a == b, f'{a[:2]} {b[:2]}')
    names = [x[0] for x in b]; check('ten pulls up are ten screens, no jump to another surah', bool(names) and ('Mulk' in names[0] or 'Tahrim' in names[0] or 'Talaq' in names[0]), str(names))
def sheets():
    start('data=rich&go=%2Fquran%2Fread%2367%3A13.1', 12)
    tap('More for verse 13'); shot('verse-sheet'); tap('Bookmark', wait=.6); shot('bookmarked')
    check('the verse says that it is bookmarked', there('Al-Mulk, verse 13, bookmarked'))
    time.sleep(4); tap('More for verse 13'); tap('Write a private note', wait=2.5); shot('note-sheet')
    tap('Your note'); at = [x for x in nodes() if x[0].startswith('What it says')]
    if at: shell(f'input tap {at[0][1]} {at[0][2]}'); time.sleep(1.5)
    shell("input text 'He%sknows%swhat%sI%shide.'"); time.sleep(1.5); shot('note-with-keyboard')
    check('Save note is above the keyboard', there('Save note')); tap('Save note', wait=1.5); shot('note-saved')
    tap('How it looks', wait=1.5); shot('looks')
    for _ in range(2): tap('Arabic size, one larger', 2, .5)
    shot('looks-larger'); tap('Show the translation', wait=.8); shot('looks-arabic-alone'); back(); time.sleep(1.5); shot('arabic-alone')
    check('the reader is still at Al-Mulk', there('Al-Mulk'))
    for _ in range(4): down(250)
    shot('arabic-alone-up'); check('four pulls up are a few pages', any(w in ' '.join(t for t, *_ in nodes()) for w in ('Page 562', 'Page 561', 'Page 560', 'Page 559', 'Page 558')), ' | '.join(t[:40] for t, *_ in nodes())[:200])
    for _ in range(4): up(250)
    check('and four back are where it was', there('Page 563') or there('Page 562') or there('Page 564'))
    shot('arabic-alone-on'); tap('How it looks'); tap('Show the translation'); back(); time.sleep(1.5); shot('translated-again')
def long_note():
    start('data=rich&go=%2Fquran%2Fread%232%3A282.1', 12); tap('More for verse 282'); tap('Write a private note', wait=2.5); shot('long-verse-note')
    at = [x for x in nodes() if x[0].startswith('What it says')]
    if at: shell(f'input tap {at[0][1]} {at[0][2]}'); time.sleep(1.5)
    shell("input text 'Write%sit%sdown.'"); time.sleep(1.5); shot('long-verse-note-keyboard'); check('the longest verse: what is typed and Save note are on show', there('Write it down', 3) and there('Save note', 3))
def leaving():
    start('data=rich&go=%2Fworship%3Fsection%3Dquran', 12); tap('Carry on reading' if there('Carry on reading', 2) else 'Start reading', wait=3)
    time.sleep(7); up(700); time.sleep(7); up(700); time.sleep(5); back(); shot('read-sheet')
    check('Back asks what was read', there('You read')); check('and says the pages', there('on page') or there('verses,'))
    tap('Log it', wait=3); shot('logged'); check('it is back where it began, with the place', there('Carry on reading') or there('Where you stopped'))
    tap('Bookmarks', wait=2); shot('bookmarks')
def exact():
    for typed, name in (('2:255', 'Al-Baqarah, verse 255'), ('2:255', 'Al-Baqarah, verse 255'), ('2:255', 'Al-Baqarah, verse 255'), ('5:3', 'Al-Maidah, verse 3'), ('24:35', 'An-Nur, verse 35'), ('18:10', 'Al-Kahf, verse 10'), ('36:1', 'Ya-Sin, verse 1'), ('110:1', 'An-Nasr, verse 1'), ('114:1', 'An-Nas, verse 1'), ('114:6', 'An-Nas, verse 6'), ('67:13', 'Al-Mulk, verse 13')):
        start('data=rich&go=%2Fquran%2Fchoose', 9); f = find('A surah'); shell(f'input tap {f[0]} {f[1]}'); time.sleep(.6); shell(f"input text '{typed}'"); time.sleep(1); shell('input keyevent ENTER'); time.sleep(4)
        r = refs(); shot('opened-' + typed.replace(':', '-')); check(f'{typed} opens at the top', bool(r) and r[0][0] == name and r[0][1][1] < 1000, str(r[:2]))
        if typed == '67:13':
            # A slow pull: what is under the finger goes with it, by as much as the finger moved
            for _ in range(8):
                a = dict((k, b[1]) for k, b in refs()); shell('input swipe 540 900 540 1400 900'); time.sleep(1.5); b = dict((k, v[1]) for k, v in refs())
                both = [b[k] - a[k] for k in a if k in b]; check('a slow pull moves the verses by as much', bool(both) and all(300 < d < 620 for d in both), str(both))
def choosing():
    start('data=rich&go=%2Fquran%2Fchoose', 12); shot('choose'); tap('Juz', wait=1); shot('choose-juz')
    f = find('A surah'); shell(f'input tap {f[0]} {f[1]}'); time.sleep(.6); shell("input text 'mulk'"); time.sleep(1.5); shot('typed-mulk')
    start('data=rich&go=%2Fquran%2Fsearch', 11); f = find('Words'); shell(f'input tap {f[0]} {f[1]}'); time.sleep(.8); shell("input text 'mercy'"); time.sleep(2.5); shot('search-words'); check('words are searched', there('144 verses'))
def qibla():
    shell(f'pm revoke {APP} android.permission.ACCESS_FINE_LOCATION; pm revoke {APP} android.permission.ACCESS_COARSE_LOCATION')
    start('data=rich&go=%2Fqibla', 12); shot('qibla-saved-city'); print(*(t for t, *_ in nodes()), sep=' | ')
    check('the compass module answers', not there('has no compass', 2))
    check('Pune’s direction is said', there('281°', 3) or there('°, ', 2), ' | '.join(t for t, *_ in nodes())[:300])
    # The earth's own field at Pune, flat on a table, the phone's top to the north and then to the east (microtesla)
    for name, field in (('north', '0:38:-20'), ('east', '-38:0:-20'), ('west', '38:0:-20'), ('magnet', '0:300:-200')):
        adb('emu', 'sensor', 'set', 'acceleration', '0:0:9.81'); print(adb('emu', 'sensor', 'set', 'magnetic-field', field).decode()); time.sleep(4)
        shot('qibla-field-' + name); print(name, *(t for t, *_ in nodes()), sep=' | ', flush=True)
    if tap('Use my location', 2, 2): shot('qibla-asks'); tap('While using the app', 4, 3); shot('qibla-meanwhile')
    for _ in range(4): adb('emu', 'geo', 'fix', '80.27', '13.08'); time.sleep(3)
    shot('qibla-from-here'); check('the phone’s own place is used', there('From where you are', 3), ' | '.join(t for t, *_ in nodes())[:200])
def dark_and_large():
    global LOOK
    LOOK = 'dark'; shell('cmd uimode night yes'); time.sleep(1)
    for name, go in (('reader', '%2Fquran%2Fread%2367%3A13.1'), ('doors', '%2Fworship%3Fsection%3Dquran'), ('choose', '%2Fquran%2Fchoose'), ('qibla', '%2Fqibla')): start('data=rich&go=' + go, 11); shot(name)
    LOOK = 'large-text'; shell('cmd uimode night no; settings put system font_scale 2.0'); time.sleep(1)
    for name, go in (('reader', '%2Fquran%2Fread%2367%3A13.1'), ('doors', '%2Fworship%3Fsection%3Dquran'), ('choose', '%2Fquran%2Fchoose'), ('qibla', '%2Fqibla'), ('today', '%2Ftoday')): start('data=rich&go=' + go, 11); shot(name)
    start('data=rich&go=%2Fquran%2Fread%2367%3A13.1', 11); tap('More for verse 13'); shot('verse-sheet'); tap('Write a private note', wait=2); shot('note'); tap('Close', 3, 2); tap('How it looks', 3); shot('looks')
    shell('settings put system font_scale 1.0'); LOOK = 'light'
def memory():
    start('data=rich&go=%2Fquran%2Fread%232%3A1.1', 12); print(shell(f'dumpsys meminfo {APP} | grep -E "TOTAL PSS|Native Heap|Graphics"'))
    for _ in range(40): shell('input swipe 540 1800 540 300 80'); time.sleep(.1)
    time.sleep(2); shot('after-forty-flings'); m = shell(f'dumpsys meminfo {APP} | grep "TOTAL PSS"'); print(m, shell(f'dumpsys gfxinfo {APP} | grep -E "Total frames|Janky|percentile"')); check('the app is still running', bool(shell(f'pidof {APP}').strip()), m.strip())

def cold_starts():
    # A first start of a fresh install, over and over
    died = 0
    for i in range(12):
        shell(f'am force-stop {APP}; pm clear {APP}'); time.sleep(1); shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Fworship%3Fsection%3Dquran' {APP}"); time.sleep(7)
        if not shell(f'pidof {APP}').strip(): died += 1; print('died at start', i, flush=True)
    check('twelve first starts, all alive', died == 0, f'{died} died')

for f in (doors, read_on, exact, verse_sheet, sheets, long_note, leaving, choosing, qibla, dark_and_large, memory, cold_starts): section(f)
(out / 'crash.txt').write_text(shell('logcat -d -b crash')[-60000:]); (out / 'exits.txt').write_text(shell(f'dumpsys activity exit-info {APP}')[-20000:])
crash = [l for l in shell('logcat -d -b crash').splitlines() if APP in l]; check('nothing crashed', not crash, ' '.join(crash)[:300])
js = [l for l in shell('logcat -d -s ReactNativeJS:E').splitlines() if 'ReactNativeJS' in l]; check('no errors from the app’s code', not js, ' '.join(js)[:600])
Path('shots/results.txt').write_text('\n'.join(results) + '\n'); raise SystemExit(any(r.startswith('FAIL') for r in results))
