"""The app as the small project made it, on a simulator: signs in, logs, is installed again over itself, and still has everything."""
import subprocess, sys, time, re
from pathlib import Path
APP, ID, out = sys.argv[1], 'com.muhasabah.app.trial', Path('shots')
def run(*a, t=120):
    p = subprocess.run(a, capture_output=True, text=True, timeout=t); return (p.stdout + p.stderr).strip()
sim = lambda *a, **k: run('xcrun', 'simctl', *a, **k)
said = []
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'said.txt').write_text('\n'.join(said))
def shot(name): sim('io', 'booted', 'screenshot', str(out / f'{len(list(out.glob("*.png"))):02}-{name}.png'))
def logs(since): return [l for l in sim('spawn', 'booted', 'log', 'show', '--start', since, '--style', 'compact', '--predicate', 'process == "Muhasabah"', t=180).splitlines()]
def lab(what, wait=90):
    sim('terminate', 'booted', ID); since = time.strftime('%Y-%m-%d %H:%M:%S'); time.sleep(1)
    say('open', what, sim('openurl', 'booted', f'muhasabah:///?lab={what}'))
    for _ in range(wait // 5):
        time.sleep(5); found = [l.split('[lab]')[-1] for l in logs(since) if '[lab]' in l]
        if any('DONE' in l or 'FAILED' in l for l in found): break
    for l in found or ['no answer']: say('   ', l[:600])
    if not found: shot('no-answer'); say('\n'.join(logs(since)[-60:]))
def page(address, name): sim('openurl', 'booted', f'muhasabah://{address}'); time.sleep(6); shot(name)
say('install', sim('install', 'booted', APP)); say(sim('launch', 'booted', ID)); time.sleep(12); shot('first')
lab('in'); lab('more'); lab('has')
for address, name in (('today', 'today'), ('rhythm', 'rhythm'), ('quran/read#18:10', 'quran'), ('settings/reminders', 'reminders'), ('settings', 'settings')): page(address, name)
say('install again over it', sim('install', 'booted', APP)); lab('has'); page('today', 'today-again')
say('crashes', run('sh', '-c', 'ls ~/Library/Logs/DiagnosticReports | grep -c Muhasabah'))
