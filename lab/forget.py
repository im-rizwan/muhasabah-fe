"""Signing out on a real Android: what is left in the app's own files (security review, 95)."""
import subprocess, time, re
from pathlib import Path
from urllib.parse import quote
APP = 'com.muhasabah.app'; out = Path('shots'); out.mkdir(exist_ok=True); said = []; n = 0
def run(*a, t=90):
    try: return subprocess.run(a, capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
sh = lambda c: run('adb', 'shell', c).decode(errors='replace')
def say(*a): said.append(' '.join(map(str, a))); print(said[-1], flush=True); (out / 'files.txt').write_text('\n'.join(said))
def shot(name):
    global n; n += 1; (out / f'light-{n:02}-{name}.png').write_bytes(run('adb', 'exec-out', 'screencap', '-p'))
def go(name, page, fresh=True, wait=9):
    if fresh: sh(f'am force-stop {APP}')
    sh(f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&at=14:00&day=2026-12-14&go={quote(page, safe='')}' {APP}"); time.sleep(wait); shot(name)
def tap(text, last=False, scrolls=8):
    for _ in range(scrolls + 1):
        sh('uiautomator dump /sdcard/ui.xml'); xml = sh('cat /sdcard/ui.xml')
        found = [m for m in re.finditer(r'<node [^>]*>', xml) if re.search(rf'(?:text|content-desc)="{text}"', m[0])]
        if found:
            x1, y1, x2, y2 = map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', found[-1 if last else 0][0]).groups())
            if y2 < 2250: sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}'); time.sleep(3); return True
        sh('input swipe 540 1700 540 700 300'); time.sleep(1.5)
    say('NOT FOUND', text); return False
DIR = f'/data/data/{APP}/files/mmkv'
def files(when):
    """MMKV writes how much is in a file beside it, in the .crc, 28 bytes in. What isn't zero in the file itself is counted too."""
    say('==', when)
    for f in sh(f'ls {DIR}').split():
        if f.endswith('.crc'): continue
        used = sh(f'od -An -tu4 -j28 -N4 {DIR}/{f}.crc').strip()
        rest = run('adb', 'exec-out', f'cat {DIR}/{f}'); say(f'{f}: {used} bytes in use, {sum(1 for b in rest if b)} of {len(rest)} bytes not zero')
run('adb', 'root'); time.sleep(5); run('adb', 'wait-for-device')
go('first', '/today', wait=25); go('rhythm', '/rhythm'); go('dhikr', '/worship?section=dhikr'); [(sh('input tap 540 900'), time.sleep(.3)) for _ in range(5)]; shot('counted'); go('today', '/today')
files('after a day of use')
go('account', '/account', wait=8); tap('Sign out'); shot('asks'); tap('Sign out', last=True, scrolls=0); time.sleep(6); shot('signed-out')
files('signed out')
sh(f'am force-stop {APP}'); time.sleep(1); files('and the app closed')
