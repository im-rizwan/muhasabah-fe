import { requireOptionalNativeModule } from 'expo';
import { findNodeHandle, Platform, type View } from 'react-native';

const native = Platform.OS === 'android' ? requireOptionalNativeModule<{ setDark(dark: boolean): Promise<void>; keepEdgeSwipes?(view: number): Promise<void> }>('SystemBars') : null;

/**
 * Android sets the icons on its own bars when a window opens and leaves them
 * so: after a switch between light and dark the buttons at the foot, and the
 * clock over an open form, would keep the old ones. This sets them in every
 * open window (modules/system-bars). iPhones follow by themselves.
 */
export function setSystemBarsDark(dark: boolean): void {
  native?.setDark(dark).catch(() => undefined);
}

/**
 * A swipe that begins on this view, or in the page's margin beside it, is the
 * view's own, also at the very edge of the screen, where Android's back swipe would take it and close the app.
 * Android allows it for a strip up to 200 high. iPhones have no such swipe on
 * a page that has nothing behind it.
 */
export function keepEdgeSwipes(view: View | null): void {
  const handle = native?.keepEdgeSwipes && view ? findNodeHandle(view) : null;
  if (handle !== null) native?.keepEdgeSwipes?.(handle).catch(() => undefined);
}
