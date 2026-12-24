import { coloursIn, followsBothWays, namesOf, type Scheme } from './colours';

/**
 * scheme.ts for the web build: the computer turns dark, or light again, under
 * an open page, and nothing on it may keep the colours it had. A colour is in
 * an element's own attributes or in the class react-native-web wrote for it.
 */
const DARK = '(prefers-color-scheme: dark)';
const COLOURED = ['style', 'fill', 'stroke', 'color', 'stop-color'];

function turn(scheme: Scheme): void {
  (window as unknown as { __turnMedia: (query: string, matches: boolean) => void }).__turnMedia(DARK, scheme === 'dark');
}

/** What each class sets, from the page's own style sheets. */
function classRules(): Map<string, string> {
  const rules = new Map<string, string>();
  const read = (list: CSSRuleList) => {
    for (const rule of Array.from(list)) {
      if ('cssRules' in rule) read((rule as CSSGroupingRule).cssRules);
      const own = /^\.([\w-]+)$/.exec((rule as CSSStyleRule).selectorText ?? '');
      if (own?.[1]) rules.set(own[1], `${rules.get(own[1]) ?? ''}${(rule as CSSStyleRule).style.cssText};`);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) read(sheet.cssRules);
  return rules;
}

function leftFrom(scheme: Scheme): string[] {
  const names = namesOf(scheme);
  const rules = classRules();
  const left = new Set<string>();
  // The switch has a light knob in the dark too, as on iPhone, and the logo keeps its own colours
  for (const el of Array.from(document.body.querySelectorAll('*:not([data-testid="switch-knob"], [data-testid="logo-back"])'))) {
    const said = [...COLOURED.map((a) => el.getAttribute(a) ?? ''), ...Array.from(el.classList, (c) => rules.get(c) ?? '')];
    const label = el.getAttribute('aria-label') ?? el.getAttribute('data-testid');
    for (const text of said) {
      for (const c of coloursIn(text)) if (names.has(c)) left.add(`${el.tagName.toLowerCase()}${label ? ` "${label}"` : ''}: ${names.get(c)} (${c})`);
    }
  }
  return [...left];
}

/** Turns the page dark and light again; nothing may keep the colours it had. */
export const expectColoursToFollow = (where: string): Promise<void> => followsBothWays(where, turn, leftFrom);
