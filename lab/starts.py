"""Many starts with the phone's animations off, each with the app busy for 2.6 seconds at another moment: does Today ever open empty?"""
import subprocess, sys, time, re
from pathlib import Path
APP = 'com.muhasabah.app'; out = Path('shots'); out.mkdir(exist_ok=True)
def run(*a, t=90):
    try: return subprocess.run(a, capture_output=True, timeout=t).stdout
    except subprocess.TimeoutExpired: return b''
said = []
run('adb', 'shell', 'settings put global animator_duration_scale ' + sys.argv[1] + '; settings put global transition_animation_scale ' + sys.argv[1] + '; settings put global window_animation_scale ' + sys.argv[1])
for i in range(44):
    busy = '' if i < 16 else f'{400 + 150 * (i - 16)}' + ('.6500' if i % 2 else '')
    run('adb', 'shell', f'am force-stop {APP}')
    run('adb', 'shell', f"am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich&at=23:20&day=2026-12-14&busy={busy}' {APP}")
    time.sleep(25 if i == 0 else 12)
    png = run('adb', 'exec-out', 'screencap', '-p'); keep = len(png) < 200_000 or len(png) > 400_000 or i < 2; keep and (out / f'light-{i:02}-busy-{busy or "never"}.png').write_bytes(png)
    # An empty page is a small picture
    said.append(f'{i:02} busy at {busy or "never"}: {len(png) // 1024} KB, process {run("adb", "shell", "pidof " + APP).decode().strip() or "GONE"}, {time.strftime("%H:%M:%S")}'); print(said[-1], flush=True)
(out / 'marks.txt').write_text('\n'.join(said))
