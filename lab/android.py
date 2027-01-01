"""Water that is nudged for, answered with the app closed, and all of it on a second and a third phone. Pressed as a person would."""
import re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'; out = Path('shots'); out.mkdir(exist_ok=True); said = []; n = 0; look = 'light'
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
sh = lambda c: adb('shell', c).decode(errors='replace').replace('\r', '')
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'results.txt').write_text('\n'.join(said))
def shot(name):
    global n; n += 1; (out / f'{look}-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
def nodes():
    for _ in range(4):
        sh('uiautomator dump /sdcard/u.xml')
        try: root = ET.fromstring(adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')); break
        except ET.ParseError: time.sleep(.5)
    else: return []
    r = []
    for x in root.iter('node'):
        b = list(map(int, re.findall(r'\d+', x.get('bounds', '[0,0][0,0]'))))
        for k in ('content-desc', 'text'):
            if x.get(k) and b[2] > b[0] and b[3] > b[1]: r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, x.get('class'), b))
    return r
def has(words, tries=8):
    for _ in range(tries):
        if any(words in t for t, *_ in nodes()): return True
        time.sleep(.6)
    return False
def check(what, ok): say('PASS' if ok else 'FAIL', what, '' if ok else ' | '.join(t for t, *_ in nodes())[:400]); ok or shot('failed'); return ok
def tap(words, last=False, kind='', wait=1.5):
    for i in range(9):
        f = [(x, y) for t, x, y, c, b in nodes() if (t == words or t.startswith(words)) and kind in c and y < 2330]
        if f: x, y = f[-1 if last else 0]; sh(f'input tap {x} {y}'); time.sleep(wait); return True
        if i in (3, 5): sh('input swipe 540 1700 540 900 300')
        time.sleep(.6)
    return check(f'press {words}', False)
def keys(text): sh(f'input text {text}'); time.sleep(.6)
def hide():
    if 'mInputShown=true' in sh('dumpsys input_method | grep mInputShown'): sh('input keyevent 4'); time.sleep(.8)
import urllib.request, json
def server(what): return json.loads(urllib.request.urlopen(f'http://localhost:3611/{what}', timeout=9).read())
def lab(what, wait=60):
    adb('logcat', '-c'); sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?lab={what}' {APP}"); log = []
    for _ in range(wait):
        log = [l.split('[lab]', 1)[1].replace("'", '').strip(' ,') for l in sh('logcat -d -s ReactNativeJS:*').splitlines() if '[lab]' in l]
        if any(l.startswith(('DONE', 'FAILED')) for l in log): break
        time.sleep(1)
    check(f'lab {what}', any(l.startswith('DONE') for l in log)); say('   ', *log); time.sleep(3)
def restart(): sh(f'am force-stop {APP}'); time.sleep(3); sh(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1'); time.sleep(8)
adb('root'); time.sleep(4); adb('wait-for-device'); adb('reverse', 'tcp:3611', 'tcp:3611')
sh('settings put global animator_duration_scale 0; settings put global transition_animation_scale 0; settings put global window_animation_scale 0; settings put secure show_ime_with_hard_keyboard 1')
sh('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; setprop persist.sys.timezone Asia/Kolkata; settings put system screen_off_timeout 1800000')
import html, datetime as dt
def clock(d): sh(d.strftime('date %m%d%H%M%Y.%S')); time.sleep(1)
def kept(key):
    m = re.search(rf'<string name="{key}">(.*?)</string>', sh(f'cat /data/data/{APP}/shared_prefs/lab.copy.xml'), re.S)
    return json.loads(html.unescape(m.group(1))) if m else {}
def nudges(day=None):
    for _ in range(20):
        r = [i for i in kept('plan').get('items', []) if any(a['id'].startswith('add:') for a in i.get('actions', [])) and i['away'][0] == 0 and (not day or i['at'].startswith(day))]
        if r: return r
        time.sleep(1)
    return []
def new_phone(): sh(f'pm clear {APP}; pm revoke {APP} android.permission.POST_NOTIFICATIONS; pm clear-permission-flags {APP} android.permission.POST_NOTIFICATIONS user-set user-fixed'); time.sleep(1)
def allow(): time.sleep(1.5); shot('asks'); check('the phone asks its own question once', tap('Allow', kind='Button')); time.sleep(3)
def swipe(): sh('input swipe 540 1700 540 900 400'); time.sleep(1)
def down_to(words):
    for _ in range(9):
        if any(t.startswith(words) and y < 2150 for t, x, y, c, b in nodes()): return True
        swipe()
    return check(f'find {words}', False)
def posted(): return sh("dumpsys notification --noredact | grep -E 'android.title|android.text'")
def shade(on=True): sh('cmd statusbar ' + ('expand-notifications' if on else 'collapse')); time.sleep(2)
def words(i): return f"{i['at'][11:]} {i['title']}: {i['body']} {[a['title'] for a in i['actions']]}"
TODAY = dt.datetime.strptime(sh('date +%Y-%m-%d').strip(), '%Y-%m-%d'); D = TODAY.strftime('%Y-%m-%d'); T = (TODAY + dt.timedelta(days=1)).strftime('%Y-%m-%d')
clock(TODAY.replace(hour=8, minute=40))

server('reset'); new_phone(); lab('in', 120); check('Today', has('Fajr')); shot('today')
lab('add'); tap('Add something else'); tap('Drink water'); shot('water')
for _ in range(4): tap('A count, one glass fewer', wait=.6)
tap('glasses', kind='EditText'); sh('input keyevent 123' + ' 67' * 9); keys('liters'); hide(); shot('liters')
check('4 liters can be counted in glasses', has('Count it as 16 glasses')); tap('Count it as 16 glasses'); time.sleep(1); shot('glasses')
down_to('Turn them on'); shot('reminder'); check('through the day is suggested', has('Through the day') and has('Times a day'))
tap('Turn them on'); allow(); shot('reminder-on'); tap('Done'); time.sleep(1); shot('start'); tap('Start with this'); time.sleep(4); lab('today'); shot('today-water')
first = nudges(D); say('   ', *[words(i) + ';' for i in first]); check('nudges for the rest of today', 2 <= len(first) <= 4)
full = nudges(T); say('   ', *[words(i) + ';' for i in full]); check('and four for tomorrow', len(full) == 4)
(out / 'plan.json').write_text(json.dumps(kept('plan'), indent=1, ensure_ascii=False))
lab('reminders'); shot('settings'); down_to('Drink water'); shot('settings-habits'); check('Settings says how', has('Through the day, 4 times'))
tap('Drink water'); time.sleep(1); shot('habit-sheet'); tap('Through the day', wait=.5); tap('Times a day, one time more'); tap('Save'); time.sleep(2); check('five times now', has('Through the day, 5 times')); full = nudges(T); check('and planned at once', len(full) == 5, )
lab('send')

# The next one, with the app closed
now = sh('date +%Y-%m-%dT%H:%M').strip(); it = next(i for i in nudges(D) if i['at'] > now); at = dt.datetime.strptime(it['at'], '%Y-%m-%dT%H:%M'); sh('input keyevent HOME'); time.sleep(2)
for _ in range(5):
    sh(f'am kill {APP}'); time.sleep(1.5)
    if not sh(f'pidof {APP}').strip(): break
check('the app is closed', not sh(f'pidof {APP}').strip()); clock(at - dt.timedelta(seconds=5)); t0 = time.time()
while time.time() - t0 < 660 and 'Drink water' not in posted(): time.sleep(1)
check('the nudge came by itself', 'Drink water' in posted()); say(f'    {round(time.time() - t0) - 5} s after its time', posted()[:300]); shot('nudge'); shade(); 
if not has('+1 glass', 2): tap('Expand')
shot('nudge-open'); tap('+1 glass'); time.sleep(1); shot('nudge-logged'); say('   ', posted()[:300]); time.sleep(15); shade(False)
check('no screen of the app opened', APP not in sh('dumpsys activity activities | grep -i topResumed'))
restart(); check('one glass of sixteen is there', has('1 of 16')); shot('today-one'); lab('send')

# A second phone
new_phone(); lab('join', 120); check('the glass is on the second phone', has('1 of 16')); shot('second'); check('says they came along', has('Your reminders came along')); tap('Everything you set on'); allow(); shot('second-on')
again = nudges(T); same = [(i['at'], i['title']) for i in again] == [(i['at'], i['title']) for i in full]; check('the same nudges as on the first', same); say('   ', *[words(i) + ';' for i in again])
lab('reminders'); shot('second-settings'); check('says which other phone reminds', has('They also come on')); down_to('The same on all my phones'); shot('second-phones'); lab('send')

# A third, which has them alone
new_phone(); lab('join', 120); check('they came along here too', has('Your reminders came along')); shot('third'); tap('Only on this phone'); allow(); check('planned here', len(nudges(T)) == 5); lab('reminders'); shot('third-settings'); check('and the others stopped', not has('They also come on', 2)); lab('send')
look = 'dark'; sh('cmd uimode night yes'); time.sleep(2); lab('reminders'); shot('settings'); down_to('Drink water'); shot('habits'); tap('Drink water'); time.sleep(1); shot('sheet')
look = 'large-text'; sh('cmd uimode night no; settings put system font_scale 1.6; wm density 480'); restart(); lab('reminders'); shot('settings'); swipe(); down_to('Drink water'); shot('habits'); tap('Drink water'); time.sleep(1); shot('sheet'); swipe(); shot('sheet-more')
say(f"{sum(l.startswith('PASS') for l in said)} passed, {sum(l.startswith('FAIL') for l in said)} failed")
