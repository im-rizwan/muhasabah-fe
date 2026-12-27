"""The trial app on an emulator: the prayer that is in, a day's limit, and the ordinary pause."""
import os, re, struct, subprocess, sys, time, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.pausetrial'; CH = 'com.android.chrome'; YT = 'com.google.android.youtube'
PLAIN = os.environ.get('KIND') == 'plain'
out = Path('shots'); out.mkdir(exist_ok=True); n = 0; results = []
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def shot(name, mode='light'):
    global n; n += 1; (out / f'{mode}-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p')); print('shot', name, flush=True)
def nodes():
    shell('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
    try: root = ET.fromstring(xml)
    except ET.ParseError: return []
    r = []
    for x in root.iter('node'):
        b = list(map(int, re.findall(r'\d+', x.get('bounds', '[0,0][0,0]'))))
        if len(b) == 4 and b[2] > b[0] and b[3] > b[1]:
            for k in ('content-desc', 'text'):
                if x.get(k): r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2))
    return r
def texts(): return [t for t, *_ in nodes()]
def still():
    """What the page says once its circle rests: while it moves, nothing can be read."""
    for _ in range(6):
        t = texts()
        if t: return t
        time.sleep(3)
    return []
def find(words, tries=5):
    for _ in range(tries):
        all_ = nodes()
        for same in (lambda t: t.lower() == words.lower(), lambda t: t.lower().startswith(words.lower())):
            for t, x, y in all_:
                if same(t): return x, y
        time.sleep(.6)
def tap(words, tries=5, scroll=0):
    at = find(words, tries)
    while (not at or at[1] > 2250) and scroll:
        shell('input swipe 540 1700 540 900 300'); time.sleep(.8); scroll -= 1; at = find(words, 1)
    print('tap', words, at, flush=True)
    if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(1.2)
    return bool(at)
def check(what, ok, extra=''):
    results.append(('PASS' if ok else 'FAIL') + ' ' + what + (f' ({extra})' if extra else '')); print('==', results[-1], flush=True); (out / 'results.txt').write_text('\n'.join(results) + '\n')
def front():
    m = re.search(r'(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:] ?ActivityRecord\{\S+ \S+ ([\w.]+)/([\w.$]+)', shell('dumpsys activity activities')); return m.groups() if m else ('', '')
def paused(): return front()[1].endswith('PauseActivity')
def wait_pause(secs=7):
    end = time.time() + secs
    while time.time() < end:
        if paused(): return True
        time.sleep(.2)
    return False
def launch(a): shell(f'monkey -p {a} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1')
def home(): shell('input keyevent HOME'); time.sleep(1.5)
def top(): shell('am force-stop ' + APP); launch(APP); time.sleep(7)
def ops(name, mode): shell(f'appops set {APP} {name} {mode}')
adb('root'); time.sleep(3); adb('wait-for-device')
shell('settings put system screen_off_timeout 1800000; settings put secure immersive_mode_confirmations confirmed')
adb('push', 'apk/app-release.apk', '/data/local/tmp/a.apk', t=200); said = shell('pm install --package-source 4 /data/local/tmp/a.apk', t=200); print(said)
if 'Success' not in said: print(adb('install', '-r', 'apk/app-release.apk', t=200))
logs = subprocess.Popen(['adb', 'logcat', '-v', 'time'], stdout=open('/tmp/all.txt', 'wb'))
import atexit; atexit.register(logs.kill)
print('android', shell('getprop ro.build.version.release'), [a for a in (YT, CH) if shell(f'pm path {a}').strip()])
for a in (YT, CH): shell(f'pm grant {a} android.permission.POST_NOTIFICATIONS')
launch(CH); time.sleep(6)
for w in ('Use without an account', 'Accept & continue', 'No thanks', 'Got it'): tap(w, 1)
time.sleep(25); home()
shell('setprop persist.sys.timezone Asia/Kolkata; settings put global auto_time 0; settings put global auto_time_zone 0'); shell('cmd time_zone_detector set_auto_detection_enabled false; am broadcast -a android.intent.action.TIMEZONE_CHANGED')
def clock(at): shell(f"su 0 date -s '{at}' || date -s '{at}'"); time.sleep(1); print('clock', shell('date').strip())

launch(APP); time.sleep(12); t = texts(); print(t); shot('first')
check('opens, and says it is apart from Muhasabah', any('no account' in x for x in t))
ops('GET_USAGE_STATS', 'allow'); ops('SYSTEM_ALERT_WINDOW', 'allow')
for p in ('ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'): shell(f'pm grant {APP} android.permission.{p}')
shell('settings put secure location_mode 3; cmd location set-location-enabled true')
top()
for _ in range(3): adb('emu', 'geo', 'fix', '73.86', '18.52'); time.sleep(1)
if tap('Add your place'):
    time.sleep(1); shot('place')
    for _ in range(3):
        for _ in range(3): adb('emu', 'geo', 'fix', '73.86', '18.52'); time.sleep(.5)
        tap('Use my current location'); time.sleep(3)
        if tap('Turn on', 2): pass
        for _ in range(4): adb('emu', 'geo', 'fix', '73.86', '18.52'); time.sleep(2)
        if find('Calculation method', 1) or find('Asr', 1): break
    if not find('Calculation method', 1) and not find('Asr', 1):
        shot('no-fix')
        for label, value in (('Or your city', 'Pune'), ('Country', 'India')):
            at = find(label, 2)
            if at: shell(f'input tap {at[0]} {at[1] + 120}'); time.sleep(1); shell(f'input text {value}'); time.sleep(.5); shell('input keyevent BACK'); time.sleep(1)
        tap('Find it'); time.sleep(8)
    print(texts()); shot('place-found'); tap('Hanafi', scroll=2)
top(); t = texts(); print(t); shot('home'); shell('input swipe 540 1700 540 500 300'); time.sleep(1); shot('home-more')
times = {m[1]: m[2] for m in (re.match(r'(Fajr|Dhuhr|Asr|Maghrib|Isha), (\S+\s[AP]M)', x) for x in t) if m}; check('the five times of the place', len(times) == 5, str(times))
tap('Choose apps', scroll=5); time.sleep(3); shot('choose')
if not tap('Chrome', 2): tap('Chrome', scroll=6)
top(); shell('input swipe 540 1700 540 500 300'); tap('Pause before these apps', scroll=5); time.sleep(2); shot('on')
check('it runs', 'PauseService' in shell(f'dumpsys activity services {APP}'))
home()
if PLAIN:
    launch(CH); check('the pause comes', wait_pause()); time.sleep(1); shot('pause'); print(texts())
    print('\n'.join(results)); sys.exit(any(r.startswith('FAIL') for r in results))
real = shell("date '+%Y-%m-%d %H:%M:%S'").strip()
def pause_at(at, name):
    home(); clock(at); top(); home(); shell('logcat -c'); launch(CH); ok = wait_pause(9); time.sleep(1); t = texts(); shot(name); print(name, ok, t); return ok, t
ok, t = pause_at('2026-12-28 16:40:00', 'asr')
check('Asr is in, with its end', ok and 'Asr is in' in t and any(re.match(r'Until 6:0\d\sPM', x) for x in t), str(t[:5]))
check('Pray first is there, and so is Open', 'Pray first' in t and any(x.startswith('Open Chrome') for x in t))
time.sleep(5); shot('asr-ready'); check('Open waits the usual few seconds and no longer', 'Open Chrome' in texts())
tap('I’ve prayed'); time.sleep(1); shot('asr-prayed'); time.sleep(20); t = still(); print(t); check('after I’ve prayed, the ordinary pause', 'Is this what you want right now?' in t and 'Leave it for now' in t and 'Pray first' not in t)
tap('Leave it for now'); time.sleep(2); launch(CH); check('asked again', wait_pause()); time.sleep(1); check('and not about Asr any more', 'Asr is in' not in texts())
ok, t = pause_at('2026-12-28 18:20:00', 'maghrib'); check('then Maghrib', 'Maghrib is in' in t); tap('Pray first'); time.sleep(3); check('Pray first goes to the home screen', front()[0] not in (CH, APP), str(front()))
ok, t = pause_at('2026-12-28 22:10:00', 'isha'); check('Isha, without an end', 'Isha is in' in t and not any(x.startswith('Until') for x in t))
ok, t = pause_at('2026-12-29 02:30:00', 'late-night'); time.sleep(14); t = still(); check('deep in the night, the ordinary pause', ok and 'Leave it for now' in t, str(t[:4]))
ok, t = pause_at('2027-01-01 13:10:00', 'friday'); check('Friday', any(x.startswith('It’s Friday') for x in t))
shell('cmd uimode night yes'); ok, t = pause_at('2027-01-02 16:40:00', 'asr-dark'); shell('cmd uimode night no; settings put system font_scale 1.6'); time.sleep(1)
ok, t = pause_at('2027-01-03 16:40:00', 'asr-large'); shell('settings put system font_scale 1.0')

# A day's limit: 15 minutes, which last three in this build
home(); clock(real); clock(shell("date '+%Y-%m-%d'").strip() + ' 10:30:00'); top(); shell('input swipe 540 1700 540 500 300'); time.sleep(1)
tap('Chrome, Pause', scroll=4); time.sleep(1); shot('app-sheet'); tap('15 min a day', scroll=2); time.sleep(2); shot('limited'); check('the limit is on the list', any('15 min a day' in x for x in texts()))
home(); launch(CH); ok = wait_pause(); t = texts(); print(t)
if 'opens again tomorrow' not in ' '.join(t):
    time.sleep(6); tap('Open Chrome'); began = time.time(); said = False
    while time.time() - began < 260:
        w = shell('dumpsys window windows | grep -E "Window #.* pause}"')
        if w and not said: said = True; shot('word-before'); print('the word came after', round(time.time() - began))
        if paused(): break
        time.sleep(.7)
    check('a word before the limit', said); check('the limit comes while they are in it', paused(), f'{time.time() - began:.0f} s after opening')
time.sleep(1); t = texts(); print(t); shot('limit-middle'); check('and says so', any('you chose for today' in x for x in t))
check('two minutes to finish', tap('Two minutes to finish')); time.sleep(2); check('it goes on', front()[0] == CH, str(front()))
check('and closes again', wait_pause(60)); time.sleep(1); t = texts(); shot('limit-again'); check('finishing comes once a day', not any('Two minutes' in x for x in t))
tap('Leave it until tomorrow'); time.sleep(3); check('leaving goes home', front()[0] not in (CH, APP), str(front()))
launch(CH); check('closed at the next opening', wait_pause()); time.sleep(1); check('by the limit', any('opens again tomorrow' in x for x in texts())); shot('limit')
# In the app: more time waits a minute
top(); shell('input swipe 540 1700 540 500 300'); time.sleep(1); tap('Chrome, Pause', scroll=4); time.sleep(1); tap('1 h a day', scroll=2); time.sleep(2); shot('slowly'); check('more time waits a minute', bool(find('More time than you chose'))); tap('Keep my limit')
# After a restart
home(); day = shell("date '+%Y-%m-%d'").strip(); adb('reboot'); time.sleep(25); adb('wait-for-device', t=200)
for _ in range(60):
    if shell('getprop sys.boot_completed').strip() == '1': break
    time.sleep(3)
time.sleep(30); adb('root'); time.sleep(3); adb('wait-for-device'); shell('wm dismiss-keyguard; input keyevent MENU'); clock(day + ' 11:30:00'); home(); time.sleep(2)
launch(CH); check('a restart gives no time back', wait_pause(12) and any('opens again tomorrow' in x for x in texts()), str(texts()[:4])); shot('limit-after-restart')
if tap('I need it today'):
    time.sleep(5); t = texts(); shot('lifting'); check('lifting it takes a while', any(x.startswith('You can open it in') for x in t), str([x for x in t if 'open' in x.lower()])); time.sleep(60); shot('lifted')
    tap('Open Chrome for today'); time.sleep(12); check('then it is open for today', front()[0] == CH, str(front()))
import datetime
clock(str(datetime.date.fromisoformat(shell("date '+%Y-%m-%d'").strip()) + datetime.timedelta(days=1)) + ' 09:00:00'); home(); time.sleep(3); launch(CH); ok = wait_pause(); t = texts(); check('the next day begins anew', ok and not any('opens again tomorrow' in x for x in t), str(t[:4]))
crash = shell(f'logcat -d -b crash | grep -A12 {APP}'); check('no crash', not crash.strip(), crash[:300])
froze = subprocess.run(['grep', '-aE', 'ANR in', '/tmp/all.txt'], capture_output=True, text=True).stdout; check('never frozen', APP not in froze, froze[:300])
print('\n'.join(results)); raise SystemExit(any(r.startswith('FAIL') for r in results))
