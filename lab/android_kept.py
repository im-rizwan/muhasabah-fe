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


out = Path('shots'); n = 60
def lines(what): return [l for l in lab_log() if what in l]
def until(words, secs=90):
    for _ in range(secs):
        found = [l for l in lab_log() if words in l]
        if found: return found[-1]
        time.sleep(1)
MARKS = [b'qzhabit', b'qzname', b'Have you prayed', b'MAGHRIB', b'KARACHI', b'"prayers"', b'Correct-horse']
def nothing_readable(when):
    """Every file the app keeps, but the lab's own copy and what holds the names of things only."""
    shell(f'rm -rf /data/local/tmp/app; cp -r /data/data/{APP} /data/local/tmp/app; rm -f /data/local/tmp/app/shared_prefs/lab.copy.xml; chmod -R 777 /data/local/tmp/app')
    subprocess.run(['rm', '-rf', '/tmp/applab']); subprocess.run(['adb', 'pull', '/data/local/tmp/app', '/tmp/applab'], capture_output=True)
    files = [f for f in Path('/tmp/applab').rglob('*') if f.is_file()]
    bad = [(str(f)[12:], m.decode()) for f in files for m in MARKS if m in f.read_bytes()]
    db = [str(f)[12:] for f in files if 'muhasabah-' in f.name and '.db' in f.name]
    check(f'nothing readable in the app’s files, {when}', bool(files) and bool(db) and not bad, f'{len(files)} files, {db} {bad[:6]}')
def ahead(kind): return next(i for i in sorted(items().values(), key=lambda i: i['at']) if i['id'].endswith('/' + kind) and i['at'] > nownow().strftime('%Y-%m-%dT%H:%M'))
def answered(kind, words, shot_name):
    """The reminder comes by the alarm with the app closed, and Prayed is kept in the locked ledger."""
    item = ahead(kind); shell('logcat -c'); clock(when(item) - dt.timedelta(seconds=15))
    took = wait_for(words, 240); check(f'{kind} came by itself, app closed', took is not None, str(took)); shade(); shot(shot_name)
    if not find('Prayed', 2): tap('Expand', 2)
    tap('Prayed'); line = until('kept POST /tracking/prayers/daily', 40)
    check(f'{kind} is kept in the locked ledger, app closed and no internet', bool(line) and ' 201 ' in line and kind in line, (line or ' | '.join(lab_log()))[:220])
    check('no screen of the app was opened', APP not in shell('dumpsys activity activities | grep -i topResumed'))
    collapse()

adb('root'); time.sleep(4); adb('wait-for-device')
shell('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; setprop persist.sys.timezone Asia/Kolkata; settings put system screen_off_timeout 1800000')
shell(f'am force-stop {APP}; pm clear {APP}; cmd uimode night no'); clock(dt.datetime(2026, 12, 14, 14, 0)); shell('logcat -c')
start('data=lock67'); said = (until('lock67', 20) or '').split('lock67 ')[-1]
check('a key store that fails for a moment loses no answer, and none comes back once it was taken', said == 'a - b abc - - abcd - -', said)
shell(f'am force-stop {APP}; pm clear {APP}'); shell('logcat -c')
start('data=kept'); check('signed in, a key made, entries locked and sent', until('READY', 60) == 'READY', ' | '.join(lab_log())[:900]); time.sleep(3)
# Opened again: signed in, with the server out of reach from here on
shell(f'am force-stop {APP}'); start('data=kept'); time.sleep(4); shot('kept-today')
shell(f'am force-stop {APP}'); start('data=kept&go=%2Fsettings%2Freminders'); time.sleep(3); shot('kept-settings')
switch = [(x, y) for t, x, y, _b in nodes() if t == 'Reminders'][-1:]; print('switch', switch)
if switch: shell(f'input tap {switch[0][0]} {switch[0][1]}'); time.sleep(3)
tap('Allow', 3); time.sleep(3)
for _ in range(25):
    if items(): break
    time.sleep(1)
check('a plan was made from the locked entries', len(items()) > 40, str(len(items()))); shot('kept-planned'); nothing_readable('after the first start')

close_app(); answered('ASR', 'Have you prayed Asr', 'kept-asr'); nothing_readable('after an answer'); close_app()

# A phone with a screen lock, restarted: nothing can be read until it's unlocked once
shell('locksettings set-pin 1234'); adb('reboot'); time.sleep(20); adb('wait-for-device', t=200)
for _ in range(60):
    if shell('getprop sys.boot_completed').strip() == '1': break
    time.sleep(3)
time.sleep(15); adb('root'); time.sleep(4); adb('wait-for-device'); shell('settings put global auto_time 0; cmd alarm set-timezone Asia/Kolkata')
locked = 'RUNNING_LOCKED' in shell('dumpsys activity users') or 'RUNNING_LOCKED' in shell('dumpsys user'); check('restarted, and not unlocked yet', locked)
crashed = shell("logcat -d -b crash | grep -c 'com.muhasabah'").strip(); check('nothing of the app fell over while the phone was shut', crashed == '0', crashed)
clock(dt.datetime(2026, 12, 15, 14, 0)); shell('input keyevent WAKEUP'); time.sleep(2); shell('input keyevent MENU'); time.sleep(2); shell('input text 1234'); shell('input keyevent ENTER'); time.sleep(12)
check('unlocked', 'RUNNING_UNLOCKED' in shell('dumpsys activity users') or 'RUNNING_UNLOCKED' in shell('dumpsys user')); shell('locksettings clear --old 1234')
check('alarms are set again, app never opened', alarm(), 'pid ' + (pid() or 'none'))
answered('ASR', 'Have you prayed Asr', 'kept-after-restart'); nothing_readable('after the restart')

# What was answered is there when the app is opened, still without the internet
shell('logcat -c'); shell(f'am force-stop {APP}; am start -W -n {APP}/.MainActivity'); time.sleep(12); shot('kept-opened')
seen = [t for t in texts() if t.startswith('Asr')]; check('opened, today shows Asr as prayed', any('Prayed' in t for t in seen), str(seen)[:200])
shell('input swipe 540 1700 540 700 400'); time.sleep(2); shot('kept-opened-2')
Path('shots/results-kept.txt').write_text('\n'.join(results)); print('\n'.join(results))
