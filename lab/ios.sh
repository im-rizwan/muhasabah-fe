#!/bin/bash
# The same on a simulator
APP=com.muhasabah.app; mkdir -p shots; R=shots/results.txt
id=$(xcrun simctl list devices available | grep -E 'iPhone 1[67]( Pro)? \(' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl boot "$id"; xcrun simctl bootstatus "$id" -b
xcrun simctl install booted ios/build/Build/Products/Release-iphonesimulator/Muhasabah.app
for run in 1 2; do
  xcrun simctl spawn booted defaults delete $APP lab 2>/dev/null
  xcrun simctl launch booted $APP -demo 'muhasabah://demo?data=rich'
  for i in $(seq 60); do xcrun simctl spawn booted defaults read $APP lab 2>/dev/null | grep -q '^END' && break; sleep 3; done
  echo "== start $run" >> $R; xcrun simctl spawn booted defaults read $APP lab >> $R
  xcrun simctl io booted screenshot shots/light-0$run-start.png
  xcrun simctl terminate booted $APP; sleep 2
done
xcrun simctl spawn booted defaults delete $APP lab; sleep 3
echo '== files' >> $R; python3 lab/files.py "$(xcrun simctl get_app_container booted $APP data)" >> $R
cp ~/Library/Logs/DiagnosticReports/Muhasabah* shots/ 2>/dev/null; for f in shots/Muhasabah*; do [ -f "$f" ] && mv "$f" "$f.txt"; done
cat $R; ! grep -q FAIL $R && grep -q END $R
