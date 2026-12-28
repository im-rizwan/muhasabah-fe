#!/bin/sh
# Xcode runs this before it signs: the finished app, as it was built and tested, takes the place of the empty one.
set -e
from="$SRCROOT/app/$PLATFORM_NAME/Muhasabah.app"
to="$TARGET_BUILD_DIR/$WRAPPER_NAME"
if [ ! -f "$from/Muhasabah" ]; then
  echo "error: The app is missing next to this project. Unzip the whole download again, and open Muhasabah.xcodeproj from there."
  exit 1
fi
# Info.plist is Xcode's own: it has the name that belongs to your Apple account
rsync -a --delete --exclude /Info.plist --exclude /_CodeSignature --exclude /embedded.mobileprovision "$from/" "$to/"
# What a browser notes on a download would stop the signing
xattr -cr "$to"
if [ "$CODE_SIGNING_ALLOWED" != "NO" ] && [ -n "$EXPANDED_CODE_SIGN_IDENTITY" ]; then
  for part in "$to"/Frameworks/*; do
    [ -e "$part" ] || continue
    /usr/bin/codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" --timestamp=none --preserve-metadata=identifier,flags "$part"
  done
  # The second time, Xcode sees nothing new and leaves out its own signing. So the app never leaves here unsigned
  rights="$TARGET_TEMP_DIR/$WRAPPER_NAME.xcent"
  if [ -f "$rights" ]; then
    /usr/bin/codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" --timestamp=none --generate-entitlement-der --entitlements "$rights" "$to"
  elif [ "$EXPANDED_CODE_SIGN_IDENTITY" = "-" ]; then
    /usr/bin/codesign --force --sign - --timestamp=none "$to"
  else
    echo "error: Xcode has no signing for the app yet. In Signing & Capabilities, choose your name under Team. Then choose Product > Clean Build Folder, and press Play again."
    exit 1
  fi
fi
