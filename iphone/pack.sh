#!/bin/sh
# Makes the folder that goes to a Mac: this Xcode project with a finished app in it.
#   iphone/pack.sh <folder to make> <Muhasabah.app for iphoneos> [<Muhasabah.app for iphonesimulator>]
set -e
here="$(cd "$(dirname "$0")" && pwd)"
to="$1"; mkdir -p "$to/start"
cp -R "$here/Muhasabah.xcodeproj" "$here/put-in.sh" "$to/"
cp "$here/start/main.m" "$to/start/"
cp "$here/STEPS.txt" "$to/Steps.txt"
for one in "iphoneos:$2" "iphonesimulator:$3"; do
  app="${one#*:}"; [ -n "$app" ] || continue
  mkdir -p "$to/app/${one%%:*}"
  ditto "$app" "$to/app/${one%%:*}/Muhasabah.app"
done
# The app's own Info.plist, with the two names that Xcode fills in
plist="$to/start/Info.plist"
cp "$2/Info.plist" "$plist"
plutil -convert xml1 "$plist"
plutil -replace CFBundleIdentifier -string '$(PRODUCT_BUNDLE_IDENTIFIER)' "$plist"
plutil -replace CFBundleExecutable -string '$(EXECUTABLE_NAME)' "$plist"
# Xcode writes this one itself, from the project
plutil -remove UIDeviceFamily "$plist"
