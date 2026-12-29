"""Signing up with every answer the server can give, on an emulator, pressed as a person would."""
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
        sh('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml')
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
def start(fresh=True):
    sh(f'am force-stop {APP}')
    if fresh: sh(f'pm clear {APP}')
    time.sleep(3) # Android clears the old window for a second, and takes a new process down with it
    sh(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1'); time.sleep(6)
    # How long the app takes to say something, when it isn't at once: the emulator's own log then says whose fault it was
    for i in range(30):
        if len({t for t, *_ in nodes()}) > 1: break
        time.sleep(4)
    if i > 1: say('    slow start:', 6 + i * 6, 's'); shot('slow')
def field(i): e = [(x, y) for t, x, y, c, b in edits()][i]; sh(f'input tap {e[0]} {e[1]}'); time.sleep(.8)
def edits():
    sh('uiautomator dump /sdcard/u.xml'); root = ET.fromstring(adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')); r = []
    for x in root.iter('node'):
        if x.get('class') == 'android.widget.EditText': b = list(map(int, re.findall(r'\d+', x.get('bounds')))); r.append((x.get('text'), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, '', b))
    return r
def form(who):
    start(); has('Skip'); tap('Skip'); tap('Create account', last=True); tap('18 or over'); tap('Continue', last=True)
    field(0); keys(f'{who}@lab.example'); hide(); field(1); keys('Quiet-dawn24'); hide()
    if any('CheckBox' in c or 'I’m 18' in t or 'I agree' in t for t, _, _, c, _ in nodes()): tap('I', kind='CheckBox')
    shot(f'{who}-typed') if who == 'has' else None
    tap('Create account', last=True, wait=3)
def code(c='123456'): sh('input tap 154 791'); time.sleep(1); keys(c); time.sleep(3) # its field can't be seen, only its boxes

adb('root'); time.sleep(4); adb('wait-for-device'); adb('reverse', 'tcp:3611', 'tcp:3611')
sh('settings put global animator_duration_scale 0; settings put global transition_animation_scale 0; settings put global window_animation_scale 0; settings put secure show_ime_with_hard_keyboard 1')
form('has'); check('it says so on the page', has('You already have an account')); shot('taken'); check('what was typed is there', edits()[0][0] == 'has@lab.example')
tap('Sign in', last=True); check('Sign in has the address', has('Welcome back') and edits()[0][0] == 'has@lab.example'); hide(); shot('sign-in')
sh('input keyevent 4'); time.sleep(1.5); check('Back: the page as it was', has('You already have an account')); tap('Forgot password?', last=True); check('Forgot has it too', has('Reset your password') and edits()[0][0] == 'has@lab.example'); hide(); shot('forgot')
tap('Sign in', last=True); check('from there to Sign in', has('Welcome back')); sh('input keyevent 4'); time.sleep(1.5)
check('again the page', has('You already have an account')); field(0); sh('input keyevent 123'); [sh('input keyevent 67') for _ in range(20)]; keys('quiet@lab.example'); hide(); shot('put-right'); check('Create account is back', has('Create account'))
tap('Create account', last=True, wait=3); check('201 for an address: the code page', has('No code in the email?')); shot('code-keyboard'); hide(); shot('code')
code('111111'); check('a wrong code says what to do', has('That code isn')); hide(); shot('wrong')
sh('input keyevent 3'); start(fresh=False); check('closed and opened again: the code page', has('quiet@lab.example')); hide(); shot('again')
time.sleep(60); check('too old', has('This code has expired')); shot('expired'); tap('Send a new code'); check('a new one', has('New code sent')); hide(); shot('resent')
tap('Sign in', last=True); check('Sign in from the code page', has('Welcome back')); hide(); sh('input keyevent 4'); time.sleep(1); tap('Change email'); check('Change email', has('How old are you?')); start(fresh=False); check('and then it opens on Sign in', has('Welcome back')); shot('left')
form('done'); code(); check('confirmed already', has('Your email is already confirmed')); hide(); shot('confirmed')
form('lost'); code(); check('no answer', has('Couldn')); hide(); shot('no-answer'); time.sleep(6); tap('Confirm email', wait=3); check('it may have worked', has('may be confirmed already')); shot('maybe')
form('old'); hide(); time.sleep(6); tap('Send a new code', wait=3); check('run out', has('This sign-up has run out')); shot('run-out'); tap('Create your account again'); check('begins again', has('Create your account') and edits()[0][0] == 'old@lab.example')
form('full'); hide(); time.sleep(6); tap('Send a new code', wait=3); check('no more emails', has('any more emails today')); shot('no-emails')
adb('reverse', '--remove-all'); tap('Send a new code', wait=8); shot('offline'); check('offline', has('Couldn', 20)); adb('reverse', 'tcp:3611', 'tcp:3611')
look = 'dark'; sh('cmd uimode night yes'); form('has'); shot('taken'); form('quiet'); hide(); shot('code')
look = 'large-text'; sh('cmd uimode night no; settings put system font_scale 1.6; wm density 480'); form('has'); shot('taken'); sh('input swipe 540 1800 540 300 300'); time.sleep(1); shot('taken-below'); form('quiet'); hide(); shot('code'); sh('input swipe 540 1800 540 300 300'); time.sleep(1); shot('code-below')
