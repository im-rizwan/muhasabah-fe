import { useEffect, useRef, useState } from 'react';
import { onServerAwake } from '@/api/wake';
import { SettingsScreen } from '@/components/layout/SettingsScreen';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Notice } from '@/components/ui/Notice';
import { Text } from '@/components/ui/Text';
import { toast } from '@/components/ui/Toast';
import { goBackOr, SETTINGS_HREF } from '@/features/navigation';
import { useServerWaking } from '@/features/shared/server-waking';
import { outbox, useSyncStatus } from '@/sync';
import { checkConnectionNow, connectionView, entries, noteOffline, useConnectionCheck } from './connection';

/** How often the screen's own words ("just now", "at 16:42 today") are brought up to date. */
const TICK_MS = 30_000;

/**
 * Settings › Connection: SV-Status, SV-Checking, SV-Database-down and
 * SV-Synced. Checks the server and the saved data when it opens and on
 * Check again, which also sends whatever is waiting. Entries sent while it is
 * open end with "3 entries synced".
 */
export function ConnectionScreen() {
  const check = useConnectionCheck();
  const sync = useSyncStatus();
  const waking = useServerWaking();
  const now = useNow(TICK_MS);
  useSyncedToast();

  // Opening it is asking
  useEffect(() => {
    void checkConnectionNow();
  }, []);

  // The server answered after its rest (any request): look again, so "Waking up" doesn't stay
  useEffect(() => onServerAwake(() => void checkConnectionNow()), []);

  // The phone went offline meanwhile, or came back: say so, and look again when it is back
  const wasOffline = useRef(sync.state === 'offline');
  useEffect(() => {
    const offline = sync.state === 'offline';
    if (offline && !wasOffline.current) noteOffline();
    if (!offline && wasOffline.current) void checkConnectionNow();
    wasOffline.current = offline;
  }, [sync.state]);

  const view = connectionView({ check, sync, waking, now });
  const { headline } = view;

  return (
    <SettingsScreen backLabel="Settings" onBack={() => goBackOr(SETTINGS_HREF)} title="Connection">
      {headline.kind === 'card' ? (
        <Card tone="raised" title={headline.title}>
          <Text color="inkMuted">{headline.body}</Text>
        </Card>
      ) : (
        <Notice icon={headline.icon} title={headline.title}>
          {headline.body}
        </Notice>
      )}

      {view.memoryOnly ? (
        // PROPOSED (ARCHITECTURE: copy to come from design): the device's storage didn't open
        <Notice tone="danger" title="Keep Muhasabah open for now">
          This phone couldn’t store your waiting entries, so they’d be lost if the app closed. They’ll go up as soon as they can.
        </Notice>
      ) : null}

      <ListGroup>
        <ListRow icon={view.server.icon} title="Muhasabah server" subtitle={view.server.subtitle} value={view.server.value} />
        <ListRow icon={view.data.icon} title="Your saved data" subtitle={view.data.subtitle} value={view.data.value} />
      </ListGroup>

      <Button size="lg" block loading={check.checking} onPress={() => void checkConnectionNow()}>
        {check.checking ? 'Checking' : 'Check again'}
      </Button>
    </SettingsScreen>
  );
}

/** The time now, refreshed every `ms` while mounted. */
function useNow(ms: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/**
 * SV-Synced: entries that go up while the screen is open end with one toast
 * once nothing more can be sent ("3 entries synced").
 */
function useSyncedToast(): void {
  useEffect(() => {
    let sent = 0;
    return outbox.subscribe((event) => {
      if (event.type === 'sent') sent += 1;
      if (event.type === 'reset') sent = 0;
      if (event.type === 'drained' && sent > 0) {
        if (!outbox.pendingCount) toast.show({ message: `${entries(sent)} synced` });
        sent = 0;
      }
    });
  }, []);
}
