import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { Text } from '@/components/ui/Text';
import { PAUSE_QUESTION_HREF } from '@/features/navigation';
import { makeStyles } from '@/theme';
import { apple, UsualDay, type AppleStatus } from '../../../../modules/pause/iphone';
import { CHOSEN } from '../iphone';
import { LIMITS, longTime } from '../rules';
import { usePauseSettings } from '../settings';
import { APP_NAME } from '../words';
import { SwitchRow } from './parts';

const OPTIONS = [{ value: '0', label: 'Ask me first', description: 'Without a time limit' }, ...LIMITS.map((n) => ({ value: String(n), label: `Ask me first, and close after ${longTime(n)} a day` }))];
const REPORT_HEIGHT = 320;

const things = (n: number) => (n === 1 ? '1 chosen' : `${n} chosen`);

function useApple(): { status: AppleStatus | null; refresh: () => void } {
  const [status, setStatus] = useState<AppleStatus | null>(null);
  const refresh = useCallback(() => void apple?.status().then(setStatus, () => undefined), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);
  return { status, refresh };
}

/** Screen time on an iPhone with Apple's Screen Time: only in a build that has it, and no build has it yet (docs/PAUSE.md, "The iPhone"). */
export function IphoneBody() {
  const styles = useStyles();
  const { status, refresh } = useApple();
  const { settings, change } = usePauseSettings();
  const [refused, setRefused] = useState(false);
  if (!status) return null;

  if (!status.allowed) {
    return (
      <>
        <Card title="Your iPhone asks for your OK first">
          <Text>Then Apple shows you here how long you use it, and you can choose apps that ask you first.</Text>
          <Text color="inkMuted">{`Apple never tells ${APP_NAME} which apps you chose, or how long you use them.`}</Text>
          <Button
            block
            variant="primary"
            size="lg"
            onPress={() =>
              void apple?.ask().then((yes) => {
                setRefused(!yes);
                refresh();
              })
            }
          >
            Go on
          </Button>
        </Card>
        {refused ? (
          <Notice icon="lock" title="Screen Time isn’t on for this app">
            If you’d like it after all, press Go on again. On an iPhone that someone else manages, it may not be possible.
          </Notice>
        ) : null}
      </>
    );
  }

  const choose = () =>
    void apple?.choose('Apps that ask you first').then((n) => {
      if (n === null) return;
      change({ on: n > 0, apps: n ? { [CHOSEN]: '' } : {} });
      refresh();
    });

  return (
    <>
      {UsualDay ? (
        <Card>
          <UsualDay style={styles.report} />
          <Text variant="caption" color="inkMuted">
            {`Drawn by Apple from your iPhone’s own record. ${APP_NAME} can’t read it.`}
          </Text>
        </Card>
      ) : null}
      <ListGroup footer="Apple keeps the list, and shows it only to you. Leave out what you need at once, like Phone and Messages.">
        <ListRow title="Apps that ask you first" value={status.chosen ? things(status.chosen) : undefined} chevron onPress={choose} />
        <ListRow title="The question page" subtitle="What you see when an app asks you first" chevron onPress={() => router.push(PAUSE_QUESTION_HREF)} />
        <SwitchRow label="Show it on Today" checked={settings.line} onChange={(line) => change({ line })} />
      </ListGroup>
      {status.chosen ? (
        <>
          <View style={styles.section}>
            <SectionTitle>When I open one of them</SectionTitle>
            <RadioGroup label="When I open one of them" value={String(settings.limits[CHOSEN] ?? 0)} options={OPTIONS} onChange={(n) => change({ limits: Number(n) ? { [CHOSEN]: Number(n) } : {} })} />
          </View>
          <Button block onPress={() => change({ on: !settings.on, apps: { [CHOSEN]: '' } })}>
            {settings.on ? 'Turn all off' : 'Turn on again'}
          </Button>
        </>
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  report: { height: REPORT_HEIGHT },
}));
