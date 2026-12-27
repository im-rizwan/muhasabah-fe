import { useState } from 'react';
import { Image, View } from 'react-native';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { ListGroup } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { Switch } from '@/components/ui/Switch';
import { TextField } from '@/components/ui/TextField';
import { goBackOr, PAUSE_HREF } from '@/features/navigation';
import { makeStyles } from '@/theme';
import type { PhoneApp } from '../../../../modules/pause';
import { canPause, useIcons, usePhone } from '../phone';
import { usePauseSettings } from '../settings';
import { minutesWords, usageOf } from '../usage';
import { ICON } from './PauseScreen';
import { useSlowly } from './useSlowly';

/** Pause before apps › Choose apps: the phone's own menu, the most used first. */
export function PauseAppsScreen() {
  const { knows } = usePhone();
  const { settings } = usePauseSettings();
  const { ask, sheet } = useSlowly();
  const [looking, setLooking] = useState('');
  const wanted = looking.trim().toLowerCase();
  const all = knows ? usageOf(knows.days, knows.apps).filter(({ app }) => app.canPause) : [];
  const shown = all.filter(({ app }) => app.name.toLowerCase().includes(wanted));
  const icons = useIcons(all.map(({ app }) => app.id));

  function set(app: PhoneApp, on: boolean) {
    const { [app.id]: _was, ...rest } = settings.apps;
    const { [app.id]: _limit, ...limits } = settings.limits;
    ask(on ? { apps: { ...rest, [app.id]: app.name } } : { apps: rest, limits, noPause: settings.noPause.filter((id) => id !== app.id) });
  }

  return (
    <SettingsScreen
      backLabel="Pause before apps"
      onBack={() => goBackOr(PAUSE_HREF)}
      title="Choose apps"
      body={canPause ? 'Calls, messages and your phone’s settings aren’t here: they always open at once.' : undefined}
    >
      {!canPause ? (
        <Notice icon="moon" title="Only on Android for now">
          Your phone or browser doesn’t let Muhasabah do this.
        </Notice>
      ) : !knows ? null : (
        <>
          <TextField label="Find an app" value={looking} onChangeText={setLooking} autoCorrect={false} />
          {shown.length ? (
            <ListGroup>
              {shown.map(({ app, average }) => (
                <AppRow key={app.id} app={app} minutes={average} icon={icons[app.id]} on={app.id in settings.apps} onChange={(on) => set(app, on)} />
              ))}
            </ListGroup>
          ) : (
            <Notice icon="search">No app of that name on this phone.</Notice>
          )}
          {sheet}
        </>
      )}
    </SettingsScreen>
  );
}

function AppRow({ app, minutes, icon, on, onChange, divider }: { app: PhoneApp; minutes: number; icon?: string; on: boolean; onChange: (on: boolean) => void; divider?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.row, divider && styles.divider]}>
      {icon ? <Image source={{ uri: icon }} style={styles.icon} /> : <View style={styles.icon} />}
      <Switch label={app.name} description={minutes ? `${minutesWords(minutes)} on a usual day` : undefined} checked={on} onChange={onChange} style={styles.switch} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  divider: { borderTopWidth: 1, borderTopColor: t.colors.line },
  icon: { width: ICON, height: ICON },
  switch: { flex: 1, maxWidth: '100%' },
}));
