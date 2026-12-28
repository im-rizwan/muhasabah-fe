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

def a():
    reader(None); tap('Carry on reading', 3) or tap('Start reading', 3); time.sleep(2); read(); back(); said('back-button', 0, 4, 9)
    tap('Log it', 2, 2); said('after-log-it', 0)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); gestures(); shell('input swipe 2 1200 600 1200 200'); said('back-gesture', 1, 5, 9); gestures(False)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); tap('Back'); said('the-bars-back', 0, 5)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); shell('input swipe 540 1500 540 1200 300; input keyevent BACK; sleep .3; input keyevent BACK'); said('back-twice-fast', 1, 5)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); shell('input keyevent POWER'); time.sleep(4); shell('input keyevent WAKEUP; wm dismiss-keyguard'); said('screen-off-and-on', 2); back(); said('screen-off-then-back', 1)
def b():
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); home(); time.sleep(5); reopen(); said('home-and-return', 3); back(); said('home-return-back', 1)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); home(); time.sleep(3); shell(f'am kill {APP}'); time.sleep(2); print('alive:', shell(f'pidof {APP}')); reopen(); said('home-then-killed-by-the-phone', 8, 14)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); shell('input keyevent APP_SWITCH'); time.sleep(2); shell('input swipe 540 1200 540 100 200'); time.sleep(3); print('alive:', shell(f'pidof {APP}')); reopen(); said('swiped-away', 8, 14)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); shell(f'am force-stop {APP}'); time.sleep(2); reopen(); said('closed-at-once', 8, 14)
    reader(None); tap('Surahs', 3, 2); tap('Al-Fatihah', 3, 4); read(); back(); said('from-choosing', 1)
    reader(None); tap('Carry on reading', 3); time.sleep(2); read(); n = nodes(); t = [x for x in n if 'Page' in x[0]]; shell(f'input tap {t[0][1]} {t[0][2]}') if t else None; time.sleep(2); said('title-choosing', 0); f = find('A surah'); f and shell(f'input tap {f[0]} {f[1]}'); shell("input text '55:1'"); time.sleep(1); shell('input keyevent ENTER'); time.sleep(3); read(); back(); said('two-places-in-one-visit', 1)
def c():
    for name, screens, secs, px in (('eight-seconds', 1, 7, 0), ('one-screen-18s', 1, 17, 0), ('one-screen-40s', 1, 38, 0), ('fast-reader', 6, 4, 1000), ('slow-reader', 4, 20, 700), ('skimmed', 12, .4, 1100), ('scrolled-then-read', 0, 0, 0)):
        reader()
        if name == 'scrolled-then-read':
            for _ in range(5): up(150)
            read(3, 9)
        else: read(screens, secs, px)
        back(); said(name, 1)
    reader(); read(2, 9); tap('More for verse', 3, 2); back(); time.sleep(1); read(2, 6); back(); said('with-a-verses-sheet-between', 1)
    reader(); read(2, 9); tap('How it looks', 3, 2); back(); time.sleep(1); read(2, 6); back(); said('with-looks-between', 1)
    start('data=rich&go=%2Ftoday', 11); shot('today'); tap('Quick', 3, 2); shot('quick'); tap('Quran', 3, 4); read(); back(); said('from-quick', 1, 5)
    start('data=rich&go=%2Ftoday', 11); print(words()); f = next((t for t in words() if 'Carry on from' in t or 'Quran' in t), None); print('row', f); tap(f or 'Quran', 3, 3); shot('from-row'); read(); back(); said('from-todays-row', 1, 5)
section({'a': a, 'b': b, 'c': c}[part])
Path('shots/results.txt').write_text('\n'.join(results) + '\n')
