/**
 * Every word of screen time that isn't on a page of its own, in one place, so it can be read as a whole.
 *
 * It asks and never tells off: no "again?", no "you've wasted", no count of how
 * often someone went on, and nothing about what Allah thinks of it. Worship is
 * offered and never the price of going on.
 */

/** What the phone's own settings list the app as. */
export const APP_NAME = 'Muhasabah';

/** What this is called, everywhere: in Settings, under Quick, on the website and in the notification. */
export const FEATURE = 'Screen time';
/** Its line where it stands in a list. */
export const FEATURE_LINE = 'How long you use your phone';
export const FEATURE_LINE_IPHONE = 'Asks you before an app opens';

/** Its place on Today: before it is set up, on an iPhone, and on the website, where it can't work. */
export const TODAY = {
  android: { title: 'How long are you on your phone?', words: 'See it here, and choose which apps ask you before they open. It all stays on this phone.', action: 'Take a look' },
  iphone: { title: 'Do you open some apps without thinking?', words: `${APP_NAME} can ask you first. Then you choose.`, action: 'Take a look', none: 'An iPhone doesn’t tell apps how long you use it, so there’s no time here.' },
  web: { title: 'This is in the phone app', words: `A browser can’t see how long you use your phone. On Android, ${APP_NAME} shows it and helps with the apps that take too much. On an iPhone with iOS 26 or later, it can ask you before an app opens.` },
} as const;

/** The page before an app. */
export const PAUSE = {
  opening: 'You’re opening {app}',
  today: '{time} today so far',
  minutes: '{m} min',
  hours: '{h} h {m} min',
  onlyHours: '{h} h',
  ask: 'Do you want to open {app} now?',
  leave: 'No, not now',
  open: 'Yes, open it',
  openIn: 'You can open it in {n} seconds',
  openInOne: 'You can open it in 1 second',
  /** In an example, before anyone chose an app. */
  other: 'the app',
  /** Comes first while a prayer is in and not logged. Going on waits no longer for it, and no less. */
  prayer: { first: 'Pray first', prayed: 'I’ve prayed', open: 'Open {app}', example: 'It’s time for Isha' },
  /** Once the time is over that they chose themselves. */
  /** Where the phone doesn't let us leave the app for them. */
  stay: {
    home: 'Now go to your home screen',
    homeBody: 'Your phone doesn’t let us close {app} for you. Swipe up from the bottom, or press the home button.',
    change: 'Now open Muhasabah',
    changeBody: 'Your phone doesn’t let us open it from here. Go to your home screen and tap Muhasabah. The right page is ready there.',
    back: 'Back',
  },
  limit: {
    body: '{app} opens again tomorrow.',
    close: 'Close {app}',
    more: '10 more minutes',
    change: 'Change or turn off this limit',
    page: 'muhasabah:///settings/pause',
    soon: '{m} minutes of {app} left today',
    soonOne: '1 minute of {app} left today',
  },
} as const;

/** "Your 30 minutes for today are over", "Your 1 hour for today is over". */
export const LIMIT_TITLE = { many: 'Your {time} for today are over', one: 'Your {time} for today is over' } as const;

export const PRAYER = { in: 'It’s time for {prayer}' } as const;

/** Under a dhikr. It has to stay true: going on never waits for it. */
export const DHIKR = { once: 'Once, if you’d like to', times: '{n} times, if you’d like to' } as const;

/** Apple's page before an app (only in a build with Apple's Screen Time). Its second button is pressed twice, because it can't count seconds. */
export const APPLE = {
  question: 'Do you want to open this now?',
  leave: PAUSE.leave,
  open: PAUSE.prayer.open,
  openFor: 'For {m} minutes',
  again: 'Press again to open {app}',
  prayFirst: PAUSE.prayer.first,
  prayed: PAUSE.prayer.prayed,
  limitTitle: 'Your time for {app} today is over',
  limitBody: 'It opens again tomorrow.',
  limitLeave: 'Close it',
  limitLift: 'I need it today',
  limitWait: 'Press it once more in a minute, and it opens for today.',
  soon: '5 minutes left of an app you gave a limit',
} as const;

/** More of the iPhone's page before an app, when it comes through Shortcuts. */
export const SHORTCUT = {
  openYourself: 'Go back to {app}, or open it again. It opens at once now.',
  closed: '{app} stays closed for now',
  home: 'Swipe up to go to your home screen.',
} as const;

export const NOTIFICATION = {
  channel: FEATURE,
  about: 'Android asks for this while Muhasabah looks after your apps. You can switch it off here, and it goes on working.',
  title: `${FEATURE} is on`,
  body: 'Tap to change it or turn it off',
  page: 'muhasabah:///settings/pause',
} as const;
