"""Beside the presses, on the Mac: sets its clock (the simulator's too) and reads the app's files for the test."""
import datetime as dt, json, plistlib, subprocess, threading, time
from pathlib import Path
LAB, APP = Path('/tmp/lab'), 'com.muhasabah.app'
def run(*a): return subprocess.run(a, capture_output=True, text=True).stdout
BOX = []
def data(name):
    if not BOX: BOX.append(run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data').strip())
    box = BOX[0]
    f = Path(box) / 'Library/Application Support/lab' / name
    return json.loads(f.read_text()) if f.exists() else {}
SKIP = [0]
def said():
    box = run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data').strip()
    try: return plistlib.loads((Path(box) / f'Library/Preferences/{APP}.plist').read_bytes()).get('lab', '')
    except FileNotFoundError: return ''
def answer(cmd):
    what, *rest = cmd.split()
    if what == 'plan':
        plan = data('plan.json'); (LAB / 'shots/plan.json').write_text(json.dumps(plan, indent=1, ensure_ascii=False)); return f"{len(plan.get('items', []))} reminders"
    if what == 'before':
        items = data('plan.json').get('items', []) + data('state.json').get('nudges', [])
        item = next((i for i in items if i['id'] == rest[0] or (rest[0] == 'nudge' and i['id'].endswith('/nudge'))), None)
        if not item: return 'not planned'
        at = dt.datetime.strptime(item['at'], '%Y-%m-%dT%H:%M') - dt.timedelta(seconds=int(rest[1]))
        subprocess.run(['sudo', '-n', 'date', at.strftime('%m%d%H%M%Y.%S')], capture_output=True); return f'{item["at"]}, now {dt.datetime.now()}'
    if what == 'pending':
        box = run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data').strip()
        base = Path(box.split('/data/')[0]) / 'data'
        return ', '.join(f'{f.name} {f.stat().st_size}' for f in base.glob('Library/UserNotifications/*/Pending*') if f.is_file()) or 'nothing found'
    if what == 'left':
        # Seconds until the answer is on the phone's disk, then until the app has taken it
        t0, seen = time.monotonic(), None
        while time.monotonic() - t0 < 90:
            waiting = bool(data('state.json').get('taps'))
            if waiting and seen is None: seen = time.monotonic() - t0
            if seen is not None and not waiting: return f'saved at {seen:.1f} s, taken at {time.monotonic() - t0:.1f} s'
            time.sleep(.2)
        return f'saved at {seen}, never taken in 90 s'
    if what == 'locked':
        box = Path(run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data').strip()) / 'Library/Application Support/reminders'
        files = sorted(box.glob('*')); bad = [f.name for f in files if any(w in f.read_bytes() for w in (b'MAGHRIB', b'Have you', b'"items"', b'"settled"', b'2026-12'))]
        return ('readable: ' + ', '.join(bad)) if bad or not files else 'locked: ' + ', '.join(f'{f.name} {f.stat().st_size}' for f in files)
    if what == 'readable':
        box = Path(run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data').strip())
        marks = (b'qzhabit', b'qzname', b'Have you prayed', b'KARACHI', b'Correct-horse')
        files = [f for f in box.rglob('*') if f.is_file() and '/lab/' not in str(f)]
        def text(f):
            if f.name != f'{APP}.plist': return f.read_bytes()
            # The app's settings without what the lab itself writes there
            kept = plistlib.loads(f.read_bytes()); kept.pop('lab', None); kept.pop('demo', None); return repr(kept).encode()
        bad = [f'{f.relative_to(box)}: {m.decode()}' for f in files for m in marks if m in text(f)]
        return ('readable: ' + '; '.join(bad[:6])) if bad else f'locked, {len(files)} files, ' + ', '.join(f.name for f in files if f.name.startswith('muhasabah-'))
    if what == 'nudge': return next((n['at'] for n in data('state.json').get('nudges', [])), 'none')
    if what == 'taps': return str(len(data('state.json').get('taps', [])))
    # Signed, the app keeps its own settings in its folder; only what was said since 'forget' counts
    if what == 'forget': SKIP[0] = len(said()); return 'ok'
    if what == 'sent':
        # Sent a moment after the phone let go of the answer
        for _ in range(20):
            if said()[SKIP[0]:].strip(): break
            time.sleep(1)
        return said()[SKIP[0]:].strip()
    if what == 'now': return said()[SKIP[0]:].strip()
    if what == 'count':
        # How often this answer reached the server or the ledger since 'forget': waits for the first, then a while for a second
        prayer, day, wait = rest; t0 = time.monotonic()
        def times(): return sum('POST /tracking/prayers/daily' in l and prayer in l and day in l for l in said()[SKIP[0]:].splitlines())
        while time.monotonic() - t0 < int(wait) and not times(): time.sleep(1)
        if int(wait): time.sleep(10)
        return str(times())
    return '?'
def watch(pid):
    # What the Mac gives the app: its processor time beside the clock on the wall, and who else is asking
    t0 = time.monotonic()
    with open(LAB / 'shots/cpu.txt', 'a') as f:
        while time.monotonic() - t0 < 75:
            got = run('ps', '-o', 'pri=,state=,%cpu=,time=', '-p', pid).split()
            if not got: f.write(f'{time.time():.1f} {pid} gone after {time.monotonic() - t0:.1f} s\n'); return
            busy = sorted((l.split(None, 1) for l in run('ps', '-Ao', '%cpu=,comm=').splitlines() if l.strip()), key=lambda x: -float(x[0]))[:4]
            f.write(f"{time.time():.1f} {pid} wall {time.monotonic() - t0:.1f} pri/state/cpu/time {' '.join(got)} load {run('sysctl', '-n', 'vm.loadavg').split()[1]} | {', '.join(c + ' ' + n.strip().split('/')[-1][:24] for c, n in busy)}\n"); f.flush()
            time.sleep(1)
def lift():
    # A Mac gives a closed simulator app its lowest priority, behind all of the simulator's own work. A phone has no such crowd: lifted here
    freed = set()
    while True:
        for pid in set(run('pgrep', '-x', 'Muhasabah').split()) - freed:
            subprocess.run(['sudo', '-n', 'taskpolicy', '-B', '-t', '0', '-l', '0', '-p', pid], capture_output=True)
            subprocess.run(['sudo', '-n', 'renice', '-20', '-p', pid], capture_output=True); freed.add(pid)
            threading.Thread(target=watch, args=(pid,), daemon=True).start()
        time.sleep(.2)
threading.Thread(target=lift, daemon=True).start()
log = open(LAB / 'shots/app-log.txt', 'w')
subprocess.Popen(['xcrun', 'simctl', 'spawn', 'booted', 'log', 'stream', '--style', 'compact', '--predicate', '(process == "Muhasabah" AND messageType >= 16) OR (process == "runningboardd" AND eventMessage CONTAINS "com.muhasabah.app" AND (eventMessage CONTAINS[c] "exit" OR eventMessage CONTAINS[c] "terminat" OR eventMessage CONTAINS[c] "suspend") AND NOT eventMessage CONTAINS "Suspendable")'], stdout=log, stderr=log)
while True:
    f = LAB / 'ask'
    if f.exists():
        cmd = f.read_text(); f.unlink()
        try: a = answer(cmd)
        except Exception as e: a = f'error {e!r}'
        print(cmd, '->', a[:300], flush=True)
        (LAB / 'answer.tmp').write_text(a); (LAB / 'answer.tmp').rename(LAB / 'answer')
    time.sleep(.1)
