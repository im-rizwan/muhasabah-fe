"""Screen time on an emulator: set up an app, open it, the question; the page refused; the limit; put to sleep, stopped, started anew."""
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
def launch(app): shell(f'monkey -p {app} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1')
def home(): shell('input keyevent HOME'); time.sleep(1.5)

OURS = 'com.muhasabah.pause'
KEPT = f'/data/data/{APP}/shared_prefs/muhasabah.pause.locked.xml'
def by_page(): return front()[1].endswith('PauseActivity')
def by_cover():
    # Its window is called "pause", and lies over the app
    w = shell('dumpsys window windows'); return bool(re.search(r'Window #\d+ Window\{[0-9a-f]+ u0 pause\}', w))
def asked(): return 'page' if by_page() else 'cover' if by_cover() else ''
def wait_asked(secs=7):
    t0 = time.time()
    while time.time() - t0 < secs:
        a = asked()
        if a: return a, round(time.time() - t0, 1)
        time.sleep(.25)
    return '', secs
def none_for(secs): return wait_asked(secs)[0] == ''
warm = ['']
def page(p='settings/pause'):
    # Started anew, only the page of screen time itself is opened by an address
    if warm[0] != pid() and p != 'settings/pause': page()
    if warm[0] != pid(): shell(f"am start -a android.intent.action.VIEW -d 'muhasabah:///settings/pause' {APP}"); time.sleep(14)
    warm[0] = pid()
    shell(f"am start -a android.intent.action.VIEW -d 'muhasabah:///{p}' {APP}"); time.sleep(5)
    for _ in range(4): shell('input swipe 540 700 540 1900 120')
    time.sleep(1)
def service(): return 'PauseService' in shell(f'dumpsys activity services {APP}')
def ops(name, mode): shell(f'appops set {APP} {name} {mode}')
def pid(): return shell(f'pidof {APP}').strip().split(' ')[0]
def still(tries=8):
    # The dump gives up while something on the page moves
    for _ in range(tries):
        t = texts()
        if t: return t
    return []
def has(words): return any(words.lower() in t.lower() for t in texts())
def set_app(name, answer, chip=None):
    """See all apps, the app, the answer, Save."""
    page('settings/pause-apps'); tap(name, scroll=8); time.sleep(1); tap(answer); time.sleep(.6)
    if chip: tap(chip)
    shot(f'sheet-{name}-{answer[:5]}'.lower().replace(' ', '-')); tap('Save'); time.sleep(2)

adb('root'); time.sleep(3); adb('wait-for-device')
shell('settings put system screen_off_timeout 1800000; settings put secure immersive_mode_confirmations confirmed')
adb('push', 'apk/app-release.apk', '/data/local/tmp/a.apk', t=200)
said = shell('pm install --package-source 4 /data/local/tmp/a.apk', t=200).strip(); print('installed as a downloaded file:', said)
if 'Success' not in said: print(adb('install', '-r', 'apk/app-release.apk', t=200))
for a in (YT, CH): print(a, bool(shell(f'pm path {a}').strip())); shell(f'pm grant {a} android.permission.POST_NOTIFICATIONS')
logs = subprocess.Popen(['adb', 'logcat', '-v', 'time'], stdout=open('/tmp/all.txt', 'wb'))
launch(YT); time.sleep(75); home()
launch(CH); time.sleep(5)
for w in ('Use without an account', 'Accept & continue', 'No thanks', 'Got it'): tap(w, 1)
home()

# 1. Set it up, each switch by hand as far as a script can
shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Fsettings%2Fpause' {APP}"); time.sleep(14); warm[0] = pid()
check('nothing runs before anyone chose an app', not service()); check('says what usage access is for', has('Your phone asks for your OK first')); shot('first-look')
tap('Go on', scroll=1); time.sleep(2)
if find('Muhasabah', 1) and not find('Permit usage access', 1) and not find('Allow usage', 1): tap('Muhasabah', 1)
for w in ('Permit usage access', 'Allow usage tracking', 'Allow usage'):
    if tap(w, 1): break
time.sleep(1)
if 'allow' not in shell(f'appops get {APP} GET_USAGE_STATS').split('time')[0]: print('held back: set from outside'); ops('GET_USAGE_STATS', 'allow')
page(); shot('main-new'); t = texts(); print(t)
check('today first', 'Today so far' in t); check('YouTube with its minutes today', any(re.match(r'YouTube, [12] min', x) for x in t))
set_app('YouTube', 'Ask me first')
check('asks for the second switch then, not before', has('One more OK from your phone')); shot('allow-over'); tap('Go on'); time.sleep(2); shot('android-over')
ops('SYSTEM_ALERT_WINDOW', 'allow'); shell('input keyevent BACK'); time.sleep(3)
check('then for the background', has('So that your phone doesn’t stop it')); shot('allow-background'); tap('Go on'); time.sleep(2); shot('android-background'); print('android asks', texts()[:8])
tap('Allow', 3); time.sleep(3)
white = lambda: APP in shell('cmd deviceidle whitelist')
check('Android allows it in the background', white())
if not white(): shell(f'cmd deviceidle whitelist +{APP}'); page()
page(); shot('main-on'); check('the row says so', has('Asks you first')); check('it runs', service())

# 2. The question, by our own page
home(); launch(YT); how, secs = wait_asked(); check('the question came before YouTube', how == 'page', f'{how}, {secs} s'); time.sleep(1); shot('question')
t = still(); print(t); check('says what and asks', any('You’re opening YouTube' == x for x in t) and any('Do you want to open YouTube now?' == x for x in t)); check('and how long today', any(re.fullmatch(r'\d+ min today so far', x) for x in t))
tap('No, not now'); time.sleep(3); check('No goes home', front()[0] not in (YT, APP) and not asked(), str(front()))
launch(YT); check('asked again at the next opening', wait_asked()[0] == 'page'); time.sleep(1.2); shell('input keyevent BACK'); time.sleep(3); check('Back goes home', front()[0] not in (YT, APP), str(front()))
launch(YT); wait_asked(); time.sleep(6); tap('Yes, open it'); time.sleep(2); check('Yes opens YouTube', front()[0] == YT and not asked(), str(front())); check('and nothing asks again in it', none_for(9))
home(); time.sleep(3); launch(YT); check('back within ten minutes: no question', none_for(5)); home()
for i in range(6):
    page('settings/pause'); home(); launch(CH) if i % 2 else launch('com.android.settings'); time.sleep(1); home()
check('an app without a rule just opens', not asked())

# 3. A phone that refuses our page: it can't be started at all now, as where the maker blocks it
set_app('Chrome', 'Ask me first'); home()
print(shell(f'pm disable {APP}/{OURS}.PauseActivity')); time.sleep(12); check('it still runs', service())
launch(CH); how, secs = wait_asked(9); check('refused: the same page lies over Chrome', how == 'cover', f'{how}, {secs} s'); time.sleep(1); shot('cover')
check('with the same words', any('Do you want to open Chrome now?' in x for x in still())); tap('No, not now'); time.sleep(3.5); check('No goes home, and it is gone', front()[0] != CH and not asked(), f'{front()} {asked()}')
fails = 0; times = []
for i in range(10):
    launch(CH); how, secs = wait_asked(7); times.append(secs); fails += how != 'cover'; time.sleep(.5)
    if i % 2: shell('input keyevent BACK')
    else: tap('No, not now', 3)
    time.sleep(2.5); fails += asked() != ''
check('ten openings, ten questions, each gone after', fails == 0, f'{times}')
launch(CH); wait_asked(); shell('input keyevent HOME'); time.sleep(2); check('the home button takes it away', not asked())
launch(CH); wait_asked(); shell('input keyevent SLEEP'); time.sleep(3); shell('input keyevent WAKEUP; wm dismiss-keyguard'); time.sleep(3); how, secs = wait_asked(5); check('screen off and on: it asks again', how == 'cover', how); shot('cover-after-sleep')
tap('No, not now', 3); time.sleep(3)
# 3b. The harder case: this phone doesn't take them home for us either, and says nothing
shell('settings put global lab_refuse 1'); launch(CH)
if wait_asked()[0]: tap('No, not now')
time.sleep(3.5); shot('stay-home'); check('refused to go home: it stays and says how', by_cover() and has('Now go to your home screen')); shell('input keyevent HOME'); time.sleep(2.5); check('and goes once they went', not asked())
shell('settings put global lab_refuse 0')
launch(CH); wait_asked(); time.sleep(6); tap('Yes, open it'); time.sleep(2); check('Yes goes on to Chrome', front()[0] == CH and not asked(), str(front())); check('and it stays away', none_for(8)); home()
page(); tap('Is it working?', scroll=6); time.sleep(1.5); shot('is-it-working'); t = still(); print(t); check('its own view says what happened', any('held our page back' in x for x in t)); shell('input keyevent BACK')

# 4. A limit, and "10 more minutes", still refused; then with our own page
set_app('YouTube', 'Limit my time', '1 minute'); home(); launch(YT); how, _ = wait_asked(); check('over its time: closed at once', how == 'cover' and has('for today'), how); time.sleep(1); shot('limit-cover')
shell('settings put global lab_refuse 1'); tap('Change or turn off this limit'); time.sleep(3.5); shot('stay-change'); check('refused to open Muhasabah: it says so', has('Now open Muhasabah')); home(); launch(APP); time.sleep(5); shot('opened-by-hand'); check('and the right page is ready there', has('When I open YouTube')); shell('settings put global lab_refuse 0'); home(); launch(YT); wait_asked()
shell('settings put global lab_refuse 1'); tap('Close YouTube'); time.sleep(3.5); shot('stay-close'); check('refused to close it: it stays and says how', by_cover() and has('Now go to your home screen')); tap('Back'); time.sleep(1); check('Back leads to the choices again', has('10 more minutes')); shell('settings put global lab_refuse 0'); home()
bad = 0
for i in range(12):
    launch(YT); how, secs = wait_asked(8)
    if how != 'cover': bad += 1; print('MISSED', i, front(), shell("dumpsys usagestats | grep -aE 'ACTIVITY_(RESUMED|PAUSED)' | tail -6")); shot('missed-limit')
    time.sleep(.5); home(); time.sleep(1)
check('twelve openings after its time, twelve times closed', bad == 0, bad); launch(YT); wait_asked()
tap('10 more minutes'); time.sleep(2); check('ten more minutes open it', front()[0] == YT and not asked()); check('and hold', none_for(8)); home()
shell(f'pm enable {APP}/{OURS}.PauseActivity'); time.sleep(12)
print('pid', pid()); shell(f'kill -9 {pid()}'); t0 = time.time()
while time.time() - t0 < 45 and not (service() and pid()): time.sleep(2)
time.sleep(4); check('stopped by the phone: it comes back by itself', service() and bool(pid()), f'{time.time() - t0:.0f} s, pid {pid()}')
used = 0
set_app('Chrome', 'Limit my time', '1 minute'); home(); launch(CH); how, _ = wait_asked(4)
if not how:
    how, secs = wait_asked(80); check('in the middle of it: closes once the minute is over', how == 'page', f'{how} after {secs} s')
else: check('closes once the minute is over', how == 'page')
time.sleep(1); shot('limit'); tap('Change or turn off this limit'); time.sleep(4); check('leads to that app', has('When I open Chrome') and not asked()); shot('change-limit')
tap('Ask me first'); tap('Save'); time.sleep(2)
home(); shell(f'pm grant {APP} android.permission.POST_NOTIFICATIONS; kill -9 {pid()}'); time.sleep(20); shell('cmd statusbar expand-notifications'); time.sleep(2); shot('notification'); tap('Screen time is on'); time.sleep(15); shot('from-notification'); check('stopped, the notification still opens the page', has('Today so far')); warm[0] = pid(); shell('cmd statusbar collapse')

if os.environ.get('SHORT'): print('\n'.join(results)); raise SystemExit(any(r.startswith('FAIL') for r in results))
# 5. Put to sleep, and stopped without the right to come back: the page has to say so
home(); time.sleep(3); shell(f'kill -STOP {pid()}'); launch(CH); time.sleep(12); check('asleep, nobody asks', not asked()); home(); time.sleep(1); shell(f'kill -CONT {pid()}'); time.sleep(3)
page(); time.sleep(2); check('and the page says so', has('Chrome opened without us')); shot('missed')
home(); time.sleep(3); launch(CH); how, secs = wait_asked(); check('awake again it asks', how != '', f'{how}, {secs} s'); tap('No, not now'); time.sleep(3); page(); time.sleep(2); check('and the page takes it back', not has('opened without us'))
shell(f'cmd deviceidle whitelist -{APP}'); home(); time.sleep(12); shell(f'kill -9 {pid()}'); time.sleep(40); alive = service() and bool(pid()); print('without the right to the background it came back:', alive); launch(CH); how, _ = wait_asked(6); print('asked:', how); home()
page(); time.sleep(3); t = texts(); shot('after-stop-without-right'); check('without that right, the page asks for it', any(x in ('Your phone may stop this', 'Chrome opened without us', 'This isn’t working right now') for x in t), str(t[:8]))
shell(f'cmd deviceidle whitelist +{APP}')
crash = shell(f'logcat -d -b crash | grep -A12 {APP}'); check('no crash before the restart', not crash.strip(), crash[:300])

# 6. After a restart, Muhasabah never opened
page(); home(); shell('cmd appops write-settings'); time.sleep(3); adb('reboot'); time.sleep(25); adb('wait-for-device', t=200)
for _ in range(60):
    if shell('getprop sys.boot_completed').strip() == '1': break
    time.sleep(3)
time.sleep(35); adb('root'); time.sleep(3); adb('wait-for-device'); shell('wm dismiss-keyguard; input keyevent MENU'); home(); time.sleep(5)
print(shell(f'appops get {APP} GET_USAGE_STATS'), shell(f'appops get {APP} SYSTEM_ALERT_WINDOW'))
check('it runs again after a restart', service()); launch(CH); how, _ = wait_asked(10); check('and asks', how != '', how); tap('No, not now'); time.sleep(3)

# 7. The question page, all off, Today and Quick
page('settings/pause-question'); shot('question-page'); tap('A verse'); tap('See an example', scroll=2); time.sleep(2); shot('example-verse'); shell('input keyevent BACK'); time.sleep(1)
tap('A dhikr'); time.sleep(1); tap('See an example', scroll=4); time.sleep(2); shot('example-dhikr'); shell('input keyevent BACK'); time.sleep(1)
tap('See the page at prayer time', scroll=4); time.sleep(2); shot('example-prayer'); shell('input keyevent BACK')
shell('cmd uimode night yes'); time.sleep(3); page(); shot('main', 'dark'); page('settings/pause-question'); tap('Take a breath'); tap('See an example', scroll=2); time.sleep(2); shot('question', 'dark'); shell('input keyevent BACK; cmd uimode night no'); time.sleep(3)
shell('settings put system font_scale 1.6'); time.sleep(2); tap('See an example', scroll=4); time.sleep(2); shot('question', 'large-text'); shell('input keyevent BACK'); page(); shot('main', 'large-text'); shell('settings put system font_scale 1.0'); time.sleep(2)
page(); tap('Turn all off', scroll=6); time.sleep(3); check('all off ends it', not service()); shell('input swipe 540 700 540 1900 120'); time.sleep(1); shot('all-off'); home(); launch(CH); check('and Chrome opens as usual', none_for(5)); home()
page(); tap('Turn on again', scroll=0); time.sleep(3); check('on again', service())
shell('settings put global auto_time 0; toybox date $(toybox date +%m%d)1930'); time.sleep(3); page('today'); time.sleep(3); tap('Close “Welcome back”', 2); time.sleep(1); shot('today-evening'); shell('input swipe 540 1700 540 900 300'); time.sleep(1); shot('today-evening-2'); tap('Quick'); time.sleep(2); shot('quick'); check('it is under Quick', has('How long you use your phone')); shell('input keyevent BACK'); shell('settings put global auto_time 1')
check('what it keeps is locked', 'name="plan"' in shell(f'cat {KEPT}') and 'youtube' not in shell(f'cat {KEPT}').lower())
page('settings/pause?sample=1'); shot('sample-top'); shell('input swipe 540 1800 540 700 400'); time.sleep(1); shot('sample-more'); shell('input swipe 540 1800 540 700 400'); time.sleep(1); shot('sample-foot')
crash = shell(f'logcat -d -b crash | grep -A12 {APP}'); check('no crash', not crash.strip(), crash[:300])
froze = subprocess.run(['grep', '-aE', 'ANR in|isn.t responding', '/tmp/all.txt'], capture_output=True, text=True).stdout; check('never frozen', APP not in froze, froze[:300])
print('\n'.join(results)); raise SystemExit(any(r.startswith('FAIL') for r in results))
