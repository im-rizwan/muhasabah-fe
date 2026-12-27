"""Only the restart, with everything the phone can say about it."""
src = open('lab/trial.py').read(); exec(src[:src.index('if PLAIN:')])
def say(when):
    print('-----', when, shell('date').strip())
    print(shell(f'appops get {APP} | grep -E "GET_USAGE|SYSTEM_ALERT"')); print('running', shell(f'dumpsys activity services {APP} | grep -E "ServiceRecord|startForeground|isForeground"'))
    print(shell('logcat -d | grep -iE "pausetrial|W/pause| pause *:|PauseService|PauseReceiver|UsageStatsService" | grep -vE "ImeTracker|CoreBack|InputManager|GoogleInput" | tail -60'))
home(); launch(CH); check('before the restart', wait_pause()); home(); say('before')
shell('cmd appops write-settings'); time.sleep(3); adb('reboot'); time.sleep(25); adb('wait-for-device', t=200)
for _ in range(60):
    if shell('getprop sys.boot_completed').strip() == '1': break
    time.sleep(3)
time.sleep(30); adb('root'); time.sleep(3); adb('wait-for-device'); say('up'); shell('wm dismiss-keyguard; input keyevent MENU'); home(); time.sleep(2)
launch(CH); check('after the restart, clock left alone', wait_pause(12)); say('after'); shot('after')
home(); time.sleep(60); launch(CH); check('a minute later', wait_pause(12)); say('later')
print(shell('dumpsys usagestats | grep -iE "chrome" | tail -5')); print('\n'.join(results))
