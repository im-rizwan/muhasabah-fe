import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { Config } from '@/constants/config';
import { space } from '@/theme';
import { Button } from './Button';
import type { IconName } from './Icon';
import { Notice } from './Notice';
import { Text } from './Text';

/** What a row says of a thing that only the phone app has. */
export const IN_THE_PHONE_APP = 'In the phone app';
const GET = 'Get the phone app';

export interface PhoneOnlyProps {
  /** With a title it's a notice, for a page of its own; without one it's a quiet line where the thing would be. */
  title?: string;
  icon?: IconName;
  /** What the phone app does, and what can be done here instead. */
  children: ReactNode;
}

/**
 * On the website, in the place of something that only the phone app can do, so nobody looks for it in vain. It doesn't
 * say where to get the app until `Config.phoneAppUrl` is set, once the apps are in the stores.
 */
export function PhoneOnly({ title, icon, children }: PhoneOnlyProps) {
  const get = Config.phoneAppUrl ? () => void Linking.openURL(Config.phoneAppUrl).catch(() => undefined) : undefined;
  if (title) {
    return (
      <Notice icon={icon} title={title} actionLabel={get && GET} onAction={get}>
        {children}
      </Notice>
    );
  }
  return (
    <View style={{ gap: space[1], alignItems: 'flex-start' }}>
      <Text variant="caption" color="inkMuted">
        {children}
      </Text>
      {get ? (
        <Button variant="quiet" size="sm" onPress={get}>
          {GET}
        </Button>
      ) : null}
    </View>
  );
}
