import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

/**
 * The User-Agent the backend turns into a device name for Signed-in devices
 * (muhasabah-backend/src/modules/auth/utils/device-name.ts):
 *
 *     Muhasabah/<appVersion> (<device>; <OS> <major version>)
 *     e.g. Muhasabah/1.0 (iPhone; iOS 18)  ->  "iPhone · iOS 18"
 *
 * The device is the family the designs show ("iPhone", "Android phone"),
 * not the exact model, so the string identifies the device as little as
 * possible. Browsers send their own User-Agent (it can't be set on web).
 *
 * api-issue-40 is resolved in the backend: it parses this format.
 */
export function deviceFamily(): string {
  const tablet = Device.deviceType === Device.DeviceType.TABLET;
  if (Platform.OS === 'ios') return tablet ? 'iPad' : 'iPhone';
  if (Platform.OS === 'android') return tablet ? 'Android tablet' : 'Android phone';
  return 'Device';
}

function osLabel(): string {
  const name = Platform.OS === 'ios' ? (Device.deviceType === Device.DeviceType.TABLET ? 'iPadOS' : 'iOS') : 'Android';
  const major = String(Device.osVersion ?? Platform.Version ?? '').split('.')[0];
  return major ? `${name} ${major}` : name;
}

/** e.g. "1.0"; the backend allows any non-space version string. */
function appVersion(): string {
  return Application.nativeApplicationVersion ?? '1.0';
}

export function buildUserAgent(): string | null {
  if (Platform.OS === 'web') return null;
  // The server's pattern disallows ";", "(" and ")" inside the parts
  const safe = (s: string) => s.replace(/[;()]/g, ' ').replace(/\s+/g, ' ').trim();
  return `Muhasabah/${safe(appVersion())} (${safe(deviceFamily())}; ${safe(osLabel())})`;
}

/**
 * How copy names this device: "Sign out of this iPhone" (screen 42). The
 * designs only show iPhone; on Android it reads "this phone" / "this tablet".
 */
export function thisDeviceName(): string {
  const family = deviceFamily();
  if (family === 'Android phone') return 'phone';
  if (family === 'Android tablet') return 'tablet';
  return family === 'Device' ? 'device' : family;
}
