"""Opens each screen of the preview build on the running emulator and takes its picture."""
import re, subprocess, sys, time, xml.etree.ElementTree as ET
from pathlib import Path
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
prefix = sys.argv[2] if len(sys.argv) > 2 else ''
import os
# SWITCH=yes|no: once the screen is open, the phone turns dark (yes) or light (no); BACK=1 does it behind another app
SWITCH, BACK = os.environ.get('SWITCH'), os.environ.get('BACK')
only = set(sys.argv[3].split(',')) if len(sys.argv) > 3 and sys.argv[3] else None
def adb(*a, **k): return subprocess.run(['adb', *a], capture_output=True, **k).stdout
def shell(c): return adb('shell', c)
def find(words):
    for _ in range(6):
        shell('uiautomator dump /sdcard/u.xml'); xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
        try: root = ET.fromstring(xml)
        except ET.ParseError: time.sleep(.5); continue
        for n in root.iter('node'):
            for key in ('content-desc', 'text'):
                if n.get(key, '').lower().startswith(words.lower()):
                    x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
                    if x2 > x1 and y2 > y1: return (x1 + x2) // 2, (y1 + y2) // 2
        time.sleep(.5)
size = re.findall(r'(\d+)x(\d+)', shell('wm size').decode())[-1]; W, H = map(int, size)
for line in Path('lab/shots.txt').read_text().splitlines():
    if not line or line.startswith('#'): continue
    name, query, taps = line.split('|')
    if only and name not in only: continue
    shell('am force-stop com.muhasabah.app; pm clear com.muhasabah.app')
    query = re.sub(r'go=(.*)', lambda m: 'go=' + re.sub(r'[?=&%@ ]', lambda c: '%%%02X' % ord(c[0]), m[1]), query)
    adb('shell', f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{query}' com.muhasabah.app")
    time.sleep(8 if 'go=' in query else 5.5)
    for step in filter(None, taps.split(';')):
        if step == 'swipe': shell(f'input swipe {W//2} {int(H*.75)} {W//2} {int(H*.25)} 400')
        elif step.startswith('tap:'):
            at = find(step[4:])
            if at: shell(f'input tap {at[0]} {at[1]}')
            else: print('no', step, 'on', name)
        time.sleep(3.5)
    if SWITCH:
        if BACK: shell('input keyevent KEYCODE_HOME'); time.sleep(1.5)
        shell(f'cmd uimode night {SWITCH}'); time.sleep(2.5)
        if BACK: shell('monkey -p com.muhasabah.app -c android.intent.category.LAUNCHER 1'); time.sleep(3)
    (out / f'{prefix}{name}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
    print(name, flush=True)
    if SWITCH: shell(f"cmd uimode night {'no' if SWITCH == 'yes' else 'yes'}")
