"""Presses and swipes at the bottom edge while the preview or the pause comes: does the phone always have something to press afterwards?"""
import re, subprocess, time
from pathlib import Path
APP = 'com.muhasabah.app'; CH = 'com.android.chrome'; out = Path('shots'); out.mkdir(exist_ok=True); lines = []; n = 0
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def say(l): lines.append(l); print(l, flush=True); (out / 'results.txt').write_text('\n'.join(lines) + '\n')
def shot(name):
    global n; n += 1; (out / f'light-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
def nodes():
    shell('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); x = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore'); r = {}
    for m in re.finditer(r'<node [^>]*>', x):
        b = list(map(int, re.findall(r'\d+', re.search(r'bounds="([^"]*)"', m[0])[1])))
        for k in re.findall(r' (?:text|content-desc)="([^"]+)"', m[0]): r[k] = ((b[0] + b[2]) // 2, (b[1] + b[3]) // 2)
    return r
def find(w):
    for _ in range(4):
        for k, at in nodes().items():
            if k.startswith(w): return at
        time.sleep(.5)
def tap(w):
    at = find(w)
    if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(1.2)
    return at
def page(p='settings/pause'): shell(f"am start -a android.intent.action.VIEW -d 'muhasabah:///{p}' {APP}"); time.sleep(4)
bad = {}
def ok(kind, name):
    """A press has to land somewhere: with nothing in focus the phone calls it frozen after five seconds."""
    time.sleep(1.5); shell('input tap 1000 300'); time.sleep(6.5)
    w = shell('dumpsys window displays | grep -E "mCurrentFocus|mFocusedApp"'); froze = 'mCurrentFocus=null' in w or 'Not Responding' in w
    bad.setdefault(kind, []).append(froze); say(f'{kind} {name}: {"FROZEN" if froze else "fine"} {re.findall(r"mCurrentFocus=.*", w)[:1]}')
    if froze:
        shot(kind); shell(f'am force-stop {APP}'); shell('input keyevent HOME'); time.sleep(2); begin()
def begin(): shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Fsettings%2Fpause' {APP}"); time.sleep(14)
adb('root'); time.sleep(3); adb('wait-for-device'); print(adb('install', '-r', 'apk/app-release.apk', t=200))
shell('settings put system screen_off_timeout 1800000'); shell(f'appops set {APP} GET_USAGE_STATS allow; appops set {APP} SYSTEM_ALERT_WINDOW allow')
shell(f'am start -n {CH}/com.google.android.apps.chrome.Main'); time.sleep(6)
for w in ('Use without an account', 'No thanks', 'Got it'): tap(w)
shell('input keyevent HOME'); begin(); page('settings/pause-apps'); print(tap('Chrome')); page()
for _ in range(4):
    if find('Pause before these apps'): break
    shell('input swipe 540 1700 540 1300 400')
print(tap('Pause before these apps')); shot('on')
end = time.time() + 1200
# The preview's button brought to the very edge, where the phone's own bar is, and pressed there
for i in range(12):
    if time.time() > end - 600: break
    page()
    for _ in range(14):
        at = nodes().get('See how it looks')
        if at and 2325 <= at[1] <= 2378: break
        by = 500 if not at or at[1] > 2390 else at[1] - 2350
        if not at and by == 500: shell('input swipe 540 1500 540 1100 500')
        else: shell(f'input swipe 540 1200 540 {1200 - by if abs(by) > 40 else 1200 - (70 if by > 0 else -70)} 600')
        time.sleep(.8)
    if i == 0: shot('edge')
    if not at: say('no button'); continue
    shell(f'input tap 540 {at[1]}'); ok('preview', f'pressed at {at[1]}'); shell('input keyevent BACK'); time.sleep(1)
# The pause itself, swept away or pressed at the edge as it comes
for i in range(20):
    if time.time() > end: break
    shell('input keyevent HOME'); time.sleep(1.5); shell(f'am start -n {CH}/com.google.android.apps.chrome.Main'); time.sleep(.2 + (i % 5) * .3)
    way = ('input swipe 540 2396 540 1300 120', 'input tap 540 2380', 'input swipe 540 2396 540 1900 700', 'input keyevent APP_SWITCH')[i % 4]
    shell(way); ok('pause', way[6:])
for k, v in bad.items(): say(f'== {k}: frozen {sum(v)} of {len(v)}')
