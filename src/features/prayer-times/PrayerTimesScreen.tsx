import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, RefreshControl, ScrollView, View } from 'react-native';
import { prayerTimesApi, prayerTimesKeys } from '@/api/prayer-times';
import type { CalculationMode, PrayerName } from '@/api/types';
import { BackLink } from '@/components/layout/BackLink';
import { useScreenInsets } from '@/components/layout/screen-insets';
import { useWebColumn } from '@/components/layout/web-column';
import { Enter } from '@/components/motion/Enter';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ListGroup, ListRow } from '@/components/ui/ListGroup';
import { Loader } from '@/components/ui/Loader';
import { Notice } from '@/components/ui/Notice';
import { SectionTitle } from '@/components/ui/SectionTitle';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { goBackOr, PROFILE_FROM_PRAYER_TIMES_HREF, SETTINGS_HREF } from '@/features/navigation';
import { ASR_NAMES, methodOptions } from '@/features/onboarding/prayer-methods';
import { LoadError } from '@/features/shared/LoadError';
import { isWakingError } from '@/features/shared/server-waking';
import { localDay } from '@/features/today/date';
import { useDelayed } from '@/features/shared/useDelayed';
import { useOfflineMutation } from '@/sync';
import { stillHere } from '@/services/personal';
import { useAuthStore } from '@/store/auth';
import { useOnboardingStore } from '@/store/onboarding';
import { makeStyles } from '@/theme';
import { timesCache } from './device-cache';
import { ManualTimeField } from './ManualTimeField';
import { adjustmentsOf, manualTimesOf, savePrayerConfig } from './mutations';
import { usePrayerTimesConfig, useTodayTimes } from './queries';
import {
  adjustedCount,
  cardColumns,
  footnote,
  manualOrderErrors,
  methodForSwitch,
  missingManual,
  pageKind,
  serviceDownBody,
} from './state';
import { clockOf, COLUMN_MAX_SCALE, FIVE } from './time';
import { useSuggestedAsr, useSuggestedMethod } from './useSuggestedMethod';
import { TAP } from '@/utils/pointer';

// Phones update the times by pulling the page down; the web has a button for it
const PULLS = Platform.OS !== 'web';

const MODES = [
  { value: 'AUTOMATIC' as const, label: 'Calculate for me' },
  { value: 'MANUAL' as const, label: 'I’ll enter them' },
];

/** Where "Location" and "Add your city" go: Settings › Profile, where the city is chosen (its Back returns here). */
const WHERE_YOU_ARE = PROFILE_FROM_PRAYER_TIMES_HREF;

type Manual = Record<PrayerName, string | null>;
const EMPTY_MANUAL: Manual = { fajr: null, zuhr: null, asr: null, maghrib: null, isha: null };

/**
 * Settings › Prayer times: PT-Settings, PT-Manual, PT-Manual-time,
 * PT-Manual-incomplete, PT-Loading, PT-Refreshing, PT-Service-down,
 * PT-Not-set, PT-No-location and PT-Adjust-saved (the toast).
 */
export function PrayerTimesScreen() {
  const styles = useStyles();
  const insets = useScreenInsets();
  const column = useWebColumn('reading');
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const config = usePrayerTimesConfig();
  const times = useTodayTimes();
  const save = useOfflineMutation(savePrayerConfig);
  const suggested = useSuggestedMethod();
  const suggestedAsr = useSuggestedAsr();

  const [localMode, setLocalMode] = useState<CalculationMode | null>(null);
  const [manual, setManual] = useState<Manual>(EMPTY_MANUAL);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);

  // The hand-entered times start from the saved ones; offline before the settings
  // ever loaded, from the hand-entered times this device has
  const savedManual = useMemo((): Manual | null => {
    if (config.data) return config.data.calculationMode === 'MANUAL' ? manualTimesOf(config.data) : null;
    const t = times.data;
    return t?.source === 'MANUAL' ? (Object.fromEntries(FIVE.map(({ key }) => [key, t[key] ?? null])) as Manual) : null;
  }, [config.data, times.data]);
  useEffect(() => {
    if (savedManual && localMode === null) setManual(savedManual);
  }, [savedManual, localMode]);

  const hasLocation = user?.latitude != null && user?.longitude != null;
  const kind = pageKind({
    localMode,
    config: config.data,
    configError: config.error,
    timesError: times.error,
    hasTimes: !!times.data,
    hasLocation,
    configPaused: config.fetchStatus === 'paused',
    timesSource: times.data?.source,
  });
  const showLoading = useDelayed(kind === 'loading');
  // Offline, queries pause rather than load: no skeleton that waits for the network
  const timesOffline = !times.data && !times.error && times.fetchStatus === 'paused';
  const timesLoading = !times.data && times.isPending && !timesOffline;
  const showTimesSkeleton = useDelayed(timesLoading);

  const sendManual = (next: Manual) => {
    // Out of order: the field says why (manualOrderErrors), and nothing is sent until it's fixed
    if (!missingManual(next).complete || Object.keys(manualOrderErrors(next)).length) return;
    save.mutate({ calculationMode: 'MANUAL', manualTimes: next as Record<PrayerName, string> }, { toast: null });
    setLocalMode(null);
  };

  const setMode = (mode: CalculationMode) => {
    if (mode === (localMode ?? config.data?.calculationMode)) return;
    if (mode === 'AUTOMATIC') {
      setManual(EMPTY_MANUAL);
      if (!hasLocation) {
        // PT-No-location: nothing to calculate from, so nothing is sent
        setLocalMode('AUTOMATIC');
        return;
      }
      save.mutate({ calculationMode: 'AUTOMATIC', apiMethod: methodForSwitch(config.data?.apiMethod, suggested), asrMethod: config.data?.asrMethod ?? suggestedAsr }, { toast: null });
      setLocalMode(null);
      return;
    }
    // By hand: start from today's times, so the switch changes nothing until they edit one
    const start: Manual = times.data
      ? (Object.fromEntries(FIVE.map(({ key }) => [key, times.data![key]])) as Manual)
      : EMPTY_MANUAL;
    setManual(start);
    if (missingManual(start).complete && !Object.keys(manualOrderErrors(start)).length && config.data) {
      sendManual(start);
    } else {
      setLocalMode('MANUAL');
    }
  };

  const editTime = (key: PrayerName, hhmm: string) => {
    const next = { ...manual, [key]: hhmm };
    setManual(next);
    if (!localMode && config.data?.calculationMode === 'MANUAL') {
      sendManual(next);
    } else if (missingManual(next).complete) {
      sendManual(next);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    const same = stillHere();
    try {
      const fresh = await prayerTimesApi.refresh();
      if (same()) timesCache.set(fresh);
      queryClient.setQueryData(prayerTimesKeys.today, fresh);
      setRefreshFailed(false);
      void queryClient.invalidateQueries({ queryKey: prayerTimesKeys.config });
    } catch {
      setRefreshFailed(true);
    } finally {
      setRefreshing(false);
    }
  };

  const tryAgain = () => {
    setRefreshFailed(false);
    void times.refetch();
    void config.refetch();
  };

  const setUp = () => {
    if (user) useOnboardingStore.getState().fromUser(user);
    router.push('/onboarding/prayer');
  };

  const back = <BackLink label="Settings" onPress={() => goBackOr(SETTINGS_HREF)} inset="settings" />;
  const title = (
    <Text variant="title1" accessibilityRole="header">
      Prayer times
    </Text>
  );

  // ── Empty states ──────────────────────────────────────────────────────────
  if (kind === 'notSet' || kind === 'noLocation') {
    return (
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}>
        <View style={styles.nav}>{back}</View>
        {title}
        <View style={styles.empty}>
          {kind === 'notSet' ? (
            <EmptyState
              icon="salah"
              title="Your prayer times aren’t set up yet"
              action={
                <Button variant="primary" size="lg" onPress={setUp}>
                  Set up prayer times
                </Button>
              }
            >
              Choose whether we calculate them for where you live, or you enter your masjid’s times. It takes a minute.
            </EmptyState>
          ) : (
            <EmptyState
              icon="location"
              title="Add your city to calculate times"
              action={
                <View style={styles.actions}>
                  <Button variant="primary" size="lg" icon="location" onPress={() => router.push(WHERE_YOU_ARE)}>
                    Add your city
                  </Button>
                  <Button variant="quiet" size="lg" onPress={() => setMode('MANUAL')}>
                    Enter times by hand instead
                  </Button>
                </View>
              }
            >
              Calculated times depend on where you are. Your city is used for prayer times and the Qibla, and nothing else.
            </EmptyState>
          )}
        </View>
      </ScrollView>
    );
  }

  const mode: CalculationMode = kind === 'manual' ? 'MANUAL' : 'AUTOMATIC';
  const adjustments = adjustmentsOf(config.data);
  const data = times.data;
  const stale = !!data?.stale || !!data?.local || refreshFailed;
  const fromEarlierDay = !!data?.date && data.date < localDay();
  const workedOutAt = clockOf(config.data?.lastFetchedAt) || (data?.local ? clockOf(new Date(data.local.savedAt).toISOString()) : '');
  // A server still waking with no times on hand isn't "service down": LoadError says it calmly
  const timesWaking = !data && isWakingError(times.error);
  const serviceDown = mode === 'AUTOMATIC' && (stale || (!data && times.isError && !times.isFetching && !timesWaking));
  const method = config.data?.apiMethod ? methodOptions(config.data.apiMethod)[0]!.label : '';
  const place = [user?.city, user?.country].filter(Boolean).join(', ');
  const manualState = missingManual(manual);
  const orderErrors = manualOrderErrors(manual);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: column.top ?? insets.top, paddingBottom: insets.bottom }, column.container]}
      refreshControl={
        mode === 'AUTOMATIC' && kind !== 'loading' ? (
          // The system gesture, with the brand Loader in place of the spinner
          <RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" />
        ) : undefined
      }
    >
      <View style={styles.nav}>{back}</View>
      {refreshing ? (
        <View style={styles.titleBlock}>
          <View style={styles.refreshing}>
            <Loader size={28} label="Updating times" />
          </View>
          {title}
        </View>
      ) : (
        title
      )}

      {kind === 'loading' ? (
        showLoading ? <TimesCardSkeleton city={user?.city} /> : null
      ) : (
        <>
          {serviceDown ? (
            <Notice icon="alert" title="Couldn’t update prayer times" actionLabel="Try again" onAction={tryAgain}>
              {serviceDownBody(workedOutAt, fromEarlierDay)}
            </Notice>
          ) : kind === 'error' || (mode === 'AUTOMATIC' && (timesOffline || timesWaking)) ? (
            // PROPOSED: the 00-start-here pattern when the settings themselves can't load
            <LoadError
              what="prayer times"
              error={kind === 'error' ? config.error : times.error}
              offline={kind === 'error' ? config.fetchStatus === 'paused' : timesOffline}
              onRetry={tryAgain}
            />
          ) : null}

          {mode === 'AUTOMATIC' ? (
            data ? (
              <Card tone="raised" overline={user?.city ? `Today in ${user.city}` : 'Today'}>
                <Enter key={FIVE.map(({ key }) => data[key]).join()} style={styles.cardBody}>
                  <View style={styles.columns} accessibilityRole="summary">
                    {cardColumns(data, adjustments).map((c) => (
                      <View
                        key={c.key}
                        style={styles.column}
                        accessible
                        accessibilityLabel={`${c.label} ${c.at}${c.adj ? `, adjusted ${c.adj} minutes` : ''}`}
                      >
                        <Text variant="caption" color="inkMuted" maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                          {c.label}
                        </Text>
                        <Text variant="label" tabular maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                          {c.time}
                        </Text>
                        <Text variant="caption" color="inkMuted" maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                          {c.half}
                        </Text>
                        {c.adj ? (
                          <Text variant="caption" color="accentInk" tabular maxFontSizeMultiplier={COLUMN_MAX_SCALE}>
                            {c.adj}
                          </Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                  {PULLS || serviceDown ? (
                    // Service down: the notice above already offers Try again, so the web adds no second button
                    <Text variant="caption" color="inkMuted" style={styles.footnote}>
                      {footnote(config.data?.lastFetchedAt, stale, PULLS)}
                    </Text>
                  ) : (
                    // A mouse has no pull-down gesture, so the web updates the times with a button
                    <View style={[styles.footnote, styles.footnoteRow]}>
                      <Text variant="caption" color="inkMuted" style={styles.footnoteText}>
                        {footnote(config.data?.lastFetchedAt, stale, false)}
                      </Text>
                      <Button
                        variant="quiet"
                        size="sm"
                        accessibilityLabel="Update prayer times"
                        // The Loader over the title shows the update; the button stays put so focus does too
                        onPress={() => {
                          if (!refreshing) void refresh();
                        }}
                      >
                        Update
                      </Button>
                    </View>
                  )}
                </Enter>
              </Card>
            ) : showTimesSkeleton ? (
              <TimesCardSkeleton city={user?.city} />
            ) : null
          ) : null}

          <SegmentedControl block label="How to set prayer times" options={MODES} value={mode} onChange={setMode} />

          {mode === 'AUTOMATIC' ? (
            <>
              <ListGroup title="Calculated for you">
                <ListRow
                  icon="globe"
                  title="Calculation method"
                  subtitle={method || undefined}
                  chevron
                  onPress={() => router.push('/prayer-times/method')}
                />
                <ListRow icon="salah" title="Asr" subtitle={ASR_NAMES[config.data?.asrMethod ?? 'STANDARD']} chevron onPress={() => router.push('/prayer-times/asr')} />
                <ListRow icon="location" title="Location" value={place || undefined} chevron onPress={() => router.push(WHERE_YOU_ARE)} />
              </ListGroup>
              <ListGroup footer="Nudge any prayer by up to 15 minutes, for example to match your masjid’s jamaat.">
                <ListRow
                  icon="clock"
                  title="Adjust each prayer"
                  value={adjustedCount(adjustments) || undefined}
                  chevron
                  onPress={() => router.push('/prayer-times/adjust')}
                />
              </ListGroup>
            </>
          ) : (
            <>
              <View style={styles.manual}>
                <View style={styles.manualHead}>
                  <SectionTitle>Your masjid’s times</SectionTitle>
                  <Text color="inkMuted">{`These repeat every day until you change them. ${TAP} a time to edit it.`}</Text>
                </View>
                <View style={styles.grid}>
                  {[FIVE.slice(0, 2), FIVE.slice(2, 4), FIVE.slice(4)].map((row) => (
                    <View key={row[0]!.key} style={styles.gridRow}>
                      {row.map(({ key, label }) => (
                        <View key={key} style={styles.cell}>
                          <ManualTimeField
                            label={label}
                            value={manual[key]}
                            onChange={(hhmm) => editTime(key, hhmm)}
                            error={manualState.complete || manual[key] ? orderErrors[key] : `Add ${label} to finish`}
                          />
                        </View>
                      ))}
                      {row.length === 1 ? <View style={styles.cell} /> : null}
                    </View>
                  ))}
                </View>
              </View>
              {manualState.complete ? (
                <Notice icon="clock" title="Adjusting isn’t needed here">
                  Adjustments are for calculated times. To move a time, edit it above.
                </Notice>
              ) : (
                <Notice icon="clock" title={manualState.title}>
                  Today will show your prayer times once all five are in.
                </Notice>
              )}
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

/** PT-Loading: the card's five columns as Skeletons. */
function TimesCardSkeleton({ city }: { city: string | null | undefined }) {
  const styles = useStyles();
  return (
    <Card tone="raised" overline={city ? `Today in ${city}` : 'Today'}>
      <View style={styles.cardBody} accessible accessibilityRole="progressbar" accessibilityLabel="Loading today’s prayer times">
        <View style={styles.columns}>
          {FIVE.map(({ key }, i) => (
            <View key={key} style={styles.skeletonColumn}>
              <Skeleton width={36} height={12} delay={i * 0.1} />
              <Skeleton width={44} height={16} delay={i * 0.1} />
            </View>
          ))}
        </View>
        <View style={styles.footnote}>
          <Skeleton width="60%" height={12} />
        </View>
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1, backgroundColor: t.colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: t.space[5], gap: t.space[6] },
  nav: { marginHorizontal: -t.space[2] },
  titleBlock: { gap: t.space[4] },
  refreshing: { alignItems: 'center', marginBottom: -t.space[2] },
  empty: { gap: t.space[5] },
  actions: { gap: t.space[2], alignSelf: 'stretch' },
  cardBody: { gap: t.space[3] },
  columns: { flexDirection: 'row', gap: t.space[1] },
  column: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  skeletonColumn: { flex: 1, alignItems: 'center', gap: 6 },
  footnote: { borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: t.space[3] },
  footnoteRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  footnoteText: { flexShrink: 1 },
  manual: { gap: t.space[4] },
  manualHead: { gap: t.space[1] },
  grid: { gap: t.space[4] },
  gridRow: { flexDirection: 'row', gap: t.space[3] },
  cell: { flex: 1, minWidth: 0 },
}));
