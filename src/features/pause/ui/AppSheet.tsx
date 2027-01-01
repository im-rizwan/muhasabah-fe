import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { GlideRow } from '@/components/glide/GlideRow';
import { Chip } from '@/components/ui/Chip';
import { RadioGroup } from '@/components/ui/RadioGroup';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { LinkButton } from '@/components/ui/TextLink';
import { makeStyles } from '@/theme';
import { native, type PauseStatus, type PhoneApp } from '../../../../modules/pause';
import { AGAIN_MINUTES } from '../plan';
import { LIMITS, longTime, ruleOf, USUAL_LIMIT, withRule, type Rule } from '../rules';
import { usePauseSettings } from '../settings';
import { minutesWords, type AppUse } from '../usage';
import { AllowSheet, type Ask } from './AllowSheet';

interface Opened {
  app: PhoneApp;
  use: AppUse | null;
}

interface AppSheets {
  status: PauseStatus;
  refresh: () => void;
  onSaved: (name: string, rule: Rule | null) => void;
}

/** One app's question, "When I open Instagram", and what the phone has to allow for it: one sheet after the other. */
export function useAppSheet({ status, refresh, onSaved }: AppSheets) {
  const { settings, change } = usePauseSettings();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [saved, setSaved] = useState<{ name: string; rule: Rule } | null>(null);

  function save({ app }: Opened, rule: Rule | null) {
    change(withRule(settings, app.id, app.name, rule));
    setOpened(null);
    if (rule === null) return onSaved(app.name, null);
    setSaved({ name: app.name, rule });
    // Asked for at the moment it's needed, and once for all apps
    if (!status.over) setAsk({ kind: 'over', name: app.name });
    else if (!status.background || status.restricted) setAsk({ kind: 'background' });
    else onSaved(app.name, rule);
  }

  return {
    open: (app: PhoneApp, use: AppUse | null) => setOpened({ app, use }),
    allow: () => setAsk({ kind: 'over', name: Object.values(settings.apps)[0] ?? 'an app' }),
    background: () => setAsk({ kind: 'background' }),
    sheets: (
      <>
        {opened ? <AppSheet key={opened.app.id} opened={opened} rule={ruleOf(settings, opened.app.id)} onSave={(rule) => save(opened, rule)} onClose={() => setOpened(null)} /> : null}
        <AllowSheet
          ask={ask}
          status={status}
          refresh={refresh}
          onAsk={setAsk}
          onDone={() => {
            setAsk(null);
            if (saved) onSaved(saved.name, saved.rule);
            setSaved(null);
          }}
          onClose={() => setAsk(null)}
        />
      </>
    ),
  };
}

function AppSheet({ opened: { app, use }, rule, onSave, onClose }: { opened: Opened; rule: Rule | null; onSave: (rule: Rule | null) => void; onClose: () => void }) {
  const today = use?.minutes ?? 0;
  return (
    <RuleSheet
      title={`When I open ${app.name}`}
      rule={rule}
      onSave={onSave}
      onClose={onClose}
      top={use && (use.usual > 0 || today > 0) ? <Text color="inkMuted">{use.usual > 0 ? `On a usual day you use it ${minutesWords(use.usual)}.` : `Today you used it ${minutesWords(today)}.`}</Text> : null}
      asking={
        <View>
          <Text color="inkMuted">{`If you come back within ${AGAIN_MINUTES} minutes, it doesn’t ask again.`}</Text>
          <LinkButton onPress={() => void native?.preview(app.id, false)}>See an example</LinkButton>
        </View>
      }
      limited={(minutes) =>
        today >= minutes ? `You’ve already used ${app.name} for ${minutesWords(today)} today, so it closes now and opens again tomorrow.` : `After ${longTime(minutes)}, ${app.name} closes until tomorrow. We tell you 5 minutes before.`
      }
    />
  );
}

type Choice = 'open' | 'ask' | 'time';

interface RuleSheetProps {
  title: string;
  /** What is so now. */
  rule: Rule | null;
  onSave: (rule: Rule | null) => void;
  onClose: () => void;
  /** Above the three choices: which app it is, or how long it's used. */
  top?: ReactNode;
  /** Under "Ask me first", while that is chosen. */
  asking: ReactNode;
  /** What a limit of so many minutes does. */
  limited: (minutes: number) => string;
}

/** The one question for an app, the same on both phones: open it as usual, ask first, or a limit. */
export function RuleSheet({ title, rule, onSave, onClose, top, asking, limited }: RuleSheetProps) {
  const styles = useStyles();
  const [choice, setChoice] = useState<Choice>(rule === null ? 'open' : rule === 'ask' ? 'ask' : 'time');
  const [minutes, setMinutes] = useState(typeof rule === 'number' ? rule : USUAL_LIMIT);
  const times = [...new Set([...LIMITS, minutes])].sort((a, b) => a - b);

  return (
    <Sheet
      visible
      size="large"
      title={title}
      onClose={onClose}
      actions={
        <Button variant="primary" size="lg" block onPress={() => onSave(choice === 'open' ? null : choice === 'ask' ? 'ask' : minutes)}>
          Save
        </Button>
      }
    >
      {top}
      <RadioGroup<Choice>
        label={title}
        value={choice}
        onChange={setChoice}
        options={[
          { value: 'open', label: rule === null ? 'Open as usual' : 'Turn it off, open as usual', description: 'No question and no time limit.' },
          { value: 'ask', label: 'Ask me first', description: 'A page asks if you want to open it now. You say yes or no.' },
          { value: 'time', label: 'Limit my time', description: 'For example 30 minutes a day. Then it closes until tomorrow.' },
        ]}
      />
      {choice === 'ask' ? asking : null}
      {choice === 'time' ? (
        <>
          <GlideRow style={styles.chips}>
            {times.map((n) => (
              <Chip key={n} selected={n === minutes} onChange={() => setMinutes(n)}>
                {longTime(n)}
              </Chip>
            ))}
          </GlideRow>
          <Text color="inkMuted">{`${limited(minutes)} You can take 10 more minutes when you need them.`}</Text>
        </>
      ) : null}
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
