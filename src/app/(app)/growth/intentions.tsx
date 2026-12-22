import { Redirect } from 'expo-router';
import { ALL_INTENTIONS_HREF } from '@/features/growth/intentions/ui/usePlan';

/** Intentions lived here before Plan had a tab of its own: an old link still opens them. */
export default function OldIntentions() {
  return <Redirect href={ALL_INTENTIONS_HREF} />;
}
