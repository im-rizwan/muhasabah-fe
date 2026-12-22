# Which pictures to take: light at the default text size, then dark, then a small phone with large text
android_passes() {
  L=today,today-scrolled,plan-tasks,worship,form-quran,settings
  adb shell cmd uimode night no;  SWITCH=yes python3 lab/android.py shots dark-switched- $L
  adb shell cmd uimode night yes; python3 lab/android.py shots dark-fresh- $L
  SWITCH=no python3 lab/android.py shots light-switched- $L
  adb shell cmd uimode night no;  python3 lab/android.py shots light-fresh- $L
}
ios_passes() {
  xcrun simctl list devices available | grep -i iphone | head -20
  id=$(xcrun simctl list devices available | grep -E 'iPhone 1[67]( Pro)? \(' | head -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl boot "$id" && xcrun simctl bootstatus "$id" -b
  xcrun simctl install booted "$1"
  xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100
  lab/ios.sh shots light- open-quran,open-sleep,open-study
  xcrun simctl ui booted appearance dark
  lab/ios.sh shots dark- open-quran
  xcrun simctl ui booted appearance light
  xcrun simctl ui booted content_size accessibility-large
  lab/ios.sh shots large-text- plan,open-sleep
}
