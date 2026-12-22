#!/bin/bash
# Opens each screen of the preview build on the booted simulator and takes its picture (no taps on iOS).
out=$1; prefix=$2; only=$3; mkdir -p "$out"
grep -v '^#' lab/shots.txt | while IFS='|' read -r name query taps; do
  [ -z "$name" ] && continue
  [ -n "$taps" ] && continue
  if [ -n "$only" ] && [[ ",$only," != *",$name,"* ]]; then continue; fi
  q=$(python3 -c "import re,sys;print(re.sub(r'go=(.*)',lambda m:'go='+re.sub(r'[?=&%@ ]',lambda c:'%%%02X'%ord(c[0]),m[1]),sys.argv[1]))" "$query")
  xcrun simctl terminate booted com.muhasabah.app >/dev/null 2>&1
  xcrun simctl launch booted com.muhasabah.app -demo "muhasabah://demo?$q" </dev/null >/dev/null
  sleep 6
  # SWITCH=dark|light: the phone changes its setting with the screen open, and back afterwards
  # (BACK=1: with the Settings app in front of it, as someone changing it would)
  [ -n "$BACK" ] && { xcrun simctl launch booted com.apple.Preferences </dev/null >/dev/null; sleep 3; }
  [ -n "$SWITCH" ] && { xcrun simctl ui booted appearance "$SWITCH" </dev/null; sleep 4; }
  [ -n "$BACK" ] && { xcrun simctl launch booted com.muhasabah.app </dev/null >/dev/null; sleep 3; }
  xcrun simctl io booted screenshot "$out/$prefix$name.png" </dev/null >/dev/null 2>&1
  [ -n "$SWITCH" ] && xcrun simctl ui booted appearance "$([ "$SWITCH" = dark ] && echo light || echo dark)" </dev/null
  echo "$name"
done
