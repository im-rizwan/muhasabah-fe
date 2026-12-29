import { View } from 'react-native';
import { Icon } from '@/components/ui/Icon';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import type { PauseStatus, PhoneApp } from '../../../../modules/pause';
import { notedOf } from '../health';

const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' });

/** What the phone allows, whether our part runs, and what it did at the last few openings. One picture of it says what is wrong. */
export function WorkingSheet({ visible, status, chosen, apps, onClose }: { visible: boolean; status: PauseStatus; chosen: Record<string, string>; apps: readonly PhoneApp[]; onClose: () => void }) {
  const styles = useStyles();
  const checks: [boolean, string][] = [
    [status.use, 'Your phone tells us which app is open'],
    [status.over, 'Our page may come in front of an app'],
    [status.running, status.running && status.looked ? `It’s running. It last looked at ${clock(status.looked)}` : 'It’s running'],
    [status.background && !status.restricted, 'It may run in the background'],
  ];
  const noted = notedOf(status.noted, chosen);
  const saw = apps.find((a) => a.id === status.saw)?.name ?? (status.saw ? 'Muhasabah or your home screen' : null);
  return (
    <Sheet visible={visible} size="large" title="Is it working?" onClose={onClose}>
      <View style={styles.list}>
        {checks.map(([ok, words]) => (
          <View key={words} style={styles.row} accessible accessibilityLabel={`${words}: ${ok ? 'yes' : 'no'}`}>
            <Icon name={ok ? 'check' : 'close'} color={ok ? 'accentInk' : 'danger'} />
            <Text style={styles.words}>{ok ? words : `Not yet: ${words[0]!.toLowerCase()}${words.slice(1)}`}</Text>
          </View>
        ))}
      </View>
      {saw ? <Text color="inkMuted">{`The last app it saw open: ${saw}, at ${clock(status.sawAt)}.`}</Text> : null}
      <SectionTitle>What it did last</SectionTitle>
      {noted.length ? (
        <View style={styles.list}>
          {noted.map(({ at, name, did }) => (
            <View key={at} accessible>
              <Text>{`${clock(at)}  ${name}`}</Text>
              <Text variant="caption" color="inkMuted">
                {did}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text color="inkMuted">Nothing yet. Open one of the apps you chose, then come back here.</Text>
      )}
      {status.trouble ? <Text variant="caption" color="inkMuted">{`For the maker of this app: ${status.trouble}`}</Text> : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  words: { flex: 1 },
}));
