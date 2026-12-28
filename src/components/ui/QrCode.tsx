import makeCode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { makeStyles } from '@/theme';

/** The empty edge that a scanner needs around it, in squares. */
const EDGE = 4;
// Black on white in both themes: many scanners don't read a light code on a dark ground
const DARK = '#000000';
const LIGHT = '#ffffff';

/** Every dark square of a row that touches the next one is drawn as one, so no hairlines show between them. */
export function qrPath(text: string): { path: string; size: number } {
  const qr = makeCode(0, 'M');
  qr.addData(text, 'Alphanumeric');
  qr.make();
  const count = qr.getModuleCount();
  let path = '';
  for (let y = 0; y < count; y++) {
    for (let x = 0; x < count; x++) {
      if (!qr.isDark(y, x)) continue;
      const from = x;
      while (x + 1 < count && qr.isDark(y, x + 1)) x++;
      path += `M${from + EDGE} ${y + EDGE}h${x - from + 1}v1h-${x - from + 1}z`;
    }
  }
  return { path, size: count + 2 * EDGE };
}

/** A QR code. `text` is in capitals, digits and `:`. */
export function QrCode({ text, size, label }: { text: string; size: number; label: string }) {
  const styles = useStyles();
  const { path, size: squares } = useMemo(() => qrPath(text), [text]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} testID="qr-code" style={styles.card}>
      <Svg width={size} height={size} viewBox={`0 0 ${squares} ${squares}`}>
        <Path d={path} fill={DARK} />
      </Svg>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: LIGHT, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.line, overflow: 'hidden' },
}));
