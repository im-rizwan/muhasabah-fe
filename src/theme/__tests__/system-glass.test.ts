import { Platform } from 'react-native';
import { iosMajorVersion, isSystemGlassPlatform, usesSystemGlass } from '../system-glass';

describe('isSystemGlassPlatform', () => {
  it.each([
    ['ios', '26.0', false, true],
    ['ios', '26', false, true],
    ['ios', '26.2.1', false, true],
    ['ios', '27.0', false, true],
    ['ios', 26, false, true],
    ['ios', '18.6', false, false],
    ['ios', '25.9', false, false],
    ['ios', '26.0', true, false], // iPad keeps the capsule and the app's own sheet
    ['ios', undefined, false, false],
    ['ios', '', false, false],
    ['android', 36, false, false],
    ['android', '26', false, false],
    ['web', '', false, false],
  ] as const)('%s %p (iPad %p) → %p', (os, version, isPad, expected) => {
    expect(isSystemGlassPlatform(os, version, isPad)).toBe(expected);
  });
});

it('reads the major iOS version', () => {
  expect(iosMajorVersion('26.0.1')).toBe(26);
  expect(iosMajorVersion(18.5)).toBe(18);
  expect(iosMajorVersion(undefined)).toBeNaN();
});

describe('usesSystemGlass on this device', () => {
  const original = { OS: Platform.OS, Version: Platform.Version, isPad: (Platform as { isPad?: boolean }).isPad };
  function setPlatform(os: string, version: string | number, isPad = false) {
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    Object.defineProperty(Platform, 'Version', { value: version, configurable: true });
    Object.defineProperty(Platform, 'isPad', { value: isPad, configurable: true });
  }
  afterEach(() => setPlatform(original.OS, original.Version, original.isPad));

  it('is on for an iPhone on iOS 26', () => {
    setPlatform('ios', '26.1');
    expect(usesSystemGlass()).toBe(true);
  });
  it('is off for an iPad on iOS 26', () => {
    setPlatform('ios', '26.1', true);
    expect(usesSystemGlass()).toBe(false);
  });
  it('is off for an iPhone on iOS 18', () => {
    setPlatform('ios', '18.6');
    expect(usesSystemGlass()).toBe(false);
  });
  it('is off on Android, whatever its version number', () => {
    setPlatform('android', 36);
    expect(usesSystemGlass()).toBe(false);
  });
});
