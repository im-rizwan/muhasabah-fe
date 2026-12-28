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
def a():
    reader(); quiet(NORMAL); went(); said('back-button', 0, 4); tap('Log it', 2, 2); said('after-log-it', 0)
    reader(); gestures(); quiet(NORMAL); shell('input swipe 2 1200 700 1200 150'); said('back-gesture', 0, 5); gestures(False)
    reader(); quiet(NORMAL); tap('Back', 3, .3); said('the-bars-back', 0, 5)
    reader(); quiet(NORMAL); shell('input keyevent BACK; sleep 0.4; input keyevent BACK'); said('back-twice-fast', 1, 5)
    reader(); quiet(NORMAL); shell('input keyevent POWER'); time.sleep(4); shell('input keyevent WAKEUP; wm dismiss-keyguard'); said('screen-off-and-on', 2); went(); said('screen-off-then-back', 1)
    reader(); quiet(NORMAL); shell('cmd statusbar expand-notifications'); time.sleep(3); shell('cmd statusbar collapse'); went(); said('notifications-then-back', 1)
    reader(); quiet(NORMAL); shell('cmd uimode night yes'); time.sleep(3); shell('cmd uimode night no'); time.sleep(2); went(); said('dark-and-light-then-back', 1)
def b():
    reader(); quiet(NORMAL); home(); time.sleep(5); reopen(); said('home-and-return', 3); went(); said('home-return-back', 1)
    reader(); quiet(NORMAL); home(); time.sleep(3); shell(f'am kill {APP}'); time.sleep(2); print('alive:', shell(f'pidof {APP}')); reopen(); said('home-then-killed-by-the-phone', 8, 14)
    reader(); quiet(NORMAL); shell('input keyevent APP_SWITCH'); time.sleep(2); shell('input swipe 540 1200 540 100 200'); time.sleep(3); print('alive:', shell(f'pidof {APP}')); reopen(); said('swiped-away', 8, 14)
    reader(); quiet(NORMAL); shell(f'am force-stop {APP}'); time.sleep(2); reopen(); said('closed-at-once', 8, 14)
    start('data=rich&go=%2Fworship%3Fsection%3Dquran', 12); tap('Surahs', 3, 2); tap('Al-Fatihah', 3, 3); quiet(NORMAL); went(); said('from-choosing', 1)
    reader(); quiet(NORMAL); t = [x for x in nodes() if 'Page' in x[0]]; t and shell(f'input tap {t[0][1]} {t[0][2]}'); time.sleep(2); said('title-choosing', 0); f = find('A surah'); f and shell(f'input tap {f[0]} {f[1]}'); shell("input text '55:1'"); time.sleep(1); shell('input keyevent ENTER'); time.sleep(3); quiet(NORMAL); went(); said('two-places-in-one-visit', 1)
    reader(); quiet(NORMAL); went(); time.sleep(1.5); tap('Not now', 3, 2); said('not-now', 0); start('data=&go=%2Fworship%3Fsection%3Dquran'.replace('data=&', ''), 12); said('not-now-later', 0)
def c():
    for name, steps in (('three-seconds', [(3, 0, 0)]), ('eight-seconds', [(8, 0, 0)]), ('twelve-seconds', [(12, 0, 0)]), ('one-verse-20s', [(20, 0, 0)]), ('three-verses-14s', [(5, 700, 700), (5, 700, 700), (4, 0, 0)]),
        ('slow-steady-scroll', [(.5, 250, 900)] * 14), ('slow-scroll-from-elsewhere', [(1, 500, 1500)] * 8), ('fast-reader', [(4, 900, 500)] * 6), ('slow-reader', [(18, 600, 700)] * 4), ('skimmed', [(.3, 1100, 250)] * 10), ('flung-then-read', [(.3, 1200, 100)] * 5 + NORMAL)):
        start('data=rich&go=%2Fworship%3Fsection%3Dquran', 12); tap('Surahs', 3, 2); f = find('A surah'); shell(f'input tap {f[0]} {f[1]}'); time.sleep(.5); shell("input text '67:1'"); time.sleep(1); shell('input keyevent ENTER'); time.sleep(2.5)
        quiet(steps); shot(name + '-end'); went(); said(name, 1); now = place()
        tap('Not now', 1, 2) if offer() else None; w = ' / '.join(t for t in words() if 'verse' in t or 'stopped' in t or 'Page' in t)[:120]
        results.append(f'PLACE {name}: the top was at {now}; Worship says {w}'); print(results[-1], flush=True)
    start('data=rich&go=%2Ftoday', 11); tap('Quick', 3, 2); tap('Quran', 3, 3); quiet(NORMAL); went(); said('from-quick', 1, 5)
section({'a': a, 'b': b, 'c': c}[part])
Path('shots/results.txt').write_text('\n'.join(results) + '\n')
