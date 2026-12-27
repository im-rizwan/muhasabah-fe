import { Platform, Share, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { makeStyles } from '@/theme';

/** Letter by letter, so a screen reader doesn't make words of it. */
const spoken = (code: string) => code.split('-').map((group) => [...group].join(' ')).join(', ');

/**
 * On the phone it goes on through the system's own sheet: a password manager,
 * a note, a printer, or Copy. In a browser it is copied. False when they
 * closed the sheet, as far as the phone says, or it couldn't be copied.
 */
export async function handOver(code: string, name: string): Promise<boolean> {
  if (Platform.OS !== 'web') return Share.share({ message: code, title: name }).then(({ action }) => action !== Share.dismissedAction, () => false);
  try {
    await navigator.clipboard.writeText(code);
    toast.show({ message: 'Code copied', icon: 'check' });
    return true;
  } catch {
    toast.show({ message: 'Couldn’t copy it. Select the code and copy it yourself.', icon: 'alert' });
    return false;
  }
}

/**
 * A code to write down or to type on another device, in its groups of four.
 */
export function CodeCard({ code, name, save = true }: { code: string; name: string; save?: boolean }) {
  const styles = useStyles();
  const groups = code.split('-');
  return (
    <View style={styles.card}>
      <View accessible accessibilityLabel={`${name}: ${spoken(code)}`} style={styles.groups}>
        {groups.map((group, i) => (
          <Text key={i} selectable variant="title2" tabular style={styles.group}>
            {group}
          </Text>
        ))}
      </View>
      {save ? (
        <Button size="md" onPress={() => void handOver(code, name)}>
          {Platform.OS === 'web' ? 'Copy' : 'Save or copy'}
        </Button>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md, padding: t.space[5], gap: t.space[5], alignItems: 'center' },
  groups: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: t.space[4], rowGap: t.space[2] },
  group: { letterSpacing: 2 },
}));
