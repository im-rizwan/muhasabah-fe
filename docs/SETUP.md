# Setup

Muhasabah is a private daily companion for Muslims: log the five prayers, Quran reading, dhikr, fasts and giving (Worship); study, skills, health and intentions with tasks (Growth); and look back over days, weeks and months (Rhythm). No streaks or scores; it works offline and syncs when it can.

## Repos

| Repo | What | Where it runs |
| --- | --- | --- |
| `im-rizwan/muhasabah-fe` (this one, public) | The app: Expo 54, React Native 0.81, expo-router, TanStack Query, MMKV | Android phones (release APK, [RELEASE_ANDROID.md](RELEASE_ANDROID.md)); `npx expo start` in development |
| `im-rizwan/track-your-life` | The API: Node, Express, Prisma, Postgres. Its `openapi.yaml` is the contract the app is typed against | Render, free plan: `https://track-your-life.onrender.com/api/v1` (sleeps after about 15 idle minutes, up to a minute to wake) |

Never put secrets in this repo. Every `EXPO_PUBLIC_*` value is built into the app where anyone can read it.

## Run the app in development

```sh
npm ci
npx expo run:android --device   # first time, or after a native change: builds a development app on the phone
npx expo start                  # later: just the bundler
```

Needs the Mac setup from [RELEASE_ANDROID.md § 1–2](RELEASE_ANDROID.md#1-set-up-the-mac-once) (Node 20, JDK 17, Android SDK, USB debugging).

- **Against the live backend:** nothing to set. With no `EXPO_PUBLIC_API_URL` the app uses Render.
- **Against a backend on your Mac:** run it (`npm run dev` in `track-your-life`, port 3000), then

  ```sh
  echo 'EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1' > .env.development.local
  adb reverse tcp:3000 tcp:3000
  npx expo start -c
  ```

  `.env.example` lists every variable and which file each build reads.

## Checks

| Command | What | Needs |
| --- | --- | --- |
| `npm run typecheck` | Typed routes, then `tsc` | nothing |
| `npm run lint` | ESLint (expo config); 0 errors expected | nothing |
| `npx jest --ci` (or `npm test`) | Unit and screen tests, plus the smoke suite in `src/smoke` (every route in every state, every press, release behaviour, release config) | nothing |
| `npm run api:check` | `src/api/generated/schema.ts` matches the backend's `openapi.yaml` on main (`npm run api:types` regenerates it) | network |
| `npm run test:e2e` | The app's API layer against a real backend in test mode on `localhost:3001`, every route checked against the response contract | the backend running in test mode with its Postgres (steps at the top of `e2e/jest.config.js`) |
| `npm run e2e:prod` | The same contract against the live API, paced, with one test account | `E2E_API_URL`, and `E2E_EMAIL` + `E2E_PASSWORD` of an account whose address has `+muhasabahtest` before the @ ([ARCHITECTURE.md](ARCHITECTURE.md), "The contract against production") |

The app on a real phone: [MOBILE_MCP_TEST_PLAN.md](MOBILE_MCP_TEST_PLAN.md), a script for Claude Code with a mobile MCP server.

## CI

`.github/workflows/ci.yml`, on every push to main and every pull request:

1. **check**: typecheck, lint, unit tests.
2. **contract**: the generated schema is current with the backend's `openapi.yaml`.
3. **e2e**: checks out `track-your-life` (repo variable `BACKEND_REF`, default `main`), starts it in test mode with Postgres, checks its spec against its code, then runs `npm run test:e2e`.

## Release

Android, sideloaded over USB, built on the Mac with Gradle: [RELEASE_ANDROID.md](RELEASE_ANDROID.md). It covers the toolchain, the APK checks, first launch and the cold start, updates, your own signing key, and the release settings and why. `eas.json` holds profiles for EAS builds, which aren't used today.

## Where things are written down

- [ARCHITECTURE.md](ARCHITECTURE.md): routes, where a screen goes, reading, offline saving, the server waking up, the API contract.
- [DESIGN_NOTES.md](DESIGN_NOTES.md): where the app deliberately differs from the design handoff, and why.
- `design-handoff/`: the design itself (`CLAUDE.md`, `design-system/`, `flows/`, `screens/`, `api.md`, `open-issues.md`).
- `ui-design-prototype/design-handoff/`: an earlier copy of the handoff that holds the token and icon sources. `npm run tokens` regenerates `src/theme/tokens.generated.ts` and the icon set from `design-system/tokens.json` and `design-system/icons/icons.json` there.
