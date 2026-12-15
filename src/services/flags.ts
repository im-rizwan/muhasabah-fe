import { secureStorage } from './secure-storage';

const WELCOME_SEEN_KEY = 'muhasabah.welcomeSeen';

/** Welcome is shown once; later launches go Opening → Sign in or Today (flows.md, Step 0). */
export const welcomeFlag = {
  seen: async () => (await secureStorage.get(WELCOME_SEEN_KEY)) === '1',
  markSeen: () => secureStorage.set(WELCOME_SEEN_KEY, '1'),
};
