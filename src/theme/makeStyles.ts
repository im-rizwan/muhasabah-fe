import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useTheme, type Theme } from './ThemeProvider';

/**
 * Themed StyleSheet factory: `const useStyles = makeStyles((t) => ({ ... }))`.
 * Styles are rebuilt only when the theme changes, so every value can come from
 * tokens without inline style objects.
 */
export function makeStyles<T extends StyleSheet.NamedStyles<T>>(factory: (theme: Theme) => T) {
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(factory(theme)), [theme]);
  };
}
