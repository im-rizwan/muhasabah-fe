import { act, screen } from '@testing-library/react-native';
import { settle } from './app';
import { coloursIn, hex, namesOf, type Scheme } from './colours';

/**
 * Turning the phone dark, or light again, while a screen is open: every
 * colour on it has to change with it. The light and the dark theme share no
 * colour, so one that is still there afterwards was worked out once and kept.
 *
 * Every walk and every "tap everything" press goes through here, so a new
 * screen, form or component is covered without a line of its own. What this
 * can't see is a phone that is told the new colour and doesn't draw it;
 * eslint.config.js bans the one prop known to cause that (android_ripple).
 */
/** The system changes its setting, as the phone reports it to an open app. */
export async function turn(scheme: Scheme): Promise<void> {
  await act(async () => {
    (jest.requireMock('react-native/Libraries/Utilities/useColorScheme') as { turn: (s: Scheme) => void }).turn(scheme);
  });
  await settle();
}

/** The places on screen that still show a colour of `scheme`: "View.style: line (#e2ddd2)". */
export function leftFrom(scheme: Scheme): string[] {
  const names = namesOf(scheme);
  const left = new Set<string>();
  const look = (value: unknown, where: string, depth = 0): void => {
    if (typeof value === 'string') {
      for (const c of coloursIn(value)) if (names.has(c)) left.add(`${where}: ${names.get(c)} (${c})`);
    } else if (value && typeof value === 'object' && depth < 6) {
      const { type, payload } = value as { type?: unknown; payload?: unknown };
      // An element passed as a prop (a RefreshControl): what it was given, not React's own notes about it
      if ('$$typeof' in value) return look((value as unknown as { props: unknown }).props, where, depth + 1);
      // A colour as react-native-svg hands it to the phone: { type: 0, payload: 0xaarrggbb }
      if (type === 0 && typeof payload === 'number') look(hex((payload >>> 0) & 0xffffff), where);
      else for (const v of Object.values(value)) look(v, where, depth + 1);
    }
  };
  for (const node of screen.container.queryAll((n) => typeof n.type === 'string')) {
    const label = node.props.accessibilityLabel ?? node.props.testID;
    for (const [prop, value] of Object.entries(node.props)) {
      if (prop !== 'children') look(value, `${String(node.type)}${label ? ` "${label}"` : ''}.${prop}`);
    }
  }
  return [...left];
}

/** Turns the phone dark and light again under the open screen; nothing may keep the colours it had. */
export async function expectColoursToFollow(where: string): Promise<void> {
  // The check can see the screen's colours at all
  expect([where, leftFrom('light').length]).not.toEqual([where, 0]);
  await turn('dark');
  expect([`${where}, turned dark`, leftFrom('light')]).toEqual([`${where}, turned dark`, []]);
  await turn('light');
  expect([`${where}, turned light`, leftFrom('dark')]).toEqual([`${where}, turned light`, []]);
}
