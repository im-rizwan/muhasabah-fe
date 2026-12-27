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
adb('root'); time.sleep(4); adb('wait-for-device'); sh('mkdir -p /mnt/lab; mount -t tmpfs -o mode=0777 tmpfs /mnt/lab'); adb('reverse', 'tcp:3611', 'tcp:3611')
sh('settings put global animator_duration_scale 0; settings put global transition_animation_scale 0; settings put global window_animation_scale 0')
def everything():
    say('install old:', adb('install', OLD).decode().strip()); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); say(sh(f'dumpsys package {APP} | grep -E "versionName|versionCode"').split())
    lab('in', 90); use(); lab('has'); say('server:', server('about')); files('1.0.0 after some use')
    say('install new over it:', adb('install', '-r', NEW).decode().strip()); say(sh(f'dumpsys package {APP} | grep -E "versionName|versionCode"').split())
    adb('reverse', '--remove-all'); say('-- without the internet, so from the phone alone'); lab('has'); go('today', 'over-today', 8); go('rhythm', 'over-rhythm', 7)
    adb('reverse', 'tcp:3611', 'tcp:3611'); say('-- with the server'); lab('has'); use(); files('1.1.0 over it, after some use')
    keep_pieces(); look_for_pieces()
    go('account', 'account'); tap('Sign out of this phone'); shot('asks'); tap('Sign out', last=True); time.sleep(6); shot('signed-out')
    files('1.1.0 signed out'); look_for_pieces(); sh(f'am force-stop {APP}'); look_for_pieces(); lab('has'); lab('login'); lab('has', fresh=False); files('signed in again with the password only'); shot('locked')
    # Another account, to delete
    sh(f'pm clear {APP}'); server('reset'); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); use(); files('another account, after some use')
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
def fresh(): sh(f'pm clear {APP}'); server('reset'); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); use(); keep_pieces()
def afterwards(name):
    shot(name); files(name); look_for_pieces(); empty(); sh(f'am force-stop {APP}'); sh(f'monkey -p {APP} 1'); time.sleep(8); shot(name + '-start'); files(name + ', at the next start with room again'); look_for_pieces()
def no_room():
    say('install new:', adb('install', NEW).decode().strip())
    fresh(); go('account', 'account'); fill(); tap('Sign out of this phone'); tap('Sign out', last=True); time.sleep(7); fill(); afterwards('no-room-signed-out')
    fresh(); go('account/delete', 'delete'); tap('Continue'); time.sleep(1); tap('Your password', last=True); sh('input text Correct-horse-9'); time.sleep(1); sh('input keyevent 66'); time.sleep(3); fill(); sh('input text 123456'); time.sleep(1); tap('Delete my account permanently'); time.sleep(8); say('server:', server('about')); afterwards('no-room-deleted')
def finished():
    """The very file that goes out, over 1.0.0. It only knows the live server, so the phone is offline the whole time."""
    say('install old:', adb('install', OLD).decode().strip()); sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS'); lab('in', 90); use(); lab('has'); files('1.0.0 after some use')
    sh('cmd connectivity airplane-mode enable; svc wifi disable; svc data disable'); adb('reverse', '--remove-all'); time.sleep(3); say('offline:', sh('ping -c 1 -W 2 1.1.1.1 2>&1 | tail -1').strip()); say('kinds:', sh('getprop ro.product.cpu.abilist').strip())
    sh(f'am force-stop {APP}'); say('install the finished file over it:', adb('install', '-r', 'finished.apk', t=200).decode().strip()); say(sh(f'dumpsys package {APP} | grep -E "versionName|versionCode|primaryCpuAbi"').split())
    go('today', 'finished-today', 25); seen = [t for t, *_ in nodes()]; say('Today shows:', [t for t in seen if re.search('qz|Prayed|Fajr|Dhuhr|Asr', t)][:14]); go('worship?section=salah', 'finished-worship', 12); say('Worship shows:', [t for t, *_ in nodes()][:45])
    go('rhythm', 'finished-rhythm', 14); use(); files('the finished file, after some use'); keep_pieces(); look_for_pieces()
    go('account', 'account', 8); tap('Sign out of this phone'); time.sleep(2); shot('asks'); tap('Sign out', last=True); time.sleep(35); shot('finished-signed-out')
    files('the finished file, signed out'); look_for_pieces(); sh(f'am force-stop {APP}'); sh(f'monkey -p {APP} 1'); time.sleep(20); shot('finished-next-start'); files('the finished file, at the next start'); look_for_pieces()
{'all': everything, 'full': no_room, 'finished': finished}[PART]()
