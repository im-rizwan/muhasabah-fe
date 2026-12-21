import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { pageTitle } from './page-title';

/**
 * Names the browser tab after the page ("Prayer times · Muhasabah"), so tabs,
 * history and bookmarks say where they lead, and screen readers announce the
 * page on arrival. Runs after the navigator, so its title wins.
 */
export function WebPageTitle(): null {
  const pathname = usePathname();
  useEffect(() => {
    const title = pageTitle(pathname);
    // Twice: once now, and once after the navigator sets its own title for the screen
    document.title = title;
    const timer = setTimeout(() => {
      document.title = title;
    }, 0);
    return () => clearTimeout(timer);
  }, [pathname]);
  return null;
}
