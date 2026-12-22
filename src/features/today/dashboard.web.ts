import { useWindowDimensions } from 'react-native';

/**
 * guide 1, Web, Today dashboard: at expanded width the day's prayers sit
 * beside the rest of the day (5 and 7 of 12 columns). The columns need about
 * 840px of content to keep the prayer rows and the day's arc readable, which
 * after the side menu (240) and the page's space-16 margins is a 1200px window;
 * narrower windows keep one column, capped at content-max.
 */
const TWO_COLUMNS_FROM = 1200;

export function useTodayColumns(): boolean {
  return useWindowDimensions().width >= TWO_COLUMNS_FROM;
}
