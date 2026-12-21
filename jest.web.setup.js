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
