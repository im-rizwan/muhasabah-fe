"""Every page the next update changes, on a test phone: tour.py android|ios"""
import subprocess, sys, time
from pathlib import Path
from urllib.parse import quote
IOS = sys.argv[1] == 'ios'; APP = 'com.muhasabah.app'
out = Path('shots'); out.mkdir(exist_ok=True); n = 0
def run(*a, t=90):
    try: return subprocess.run(a, capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shot(name):
    global n; n += 1
    f = out / f'light-{n:02}-{name}.png'
    if IOS: run('xcrun', 'simctl', 'io', 'booted', 'screenshot', str(f))
    else: f.write_bytes(run('adb', 'exec-out', 'screencap', '-p'))
def go(name, page, at='14:00', day='2026-12-14', data='rich', wait=9, more=''):
    q = f'data={data}&at={at}&day={day}&go={quote(page, safe="")}{more}'
    if IOS:
        run('xcrun', 'simctl', 'terminate', 'booted', APP)
        run('xcrun', 'simctl', 'launch', 'booted', APP, '-demo', f'muhasabah://demo?{q}')
    else:
        run('adb', 'shell', f'am force-stop {APP}'); run('adb', 'shell', f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{q}' {APP}")
    time.sleep(wait); shot(name); print(name, flush=True)
def look(dark=False, big=False):
    if IOS:
        run('xcrun', 'simctl', 'ui', 'booted', 'appearance', 'dark' if dark else 'light')
        run('xcrun', 'simctl', 'ui', 'booted', 'content_size', 'accessibility-large' if big else 'large')
    else:
        run('adb', 'shell', f"cmd uimode night {'yes' if dark else 'no'}"); run('adb', 'shell', f"settings put system font_scale {'1.6' if big else '1.0'}")
    time.sleep(2)
PAGES = [('today', '/today', '14:00'), ('today-late', '/today', '23:20'), ('today-past-midnight', '/today', '00:30'), ('worship', '/worship', '14:00'), ('rhythm', '/rhythm', '14:00'),
         ('ahead', '/rhythm/ahead', '14:00'), ('reminders', '/settings/reminders', '14:00'), ('prayer-times', '/prayer-times', '14:00'), ('adjust', '/prayer-times/adjust', '14:00')]
look()
go('first', '/today', wait=25)
for name, page, at in PAGES: go(name, page, at)
go('health', '/growth?section=health'); go('new-ahead', '/onboarding/ahead', data='typical', more='&account=new'); go('new-prayer', '/onboarding/prayer', data='typical', more='&account=new'); go('new-reminders', '/onboarding/reminders', data='typical', more='&account=new')
look(dark=True)
for name, page, at in PAGES[:7]: go('dark-' + name, page, at)
look(big=True)
for name, page, at in PAGES: go('big-' + name, page, at)
