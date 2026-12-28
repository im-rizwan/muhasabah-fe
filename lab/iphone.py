"""The app as the small project made it, on a simulator: signs in, logs, is installed again over itself, and still has everything."""
import subprocess, sys, time, re
from pathlib import Path
APP, ID, out = sys.argv[1], 'com.muhasabah.app.trial', Path('shots')
def run(*a, t=180):
    for _ in range(3):
        try: p = subprocess.run(a, capture_output=True, text=True, timeout=t); return (p.stdout + p.stderr).strip()
        except subprocess.TimeoutExpired: print('slow:', a, flush=True)
    return 'no answer from the simulator'
sim = lambda *a, **k: run('xcrun', 'simctl', *a, **k)
said = []
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'said.txt').write_text('\n'.join(said))
def shot(name): sim('io', 'booted', 'screenshot', str(out / f'{len(list(out.glob("*.png"))):02}-{name}.png'))
import json, urllib.request
def heard(): return json.load(urllib.request.urlopen('http://localhost:3611/said', timeout=20))
def start(*args): sim('terminate', 'booted', ID); time.sleep(1); return sim('launch', 'booted', ID, *args)
def lab(what, wait=90):
    heard(); start('-lab', what); found = []
    for _ in range(wait // 3):
        time.sleep(3); found += heard()
        if any('DONE' in l or 'FAILED' in l for l in found): break
    say('==', what)
    for l in found or ['no answer']: say('   ', l[:900])
    if not found: shot('no-answer')
def page(address, name): start('-go', address); time.sleep(14); shot(name)
say('install', sim('install', 'booted', APP)); say(sim('launch', 'booted', ID)); time.sleep(12); shot('first')
sim('privacy', 'booted', 'grant', 'location', ID); sim('location', 'booted', 'set', '18.5273,73.8561')
lab('in'); lab('more'); lab('has')
for address, name in (('/today', 'today'), ('/worship', 'worship'), ('/rhythm', 'rhythm'), ('/rhythm/ahead', 'ahead'), ('/quran/read#18:10', 'quran'), ('/qibla', 'qibla'), ('/settings', 'settings'), ('/settings/reminders', 'reminders'), ('/settings/recovery', 'recovery'), ('/settings/pause', 'pause'), ('/account/add-device', 'add-device')): page(address, name)
sim('ui', 'booted', 'appearance', 'dark'); page('/today', 'today-dark')
sim('terminate', 'booted', ID); say('install again over it', sim('install', 'booted', APP)); lab('has')
where = sim('get_app_container', 'booted', ID, 'data')
found = run('sh', '-c', f'grep -rlaE "qzhabit|qznote|qzverse|qzclinic|Qzname" "{where}" | head')
say('files with the words of an entry:', found or 'none')
say('crashes', run('sh', '-c', 'ls ~/Library/Logs/DiagnosticReports 2>/dev/null | grep -c Muhasabah'))
