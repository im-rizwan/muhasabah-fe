import { adding } from '../adding';

jest.mock('@/ledger/here', () => ({ keep: {} }));

const own = { due: '2027-01-06T10:00:00.000Z', own: true as const };
it.each([
  ['a phone with its key', { standing: 'open', hasKey: true, apart: null }, 'now', 'now'],
  ['a phone that started again today', { standing: 'open', hasKey: true, apart: own }, 'now', 'now'],
  ['a phone that started again and has no new key yet', { standing: 'open', hasKey: false, apart: { due: own.due } }, 'later', 'phone'],
  ['a browser', { standing: 'open', hasKey: false, apart: null }, null, 'phone'],
  ['a browser that started again', { standing: 'open', hasKey: false, apart: own }, null, 'phone'],
  ['a device that is locked', { standing: 'locked', hasKey: false, apart: null }, null, null],
] as const)('%s', (_name, state, phone, web) => {
  if (phone) expect(adding(state, false)).toBe(phone);
  expect(adding(state, true)).toBe(web);
});
