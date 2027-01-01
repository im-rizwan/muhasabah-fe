"""1.1.0 over 1.0.0, and what signing out and deleting the account leave in the phone's files. over.py old.apk new.apk"""
import re, subprocess, sys, time, json, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'; OLD, NEW, PART = sys.argv[1:4]; out = Path('shots'); out.mkdir(exist_ok=True); said = []; n = 0
def adb(*a, t=90):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
sh = lambda c: adb('shell', c).decode(errors='replace').replace('\r', '')
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'files.txt').write_text('\n'.join(said))
def shot(name):
    global n; n += 1; (out / f'light-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
def server(what): return json.loads(urllib.request.urlopen(f'http://localhost:3611/{what}', timeout=9).read())
def nodes():
    sh('uiautomator dump /mnt/lab/u.xml')
    try: root = ET.fromstring(adb('exec-out', 'cat', '/mnt/lab/u.xml').decode('utf8', 'ignore'))
    except ET.ParseError: return []
    r = []
    for x in root.iter('node'):
        b = list(map(int, re.findall(r'\d+', x.get('bounds', '[0,0][0,0]'))))
        for k in ('content-desc', 'text'):
            if x.get(k) and b[2] > b[0] and b[3] > b[1]: r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, x.get('class')))
    return r
def tap(words, last=False, kind=None, tries=8):
    for _ in range(tries):
        f = [(x, y) for t, x, y, c in nodes() if t == words and (not kind or kind in c)]
        if f: x, y = f[-1 if last else 0]; sh(f'input tap {x} {y}'); time.sleep(2); return True
        time.sleep(1)
    say('NOT FOUND', words, '|', [t for t, *_ in nodes()][:30]); shot('not-found'); return False
def lab(what, wait=60, fresh=True):
    if fresh: sh(f'am force-stop {APP}')
    adb('logcat', '-c'); sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?lab={what}' {APP}")
    for _ in range(wait):
        log = [re.sub(r"^'|'$", '', l.split("[lab]', ", 1)[-1]).replace("', '", ' ') for l in sh('logcat -d -s ReactNativeJS:*').splitlines() if '[lab]' in l]
        if any(l.startswith(('DONE', 'FAILED')) for l in log): break
        time.sleep(1)
    for l in log or ['no answer']: say('   ', l)
    if not any(l.startswith('DONE') for l in log): shot('no-answer'); say(sh('dumpsys activity activities | grep -E "ResumedActivity|mCurrentFocus"')); say(sh('logcat -d | grep -vE "jni_lib_merge|PropertyUpdater" | grep -iE "ReactNative|muhasabah|AndroidRuntime|ANR|ActivityTaskManager|SecureStore|expo" | tail -80'))
    return log
def go(page, name, wait=5): sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah://{page}' {APP}"); time.sleep(wait); shot(name)
HOME = f'/data/data/{APP}'
before = {}
def keep_pieces():
    """16 bytes at a time, what the small files hold now: none of it may still be anywhere once somebody left."""
    before.clear()
    for f in sh(f'ls {HOME}/files/mmkv').split():
        if f.endswith('.crc') or f.startswith('reference'): continue
        raw = adb('exec-out', f'cat {HOME}/files/mmkv/{f}'); used = int(sh(f'od -An -tu4 -j28 -N4 {HOME}/files/mmkv/{f}.crc').strip() or 0)
        before[f] = {raw[i:i + 16] for i in range(16, 4 + used - 15, 16)}
    for f in sh(f'ls {HOME}/files/SQLite').split():
        if f.endswith('-shm'): continue
        raw = adb('exec-out', f'cat {HOME}/files/SQLite/{f}'); before[f] = {x for x in (raw[i:i + 16] for i in range(0, len(raw) - 15, 16)) if len(set(x)) > 8}
    say('  pieces of 16 bytes noted:', {f: len(p) for f, p in before.items()})
def look_for_pieces():
    for f, p in before.items():
        found = {}
        for g in sh(f'find {HOME} -type f').split():
            if '/lib/' in g or '/code_cache/' in g: continue
            raw = adb('exec-out', f'cat {g}'); here = sum(1 for x in p if x in raw)
            if here: found[g.replace(HOME, '')] = here
        say(f'  of {f}, {len(p)} pieces: still found', found or 'none')
def files(when):
    say('==', when)
    for f in sh(f'ls {HOME}/files/mmkv').split():
        if f.endswith('.crc'): continue
        used = sh(f'od -An -tu4 -j28 -N4 {HOME}/files/mmkv/{f}.crc').strip(); raw = adb('exec-out', f'cat {HOME}/files/mmkv/{f}')
        say(f'  {f}: {used} bytes in use, {sum(1 for b in raw if b)} not zero')
    say('  databases:', sh(f'find {HOME}/files/SQLite {HOME}/databases -type f 2>/dev/null').split())
    prefs = sh(f'ls {HOME}/shared_prefs').split(); say('  prefs:', prefs)
    for p in prefs:
        if 'ecure' in p or 'eminder' in p: say('  ', p, re.findall(r'name="([^"]+)"', sh(f'cat {HOME}/shared_prefs/{p}')))
    say('  alarms:', len(re.findall(rf'{APP}', sh("dumpsys alarm | grep -E 'tag=|type='"))), ' other files:', [f for f in sh(f'find {HOME}/files {HOME}/no_backup -type f 2>/dev/null').split() if '/mmkv/' not in f and '/SQLite/' not in f and 'profile' not in f])
def use():
    """A look at the pages that keep something: Rhythm, the lists, a dhikr count that isn't saved."""
    go('rhythm', 'rhythm', 7); go('worship?section=dhikr', 'dhikr', 6)
    for _ in range(5): sh('input tap 540 900'); time.sleep(.4)
    shot('counted'); go('today', 'today', 6)
def quran():
    go('quran/read#18:10', 'quran', 7); go('today', 'today', 5)
def swipe(): sh('input swipe 540 1700 540 600 500'); time.sleep(2)
def look():
    """Every new part, once, as someone sees it."""
    say('install new:', adb('install', NEW).decode().strip()); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS')
    if PART == 'dark': sh('cmd uimode night yes'); sh('settings put system font_scale 1.3')
    lab('in', 90); lab('more'); lab('has')
    go('today', 'today', 7)
    for i in range(4): swipe(); shot(f'today-{i + 2}')
    go('today', 'today-again', 4); tap("Quick"); shot('quick'); sh('input keyevent 4'); time.sleep(1)
    for page, name in (('growth?section=lists', 'my-lists'), ('quran/read#18:10', 'reader'), ('quran/choose', 'choose'), ('quran/bookmarks', 'bookmarks'), ('qibla', 'qibla'), ('find', 'find'), ('plan', 'plan'), ('worship', 'worship'), ('worship?section=quran', 'worship-quran'), ('worship?section=dhikr', 'dhikr'), ('rhythm', 'rhythm'), ('settings', 'settings'), ('settings/privacy', 'privacy'), ('settings/reminders', 'reminders'), ('settings/lists', 'choices'), ('settings/pause', 'pause'), ('account/add-device', 'add-device'), ('account/devices', 'devices'), ('rhythm/ahead', 'ahead')): go(page, name, 5)
    go('rhythm', 'rhythm-again', 4)
    for i in range(3): swipe(); shot(f'rhythm-{i + 2}')
    # The bar of the day under a finger, and a prayer logged from its circle
    go('today', 'slide-before', 5); sh('input swipe 200 700 850 700 900'); time.sleep(1); shot('slide-after')
    sh(f'pm clear {APP}'); go('welcome', 'new-welcome', 9); go('register', 'new-register', 6); go('with-your-phone', 'new-with-your-phone', 7); go('sign-in', 'new-sign-in', 5)
    say('closed by itself:', sh('logcat -d | grep -c "FATAL EXCEPTION"').strip())
adb('root'); time.sleep(4); adb('wait-for-device'); sh('mkdir -p /mnt/lab; mount -t tmpfs -o mode=0777 tmpfs /mnt/lab'); adb('reverse', 'tcp:3611', 'tcp:3611')
sh('settings put global animator_duration_scale 0; settings put global transition_animation_scale 0; settings put global window_animation_scale 0')
def everything():
    say('install old:', adb('install', OLD).decode().strip()); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); say(sh(f'dumpsys package {APP} | grep -E "versionName|versionCode"').split())
    lab('in', 90); lab('more'); use(); quran(); lab('has'); say('server:', server('about')); files('the old one after some use')
    say('install new over it:', adb('install', '-r', NEW).decode().strip()); say(sh(f'dumpsys package {APP} | grep -E "versionName|versionCode"').split())
    adb('reverse', '--remove-all'); say('-- without the internet, so from the phone alone'); lab('has'); go('today', 'over-today', 8); go('rhythm', 'over-rhythm', 7)
    adb('reverse', 'tcp:3611', 'tcp:3611'); say('-- with the server'); lab('has'); use(); quran(); files('the new one over it, after some use')
    keep_pieces(); look_for_pieces()
    go('account', 'account'); tap('Sign out of this phone'); shot('asks'); tap('Sign out', last=True); time.sleep(6); shot('signed-out')
    files('signed out'); look_for_pieces(); sh(f'am force-stop {APP}'); look_for_pieces(); lab('has'); lab('login'); lab('has', fresh=False); files('signed in again with the password only'); shot('locked')
    # Another account, to delete
    sh(f'pm clear {APP}'); server('reset'); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); lab('more'); use(); quran(); files('another account, after some use')
    keep_pieces(); go('account/delete', 'delete'); tap('Continue'); time.sleep(1); tap('Your password', last=True); sh('input text Correct-horse-9'); time.sleep(1); shot('password'); sh('input keyevent 66'); time.sleep(3); shot('code')
    sh('input text 123456'); time.sleep(1); shot('typed'); tap('Delete my account permanently'); time.sleep(7); shot('deleted'); say('server:', server('about'))
    files('the account deleted'); look_for_pieces(); sh(f'am force-stop {APP}'); sh(f'monkey -p {APP} 1'); time.sleep(8); shot('next-start'); files('and at the next start')
# A phone with no room left (security review, 104): what apps may use of its storage is taken, down to the last 4 KB
def fill():
    for size in ('1G', '256M', '64M', '16M', '4M', '1M', '256K', '64K', '16K', '4K'):
        said_ = sh(f"su 2000 sh -c 'i=0; while [ $i -lt 40 ] && fallocate -l {size} /data/local/tmp/fill.{size}.$i 2>/dev/null; do i=$((i+1)); done; rm -f /data/local/tmp/fill.{size}.$i; echo $i'").strip()
        print('fill', size, said_, flush=True)
    uid = sh(f'stat -c %u {HOME}').strip()
    say('  room left:', sh('df -k /data | tail -1').split()[3], 'KB; the app can write 32 KB more:', sh(f"su {uid} sh -c 'dd if=/dev/zero of={HOME}/cache/probe bs=32k count=1 2>&1; ls -l {HOME}/cache/probe; rm -f {HOME}/cache/probe'").strip().replace('\n', ' | ')[:300])
def empty(): sh('rm -f /data/local/tmp/fill.*'); time.sleep(1)
def fresh(): sh(f'pm clear {APP}'); server('reset'); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); lab('more'); use(); quran(); keep_pieces()
def afterwards(name):
    shot(name); files(name); look_for_pieces(); empty(); sh(f'am force-stop {APP}'); sh(f'monkey -p {APP} 1'); time.sleep(8); shot(name + '-start'); files(name + ', at the next start with room again'); look_for_pieces()
def no_room():
    say('install new:', adb('install', NEW).decode().strip())
    fresh(); go('account', 'account'); fill(); tap('Sign out of this phone'); tap('Sign out', last=True); time.sleep(7); fill(); afterwards('no-room-signed-out')
    say('-- the same person signs in again'); lab('login'); lab('has', fresh=False); files('the same person again, with the password only'); look_for_pieces(); shot('same-person')
def deletes(NEW=NEW):
    """Several times, because a full phone refuses some writes and takes others."""
    say('install new:', adb('install', NEW).decode().strip())
    for time_ in range(1, 6):
        say(f'######## deleting on a full phone, time {time_}')
        fresh(); go('account/delete', 'delete'); tap('Continue'); time.sleep(1); tap('Your password', last=True); sh('input text Correct-horse-9'); time.sleep(1); sh('input keyevent 66'); time.sleep(3); fill(); sh('input text 123456'); time.sleep(1); tap('Delete my account permanently'); time.sleep(8)
        say('server:', server('about')); say('the page says:', [t for t, *_ in nodes()]); shot(f'deleted-{time_}'); files(f'deleted {time_}'); look_for_pieces()
        if any(t == 'Try again' for t, *_ in nodes()):
            empty(); tap('Try again'); time.sleep(4); say('after room and Try again:', [t for t, *_ in nodes()]); files(f'deleted {time_}, tried again'); shot(f'again-{time_}')
        empty(); sh(f'am force-stop {APP}'); sh(f'monkey -p {APP} 1'); time.sleep(8); files(f'deleted {time_}, at the next start with room again'); look_for_pieces()
def starts(apk):
    say('install:', adb('install', apk).decode().strip()); bad = 0
    for i in range(1, 25):
        if i % 2: fill(); empty()
        sh(f'pm clear {APP}'); server('reset'); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); say('## start', i); lab('in', 45)
        if not any('DONE in' in x for x in said[-6:]):
            bad += 1; shot(f'bad-{i}'); say('server:', server('about')); say(sh('logcat -d | grep -v "jni_lib_merge\\|PropertyUpdater" | grep -iE "ReactNative|muhasabah|AndroidRuntime|OkHttp|ANR|SecureStore|expo" | tail -60'))
    say('BAD', bad)
def front():
    m = re.search(r'(?:topResumedActivity|mResumedActivity|ResumedActivity)[:=].*?u0 ([\w.]+)/([\w.$]+)', sh('dumpsys activity activities')); return '/'.join(m.groups()) if m else ''
def asked():
    if front().endswith('PauseActivity'): return 'page'
    return 'cover' if re.search(r'Window #\d+ Window\{[0-9a-f]+ u0 pause\}', sh('dumpsys window windows')) else ''
def starts_with(words, scroll=6):
    for _ in range(scroll + 1):
        f = [(x, y) for t, x, y, c in nodes() if t.startswith(words) and y < 2200]
        if f: sh(f'input tap {f[0][0]} {f[0][1]}'); time.sleep(2); return True
        swipe()
    say('NOT FOUND', words, '|', [t for t, *_ in nodes()][:40]); shot('not-found'); return False
CH, YT = 'com.android.chrome', 'com.google.android.youtube'
def opens(app, name, secs=8):
    """Opens an app from the home screen and says what comes."""
    sh('input keyevent HOME'); time.sleep(2); sh(f'monkey -p {app} -c android.intent.category.LAUNCHER 1'); end = time.time() + secs
    while time.time() < end and not asked(): time.sleep(.3)
    time.sleep(1); got = asked(); say(f'  opening {name}: asked by', got or 'nobody', '| in front', front(), '|', [t for t, *_ in nodes()][:14]); shot(f'open-{name}'); sh('input keyevent HOME'); time.sleep(1); return got
def service(): return 'PauseService' in sh(f'dumpsys activity services {APP}')
def pause():
    """Someone with 1.3.0 whose Chrome has a pause and 15 minutes a day, on a half past eight in the evening, moves up."""
    half_past_eight = int(time.time()) // 86400 * 86400 + 15 * 3600
    sh('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; setprop persist.sys.timezone Asia/Kolkata'); sh(f'date -u @{half_past_eight}'); say('the phone says', sh('date').strip())
    say('there:', {a: bool(sh(f'pm path {a}').strip()) for a in (CH, YT)})
    say('install old:', adb('install', OLD).decode().strip()); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS')
    for a in (CH, YT): sh(f'pm grant {a} android.permission.POST_NOTIFICATIONS')
    sh(f'appops set {APP} GET_USAGE_STATS allow; appops set {APP} SYSTEM_ALERT_WINDOW allow')
    sh(f'monkey -p {CH} -c android.intent.category.LAUNCHER 1'); time.sleep(8)
    for w in ('Use without an account', 'Accept & continue', 'No thanks', 'Got it', 'No, thanks'): tap(w, tries=1) if any(t == w for t, *_ in nodes()) else None
    time.sleep(70); sh('input keyevent HOME')
    lab('in', 90); lab('more'); lab('pause', fresh=False); go('settings/pause', 'old-page', 7); say('old: runs', service()); old = [opens(CH, 'old-chrome'), opens(YT, 'old-youtube')]
    say('== the new one over it'); say(adb('install', '-r', NEW).decode().strip()); time.sleep(6); say('new: runs before anyone opened it', service(), 'notes', re.findall(r'android.title=String \(([^)]*)\)', sh('dumpsys notification --noredact')))
    first = [opens(CH, 'new-chrome-first'), opens(YT, 'new-youtube-first')]
    lab('has'); lab('paused', fresh=False); time.sleep(3); go('settings/pause', 'new-page', 8); say([t for t, *_ in nodes()]); swipe(); shot('new-page-below'); say([t for t, *_ in nodes()])
    say('new: runs', service()); then = [opens(CH, 'new-chrome'), opens(YT, 'new-youtube')]
    go('settings/pause-apps', 'new-apps', 6); go('settings/pause-question', 'new-question', 6); go('settings/pause', 'new-page-again', 6); say('the sheet of Chrome', starts_with('Chrome')); shot('sheet-chrome'); say([t for t, *_ in nodes()]); say('ask me first', starts_with('Ask me first', 0)); say('save', tap('Save', last=True)); time.sleep(2); shot('chrome-asks'); say([t for t, *_ in nodes()][:20]); say('the notification:', re.findall(r'android.title=String \(([^)]*)\)', sh(f'dumpsys notification --noredact | grep -A60 "pkg={APP}" | grep android.title')))
    last = opens(CH, 'chrome-that-asks')
    # The evening on Today, with the day's bar over it
    go('today', 'evening', 8); say([t for t, *_ in nodes()])
    for i in range(5): swipe(); shot(f'evening-{i + 2}'); say([t for t, *_ in nodes()][:40])
    go('today', 'evening-again', 5); sh('input swipe 540 600 540 1900 200'); time.sleep(1); sh('input swipe 540 600 540 1900 200'); time.sleep(1.5); shot('evening-top'); sh('input swipe 200 780 850 780 900'); time.sleep(1); shot('evening-slide')
    sh('cmd uimode night yes'); go('today', 'dark-evening', 6); swipe(); swipe(); swipe(); shot('dark-evening-below'); go('settings/pause', 'dark-page', 6)
    say('old', old, 'new, before it was opened', first, 'new', then, 'after asking for it', last, '| closed by itself:', sh('logcat -d | grep -c "FATAL EXCEPTION"').strip())
from urllib.parse import unquote
def snap(name):
    lab('snap'); pieces = {}
    for l in sh('logcat -d -s ReactNativeJS:*').splitlines():
        m = re.search(r"\[snap\](\d+)\|(.*)\|", l)
        if m: pieces[int(m[1])] = m[2]
    try: all_ = json.loads(unquote(''.join(pieces[i] for i in range(len(pieces)))))
    except Exception as e: say('NO SNAP', name, e, sorted(pieces)); return {}
    (out / f'snap-{name}.json').write_text(json.dumps(all_, indent=1, ensure_ascii=False)); say('  snap', name, {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in all_.items()}); return all_
def differs(a, b, at=''):
    """Every place where what there was before isn't there after, or is something else. What is only new is listed apart."""
    if isinstance(a, dict) and isinstance(b, dict):
        r = []
        for k in {**a, **b}:
            if k not in b: r.append(f'GONE {at}/{k}: {json.dumps(a[k])[:200]}')
            elif k not in a: r.append(f'new {at}/{k}: {json.dumps(b[k])[:200]}')
            else: r += differs(a[k], b[k], f'{at}/{k}')
        return r
    if isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b): return [f'CHANGED {at}: {len(a)} things, now {len(b)}']
        return [x for i, (p, q) in enumerate(zip(a, b)) for x in differs(p, q, f'{at}[{i}]')]
    return [] if a == b else [f'CHANGED {at}: {json.dumps(a)[:200]} now {json.dumps(b)[:200]}']
def compare(what, a, b):
    d = differs(a, b) if a and b else ['CHANGED nothing to compare']
    bad = [x for x in d if not x.startswith('new ')]
    say('=====', what, 'NOTHING LOST OR CHANGED' if not bad else f'{len(bad)} DIFFER'); [say('   ', x) for x in d[:60]]
def version(): say(sh(f'dumpsys package {APP} | grep -E "versionName|versionCode"').split())
def install(apk, over=False): say('install', apk, adb(*(['install', '-r', apk] if over else ['install', apk])).decode().strip()); version()
def keeps():
    """An ordinary account with a day in 1.4.0, and the new one over it: first without the internet, then with the server as it is live."""
    install(OLD); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); sh(f'appops set {APP} GET_USAGE_STATS allow; appops set {APP} SYSTEM_ALERT_WINDOW allow')
    lab('in', 90); lab('more'); lab('day'); use(); quran(); before = snap('before'); say('server:', server('about'))
    alarms = lambda: sh("dumpsys alarm | grep -cE 'RTC.*com.muhasabah.app|ELAPSED.*com.muhasabah.app'").strip(); say('alarms', alarms())
    go('today', 'old-today', 8); go('growth', 'old-growth', 6); go('settings', 'old-settings', 5)
    sh(f'am force-stop {APP}') if False else None
    install(NEW, over=True); time.sleep(5); say('alarms after it, before it was opened', alarms())
    adb('reverse', '--remove-all'); compare('without the internet', before, snap('offline')); go('today', 'new-today-offline', 8)
    adb('reverse', 'tcp:3611', 'tcp:3611'); compare('with the server', before, snap('online')); say('server:', server('about')); say('alarms', alarms())
    lab('key'); go('today', 'new-today', 8); [swipe() or shot(f'new-today-{i + 2}') for i in range(4)]
    for page, name in (('growth', 'growth'), ('rhythm', 'rhythm'), ('worship', 'worship'), ('settings', 'settings'), ('settings/reminders', 'reminders'), ('settings/pause', 'pause'), ('settings/recovery', 'recovery'), ('plan', 'plan')): go(page, 'new-' + name, 6)
    sh(f'am force-stop {APP}'); compare('closed and opened', before, snap('again'))
    say('closed by itself:', sh('logcat -d | grep -c "FATAL EXCEPTION"').strip())
def replaced():
    """Travel is on in 1.4.0, in the routine's place, when the new one comes: there, nothing takes the main routine's place any more."""
    install(OLD); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); lab('more'); lab('version'); before = snap('replaced-before')
    def look(w):
        go('today', w + '-today', 8); say([t for t, *_ in nodes()][:70]); [swipe() or shot(f'{w}-today-{i + 2}') for i in range(3)]
        go('plan', w + '-plan', 6); say([t for t, *_ in nodes()][:70]); [swipe() or shot(f'{w}-plan-{i + 2}') for i in range(2)]
    look('old'); install(NEW, over=True); adb('reverse', '--remove-all'); compare('a routine that replaced the main one, without the internet', before, snap('replaced-offline')); adb('reverse', 'tcp:3611', 'tcp:3611'); compare('and with the server', before, snap('replaced-online')); look('new')
    go('rhythm', 'new-rhythm', 6); say('closed by itself:', sh('logcat -d | grep -c "FATAL EXCEPTION"').strip())
def again():
    """Somebody who started again with 1.4.0, waits for the 14 days, and gets the new one while the server is the old one. Then the server comes."""
    install(OLD); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); lab('more'); say('server:', server('about'))
    sh(f'pm clear {APP}'); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('again', 90); lab('key', fresh=False); before = snap('again-before'); go('today', 'old-apart', 8); go('settings', 'old-apart-settings', 5)
    install(NEW, over=True); adb('reverse', '--remove-all'); compare('started again, without the internet', before, snap('again-offline'))
    adb('reverse', 'tcp:3611', 'tcp:3611'); compare('started again, with the server as it is live', before, snap('again-online')); lab('key'); say('server:', server('about'), server('beside'))
    go('today', 'apart-today', 8); say([t for t, *_ in nodes()][:60]); go('settings', 'apart-settings', 6); say([t for t, *_ in nodes()][:60]); go('settings/recovery', 'apart-recovery', 6); say([t for t, *_ in nodes()][:60]); go('account/add-device', 'apart-add-device', 6); say([t for t, *_ in nodes()][:60])
    say('== the newer server'); server('newer'); lab('key'); say('server:', server('about'), server('beside')); compare('started again, with the newer server', before, snap('again-newer'))
    go('today', 'beside-today', 8); say([t for t, *_ in nodes()][:60]); go('settings', 'beside-settings', 6); go('settings/recovery', 'beside-recovery', 6); say([t for t, *_ in nodes()][:60]); go('account/add-device', 'beside-add-device', 6); say([t for t, *_ in nodes()][:60])
    say('closed by itself:', sh('logcat -d | grep -c "FATAL EXCEPTION"').strip())
{**{f'deletes-new{i}': deletes for i in (1, 2, 3)}, **{f'deletes-old{i}': lambda: deletes(OLD) for i in (1, 2)}, 'starts-old': lambda: starts(OLD), 'starts-new': lambda: starts(NEW), 'starts-old2': lambda: starts(OLD), 'starts-new2': lambda: starts(NEW), 'keeps': keeps, 'replaced': replaced, 'again': again, 'all': everything, 'full': no_room, 'deletes': deletes, 'pause': pause, 'look': look, 'dark': look}[PART]()
