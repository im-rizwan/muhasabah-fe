/**
 * Browser features jsdom lacks, so the web build's code can run under Jest.
 * `matchMedia` answers "no" (no reduced motion, light scheme) unless a test
 * sets `window.__mediaMatches`.
 */
if (typeof window !== 'undefined') {
  if (!window.matchMedia) {
    window.matchMedia = (query) => ({
      matches: Boolean(window.__mediaMatches && window.__mediaMatches[query]),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });
  }
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
  if (!window.scrollTo || String(window.scrollTo).includes('notImplemented')) window.scrollTo = () => {};
}

// Browsers throw when a style array reaches a DOM element (react-dom then sets style[0] = {...}); jsdom
// doesn't. Match the browser: an object written to an indexed property throws. jsdom's own bookkeeping writes
// property names (strings) there, which are kept as ordinary own properties.
if (typeof CSSStyleDeclaration !== 'undefined') {
  for (let i = 0; i < 8; i++) {
    Object.defineProperty(CSSStyleDeclaration.prototype, String(i), {
      configurable: true,
      get() {
        return undefined;
      },
      set(value) {
        if (value !== null && typeof value === 'object') {
          throw new TypeError("Failed to set an indexed property on 'CSSStyleDeclaration': Indexed property setter is not supported.");
        }
        Object.defineProperty(this, String(i), { value, writable: true, configurable: true, enumerable: true });
      },
    });
  }
}
