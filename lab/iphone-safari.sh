# Safari on a simulated iPhone: GitHub's Macs draw nothing in their own Safari, so the look comes from here.
id=$(xcrun simctl list devices available | grep -E 'iPhone 1[67]( Pro)? \(' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl boot "$id" && xcrun simctl bootstatus "$id" -b > /dev/null
i=0; look() { i=$((i + 1)); xcrun simctl openurl "$id" "http://localhost:8123$2"; sleep "${3:-9}"; xcrun simctl io "$id" screenshot "shots/iphone-$i-$1.png" > /dev/null 2>&1; }
look warm '/today?reset=1' 45
look today '/today?reset=1&data=rich&at=15:50&theme=light'; look full '/today?reset=1&data=long&at=15:50&theme=light'; look plan '/plan?section=routine&reset=1&data=rich&at=15:50&theme=light'
look back '/today?reset=1&data=before&at=15:50&theme=light'; look new '/plan?section=routine&reset=1&data=fresh&at=10:50&theme=light'; look dark '/today?reset=1&data=rich&at=20:50&theme=dark'
