import { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { IconButton } from '@/components/ui/IconButton';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { SearchField } from '@/components/ui/SearchField';
import { Text } from '@/components/ui/Text';
import { goBackOr } from '@/features/navigation';
import { searchHref } from '@/features/quran/routes';
import { makeStyles } from '@/theme';
import { goInstead } from './go';
import type { Place } from './places';
import { findPlaces } from './search';
import { usePlaces } from './useWho';

const PlaceRow = ({ place }: { place: Place }) => <ListRow icon={place.icon} title={place.title} subtitle={place.line} chevron onPress={() => goInstead(place.href)} />;

/**
 * Find (/find): everything in the app on one page, and one field that takes
 * the person's own words for it. What they type stays on the device and isn't
 * kept. From any words they can go on to look for them in the Quran.
 */
export function FindScreen() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const { fontScale } = useWindowDimensions();
  const groups = usePlaces();
  const [typed, setTyped] = useState('');
  const words = typed.trim();
  const found = useMemo(() => findPlaces(groups, words), [groups, words]);
  return (
    <KeyboardAwareScrollView
      style={styles.scroll}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}
    >
      <View style={styles.titleRow}>
        <Text variant="title1" accessibilityRole="header" style={styles.title}>
          Find
        </Text>
        {/* With the web's side menu, Find is a place of its own, with nothing to close back to */}
        {column.wide ? null : <IconButton icon="close" label="Close" onPress={() => goBackOr('/today')} />}
      </View>
      <SearchField label="What are you looking for?" placeholder={fontScale > 1.3 ? 'Any word' : 'What are you looking for?'} value={typed} onChangeText={setTyped} autoFocus onSubmitEditing={(e) => {
          // What stands in the field: a quick return comes before the list has caught up
          const [first] = findPlaces(groups, e.nativeEvent.text.trim());
          if (first) goInstead(first.href);
        }} />
      {words ? (
        <>
          <Text variant="caption" color="inkMuted" accessibilityLiveRegion="polite" style={styles.said}>
            {found.length ? `${found.length} ${found.length === 1 ? 'place' : 'places'}` : `Nothing here is called “${words}”. Try another word for it.`}
          </Text>
          {found.length ? (
            <ListGroup>
              {found.map((p) => (
                <PlaceRow key={p.id} place={p} />
              ))}
            </ListGroup>
          ) : null}
          <ListGroup>
            <ListRow icon="quran" title={`Search the Quran for “${words}”`} chevron onPress={() => goInstead(searchHref(words))} />
          </ListGroup>
        </>
      ) : (
        groups.map((g) => (
          <ListGroup key={g.id} title={g.title}>
            {g.places.map((p) => (
              <PlaceRow key={p.id} place={p} />
            ))}
          </ListGroup>
        ))
      )}
    </KeyboardAwareScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6] },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: t.size.targetMin, gap: t.space[4] },
  title: { flexShrink: 1 },
  said: { paddingHorizontal: t.space[1], marginBottom: -t.space[3] },
}));
