"""How often the switch that opens Android's own page is drawn as off though it's on: as it was, with the
background animation resting, and with that page opened a moment later."""
import os, re, struct, subprocess, time
from pathlib import Path
APP = 'com.muhasabah.app'; out = Path('shots'); out.mkdir(exist_ok=True); lines = []
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def say(l): lines.append(l); print(l, flush=True); (out / 'results.txt').write_text('\n'.join(lines) + '\n')
def row(label='Pause before these apps'):
    shell('rm -f /sdcard/u.xml; uiautomator dump /sdcard/u.xml'); x = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
    for m in re.finditer(r'<node [^>]*>', x):
        if f'content-desc="{label}"' in m[0]:
            b = list(map(int, re.findall(r'\d+', re.search(r'bounds="([^"]*)"', m[0])[1]))); return b, 'checked="true"' in m[0]
def drawn(b):
    """Is the track in the accent (#2C5C57 or close) at its right end?"""
    raw = adb('exec-out', 'screencap'); w, h = struct.unpack('<II', raw[:8]); head = len(raw) - w * h * 4; y = (b[1] + b[3]) // 2; n = 0
    for x in range(b[0], b[2]):
        r, g, bl = raw[head + (y * w + x) * 4:][:3]; n += r < 80 and 70 < g < 120 and 60 < bl < 115
    return n > 20, n
adb('root'); time.sleep(3); adb('wait-for-device'); print(adb('install', '-r', 'apk/app-release.apk', t=200))
shell('settings put system screen_off_timeout 1800000'); shell(f'appops set {APP} GET_USAGE_STATS allow; appops set {APP} SYSTEM_ALERT_WINDOW ignore')
shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&go=%2Fsettings%2Fpause-apps' {APP}"); time.sleep(20)
def page(way): shell(f"am start -a android.intent.action.VIEW -d 'muhasabah:///settings/pause?try={way}' {APP}"); time.sleep(4)
b = None
for name in ('Chrome', 'YouTube'):
    r = row(name) or row(name + ', ') 
    if r and not b: b = r[0]; shell(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}'); time.sleep(1)
print('chosen', b); (out / 'light-01-apps.png').write_bytes(adb('exec-out', 'screencap', '-p'))
end = time.time() + 900; n = 1
for turn in range(4):
    for way in ('old', 'rest', 'seen'):
        for back in ('page', 'back'):
            for _ in range(2):
                if time.time() > end: break
                page(way); r = row()
                if not r: say(f'{way} no switch'); n += 1; (out / f'light-{n:02}-none.png').write_bytes(adb('exec-out', 'screencap', '-p')); continue
                b, on = r; tap = lambda: shell(f'input tap {(b[0] + b[2]) // 2} {(b[1] + b[3]) // 2}')
                if on: tap(); time.sleep(1.5)
                tap(); time.sleep(3)
                if back == 'page': page(way)
                else: shell('input keyevent BACK'); time.sleep(3)
                r = row(); d, px = drawn(r[0]) if r else (None, 0)
                say(f'{way} {back} on={r and r[1]} drawn={d} ({px})')
                if r and r[1] != d: n += 1; (out / f'light-{n:02}-{way}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
for way in ('old', 'rest', 'seen'):
    of = [l for l in lines if l.startswith(way + ' ') and 'on=True' in l]; say(f'== {way}: drawn wrongly {sum("drawn=False" in l for l in of)} of {len(of)}')
