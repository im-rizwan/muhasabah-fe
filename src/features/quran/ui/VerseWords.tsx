import { memo } from 'react';
import { Text } from '@/components/ui/Text';
import { pieces } from '@/quran/text';

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const raised = (n: number): string => [...String(n)].map((d) => SUPERSCRIPT[Number(d)]).join('');

/** A verse's translation as its publisher has it. The translator's footnotes are counted from 1 in each verse, and open with a press. */
export const VerseWords = memo(function VerseWords({ words, size, onNote }: { words: string; size: { fontSize: number; lineHeight: number }; onNote?: (note: number, count: number) => void }) {
  let count = 0;
  return (
    <Text style={size}>
      {pieces(words).map((p, i) => {
        if ('text' in p) return p.text;
        const n = ++count;
        return (
          <Text key={i} color="accent" weight={600} style={size} accessibilityRole="link" accessibilityLabel={`Footnote ${n}`} onPress={onNote && (() => onNote(p.note, n))}>
            {`\u2060${raised(n)}`}
          </Text>
        );
      })}
    </Text>
  );
});
