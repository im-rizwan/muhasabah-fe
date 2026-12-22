# Which pictures to take: light at the default text size, then dark, then a small phone with large text
android_passes() {
  L=welcome,sign-in,about,prayer-setup,today,today-scrolled,today-details,worship,worship-quran,worship-dhikr,surah,growth,growth-health,plan,plan-tasks,plan-goals,plan-start,start-edit,rhythm,rhythm-scrolled,rhythm-day,add-routine,add-goal,add-task,form-quran,form-study,form-sleep,task-details,settings,profile,lists,prayer-times,adjust,skill
  F=today,today-scrolled,plan-tasks,plan-start,worship,rhythm,form-quran,task-details,settings,prayer-setup
  adb shell cmd uimode night no;  SWITCH=yes python3 lab/android.py shots dark-switched- $L
  SWITCH=yes BACK=1 python3 lab/android.py shots dark-switched-back- today-scrolled,plan-tasks,form-quran
  adb shell cmd uimode night yes; python3 lab/android.py shots dark-fresh- $L
  SWITCH=no python3 lab/android.py shots light-switched- $F
  adb shell cmd uimode night no;  python3 lab/android.py shots light-fresh- $F
}
ios_passes() {
  xcrun simctl list devices available | grep -i iphone | head -20
  id=$(xcrun simctl list devices available | grep -E 'iPhone 1[67]( Pro)? \(' | head -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl boot "$id" && xcrun simctl bootstatus "$id" -b
  xcrun simctl install booted "$1"
  xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100
S=today,plan-tasks,plan-start,worship,rhythm,settings,open-quran,open-sleep
  SWITCH=dark lab/ios.sh shots dark-switched- $S
  xcrun simctl ui booted appearance dark
  lab/ios.sh shots dark-fresh- $S
  SWITCH=light lab/ios.sh shots light-switched- $S
  xcrun simctl ui booted appearance light
  lab/ios.sh shots light-fresh- $S
  xcrun simctl ui booted content_size accessibility-large
  lab/ios.sh shots large-text- open-sleep,open-study
}
