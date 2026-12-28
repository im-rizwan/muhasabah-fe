import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Chip';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
const WORDS = ['All day', 'Every day', 'Pick a day', 'No last day', 'Another day', 'Try 2 h a day', 'Not today', 'Every Friday', 'Set it myself', 'Only my family', 'Read a page', 'Log a prayer'];
/** For the lab only: short texts in places as wide as their words. */
export default function Words() {
  return (
    <View style={{ flex: 1, paddingTop: 60, paddingHorizontal: 12, gap: 14 }}>
      <Text>LAB WORDS</Text>
      {[WORDS.slice(0, 4), WORDS.slice(4, 8), WORDS.slice(8)].map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {row.map((w) => <Chip key={w}>{w}</Chip>)}
          {row.map((w) => <Button key={w} size="sm">{w}</Button>)}
          {row.map((w) => <Text key={w} variant="headline">{w}</Text>)}
        </View>
      ))}
      <SegmentedControl label="x" value="a" onChange={() => undefined} options={[{ value: 'a', label: 'All day' }, { value: 'b', label: 'Every day' }] as never} />
    </View>
  );
}
