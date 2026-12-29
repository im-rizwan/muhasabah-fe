"""Every way out of the reader, and what the app says then. A person reads: a verse or two stay in sight for some seconds, then on."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__)); from press import *
part = sys.argv[1]
def words(): return [t for t, *_ in nodes()]
def offer(): return next((t for t in words() if t.startswith('You read')), None)
def said(name, *moments):
    """Looks at the screen at these many seconds after leaving."""
    t0 = time.time(); r = []
    for m in moments:
        time.sleep(max(0, m - (time.time() - t0))); shot(f'{name}-{m}s'); w = words(); o = next((t for t in w if t.startswith('You read')), None)
        r.append(f'{m}s: {o or "-"} [{" / ".join(x[:26] for x in w[:4])}]')
    results.append(f'SEEN {name}: ' + '  ||  '.join(r)); print('==', results[-1], flush=True)
def reader(at='67:1', more='data=rich&'): start(f'{more}go=%2Fworship%3Fsection%3Dquran', 12) if at is None else start(f'{more}go=%2Fquran%2Fread%23{at.replace(":", "%3A")}.1', 11)
def read(screens=3, secs=9, px=900):
    top = []
    for i in range(screens):
        time.sleep(secs); r = [x[0] for x in refs()]; top.append(f'{r[0]}..{r[-1].split()[-1]}' if r else '?')
        if i < screens - 1: shell(f'input swipe 540 1700 540 {1700 - px} 700'); time.sleep(.6)
    print('   on screen:', top, flush=True); return top
def home(): shell('input keyevent HOME')
def reopen(): shell(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1')
def gestures(on=True): shell('cmd overlay enable com.android.internal.systemui.navbar.' + ('gestural' if on else 'threebutton')); time.sleep(3)

def quiet(steps):
    """Reads without looking at the page in between, so the seconds are real: (seconds on it, pixels moved then, how long the finger takes)."""
    for secs, px, ms in steps:
        time.sleep(secs)
        if px: shell(f'input swipe 540 {1300 + px // 2} 540 {1300 - px // 2} {ms}')
NORMAL = [(9, 800, 700), (9, 800, 700), (9, 0, 0)]
def went(): shell('input keyevent BACK')
def place():
    r = [x[0] for x in refs()]; return f'{r[0]}..{r[-1].split()[-1]}' if r else '-'
def pill(): return next((t for t in words() if re.match(r'Read (verse )?\d', t)), None)
def said_range(t): return [int(x) for x in re.findall(r'\d+', re.sub(r'\d+:', '', t or ''))][-2:]
def leave(name, how, moments=(1,), want=True):
    """What the page says, then leaving, then what is asked: they must be the same."""
    time.sleep(11); p = pill(); shot(name + '-page'); how(); time.sleep(moments[0]); shot(name); w = words(); o = next((t for t in w if t.startswith('You read')), None)
    check(f'{name}: asked exactly what the page showed', (bool(o) == want) and (not want or said_range(o) == said_range(p)), f'page: {p}; asked: {o}'); return o
def bar(name): return check(f'{name}: it is the line at the foot, with one press to log', there('Log it', 2) and there('Don’t log it', 2), ' / '.join(words())[-200:])
def swipe_back(): shell('input swipe 2 1200 700 1200 150')
def logged(name): tap('Log it', 2, 1.2); check(f'{name}: one press logs it', any('logged' in t for t in words()), ' / '.join(words())[-160:])
def surah(ref='67:1'):
    start('data=rich&go=%2Fworship%3Fsection%3Dquran', 12); shell('true'); tap('Surahs', 3, 2); f = find('A surah'); shell(f'input tap {f[0]} {f[1]}'); time.sleep(.5); shell(f"input text '{ref}'"); time.sleep(1); shell('input keyevent ENTER'); time.sleep(2.5)
def fresh(): shell(f'am force-stop {APP}; pm clear {APP}')
def a():
    fresh(); reader(); quiet(NORMAL); leave('back-button', went); logged('back-button')
    gestures(); reader(); quiet(NORMAL); leave('back-gesture', swipe_back); logged('back-gesture'); gestures(False)
    fresh(); reader(); quiet(NORMAL); leave('the-bars-back', lambda: tap('Back', 3, .3)); tap('Not now', 2, 1.5); check('after "Not now" nothing asks', offer() is None)
    fresh(); reader(); quiet(NORMAL); leave('back-twice-fast', lambda: shell('input keyevent BACK; sleep 0.3; input keyevent BACK'), (2,)); bar('back-twice-fast'); logged('back-twice-fast')
    fresh(); reader(); quiet(NORMAL); leave('back-twice-slowly', lambda: shell('input keyevent BACK; sleep 3; input keyevent BACK'), (2,)); bar('back-twice-slowly')
    fresh(); reader(); quiet(NORMAL); shell('input keyevent POWER'); time.sleep(4); shell('input keyevent WAKEUP; wm dismiss-keyguard'); time.sleep(1.5); leave('screen-off-then-back', went); tap('Not now', 2)
    fresh(); reader(); quiet(NORMAL); shell('cmd uimode night yes'); time.sleep(3); shot('dark'); shell('cmd uimode night no'); time.sleep(2); leave('dark-and-light-then-back', went); tap('Not now', 2)
    fresh(); reader(); quiet(NORMAL); time.sleep(12); p = pill(); tap('Read 1', 2, 1.5); shot('pressed-the-pill'); check('a press on the page’s own line asks', offer() is not None); f = find('To verse, one later'); f and shell(f'input tap {f[0]} {f[1]}'); time.sleep(.8); shot('changed'); check('one verse later', said_range(offer())[-1] == said_range(p)[-1] + 1, f'{p} {offer()}'); tap('Log it', 2, 1.5); shot('logged-on-the-page'); check('the reader stays, and counts from nothing', pill() is None and bool(refs()), str(pill()))
    quiet([(12, 900, 700), (9, 900, 700), (12, 0, 0)]); q = pill(); check('reading on counts only what is new', q is not None and said_range(q)[0] > said_range(p)[-1], f'{p} then {q}')
def b():
    fresh(); reader(); quiet(NORMAL); home(); time.sleep(4); shell(f'am start -n {APP}/.MainActivity'); time.sleep(2); check('home and return: nothing is asked in the reader', offer() is None); leave('home-return-back', went); tap('Not now', 2)
    for name, close in (('killed-by-the-phone', lambda: (home(), time.sleep(3), shell(f'am kill {APP}'))), ('closed-at-once', lambda: shell(f'am force-stop {APP}'))):
        fresh(); reader(); quiet(NORMAL); p = pill(); time.sleep(3.2); close(); time.sleep(2); shell(f"am start -W -f 0x10008000 -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Ftoday' {APP}"); time.sleep(11); shot(name); o = offer()
        check(f'{name}: the next opening asks it on Today', o is not None and said_range(o) == said_range(p), f'page: {p}; asked: {o}'); bar(name)
        if name == 'closed-at-once':
            shell('input tap 540 1000') if False else None; tap(o or 'You read', 2, 1.5); shot('its-sheet'); check('its words open the sheet', there('Not now', 3)); back(); time.sleep(1); check('closed without an answer it still asks', offer() is not None)
        logged(name)
    fresh(); reader(); quiet(NORMAL); t = [x for x in nodes() if 'Page' in x[0]]; t and shell(f'input tap {t[0][1]} {t[0][2]}'); time.sleep(2); check('choosing another surah asks nothing yet', offer() is None); f = find('A surah'); f and shell(f'input tap {f[0]} {f[1]}'); shell("input text '55:1'"); time.sleep(1); shell('input keyevent ENTER'); time.sleep(3); quiet(NORMAL); p = pill(); went(); time.sleep(1.2); shot('two-surahs'); o = offer(); check('two surahs in one visit are both asked', bool(o) and 'verses' in o and there('Leave out Ar-Rahman', 3), f'{p}; {o}'); tap('Leave out Ar-Rahman', 2, 1); shot('one-left-out'); logged('two surahs')
    fresh(); reader(); time.sleep(3); tap('More for verse 2', 3, 1.5); shot('verse-sheet'); tap('I read up to here', 3, 1.5); shot('read-to-here'); check('"I read up to here" counts to there', said_range(pill()) == [1, 2], str(pill()))
    start('data=rich&go=%2Ftoday', 11); tap('Quick', 3, 2); tap('Quran', 3, 3); quiet(NORMAL); leave('from-quick', went)
def c():
    import random; random.seed(5); right = [0, 0, 0]
    fresh()
    for n in range(12):
        # Slowly over a few verses and back at once, again and again: what the page shows is what is asked, and carrying on is at the next verse
        start_at = ['67:1', '2:255', '18:1', '55:1', '2:282', '36:1', '112:1'][n % 7]; surah(start_at)
        steps = [(random.uniform(.4, 3), random.choice([200, 350, 500, 800]), random.choice([400, 900, 1400])) for _ in range(random.randint(2, 7))] + ([(random.uniform(0, 6), 0, 0)] if n % 2 else [])
        quiet(steps); time.sleep(.3); p = pill(); r = refs(); seen = [x[0] for x in r]; went(); time.sleep(1.2); o = offer(); A, B = said_range(p), said_range(o); ask_ok = bool(A) == bool(B) and (not A or 0 <= B[-1] - A[-1] <= 2 or 'to' in (o or '') and 'Al-Ikhlas' in o); shot(f'slow-{n}')
        tap('Not now', 2, 1.5) if o else None; time.sleep(.5); w = words(); at = next((t for t in w if re.match(r'.+, verse \d+$', t)), None)
        # The verse to carry on from was on the screen, or is the one after it
        names = [re.sub(r'(, bookmarked)?(, read)?$', '', s) for s in seen]; m = re.match(r'(.+), verse (\d+)', names[-1]) if names else None; after = f'{m[1]}, verse {int(m[2]) + 1}' if m else None
        num = lambda t: int(t.split()[-1]); same = [x for x in names if at and x.rsplit(' ', 1)[0] == at.rsplit(' ', 1)[0]]; ok = bool(at) and (at == after or bool(same) and num(same[0]) - 1 <= num(at) <= num(same[-1]) + 1 or not names); right[0] += ask_ok; right[1] += ok; right[2] += 1
        print(f'   slow {n} {start_at}: page {p}; asked {o}; on screen {names}; carry on {at}', flush=True)
    check('slow scrolling and Back at once: the question is what the page showed', right[0] == right[2], f'{right[0]} of {right[2]}'); check('and "Carry on" is a verse that was on the screen', right[1] == right[2], f'{right[1]} of {right[2]}')
    for name, steps, want in (('three-seconds', [(1, 0, 0)], False), ('skimmed', [(.3, 1100, 250)] * 10, None), ('fast-reader', [(4, 900, 500)] * 6, True), ('slow-reader', [(18, 600, 700)] * 4, True), ('flung-then-read', [(.3, 1200, 100)] * 5 + NORMAL, True)):
        fresh(); surah(); quiet(steps); time.sleep(.2); p = pill() if want is not False else '(not looked at: that takes seconds)'; went(); time.sleep(1.2); shot(name); o = offer(); results.append(f'SEEN {name}: page {p}; asked {o}'); print(results[-1], flush=True)
        if want is not None: check(name + (' is asked' if want else ' isn’t asked'), bool(o) == want, str(o))
    fresh(); reader('2:282'); time.sleep(20); check('the longest verse isn’t read before its end was there', pill() is None, str(pill())); quiet([(1, 900, 700)] * 3 + [(4, 0, 0)]); shot('longest'); results.append(f'SEEN longest: {pill()}')
    fresh(); reader(); tap('How it looks', 3, 1.5); tap('Show the translation', 2, 1); back(); time.sleep(1.5); quiet([(14, 700, 700), (14, 0, 0)]); shot('arabic-alone'); leave('arabic-alone', went)
section({'a': a, 'b': b, 'c': c}[part])
Path('shots/results.txt').write_text('\n'.join(results) + '\n')
raise SystemExit(any(r.startswith('FAIL') for r in results))
