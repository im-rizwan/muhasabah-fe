"""Real reminders on an emulator: turned on in the app, shown by the phone's clock, answered with the app closed."""
import html, json, re, subprocess, time, datetime as dt, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'
out = Path('shots'); out.mkdir(exist_ok=True)
n = 0
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def shot(name):
    global n; n += 1
    (out / f'light-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p')); print('shot', name, flush=True)
def nodes():
    shell('uiautomator dump /sdcard/u.xml'); xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
    try: root = ET.fromstring(xml)
    except ET.ParseError: return []
    r = []
    for x in root.iter('node'):
        b = list(map(int, re.findall(r'\d+', x.get('bounds', '[0,0][0,0]'))))
        if b[2] > b[0] and b[3] > b[1]:
            for k in ('content-desc', 'text'):
                if x.get(k): r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, b[3]))
    return r
def find(words, tries=8):
    for _ in range(tries):
        all_ = nodes()
        for same in (lambda t: t.lower() == words.lower(), lambda t: t.lower().startswith(words.lower())):
            for t, x, y, _b in all_:
                if same(t): return x, y
        time.sleep(.7)
def tap(words, tries=8):
    at = find(words, tries)
    print('tap', words, at, flush=True)
    if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(1)
    return bool(at)
def texts(): return [t for t, *_ in nodes()]
def pref(key):
    raw = shell(f'cat /data/data/{APP}/shared_prefs/lab.copy.xml')
    m = re.search(rf'<string name="{key}">(.*?)</string>', raw, re.S)
    return json.loads(html.unescape(m.group(1))) if m else {}
def clock(d): shell(d.strftime('date %m%d%H%M%Y.%S')); print('clock', shell('date').strip(), flush=True)
def nownow(): return dt.datetime.strptime(shell('date +%Y-%m-%dT%H:%M:%S').strip(), '%Y-%m-%dT%H:%M:%S')
def items(): return {i['id']: i for i in pref('plan').get('items', [])}
def when(item): return dt.datetime.strptime(item['at'], '%Y-%m-%dT%H:%M')
def pid(): return shell(f'pidof {APP}').strip()
def shown(): return re.findall(r'tag=([^ ]+) importance', shell(f'dumpsys notification --noredact')) or re.findall(rf'{APP}\|1\|([^|]+)\|', shell('dumpsys notification'))
def lab_log(): return [l.split('[lab]')[1].strip() for l in shell('logcat -d -s ReactNativeJS:*').splitlines() if '[lab]' in l]
results = []
def check(what, ok, extra=''): results.append(('PASS' if ok else 'FAIL') + ' ' + what + (f' ({extra})' if extra else '')); print('==', results[-1], flush=True)
def close_app():
    shell('input keyevent HOME'); time.sleep(3)
    for _ in range(5):
        shell(f'am kill {APP}'); time.sleep(1.5)
        if not pid(): break
    check('app process is gone', not pid(), pid())
def posted(): return shell("dumpsys notification --noredact | grep -E 'android.title|android.text'")
def wait_for(words, secs):
    t0 = time.time()
    while time.time() - t0 < secs:
        if words in posted(): return time.time() - t0
        time.sleep(.5)
def alarm(): return 'com.muhasabah.reminders.DUE' in shell('dumpsys alarm') or 'muhasabah-reminder' in shell('dumpsys alarm')
def shade(): shell('cmd statusbar expand-notifications'); time.sleep(2)
def collapse(): shell('cmd statusbar collapse'); time.sleep(1.5)
def start(q): shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{q}' {APP}"); time.sleep(9)


adb('root'); time.sleep(4); adb('wait-for-device')
shell('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; setprop persist.sys.timezone Asia/Kolkata; settings put system screen_off_timeout 1800000')
DAY = dt.datetime(2026, 12, 14, 14, 0); clock(DAY)
def ours(): return '\n'.join('\n'.join(b.strip('\n').split('\n')[:6]) for b in re.split(r'\n(?=\s+(?:RTC|ELAPSED)\w* #)', shell('dumpsys alarm')) if re.search(r'#\d+: Alarm\{[^}]*com.muhasabah.app', b.split('\n')[1] if b.startswith('\n') else b.split('\n')[0]))
def planned():
    for _ in range(25):
        if items(): return items()
        time.sleep(1)
    return {}
def swipe():
    W, H = map(int, re.findall(r'(\d+)x(\d+)', shell('wm size'))[-1]); shell(f'input swipe {W//2} {int(H*.75)} {W//2} {int(H*.4)} 500'); time.sleep(2)

start('data=rich'); shot('today-offer'); tap('Turn on reminders'); time.sleep(2); tap('Allow'); time.sleep(3)
plan = planned(); check('every prayer but Fajr is called', {k.split('/')[1] for k in plan if k.endswith('/begins')} == {'ZUHR', 'ASR', 'MAGHRIB', 'ISHA'})
shell(f'am force-stop {APP}'); start('data=rich&go=%2Fsettings%2Freminders'); shot('settings'); swipe(); shot('settings-2')
check('a phone that holds reminders is told of', find('Have them come to the minute', 3) is not None)
if not find('Fajr begins', 3): swipe()
tap('Fajr begins')
time.sleep(3); check('Fajr can be chosen', any(k.endswith('/FAJR/begins') for k in items())); shot('settings-fajr')
shell('logcat -c'); close_app()

print('ALARMS before\n', ours())
asr = plan['2026-12-14/ASR/begins']; clock(when(asr) - dt.timedelta(seconds=15))
took = wait_for('time for Asr', 660); check('Asr is called by itself, app closed', took is not None, f'{took and round(took) - 15} s after its time'); shade(); shot('asr-begins'); print(posted())
collapse(); question = plan['2026-12-14/ASR']; clock(when(question) - dt.timedelta(seconds=5))
took = wait_for('Have you prayed Asr', 660); check('the question comes after it', took is not None, str(took)); time.sleep(1)
check('and takes its place', 'time for Asr' not in posted(), posted()[:300])

# Let come to the minute
check('the phone has the page for it', 'Error' not in shell(f'am start -W -a android.settings.REQUEST_SCHEDULE_EXACT_ALARM -d package:{APP}')); time.sleep(3); shot('phone-page')
shell('input keyevent HOME'); shell(f'cmd appops set {APP} SCHEDULE_EXACT_ALARM allow'); time.sleep(4)
exact = ours(); print('ALARMS allowed\n', exact); check('the next one is set to the minute', 'window=0' in exact, ' '.join(re.findall(r'window=\S+', exact)))
close_app(); mag = plan['2026-12-14/MAGHRIB/begins']; clock(when(mag) - dt.timedelta(seconds=40))
shell('dumpsys battery unplug; input keyevent SLEEP'); time.sleep(1); print(shell('dumpsys deviceidle force-idle'))
took = wait_for('time for Maghrib', 180); check('Maghrib is called on a phone fast asleep', took is not None, f'{took and round(took) - 40} s or so after its time')
shell('dumpsys deviceidle unforce; dumpsys battery reset; input keyevent WAKEUP; wm dismiss-keyguard'); time.sleep(2)

# Answered on the call itself: its question never comes
shell('logcat -c'); shade(); shot('maghrib-begins')
if not find('Prayed', 2): tap('Expand', 2)
tap('Prayed'); time.sleep(25); print('\n'.join(lab_log()))
check('the call logs the prayer, app closed', len([l for l in lab_log() if l.startswith('POST /tracking/prayers/daily') and 'MAGHRIB' in l]) == 1); collapse()
clock(when(plan['2026-12-14/MAGHRIB']) - dt.timedelta(seconds=5)); time.sleep(30); check('and no question follows', 'prayed Maghrib' not in posted())

# Taken back: the ordinary way again
shell(f'cmd appops set {APP} SCHEDULE_EXACT_ALARM deny'); time.sleep(3); start('data=rich'); time.sleep(4); check('without it reminders go on', alarm() and 'window=0' not in ours(), ' '.join(re.findall(r'window=\S+', ours()))); close_app()

# A question held until its prayer's time is over isn't shown; Fajr in the night
isha = plan['2026-12-14/ISHA/begins']; clock(when(isha) + dt.timedelta(seconds=2)); time.sleep(6); check('Isha is called', 'time for Isha' in posted())
fajr = next(i for k, i in sorted(items().items()) if k.endswith('/FAJR/begins') and i['at'] > '2026-12-15'); clock(when(fajr) - dt.timedelta(seconds=10))
took = wait_for('time for Fajr', 660); check('Fajr is called in quiet hours, chosen', took is not None, fajr['at']); shade(); shot('fajr-begins'); collapse()
zuhr = items()['2026-12-15/ZUHR']; asr = items()['2026-12-15/ASR/begins']; shell(f'am kill {APP}'); clock(when(asr) + dt.timedelta(minutes=2)); time.sleep(20); got = posted()
check('Dhuhr isn’t asked about two minutes into Asr', 'prayed Dhuhr' not in got and 'time for Asr' in got, got[:300])
Path('shots/results.txt').write_text('\n'.join(results)); print('\n'.join(results))
