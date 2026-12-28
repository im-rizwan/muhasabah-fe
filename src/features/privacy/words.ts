import { Platform } from 'react-native';
import { Config } from '@/constants/config';

/**
 * What the app promises about privacy, in one place, so that every screen says
 * the same and nothing more than is true (security-review/STAGE-13.md, "What
 * may be said"). The promise is about what a person logs. It never says that
 * we know nothing: `SEEN` names what the server does hold.
 *
 * "End-to-end encrypted" isn't said yet: it waits for the security review
 * (words.test.ts keeps it out).
 */
const web = Platform.OS === 'web';

/** Where it is locked, before anything is sent. */
const HERE = web ? 'in your browser' : 'on your phone';

export const PRIVACY = {
  /** The last opening page, right above "Create account". True in a browser too, where the page itself comes from us (WEB_IS_WEAKER). */
  title: 'What you log is yours alone',
  promise: `It’s locked ${HERE} before it’s sent, and we don’t have the key. Of what you log, only locked boxes reach us.`,
  /** The row in Settings. */
  row: 'Only you can read what you log',
  /** Under the title of the page behind it. */
  page: `Only you can read what you log. It’s locked ${HERE} before it’s sent, and the Muhasabah team doesn’t have the key.`,
} as const;

/** What nobody but the person can read. Everything in the vault's records (ENCRYPTION.md, Records). */
export const LOCKED = [
  { icon: 'salah', title: 'Everything you log', subtitle: 'Prayers, Quran, dhikr, fasts, giving, sleep, food, study, tasks and notes' },
  { icon: 'today', title: 'Your routine and goals', subtitle: 'Your intentions, lists and excused days too' },
  { icon: 'family', title: 'Who you are', subtitle: 'Your name, age and city' },
] as const;

/** What the server and the services the app asks do learn. */
export const SEEN = [
  { icon: 'mail', title: 'Your email address', subtitle: Config.termsVersion ? 'And the day you made your account and agreed to the Terms' : 'And the day you made your account' },
  { icon: 'globe', title: 'When your devices connect', subtitle: 'What kind of device it is, and roughly where from' },
  { icon: 'lock', title: 'How much is locked', subtitle: 'And when it’s sent, never what’s inside' },
  { icon: 'location', title: 'A place you look up', subtitle: 'A map service gets the city or your location, without your account' },
] as const;

/** On a browser the page itself comes from our server, and that has to be said. */
export const WEB_IS_WEAKER = 'A web page comes fresh from our server each time you open it. So your entries are best protected in the phone app.';
