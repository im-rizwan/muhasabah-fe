#!/bin/sh
# Xcode runs this last in each target, before it signs: what was built and tested takes the place of the empty one.
set -e
if [ "$WRAPPER_EXTENSION" = "app" ]; then from="$SRCROOT/app/$PLATFORM_NAME/$WRAPPER_NAME"; else from="$SRCROOT/app/$PLATFORM_NAME/parts/$WRAPPER_NAME"; fi
to="$TARGET_BUILD_DIR/$WRAPPER_NAME"
if [ ! -f "$from/$EXECUTABLE_NAME" ]; then
  echo "error: The app is missing next to this project. Unzip the whole download again, and open Muhasabah.xcodeproj from there."
  exit 1
fi
# Info.plist is Xcode's own, and so are the four parts in PlugIns and Extensions, which it has signed by now
rsync -a --delete --exclude /Info.plist --exclude /_CodeSignature --exclude /embedded.mobileprovision --exclude /PlugIns --exclude /Extensions "$from/" "$to/"
# What a browser notes on a download would stop the signing
xattr -cr "$to"
if [ "$CODE_SIGNING_ALLOWED" != "NO" ] && [ -n "$EXPANDED_CODE_SIGN_IDENTITY" ]; then
  for part in "$to"/Frameworks/*; do
    [ -e "$part" ] || continue
    /usr/bin/codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" --timestamp=none --preserve-metadata=identifier,flags "$part"
  done
  # The second time, Xcode sees nothing new and leaves out its own signing. So nothing leaves here unsigned
  rights="$TARGET_TEMP_DIR/$FULL_PRODUCT_NAME.xcent"
  if [ -f "$rights" ]; then
    /usr/bin/codesign --force --sign "$EXPANDED_CODE_SIGN_IDENTITY" --timestamp=none --generate-entitlement-der --entitlements "$rights" "$to"
  elif [ "$EXPANDED_CODE_SIGN_IDENTITY" = "-" ]; then
    /usr/bin/codesign --force --sign - --timestamp=none "$to"
  fi
  # Without that file Xcode is about to make it, and signs this itself afterwards
fi
