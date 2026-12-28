import { CameraView } from 'expo-camera';
import { View } from 'react-native';
import { makeStyles } from '@/theme';

/**
 * The camera, looking for QR codes and nothing else. No picture is taken or
 * kept: the phone reads the code and hands over what it says.
 */
export function Scanner({ onRead }: { onRead: (text: string) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.frame} accessible accessibilityLabel="The camera. Point it at the code on your other device.">
      <CameraView style={styles.camera} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => onRead(data)} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  frame: { width: '100%', aspectRatio: 1, borderRadius: t.radius.lg, overflow: 'hidden', backgroundColor: t.colors.surfaceSunken },
  camera: { flex: 1 },
}));
