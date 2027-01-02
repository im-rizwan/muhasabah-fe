"""The routine put in order by hand on an emulator: every kind of drag, and everything that must not be one."""
src = open('lab/android_six.py').read().split("ORDER = 'Pttt")[0]
exec(src)
NAMES = ['Morning adhkar', 'Quran', 'Istighfar', 'Learn', 'Everything I say', 'Fast', 'No phone before Fajr', 'Gym', 'Drink water', 'Call one relative', 'Two pages', 'Put something', 'Tidy']
FIVE = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']
D = 2.625
random.seed(5)
def rows():
    """What is seen of the list, from the top: a habit by the start of its name with its box, a prayer by its name."""
    got = {}
    for t, x, y, b in nodes():
        if t in FIVE and b[0] < 200: got.setdefault(t, (t, y, b))
        for n_ in NAMES:
            if t.startswith(n_) and ', ' in t and b[0] < 120 and b[2] > 800: got.setdefault(n_, (n_, y, b))
    return sorted(got.values(), key=lambda r: r[1])
def order(): return [r[0] for r in rows()]
def grip(r): return r[2][2] + round(24 * D), r[1]
def where(name): return next((r for r in rows() if r[0] == name), None)
def go_plan(q='long'): start(f'data={q}&at=15:50&go=%2Fplan%3Fsection%3Droutine', 11); shell('input swipe 540 1700 540 1100 500'); time.sleep(1.4)
def drag(a, b, k=20, ms=14, rest=.15, before=0.0):
    H.down(*a); time.sleep(before); H.move(a, b, k, ms); time.sleep(rest); H.up(); time.sleep(.7)
def lands(name, y, what):
    """It stands where it was let go: its middle within half of the tallest neighbour of the finger."""
    r = where(name); ok = bool(r) and abs(r[1] - y) < 62 * D
    return ok, f'{what}: {name} let go at {y}, stands at {r and r[1]}'
def kinds():
    go_plan(); shot('routine'); r = rows(); print('rows', [x[0] for x in r], flush=True)
    habits = [x for x in r if x[0] in NAMES and 420 < x[1] < 1900]
    for what, dx, k, ms, before in [('quick', 0, 8, 10, 0), ('ordinary', 0, 20, 14, 0), ('slow', 0, 90, 30, 0), ('slanted', -520, 26, 16, 0), ('straight sideways first', -300, 30, 16, 0), ('after a rest', 0, 20, 14, .6), ('from the edge of the grip', 0, 20, 14, 0)]:
        h = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900]; a = h[1]; g = grip(a)
        if 'edge' in what: g = (g[0] - round(18 * D), g[1] + round(14 * D))
        to = (g[0] + dx, h[4][1]); was = order()
        if 'sideways' in what: H.down(*g); H.move(g, (g[0] + dx, g[1] + 6), 12, 16); H.move((g[0] + dx, g[1] + 6), to, 20, 16); time.sleep(.15); H.up(); time.sleep(.7)
        else: drag(g, to, k, ms, before=before)
        ok, said = lands(a[0], to[1], what); check(f'{what} drag', ok and order() != was, said)
    # Two points at a time: what a real thumb does before it means it
    a = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900][1]; g = grip(a); was = order()
    H.down(*g)
    for i in range(1, 60): H.w(*H.at(0, g[0] - i * .5, g[1] + i * 5)); time.sleep(.02)
    H.up(); time.sleep(.7); ok, said = lands(a[0], g[1] + 295, 'creeping'); check('creeping drag', ok and order() != was, said)
def many_():
    go_plan(); wrong = []
    for i in range(24):
        h = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900]; a = random.choice(h); g = grip(a); y = random.randint(520, 1750)
        g = (g[0] + random.randint(-45, 40), g[1] + random.randint(-50, 50)); off = g[1] - a[1]
        drag(g, (g[0] + random.randint(-400, 40), y), random.randint(6, 60), random.randint(8, 24))
        r = where(a[0])
        # Let go over or under the list, it is the first or the last of it
        now = rows(); end = bool(r) and ((now[0][0] == a[0] and y < r[1] + off) or (now[-1][0] == a[0] and y > r[1] + off))
        if not r or (abs(r[1] + off - y) > 66 * D and not end): wrong.append(f'{i} {a[0]} to {y}: {r and r[1] + off}')
        if 'Close' in words_(): wrong.append(f'{i} opened'); back()
    check(f'24 random drags, {len(wrong)} wrong', not wrong, '; '.join(wrong[:4]))
def words_(): return ' | '.join(t for t, *_ in nodes())
def not_drags():
    go_plan(); was = order(); wrong = []
    for i in range(12):
        x = 150 + (i * 67) % 640; y0 = 1500 if i % 2 else 900; to = y0 + (-1 if i % 2 else 1) * (200 + (i * 71) % 400)
        H.down(x, y0); H.move((x, y0), (x + i % 5, to), 4 + i % 9, 10); H.up(); time.sleep(.9)
        if 'Close' in words_(): wrong.append(f'{i} opened'); back()
    go = [n_ for n_ in order() if n_ in was]; check('12 scrolls that begin on a row move no row and open nothing', not wrong and go == [n_ for n_ in was if n_ in go], '; '.join(wrong) or ' '.join(go))
    go_plan(); was = order(); h = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900]
    g = grip(h[2]); H.down(*g); time.sleep(.08); H.up(); time.sleep(.9); check('a tap on the grip does nothing', 'Close' not in words_() and order() == was)
    press((540, h[2][1]), 1.4); check('a tap on the row opens it', 'Its place in your day' in words_() or there('Close', 2)); shot('sheet'); back()
    # Held on the row itself
    h = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900]; a = h[1]; to = h[3][1]
    drag((430, a[1]), (450, to), 24, 16, before=.55); ok, said = lands(a[0], to, 'held on its words'); check('held on the row itself, it lifts too', ok and 'Close' not in words_(), said)
def edges():
    go_plan(); h = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900]; a = h[0]; g = grip(a); first = order()
    H.down(*g); H.move(g, (g[0], 1960), 20, 16); time.sleep(2.6); shot('at-the-foot'); H.up(); time.sleep(.9); now = order(); shot('after-the-foot')
    check('near the foot the page goes on, with the row', a[0] in now and not set(first[:3]) & (set(now) - {a[0]}), f'{first} then {now}')
    a = where(a[0]); g = grip(a); H.down(*g); H.move(g, (g[0], 210), 20, 16); time.sleep(3.2); shot('at-the-top'); H.up(); time.sleep(.9); now = order(); check('and near the top it goes back', a[0] in now and now.index(a[0]) <= 1, str(now))
def today():
    """The order holds on Today, and a thing put elsewhere there can stay there."""
    go_plan('rich'); h = [x for x in rows() if x[0] in NAMES and 420 < x[1] < 1900]; a = next(x for x in h if x[0] == 'Istighfar'); g = grip(a)
    def film(): drag(g, (g[0], h[-1][1]), 40, 22, .4); time.sleep(.5)
    frames('drag', 6, film, '720x1600'); shot('dragged'); shell('input swipe 540 1500 540 900 500'); time.sleep(1.2); mine = order(); print('routine', mine, flush=True)
    tap('Today', wait=2.5)
    # Today has two places for them: with the prayers, and under Routine. Each is in the routine's order
    under = False; opened = False; groups = {False: [], True: []}
    for k in range(9):
        all_ = sorted(nodes(), key=lambda n: n[2]); tab = next((y for t, x, y, b in all_ if re.match(r'Routine \d', t)), None)
        if k == 0: shot('today')
        # Today may stand on Tasks or Goals: the routine is read on its own tab
        at = next(((x, y) for t, x, y, b in all_ if re.match(r'Routine \d', t) and 250 < y < 1750), None)
        if at and not opened: press(at, 1.2); opened = True; shot('today-routine'); all_ = sorted(nodes(), key=lambda n: n[2])
        for t, x, y, b in all_:
            if not re.match(r'.*: (Done|Not yet)', t): continue
            m = next((m for m in NAMES if t.startswith(m)), None); below = under or (tab is not None and y > tab)
            if m and m not in groups[False] + groups[True]: groups[below].append(m)
        if tab is not None: under = tab < 1100
        shell('input swipe 540 1600 540 1150 500'); time.sleep(1.2)
    shot('today-below'); print('today', groups, flush=True)
    bad = [(names, [m for m in mine if m in names]) for names in groups.values() if [m for m in names if m in mine] != [m for m in mine if m in names]]
    check('Today has the same order, in each of its two places', sum(map(len, groups.values())) > 3 and not bad, f'{groups} / {mine}')
for f in (today,): section(f)  # the rest passed on this same commit, run 9
Path('shots/results.txt').write_text('\n'.join(results) + '\n')
import sys; sys.exit(any(r.startswith('FAIL') for r in results))
