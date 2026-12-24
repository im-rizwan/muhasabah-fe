import { screen } from '@testing-library/react-native';
import { coloursIn, followsBothWays, hex, namesOf, type Scheme } from './colours';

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
function turn(scheme: Scheme): void {
  (jest.requireMock('react-native/Libraries/Utilities/useColorScheme') as { turn: (s: Scheme) => void }).turn(scheme);
}

/** The places on screen that still show a colour of `scheme`: "View.style: line (#e2ddd2)". */
function leftFrom(scheme: Scheme): string[] {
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
    // React Navigation gives its own white to the system header, which no screen shows
    if (node.type === 'RNSScreenStackHeaderConfig' && node.props.hidden) continue;
    // The iPhone switch has a light knob in the dark too, as Apple's own
    if (node.props.testID === 'switch-knob') continue;
    // The logo keeps its own colours, and one of them is the light theme's accent
    if (node.props.testID === 'logo-back') continue;
    for (const [prop, value] of Object.entries(node.props)) {
      if (prop !== 'children') look(value, `${String(node.type)}${label ? ` "${label}"` : ''}.${prop}`);
    }
  }
  return [...left];
}

/** Turns the phone dark and light again under the open screen; nothing may keep the colours it had. */
export const expectColoursToFollow = (where: string): Promise<void> => followsBothWays(where, turn, leftFrom);
