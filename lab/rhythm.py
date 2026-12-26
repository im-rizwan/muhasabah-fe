"""How long Rhythm takes to show what was just logged, on a release build, and Today through an evening."""
import html, json, re, subprocess, time, datetime as dt, xml.etree.ElementTree as ET
from pathlib import Path
APP = 'com.muhasabah.app'
out = Path('shots'); out.mkdir(exist_ok=True)
n = 0
def adb(*a, t=60):
    try: return subprocess.run(['adb', *a], capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
def shell(c, t=60): return adb('shell', c, t=t).decode('utf8', 'ignore').replace('\r', '')
def shot(name):
    global n; n += 1
    (out / f'light-{n:02}-{name}.png').write_bytes(adb('exec-out', 'screencap', '-p')); print('shot', name, flush=True)
def nodes():
    shell('uiautomator dump /sdcard/u.xml'); xml = adb('exec-out', 'cat', '/sdcard/u.xml').decode('utf8', 'ignore')
    try: root = ET.fromstring(xml)
    except ET.ParseError: return []
    r = []
    for x in root.iter('node'):
        b = list(map(int, re.findall(r'\d+', x.get('bounds', '[0,0][0,0]'))))
        if b[2] > b[0] and b[3] > b[1]:
            for k in ('content-desc', 'text'):
                if x.get(k): r.append((x.get(k), (b[0] + b[2]) // 2, (b[1] + b[3]) // 2, b[3]))
    return r
def find(words, tries=8):
    for _ in range(tries):
        all_ = nodes()
        for same in (lambda t: t.lower() == words.lower(), lambda t: t.lower().startswith(words.lower())):
            for t, x, y, _b in all_:
                if same(t): return x, y
        time.sleep(.7)
def tap(words, tries=8):
    at = find(words, tries)
    print('tap', words, at, flush=True)
    if at: shell(f'input tap {at[0]} {at[1]}'); time.sleep(1)
    return bool(at)
def texts(): return [t for t, *_ in nodes()]
def clock(d): shell(d.strftime('date %m%d%H%M%Y.%S')); print('clock', shell('date').strip(), flush=True)
def lab_log(): return [l.split('[lab]')[1].strip() for l in shell('logcat -d -s ReactNativeJS:*').splitlines() if '[lab]' in l]
def until(words, secs=90):
    for _ in range(secs):
        found = [l for l in lab_log() if words in l]
        if found: return found[-1]
        time.sleep(1)
def start(q): shell(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?{q}' {APP}"); time.sleep(7)
said = []
def part(title): shell('logcat -c'); print('##', title, flush=True); said.append(f'\n## {title}')
def note(): said.extend(lab_log()); print('\n'.join(lab_log()), flush=True)
def press(at): shell(f'input tap {at[0]} {at[1]}')

adb('root'); time.sleep(4); adb('wait-for-device')
shell('settings put global auto_time 0; settings put global auto_time_zone 0; cmd alarm set-timezone Asia/Kolkata; setprop persist.sys.timezone Asia/Kolkata; settings put system screen_off_timeout 1800000')
for name, q in (('new', 'data=kept&slow=60'), ('new, a server that wakes up', 'data=kept&slow=20000'), ('a year', 'data=kept&year=1&slow=60')):
    shell(f'am force-stop {APP}; pm clear {APP}; cmd uimode night no'); clock(dt.datetime(2026, 12, 24, 23, 18)); part(name + ': first start')
    start(q); print(until('READY', 420), flush=True); time.sleep(3); note()
    shell(f'am force-stop {APP}'); part(name + ': opened again'); start(q); time.sleep(4); note()
    tab, today = find('Rhythm'), find('Today')
    rows = {p: find(p + ':') for p in ('Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha')}; print(rows, tab, today, flush=True)
    if name == 'new': shot('today-isha-open')
    part(name + ': four prayers, then Rhythm for the first time')
    for p in ('Fajr', 'Dhuhr', 'Asr', 'Maghrib'): press(rows[p])
    press(tab); time.sleep(6); note()
    if name == 'new': shot('rhythm-first')
    part(name + ': back, one more, Rhythm again'); press(today); time.sleep(2); shell('logcat -c'); press(rows['Isha']); press(tab); time.sleep(5); note()
    if name == 'new': press(today); time.sleep(2); shot('today-isha-logged'); press(tab); time.sleep(1)
    part(name + ': back, one taken away, two seconds, Rhythm again'); press(today); time.sleep(2); shell('logcat -c'); press(rows['Isha']); time.sleep(2); press(tab); time.sleep(5); note()
    press(today); time.sleep(1); press(rows['Isha']); time.sleep(4)
    part(name + ': back, one taken away, a wait, Rhythm again'); press(today); time.sleep(2); shell('logcat -c'); press(rows['Isha']); time.sleep(4); press(tab); time.sleep(5); note()
    if name == 'new':
        press(today); time.sleep(1); shell('cmd uimode night yes'); time.sleep(2); shot('today-isha-open-dark'); shell('cmd uimode night no')
        clock(dt.datetime(2026, 12, 25, 0, 30)); shell('input keyevent HOME'); time.sleep(2); shell(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1'); time.sleep(5); shot('today-after-midnight')
        clock(dt.datetime(2026, 12, 25, 13, 0)); shell('input keyevent HOME'); time.sleep(2); shell(f'monkey -p {APP} -c android.intent.category.LAUNCHER 1'); time.sleep(5); shot('today-friday-noon')
    if name == 'a year':
        worship = find('Worship'); press(worship); time.sleep(3); shot('worship-two-days'); tap('Earlier days'); shot('worship-earlier')
        day = [t for t in texts() if re.match(r'\w{3} 2[01] December', t)]; tap(day[0] if day else 'Mon 21'); time.sleep(1); shot('worship-earlier-day'); tap('Earlier'); time.sleep(1); shot('worship-week-before')
        shell('cmd uimode night yes'); time.sleep(2); shot('worship-dark'); shell('cmd uimode night no')
        start('go=/prayer-times'); time.sleep(4); shot('prayer-times')
# Does a circle always fill? Taps in quick succession, Rhythm, and back, again and again
shell('cmd uimode night no')
for scale in (0, 1):
    shell(f'settings put global animator_duration_scale {scale}')
    for i in range(9):
        shell(f'am force-stop {APP}'); start('data=kept'); time.sleep(3)
        rows = {p: find(p + ':') for p in ('Fajr', 'Dhuhr', 'Asr', 'Maghrib')}; tab, today = find('Rhythm'), find('Today')
        for at in rows.values():
            if at: press(at)
        press(tab); time.sleep(4); press(today); time.sleep(2); shot(f'circles-{scale}-{i}')
        said.append(f'circles {scale} {i}: ' + '; '.join(t for t in texts() if re.match(r'(Fajr|Dhuhr|Asr|Maghrib|Isha): ', t)))
Path('shots/marks.txt').write_text('\n'.join(said))
