import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export interface ShortcutsNative {
  /** One was pressed: take() says which. */
  addListener(event: 'onPress', listener: () => void): EventSubscription;
  /** The one pressed last, once ("qibla"). Null when none is waiting. */
  take(): Promise<string | null>;
}

/** iPhone only: Android opens a shortcut's address itself. Null there, on the web and in tests. */
export const native = requireOptionalNativeModule<ShortcutsNative>('MuhasabahShortcuts');
