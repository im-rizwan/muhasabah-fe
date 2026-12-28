import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AyahCard } from '@/components/ui/AyahCard';
import { Icon } from '@/components/ui/Icon';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { isHovered, usePressFade } from '@/components/web/hover';
import { copyText, shareText } from '@/features/quran/share';
import type { Hadith } from '@/hadith/day';
import { makeStyles } from '@/theme';
import { useHadithShown } from '../shown';
import { HADITH_SOURCE, HADITH_TITLE, hadithToShare, referenceOf } from '../words';

/**
 * The hadith of the day on Today: its translation, who recorded it and its grading. A press opens it with its Arabic.
 * Never shortened: only hadith that fit are in the list (scripts/hadith/pack.mjs).
 */
export function HadithToday({ hadith }: { hadith: Hadith }) {
  const styles = useStyles();
  const fade = usePressFade();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.section}>
      <SectionTitle>{HADITH_TITLE}</SectionTitle>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${hadith.english} ${referenceOf(hadith)}`}
        accessibilityHint="Opens it with its Arabic"
        onPress={() => setOpen(true)}
        style={(s) => [styles.card, fade, (s.pressed || isHovered(s)) && styles.pressed]}
      >
        <Text variant="quote">{hadith.english}</Text>
        <View style={styles.foot}>
          <Text variant="caption" color="inkMuted" style={styles.reference}>
            {referenceOf(hadith)}
          </Text>
          <Icon name="chevron-right" size={16} color="inkMuted" />
        </View>
      </Pressable>
      <HadithSheet visible={open} hadith={hadith} onClose={() => setOpen(false)} />
    </View>
  );
}

/** The whole of it, on a solid sheet: the Arabic, the translation, where it is from, and what can be done with it. */
function HadithSheet({ visible, hadith, onClose }: { visible: boolean; hadith: Hadith; onClose: () => void }) {
  const styles = useStyles();
  const show = useHadithShown((s) => s.show);
  // Taken off Today once the sheet is gone: the sheet stands in what goes
  const hide = useRef(false);
  const after = () => {
    if (!hide.current) return;
    hide.current = false;
    show(false);
    toast.show({ message: 'Hidden from Today. Settings brings it back', action: 'Undo', onAction: () => show(true) });
  };
  return (
    <Sheet visible={visible} title={HADITH_TITLE} solid size="large" onClose={onClose} onClosed={after}>
      <View style={styles.sheet}>
        <AyahCard arabic={hadith.arabic} translation={hadith.english} reference={referenceOf(hadith)} translator={HADITH_SOURCE} />
        <ListGroup>
          <ListRow
            chevron={false}
            icon="copy"
            title="Copy"
            subtitle="Arabic, translation and where it is from"
            onPress={() => {
              onClose();
              void copyText(hadithToShare(hadith)).then((ok) => toast.show({ message: ok ? 'Hadith copied' : 'Couldn’t copy it' }));
            }}
          />
          <ListRow
            chevron={false}
            icon="share"
            title="Share"
            onPress={() => {
              onClose();
              void shareText(hadithToShare(hadith)).then((how) => how !== 'shared' && toast.show({ message: how === 'copied' ? 'Hadith copied, to paste where you like' : 'Couldn’t share it' }));
            }}
          />
          <ListRow
            chevron={false}
            icon="eye-off"
            title="Hide from Today"
            onPress={() => {
              hide.current = true;
              onClose();
            }}
          />
        </ListGroup>
      </View>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[2] },
  // Solid, with nothing behind the words
  card: { gap: t.space[3], padding: t.space[4], backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.line, borderRadius: t.radius.md },
  pressed: { backgroundColor: t.colors.surfaceSunken },
  foot: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  reference: { flex: 1, minWidth: 0 },
  sheet: { gap: t.space[4] },
}));
