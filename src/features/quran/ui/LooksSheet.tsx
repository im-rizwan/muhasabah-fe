import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { Sheet } from '@/components/ui/Sheet';
import { Stepper } from '@/components/ui/Stepper';
import { Switch } from '@/components/ui/Switch';
import { Text } from '@/components/ui/Text';
import { CountRow } from '@/features/shared/FormParts';
import { Ayah } from '@/quran/Ayah';
import { refText, type VerseRef } from '@/quran/places';
import type { Quran } from '@/quran/useQuran';
import { makeStyles } from '@/theme';
import { ARABIC_SIZES, arabicSize, useLooks, WORD_SIZES, wordSize } from '../looks';
import { creditLine } from './UnitView';
import { VerseWords } from './VerseWords';

/** "How it looks" (picture 06): every change is seen at once, on the verse someone was reading. */
export function LooksSheet({ visible, onClose, quran, verse }: { visible: boolean; onClose: () => void; quran: Quran; verse: VerseRef }) {
  const styles = useStyles();
  const { looks, change } = useLooks();
  const { credit } = quran.translation;
  return (
    <Sheet visible={visible} title="How it looks" onClose={onClose} size="large" solid>
      <Card tone="raised" style={styles.card}>
        <Ayah texts={quran.texts} surah={verse.surah} verse={verse.verse} size={arabicSize(looks)} />
        {looks.translated ? <VerseWords words={quran.translation.verses(verse.surah)[verse.verse - 1]!} size={wordSize(looks)} /> : null}
        <Text variant="caption" color="inkMuted">
          {looks.translated ? `${refText(verse)} · ${creditLine(credit)}` : refText(verse)}
        </Text>
      </Card>
      <View style={styles.rows}>
        <Row>
          <CountRow label="Arabic size">
            <Stepper label="Arabic size" value={looks.arabic} onChange={(arabic) => change({ arabic })} min={1} max={ARABIC_SIZES.length} lessWord="smaller" moreWord="larger" />
          </CountRow>
        </Row>
        <Row divider>
          <CountRow label="Translation size">
            <Stepper label="Translation size" value={looks.words} onChange={(words) => change({ words })} min={1} max={WORD_SIZES.length} disabled={!looks.translated} lessWord="smaller" moreWord="larger" />
          </CountRow>
        </Row>
        <Row divider>
          <Switch label="Show the translation" checked={looks.translated} onChange={(translated) => change({ translated })} style={styles.switch} />
        </Row>
      </View>
    </Sheet>
  );
}

function Row({ children, divider }: { children: ReactNode; divider?: boolean }) {
  const styles = useStyles();
  return <View style={[styles.row, divider && styles.divider]}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space[2] },
  rows: { backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  row: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  switch: { maxWidth: '100%' },
}));
