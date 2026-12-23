import type { ComponentProps } from 'react';
import { TextField } from '@/components/ui/TextField';

/** Where a code is typed or pasted. Dashes, spaces and small letters are all fine; nothing is remembered by the keyboard. */
export function CodeField(props: Omit<ComponentProps<typeof TextField>, 'autoCapitalize'>) {
  return <TextField autoCapitalize="characters" autoCorrect={false} autoComplete="off" spellCheck={false} importantForAutofill="no" textContentType="none" returnKeyType="go" {...props} />;
}
