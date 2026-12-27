import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { native, type RemindersStatus } from '../../../modules/reminders';
import { CHANNELS } from './words';

/** Reminders can come from this device at all: the phone app, not the web. */
export const canRemind = native !== null;

/** Enough late ones that it's the phone's doing and not a single long sleep. */
const LATE_OFTEN = 3;

/** What stands between the settings and a reminder: nothing, the phone's own switch for all or some of them, or battery saving. */
export type PhoneTrouble = 'blocked' | 'some' | 'late' | null;

/** The kinds switched off in the phone's settings, as it names them there. */
export const blockedKinds = (status: RemindersStatus | null): string[] => CHANNELS.filter((c) => status?.blockedChannels?.includes(c.id)).map((c) => c.name);

export function troubleOf(status: RemindersStatus | null): PhoneTrouble {
  if (!status) return null;
  if (!status.allowed) return 'blocked';
  if (blockedKinds(status).length) return 'some';
  return status.late >= LATE_OFTEN ? 'late' : null;
}

/** Asked again on every return to the page: the person may just have changed it in the phone's settings. */
export function usePhoneStatus(): { status: RemindersStatus | null; refresh: () => void } {
  const [status, setStatus] = useState<RemindersStatus | null>(null);
  const refresh = useCallback(() => {
    void native?.status().then(setStatus, () => undefined);
  }, []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

const ANDROID_ASKS_FROM = 33;

/**
 * The phone's own question, asked only after someone chose reminders here,
 * because an iPhone lets an app ask once. False when notifications stay off.
 */
export async function askPhone(): Promise<boolean> {
  if (!native) return false;
  try {
    if (Platform.OS === 'ios') return (await native.requestPermission?.()) ?? false;
    if (Number(Platform.Version) >= ANDROID_ASKS_FROM) {
      return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)) === PermissionsAndroid.RESULTS.GRANTED;
    }
    return (await native.status()).allowed;
  } catch {
    return false;
  }
}

export const openPhoneSettings = () => void native?.openNotificationSettings();
export const openBattery = () => void native?.openBatterySettings?.();
export const openAlarms = () => void native?.openAlarmSettings?.();
