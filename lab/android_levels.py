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


def of(id): return items().get(id)
def press(label, tries=3):
    if not find(label, tries): tap('Expand', 3)
    return tap(label, tries)
def settings(): shell(f'am force-stop {APP}'); start('data=rich&go=%2Fsettings%2Freminders')
def day(d): return [i for i in items().values() if i['at'].startswith(d) and i['away'][0] == 0]
def due(id, words, before=5, secs=660):
    it = of(id)
    if not it: check(f'{id} is planned', False); return None
    shade(); tap('Clear all', 2); collapse()
    clock(when(it) - dt.timedelta(seconds=before)); took = wait_for(words, secs); check(f'{id.split("/", 1)[1]} came', took is not None, words); time.sleep(1); shade(); return it
def turn_on():
    if tap('Turn on reminders'): return
    shot('no-offer'); shell(f'am force-stop {APP}'); start('data=rich'); tap('Turn on reminders')
def sent(*words): return [l for l in lab_log() if all(w in l for w in words)]

start('data=rich'); shot('today-offer'); turn_on(); time.sleep(2); tap('Allow'); time.sleep(3)
plan = planned(); check('starts on Steady', len(day('2026-12-15')) == 10, str(len(day('2026-12-15'))))
settings(); shot('settings'); tap('Always with you'); time.sleep(3); shot('settings-always')
for i in range(3): swipe(); shot(f'settings-{i + 2}')
n15 = day('2026-12-15'); check('the most brings its number', 20 <= len(n15) <= 36, str(len(n15))); print('SIZE', len(json.dumps(pref('plan'))), len(items()))
Path('shots/plan.json').write_text(json.dumps(pref('plan'), indent=1, ensure_ascii=False))
shell('logcat -c'); close_app()

# When, then where, in the same place
due('2026-12-14/ASR', 'Have you prayed Asr'); shot('asr-asks')
press('On time'); time.sleep(1.5); shot('asr-where'); got = posted()
check('the second question takes its place', 'Where did you pray' in got and 'Have you prayed Asr' not in got, got[:300])
press('Masjid'); time.sleep(1.5); shot('asr-logged'); got = posted(); check('says where, and what could come next', 'Asr logged, at the masjid' in got and 'Next, if you like' in got, got[:300])
time.sleep(25); print('\n'.join(lab_log()))
check('the prayer reached the server once, on time', len(sent('POST /tracking/prayers/daily', 'ASR', 'PRAYED_ON_TIME')) == 1)
check('and then its place, app closed', len(sent('PUT /tracking/prayers/daily', 'prayerLocationId')) == 1 and APP not in shell('dumpsys activity activities | grep -i topResumed'), ' | '.join(sent('PUT')))
check('the phone let go of both answers', not pref('state').get('taps')); collapse(); shell('logcat -c')

# One line in the list for a prayer, and Undo after the place takes back the prayer
due('2026-12-14/MAGHRIB/begins', 'time for Maghrib'); collapse(); due('2026-12-14/MAGHRIB', 'Have you prayed Maghrib')
check('the question took the place of its beginning', 'time for Maghrib' not in posted()); press('Prayed later'); time.sleep(1.2); press('Home', 4); time.sleep(.5); ok = tap('Undo', 5); time.sleep(2); shot('undone')
check('Undo brings the question back', ok and 'Have you prayed Maghrib' in posted(), posted()[:300]); time.sleep(20); print('\n'.join(lab_log()))
check('and nothing stays logged', len(sent('POST /tracking/prayers/daily', 'MAGHRIB')) == len(sent('DELETE /tracking/prayers/daily'))); collapse(); shell('logcat -c')

# Good night, and fewer tomorrow
clock(when(of('2026-12-14/night')) - dt.timedelta(minutes=8)); time.sleep(10); due('2026-12-14/night', 'Good night'); shot('good-night'); press('Fewer tomorrow'); time.sleep(20)
check('Fewer brings the next level down, app closed', not any(k.endswith('/before') for k in items()) and any(k.endswith('/now') for k in items()), str(len(day('2026-12-16')))); collapse()

# In an hour
now = next((i for i in sorted(items().values(), key=lambda i: i['at']) if i['id'].endswith('/now') and i['at'].startswith('2026-12-15')), None)
if now:
    due(now['id'], now['title']); shot('habit-now'); press('In an hour'); time.sleep(20); nudges = pref('state').get('nudges', [])
    check('In an hour is an hour', bool(nudges) and 3300 < (when(nudges[0]) - when(now)).total_seconds() < 3900, nudges[0]['at'] if nudges else 'none'); collapse()
else: check('something of the routine comes in the day', False)

# One question for the whole day, one by one
settings(); tap('One or two'); time.sleep(3); shot('settings-one'); check('two a day', len(day('2026-12-16')) == 2, str(len(day('2026-12-16')))); shell('logcat -c'); close_app()
due('2026-12-15/whole', 'Did you pray'); shot('whole'); press('One by one'); time.sleep(1.5); seen = []
for i in range(6):
    m = re.search(r'Did you pray (\w+) today', posted())
    if not m: break
    seen.append(m.group(1)); shot(f'one-{i + 1}'); press('Not yet' if i == 1 else 'On time'); time.sleep(1.5)
check('asks about each prayer in turn', seen == ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'], ' '.join(seen)); got = posted(); shot('then-the-routine')
check('and then about the routine', 'Your evening' in got, got[:300]); time.sleep(20); print('\n'.join(lab_log()))
check('four are logged, and the one not yet isn’t', len(sent('POST /tracking/prayers/daily')) == 4 and not sent('POST /tracking/prayers/daily', 'ZUHR'), str(len(sent('POST /tracking/prayers/daily'))))
Path('shots/results.txt').write_text('\n'.join(results)); print('\n'.join(results))
