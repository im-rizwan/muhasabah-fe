"""Beside the presses, on the Mac: sets its clock (the simulator's too) and reads the app's files for the test."""
import datetime as dt, json, plistlib, subprocess, time
from pathlib import Path
LAB, APP = Path('/tmp/lab'), 'com.muhasabah.app'
def run(*a): return subprocess.run(a, capture_output=True, text=True).stdout
BOX = []
MARKS = [0]
def data(name):
    if not BOX: BOX.append(run('xcrun', 'simctl', 'get_app_container', 'booted', APP, 'data').strip())
    box = BOX[0]
    f = Path(box) / 'Library/Application Support/reminders' / name
    return json.loads(f.read_text()) if f.exists() else {}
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
        t0, seen, freed, notes = time.monotonic(), None, set(), []
        while time.monotonic() - t0 < 90:
            # A Mac gives a closed simulator app its lowest priority, behind all of the simulator's own work. A phone has no such crowd: lifted here
            for pid in (set(run('pgrep', '-x', 'Muhasabah').split()) - freed) if rest else ():
                was = run('ps', '-o', 'pri=,nice=,%cpu=', '-p', pid).split()
                out = subprocess.run(['sudo', '-n', 'taskpolicy', '-B', '-t', '0', '-l', '0', '-p', pid], capture_output=True, text=True).stderr.strip()
                subprocess.run(['sudo', '-n', 'renice', '-20', '-p', pid], capture_output=True)
                freed.add(pid); notes.append(f"priority {' '.join(was)} -> {' '.join(run('ps', '-o', 'pri=,nice=,%cpu=', '-p', pid).split())} {out}")
            waiting = bool(data('state.json').get('taps'))
            if waiting and seen is None: seen = time.monotonic() - t0
            if seen is not None and not waiting: return f'saved at {seen:.1f} s, taken at {time.monotonic() - t0:.1f} s; {"; ".join(notes)}; load {run("uptime").split("averages:")[-1].strip()}'
            time.sleep(.2)
        return f'saved at {seen}, never taken in 90 s; {"; ".join(notes)}; load {run("uptime").split("averages:")[-1].strip()}'
    if what == 'short': return '0'
    if what == 'nudge':
        t0 = time.monotonic()
        while time.monotonic() - t0 < 60:
            at = next((n['at'] for n in data('state.json').get('nudges', [])), None)
            if at: time.sleep(8); return at
            time.sleep(.5)
        return 'none'
    if what == 'taps': return str(len(data('state.json').get('taps', [])))
    # What reached the fake server, as the app itself wrote it down at that moment
    if what == 'forget': MARKS.append(len((LAB / 'shots/marks.txt').read_text())); return 'ok'
    if what == 'sent':
        for _ in range(20 if rest else 1):
            got = '\n'.join(l for l in (LAB / 'shots/marks.txt').read_text()[MARKS[-1]:].splitlines() if 'server got: ' in l)
            if got: break
            time.sleep(1)
        return got
    return '?'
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
