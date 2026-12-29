"""Starting again, and getting the entries back, on an emulator, pressed as a person would."""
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
sh(f'pm grant {APP} android.permission.POST_NOTIFICATIONS')
def round():
    server('reset'); sh(f'pm clear {APP}'); lab('in', 90); check('Today', has('Fajr')); shot('today')
    server('wait'); restart(); check('the phone with the entries asks', has('Your entries will be erased on')); shot('waits'); tap('Erase them'); check('says the day', has('That happens on')); shot('let-go')
    restart(); tap('Keep my entries'); time.sleep(1); check('stopped', server('about')['waits']['removalDue'] is None); shot('kept')
    lab('out'); lab('login'); check('locked', has('Open your entries')); hide(); shot('locked'); tap('I don', wait=2); check('the phone first', has('Use my other phone')); shot('without'); tap('Erase my earlier entries'); check('asked twice', has('Erase your earlier entries?') and server('about')['waits']['removalDue'] is None); shot('sure')
    tap('Keep my entries', last=True); check('nothing happened', has('Open your entries') and server('about')['waits']['removalDue'] is None); tap('I don', wait=2); tap('Erase my earlier entries'); tap('Erase them on', wait=5); check('now it waits', bool(server('about')['waits']['removalDue'])); shot('begun')
    lab('onboard'); check('Today says the day', has('Your earlier entries are erased on')); shot('today-after')
    adb('reverse', '--remove-all'); restart(); check('also without the internet', has('Your earlier entries are erased on')); shot('offline'); adb('reverse', 'tcp:3611', 'tcp:3611')
    tap('Close “Your earlier', wait=2); check('closes for the day', not has('Your earlier entries are erased on', 2)); shot('closed'); sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah://settings' {APP}"); time.sleep(4); has('Recovery code', 2) or sh('input swipe 540 1700 540 700 300'); time.sleep(1); check('Settings says the day', has('Your earlier entries are erased on')); shot('settings'); tap('Recovery code', wait=2); shot('settings-code'); tap('Get them back', wait=2); check('back to the lock', has('Open your entries')); hide(); shot('back'); tap('Use my other phone instead', wait=4); check('the scan opens there too', has('Your phone scans this code') or has('Nothing to type here')); shot('scan')
    server('stop'); restart(); check('stopped: it is still open', has('Your earlier entries are still there')); shot('stopped'); restart(); check('and at the second start', has('Your earlier entries are still there')); adb('reverse', '--remove-all'); restart(); check('and without the internet', has('Your earlier entries are still there')); shot('stopped-offline'); adb('reverse', 'tcp:3611', 'tcp:3611')
round()
look = 'dark'; sh('cmd uimode night yes'); round()
look = 'large-text'; sh('cmd uimode night no; settings put system font_scale 1.6; wm density 480'); round()
