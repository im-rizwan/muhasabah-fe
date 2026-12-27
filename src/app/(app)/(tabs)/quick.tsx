import { Redirect } from 'expo-router';
import { FIND_HREF } from '@/features/quick/go';

/**
 * Apple's tab bar needs a route behind every item. Quick's item never opens it
 * (SystemTabs): a press brings up the sheet. An address of its own leads to
 * Find, which has all of it on a page.
 */
export default function Quick() {
  return <Redirect href={FIND_HREF} />;
}
