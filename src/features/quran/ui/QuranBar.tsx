import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { makeStyles } from '@/theme';

/** The top of every Quran screen: back, the title in the middle with a line under it, and one control at the end. */
export function QuranBar({ title, caption, onBack, onTitle, titleHint, end, line }: { title: string; caption?: string; onBack: () => void; /** The title opens something: a small arrow says so. */ onTitle?: () => void; titleHint?: string; end?: ReactNode; /** A hairline under it, where text runs beneath. */ line?: boolean }) {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const words = (
    <>
      <View style={styles.title}>
        <Text variant="headline" align="center" accessibilityRole={onTitle ? undefined : 'header'} numberOfLines={1} style={styles.shrink}>
          {title}
        </Text>
        {onTitle ? <Icon name="chevron-down" size={ARROW} color="inkMuted" /> : null}
      </View>
      {caption ? (
        <Text variant="caption" color="inkMuted" align="center" tabular>
          {caption}
        </Text>
      ) : null}
    </>
  );
  return (
    <View style={[styles.bar, { paddingTop: column.top ?? insets.top }, line && styles.line]}>
      <View style={[styles.row, column.wide && styles.wide]}>
        <IconButton icon="chevron-left" label="Back" onPress={onBack} />
        {onTitle ? (
          <Pressable accessibilityRole="button" accessibilityLabel={[title, caption].filter(Boolean).join(', ')} accessibilityHint={titleHint} onPress={onTitle} style={styles.middle}>
            {words}
          </Pressable>
        ) : (
          <View style={styles.middle}>{words}</View>
        )}
        {end ?? <View style={styles.end} />}
      </View>
    </View>
  );
}

const ARROW = 16;

const useStyles = makeStyles((t) => ({
  bar: { backgroundColor: t.colors.canvas, paddingBottom: t.space[2], paddingHorizontal: t.space[2] },
  line: { borderBottomWidth: 1, borderBottomColor: t.colors.line },
  row: { flexDirection: 'row', alignItems: 'center' },
  wide: { alignSelf: 'center', width: '100%', maxWidth: 680 },
  middle: { flex: 1, minHeight: t.size.targetMin, alignItems: 'center', justifyContent: 'center' },
  title: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  end: { width: t.size.targetMin },
}));
