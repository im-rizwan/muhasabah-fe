# Which pictures to take: light at the default text size, then dark, then a small phone with large text
android_passes() {
  adb shell cmd uimode night no
  python3 lab/android.py shots light-
  adb shell cmd uimode night yes
  python3 lab/android.py shots dark- welcome,sign-in,today,today-tapped,worship-dhikr,rhythm,plan-tasks,settings,open-sleep
  adb shell cmd uimode night no
  adb shell wm size 720x1280; adb shell wm density 320
  adb shell settings put system font_scale 1.5
  python3 lab/android.py shots small-large-text- welcome,welcome2,welcome3,sign-in,about,prayer-setup,today,today-long,today-scrolled,plan,plan-goals,add-routine,add-goal,add-task,today-details,worship,worship-dhikr,plan-tasks,rhythm,settings,adjust,worship-quran,worship-dhikr,growth-health,form-quran,form-study,form-study-typing,form-move-typing,skill
}
ios_passes() {
  xcrun simctl list devices available | grep -i iphone | head -20
  id=$(xcrun simctl list devices available | grep -E 'iPhone 1[67]( Pro)? \(' | head -1 | grep -oE '[0-9A-F-]{36}')
  xcrun simctl boot "$id" && xcrun simctl bootstatus "$id" -b
  xcrun simctl install booted "$1"
  xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100
  lab/ios.sh shots light- welcome,today,today-long,today-fajr,plan,plan-tasks,plan-goals,plan-start,worship,growth-health,open-quran,open-sleep,open-move,open-study,open-fasting,rhythm
  xcrun simctl ui booted appearance dark
  lab/ios.sh shots dark- today,plan,plan-goals,open-sleep,rhythm
  xcrun simctl ui booted appearance light
  xcrun simctl ui booted content_size accessibility-large
  lab/ios.sh shots large-text- welcome,today-long,plan,plan-goals,rhythm,worship-dhikr,worship-giving,growth-health,open-quran,open-move,open-study,open-sleep,lists,account,adjust
}
