"""Scans as people do them. run.py web | android <apk> | ios
Pictures and results.txt go to shots/. Nothing here is a real account."""
import os, re, subprocess, sys, time, xml.etree.ElementTree as ET
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
APP = 'com.muhasabah.app'; WEB = 'http://localhost:8082'; LAB = Path('/tmp/lab'); out = Path('shots'); out.mkdir(exist_ok=True)
said = []; n = 0; bad = 0
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'results.txt').write_text('\n'.join(said) + '\n')
def check(what, ok, extra=''):
    global bad; bad += not ok; say('PASS' if ok else 'FAIL', what, f'({extra})' if extra else ''); return ok
def pic(name):
    global n; n += 1; return out / f'light-{n:02}-{name}.png'
def sql(q): return subprocess.run(['psql', '-At', os.environ['LAB_PG'] + '/lab_test', '-c', q], capture_output=True, text=True).stdout.strip()
def decode(png): return subprocess.run(['node', 'lab/decode.mjs', str(png)], capture_output=True, text=True).stdout.strip()
def partner(text):
    (LAB / 'partner.txt').unlink(missing_ok=True); (LAB / 'qr.tmp').write_text(text); (LAB / 'qr.tmp').rename(LAB / 'qr.txt')
def partner_said(wait=30):
    for _ in range(wait * 4):
        if (LAB / 'partner.txt').exists(): time.sleep(.2); return (LAB / 'partner.txt').read_text()
        time.sleep(.25)
    return 'nothing'

# ---- the website -------------------------------------------------------------------------------------------------
class Browser:
    def __init__(self, p, kind, size=(1280, 860), scale=1):
        self.kind = kind; self.b = getattr(p, kind).launch(); self.c = self.b.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=scale)
        self.p = self.c.new_page(); self.requests = []; self.addresses = []; self.logged = []
        self.p.on('request', lambda r: self.requests.append((r.method, r.url, r.post_data or '')))
        self.p.on('framenavigated', lambda f: self.addresses.append(f.url)); self.p.on('console', lambda m: self.logged.append(m.text))
        self.p.on('pageerror', lambda e: self.logged.append(f'ERROR {e}'))
    def go(self, path): self.p.goto(WEB + path); self.p.wait_for_load_state('networkidle'); self.p.wait_for_timeout(1200)
    def shot(self, name): self.p.screenshot(path=pic(f'{self.kind}-{name}'))
    def button(self, name): return self.p.get_by_role('button', name=name, exact=True).last
    def qr(self): return self.p.get_by_role('img', name='A QR code for your phone to scan')
    def shows(self):
        try: self.qr().wait_for(timeout=20000)
        except Exception:
            self.shot('no-qr'); say('  no QR code:', self.p.url, '|', self.p.locator('body').inner_text()[:600].replace('\n', ' / ')); say('  log:', self.logged[-8:]); say('  requests:', [(m, u) for m, u, _ in self.requests if '3611' in u][-6:]); raise
    def says(self, words, ms=20000):
        try: self.p.get_by_text(words).last.wait_for(timeout=ms); return True
        except Exception: say('  not seen:', words, '|', self.p.url, '|', self.p.locator('body').inner_text()[:500].replace('\n', ' / ')); self.shot('not-seen'); return False
def nowhere(w, text):
    """The code itself, and what is in it, went to nobody and is written nowhere."""
    key = text.split(':')[1]
    everything = {'what was sent': w.requests, 'the addresses': w.addresses, 'the log': w.logged,
        'what the browser keeps': w.p.evaluate('''async () => { const dbs = await (indexedDB.databases?.() ?? []); let all = JSON.stringify([{...localStorage}, {...sessionStorage}, document.cookie]);
          for (const { name } of dbs) { const db = await new Promise((y, n) => { const r = indexedDB.open(name); r.onsuccess = () => y(r.result); r.onerror = n; });
            for (const s of db.objectStoreNames) all += JSON.stringify(await new Promise((y) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => y(r.result); r.onerror = () => y('?'); })); db.close(); } return all; }''')}
    for name, what in everything.items(): check(f'{w.kind}: the QR code is not in {name}', key not in str(what) and len(str(what)) > 1, f'{len(str(what))} letters looked at')
def finish(w, email, more='', now=False):
    check(f'{w.kind}: asks "Is this you?"', w.says('Is this you?') and w.says(email)); w.shot('is-it-you')
    if now: w.p.get_by_role('switch').last.click(); w.shot('only-this-tab')
    w.button('Yes, open them').click()
    # The made-up phone's account never answered the first questions, so there they are asked
    then = '/today' if more else '/onboarding/about'
    try: w.p.wait_for_url('**' + then, timeout=30000)
    except Exception: pass
    w.p.wait_for_timeout(5000); w.shot('in'); check(f'{w.kind}: signed in and open', w.p.url.endswith(then), w.p.url)
    if more: check(f'{w.kind}: shows what was logged on the phone', w.says(more))
def web(p):
    for kind in ('chromium', 'firefox', 'webkit'):
        w = Browser(p, kind)
        if kind == 'chromium':
            for size in ((1280, 860), (390, 800)):
                w.p.set_viewport_size({'width': size[0], 'height': size[1]})
                w.go('/welcome'); w.button('Skip').click() if size[0] < 0 or w.button('Skip').count() else None; w.p.wait_for_timeout(700); w.shot(f'welcome-{size[0]}')
                w.button('Start on your phone').click(); w.p.wait_for_timeout(900); w.shot(f'start-on-phone-{size[0]}'); w.go('/sign-in'); w.shot(f'sign-in-{size[0]}')
            w.p.set_viewport_size({'width': 1280, 'height': 860})
            w.go('/verify'); check('the page for the emailed code leads to the phone, too', w.p.url.endswith('/register'), w.p.url)
            for path in ('register', 'resend-verification', 'verify-email'):
                got = w.p.evaluate('''async (path) => { const r = await fetch('http://localhost:3611/api/v1/auth/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'q@example.org', password: 'Correct-horse-9', otp: '123456', signUp: 'x' }) }); return r.status + ' ' + (await r.json()).error?.code; }''', path)
                check(f'the server refuses a browser: {path}', got == '403 SIGN_UP_ON_PHONE', got)
        w.go('/sign-in'); w.button('Sign in with your phone').click(); w.shows(); w.shot('qr')
        file = LAB / f'{kind}.png'; w.p.screenshot(path=file); text = decode(file)
        check(f'{kind}: a scanner reads the code from the screen', text.startswith('MUHASABAH1:'), f'{len(text)} letters')
        partner(text); check(f'{kind}: says that the phone has read it', w.says('Now say yes on your phone.')); w.shot('scanned')
        got = partner_said(); check(f'{kind}: the phone lets it in', got.startswith('let in'), got)
        finish(w, 'partner@example.org', now=kind == 'firefox'); nowhere(w, text)
        w.go('/account/add-device'); w.shot('add-device-page'); w.go('/today'); after = '/unlock' if kind == 'firefox' else '/onboarding/about'; check(f'{kind}: after a reload ' + ('closed again, as "only until I close this tab" keeps nothing' if kind == 'firefox' else 'still open'), w.p.url.endswith(after), w.p.url)
        # The same picture, scanned once more
        partner(text); got = partner_said(); check(f'{kind}: the picture of the code is worth nothing now', 'ARRIVAL_NOT_FOUND' in got, got)
        w.b.close()

# ---- a phone ------------------------------------------------------------------------------------------------------
def lab(phone, what, wait=70):
    f = LAB / 'said.txt'; f.write_text(''); phone.open(f'/?lab={what}')
    for _ in range(wait * 2):
        got = f.read_text()
        if 'DONE' in got or 'FAILED' in got: break
        time.sleep(.5)
    say('  phone says:', got.strip().replace('\n', ' | ') or 'nothing'); return got
def sign_up(phone):
    got = lab(phone, 'up', 40)
    if not got.strip() and phone.name == 'Android':
        # Seen before on one of the test machines: the first request never reaches the server. The app's or the machine's?
        say('  silence. The same address from the phone, without the app:', phone.sh('toybox nc -w 5 localhost 3611 </dev/null; echo nc $?; curl -sm 8 localhost:3611/health; echo curl $?').strip()[-300:]); say('  ', phone.adb('reverse', '--list').decode().strip())
        phone.sh(f'am force-stop {APP}'); got = lab(phone, 'up')
    if not check(f'{phone.name}: signing up still works in the app, with browsers refused', 'DONE' in got): phone.shot('sign-up')
    code = ''
    for _ in range(50):
        code = sql("SELECT code_hash FROM accounts.newcomer ORDER BY created_at DESC LIMIT 1")
        if re.fullmatch(r'\d{6}', code): break
        time.sleep(.2)
    check(f'{phone.name}: and with the emailed code the account is there', 'DONE' in lab(phone, f'code{code}'))
def comes_in(phone):
    """The phone is the new one, and another phone lets it in."""
    phone.open('/welcome'); time.sleep(3); phone.shot('welcome'); phone.open('/sign-in'); time.sleep(3); phone.shot('sign-in'); phone.tap('Sign in with your other phone'); time.sleep(4)
    file = phone.shot('shows-qr'); text = decode(file)
    check(f'{phone.name}: a scanner reads the code from its screen', text.startswith('MUHASABAH1:'), f'{len(text)} letters')
    partner(text); time.sleep(3); phone.shot('scanned'); got = partner_said(); check(f'{phone.name}: the other phone lets it in', got.startswith('let in'), got)
    seen = phone.wait('Is this you?', 20); phone.shot('is-it-you'); check(f'{phone.name}: asks "Is this you?"', seen)
    phone.tap('Yes, open them'); time.sleep(8); phone.shot('in'); got = lab(phone, 'has'); check(f'{phone.name}: has what was logged on the other phone', '"standing":"open"' in got and '"prayers":1' in got and 'partner@example.org' in got)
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
    def open(self, path): self.sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah://{path if '?' in path else path.lstrip('/')}' {APP}")
    def shot(self, name): f = pic(f'android-{name}'); f.write_bytes(self.adb('exec-out', 'screencap', '-p')); return f
    def nodes(self):
        self.sh('uiautomator dump /mnt/lab/u.xml')
        try: root = ET.fromstring(self.adb('exec-out', 'cat', '/mnt/lab/u.xml').decode('utf8', 'ignore'))
        except ET.ParseError: return []
        r = []
        for x in root.iter('node'):
            b = list(map(int, re.findall(r'\d+', x.get('bounds', '[0,0][0,0]'))))
            for k in ('content-desc', 'text'):
                if x.get(k) and b[2] > b[0] and b[3] > b[1]: r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2))
        return r
    def texts(self): return [t for t, *_ in self.nodes()]
    def wait(self, words, secs=20):
        t0 = time.time()
        while time.time() - t0 < secs:
            if any(words in t for t in self.texts()): return True
            time.sleep(.5)
        say('  not seen:', words, '|', self.texts()[:40]); return False
    def tap(self, words, tries=8, last=True):
        for _ in range(tries):
            f = [(x, y) for t, x, y in self.nodes() if t == words]
            if f: x, y = f[-1 if last else 0]; self.sh(f'input tap {x} {y}'); time.sleep(1.5); return True
            time.sleep(1)
        say('  NOT FOUND', words, '|', self.texts()[:40]); self.shot('not-found'); return False
def android(p, apk):
    phone = Android(apk); sign_up(phone); phone.open('/today'); time.sleep(6); phone.shot('today')
    # As if the password was typed longer ago than the server likes
    sql('UPDATE accounts.session SET password_until = NULL')
    phone.open('/settings'); time.sleep(4); phone.shot('settings'); phone.open('/account/devices'); time.sleep(4); phone.shot('devices')
    phone.open('/account/add-device'); time.sleep(4); phone.shot('add-a-device'); phone.tap('Scan the code'); time.sleep(3); phone.shot('may-it-use-the-camera')
    w = Browser(p, 'chromium', scale=2); w.go('/with-your-phone'); w.shows(); w.shot('waits')
    text = poster = ''
    def show():
        """The browser's screen as it is now, on the wall that the phone's camera looks at."""
        nonlocal text
        file = LAB / 'screen.png'; w.p.screenshot(path=file, clip={'x': 390, 'y': 180, 'width': 500, 'height': 500}); text = decode(file) or text
        return [subprocess.run(['adb', 'emu', 'virtualscene-image', wall, str(file)], capture_output=True, text=True).stdout.strip() for wall in ('wall', 'table')]
    say('the wall:', show())
    phone.tap('While using the app') or phone.tap('WHILE USING THE APP'); time.sleep(5); phone.shot('camera')
    for i in range(12):
        if any(t.startswith('Let ') for t in phone.texts()): break
        show(); phone.wait('Let ', 8); i % 3 == 2 and phone.shot(f'camera-{i}')
    seen = any(t.startswith('Let ') for t in phone.texts()); phone.shot('let-it-in'); say('  phone:', phone.texts()[:12])
    if not check('Android: its camera read the code from the browser’s screen', seen): return
    check('chromium: says that the phone has read it', w.says('Now say yes on your phone.')); w.shot('scanned')
    yes = next((t for t in ('Let it in', 'It’s mine, let it in') if t in phone.texts()), 'Let it in'); say('  the button says:', yes); phone.tap(yes); time.sleep(3); phone.shot('asks-for-the-password'); phone.tap('Your password', tries=3) or phone.tap('Password', tries=2); phone.sh('input text Correct-horse-9'); time.sleep(1); phone.sh('input keyevent 66'); time.sleep(3)
    if not any('is coming in' in t for t in phone.texts()): phone.shot('after-password'); say('  phone:', phone.texts()[:20]); phone.tap('Continue', tries=2); phone.tap(yes, tries=2)
    check('Android: "… is coming in"', phone.wait('is coming in', 10)); phone.shot('coming-in')
    finish(w, 'lab@example.org', 'qzhabit'); nowhere(w, text); w.go('/account/devices'); w.shot('devices')
    phone.open('/account/devices'); time.sleep(5); phone.shot('devices-after')
    log = phone.adb('logcat', '-d').decode(errors='replace'); check('Android: the code isn’t in the phone’s log', text.split(':')[1] not in log and 'MUHASABAH1' not in log, f'{len(log)} letters looked at')
    key = text.split(':')[1].encode(); found = [f for f in phone.sh(f'find /data/data/{APP} -type f').split() if key in phone.adb('exec-out', f'cat {f}')]; check('Android: nor in its files', not found, found)
    sent = [l for l in log.splitlines() if re.search(r'TransportRuntime|CctTransport|firelog|datatransport', l, re.I)]; say('  Google’s sender in the log:', len(sent)); [say('   ', l[:220]) for l in sent[:8]]
    w.b.close(); phone.sh(f'pm clear {APP}'); comes_in(phone)
    # Where the camera is refused
    phone.sh(f'pm revoke {APP} android.permission.CAMERA'); phone.open('/account/add-device'); time.sleep(5); phone.tap('Scan the code'); time.sleep(2); phone.tap('Don’t allow', tries=3); time.sleep(2); phone.shot('no-camera'); check('Android: without the camera it offers the code to type', any('get a code to type' in t for t in phone.texts()))
class IPhone:
    """Pressed by lab/ui/UITests.swift, which does what stands in /tmp/lab/ask."""
    name = 'iPhone'
    def ask(self, what, wait=60):
        (LAB / 'answer').unlink(missing_ok=True); (LAB / 'ask.tmp').write_text(what); (LAB / 'ask.tmp').rename(LAB / 'ask')
        for _ in range(wait * 10):
            if (LAB / 'answer').exists(): return (LAB / 'answer').read_text()
            time.sleep(.1)
        say('  no answer to', what); return ''
    def open(self, path): self.ask(f"open muhasabah://{path if '?' in path else path.lstrip('/')}")
    def shot(self, name): f = pic(f'iphone-{name}'); self.ask(f'shot {f.absolute()}'); return f
    def texts(self): return self.ask('texts').split('\n')
    def wait(self, words, secs=20): return self.ask(f'wait {secs} {words}', secs + 30) == 'yes' or bool(say('  not seen:', words, '|', self.texts()[:30]))
    def tap(self, words, **_): return self.ask(f'tap {words}') == 'yes' or bool(say('  NOT FOUND', words, '|', self.texts()[:30]))
def ios(p):
    phone = IPhone()
    for _ in range(120):
        if (LAB / 'ready').exists(): break
        time.sleep(1)
    comes_in(phone)
    phone.open('/account/add-device'); time.sleep(4); phone.shot('add-a-device'); phone.tap('Scan the code'); time.sleep(3); phone.shot('may-it-use-the-camera'); phone.ask('allow'); time.sleep(4); phone.shot('camera'); say('  phone:', phone.texts()[:20])
    subprocess.run(['xcrun', 'simctl', 'uninstall', 'booted', APP]); subprocess.run(['xcrun', 'simctl', 'install', 'booted', sys.argv[2]]); phone.ask('launch'); time.sleep(8)
    sign_up(phone); got = lab(phone, 'has'); check('iPhone: the new account has its entries', 'qzhabit' in got); phone.ask('end')
with sync_playwright() as p:
    try: {'web': lambda: web(p), 'android': lambda: android(p, sys.argv[2]), 'ios': lambda: ios(p)}[sys.argv[1]]()
    except Exception as e: import traceback; bad += 1; say('STOPPED', traceback.format_exc())
    (LAB / 'stop').write_text('')
say('BAD', bad); sys.exit(1 if bad else 0)
