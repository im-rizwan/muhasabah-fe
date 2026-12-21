import { Platform } from 'react-native';

/** The first iOS whose tab bar and sheets carry Apple's Liquid Glass material. */
export const SYSTEM_GLASS_MIN_IOS = 26;

/** The major version from Platform.Version on iOS ("26.0.1" → 26); NaN when it can't be read. */
export function iosMajorVersion(version: string | number | undefined): number {
  if (typeof version === 'number') return Math.floor(version);
  return Number.parseInt(String(version ?? ''), 10);
}

/**
 * True when the app uses Apple's own tab bar and sheets, so the system's Liquid
 * Glass material comes from the system (design system: Platforms → iOS → Liquid
 * Glass): iPhone on iOS 26 or later. iPad, older iPhones, Android and web keep
 * the app's own capsule and sheet, unchanged.
 */
export function isSystemGlassPlatform(os: string, version: string | number | undefined, isPad: boolean): boolean {
  return os === 'ios' && !isPad && iosMajorVersion(version) >= SYSTEM_GLASS_MIN_IOS;
}

/** isSystemGlassPlatform for this device. Constant while the app runs. */
export function usesSystemGlass(): boolean {
  const isPad = Platform.OS === 'ios' && Platform.isPad === true;
  return isSystemGlassPlatform(Platform.OS, Platform.Version, isPad);
}
