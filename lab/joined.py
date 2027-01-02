"""The iPhone app as the small project made it, on a simulated iPhone, against the real server: a person signs up, logs, turns the pause on, installs it again over itself and signs out. joined.py <app> <id> [<the older app to begin with>]"""
import json, os, re, subprocess, sys, time
from pathlib import Path
APP, DEV = sys.argv[1], sys.argv[2]
OLD = sys.argv[3] if len(sys.argv) > 3 else None
ID, LAB, out = 'com.muhasabah.app.trial', Path('/tmp/lab'), Path('shots')
ADDRESS, PASSWORD = 'lab@example.org', 'Correct-horse-9'
WORDS = 'qzhabit|qznote|qzverse|qzclinic|qztablet|qzlist|Qzname'
said = []; bad = 0; n = 0
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'said.txt').write_text('\n'.join(said) + '\n')
def check(what, ok, extra=''):
    global bad; bad += not ok; say('PASS' if ok else 'FAIL', what, f'({extra})' if extra != '' else ''); return ok
def run(*a, t=180, env=None):
    for _ in range(3):
        try: p = subprocess.run(a, capture_output=True, text=True, timeout=t, env={**os.environ, **(env or {})}); return (p.stdout + p.stderr).strip()
        except subprocess.TimeoutExpired: print('slow:', a, flush=True)
    return 'no answer from the simulator'
sim = lambda *a, **k: run('xcrun', 'simctl', *a, **k)
def ask(what, wait=60):
    (LAB / 'answer').unlink(missing_ok=True); (LAB / 'ask.tmp').write_text(what); (LAB / 'ask.tmp').rename(LAB / 'ask')
    for _ in range(wait * 10):
        if (LAB / 'answer').exists(): time.sleep(.05); return (LAB / 'answer').read_text()
        time.sleep(.1)
    say('  no answer to', what); return ''
def shot(name):
    global n; n += 1; sim('io', DEV, 'screenshot', str(out / f'{n:02}-{name}.png'))
def texts(): return ask('texts').split('\n')
def wait(words, secs=20): return ask(f'wait {secs} {words}', secs + 30) == 'yes' or bool(say('  not seen:', words, '|', texts()[:30]))
def tap(words, how='tap'): return ask(f'{how} {words}') == 'yes' or bool(say('  NOT FOUND', how, words, '|', texts()[:30]))
def sql(q): return subprocess.run(['psql', '-At', os.environ['LAB_PG'] + '/lab_test', '-c', q], capture_output=True, text=True).stdout.strip()
def asked():
    """What the server was asked, one line each."""
    got = []
    for l in Path('shots/server.txt').read_text(errors='replace').splitlines():
        try: j = json.loads(l)
        except ValueError: continue
        if j.get('msg') == 'request': got.append(j['pattern'])
    return got
def start(*args, late=False): sim('terminate', DEV, ID); time.sleep(1.5); return sim('launch', DEV, ID, *args, env={'SIMCTL_CHILD_LAB_LATE': '1'} if late else None)
def lab(what, secs=90):
    f = LAB / 'said.txt'; f.write_text(''); start('-lab', what); t0 = time.time()
    while time.time() - t0 < secs and not re.search('DONE|FAILED', f.read_text()): time.sleep(.5)
    got = f.read_text().strip().split('\n'); say('==', what)
    for l in got: say('   ', l[:900])
    check(f'{what} went through', any('DONE' in l for l in got)); return [l for l in got if l.startswith(('HAS', 'AND'))]
def page(address, name): start('-go', address); time.sleep(13); shot(name)
def home(): return sim('get_app_container', DEV, ID, 'data')
def files(pattern): return run('sh', '-c', f'grep -rlaE "{pattern}" "{home()}" | sed "s|{home()}/||" | head').split('\n')
def is_on(): return wait('It goes on asking you', 8) and wait('Turn it off', 5)
def version(): return run('sh', '-c', f'plutil -extract CFBundleShortVersionString raw "$(xcrun simctl get_app_container {DEV} {ID} app)/Info.plist"')
def same(had, now):
    """Entry for entry the same; the newer app may have more settings, never fewer or others."""
    a, b = [[json.loads(l.split(' ', 1)[1]) for l in x] for x in (had, now)]
    ra, rb = a[1].pop('reminders'), b[1].pop('reminders'); gone = {k: (v, rb.get(k)) for k, v in ra.items() if rb.get(k) != v}
    return a == b and not gone, gone
def pause_files(): return run('sh', '-c', f'ls "{home()}/Library/Application Support/pause" 2>/dev/null').split()
def nobody_here(what):
    """A start as iOS makes one for the automation: for 15 seconds nobody comes."""
    before = len(asked()); start(late=True); time.sleep(12); quiet = asked()[before:]; shot('nobody-here')
    check(f'{what}: nothing is sent while nobody is here', not quiet, quiet[:6]); time.sleep(14); then = asked()[before:]
    say('  after they came:', len(then), sorted(set(then))[:8]); return then
def leave_at_once(away):
    """Logs something, leaves in the same second and comes back."""
    f = LAB / 'said.txt'; f.write_text(''); start('-lab', 'one'); t0 = time.time()
    while time.time() - t0 < 60 and not re.search('DONE|FAILED', f.read_text()): time.sleep(.05)
    before = len(asked()); ask('home'); time.sleep(away); gone = asked()[before:]; f.write_text(''); ask('back'); time.sleep(12); all_ = asked()[before:]
    check(f'logged, left at once, back after {away} seconds: the entry arrives', 'PUT /api/v2/now' in all_, f'while away {gone}, after coming back {all_[len(gone):]}')
def go():
    say('phone', sim('getenv', DEV, 'SIMULATOR_RUNTIME_VERSION'), sim('getenv', DEV, 'SIMULATOR_MODEL_IDENTIFIER'))
    sim('privacy', DEV, 'grant', 'location', ID); sim('location', DEV, 'set', '18.5273,73.8561')
    start(); time.sleep(8); shot('first')
    # A person signs up
    start('-go', '/register'); check('the age is asked first', wait('How old are you?', 40)); shot('age')
    tap('18 or over'); tap('Continue'); check('then the form', wait('Create your account')); shot('form')
    check('no box to agree, because the pages are not public', not any('agree to the Terms' in t for t in texts()))
    ask('field Email'); time.sleep(1); ask(f'slow {ADDRESS}'); time.sleep(1); tap('Show password'); time.sleep(1); ask('last'); ask(f'slow {PASSWORD}'); time.sleep(1)
    say('  the fields have', ask('values')); shot('typed'); ask('type \n'); time.sleep(3)
    if not wait('Check your email', 5): tap('Create account'); check('the code is on its way', wait('Check your email'))
    shot('check-your-email'); code = sql('SELECT code_hash FROM accounts.newcomer ORDER BY created_at DESC LIMIT 1'); check('the server made a code', bool(re.fullmatch(r'\d{6}', code)), len(code))
    ask(f'keys {code}'); time.sleep(8); shot('signed-up'); check('the account is there', sql('SELECT count(*) FROM accounts.account') == '1')
    if bad: say('no account, so nothing after it means anything'); return
    # And uses it
    lab('fill'); lab('more'); had = lab('has'); check('it has everything', len(had) == 2 and '"standing":"open"' in had[0] and 'qzverse' in had[1])
    for address, name in (('/today', 'today'), ('/worship', 'worship'), ('/rhythm', 'rhythm'), ('/rhythm/ahead', 'ahead'), ('/quran/read#18:10', 'quran'), ('/qibla', 'qibla'), ('/settings', 'settings'), ('/settings/reminders', 'reminders'), ('/settings/recovery', 'recovery'), ('/account/add-device', 'add-device')): page(address, name)
    if OLD:
        # The pause as 1.2.0 had it, with Apple's Shortcuts
        page('/settings/pause', 'old-pause-off'); check('the switch can be pressed', tap('Pause before apps', 'switch')); time.sleep(3); shot('old-pause-on'); check('the plan is kept', 'plan' in pause_files(), pause_files())
        had = lab('has'); before = version(); sim('terminate', DEV, ID); say('the newer one over it', sim('install', DEV, APP)); check('another version', version() != before, f'{before} then {version()}')
        start(); time.sleep(12); shot('first-after'); check('nobody has to sign in', not wait('I already have an account', 2)); again = lab('has'); ok, gone = same(had, again); check('every entry and setting is there', ok, '' if ok else [gone, had, again])
        for address, name in (('/today', 'new-today'), ('/plan', 'new-plan'), ('/worship', 'new-worship'), ('/rhythm', 'new-rhythm'), ('/quran/read#18:10', 'new-quran'), ('/settings', 'new-settings'), ('/settings/reminders', 'new-reminders'), ('/settings/recovery', 'new-recovery')): page(address, name)
        page('/settings/pause', 'new-pause'); check('the older pause goes on asking', is_on()); check('its plan is kept', 'plan' in pause_files(), pause_files())
        check('with the pause on, all goes once they are here', len(nobody_here('pause on')) > 0)
    else:
        page('/settings/pause', 'time'); check('Screen time says it is not on the iPhone yet', wait('Not on the iPhone yet', 8)); page('/settings', 'settings-no-time'); check('and Settings does not offer it', not any('Screen time' in t for t in texts()))
    leave_at_once(5); leave_at_once(45)
    # Over itself
    had = lab('has'); sim('terminate', DEV, ID); say('install again over it', sim('install', DEV, APP)); again = lab('has'); check('nothing is lost', again == had, '' if again == had else [had, again])
    if OLD: page('/settings/pause', 'time-after-install'); check('it is still on', is_on())
    found = files(WORDS); check('no words of an entry in the files', found == [''], found)
    dump = subprocess.run(['pg_dump', '-a', os.environ['LAB_PG'] + '/lab_test'], capture_output=True).stdout; got = re.findall(WORDS.encode(), dump); check('and none on the server', len(dump) > 5000 and not got, f'{len(dump)} bytes, {set(got)}')
    sim('ui', DEV, 'appearance', 'dark'); page('/today', 'today-dark'); page('/settings/pause', 'pause-dark'); sim('ui', DEV, 'appearance', 'light')
    # Signing out with the pause on
    start('-go', '/account'); time.sleep(13); ask('up'); time.sleep(1); shot('account'); check('Sign out is there', tap('Sign out of this iPhone')); time.sleep(2); shot('sign-out-sheet')
    sheet = texts(); check('it asks first', any('Sign out of this' in t for t in sheet), sheet[-8:]); tap('Sign out', 'last-button'); check('signed out', wait('Welcome back', 30)); shot('signed-out')
    time.sleep(3); check('the plan of the pause is gone', 'plan' not in pause_files() and 'state' not in pause_files(), pause_files()); found = files(WORDS + '|' + ADDRESS); check('no words left in the files', found == [''], found)
    say('  files left:', run('sh', '-c', f'cd "{home()}" && find . -type f -size +0 | grep -v "/Caches/" | head -40'))
    nobody_here('signed out with the pause on'); shot('after-signed-out')
    before = len(asked()); start(); time.sleep(10); say('  a usual start, signed out, asks:', asked()[before:]); check('it stays signed out', wait('I already have an account', 5)); shot('start-signed-out')
    page('/settings/pause', 'pause-page-signed-out'); check('and the plan stays gone', 'plan' not in pause_files(), pause_files())
    say('crashes', crashes := run('sh', '-c', 'ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -c Muhasabah')); check('no crash', crashes == '0')
try:
    for _ in range(240):
        if (LAB / 'ready').exists(): break
        time.sleep(1)
    go()
except Exception: import traceback; bad += 1; say('STOPPED', traceback.format_exc())
ask('end', 5); say('BAD', bad); sys.exit(1 if bad else 0)
