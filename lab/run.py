"""Signing up as a person does it. run.py android <apk> | ios. Pictures and results.txt go to shots/. Nothing here is a real account."""
import json, os, re, subprocess, sys, time, urllib.request, urllib.error, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'; LAB = Path('/tmp/lab'); out = Path('shots'); out.mkdir(exist_ok=True)
AGREE = 'I’m 18 or over. I agree to the Terms, and to Muhasabah keeping my entries as the Privacy Policy says.'
said = []; n = 0; bad = 0
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'results.txt').write_text('\n'.join(said) + '\n')
def check(what, ok, extra=''):
    global bad; bad += not ok; say('PASS' if ok else 'FAIL', what, f'({extra})' if extra else ''); return ok
def pic(name):
    global n; n += 1; return out / f'light-{n:02}-{name}.png'
def sql(q): return subprocess.run(['psql', '-At', os.environ['LAB_PG'] + '/lab_test', '-c', q], capture_output=True, text=True).stdout.strip()
def post(path, body, agent):
    r = urllib.request.Request('http://localhost:3611/api/v1/auth/' + path, json.dumps(body).encode(), {'content-type': 'application/json', 'user-agent': agent})
    try: return urllib.request.build_opener(urllib.request.ProxyHandler({})).open(r).status, ''
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read())['error']['code']
class Android:
    name = 'Android'
    def __init__(self, apk):
        self.adb('root'); time.sleep(4); self.adb('wait-for-device'); self.sh('mkdir -p /mnt/lab; mount -t tmpfs -o mode=0777 tmpfs /mnt/lab')
        for port in (3611, 3612): self.adb('reverse', f'tcp:{port}', f'tcp:{port}')
        self.sh('settings put global animator_duration_scale 0; settings put global transition_animation_scale 0; settings put global window_animation_scale 0'); self.sh('settings put secure immersive_mode_confirmations confirmed')
        say('install:', self.adb('install', apk).decode().strip())
    def adb(self, *a, t=90):
        try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
        except subprocess.TimeoutExpired: return b''
    def sh(self, c): return self.adb('shell', c).decode(errors='replace').replace('\r', '')
    def open(self, path): self.sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah://{path if '?' in path else path.lstrip('/')}' {APP}"); time.sleep(4)
    def shot(self, name): f = pic(f'android-{name}'); f.write_bytes(self.adb('exec-out', 'screencap', '-p')); return f
    def nodes(self):
        self.sh('uiautomator dump /mnt/lab/u.xml')
        try: return [x for x in ET.fromstring(self.adb('exec-out', 'cat', '/mnt/lab/u.xml').decode('utf8', 'ignore')).iter('node')]
        except ET.ParseError: return []
    def texts(self): return [x.get(k) for x in self.nodes() for k in ('content-desc', 'text') if x.get(k)]
    def wait(self, words, secs=20):
        t0 = time.time()
        while time.time() - t0 < secs:
            if any(words in t for t in self.texts()): return True
            time.sleep(.5)
        say('  not seen:', words, '|', self.texts()[:40]); return False
    def press(self, x):
        b = list(map(int, re.findall(r'\d+', x.get('bounds')))); self.sh(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}'); time.sleep(1.5)
    def tap(self, words, tries=8):
        for _ in range(tries):
            f = [x for x in self.nodes() if words in (x.get('content-desc'), x.get('text'))]
            if f: self.press(f[-1]); return True
            time.sleep(1)
        say('  NOT FOUND', words, '|', self.texts()[:40]); self.shot('not-found'); return False
    def field(self, name): f = [x for x in self.nodes() if x.get('class') == 'android.widget.EditText']; self.press(f[-1 if name == 'Password' else 0]) if f else say('  no field', name)
    def write(self, text): self.sh(f'input text {text}'); time.sleep(1)
    def go(self): self.sh('input keyevent 66'); time.sleep(2)
    def ticked(self): f = [x for x in self.nodes() if x.get('content-desc') == AGREE]; return None if not f else f[0].get('checked') == 'true'
    def restart(self): self.sh(f'am force-stop {APP}'); time.sleep(1)
    def files(self, words): return [f for f in self.sh(f'grep -rlis "{words}" /data/data/{APP} 2>/dev/null').split() if f]
class IPhone:
    """Pressed by lab/ui/UITests.swift, which does what stands in /tmp/lab/ask."""
    name = 'iPhone'
    def ask(self, what, wait=60):
        (LAB / 'answer').unlink(missing_ok=True); (LAB / 'ask.tmp').write_text(what); (LAB / 'ask.tmp').rename(LAB / 'ask')
        for _ in range(wait * 10):
            if (LAB / 'answer').exists(): time.sleep(.05); return (LAB / 'answer').read_text()
            time.sleep(.1)
        say('  no answer to', what); return ''
    def open(self, path): self.ask(f"open muhasabah://{path if '?' in path else path.lstrip('/')}"); time.sleep(3)
    def shot(self, name): f = pic(f'iphone-{name}'); self.ask(f'shot {f.absolute()}'); return f
    def texts(self): return self.ask('texts').split('\n')
    def wait(self, words, secs=20): return self.ask(f'wait {secs} {words}', secs + 30) == 'yes' or bool(say('  not seen:', words, '|', self.texts()[:30]))
    def tap(self, words, **_): return self.ask(f'tap {words}') == 'yes' or bool(say('  NOT FOUND', words, '|', self.texts()[:30]))
    def field(self, name): self.ask(f'field {name}') == 'yes' or say('  no field', name)
    def write(self, text): self.ask(f'slow {text}'); time.sleep(1)
    def values(self): return self.ask('values')
    def go(self): self.ask('type \n'); time.sleep(2)
    def ticked(self): got = self.ask(f'ticked {AGREE}'); say('  the box:', got); return None if got in ('no', '') else ', checked' in got
    def restart(self): self.ask('launch'); time.sleep(5)
    def files(self, words):
        home = subprocess.run(['xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data'], capture_output=True, text=True).stdout.strip()
        return subprocess.run(['grep', '-rlis', words, home], capture_output=True, text=True).stdout.split()
ADDRESS = 'lab@example.org'
def suggest(on):
    for d in ('com.apple.Preferences', 'com.apple.WebUI'): subprocess.run(['xcrun', 'simctl', 'spawn', 'booted', 'defaults', 'write', d, 'AutoFillPasswords', '-bool', str(on).lower()])
def rows(): return sql('SELECT count(*) FROM accounts.newcomer') + '+' + sql('SELECT count(*) FROM accounts.account')
def go(phone):
    for agent in ('Muhasabah/1.1.0 (Android 14)', 'Muhasabah/1.1.0 (iPhone; iOS 18)'):
        got = post('register', {'email': 'old@example.org', 'password': 'Correct-horse-9'}, agent); check('a 1.1.0 phone can make no account once the day is set', got == (403, 'TERMS_NOT_AGREED'), got)
    phone.open('/register'); check('it asks the age first', phone.wait('How old are you?')); phone.shot('age')
    seen = phone.texts(); check('no email or password yet, and Europe is named', not any(t in ('Email', 'Password') for t in seen) and any('European Economic Area' in t for t in seen), seen[:14])
    phone.tap('Continue'); check('nothing happens without an answer', phone.wait('How old are you?', 3))
    phone.tap('Under 18'); phone.shot('under-18-chosen'); phone.tap('Continue'); check('under 18: a kind no', phone.wait('Muhasabah is for adults for now')); phone.shot('too-young')
    phone.tap('Back to the start'); time.sleep(2); phone.shot('back-at-the-start'); phone.open('/register'); check('and no second try right away', phone.wait('Muhasabah is for adults for now'))
    check('the server heard nothing of it', rows() == '0+0', rows())
    found = phone.files('under 18'); say('  files on the phone that say "under 18":', [f.rsplit('/', 2)[-2:] for f in found])
    phone.restart(); phone.open('/register'); check('after the app was closed it asks again', phone.wait('How old are you?'))
    phone.tap('18 or over'); phone.shot('adult-chosen'); phone.tap('Continue'); check('18 or over: the form', phone.wait('Create your account')); phone.shot('form')
    check('the box is there, and not ticked', phone.ticked() is False)
    if phone.name == 'iPhone':
        # What the app itself has of a typed address: the way to Sign in takes it along
        def once(how, then=''):
            phone.field('Email'); time.sleep(1); speed = phone.ask(f'{how} {ADDRESS}'); time.sleep(1.5); there = phone.values().split(' | ')[0]
            if then: phone.field('Password'); time.sleep(3); phone.shot('password-suggested')
            phone.ask('type \n'); phone.tap('Sign in'); time.sleep(2); app = phone.values().split(' | ')[0]
            say(f'  {how}{then} ({speed}):', 'the field has', there, '/ the app has', app)
            phone.restart(); phone.open('/register'); phone.tap('18 or over'); phone.tap('Continue'); time.sleep(1)
            return there == app == ADDRESS
        def many(what, how, n, then=''): good = sum(once(how, then) for _ in range(n)); return check(what, good == n, f'{good} of {n}')
        suggest(True); phone.restart(); phone.open('/register'); phone.tap('18 or over'); phone.tap('Continue')
        many('with the iPhone suggesting a password, 8 keys a second', 'speed 8', 3, ', then the password field')
        suggest(False)
        many('8 keys a second, 100 words a minute', 'speed 8', 4)
        many('12 keys a second', 'speed 12', 4)
        many('20 keys a second', 'speed 20', 4)
        many('one key right after the other', 'single', 3)
        many('60 keys a second, as only a robot types', 'speed 60', 5)
        phone.field('Email'); phone.write('lab@example.org'); phone.tap('Show password'); time.sleep(1); phone.ask('last'); phone.ask('slow Correct-horse-9'); say('  the fields have', phone.values())
    else: phone.field('Email'); phone.write('lab@example.org')
    if phone.name == 'Android': phone.field('Password'); phone.write('Correct-horse-9')
    phone.shot('typing')
    phone.go(); check('without the tick it says what is missing', phone.wait('Please tick the box')); phone.shot('not-ticked'); check('and nothing was sent', rows() == '0+0', rows())
    phone.tap(AGREE); check('ticked', phone.ticked() is True); phone.shot('ticked'); phone.tap('Create account')
    check('then the code is on its way', phone.wait('Check your email')); phone.shot('check-your-email')
    got = sql("SELECT count(*) || ' ' || max(agreed) FROM accounts.newcomer"); check('the sign-up holds the day of the Terms', got == '1 2027-01-15', got)
    code = sql('SELECT code_hash FROM accounts.newcomer ORDER BY created_at DESC LIMIT 1')
    if phone.name == 'Android': phone.field('Email')
    phone.ask(f'keys {code}') if phone.name == 'iPhone' else phone.write(code)
    time.sleep(6); phone.shot('confirmed')
    got = sql("SELECT email || ' ' || agreed FROM accounts.account"); check('and so does the account', got == 'lab@example.org 2027-01-15', got)
    (LAB / 'said.txt').write_text(''); phone.open('/?lab=rest')
    for _ in range(100):
        if re.search('DONE|FAILED', (LAB / 'said.txt').read_text()): break
        time.sleep(.5)
    say('  phone says:', (LAB / 'said.txt').read_text()[:300]); phone.open('/settings/privacy'); check('Your privacy is there', phone.wait('Your privacy'))
    if phone.name == 'Android':
        phone.sh('input swipe 500 1900 500 300 200'); time.sleep(1); phone.sh('input swipe 500 1900 500 300 200'); time.sleep(2)
        check('and links both pages', all(phone.wait(t, 5) for t in ('Privacy Policy', 'Terms')))
    else: phone.ask('up'); check('and links both pages', all(phone.wait(t, 5) for t in ('Privacy Policy', 'Terms')))
    phone.shot('your-privacy')
    if phone.name == 'Android':
        phone.sh(f'pm clear {APP}; settings put system font_scale 1.5; cmd uimode night yes'); time.sleep(3); phone.open('/register'); phone.shot('large-dark-age'); phone.tap('18 or over'); phone.tap('Continue'); time.sleep(2); phone.shot('large-dark-form'); phone.sh('settings put system font_scale 1.0; cmd uimode night no')
try:
    if sys.argv[1] == 'android': go(Android(sys.argv[2]))
    else:
        phone = IPhone()
        for _ in range(180):
            if (LAB / 'ready').exists(): break
            time.sleep(1)
        go(phone); phone.ask('end')
except Exception: import traceback; bad += 1; say('STOPPED', traceback.format_exc())
say('BAD', bad); sys.exit(1 if bad else 0)
