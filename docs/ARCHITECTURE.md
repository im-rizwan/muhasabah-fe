# App architecture

How the app is put together, and where a section module (Salah, Quran, Health, Rhythm …) puts its screens, reads and writes. Read this before adding screens. The design handoff (`CLAUDE.md`, `design-system/`, `flows/`) says what to build; this says where it goes. Where the app deliberately differs from the handoff, or chose where it left a choice open, [DESIGN_NOTES.md](DESIGN_NOTES.md) says what and why.

## Stack

Expo 54 · React Native 0.81 · expo-router (file routes in `src/app`) · TanStack Query (server state) · zustand (client state) · MMKV (device storage) · axios with routes, bodies and answers typed and checked against the API contract (`src/api/client.ts`, `src/api/responses.ts`).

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
    (tabs)/                   the four top-level destinations, with the floating TabBar and Quick beside it
      _layout.tsx             expo-router Tabs + the custom capsule + Quick's sheet (features/quick)
      today/    _layout.tsx (Stack) + index.tsx            → /today
      plan/     _layout.tsx (Stack) + index.tsx            → /plan
      worship/  _layout.tsx (Stack) + index.tsx            → /worship
      rhythm/   _layout.tsx (Stack) + index.tsx            → /rhythm
      quick.tsx                                            iOS 26 needs a route for the bar's fifth item; it sends on to /find
    growth/index.tsx          Growth, over the tabs        → /growth
    find.tsx                  every page by its name or another word for it → /find
    settings/                 focused flow: Settings and what it opens → /settings, /settings/profile, /settings/connection, /settings/lists
    account/                  focused flow: no tab bar     → /account, /account/devices …
```

`src/app/open/` stands outside `(app)`: the Qibla and the Quran without an account, and where a long press on the app's icon leads (below).

Groups in parentheses don't appear in URLs, so `/today` is `(app)/(tabs)/today/index.tsx`. `(app)/_layout.tsx` sets `initialRouteName: '(tabs)'`, so a deep link to a focused flow (e.g. `/account`) still has the tabs underneath for Back.

### Where a section module puts its screens

The tab bar stays on every top-level screen and hides in focused flows (TabBar README). So:

| Kind of screen | Where | URL | Tab bar |
| --- | --- | --- | --- |
| A section's main screen and anything you browse to from it (lists, details, history) | `src/app/(app)/(tabs)/<tab>/<section>/…` | `/worship/salah`, `/worship/salah/2026-12-14` | shown |
| Focused flows: writing, multi-step logging, editing a long form, settings | `src/app/(app)/<section>/…` | `/quran/log`, `/settings/notifications` | hidden |
| A single decision or a short form | a `Sheet` over the current screen (no route) | – | covered |

Tabs: **today** (Today), **plan** (routine, tasks, goals, intentions), **worship** (Salah, Quran, dhikr, fasting, giving), **rhythm** (insights). Growth (study, skills, health and the person's own lists) is a page over them. Each tab's `index.tsx` is its landing screen; section modules replace the placeholders. A tab's `_layout.tsx` is a `TabStack`, so screens you push inside it keep the bar and pressing the open tab pops back to its top.

Example for Salah (module 05): `(tabs)/worship/salah/index.tsx` (the day view), `(tabs)/worship/salah/[date].tsx` (a past day). A focused "add other prayer" flow with several steps would be `(app)/salah/add.tsx` … `/salah/add`.

Rules for screens:

- A tab screen uses `TabScreen` (`src/components/layout/TabScreen.tsx`): overline, title-1, the profile button, sections `space-8` apart, scroll padding that clears the tab bar.
- A screen inside a tab that doesn't use `TabScreen` must pad its scroll content with `useTabBarInset().bottom` (below).
- Navigate with `router.push('/worship/salah')`; go back with `router.back()` or `goBackOr(fallback)` from `src/features/navigation.ts`.
- The profile button (family icon, "Your profile and settings") opens `PROFILE_HREF`: Settings (`/settings`), whose rows lead to Profile, Account, Prayer times, Your lists and Connection.

### Quick, Find and the icon's shortcuts

- `src/features/quick/places.ts` is the one list of what can be reached. Quick's sheet, Find and the search all draw from it. A new page goes into it (or into the test's `LEFT_OUT`, with a reason), or `places.test.ts` fails. A new section of Growth comes in by itself, from `GROWTH_SECTIONS`.
- A page under `src/app/open/` waits for no session and may show and keep nothing of a person's. The Quran's screens are the signed-in ones, told so by `QuranWaysContext` (`features/quran/ways.ts`).
- The long press on the app's icon: `plugins/with-shortcuts.js` makes the list for both phones at prebuild. Android opens `muhasabah://open/<place>` itself. On iPhone `modules/shortcuts` says which was pressed. `open/qibla` is a page; `open/[place]` goes through the usual start to a signed-in page, or to Sign in and then there.

### Tab bar inset

The capsule floats over the content (28 above the bottom on iPhone, `space-4` above the gesture area on Android), so content scrolls beneath it.

```ts
import { useTabBarInset } from '@/components/layout/tab-bar-inset';

const { bottom, toastBottom, barBottom, barHeight } = useTabBarInset();
<ScrollView contentContainerStyle={{ paddingBottom: bottom }} />   // 128 on an iPhone with a home indicator
```

`barHeight` is measured, so it grows with large text and everything above follows.

## Reading (fetch)

Every API area has one file, `src/api/<area>.ts`, with its calls and its query keys. Calls go through the typed client (`request(route, { path, query, body })` from `src/api/client.ts`), which adds the token, refreshes it, and unwraps `{ success, data }`.

The API contract (no hand-written API types):

- `src/api/generated/schema.ts` is generated from the backend's `openapi.yaml` (`npm run api:types`); CI fails if it differs from the backend's main branch (`npm run api:check`), and the e2e job checks that the backend's `openapi.yaml` matches its code (`scripts/backend-spec-check.mjs`).
- A route is `'METHOD /path'` as the spec has it (`src/api/contract.ts`). `request()` and, for offline writes, `write()` (`src/api/endpoint.ts`) take its path parameters, query and body typed from the spec: a field the spec doesn't have doesn't compile.
- Answers: the spec doesn't model most of them, so each route's answer has a zod schema in `src/api/responses.ts` (built from `src/api/schemas.ts`), compared with the spec's answer at compile time (`DisagreesWithSpec`, with the spec's own gaps listed in `KnownSpecGaps`). The client checks every answer against it: in tests it throws (and `jest.setup.ts` fails the test), in development it logs `[api contract]`, in release builds it checks nothing. A route with no contract is itself a failure. Render's own answers while the server wakes (an HTML page, or a 502/503/504 without our error envelope) and the `/health` pings that wait for it are never checked.
- Every route in the spec is either in the response contract or in `NotCalledByTheApp` (`responses.ts`), each with why the app doesn't call it; a route the backend adds breaks the build until it is one or the other.
- `e2e/contract.e2e.test.ts` calls every route in the contract through the app's own functions against the real backend and fails if any didn't answer.

### The contract against production

`npm run test:e2e` runs against a local backend in test mode (see `e2e/jest.config.js`), opening a fresh account per suite with codes read from its database. `npm run e2e:prod` runs the same suites against a deployed backend, to check that the app and that backend agree (`e2e/target.ts`):

- It needs `E2E_API_URL` (production: `https://muhasabah-api.onrender.com/api/v1`; the free server can take a minute to wake, so ping `/health` first) and the one long-lived test account: `E2E_EMAIL` with `E2E_PASSWORD`, or `E2E_EMAIL` with `E2E_ACCESS_TOKEN` and `E2E_REFRESH_TOKEN` (the refresh token rotates, so tokens serve a single suite, the steps that need the password are skipped, and the tokens must be `E2E_EMAIL`'s). Never commit any of these; keep them in a file outside the repo that only you can read and `source` it.
- The test account is its own throwaway account, never a personal one: the suites overwrite its profile and prayer settings, write logs on past days and sign out every device. So the run refuses to start (`e2e/jest.config.js`), and the node adapter refuses every request (`prodAccountProblem` in `e2e/target.ts`), unless `E2E_EMAIL` has `+muhasabahtest` or `+test` before the @ (for example `name+muhasabahtest@example.com`), or `E2E_PROD_ALLOW_ANY_ACCOUNT=yes` says the account is a throwaway anyway.
- Nothing reads the database. Steps that need an emailed code, a fresh account, or that would change the account's email or delete it are skipped, each test's title saying why, and the contract suite's last test lists the routes it didn't call there.
- Under those skips there is a backstop: in production mode the node adapter (`refusedInProd` in `e2e/node-adapter.ts`) refuses before sending `POST /auth/register` unless `E2E_PROD_STEP=register` and the address is `E2E_EMAIL`, and any route that deletes an account or changes its email; the database helpers (`querySql`, `latestOtp` in `e2e/db.ts`) throw. A suite that reaches one fails with `[e2e prod] refused to send …`, and `E2E_REQUEST_LOG` shows the refusal.
- The routes that need an emailed code run in `e2e/prod-account.e2e.test.ts`, one step at a time as each code arrives in the test account's inbox: `E2E_PROD_STEP=register`, then `verify` with `E2E_CODE`; `forgot`, then `reset` with `E2E_CODE` and `E2E_NEW_PASSWORD` (also the way back in if the password is lost). The backend sends at most 5 codes per address per 15 minutes.
- The contract suite signs in, onboards with the fixtures' place (Pune, UTC+5:30) the first time (onboarding is once only), logs on a past day picked at random, and compares lists only by what the run wrote, so what earlier runs left doesn't matter. It changes the password and straight back, trying the change back again on a passing fault, and ends by signing out everywhere. The Rhythm suite logs on two days in a row, picked at random in the past year among days that held nothing, reads only those days, and clears what it logged when it ends.
- If a run stops between the two password changes, the test account's password is left as `E2E_PASSWORD` followed by `#2` (the suite says so). Set it back by signing in with that password and changing it to `E2E_PASSWORD` (in the app, or with the API's `PUT /auth/password`); or, with the password lost, run `E2E_PROD_STEP=forgot`, then `E2E_PROD_STEP=reset` with the emailed `E2E_CODE` and `E2E_NEW_PASSWORD` set to your `E2E_PASSWORD`.
- Requests go one at a time, 2 s apart (`E2E_PACE_MS`), so a run stays well under the backend's 600 requests per account per 15 minutes: the contract suite takes about 13 minutes, all suites about half an hour. A 429 waits out the window once. `E2E_REQUEST_LOG=<file>` logs each request (time, method, path, status, duration), in either mode.
- Run one suite with `npm run e2e:prod -- e2e/contract`. The other suites were written for a fresh account, so on the shared one a few of their assertions about what's already there can fail; a contract mismatch shows as `[api contract]` in any of them.

The example below shows the shape of an area file; the real ones call `request()` and take their types from `src/api/schemas.ts`.

Query key convention: an array starting with the area, then the resource, then parameters, built by a `<area>Keys` object next to the calls. Invalidating a prefix refreshes everything under it (`prayerKeys.all` refreshes every prayer query).

```ts
// src/api/prayers.ts
import { api } from './client';
import type { Paginated } from './types';

/** The backend's names, as its tracking DTOs spell them. */
export type PrayerName = 'FAJR' | 'ZUHR' | 'ASR' | 'MAGHRIB' | 'ISHA' | 'JUMMAH';

/** A row as the server sends it (Prisma DailyPrayerLog; the list also includes prayerStatus and prayerLocation). */
export interface PrayerLog {
  id: string;
  prayerName: PrayerName;
  prayerStatusId: string;
  prayerLocationId: string | null;
  khushuRating: number | null;
  date: string; // UTC midnight of the day, e.g. '2026-12-18T00:00:00.000Z'
  notes: string | null;
}

/** The daily slot a prayer fills: Zuhr and Jumu'ah share one (on a Friday it is one or the other), as the backend counts it. */
export const prayerSlot = (name: PrayerName) => (name === 'JUMMAH' ? 'ZUHR' : name);

export const prayersApi = {
  // Every tracking list is paginated: { items, total, page, totalPages, limit }. A day holds at most
  // five logs (one per slot), so one page (default limit 20) is the whole day.
  daily: (date: string) => api.get<Paginated<PrayerLog>>('/tracking/prayers/daily', { params: { startDate: date, endDate: date } }),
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
- A query with no data yet (offline on a cold start, a load that failed) shows no optimistic update, since an update never creates a query's data. Where the screen must still show what was saved on the device (Today's prayers), lay this device's writes over an empty value with `usePendingWrites(queryKey, empty, enabled)`, with `enabled` false once the query has data. It lays the writes still queued and, since a sent write leaves the queue, the server's answers to the writes sent while it was enabled (as each optimistic update's `settled` shows an answer; without one, its `update` under the server's id), until the query has data, which includes them. The outbox never cancels a query that is still on its first load; its answer gets the pending writes laid over it.
- A query that has no data and has failed is not "loading" when it fetches again (the refresh once a write is sent, Try again): keep what is on screen, open sheets included, rather than swapping it for a Skeleton or a Loader each time (Today's `logsState`).

## Saving (create, update, delete)

**Every** create, update and delete goes through `useOfflineMutation`. It applies the change to the cache straight away, saves it on the device (MMKV), and sends it in the order it was made, with an `Idempotency-Key` that stays the same on every retry. The key protects **POSTs** only (`track-your-life/src/core/middleware/idempotency.ts`: a POST with a key replays its first answer for 24 hours), so a create retried after a lost answer isn't saved twice. A PUT or PATCH sends the same body again, which is harmless. A DELETE retried after a lost answer gets a 404 (or 410), which the outbox counts as done. Logging never waits for the network.

**The 24-hour window.** The server keeps a key for 24 hours from the first try (`KEEP_HOURS` in `idempotency.ts`; older keys are deleted on the person's next keyed POST). A create whose first try reached the server but whose answer was lost, and which is then retried more than 24 hours later (the phone stayed offline, or the write sat parked or unsent across a long outage), is saved as new, so it may be saved twice. (The server also reruns a keyed POST whose first try stopped mid-request more than 2 minutes earlier.) Some creates are protected by the server's own uniqueness, so a second copy is refused with a 409 instead: daily prayer logs (one per prayer slot and day, `PRAYER_ALREADY_LOGGED`; the example below turns it into an update), and the person's own list items, whose names are unique per person (prayer locations, other-prayer types, dhikr, fasting and charity types, study subjects and modes, fitness activities, foods, fitrah practices, skills, skill topics within a skill, intentions). Every other log (other prayers, Quran, dhikr, fasting, charity, study, fitness, nutrition, sleep, skill progress, intention and fitrah logs, tasks) has no such guard: a duplicate is possible in that case and would show after the next refetch, for the person to delete.

1. Define the write once, at module level, in `src/features/<area>/mutations.ts`, with a stable `key`:

```ts
// src/features/prayers/mutations.ts
import { prayerKeys, prayersApi, prayerSlot, type PrayerLog, type PrayerName } from '@/api/prayers';
import type { Paginated } from '@/api/types';
import { defineOfflineMutation } from '@/sync';

type LogVars = { date: string; prayerName: PrayerName; prayerStatusId: string };
type Day = Paginated<PrayerLog>;

const logBody = (v: LogVars) => ({ prayerName: v.prayerName, prayerStatusId: v.prayerStatusId, date: v.date });

/**
 * Puts `log` in its slot, replacing whatever fills it (the server's copy, or this write laid on
 * an earlier refetch). Pure and idempotent: it is laid again after every refetch until the
 * write is sent, and the refetch may already hold the server's copy.
 */
function putInSlot(old: unknown, log: PrayerLog): Day {
  const day = (old as Day | undefined) ?? { items: [], total: 0, page: 1, totalPages: 1, limit: 20 };
  const others = day.items.filter((l) => prayerSlot(l.prayerName) !== prayerSlot(log.prayerName));
  return { ...day, items: [...others, log], total: day.total - (day.items.length - others.length) + 1 };
}

export const logPrayer = defineOfflineMutation<LogVars, PrayerLog>({
  key: 'prayers.log',                                   // persisted with queued entries: never rename
  request: (v, ctx) => ({
    method: 'POST',
    path: '/tracking/prayers/daily',
    body: logBody(v),
    clientId: ctx.clientId,                             // this write creates something
  }),
  optimistic: [
    {
      queryKey: (v) => prayerKeys.daily(v.date),
      update: (old, v, ctx) =>
        putInSlot(old, {
          id: ctx.clientId,
          prayerName: v.prayerName,
          prayerStatusId: v.prayerStatusId,
          prayerLocationId: null,
          khushuRating: null,
          date: `${v.date}T00:00:00.000Z`,
          notes: null,
        }),
    },
  ],
  invalidate: (v) => [prayerKeys.daily(v.date)],        // refreshed from the server once the queue has sent what it can
  // 409 PRAYER_ALREADY_LOGGED: the slot is already filled that day (from another device, or Zuhr
  // when this is Jumu'ah), so update that log instead. If the GET below fails (offline, timeout,
  // 5xx, 401) it throws, and the outbox keeps the write and tries again later: a failed lookup
  // never throws the person's log away.
  onConflict: async (error, { vars }) => {
    if (error.code !== 'PRAYER_ALREADY_LOGGED') return null;          // null: drop and roll back
    const day = await prayersApi.daily(vars.date);
    const existing = day.items.find((l) => prayerSlot(l.prayerName) === prayerSlot(vars.prayerName));
    // Deleted again since the 409 (e.g. on another device): send the log once more (a second refusal drops it)
    if (!existing) return { method: 'POST', path: '/tracking/prayers/daily', body: logBody(vars) };
    // Its answer is the server's row, whose id then replaces the local one everywhere
    return {
      method: 'PUT',
      path: `/tracking/prayers/daily/${existing.id}`,
      body: { prayerName: vars.prayerName, prayerStatusId: vars.prayerStatusId },
    };
  },
});

export const clearPrayer = defineOfflineMutation<{ date: string; id: string }>({
  key: 'prayers.clear',
  request: ({ id }) => ({ method: 'DELETE', path: `/tracking/prayers/daily/${id}` }),
  optimistic: [
    {
      queryKey: (v) => prayerKeys.daily(v.date),
      update: (old, v) => {
        const day = old as Day | undefined;
        if (!day) return old;
        const items = day.items.filter((l) => l.id !== v.id);
        return { ...day, items, total: day.total - (day.items.length - items.length) };
      },
    },
  ],
  invalidate: (v) => [prayerKeys.daily(v.date)],
});
```

2. Register the module: add `import '@/features/prayers/mutations';` to `src/sync/definitions.ts`. The sync engine imports that file before it starts sending the queue it restored from the device. Tabs load lazily, so without it a write queued before a restart could go out before its area's module has run, with no conflict handler, `onSuccess` or optimistic updater. (An entry whose `key` still isn't registered waits, unsent, until it is.) Never remove a definition while a shipped build may still have its writes queued.

3. Use it in a screen, with the confirmation toast and Undo:

```tsx
const log = useOfflineMutation(logPrayer);
const clear = useOfflineMutation(clearPrayer);

function onLog(prayerName: PrayerName) {
  const vars = { date, prayerName, prayerStatusId: prayed };
  const { clientId } = log.mutate(vars, {
    toast: {
      message: `${label(prayerName)} logged`,
      action: 'Undo',
      // Undo = DELETE of what was just made. The local id works: if the create was never
      // sent the two cancel out; if it was sent (even with no answer yet) the DELETE is queued
      // behind it and goes to the server's id. Either way the row leaves the screen at once.
      onAction: () => clear.mutate({ date, id: clientId }, { toast: null }),
    },
  });
}
```

While offline the toast becomes the design's offline toast (TD-Offline) without you doing anything: the check icon (or the `icon` you passed), the subject and the suffix, "Zuhr logged · saved on this device, will sync", and **no** action. Pass `offline` when the design's offline subject is shorter than the online message ("Dhuhr logged" for "Dhuhr logged as prayed", "Task marked done" for "“Call Nani about Sunday” marked done"). A DELETE keeps its Undo offline (decided from the request's method, so it holds when the delete cancelled a create that was never sent and nothing is queued); so does a toast with `keepUndo: true`, which archives, "ends today", edits and renames pass (PROPOSED, docs/DESIGN_NOTES.md). Logs, adds and "Task marked done" leave it out, as the designs draw them.

`src/sync/__tests__/architecture-example.test.ts` runs the two blocks above, as written here, against a fake of the backend's prayer endpoints (paginated list, one log per slot, 409 `PRAYER_ALREADY_LOGGED`). Change the example and that test together.

What happens to a queued write:

| Server answer | What the outbox does |
| --- | --- |
| 2xx | Removes it; for a create (`clientId`), swaps the server's `id` into later queued writes and into the cached rows it added; calls `onSuccess`; refreshes `invalidate` keys once nothing more can be sent: when the queue drains, or, while other writes back off, straight away for each key that no pending write touches (its optimistic or `invalidate` keys; a key that one still touches waits for the drain, so it is refreshed once). |
| 404 or 410 to a DELETE | Counts it as sent (it is already gone, e.g. a retry after a lost answer). |
| No answer (network error, timeout) | Keeps it, marks the app offline, pings `GET /health` (3 s up to every 30 s) and sends again when it answers. |
| 5xx, 408, 429, 409 `IDEMPOTENCY_REQUEST_IN_PROGRESS`, 401, a cancelled request | Keeps it, retries with backoff (2 s, 4 s, 8 s … 5 min, at least any wait the server named). A 429, a 502/503/504 or any answer with `Retry-After` also holds the whole queue (next row). While it waits out its backoff it is **held**: skipped, together with every later queued write that depends on it, so the rest of the queue keeps going and the queue wakes when the first backoff ends. A later write depends on it when it uses what the held write creates, or when it writes to the **same path, a path under it, or a path it is under, whatever either method** (so a second Asr log, or an edit of any prayer log, waits behind a held Asr log to `/tracking/prayers/daily`; and a new log to `/tracking/prayers/daily` waits behind a held edit or delete of `/tracking/prayers/daily/srv-1`, since a 409 could turn it into a write to that log), or when the two **refer to the same resource** or share an `orderGroup` (see *Ordering* below). Shows the sync error toast once per run of failures (not for a 401: the "sign in again" sheet covers it); another write getting through meanwhile doesn't end the run while one is still failing. After `PARK_AFTER_ATTEMPTS` (8) such failures (about 4 minutes of a server that is down) the write is **parked**: kept on the device and laid over the cache, and held, with what depends on it, until it is tried again. The sync error toast shows again when a write parks. A parked write gets a fresh set of attempts when the app starts or someone signs in, when the connection returns, when the app comes to the foreground, on `retrySync()` (the toast's Retry, Settings), and every 15 minutes (`PARKED_RETRY_MS`) while the app is open; a write that parks again then does so quietly. Parked writes count in `useSyncStatus().needsAttention`. Failing never deletes a write: only sign-out, an Undo of a create that was never sent, and a 4xx refusal (below) do. |
| 429, 502, 503, 504, or any answer with `Retry-After` | The trouble is the server's (or this client's), not the write's, so as well as backing off as above, **nothing at all is sent** until that write's backoff ends: an outage then costs the same few requests however many writes are queued, and the write that failed is the first tried again. A 429, or any answer with `Retry-After` (seconds or an HTTP date; a 429's `RateLimit-Reset` counts), is a wait the server named: no retry skips it, not the foreground, the connection returning, Retry in the toast, the slow retry or a restart (it is saved with the queue). A wait the server names is capped at 15 minutes (`ASKED_WAIT_MAX_MS`; our API asks for 900 s at most), and saved waits are clamped to that from now when the app starts, so a wrong header or a phone clock that moved back can't freeze the queue for days. A 502, 503 or 504 (the server, or the proxy in front of it, is down) without `Retry-After` names no wait, so those retries end it and try the first write again, which holds the queue again if it fails. The write that failed counts its attempts and parks after 8 as above; the hold applies whether it parks or not. Only sign-out's last try sends during a hold. A 500 and 408 may be one write's trouble, so only that write and what depends on it wait. |
| Other 4xx | Calls `onConflict`. A returned request is sent in its place (with a new key); `{ resolved: true, data }` counts as sent with `data` as the server's answer (for a create, pass the server's row so later writes swap in its `id`); `{ resolved: true, data, existing: true }` is the same for a create whose item was already on the server and is kept as it is (a prayer tapped before the day's logs were known, already logged elsewhere): later writes still go to its id, but a DELETE of the create's local id (its Undo, queued or made later) is dropped, since the write made nothing and that item isn't its to delete (any DELETE whose path contains the local id, a path under the item's included), and `onSuccess` gets `existing: true`; with `dropEdits: true` as well, every write whose path contains the local id is dropped, queued or made later, not only DELETEs: edits made before the create was sent were made over what this device guessed the item held, so they never overwrite the item kept on the server (Today's blind prayer taps use it; writes that only refer to the item in a body or `touchesIds` still go to its id); a bare `'resolved'` also counts as sent, but writes that use a create's local id are then dropped, since they can't reach it; `null` (or no handler) drops it, together with anything queued that depended on what it would have created, refreshes their queries straight away (rollback; writes still queued are laid back over the fresh data) and shows a calm toast. If `onConflict` **throws**, the write is kept: a network error waits for the connection, a 4xx refusal drops it as `null` would, anything else retries with backoff (and can be parked). |

Retries also run when the app comes to the foreground, when the connection returns and on Retry in the sync error toast: each skips every write's own backoff and a 503's hold, and gives parked writes fresh attempts, but never skips a wait the server named (429, `Retry-After`). Writes are sent one at a time, in the order they were made; one that is held (backing off or parked) holds back only the later writes that depend on it, so an edit never overtakes the create it edits and no write overtakes an earlier one to the same path, while a write the server keeps failing never holds back the unrelated ones.

#### Ordering

**Writes to different, unrelated paths are not ordered**: once one is held, a later write that doesn't depend on it can reach the server first. A later write waits for a held one when:

- one path is the other or under it, whatever the methods (`/tracking/prayers/daily` and `/tracking/prayers/daily/srv-1`);
- it uses what the held write creates (its local id, swapped for the server's when the create lands);
- an id that one of them addresses appears in the other's path or body, as a whole value. Any path segment with a digit in it counts as an id (server ids and `local-…` ids have one; the API's fixed words don't). So a fasting log whose body has `fastingTypeId: 'srv-5'` holds a later `DELETE /customization/fasting-types/srv-5`, and a held rename of that type holds a later log that uses it;
- both definitions declare the same id with `touchesIds`, or one declares an id the other addresses or refers to;
- both definitions have the same `orderGroup`.

A section module states the dependencies its path and body don't show:

```ts
// Two endpoints that write the same row: never reordered among themselves
export const saveOnboarding = defineOfflineMutation<OnboardingVars>({
  key: 'users.onboarding',
  orderGroup: 'user-profile',
  request: (v) => ({ method: 'PUT', path: '/users/onboarding', body: v }),
});
export const saveProfile = defineOfflineMutation<ProfileVars>({
  key: 'users.profile',
  orderGroup: 'user-profile',
  request: (v) => ({ method: 'PUT', path: '/users/profile', body: v }),
});

// A write that changes another resource it doesn't name (ids, local or server)
export const recountSkill = defineOfflineMutation<{ skillId: string }>({
  key: 'skills.recount',
  touchesIds: (v) => [v.skillId],
  request: () => ({ method: 'POST', path: '/tracking/skills/recount', body: {} }),
});
```

`touchesIds` must be a pure function of `vars` (it is computed once, when the write is made, and saved with it). A local id in it is swapped for the server's like the path and body. `orderGroup` is saved with each entry, so renaming a group only affects writes made afterwards.

Rules:

- Keep `request` and `optimistic` pure functions of their arguments: queued entries are persisted as JSON and may be sent after a restart, when only `key`, `vars`, method, path and body survive. `onConflict` may call the API (as above); let its errors throw.
- Make every optimistic `update` idempotent: replace by a natural key or id rather than append. It is re-applied after every refetch while the write is pending, including while it is being sent, and the refetch may already contain the server's copy (e.g. a create whose answer was lost, or one the server saved just before the refetch was read). When a create lands after such a refetch, its update is applied once more with `ctx.clientId` set to the server's id, so an update that replaces by id shows it once; one that replaces by a natural key (as below) needs nothing more. An `update` (or `queryKey`) that throws is skipped, with a warning in development, both when the write is made and on every refetch, and the rest go on: `mutate` doesn't throw, the write is still queued and its other updates apply; that write just doesn't show in that query until it is sent and refetched, so treat the warning as a bug. (`request`, `touchesIds` and `invalidate` run before the cache is touched, so if one of those throws, `mutate` throws and nothing is applied or queued.)
- Register every mutations module in `src/sync/definitions.ts`.
- Give every write an `invalidate` that covers what it changed (lists, the day summary `['tracking','summary',date]`, totals).
- The outbox swaps a create's local id in the cache and in queued writes, not in React state. An id a screen keeps itself (a form's chosen item just added, a route param) is read through `outbox.serverIdOf(id)`, re-rendering on `sent` events (Growth's `useServerIds`), so the form shows and sends the server's id once the create lands.
- Need the server's answer before going on (rare: e.g. a create whose id you must navigate to)? Use `mutateAndWait`, and show progress; it waits for the connection (and, if the write is parked, until a later try sends it or sign-out clears it).
- Don't use TanStack `useMutation` for API writes. Auth and account calls that must be online (sign-in, password, delete account) are the exception and call the API directly, as the auth module does.

### Sync status

```ts
import { useSyncStatus, retrySync } from '@/sync';

const state = useSyncStatus((s) => s.state);           // 'online' | 'offline' | 'syncing' | 'error'
const pending = useSyncStatus((s) => s.pendingCount);  // writes saved on the device, not yet sent
const lastSyncedAt = useSyncStatus((s) => s.lastSyncedAt);
const needsAttention = useSyncStatus((s) => s.needsAttention); // parked writes: failed again and again, kept, retried every 15 min and on reconnect/foreground
const storedOnDevice = useSyncStatus((s) => s.storedOnDevice); // false: MMKV didn't open, unsent writes are lost if the app closes
```

**What is kept beside the records** (Rhythm's numbers, the person's own lists, an unsaved count, the day's times, what reminders are planned from) goes when the records go: `services/personal.ts`. A new file about a person goes through `personalStorage` and gets its owner there; `personal.test.ts` fails for one that doesn't. Something that is read slowly and then kept asks `stillHere()` first. MMKV only writes behind what is there: `remove` leaves the old words in the file, and so does its own `clearAll`. To forget something, call `clear(keep)` of `services/kv-storage.ts`, which writes over them.

Everyday screens show nothing extra: the offline note in the confirmation toast and the sync error toast are the whole pattern (`flows/14-connection.md`). Settings › Connection (module 13/14, `src/features/settings/connection.ts`) uses the status above, GET /health and /health/db (`src/api/health.ts`) and `retrySync()`. `state` stays `'error'` while writes are parked. `storedOnDevice` is false in Expo Go and Jest (no MMKV native module); in a store build it is a fault, and Settings should say so (copy to come from design).

### The server waking up

The API runs on Render's free plan (`https://muhasabah-api.onrender.com/api/v1`, `src/constants/config.ts`): it sleeps after ~15 minutes idle and the first request after that waits up to a minute. That is never shown as an error (`src/api/wake.ts`, wired into every request in `client.ts`):

- The app pings `/health` at launch and whenever it comes to the foreground (`warmUp()` in the root layout), so the server starts waking before anything needs it.
- While the server may be asleep (no answer this run, or none for 10 minutes), every request gets a 75 s timeout instead of 30 s.
- Render's proxy answers while the server starts (502/503/504 without our error envelope, or its HTML page) are waited out: `/health` is pinged every 3 s for up to 90 s, then the request is sent once more. Writes keep their Idempotency-Key. A read that timed out against a cold server is retried the same way; a write that timed out is not (the outbox decides).
- Screens: `ServerWakingHost` (root layout) shows "Waking things up · This can take up to a minute." over any screen, sign-in and codes included, once a request has waited 5 s. A request that still finds the server starting fails with `SERVER_WAKING` (`error.isWaking`, status kept), which `fallbackNotice` and `LoadError` show as a calm "Still waking things up" rather than an error. The Opening screen keeps its own words.
- The outbox treats `SERVER_WAKING` like any 503: the whole queue holds as an outage and nothing is lost; the queue is retried as soon as the server answers (`onServerAwake`).
- A 503 from a server that answered within the last 10 minutes is an outage, not a wake, and goes the usual way.

### Opening offline

The Opening screen (`src/app/index.tsx`) runs `auth.boot`. With tokens on the device it asks `GET /auth/session`:

- The account the tokens belong to is kept in the keychain with them (`sessionUserStore` in `services/tokens.ts`): saved on sign-in, after every session check and by `setUser`, removed with the tokens (`tokenStore.clear()`: sign-out, a refused refresh, deleting the account).
- With that copy, and active within the last 7 days, boot waits `BOOT_GRACE_MS` (2 s) for the check. An answer signs in with the server's account; a refused session goes to Sign in as before. No answer yet, or no answer at all (offline, timed out, `SERVER_WAKING`, a 5xx): the app opens on the copy (`sessionUnchecked: true`) and shows what the device has: the outbox's writes, device copies (prayer times, worship lists, statuses), and the Notice where a section has nothing yet.
- Meanwhile the check goes on in the background (`keepCheckingSession`): the launch check is kept, then asked again after 5, 10, 20, 30 and every 60 s, and at once on reconnect, when the server wakes and on foreground. Its answer replaces the copy. A refused session needs nothing more: the request went through the client's refresh, which shows "Please sign in again" over the open screen.
- Away longer than 7 days, boot waits for the answer (so an ended session shows "You've been signed out"), and only opens on the copy if there is no answer at all.
- Without a copy (a device signed in before this was added, or a damaged copy), it keeps the old way: "Waking things up" and a quiet retry every 4 s.

The query cache itself isn't kept between launches (no persister package is installed), so a section without a device copy shows its offline Notice until it loads.

### Sign-out and the queue

Each write is stamped, as it is made, with the account signed in at that moment (the auth store tells the sync engine who that is). Writes are only sent while `(app)/_layout.tsx` is mounted (`useSyncEngine` calls `attach(userId)` there), and only that account's. The one exception is an answer given on a reminder with the app closed, which `src/features/reminders/send.ts` saves and sends without a screen ([REMINDERS.md](REMINDERS.md)). A write made elsewhere while signed in (e.g. during onboarding) waits on the device and goes once `(app)` mounts.

- Signing out from Account makes one bounded last try (4 s) to send what's pending (parked writes included; each is tried once, and one that fails again holds back only what depends on it, so unrelated writes still go), then clears the queue. If the session has already expired, that try fails at once: the "sign in again" sheet doesn't open during sign-out. That try may start a token refresh, which rotates the refresh token: sign-out waits up to 3 s for it, so the server logout ends the newest token, then clears the session on the device and only then logs out (best effort) with the token it had; a refresh that answers after that clear stores nothing, and the token store writes the keychain in the order its `set`s and `clear`s were made, so a late write can never put an ended session back for the next launch. **Writes still unsent after that are lost** (parked ones too); the auth flow is unchanged (no extra confirmation yet). `pendingCount` is available if the design later wants Sign out to say "N entries haven't synced yet".
- Leaving "sign in again" ("Forgot password?") signs out locally: the session has already ended, so the queue is cleared **without** a last try.
- Deleting the account clears the queue without sending.
- A session that ends at launch keeps the queue: if the same person signs back in, it is sent; when someone else attaches on this device, every write not stamped with their account is discarded unsent, so it can never be saved under theirs (a write made with no one signed in is discarded too).
- Sign-out (and another account attaching) resets the sync status: `state`, `lastSyncedAt` and `needsAttention` don't carry over.
- On a build without MMKV's native module (Expo Go, Jest) the queue lives in memory and doesn't survive a restart (`storedOnDevice` is false).

## Toasts

```ts
import { toast } from '@/components/ui/Toast';
toast.show({ message: 'Reflection saved', action: 'Undo', onAction: undo });
```

One at a time, centred, `space-4` from the sides, at least 6 s (10 s with a screen reader). Short factual words, no celebration, Undo for every log and deletion (offline, logs drop it: see the confirmation toast under *Saving*); `tone: 'danger'` only for a failure the person must act on now, never about worship. A failed sync uses the default tone.

Placement is registered by what's on screen, the latest registration winning:

- Tab screens: 112 from the bottom, just above the capsule. The tabs layout registers this; nothing to do.
- A screen with a bottom action (Save, Continue): `useToastAnchorOnFocus(distanceFromBottomToTheActionTop + space[4])` from `src/components/layout/toast-anchor.ts`.
- Anything else: the bottom safe-area inset plus `space-2` (the default; 42 on an iPhone with a home indicator).

Sheets are platform modals and cover toasts: close the sheet, then show the toast.

## Sheets

Use `Sheet` (`src/components/ui/Sheet.tsx`) for one decision or a short form over the current screen: logging details, confirming a delete, choosing a time. Own its `visible` state in the screen, pass `onClose` unless it must be answered, actions primary first. Save in a sheet = `mutate(...)`, close the sheet, then the toast. Never open a sheet unprompted.
