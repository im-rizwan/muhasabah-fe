import { useState } from 'react';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { ListGroup } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { SearchField } from '@/components/ui/SearchField';
import { Text } from '@/components/ui/Text';
import { goBackOr, PAUSE_HREF } from '@/features/navigation';
import { native } from '../../../../modules/pause';
import { useIcons, usePhone, type PhoneKnows } from '../phone';
import { ruleOf } from '../rules';
import { usePauseSettings } from '../settings';
import { usageOn } from '../usage';
import { FEATURE } from '../words';
import { useAppSheet } from './AppSheet';
import { AppRow, NotHere } from './parts';

/** Screen time › All apps: the phone's own menu, today's longest first. */
export function PauseAppsScreen() {
  const { knows, refresh } = usePhone();
  return (
    <SettingsScreen backLabel={FEATURE} onBack={() => goBackOr(PAUSE_HREF)} title="All apps" body={native ? 'With your time today. Tap an app to choose what happens when you open it.' : undefined}>
      {!native ? <NotHere /> : knows ? <All knows={knows} refresh={refresh} /> : null}
    </SettingsScreen>
  );
}

function All({ knows: { status, days, apps }, refresh }: { knows: PhoneKnows; refresh: () => void }) {
  const { settings } = usePauseSettings();
  const [looking, setLooking] = useState('');
  // Said by the row itself, right where it was pressed
  const sheet = useAppSheet({ status, refresh, onSaved: () => undefined });
  const all = usageOn(days[days.length - 1], days, apps.filter((a) => a.canPause));
  const wanted = looking.trim().toLowerCase();
  const shown = all.filter(({ app }) => app.name.toLowerCase().includes(wanted));
  const icons = useIcons(all.map(({ app }) => app.id));
  return (
    <>
      <SearchField label="Find an app" placeholder="Find an app" value={looking} onChangeText={setLooking} />
      {shown.length ? (
        <ListGroup>
          {shown.map((u) => (
            <AppRow key={u.app.id} use={u} icon={icons[u.app.id]} rule={ruleOf(settings, u.app.id)} waits={!status.over} onPress={() => sheet.open(u.app, u)} />
          ))}
        </ListGroup>
      ) : (
        <Notice icon="search">No app of that name on this phone.</Notice>
      )}
      <Text variant="caption" color="inkMuted">
        Phone calls, text messages and your phone’s settings aren’t here. They always open.
      </Text>
      {sheet.sheets}
    </>
  );
}
