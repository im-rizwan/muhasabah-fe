import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

const native = Platform.OS === 'android' ? requireOptionalNativeModule<{ setDark(dark: boolean): Promise<void> }>('SystemBars') : null;

/**
 * Android sets the icons on its own bars when a window opens and leaves them
 * so: after a switch between light and dark the buttons at the foot, and the
 * clock over an open form, would keep the old ones. This sets them in every
 * open window (modules/system-bars). iPhones follow by themselves.
 */
export function setSystemBarsDark(dark: boolean): void {
  native?.setDark(dark).catch(() => undefined);
}
