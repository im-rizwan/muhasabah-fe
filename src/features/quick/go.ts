import { router, type Href } from 'expo-router';
import { TABS } from '@/components/layout/tabs';

export const FIND_HREF = '/find' as const;

const isTab = (href: Href) => TABS.some((t) => String(href).split(/[?#]/)[0] === `/${t.id}`);

/** From a page that lies over the tabs, which it leaves behind: Back then goes to where they were before looking. */
export function goInstead(href: Href): void {
  if (isTab(href)) router.dismissTo(href);
  else router.replace(href);
}
