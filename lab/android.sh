#!/bin/bash
# Two starts of the self-test, then every file of the app and the log
APP=com.muhasabah.app; mkdir -p shots; R=shots/results.txt
adb root; sleep 4; adb wait-for-device
for run in 1 2; do
  adb logcat -c; adb shell am start -W -a android.intent.action.VIEW -d 'muhasabah:///?data=rich' $APP
  for i in $(seq 60); do adb logcat -d -s ReactNativeJS:* | grep -q '\[lab\] END' && break; sleep 3; done
  echo "== start $run" >> $R; adb logcat -d -s ReactNativeJS:* | grep '\[lab\]' | sed 's/.*\[lab\] //' >> $R
  adb exec-out screencap -p > shots/light-0$run-start.png
  adb logcat -d | grep -v '\[lab\]' | grep -c LEAKMARKzebra | sed 's/^/readable in the log: /' >> $R
  adb shell am force-stop $APP; sleep 2
done
adb shell "tar -cf /sdcard/app.tar /data/data/$APP 2>/dev/null"; adb pull /sdcard/app.tar /tmp/app.tar; mkdir -p /tmp/app; tar -xf /tmp/app.tar -C /tmp/app; echo '== files' >> $R; python3 lab/files.py /tmp/app >> $R
adb logcat -d | grep -iE 'muhasabah|ReactNative|AndroidRuntime' | tail -300 > shots/logcat.txt
cat $R; ! grep -q FAIL $R && grep -q END $R
