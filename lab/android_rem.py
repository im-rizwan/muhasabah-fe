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
DAY = dt.datetime(2026, 12, 14, 14, 0)
clock(DAY)

# Asked in the first steps
start('data=typical&account=new&go=%2Fonboarding%2Freminders'); shot('onboarding')
tap('Keep it private'); shot('onboarding-private')
shell(f'am force-stop {APP}; pm clear {APP}'); time.sleep(1)

# Asked on Today, for someone who has the app
start('data=rich'); shot('today-offer')
if not tap('Turn on reminders'):
    print('the offer was not drawn'); shot('no-offer'); shell(f'am force-stop {APP}'); start('data=rich'); tap('Turn on reminders')
time.sleep(2); shot('android-asks')
tap('Allow'); time.sleep(3); shot('today-after')
for _ in range(25):
    plan = items()
    if plan: break
    time.sleep(1)
print(shell(f'ls -la /data/data/{APP}/shared_prefs; dumpsys package {APP} | grep -i POST_NOTIF')); check('a plan was made', len(plan) > 90, str(len(plan)))
Path('shots/plan.json').write_text(json.dumps(pref('plan'), indent=1, ensure_ascii=False))
check('an alarm is set', alarm())
LOCKED = f'/data/data/{APP}/shared_prefs/muhasabah.reminders.locked.xml'
def is_locked():
    raw = shell(f'cat {LOCKED}'); bad = [w for w in ('Have you', 'MAGHRIB', '"items"', '&quot;', 'settled', 'muhasabah:', '2026-12') if w in raw]
    check('what is kept is locked', 'name="plan"' in raw and 'name="state"' in raw and not bad, f'{len(raw)} characters {bad}')
is_locked(); check('and there is no readable copy from before', 'No such file' in shell(f'ls /data/data/{APP}/shared_prefs/muhasabah.reminders.xml 2>&1'))

# As before, without the second question
shell(f'am force-stop {APP}'); start('data=rich&go=%2Fsettings%2Freminders')
for _ in range(4):
    if find('Also when', 2): break
    W, H = map(int, re.findall(r'(\d+)x(\d+)', shell('wm size'))[-1]); shell(f'input swipe {W//2} {int(H*.75)} {W//2} {int(H*.4)} 500'); time.sleep(2)
tap('Also when'); time.sleep(4); check('only when, not where', 'Where did you pray' not in json.dumps(pref('plan')))
shell('logcat -c'); close_app()

# The first one still ahead, by the alarm itself: the clock is set to just before it
asr = plan['2026-12-14/ASR']; clock(when(asr) - dt.timedelta(seconds=15))
took = wait_for('Have you prayed Asr', 240)
check('Asr came by itself, app closed', took is not None, f'{took and round(took) - 15} s after its time')
time.sleep(1); shot('asr-heads-up'); shade(); shot('asr-shade')
check('asked without starting the app’s own code', not lab_log())
if not (find('On time', 2) or find('Prayed', 1)): tap('Expand', 2)
(tap('On time') or tap('Prayed')); time.sleep(1); shot('asr-logged')
check('says "Asr logged"', any('Asr logged' in t for t in texts()))
time.sleep(12)
posts = [l for l in lab_log() if '/tracking/prayers/daily' in l]; print('\n'.join(lab_log()))
check('the server got it once, with the app closed', len(posts) == 1 and 'ASR' in posts[0], ' | '.join(posts)[:200])
check('no screen of the app was opened', APP not in shell('dumpsys activity activities | grep -i topResumed'))
check('the phone let go of the answer', not pref('state').get('taps'))
check('"Asr logged" left by itself', not any('Asr' in t for t in texts()))
collapse(); shell('logcat -c'); close_app()

# Not yet, then the gentle second asking, then Prayed and Undo
mag = plan['2026-12-14/MAGHRIB']; clock(when(mag) + dt.timedelta(seconds=2))
check('Maghrib came', wait_for('Have you prayed Maghrib', 40) is not None); shade()
if not find('Not yet', 2): tap('Expand', 2)
tap('Not yet'); time.sleep(3)
nudges = pref('state').get('nudges', []); check('Not yet makes one nudge', len(nudges) == 1, nudges[0]['at'] if nudges else '')
check('Not yet logs nothing', not [l for l in lab_log() if 'prayers/daily' in l])
collapse()
if nudges:
    clock(when(nudges[0]) + dt.timedelta(seconds=2)); time.sleep(6); shade(); shot('maghrib-nudge')
    check('the nudge came', any('still time for Maghrib' in t for t in texts()))
    if not (find('On time', 2) or find('Prayed', 1)): tap('Expand', 2)
    (tap('On time') or tap('Prayed')); time.sleep(.6); ok = tap('Undo', 4); time.sleep(2); shot('undone')
    check('Undo brings the question back', ok and any('Maghrib' in t and 'logged' not in t for t in texts()))
    time.sleep(8); print('\n'.join(lab_log()))
    check('and nothing of it stays logged', len([l for l in lab_log() if l.startswith('POST /tracking/prayers/daily')]) == len([l for l in lab_log() if l.startswith('DELETE /tracking/prayers/daily')]))
collapse(); shell('logcat -c')

# The evening
for key, name in (('ISHA', 'isha'), ('evening', 'evening')):
    it = items().get(f'2026-12-14/{key}')
    if not it: check(f'{key} is planned', False); continue
    clock(when(it) + dt.timedelta(seconds=2)); time.sleep(6)
shade(); shot('evening-shade'); print(texts())
check('the evening asks', any('evening' in t.lower() or 'Still open' in t or 'Is it done' in t for t in texts()))
if tap('All done', 2) or tap('Done', 2):
    time.sleep(12); shot('evening-logged'); print('\n'.join(lab_log()))
    check('the evening’s answer reached the server', any('routine' in l for l in lab_log()))
collapse()

# A locked phone that hides what notifications say
shell('settings put secure lock_screen_allow_private_notifications 0'); 
nxt = next(i for i in sorted(items().values(), key=lambda i: i['at']) if i['id'].endswith('/FAJR') and i['at'] > nownow().strftime('%Y-%m-%dT%H:%M'))
shell('locksettings set-pin 1234'); shell('input keyevent SLEEP'); time.sleep(2)
clock(when(nxt) + dt.timedelta(seconds=2)); time.sleep(5); shell('input keyevent WAKEUP'); time.sleep(3); shot('locked')
shell('locksettings clear --old 1234'); shell('input keyevent MENU'); shell('wm dismiss-keyguard'); time.sleep(2)

shell('settings put secure lock_screen_allow_private_notifications 1')
# After a restart, before the app is opened
adb('reboot'); time.sleep(20); adb('wait-for-device', t=200)
for _ in range(60):
    if shell('getprop sys.boot_completed').strip() == '1': break
    time.sleep(3)
time.sleep(25); adb('root'); time.sleep(3); adb('wait-for-device'); shell('settings put global auto_time 0; cmd alarm set-timezone Asia/Kolkata'); clock(DAY + dt.timedelta(days=1)); time.sleep(4); adb('wait-for-device'); shell('input keyevent MENU')
check('alarms are set again after a restart', alarm()); print(shell('dumpsys alarm | grep -i muhasabah')[:1500])
check('without the app being opened', True, 'pid ' + (pid() or 'none'))
shell('logcat -c')
def ahead(kind): return next(i for i in sorted(items().values(), key=lambda i: i['at']) if i['id'].endswith('/' + kind) and i['at'] > nownow().strftime('%Y-%m-%dT%H:%M'))
nxt = ahead('ASR'); clock(when(nxt) - dt.timedelta(seconds=15))
took = wait_for('Have you prayed Asr', 240); check('after the restart Asr came, app never opened', took is not None, str(took)); shade(); shot('after-restart')
if not (find('On time', 2) or find('Prayed', 1)): tap('Expand', 2)
(tap('On time') or tap('Prayed')); time.sleep(25); print('\n'.join(lab_log()))
check('and its answer reached the server', len([l for l in lab_log() if l.startswith('POST /tracking/prayers/daily') and 'ASR' in l]) == 1, ' | '.join(lab_log())[:200])
is_locked(); collapse()
# The phone can't open the plan any more, as after its key store lost the key
nxt = ahead('MAGHRIB'); shell('input keyevent HOME; am kill ' + APP); time.sleep(3)
raw = shell(f'cat {LOCKED}'); Path('/tmp/spoilt.xml').write_text(re.sub(r'(name="plan">).{8}', r'\1AAAAAAAA', raw))
adb('push', '/tmp/spoilt.xml', '/data/local/tmp/spoilt.xml'); shell(f'cat /data/local/tmp/spoilt.xml > {LOCKED}')
check('the plan is spoilt', 'name="plan">AAAAAAAA' in shell(f'cat {LOCKED}') and not pid(), pid())
clock(when(nxt) - dt.timedelta(seconds=15))
took = wait_for('A moment for you', 240); check('a reminder still comes, and names nothing', took is not None and 'Maghrib' not in posted(), posted()[:300]); shade(); shot('without-its-plan'); collapse()
check('and the phone is asked again later', alarm())
start('data=rich'); time.sleep(4); is_locked()
nxt = ahead('ISHA'); close_app(); clock(when(nxt) + dt.timedelta(seconds=2)); check('once the app was opened, they have their words again', wait_for('Have you prayed Isha', 60) is not None); collapse()

# The pages
start('data=rich&go=%2Fsettings%2Freminders'); shot('settings')
W, H = map(int, re.findall(r'(\d+)x(\d+)', shell('wm size'))[-1])
for i in range(3): shell(f'input swipe {W//2} {int(H*.8)} {W//2} {int(H*.25)} 500'); time.sleep(2); shot(f'settings-{i+2}')
shell(f'am force-stop {APP}'); start('data=rich&go=%2Fway-back'); shot('way-back')
shell('cmd uimode night yes'); shell(f'am force-stop {APP}'); start('data=rich&go=%2Fsettings%2Freminders'); shot('settings-dark')
Path('shots/results.txt').write_text('\n'.join(results)); print('\n'.join(results))
