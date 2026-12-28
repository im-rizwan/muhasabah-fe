"""The pause on an emulator: every switch, the pause before real apps, leaving, going on, a call, a restart, taking it back."""
import os, re, subprocess, time, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'; YT = 'com.google.android.youtube'; CH = 'com.android.chrome'
API = int(os.environ['API']); out = Path('shots'); out.mkdir(exist_ok=True)
n = 0; results = []
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def shot(name, mode='light'):
    global n; n += 1
    (out / f'{mode}-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p')); print('shot', name, flush=True)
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
def find(words, tries=6):
    for _ in range(tries):
        all_ = nodes()
        for same in (lambda t: t.lower() == words.lower(), lambda t: t.lower().startswith(words.lower())):
            for t, x, y in all_:
                if same(t): return x, y
        time.sleep(.6)
def tap(words, tries=6, scroll=0):
    at = find(words, tries)
    # The last strip belongs to the phone's own bar: a press there is a gesture too
    while (not at or at[1] > 2250) and scroll:
        shell('input swipe 540 1700 540 800 300'); time.sleep(.8); scroll -= 1; at = find(words, 1)
    print('tap', words, at, flush=True)
    if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(1.2)
    return bool(at)
def check(what, ok, extra=''):
    results.append(('PASS' if ok else 'FAIL') + ' ' + what + (f' ({extra})' if extra else '')); print('==', results[-1], flush=True)
    (out / 'results.txt').write_text('\n'.join(results) + '\n')
def front():
    m = re.search(r'(?:topResumedActivity|mResumedActivity|ResumedActivity)[:=].*?u0 ([\w.]+)/([\w.$]+)', shell('dumpsys activity activities'))
    return (m[1], m[2]) if m else ('', '')
def paused(): return front()[1].endswith('PauseActivity')
def wait_pause(secs=6):
    t0 = time.time()
    while time.time() - t0 < secs:
        if paused(): return True
        time.sleep(.2)
    return False
def launch(app): shell(f'monkey -p {app} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1')
def home(): shell('input keyevent HOME'); time.sleep(1.5)
def page(p='settings/pause'):
    shell(f"am start -a android.intent.action.VIEW -d 'muhasabah:///{p}' {APP}"); time.sleep(4)
    # From the top: the page may still stand where it was left
    for _ in range(5): shell('input swipe 540 700 540 1900 120')
    time.sleep(1)
def leave(): return tap('Leave it for now', 2) or tap('Pray first', 2)
SWITCH = 'Pause before these apps'
def service(): return 'PauseService' in shell(f'dumpsys activity services {APP}')
def ops(name, mode): shell(f'appops set {APP} {name} {mode}')

adb('root'); time.sleep(3); adb('wait-for-device')
shell('settings put system screen_off_timeout 1800000; settings put secure immersive_mode_confirmations confirmed')
# As a file that someone opened by hand: Android holds the two switches back (Android 15 and later)
adb('push', 'apk/app-release.apk', '/data/local/tmp/a.apk', t=200)
said = shell('pm install --package-source 4 /data/local/tmp/a.apk', t=200).strip(); print('installed as a downloaded file:', said)
if 'Success' not in said: print(adb('install', '-r', 'apk/app-release.apk', t=200))
for a in (YT, CH): print(a, bool(shell(f'pm path {a}').strip()))

for a in (YT, CH): shell(f'pm grant {a} android.permission.POST_NOTIFICATIONS')
logs = subprocess.Popen(['adb', 'logcat', '-v', 'time'], stdout=open('/tmp/all.txt', 'wb'))
# Something for the phone's record
launch(YT); time.sleep(75); print('youtube shows', front(), texts()[:6]); shot('youtube-first'); home()
launch(CH); time.sleep(5)
for w in ('Use without an account', 'Accept & continue', 'No thanks', 'Got it'): tap(w, 1)
home()

shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Fsettings%2Fpause' {APP}"); time.sleep(14)
check('nothing runs before anyone turned it on', not service())
check('usage access is off', 'See where your time goes' in texts()); shot('asks-for-use')
tap('Open phone settings', scroll=1); time.sleep(2); shot('android-usage-access'); print('android shows', texts()[:14])
if find('Muhasabah', 1) and not find('Permit usage access', 1) and not find('Allow usage', 1): tap('Muhasabah', 1); shot('android-usage-access-2')
for w in ('Permit usage access', 'Allow usage tracking', 'Allow usage'):
    if tap(w, 1): break
time.sleep(1); shot('android-usage-after-press'); print('after the press', texts()[:14])
granted = 'allow' in shell(f'appops get {APP} GET_USAGE_STATS').split('time')[0]
print('granted by hand:', granted, shell(f'appops get {APP} GET_USAGE_STATS'))
if not granted: ops('GET_USAGE_STATS', 'allow')
page(); shot('phone-use')
seen = texts(); print(seen)
check('YouTube is in the phone’s use', any('YouTube' in t for t in seen))
minutes = [t for t in seen if re.fullmatch(r'\d+ min', t)]; check('with the time it was open', any(1 <= int(t.split()[0]) <= 4 for t in minutes), ' '.join(minutes))

tap('Choose apps', scroll=3); time.sleep(3); shot('choose')
check('settings and messages can’t be chosen', not ({'Settings', 'Messages', 'Phone', 'Messaging'} & set(texts())))
tap('YouTube', scroll=2)
if not tap('Chrome', 2): tap('Chrome', scroll=4)
page(); shot('chosen')
tap('Pause before these apps', scroll=3); time.sleep(2); shot('android-over'); print('android shows', front(), texts()[:14])
ops('SYSTEM_ALERT_WINDOW', 'allow'); page(); time.sleep(1)
check('it runs once both are on', service()); shot('on')
shell('cmd statusbar expand-notifications'); time.sleep(2); shot('notification'); shell('cmd statusbar collapse')

tap('A verse', scroll=6); time.sleep(1)  # nothing moves on it, so the page can be read
# Muhasabah's own screens closed
home(); shell('logcat -c')
launch(YT); ok = wait_pause(); check('the pause came before YouTube', ok); time.sleep(1.2); shot('before-youtube')
log = shell('logcat -d -v epoch -s ActivityTaskManager:I ActivityManager:I')
a = re.search(r'([\d.]+) .*START u0 .*' + re.escape(YT), log); b = re.search(r'([\d.]+) .*Displayed ' + APP + r'/\S*PauseActivity', log)
if a and b: check('how long after YouTube was opened', float(b[1]) - float(a[1]) < 2.5, f'{float(b[1]) - float(a[1]):.2f} s')
else: print(log[-1500:])
t = texts(); print(t); check('says how long YouTube was open today', any(re.fullmatch(r'\d+ min today', x) for x in t))
at = find('Open YouTube', 1)
if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(.5); check('Open waits a few seconds', paused() or front()[0] == YT, str(front()))
time.sleep(5); shot('before-youtube-ready'); tap('Open YouTube'); time.sleep(2)
check('then YouTube opens', front()[0] == YT, str(front())); time.sleep(9); check('and stays open', front()[0] == YT, str(front()))
home(); time.sleep(4); launch(YT); check('back within ten minutes: no pause', not wait_pause(4)); home()

launch(CH); check('the pause came before Chrome', wait_pause()); time.sleep(1); check('there is a way to leave', leave()); time.sleep(3)
check('leaving goes home', front()[0] not in (CH, APP), str(front()))
launch(CH); time.sleep(3); check('asked again at the next opening', wait_pause()); shell('input keyevent BACK'); time.sleep(3)
check('Back goes home too', front()[0] not in (CH, APP), str(front())); time.sleep(4); check('and no pause comes over the home screen', not paused(), str(front()))

# Someone calls
adb('emu', 'gsm', 'call', '5551234'); time.sleep(4); launch(CH); came = wait_pause(5); shot('while-it-rings'); check('no pause while the phone rings', not came, str(front()))
adb('emu', 'gsm', 'cancel', '5551234'); time.sleep(2); home()

# What it costs, by thread
def threads(pid):
    r = {}
    for l in shell(f'cat /proc/{pid}/task/*/stat').splitlines():
        m = re.match(r'(\d+) \((.*)\) (.*)', l)
        if m: f = m[3].split(); r[(m[1], m[2])] = int(f[11]) + int(f[12])
    return r
def cost(what, secs):
    pid = shell(f'pidof {APP}').split()
    if not pid: check(what + ': the process is gone', False, shell(f'dumpsys activity exit-info {APP}')[:900]); return
    x = threads(pid[0]); time.sleep(secs); y = threads(pid[0])
    d = sorted(((y[k] - x.get(k, 0), k[1]) for k in y), reverse=True)
    check(what, True, f'{sum(v for v, _ in d) / 100:.2f} s of processor time in {secs} s: ' + ', '.join(f'{n} {v / 100:.2f}' for v, n in d[:5]))
cost('noticing, screen on', 60)
shell('input keyevent SLEEP'); time.sleep(5); cost('screen off', 30); shell('input keyevent WAKEUP; wm dismiss-keyguard'); time.sleep(2)

# The other offers
def offer(name, shotname, mode='light'):
    page(); tap(name, scroll=6); tap('See how it looks', scroll=4); time.sleep(2.5); shot(shotname, mode)
offer('A breath and a question', 'breath'); time.sleep(4); shot('breath-ready'); shell('input keyevent BACK')
page(); tap('Your own words', scroll=6); time.sleep(1)
at = find('Your words', 3)
if at:
    shell(f'input tap {at[0]} {at[1] + 130}'); time.sleep(2); up = 'mInputShown=true' in shell('dumpsys input_method'); print('keyboard', up, at)
    if up: shell("input text 'I%swanted%sto%scall%smy%smother%sthis%sevening'"); time.sleep(1); shell('input keyevent BACK'); time.sleep(1.5)
    shot('words-typed')
tap('See how it looks', scroll=4); time.sleep(2.5); shot('words'); shell('input keyevent BACK')
offer('A dhikr', 'dhikr'); print(texts()); tap('Count one', 2); tap('1 of 3', 1); time.sleep(.4); shot('dhikr-counted'); shell('input keyevent BACK')
offer('A verse', 'verse'); print(texts()); shell('input keyevent BACK')
shell('cmd uimode night yes'); time.sleep(2)
offer('A breath and a question', 'breath-dark', 'dark'); shell('input keyevent BACK')
offer('A dhikr', 'dhikr-dark', 'dark'); shell('input keyevent BACK'); page(); shot('page-dark', 'dark')
shell('cmd uimode night no; settings put system font_scale 1.6'); time.sleep(3)
offer('A verse', 'verse-large', 'large-text'); shell('input swipe 540 1700 540 600 300'); time.sleep(1); shot('verse-large-foot', 'large-text'); shell('input keyevent BACK')
shell('settings put system font_scale 1.0'); time.sleep(2)
crash = shell(f'logcat -d -b crash | grep -A12 {APP}'); check('no crash before the restart', not crash.strip(), crash[:300])
print(shell(f'dumpsys activity exit-info {APP}')[:3000])

# After a restart, Muhasabah never opened
home(); shell('cmd appops write-settings'); time.sleep(3); adb('reboot'); time.sleep(25); adb('wait-for-device', t=200)
for _ in range(60):
    if shell('getprop sys.boot_completed').strip() == '1': break
    time.sleep(3)
time.sleep(30); adb('root'); time.sleep(3); adb('wait-for-device'); shell('wm dismiss-keyguard; input keyevent MENU'); home()
time.sleep(5); check('it runs again after a restart', service())
launch(YT); check('and the pause comes', wait_pause(10)); time.sleep(1); shot('after-restart')
tap('No more pauses today'); time.sleep(2); check('resting opens YouTube', front()[0] == YT, str(front())); home()
launch(CH); check('and nothing else asks today', not wait_pause(4)); home()
shell(f'am kill {APP}'); page(); time.sleep(14); print(texts()); shot('resting'); check('the page says it rests', 'Resting until tomorrow' in texts() or bool(find('Resting', 1)))
check('and how often they turned back', any('turned back once' in t for t in texts()) or tap('You turned back', 1, scroll=2))

# Taken back in the phone's settings
page(); tap('Bring the pause back', scroll=4); home(); ops('GET_USAGE_STATS', 'ignore'); time.sleep(3); launch(CH)
check('without usage access everything opens as usual', not wait_pause(4)); time.sleep(1); check('and nothing runs', not service()); home()
ops('GET_USAGE_STATS', 'allow'); page(); check('on again when it is allowed again', service())
page(); tap(SWITCH, scroll=6); time.sleep(2); check('off ends it', not service())
home(); cost('switched off', 30)
shell(f'simpleperf record -g -o /data/local/tmp/p.data -p $(pidof {APP}) --duration 15', t=90)
(out / 'perf.txt').write_text(shell('simpleperf report -i /data/local/tmp/p.data --children --sort symbol -n 2>/dev/null | head -90', t=90))

# Signing out: the pause ends, and the phone's own part keeps nothing
page(); tap(SWITCH, scroll=6); time.sleep(2); check('on once more', service())
KEPT = f'/data/data/{APP}/shared_prefs/muhasabah.pause.locked.xml'
check('what it keeps is locked', 'name="plan"' in shell(f'cat {KEPT}') and 'youtube' not in shell(f'cat {KEPT}').lower())
page('account'); tap('Sign out', scroll=8); time.sleep(2); shot('sign-out'); print(texts())
for w in ('Sign out and lose them', 'Sign out'): 
    if tap(w, 2): break
time.sleep(5); shot('signed-out'); print(texts()[:12])
check('signing out ends it', not service()); check('and the phone keeps nothing of it', '<string' not in shell(f'cat {KEPT}'), shell(f'cat {KEPT}')[:200])
home(); launch(CH); check('no pause for nobody', not wait_pause(4)); home()
shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Fsettings%2Fpause' {APP}"); time.sleep(14); shot('signed-in-again'); check('chosen anew after signing in', not service() and 'Change apps' not in texts())

# Pictures with made-up figures
page('settings/pause?sample=1'); [shell('input swipe 540 700 540 1900 150') for _ in range(4)]; time.sleep(1); shot('sample-top'); shell('input swipe 540 1800 540 700 400'); time.sleep(1); shot('sample-more'); shell('input swipe 540 1800 540 700 400'); time.sleep(1); shot('sample-foot')
crash = shell(f'logcat -d -b crash | grep -A12 {APP}'); check('no crash', not crash.strip(), crash[:300])
froze = subprocess.run(['grep', '-aE', 'ANR in|isn.t responding', '/tmp/all.txt'], capture_output=True, text=True).stdout; check('never frozen', APP not in froze, froze[:300])
print('\n'.join(results)); raise SystemExit(any(r.startswith('FAIL') for r in results))
