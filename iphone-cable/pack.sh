#!/bin/sh
# Makes the folder that goes to a Mac: this Xcode project with the finished app and its four parts in it.
#   iphone-cable/pack.sh <folder to make> <Muhasabah.app for iphoneos or -> [<Muhasabah.app for iphonesimulator>]
set -e
here="$(cd "$(dirname "$0")" && pwd)"
to="$1"; mkdir -p "$to/start" "$to/rights"
cp "$here/put-in.sh" "$to/"
cp "$here/start/main.m" "$here/start/part.m" "$to/start/"
cp "$here/Steps.txt" "$to/Steps.txt"
python3 "$here/project.py" "$to/Muhasabah.xcodeproj"
plain() { # <an Info.plist> <where it goes>: the names are Xcode's to fill in
  cp "$1" "$2"; plutil -convert xml1 "$2"
  plutil -replace CFBundleIdentifier -string '$(PRODUCT_BUNDLE_IDENTIFIER)' "$2"
  plutil -replace CFBundleExecutable -string '$(EXECUTABLE_NAME)' "$2"
  plutil -remove UIDeviceFamily "$2" 2>/dev/null || true
}
for one in "iphoneos:$2" "iphonesimulator:$3"; do
  app="${one#*:}"; sdk="${one%%:*}"; { [ -n "$app" ] && [ "$app" != - ]; } || continue
  mkdir -p "$to/app/$sdk/parts"
  ditto "$app" "$to/app/$sdk/Muhasabah.app"
  for part in "$to/app/$sdk/Muhasabah.app"/PlugIns/*.appex "$to/app/$sdk/Muhasabah.app"/Extensions/*.appex; do
    name="$(basename "$part" .appex)"
    [ -f "$to/start/$name.plist" ] || plain "$part/Info.plist" "$to/start/$name.plist"
    mv "$part" "$to/app/$sdk/parts/"
  done
  rmdir "$to/app/$sdk/Muhasabah.app/PlugIns" "$to/app/$sdk/Muhasabah.app/Extensions"
  [ -f "$to/start/Info.plist" ] || plain "$app/Info.plist" "$to/start/Info.plist"
done
# A name that tells it apart on the phone, and no address of its own: a link to Muhasabah is for the real one
plutil -replace CFBundleDisplayName -string 'Test Muhasabah' "$to/start/Info.plist"
plutil -remove CFBundleURLTypes "$to/start/Info.plist"
