import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Platform,
  useColorScheme,
  type AccessibilityChangeEventName,
} from 'react-native';
import { Easing } from 'react-native-reanimated';
import {
  colors,
  duration,
  easing,
  layout,
  radius,
  shadows,
  size,
  space,
  type ThemeId,
} from './tokens.generated';

export interface Theme {
  id: ThemeId;
  /** True for the dark theme: status bar text, keyboards and pickers follow it. */
  isDark: boolean;
  colors: (typeof colors)[ThemeId];
  shadows: (typeof shadows)[ThemeId];
  space: typeof space;
  radius: typeof radius;
  size: typeof size;
  layout: typeof layout;
  /**
   * Durations in ms. Under reduced motion every duration is 0 except opacity
   * fades, which drop to duration-fast (tokens.json: duration.note).
   */
  duration: typeof duration;
  /** Reanimated easing functions built from the tokens' cubic-bezier points. */
  easing: { standard: ReturnType<typeof Easing.bezier>; exit: ReturnType<typeof Easing.bezier> };
  /** System reduced-motion setting: ambient motion stops, entrances become instant. */
  reduceMotion: boolean;
}

const easingFns = {
  standard: Easing.bezier(...easing.standard),
  exit: Easing.bezier(...easing.exit),
};

export function buildTheme(id: ThemeId, reduceMotion = false): Theme {
  return {
    id,
    isDark: id === 'dark',
    colors: colors[id],
    shadows: shadows[id],
    space,
    radius,
    size,
    layout,
    duration,
    easing: easingFns,
    reduceMotion,
  };
}

const ThemeContext = createContext<Theme>(buildTheme('light'));

/** Subscribes to a boolean accessibility setting. */
function useAccessibilitySetting(
  read: (() => Promise<boolean>) | undefined,
  event: AccessibilityChangeEventName | undefined
): boolean {
  const [value, setValue] = useState(false);
  useEffect(() => {
    if (!read || !event) return undefined;
    let active = true;
    read()
      .then((v) => active && setValue(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener(event, (v: boolean) => setValue(v));
    return () => {
      active = false;
      sub.remove();
    };
  }, [read, event]);
  return value;
}

// The contrast theme follows iOS Increase Contrast and Android high-contrast
// text (principles: Colour). Web has no equivalent hook here.
const readContrast =
  Platform.OS === 'ios'
    ? AccessibilityInfo.isDarkerSystemColorsEnabled
    : Platform.OS === 'android'
      ? AccessibilityInfo.isHighTextContrastEnabled
      : undefined;
const contrastEvent =
  Platform.OS === 'ios'
    ? ('darkerSystemColorsChanged' as const)
    : Platform.OS === 'android'
      ? ('highTextContrastChanged' as const)
      : undefined;

interface ThemeProviderProps {
  children: ReactNode;
  /** Forces a theme, for previews and tests. Normally the system setting decides. */
  override?: ThemeId;
}

export function ThemeProvider({ children, override }: ThemeProviderProps) {
  const scheme = useColorScheme();
  const highContrast = useAccessibilitySetting(readContrast, contrastEvent);
  const reduceMotion = useAccessibilitySetting(
    AccessibilityInfo.isReduceMotionEnabled,
    'reduceMotionChanged'
  );

  // tokens.json has one high-contrast theme, so the contrast setting takes
  // precedence over dark mode: every text pair in it reaches 7:1.
  const id: ThemeId = override ?? (highContrast ? 'contrast' : scheme === 'dark' ? 'dark' : 'light');
  const theme = useMemo(() => buildTheme(id, reduceMotion), [id, reduceMotion]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
