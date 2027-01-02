import { View } from 'react-native';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';
import { lines } from '../iphone';
import type { PauseSettings } from '../settings';
import { APPLE } from '../words';

const named = (words: string) => words.replace('{app}', 'Instagram');

/** What Apple's page before an app will say. Only Apple can show the page itself, so this is a picture of its words. */
export function ApplePage({ settings }: { settings: Pick<PauseSettings, 'offer' | 'dhikr' | 'words'> }) {
  const styles = useStyles();
  const line = lines(settings)[0];
  return (
    <View style={styles.section}>
      <SectionTitle>What it will say</SectionTitle>
      <View style={styles.page} accessible>
        <Text variant="title2" style={styles.middle}>
          {named(APPLE.ask)}
        </Text>
        {line ? (
          <Text color="inkMuted" style={styles.middle}>
            {line}
          </Text>
        ) : null}
        <View style={styles.leave}>
          <Text variant="label" color="onAccent">
            {APPLE.leave}
          </Text>
        </View>
        <Text variant="label" color="accentInk">
          {named(APPLE.open)}
        </Text>
      </View>
      <Text variant="caption" color="inkMuted">
        Instagram is only an example. Apple decides how the page is laid out.
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  page: { alignItems: 'center', gap: t.space[4], padding: t.space[6], borderRadius: t.radius.lg, borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.canvas },
  middle: { textAlign: 'center' },
  leave: { alignSelf: 'stretch', alignItems: 'center', paddingVertical: t.space[3], borderRadius: t.radius.full, backgroundColor: t.colors.accent },
}));
