/**
 * Every word of the pause itself, in one place, so it can be read as a whole.
 *
 * It asks and never tells off: no "again?", no "you've wasted", no count of how
 * often someone went on, and nothing about what Allah thinks of it. Worship is
 * offered and never the price of going on.
 */

/** What the phone's own settings list the app as. */
export const APP_NAME = 'Muhasabah';

export const PAUSE = {
  before: 'Before {app}',
  today: '{time} today',
  minutes: '{m} min',
  hours: '{h} h {m} min',
  onlyHours: '{h} h',
  leave: 'Leave it for now',
  open: 'Open {app}',
  openIn: 'Open {app} in {n}',
  rest: 'No more pauses today',
  /** Instead of the offer while a prayer is in and not logged. "Open" waits no longer for it, and no less. */
  prayer: { first: 'Pray first', prayed: 'I’ve prayed' },
  /** Once a limit is reached that they set themselves. */
  limit: {
    title: 'That’s the {time} of {app} you chose for today',
    body: 'It opens again tomorrow.',
    leave: 'Leave it until tomorrow',
    finish: 'Two minutes to finish something',
    lift: 'I need it today',
    liftIn: 'You can open it in {n}',
    lifted: 'Open {app} for today',
    soon: '{m} minutes left of {app} today',
    soonOne: 'One minute left of {app} today',
  },
} as const;

export const PRAYER = { in: '{prayer} is in', until: 'Until {time}', friday: 'It’s Friday' } as const;

export const BREATH = { in: 'Breathe in', out: 'Breathe out', body: 'Is this what you want right now?' } as const;

/** Under a dhikr or a verse. It has to stay true: going on never waits for either. */
export const INVITE = 'Only if you’d like to. You can go on either way.';

export const DHIKR = { of: '{n} of {times}', once: 'Tap when you’ve said it', done: 'Said', press: 'Count one' } as const;

/** What are you opening it for? Neither question has to be answered, and the answer isn't kept. */
export const ASK = {
  body: 'What are you opening it for?',
  reasons: [
    { label: 'To answer someone', line: ' to answer someone' },
    { label: 'To post something', line: ' to post something' },
    { label: 'Just to look', line: ' just to look' },
  ],
  tell: 'Tell me after',
  afters: [5, 15],
  line: '{m} minutes since you opened {app}{reason}',
} as const;

/** One thing of their own day, as a button on the pause. */
export const INSTEAD = { words: 'Or: {thing}', page: 'muhasabah:///today' } as const;

export const SEASON_BEGINS = 'Your pause before apps begins today, for {season}';

/** The iPhone's page. Its second button is pressed twice, because Apple's page can't count seconds. */
export const APPLE = {
  leave: PAUSE.leave,
  open: PAUSE.open,
  openFor: 'For {m} minutes',
  again: 'Press again to open {app}',
  prayFirst: PAUSE.prayer.first,
  prayed: PAUSE.prayer.prayed,
  limitTitle: 'That’s the time you chose for {app} today',
  limitBody: PAUSE.limit.body,
  limitLeave: PAUSE.limit.leave,
  limitLift: PAUSE.limit.lift,
  limitWait: 'Press it once more in a minute, and it opens for today.',
  soon: 'Five minutes left of an app you set a limit for',
} as const;

/** More of the iPhone's page before an app, when it comes through Shortcuts. */
export const SHORTCUT = {
  openYourself: 'Go back to {app}, or open it again. It opens at once now.',
  other: 'the app',
} as const;

export const NOTIFICATION = {
  channel: 'Pause before apps',
  about: 'Android asks for this while the pause is on. You can switch it off here, and the pause goes on working.',
  title: 'Pause before apps is on',
  body: 'Tap to change it or switch it off',
  page: 'muhasabah:///settings/pause',
} as const;
