import { useState } from 'react';
import { View } from 'react-native';
import { Enter } from '@/components/motion/Enter';
import { Card } from '@/components/ui/Card';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Text } from '@/components/ui/Text';
import { Quote } from '@/features/welcome/ui/Quote';
import { makeStyles } from '@/theme';
import type { Ahead } from '../logic';
import { STAGES } from '../stages';
import { daysWords, lifeWords, WHY, WHY_SMALL, WHY_TITLE } from '../words';
import { BOX_WORDS, FIRST_ZOOM, ZOOMS, type Zoom } from '../zoom';
import { BoxKey } from './Boxes';
import { LifeDays } from './LifeDays';
import { LifeWhole } from './LifeWhole';

export interface LifeViewProps {
  ahead: Ahead;
  birth: string;
}

/**
 * A life as boxes, why it ends at sixty-three, and the words for this stage of
 * life. The switch changes only the size of the boxes: what is lived, today
 * and what is ahead keep their names, numbers and order.
 */
export function LifeView({ ahead, birth }: LifeViewProps) {
  const styles = useStyles();
  const [zoom, setZoom] = useState<Zoom>(FIRST_ZOOM);
  const [width, setWidth] = useState(0);
  const stage = STAGES[ahead.stage];
  const lived = (
    <View style={styles.top}>
      <BoxKey kind="lived" name="Lived" words={daysWords(ahead.lived)} />
      <Text variant="caption" color="inkMuted">
        {BOX_WORDS[zoom]}
      </Text>
    </View>
  );
  const after = ahead.left > 0 ? <BoxKey kind="ahead" name="Ahead" words={`${daysWords(ahead.left)}, if you’re given them`} /> : <BoxKey kind="beyond" name="Given beyond 63" words={daysWords(ahead.beyond)} />;
  return (
    <>
      <View style={styles.switched}>
        <SegmentedControl options={ZOOMS} value={zoom} onChange={setZoom} label="Size of the boxes" block />
        <Card style={styles.card}>
          <View testID="life" onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
            {zoom === 'days' ? (
              <View style={styles.life}>
                {lived}
                {width > 0 ? <LifeDays ahead={ahead} birth={birth} width={width} /> : null}
                {after}
              </View>
            ) : (
              <View style={styles.life} accessible accessibilityRole="image" accessibilityLabel={`${lifeWords(ahead)} ${BOX_WORDS[zoom]}.`}>
                {lived}
                {width > 0 ? (
                  // Each size arrives softly, so the eye sees the same life change its boxes
                  <Enter key={zoom}>
                    <LifeWhole zoom={zoom} ahead={ahead} width={width} after={after} />
                  </Enter>
                ) : null}
              </View>
            )}
          </View>
        </Card>
      </View>
      <Why63 />
      <View style={styles.words}>
        <Text variant="title2">{stage.title}</Text>
        <Text color="inkMuted">{stage.words}</Text>
      </View>
      <Quote of={stage.quote} />
    </>
  );
}

/** Where the number comes from, and that it promises nothing. */
export function Why63() {
  const styles = useStyles();
  return (
    <View style={styles.words}>
      <Text variant="headline" accessibilityRole="header">
        {WHY_TITLE}
      </Text>
      <Text color="inkMuted">{WHY}</Text>
      <Text variant="caption" color="inkMuted">
        {WHY_SMALL}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  switched: { gap: t.space[3] },
  card: { padding: t.space[4] },
  life: { gap: t.space[3] },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space[3], rowGap: t.space[1] },
  words: { gap: t.space[2] },
}));
