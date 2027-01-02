import { View } from 'react-native';
import { makeStyles } from '@/theme';

const LINE = 10;

/** One of the two kinds of routine, for the cards that explain them: a line that goes on, and a shorter one that is on beside it for a while. */
export function KindPicture({ kind }: { kind: 'always' | 'beside' }) {
  const styles = useStyles();
  return (
    <View style={styles.picture} aria-hidden importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      <View style={styles.main} />
      {kind === 'beside' ? <View style={styles.other} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  picture: { gap: t.space[1] },
  main: { height: LINE, borderRadius: LINE / 2, backgroundColor: t.colors.accent },
  other: { height: LINE, width: '45%', marginLeft: '28%', borderRadius: LINE / 2, backgroundColor: t.colors.dawn },
}));
