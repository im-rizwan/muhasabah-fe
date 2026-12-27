"""The further ideas on an emulator, each switched on by hand on the page and then tried."""
src = open('lab/trial.py').read(); exec(src[:src.index('if PLAIN:')])
def down(n=1):
    for _ in range(n): shell('input swipe 540 1700 540 700 300'); time.sleep(.8)
def word(secs):
    end = time.time() + secs
    while time.time() < end:
        if shell('dumpsys window windows | grep -E "Window #.* pause}"').strip(): return True
        time.sleep(.5)
    return False
def runs(): return 'PauseService' in shell(f'dumpsys activity services {APP}')
def day(d): home(); clock(d); top()
def opened(name):
    home(); time.sleep(1); launch(CH); ok = wait_pause(9); time.sleep(1.5); t = still(); shot(name); print(name, ok, t); return ok, t
day('2026-12-28 10:00:00')
tap('What you’re opening it for', scroll=6); time.sleep(1); shot('chosen')
ok, t = opened('ask'); check('it asks what for, and after how long', ok and 'What are you opening it for?' in t and 'To answer someone' in t and '5 min' in t, str(t))
tap('To answer someone'); tap('5 min'); shot('answered'); time.sleep(4); tap('Open Chrome'); check('and opens', front()[0] == CH, str(front()))
ok = word(60); shot('told'); check('then says when the time has come', ok)
top(); tap('Offer something from my day', scroll=8); time.sleep(1); shot('settings-1')
day('2026-12-28 10:30:00'); ok, t = opened('instead'); check('a thing of their own day', 'Or: Walk, 20 minutes' in t, str(t))
tap('Or: Walk'); time.sleep(4); shot('instead-went'); check('which opens the day', front()[0] == APP and not paused(), str(front()))
top(); tap('At night', scroll=8); time.sleep(1); shot('settings-2')
day('2026-12-29 14:00:00'); home(); launch(CH); check('by day, no pause', not wait_pause(6)); home()
day('2026-12-29 22:10:00'); ok, t = opened('night'); check('at night, a pause', ok)
top(); tap('All day', scroll=8)
tap('A line on Today', scroll=9); time.sleep(1)
day('2026-12-30 19:30:00'); home(); launch(CH); wait_pause(); time.sleep(7); tap('Open Chrome'); time.sleep(65); home(); top(); t = texts(); shot('evening'); check('the evening’s line', any('on Chrome today' in x for x in t), str([x for x in t if 'today' in x.lower()]))
day('2027-01-21 10:00:00'); t = []
for _ in range(4): t += texts(); down()
shot('calm'); check('after three weeks it asks whether it’s needed', 'Do you still need this?' in t, str([x for x in t if 'usual day' in x])); top()
tap('Keep it', scroll=6); time.sleep(1); check('and is quiet once answered', not find('Do you still need this?', 1))
tap('Ramadan', scroll=9); time.sleep(2); shot('season-chosen'); t = texts(); check('for Ramadan, with its days', any(x.startswith('From 8 February') for x in t), str([x for x in t if x.startswith('From')]))
home(); time.sleep(2); check('nothing runs before it', not runs())
launch(CH); check('and no pause comes', not wait_pause(6)); home()
print(shell('dumpsys alarm | grep -B2 -A6 pause.SEASON | head -20'))
clock('2027-02-08 07:59:00'); shell('input keyevent WAKEUP'); ok = word(100); shot('begins')
if not ok:  # an inexact alarm may be held back for some minutes
    clock('2027-02-08 09:01:00'); ok = word(90); shot('begins-late')
check('it says when it begins', ok); time.sleep(4); check('and runs from then on, by itself', runs())
ok, t = opened('in-season'); check('with a pause', ok)
home(); clock('2027-03-10 09:00:00'); time.sleep(6); check('it ends by itself', not runs())
top(); down(); shot('season-over'); check('and says so', bool(find('Ramadan is over', 2)))
crash = shell(f'logcat -d -b crash | grep -A12 {APP}'); check('no crash', not crash.strip(), crash[:300])
froze = subprocess.run(['grep', '-aE', 'ANR in', '/tmp/all.txt'], capture_output=True, text=True).stdout; check('never frozen', APP not in froze, froze[:300])
print('\n'.join(results)); raise SystemExit(any(r.startswith('FAIL') for r in results))
