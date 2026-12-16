# App architecture

How the app is put together, and where a section module (Salah, Quran, Health, Rhythm …) puts its screens, reads and writes. Read this before adding screens. The design handoff (`CLAUDE.md`, `design-system/`, `flows/`) says what to build; this says where it goes.

## Stack

Expo 54 · React Native 0.81 · expo-router (file routes in `src/app`) · TanStack Query (server state) · zustand (client state) · MMKV (device storage) · axios with a typed path check (`src/api/client.ts`).

```
src/
  app/              routes only: a screen file renders components, nothing else
  api/              one file per API area: calls + query keys (`<area>.ts`)
  features/<area>/  hooks, mutations and pieces used by that area's screens
  components/ui/    design-system components (one per design-system/components/*)
  components/layout screen layouts (TabScreen, SettingsScreen, AuthScreen …)
  sync/             offline-first saving: queue, connection status, useOfflineMutation
  store/            app-wide client state (auth, onboarding)
  services/         device services (keychain, MMKV, location, tokens)
  theme/            tokens (generated), ThemeProvider, makeStyles
```

## Routes

```
src/app/
  _layout.tsx                 fonts, providers, root Stack, ToastHost, session-expired sheet
  index.tsx                   Opening: checks the session, then /today, /onboarding/about, /sign-in or /welcome
  sign-in.tsx, register.tsx … signed-out screens (auth module)
  onboarding/                 after the email is confirmed
  (app)/                      everything behind sign-in
    _layout.tsx               guard (redirects when signed out) + Stack + useSyncEngine
    (tabs)/                   the four top-level destinations, with the floating TabBar
      _layout.tsx             expo-router Tabs + the custom capsule
      today/    _layout.tsx (Stack) + index.tsx            → /today
      worship/  _layout.tsx (Stack) + index.tsx            → /worship
      growth/   _layout.tsx (Stack) + index.tsx            → /growth
      rhythm/   _layout.tsx (Stack) + index.tsx            → /rhythm
    account/                  focused flow: no tab bar     → /account, /account/devices …
```

Groups in parentheses don't appear in URLs, so `/today` is `(app)/(tabs)/today/index.tsx`. `(app)/_layout.tsx` sets `initialRouteName: '(tabs)'`, so a deep link to a focused flow (e.g. `/account`) still has the tabs underneath for Back.

### Where a section module puts its screens

The tab bar stays on every top-level screen and hides in focused flows (TabBar README). So:

| Kind of screen | Where | URL | Tab bar |
| --- | --- | --- | --- |
| A section's main screen and anything you browse to from it (lists, details, history) | `src/app/(app)/(tabs)/<tab>/<section>/…` | `/worship/salah`, `/worship/salah/2026-12-14` | shown |
| Focused flows: writing, multi-step logging, editing a long form, settings | `src/app/(app)/<section>/…` | `/quran/log`, `/settings/notifications` | hidden |
| A single decision or a short form | a `Sheet` over the current screen (no route) | – | covered |

Tabs: **today** (Today), **worship** (Salah, Quran, dhikr, fasting, giving), **growth** (learning, health, intentions, lists), **rhythm** (insights). Each tab's `index.tsx` is its landing screen; section modules replace the placeholders. A tab's `_layout.tsx` is a `TabStack`, so screens you push inside it keep the bar and pressing the open tab pops back to its top.

Example for Salah (module 05): `(tabs)/worship/salah/index.tsx` (the day view), `(tabs)/worship/salah/[date].tsx` (a past day). A focused "add other prayer" flow with several steps would be `(app)/salah/add.tsx` … `/salah/add`.

Rules for screens:

- A tab screen uses `TabScreen` (`src/components/layout/TabScreen.tsx`): overline, title-1, the profile button, sections `space-8` apart, scroll padding that clears the tab bar.
- A screen inside a tab that doesn't use `TabScreen` must pad its scroll content with `useTabBarInset().bottom` (below).
- Navigate with `router.push('/worship/salah')`; go back with `router.back()` or `goBackOr(fallback)` from `src/features/navigation.ts`.
- The profile button (family icon, "Profile, family and settings") opens `PROFILE_HREF` (Account today; the Settings module points it at its own screen).

### Tab bar inset

The capsule floats over the content (28 above the bottom on iPhone, `space-4` above the gesture area on Android), so content scrolls beneath it.

```ts
import { useTabBarInset } from '@/components/layout/tab-bar-inset';

const { bottom, toastBottom, barBottom, barHeight } = useTabBarInset();
<ScrollView contentContainerStyle={{ paddingBottom: bottom }} />   // 128 on an iPhone with a home indicator
```

`barHeight` is measured, so it grows with large text and everything above follows.

## Reading (fetch)

Every API area has one file, `src/api/<area>.ts`, with its calls and its query keys. Calls go through the typed client (`api.get/post/put/delete` from `src/api/client.ts`), which checks the path against the OpenAPI contract, adds the token, refreshes it, and unwraps `{ success, data }`.

Query key convention: an array starting with the area, then the resource, then parameters, built by a `<area>Keys` object next to the calls. Invalidating a prefix refreshes everything under it (`prayerKeys.all` refreshes every prayer query).

```ts
// src/api/prayers.ts
import { api } from './client';

export interface PrayerLog { id: string; prayerName: PrayerName; prayerStatusId: string; date: string; note?: string | null }
export type PrayerName = 'FAJR' | 'DHUHR' | 'JUMMAH' | 'ASR' | 'MAGHRIB' | 'ISHA';

export const prayersApi = {
  daily: (date: string) => api.get<PrayerLog[]>('/tracking/prayers/daily', { params: { startDate: date, endDate: date } }),
};

export const prayerKeys = {
  all: ['prayers'] as const,
  daily: (date: string) => ['prayers', 'daily', date] as const,
};
```

```ts
// src/features/prayers/queries.ts
export function useDailyPrayers(date: string) {
  return useQuery({ queryKey: prayerKeys.daily(date), queryFn: () => prayersApi.daily(date) });
}
```

- Use `useQuery` in hooks under `src/features/<area>/`, not inline in route files, so several screens share them.
- Loading: Skeleton or Loader only after 400 ms (`2-patterns.md`). Errors: the query keeps its last data; show an EmptyState or Notice, never a blank screen.
- Queries pause while the app is offline (the sync module drives TanStack's `onlineManager`) and refetch when the connection returns.
- Never write to the cache from a screen for a server write; that's what `useOfflineMutation` is for.

## Saving (create, update, delete)

**Every** create, update and delete goes through `useOfflineMutation`. It applies the change to the cache straight away, saves it on the device (MMKV), and sends it in the order it was made, with an `Idempotency-Key` that stays the same on every retry, so the server never saves it twice (`track-your-life/src/core/middleware/idempotency.ts`: POSTs with a key replay their first answer for 24 hours). Logging never waits for the network.

1. Define the write once, at module level, with a stable `key`:

```ts
// src/features/prayers/mutations.ts
import { ApiError } from '@/api/errors';
import { prayerKeys, prayersApi, type PrayerLog } from '@/api/prayers';
import { defineOfflineMutation } from '@/sync';

type LogVars = { date: string; prayerName: PrayerLog['prayerName']; prayerStatusId: string };

export const logPrayer = defineOfflineMutation<LogVars, PrayerLog>({
  key: 'prayers.log',                                   // persisted with queued entries: never rename
  request: (v, ctx) => ({
    method: 'POST',
    path: '/tracking/prayers/daily',
    body: { prayerName: v.prayerName, prayerStatusId: v.prayerStatusId, date: v.date },
    clientId: ctx.clientId,                             // this write creates something
  }),
  optimistic: [
    {
      queryKey: (v) => prayerKeys.daily(v.date),
      // Pure: it is re-applied after every refetch until the write is sent
      update: (old, v, ctx) => [...((old as PrayerLog[] | undefined) ?? []), { id: ctx.clientId, ...v }],
    },
  ],
  invalidate: (v) => [prayerKeys.daily(v.date)],        // refreshed from the server once the queue drains
  // 409 PRAYER_ALREADY_LOGGED: one log per prayer per day, so update that one instead
  onConflict: async (error, { vars }) => {
    if (error.code !== 'PRAYER_ALREADY_LOGGED') return null;          // null: drop and roll back
    const existing = (await prayersApi.daily(vars.date)).find((l) => l.prayerName === vars.prayerName);
    return existing ? { method: 'PUT', path: `/tracking/prayers/daily/${existing.id}`, body: { prayerStatusId: vars.prayerStatusId } } : null;
  },
});

export const clearPrayer = defineOfflineMutation<{ date: string; id: string }>({
  key: 'prayers.clear',
  request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
  optimistic: [{ queryKey: (v) => prayerKeys.daily(v.date), update: (old, v) => ((old as PrayerLog[]) ?? []).filter((l) => l.id !== v.id) }],
  invalidate: (v) => [prayerKeys.daily(v.date)],
});
```

2. Use it in a screen, with the confirmation toast and Undo:

```tsx
const log = useOfflineMutation(logPrayer);
const clear = useOfflineMutation(clearPrayer);

function onLog(prayerName: PrayerName) {
  const vars = { date, prayerName, prayerStatusId: prayed };
  const { clientId } = log.mutate(vars, {
    toast: {
      message: `${label(prayerName)} logged`,
      action: 'Undo',
      // Undo = DELETE of what was just made. The local id works: if the create hasn't been
      // sent yet the two cancel out; if it has, the outbox swaps in the server's id.
      onAction: () => clear.mutate({ date, id: clientId }, { toast: null }),
    },
  });
}
```

While offline the toast reads "Dhuhr logged · saved on this device, will sync" (TD-Offline) without you doing anything.

What happens to a queued write:

| Server answer | What the outbox does |
| --- | --- |
| 2xx | Removes it; for a create (`clientId`), swaps the server's `id` into later queued writes; calls `onSuccess`; refreshes `invalidate` keys once the queue is empty. |
| No answer (offline, timeout) | Keeps it, marks the app offline, pings `GET /health` (3 s up to every 30 s) and sends again when it answers. |
| 5xx, 408, 429, 409 `IDEMPOTENCY_REQUEST_IN_PROGRESS`, 401 | Keeps it, retries with backoff (2 s, 4 s, 8 s … 5 min, at least the 429's wait); shows the sync error toast once. |
| Other 4xx | Calls `onConflict`. A returned request is sent in its place (with a new key); `'resolved'` counts as sent; `null` (or no handler) drops it, together with anything queued that depended on what it would have created, refreshes their queries straight away (rollback; writes still queued are laid back over the fresh data) and shows a calm toast. |

Retries also run when the app comes to the foreground, when the connection returns, and on Retry in the sync error toast. Writes are sent one at a time, in order, so an edit never overtakes the create it edits.

Rules:

- Keep `request`, `optimistic` and `onConflict` pure functions of their arguments: queued entries are persisted as JSON and may be sent after a restart, when only `key`, `vars`, method, path and body survive.
- Give every write an `invalidate` that covers what it changed (lists, the day summary `['tracking','summary',date]`, totals).
- Need the server's answer before going on (rare: e.g. a create whose id you must navigate to)? Use `mutateAndWait`, and show progress; it waits for the connection.
- Don't use TanStack `useMutation` for API writes. Auth and account calls that must be online (sign-in, password, delete account) are the exception and call the API directly, as the auth module does.

### Sync status

```ts
import { useSyncStatus, retrySync } from '@/sync';

const state = useSyncStatus((s) => s.state);           // 'online' | 'offline' | 'syncing' | 'error'
const pending = useSyncStatus((s) => s.pendingCount);  // writes saved on the device, not yet sent
const lastSyncedAt = useSyncStatus((s) => s.lastSyncedAt);
```

Everyday screens show nothing extra: the offline note in the confirmation toast and the sync error toast are the whole pattern (`flows/14-connection.md`). Settings › Connection (module 13/14) uses the status above, `checkConnection()` and `retrySync()`.

### Sign-out and the queue

The queue belongs to the account that made it (`attach(userId)` in `useSyncEngine`).

- Signing out (Account, or "sign in again" abandoned) makes one bounded last try (4 s) to send what's pending while the session is still valid, then clears the queue. **Writes still unsent after that are lost**; the auth flow is unchanged (no extra confirmation yet). `pendingCount` is available if the design later wants Sign out to say "N entries haven't synced yet".
- Deleting the account clears the queue without sending.
- A session that ends at launch keeps the queue: if the same person signs back in, it is sent; if someone else signs in on this device, it is discarded unsent so it can never be saved under their account.
- On a build without MMKV's native module (Expo Go, Jest) the queue lives in memory and doesn't survive a restart.

## Toasts

```ts
import { toast } from '@/components/ui/Toast';
toast.show({ message: 'Reflection saved', action: 'Undo', onAction: undo });
```

One at a time, centred, `space-4` from the sides, at least 6 s (10 s with a screen reader). Short factual words, no celebration, Undo for every log and deletion; `tone: 'danger'` only for a failure the person must act on now, never about worship. A failed sync uses the default tone.

Placement is registered by what's on screen, the latest registration winning:

- Tab screens: 112 from the bottom, just above the capsule. The tabs layout registers this; nothing to do.
- A screen with a bottom action (Save, Continue): `useToastAnchorOnFocus(distanceFromBottomToTheActionTop + space[4])` from `src/components/layout/toast-anchor.ts`.
- Anything else: 40 from the bottom (the default).

Sheets are platform modals and cover toasts: close the sheet, then show the toast.

## Sheets

Use `Sheet` (`src/components/ui/Sheet.tsx`) for one decision or a short form over the current screen: logging details, confirming a delete, choosing a time. Own its `visible` state in the screen, pass `onClose` unless it must be answered, actions primary first. Save in a sheet = `mutate(...)`, close the sheet, then the toast. Never open a sheet unprompted.
