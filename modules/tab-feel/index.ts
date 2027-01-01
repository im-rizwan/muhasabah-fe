import { requireOptionalNativeModule } from 'expo';

export interface TabFeelNative {
  /** Feels along with the finger on Apple's tab bar from now on. False: there is no bar yet, so ask again. */
  start(): Promise<boolean>;
  /** The finger that has just lifted from the bar had glided from one tab to another: it wasn't a tap. */
  glided(): boolean;
}

/** iPhone only, for Apple's own tab bar (components/layout/SystemTabs). Null on Android, on the web and in tests. */
export const native = requireOptionalNativeModule<TabFeelNative>('MuhasabahTabFeel');
